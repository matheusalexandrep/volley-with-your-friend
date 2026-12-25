import { ClientInputQueue } from '../../server/ClientSession';
import { BotController } from '../ai/BotController';
import { GAME_CONFIG } from '../game/config';
import type {
  MatchConfig,
  MatchState,
  PlayerInput,
  PlayerSlotSeed,
  SimEvent,
  TeamId,
  Vec3,
} from '../game/types';
import { encodeCompactSnapshot } from '../net/compactCodec';
import type { ConnectionStatus } from '../net/NetClient';
import type { OnlineTransport, P2PMesh } from '../net/P2PMesh';
import { LocalPredictor } from '../net/Prediction';
import type {
  InputCommand,
  MatchSnapshot,
  RoomStatePayload,
} from '../net/protocol';
import { SnapshotBuffer } from '../net/SnapshotBuffer';
import { MatchSim } from '../sim/MatchSim';

export interface NetDebugStats {
  status: ConnectionStatus;
  transportKind?: 'server' | 'p2p_host' | 'p2p_guest';
  rttMs: number;
  interpDelayMs?: number;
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
  flushInputs?(): void;
  flushSnapshots?(nowMs?: number): void;
  getQuickPhaseState?(): {
    phase: MatchState['phase'];
    spikeCharge: MatchState['spikeCharge'];
    teamSides: MatchState['teamSides'];
  };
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

  private readonly transport: OnlineTransport;
  private readonly snapshotBuffer: SnapshotBuffer;
  private readonly predictor: LocalPredictor;

  private baseState: MatchState;
  private localTick: number;
  private serverTick: number;
  private queuedEvents: SimEvent[] = [];
  private pendingOutboundInputs: InputCommand[] = [];
  private lastKnownPhase: MatchState['phase'];

  constructor(
    transport: OnlineTransport,
    yourPlayerId: string,
    initialState: MatchState,
    serverTick: number
  ) {
    this.transport = transport;
    this.snapshotBuffer = new SnapshotBuffer(transport.transportKind === 'p2p_guest');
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
    // Drop stale/out-of-order UDP snapshots before running reconciliation replay
    if (this.serverTick > 0 && tick <= this.serverTick) return;
    this.serverTick = tick;
    if (Math.abs(this.localTick - tick) > 25) {
      this.localTick = tick;
    }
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
      : snapshot.postSpikeSlowMoTimer > 0
        ? GAME_CONFIG.touch.spike.postSpikeSlowMoTimeScale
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

    const postSpikeScale =
      !latestSnap?.spikeCharge?.useSlowMo && (latestSnap?.postSpikeSlowMoTimer ?? 0) > 0
        ? GAME_CONFIG.touch.spike.postSpikeSlowMoTimeScale
        : 1.0;
    const { redundantBatch } = this.predictor.predictTick(
      humanInput,
      this.localTick,
      simDt * postSpikeScale,
      {
        courtSide,
        restrictBehindBaseline,
        freezeMovement,
      }
    );

    // Merge into per-frame outbound batch (deduped by seq) so multi-step frames never flood 5× packets in 1 ms
    for (const cmd of redundantBatch) {
      if (!this.pendingOutboundInputs.some((c) => c.seq === cmd.seq)) {
        this.pendingOutboundInputs.push(cmd);
      }
    }
    while (this.pendingOutboundInputs.length > 6) {
      this.pendingOutboundInputs.shift();
    }

    const out = this.queuedEvents;
    this.queuedEvents = [];
    return out;
  }

  /** Flushes all predicted inputs accumulated during this frame as a single compact packet */
  public flushInputs(): void {
    if (this.pendingOutboundInputs.length === 0) return;
    this.transport.sendInputs(this.pendingOutboundInputs);
    this.pendingOutboundInputs = [];
  }

  /** Zero-allocation phase/spikeCharge/teamSides lookup for onFixedTick & mousemove aim projection */
  public getQuickPhaseState(): {
    phase: MatchState['phase'];
    spikeCharge: MatchState['spikeCharge'];
    teamSides: MatchState['teamSides'];
  } {
    const latest = this.snapshotBuffer.getLatest()?.state;
    return {
      phase: latest?.phase ?? this.baseState.phase,
      spikeCharge: latest?.spikeCharge ?? this.baseState.spikeCharge,
      teamSides: latest?.teamSides ?? this.baseState.teamSides,
    };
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
      status: this.transport.getStatus(),
      transportKind: this.transport.transportKind,
      rttMs: this.transport.rttMs,
      interpDelayMs: this.snapshotBuffer.getEffectiveDelayMs(),
      serverTick: this.serverTick,
      localTick: this.localTick,
      snapshotsPerSec: this.transport.getSnapshotsPerSec(),
      avgPacketBytes: this.transport.getAvgPacketBytes(),
      pendingInputs: this.predictor.getPendingCount(),
      predictionErrorMeters: this.predictor.lastErrorMeters,
      authGhostPos: this.predictor.lastAuthPos,
      simLatencyMs: this.transport.simSettings.latencyMs,
      simLossPercent: this.transport.simSettings.lossPercent,
    };
  }

  public restartRally(): SimEvent[] {
    // Disabled in online mode (authoritative server/host owns rally lifecycle)
    return [];
  }

  public dispose(): void {
    this.snapshotBuffer.reset();
    this.queuedEvents = [];
  }
}

