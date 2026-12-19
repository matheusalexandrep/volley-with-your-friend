import { GAME_CONFIG } from '../game/config';
import type { BallState, MatchState, PlayerState, Vec3 } from '../game/types';
import { predictBallLanding, stepBallKinematics } from '../sim/BallPhysics';
import { clamp, lerp } from '../sim/math';
import type { MatchSnapshot, SnapshotPlayer } from './protocol';

interface TimedSnapshot {
  receivedAtMs: number;
  tick: number;
  state: MatchSnapshot;
}

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Buffers incoming 20-25 Hz authoritative snapshots and interpolates remote players
 * and the ball with adaptive jitter-aware delay (~48 ms on clean P2P, scaling up to
 * ~115 ms on jittery links) so motion stays crisp without artificial latency.
 * Caps ball extrapolation at max 1 snapshot interval and recomputes landing prediction locally.
 */
export class SnapshotBuffer {
  private readonly buffer: TimedSnapshot[] = [];
  private readonly maxSize = 24;
  private readonly minInterpDelayMs: number;
  private readonly maxInterpDelayMs: number;
  private readonly initialIntervalMs: number;
  private readonly initialDelayMs: number;
  private avgIntervalMs: number;
  private jitterMs = 5;
  private adaptiveDelayMs: number;
  private readonly maxExtrapSec =
    GAME_CONFIG.net.maxBallExtrapSnapshots / GAME_CONFIG.net.snapshotRateHz;

  constructor(isDirectP2P = false) {
    this.minInterpDelayMs = isDirectP2P ? 34 : 46;
    this.maxInterpDelayMs = isDirectP2P ? 100 : Math.max(115, GAME_CONFIG.net.interpDelayMs);
    this.initialIntervalMs = isDirectP2P ? 33 : 40;
    this.initialDelayMs = isDirectP2P ? 40 : 58;
    this.avgIntervalMs = this.initialIntervalMs;
    this.adaptiveDelayMs = this.initialDelayMs;
  }

  public reset(): void {
    this.buffer.length = 0;
    this.avgIntervalMs = this.initialIntervalMs;
    this.jitterMs = 5;
    this.adaptiveDelayMs = this.initialDelayMs;
  }

  public getEffectiveDelayMs(): number {
    return Math.round(this.adaptiveDelayMs);
  }

  public push(tick: number, state: MatchSnapshot, receivedAtMs: number): void {
    // Discard out-of-order stale snapshots
    if (this.buffer.length > 0 && tick <= this.buffer[this.buffer.length - 1].tick) {
      return;
    }
    if (this.buffer.length > 0) {
      const prev = this.buffer[this.buffer.length - 1];
      const deltaMs = receivedAtMs - prev.receivedAtMs;
      if (deltaMs > 5 && deltaMs < 250) {
        const err = Math.abs(deltaMs - this.avgIntervalMs);
        this.avgIntervalMs = this.avgIntervalMs * 0.85 + deltaMs * 0.15;
        this.jitterMs = this.jitterMs * 0.85 + err * 0.15;
        const target = clamp(
          this.avgIntervalMs * 1.15 + this.jitterMs * 2.0,
          this.minInterpDelayMs,
          this.maxInterpDelayMs
        );
        // Expand quickly on jitter spikes, relax gently back down when steady
        const rate = target > this.adaptiveDelayMs ? 0.3 : 0.08;
        this.adaptiveDelayMs = lerp(this.adaptiveDelayMs, target, rate);
      }
    }
    this.buffer.push({ receivedAtMs, tick, state });
    if (this.buffer.length > this.maxSize) {
      this.buffer.shift();
    }
  }

  public getLatest(): TimedSnapshot | null {
    return this.buffer.length > 0 ? this.buffer[this.buffer.length - 1] : null;
  }

  public getCount(): number {
    return this.buffer.length;
  }

