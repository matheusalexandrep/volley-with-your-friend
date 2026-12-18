import { BotController } from '../ai/BotController';
import { GAME_CONFIG } from '../game/config';
import type {
  MatchConfig,
  MatchState,
  PlayerInput,
  SimEvent,
  TeamId,
  Vec3,
} from '../game/types';
import type { ConnectionStatus, NetClient } from '../net/NetClient';
import { LocalPredictor } from '../net/Prediction';
import type { MatchSnapshot } from '../net/protocol';
import { SnapshotBuffer } from '../net/SnapshotBuffer';
import { MatchSim } from '../sim/MatchSim';

export interface NetDebugStats {
  status: ConnectionStatus;
  rttMs: number;
  serverTick: number;
  localTick: number;
  snapshotsPerSec: number;
  avgPacketBytes: number;
  pendingInputs: number;
  predictionErrorMeters: number;
  authGhostPos: Vec3 | null;
  simLatencyMs: number;
  simLossPercent: number;
}

/**
 * Common session abstraction separating offline local simulation from online networked play.
 * Renderer, UI, and Audio consume only MatchState + SimEvent[] regardless of session mode.
 */
export interface GameSession {
  readonly mode: 'offline' | 'online' | 'training';
  readonly localPlayerId: string;
  getLocalTeam(): TeamId;
  step(simDt: number, humanInput: PlayerInput, realDt?: number): SimEvent[];
  getRenderState(nowMs?: number): MatchState;
  getNetDebugStats(): NetDebugStats | null;
  setSpikeSlowMoEnabled?(enabled: boolean): void;
  restartRally(): SimEvent[];
  dispose(): void;
}

/**
 * Offline single-player session against bots (identical to original local behavior).
 */
export class OfflineSession implements GameSession {
  public readonly mode = 'offline' as const;
  public readonly localPlayerId = 'A-0';
  private readonly sim: MatchSim;
  private readonly bots = new BotController();

  constructor(config: MatchConfig) {
    this.sim = new MatchSim(config);
  }

  public getLocalTeam(): TeamId {
    return this.sim.getLocalPlayer(this.localPlayerId).team;
  }

  public setSpikeSlowMoEnabled(enabled: boolean): void {
    this.sim.spikeSlowMoEnabled = enabled;
  }

  public step(simDt: number, humanInput: PlayerInput, realDt = simDt): SimEvent[] {
    const inputs = new Map<string, PlayerInput>();
    inputs.set(this.localPlayerId, humanInput);

    const botInputs = this.bots.computeInputs(this.sim.state, simDt);
    for (const [id, inp] of botInputs) {
      inputs.set(id, inp);
    }

    return this.sim.step(inputs, simDt, realDt);
  }

  public getRenderState(): MatchState {
    return this.sim.state;
  }

  public getNetDebugStats(): NetDebugStats | null {
    return null;
  }

  public restartRally(): SimEvent[] {
    return this.sim.restartRally();
  }

  public dispose(): void {
    this.bots.reset();
  }
}

/**
 * Online authoritative-server session with local player prediction,
 * reconciliation, 100 ms snapshot interpolation for remote players & ball,
 * and reliable one-shot SimEvent delivery.
 */
export class OnlineSession implements GameSession {
  public readonly mode = 'online' as const;
  public readonly localPlayerId: string;

  private readonly netClient: NetClient;
  private readonly snapshotBuffer = new SnapshotBuffer();
  private readonly predictor: LocalPredictor;

  private baseState: MatchState;
  private localTick: number;
  private serverTick: number;
  private queuedEvents: SimEvent[] = [];
  private lastKnownPhase: MatchState['phase'];

  constructor(
    netClient: NetClient,
    yourPlayerId: string,
    initialState: MatchState,
    serverTick: number
  ) {
    this.netClient = netClient;
    this.localPlayerId = yourPlayerId;
    this.baseState = structuredClone(initialState);
    this.localTick = serverTick;
    this.serverTick = serverTick;
    this.lastKnownPhase = initialState.phase;

    const localPlayer =
      this.baseState.players.find((p) => p.id === yourPlayerId) ?? this.baseState.players[0];
    this.predictor = new LocalPredictor(localPlayer);
  }

  public getLocalTeam(): TeamId {
    const local = this.baseState.players.find((p) => p.id === this.localPlayerId);
    return local?.team ?? 'A';
  }

