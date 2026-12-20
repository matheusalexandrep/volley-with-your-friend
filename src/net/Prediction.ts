import { GAME_CONFIG } from '../game/config';
import type { CourtSide, PlayerInput, PlayerState, Vec3 } from '../game/types';
import { distVec3, lerp } from '../sim/math';
import { stepPlayer } from '../sim/PlayerSim';
import type { InputCommand, SnapshotPlayer } from './protocol';

function clonePlayer(p: PlayerState): PlayerState {
  return {
    ...p,
    position: { ...p.position },
    velocity: { ...p.velocity },
    setAimTarget: { ...p.setAimTarget },
  };
}

function snapshotToPlayerState(sp: SnapshotPlayer): PlayerState {
  return {
    ...sp,
    controller: 'local',
    position: { ...sp.position },
    velocity: { ...sp.velocity },
    primaryBufferTimer: 0,
    secondaryBufferTimer: 0,
    setChargeDir: 1,
    releasedSetPower: sp.setCharge || 0.45,
    setAimTarget: { ...sp.setAimTarget },
    carryContactTimer: 0,
  };
}

/**
 * Client-side prediction & authoritative server reconciliation for the local player ONLY.
 * Runs the exact same `stepPlayer` physics as the server, retains unacknowledged inputs,
 * replays them on snapshot receipt, and smoothly corrects minor drift (snapping on large divergence).
 */
export class LocalPredictor {
  private predicted: PlayerState;
  private pending: InputCommand[] = [];
  private recentHistory: InputCommand[] = [];
  private nextSeq = 0;

  public lastErrorMeters = 0;
  public lastAuthPos: Vec3 | null = null;
  public lastAckedSeq = -1;

  constructor(initialPlayer: PlayerState) {
    this.predicted = clonePlayer(initialPlayer);
    this.predicted.controller = 'local';
  }

  public reset(player: PlayerState): void {
    this.predicted = clonePlayer(player);
    this.predicted.controller = 'local';
    this.pending = [];
    this.recentHistory = [];
    this.nextSeq = 0;
    this.lastErrorMeters = 0;
    this.lastAuthPos = { ...player.position };
    this.lastAckedSeq = -1;
  }

  public getPredictedPlayer(): PlayerState {
    return this.predicted;
  }

  public getPendingCount(): number {
    return this.pending.length;
  }

  /**
   * Advances local prediction by 1 fixed tick (60 Hz) and returns the redundant packet batch
   * (last `redundantInputs` commands) ready to send over WebSocket.
   */
  public predictTick(
    input: PlayerInput,
    localTick: number,
    dt: number,
    options: {
      courtSide: CourtSide;
      restrictBehindBaseline: boolean;
      freezeMovement: boolean;
    }
  ): { command: InputCommand; redundantBatch: InputCommand[] } {
    const r3 = (v: number) => Math.round(v * 1000) / 1000;
    const quantizedInput: PlayerInput = {
      ...input,
      moveX: r3(input.moveX),
      moveZ: r3(input.moveZ),
      aimX: r3(input.aimX),
      aimDepth: r3(input.aimDepth),
      setTargetX: r3(input.setTargetX),
      setTargetZ: r3(input.setTargetZ),
    };

    const command: InputCommand = {
      seq: this.nextSeq++,
      tick: localTick,
      input: quantizedInput,
    };

    this.pending.push(command);
    if (this.pending.length > 90) {
      this.pending.shift();
    }

    this.recentHistory.push(command);
    const maxRedundant = GAME_CONFIG.net.redundantInputs;
    while (this.recentHistory.length > maxRedundant) {
      this.recentHistory.shift();
    }

    stepPlayer(this.predicted, command.input, dt, {
      courtSide: options.courtSide,
      speedMultiplier: 1.0,
      restrictBehindBaseline: options.restrictBehindBaseline,
      freezeMovement: options.freezeMovement,
    });

    return {
      command,
      redundantBatch: this.recentHistory.map((c) => ({
        seq: c.seq,
        tick: c.tick,
        input: { ...c.input },
      })),
    };
  }

  /**
   * Reconciles local predicted player against authoritative server snapshot.
   * Discards acknowledged commands (seq <= lastProcessedSeq), replays unacknowledged ones,
   * and blends minor discrepancies smoothly (snapping if error > reconcileSnapThreshold).
   */
  public reconcile(
    authPlayer: SnapshotPlayer,
    lastProcessedSeq: number,
    dt: number,
    options: {
      courtSide: CourtSide;
      restrictBehindBaseline: boolean;
      freezeMovement: boolean;
    }
  ): void {
    this.lastAuthPos = { ...authPlayer.position };
    if (lastProcessedSeq > this.lastAckedSeq) {
      this.lastAckedSeq = lastProcessedSeq;
    }

    // Remove commands already processed by the authoritative server
    this.pending = this.pending.filter((cmd) => cmd.seq > lastProcessedSeq);

    // Re-simulate from authoritative state through every remaining unacknowledged command
    const replayed = snapshotToPlayerState(authPlayer);
    for (const cmd of this.pending) {
      stepPlayer(replayed, cmd.input, dt, {
        courtSide: options.courtSide,
        speedMultiplier: 1.0,
        restrictBehindBaseline: options.restrictBehindBaseline,
        freezeMovement: options.freezeMovement,
      });
    }

    const err = distVec3(this.predicted.position, replayed.position);
    this.lastErrorMeters = err;

    const { reconcileIgnoreError, reconcileSmoothFactor, reconcileSnapThreshold } = GAME_CONFIG.net;

    if (err >= reconcileSnapThreshold || options.freezeMovement) {
      // Large divergence (e.g., rally reset / serve teleport): snap cleanly
      this.predicted = replayed;
    } else if (err > reconcileIgnoreError) {
      // Smoothly pull visual position toward replayed authoritative trajectory
      this.predicted.position.x = lerp(this.predicted.position.x, replayed.position.x, reconcileSmoothFactor);
      this.predicted.position.y = lerp(this.predicted.position.y, replayed.position.y, reconcileSmoothFactor);
      this.predicted.position.z = lerp(this.predicted.position.z, replayed.position.z, reconcileSmoothFactor);
      this.predicted.velocity = { ...replayed.velocity };
      this.predicted.isGrounded = replayed.isGrounded;
      this.predicted.diveTimer = replayed.diveTimer;
      this.predicted.diveRecoveryTimer = replayed.diveRecoveryTimer;
      this.predicted.diveCooldownTimer = replayed.diveCooldownTimer;
      this.predicted.diveDirX = replayed.diveDirX;
      this.predicted.diveDirZ = replayed.diveDirZ;
      this.predicted.touchCooldown = replayed.touchCooldown;
      this.predicted.isBlocking = replayed.isBlocking;
    }

    // Always mirror authoritative animation/action cues (server decides touches & blocks)
    this.predicted.name = authPlayer.name;
    if (authPlayer.actionAnimTimer > this.predicted.actionAnimTimer) {
      this.predicted.lastAction = authPlayer.lastAction;
      this.predicted.actionAnimTimer = authPlayer.actionAnimTimer;
    }
  }
}