interface GuestBinding {
  clientId: string;
  playerId: string;
  name: string;
  queue: ClientInputQueue;
  connected: boolean;
}

/**
 * Direct WebRTC P2P Host Session (runs authoritative 60 Hz MatchSim locally at 0 ms for the host,
 * exchanging inputs & 30 Hz UDP snapshots directly with friends Brazil <-> Brazil at ~15-50 ms!).
 */
export class P2PHostSession implements GameSession {
  public readonly mode = 'online' as const;
  public readonly localPlayerId: string;

  private readonly mesh: P2PMesh;
  private readonly sim: MatchSim;
  private readonly bots = new BotController();
  private readonly guests = new Map<string, GuestBinding>();
  private readonly onMatchEnded?: (finalState: MatchState) => void;

  private snapshotAccumSec = 0;
  private readonly snapshotIntervalSec = 1 / 30; // Crisp 30 Hz compact UDP snapshots (~307-550 B, ~9-16 KB/s!)
  private readonly minSnapshotIntervalMs = 31; // Real wall-clock floor (~30 Hz max even during low-FPS multi-tick bursts)
  private snapshotDirty = false;
  private snapshotMetaDirty = false;
  private lastSnapshotSentMs = 0;
  private usesFrameFlush = false;
  private sentSnapshotTimes: number[] = [];
  private matchEnded = false;
  private lastBroadcastPhase = '';
  private lastBroadcastScoreKey = '';

  constructor(
    mesh: P2PMesh,
    room: RoomStatePayload,
    hostClientId: string,
    onMatchEnded?: (finalState: MatchState) => void
  ) {
    this.mesh = mesh;
    this.onMatchEnded = onMatchEnded;

    const slotSeeds: PlayerSlotSeed[] = [];
    let hostPlayerId = 'A-0';

    for (const slot of room.slots) {
      const playerId = `${slot.team}-${slot.slotIndex}`;
      if (!slot.isBot && slot.clientId === hostClientId) {
        hostPlayerId = playerId;
        slotSeeds.push({
          team: slot.team,
          slotIndex: slot.slotIndex,
          name: slot.name,
          controller: 'local',
        });
      } else if (!slot.isBot && slot.clientId && slot.connected) {
        slotSeeds.push({
          team: slot.team,
          slotIndex: slot.slotIndex,
          name: slot.name,
          controller: 'remote',
        });
        this.guests.set(slot.clientId, {
          clientId: slot.clientId,
          playerId,
          name: slot.name,
          queue: new ClientInputQueue(),
          connected: true,
        });
      } else {
        slotSeeds.push({
          team: slot.team,
          slotIndex: slot.slotIndex,
          name: slot.name === 'Vazio' ? `Bot ${slot.team}${slot.slotIndex + 1}` : slot.name,
          controller: 'bot',
        });
      }
    }

    this.localPlayerId = hostPlayerId;

    const matchCfg: MatchConfig = {
      playerName: 'Online P2P',
      teamFormat: room.config.teamFormat,
      difficulty: room.config.difficulty,
      pointsPerSet: room.config.pointsPerSet,
      bestOf: room.config.bestOf,
      switchSides: room.config.switchSides,
      slots: slotSeeds,
      teamNames: {
        A: 'Time A (Praia)',
        B: 'Time B (Sol)',
      },
    };

    this.sim = new MatchSim(matchCfg);
    this.sim.spikeSlowMoEnabled = true;

    // Broadcast authoritative initial state to every P2P guest over the reliable channel
    for (const guest of this.guests.values()) {
      this.mesh.sendToPeer(
        guest.clientId,
        {
          t: 'p2p_match_start',
          yourPlayerId: guest.playerId,
          initialState: this.sim.state,
          serverTick: this.sim.state.tick,
        },
        'reliable'
      );
    }
  }

  public getLocalTeam(): TeamId {
    return this.sim.getLocalPlayer(this.localPlayerId).team;
  }

  public setSpikeSlowMoEnabled(enabled: boolean): void {
    this.sim.spikeSlowMoEnabled = enabled;
  }

  public onGuestInputs(clientId: string, inputs: InputCommand[]): void {
    const g = this.guests.get(clientId);
    if (!g || !g.connected) return;
    g.queue.enqueueBatch(inputs);
  }

  public onGuestDisconnected(clientId: string): void {
    const g = this.guests.get(clientId);
    if (!g) return;
    g.connected = false;
    this.sim.setPlayerController(g.playerId, 'bot', `${g.name} (Bot)`);
  }