  /** Called by NetClient callback when an authoritative snapshot arrives */
  public onSnapshot(
    tick: number,
    lastProcessedSeq: number,
    snapshot: MatchSnapshot,
    receivedAtMs: number
  ): void {
    this.serverTick = tick;
    this.snapshotBuffer.push(tick, snapshot, receivedAtMs);

    const authLocal = snapshot.players.find((p) => p.id === this.localPlayerId);
    if (!authLocal) return;

    const side = snapshot.teamSides[authLocal.team];
    const restrictBehindBaseline =
      snapshot.phase === 'serve_ready' && snapshot.activeServerId === this.localPlayerId;
    const freezeMovement =
      snapshot.phase === 'point_scored' ||
      snapshot.phase === 'set_over' ||
      snapshot.phase === 'match_over';

    const slowScale = snapshot.spikeCharge?.useSlowMo
      ? GAME_CONFIG.touch.spike.spikeSlowMoTimeScale
      : 1.0;
    const stepDt = (1 / GAME_CONFIG.tickRate) * slowScale;
    const isLocalChargingSpike = snapshot.spikeCharge?.playerId === this.localPlayerId;

    // Snap immediately when transitioning into serve_ready (rally reset / new point) or during attacker hand-pin
    if ((snapshot.phase === 'serve_ready' && this.lastKnownPhase !== 'serve_ready') || isLocalChargingSpike) {
      this.predictor.reconcile(authLocal, lastProcessedSeq, stepDt, {
        courtSide: side,
        restrictBehindBaseline,
        freezeMovement: true,
      });
    } else {
      this.predictor.reconcile(authLocal, lastProcessedSeq, stepDt, {
        courtSide: side,
        restrictBehindBaseline,
        freezeMovement,
      });
    }
    this.lastKnownPhase = snapshot.phase;
  }

  /** Called by NetClient callback when authoritative reliable SimEvents arrive */
  public onEvents(_tick: number, events: SimEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'touch' && ev.touch) {
        this.baseState.lastTouchEvent = ev.touch;
      } else if (ev.type === 'point' && ev.point) {
        this.baseState.lastPointBanner = ev.point;
      }
      this.queuedEvents.push(ev);
    }
  }

  public onMatchEnd(finalState: MatchState): void {
    this.baseState = structuredClone(finalState);
  }

  public step(simDt: number, humanInput: PlayerInput, _realDt?: number): SimEvent[] {
    this.localTick++;

    const latestSnap = this.snapshotBuffer.getLatest()?.state;
    const phase = latestSnap?.phase ?? this.baseState.phase;
    const teamSides = latestSnap?.teamSides ?? this.baseState.teamSides;
    const activeServerId = latestSnap?.activeServerId ?? this.baseState.activeServerId;
    const localTeam = this.getLocalTeam();
    const courtSide = teamSides[localTeam];

    const restrictBehindBaseline =
      phase === 'serve_ready' && activeServerId === this.localPlayerId;
    const freezeMovement =
      phase === 'point_scored' || phase === 'set_over' || phase === 'match_over';

    const { redundantBatch } = this.predictor.predictTick(humanInput, this.localTick, simDt, {
      courtSide,
      restrictBehindBaseline,
      freezeMovement,
    });

    this.netClient.sendInputs(redundantBatch);

    const out = this.queuedEvents;
    this.queuedEvents = [];
    return out;
  }

  public getRenderState(nowMs = performance.now()): MatchState {
    const interpolated = this.snapshotBuffer.applyInterpolated(
      this.baseState,
      nowMs,
      this.localPlayerId
    );

    // Substitute local player with crisp locally-predicted & reconciled state
    const predLocal = this.predictor.getPredictedPlayer();
    const idx = interpolated.players.findIndex((p) => p.id === this.localPlayerId);
    if (idx >= 0) {
      interpolated.players[idx] = {
        ...interpolated.players[idx],
        position: { ...predLocal.position },
        velocity: { ...predLocal.velocity },
        facingYaw: predLocal.facingYaw,
        isGrounded: predLocal.isGrounded,
        diveTimer: predLocal.diveTimer,
        diveRecoveryTimer: predLocal.diveRecoveryTimer,
        diveDirX: predLocal.diveDirX,
        diveDirZ: predLocal.diveDirZ,
        isBlocking: predLocal.isBlocking,
        setCharging: predLocal.setCharging,
        setCharge: predLocal.setCharge,
        setChargeDir: predLocal.setChargeDir,
        releasedSetPower: predLocal.releasedSetPower,
        setAimTarget: { ...predLocal.setAimTarget },
      };
    }

    // Clear point banner once back in serve_ready or rally
    if (interpolated.phase === 'serve_ready' || interpolated.phase === 'rally') {
      interpolated.lastPointBanner = null;
    }

    return interpolated;
  }

  public getNetDebugStats(): NetDebugStats {
    return {
      status: this.netClient.getStatus(),
      rttMs: this.netClient.rttMs,
      serverTick: this.serverTick,
      localTick: this.localTick,
      snapshotsPerSec: this.netClient.getSnapshotsPerSec(),
      avgPacketBytes: this.netClient.getAvgPacketBytes(),
      pendingInputs: this.predictor.getPendingCount(),
      predictionErrorMeters: this.predictor.lastErrorMeters,
      authGhostPos: this.predictor.lastAuthPos,
      simLatencyMs: this.netClient.simSettings.latencyMs,
      simLossPercent: this.netClient.simSettings.lossPercent,
    };
  }

  public restartRally(): SimEvent[] {
    // Disabled in online mode (authoritative server owns rally lifecycle)
    return [];
  }

  public dispose(): void {
    this.snapshotBuffer.reset();
    this.queuedEvents = [];
  }
}