  /**
   * Produces an interpolated MatchState blended onto `baseState` (preserving config, teamNames,
   * lastTouchEvent, lastPointBanner). The local player is overwritten separately by Prediction.
   */
  public applyInterpolated(
    baseState: MatchState,
    nowMs: number,
    localPlayerId: string
  ): MatchState {
    if (this.buffer.length === 0) return baseState;

    const latest = this.buffer[this.buffer.length - 1];
    const renderTime = nowMs - this.adaptiveDelayMs;

    // Find bracketing snapshots [prev, next] around renderTime
    let prev = this.buffer[0];
    let next = latest;
    let alpha = 1;
    let extrapSec = 0;

    if (this.buffer.length === 1 || renderTime <= this.buffer[0].receivedAtMs) {
      prev = this.buffer[0];
      next = this.buffer[0];
      alpha = 0;
    } else if (renderTime >= latest.receivedAtMs) {
      prev = latest;
      next = latest;
      alpha = 1;
      extrapSec = clamp((renderTime - latest.receivedAtMs) / 1000, 0, this.maxExtrapSec);
    } else {
      for (let i = 0; i < this.buffer.length - 1; i++) {
        const a = this.buffer[i];
        const b = this.buffer[i + 1];
        if (renderTime >= a.receivedAtMs && renderTime <= b.receivedAtMs) {
          prev = a;
          next = b;
          const span = Math.max(1, b.receivedAtMs - a.receivedAtMs);
          alpha = clamp((renderTime - a.receivedAtMs) / span, 0, 1);
          break;
        }
      }
    }

    const snapA = prev.state;
    const snapB = next.state;
    const discrete = latest.state;

    // Interpolate ball position & velocity (with bounded kinematics extrapolation if ahead of newest)
    const ballPos = lerpVec3(snapA.ball.position, snapB.ball.position, alpha);
    const ballVel = lerpVec3(snapA.ball.velocity, snapB.ball.velocity, alpha);
    const ballSpin = lerpVec3(snapA.ball.spin, snapB.ball.spin, alpha);

    if (extrapSec > 0.001 && discrete.ball.inPlay) {
      stepBallKinematics(ballPos, ballVel, extrapSec);
    }

    const ball: BallState = {
      position: ballPos,
      velocity: ballVel,
      spin: ballSpin,
      inPlay: discrete.ball.inPlay,
      lastTouchedByTeam: discrete.ball.lastTouchedByTeam,
      lastTouchedByPlayerId: discrete.ball.lastTouchedByPlayerId,
      lastTouchType: discrete.ball.lastTouchType,
      crossedNetSinceServe: discrete.ball.crossedNetSinceServe,
      isServeBall: discrete.ball.isServeBall,
      simultaneousNetContest: discrete.ball.simultaneousNetContest ?? false,
      prediction: baseState.ball.prediction,
    };
    ball.prediction = predictBallLanding(ball);

    // Map snapshots by playerId for interpolation
    const mapA = new Map<string, SnapshotPlayer>();
    for (const p of snapA.players) mapA.set(p.id, p);
    const mapB = new Map<string, SnapshotPlayer>();
    for (const p of snapB.players) mapB.set(p.id, p);

    const players: PlayerState[] = discrete.players.map((dp) => {
      const pa = mapA.get(dp.id) ?? dp;
      const pb = mapB.get(dp.id) ?? dp;
      const isLocal = dp.id === localPlayerId;
      return {
        id: dp.id,
        name: dp.name,
        team: dp.team,
        slotIndex: dp.slotIndex,
        controller: isLocal ? 'local' : dp.controller,
        position: lerpVec3(pa.position, pb.position, alpha),
        velocity: lerpVec3(pa.velocity, pb.velocity, alpha),
        facingYaw: lerpAngle(pa.facingYaw, pb.facingYaw, alpha),
        isGrounded: pb.isGrounded,
        diveTimer: lerp(pa.diveTimer, pb.diveTimer, alpha),
        diveRecoveryTimer: lerp(pa.diveRecoveryTimer, pb.diveRecoveryTimer, alpha),
        diveCooldownTimer: dp.diveCooldownTimer,
        diveDirX: pb.diveDirX,
        diveDirZ: pb.diveDirZ,
        touchCooldown: dp.touchCooldown,
        primaryBufferTimer: 0,
        secondaryBufferTimer: 0,
        setCharging: dp.setCharging,
        setCharge: dp.setCharge,
        setChargeDir: 1,
        releasedSetPower: dp.setCharge || 0.45,
        setAimTarget: { ...dp.setAimTarget },
        lastAction: pb.lastAction,
        actionAnimTimer: lerp(pa.actionAnimTimer, pb.actionAnimTimer, alpha),
        isBlocking: pb.isBlocking,
        isFrontRow: dp.isFrontRow ?? true,
        carryContactTimer: 0,
        aiRole: dp.aiRole,
        aiState: dp.aiState,
        aiTargetX: dp.aiTargetX,
        aiTargetZ: dp.aiTargetZ,
      };
    });

    return {
      ...baseState,
      tick: discrete.tick,
      elapsedSec: discrete.elapsedSec,
      phase: discrete.phase,
      phaseTimer: discrete.phaseTimer,
      teamSides: { ...discrete.teamSides },
      score: { ...discrete.score },
      setsWon: { ...discrete.setsWon },
      currentSet: discrete.currentSet,
      setHistory: discrete.setHistory.map((h) => ({ ...h })),
      servingTeam: discrete.servingTeam,
      activeServerId: discrete.activeServerId,
      serveCharge: discrete.serveCharge,
      serveCharging: discrete.serveCharging,
      serveTossed: discrete.serveTossed,
      serveAimTarget: { ...discrete.serveAimTarget },
      serveTossCharging: discrete.serveTossCharging ?? false,
      serveTossHeight: discrete.serveTossHeight ?? 0,
      serveTossTarget: discrete.serveTossTarget
        ? { ...discrete.serveTossTarget }
        : { ...baseState.serveTossTarget },
      serveClockRemaining: discrete.serveClockRemaining ?? GAME_CONFIG.serve.serveShotClockSec,
      serveTossUsed: discrete.serveTossed,
      currentSideTeam: discrete.currentSideTeam,
      teamTouchCount: discrete.teamTouchCount,
      lastTouchPlayerId: discrete.lastTouchPlayerId,
      firstTouchHardDefenseWindow: 0,
      players,
      ball,
      stats: {
        A: { ...discrete.stats.A },
        B: { ...discrete.stats.B },
      },
      spikeCharge: discrete.spikeCharge
        ? { ...discrete.spikeCharge, predictedLanding: { ...discrete.spikeCharge.predictedLanding } }
        : null,
      postSpikeSlowMoTimer: discrete.postSpikeSlowMoTimer ?? 0,
      incomingSpikeTarget: discrete.incomingSpikeTarget
        ? {
            ...discrete.incomingSpikeTarget,
            landingPos: { ...discrete.incomingSpikeTarget.landingPos },
          }
        : null,
      winner: discrete.winner,
    };
  }
}