  public step(simDt: number, humanInput: PlayerInput, realDt = simDt): SimEvent[] {
    if (this.matchEnded) return [];

    const inputs = new Map<string, PlayerInput>();
    inputs.set(this.localPlayerId, humanInput);

    for (const g of this.guests.values()) {
      if (g.connected) {
        inputs.set(g.playerId, g.queue.consumeForTick());
      }
    }

    const botInputs = this.bots.computeInputs(this.sim.state, simDt);
    for (const [pid, inp] of botInputs) {
      if (!inputs.has(pid)) {
        inputs.set(pid, inp);
      }
    }

    const events = this.sim.step(inputs, simDt, realDt);

    if (events.length > 0 && this.guests.size > 0) {
      this.mesh.broadcastToGuests(
        {
          t: 'p2p_events',
          tick: this.sim.state.tick,
          events,
        },
        'reliable'
      );
    }

    this.snapshotAccumSec += realDt;
    const scoreKey = `${this.sim.state.score.A}-${this.sim.state.score.B}-${this.sim.state.setsWon.A}-${this.sim.state.setsWon.B}`;
    const metaChanged =
      this.sim.state.phase !== this.lastBroadcastPhase || scoreKey !== this.lastBroadcastScoreKey;
    if (metaChanged) {
      this.snapshotMetaDirty = true;
    }
    if (
      this.guests.size > 0 &&
      (this.snapshotAccumSec >= this.snapshotIntervalSec - 1e-6 || events.length > 0 || metaChanged)
    ) {
      this.snapshotDirty = true;
      // Headless unit tests step() without calling flushSnapshots(); browser runtime flushes once per render frame
      if (!this.usesFrameFlush) {
        this.emitSnapshotNow(performance.now(), scoreKey);
      }
    }

    if (this.sim.state.phase === 'match_over' && !this.matchEnded) {
      this.matchEnded = true;
      this.mesh.broadcastToGuests(
        {
          t: 'p2p_match_end',
          finalState: this.sim.state,
        },
        'reliable'
      );
      this.onMatchEnded?.(this.sim.state);
    }

    return events;
  }

  /** Called once per render frame so low-FPS catch-up ticks never burst multiple snapshots in 1 ms */
  public flushSnapshots(nowMs = performance.now()): void {
    this.usesFrameFlush = true;
    if (this.matchEnded || this.guests.size === 0 || !this.snapshotDirty) return;
    if (!this.snapshotMetaDirty && nowMs - this.lastSnapshotSentMs < this.minSnapshotIntervalMs) {
      return;
    }
    const scoreKey = `${this.sim.state.score.A}-${this.sim.state.score.B}-${this.sim.state.setsWon.A}-${this.sim.state.setsWon.B}`;
    this.emitSnapshotNow(nowMs, scoreKey);
  }

  private emitSnapshotNow(nowMs: number, scoreKey: string): void {
    const includeMeta = this.snapshotMetaDirty;
    this.snapshotAccumSec = 0;
    this.snapshotDirty = false;
    this.snapshotMetaDirty = false;
    this.lastSnapshotSentMs = nowMs;
    this.lastBroadcastPhase = this.sim.state.phase;
    this.lastBroadcastScoreKey = scoreKey;
    const compact = encodeCompactSnapshot(this.sim.state, includeMeta);
    let sentAny = false;
    for (const g of this.guests.values()) {
      if (!g.connected) continue;
      if (
        this.mesh.sendToPeer(
          g.clientId,
          {
            t: 'p2p_snap_c',
            tick: this.sim.state.tick,
            seq: g.queue.lastProcessedSeq,
            s: compact,
          },
          'realtime'
        )
      ) {
        sentAny = true;
      }
    }
    if (sentAny) {
      this.sentSnapshotTimes.push(nowMs);
    }
  }

  public getRenderState(): MatchState {
    return this.sim.state;
  }

  public getNetDebugStats(): NetDebugStats {
    const cutoff = performance.now() - 1000;
    while (this.sentSnapshotTimes.length > 0 && this.sentSnapshotTimes[0] < cutoff) {
      this.sentSnapshotTimes.shift();
    }
    return {
      status: 'connected',
      transportKind: 'p2p_host',
      rttMs: 0,
      interpDelayMs: 0,
      serverTick: this.sim.state.tick,
      localTick: this.sim.state.tick,
      snapshotsPerSec: this.sentSnapshotTimes.length,
      avgPacketBytes: this.mesh.getAvgPacketBytes(),
      pendingInputs: 0,
      predictionErrorMeters: 0,
      authGhostPos: null,
      simLatencyMs: this.mesh.simSettings.latencyMs,
      simLossPercent: this.mesh.simSettings.lossPercent,
    };
  }

  public restartRally(): SimEvent[] {
    return [];
  }

  public dispose(): void {
    this.bots.reset();
    this.guests.clear();
  }
}
