import { describe, expect, it } from 'vitest';
import { ClientInputQueue } from '../../server/ClientSession';
import { GAME_CONFIG } from '../game/config';
import { createEmptyInput, type PlayerInput, type PlayerState } from '../game/types';
import { LocalPredictor } from '../net/Prediction';
import type { InputCommand, SnapshotPlayer } from '../net/protocol';
import { stepPlayer } from '../sim/PlayerSim';

function makePlayer(id = 'A-0'): PlayerState {
  return {
    id,
    name: 'Tester',
    team: 'A',
    slotIndex: 0,
    controller: 'local',
    position: { x: 0, y: 0, z: 5 },
    velocity: { x: 0, y: 0, z: 0 },
    facingYaw: Math.PI,
    isGrounded: true,
    diveTimer: 0,
    diveRecoveryTimer: 0,
    diveCooldownTimer: 0,
    diveDirX: 0,
    diveDirZ: -1,
    touchCooldown: 0,
    primaryBufferTimer: 0,
    secondaryBufferTimer: 0,
    setCharging: false,
    setCharge: 0,
    setChargeDir: 1,
    releasedSetPower: 0.45,
    setAimTarget: { x: 0, y: 0.04, z: 1.35 },
    lastAction: 'none',
    actionAnimTimer: 0,
    isBlocking: false,
    isFrontRow: true,
    carryContactTimer: 0,
    aiRole: 'Fundo',
    aiState: 'idle',
    aiTargetX: 0,
    aiTargetZ: 5,
  };
}

describe('ClientInputQueue & LocalPredictor Reconciliation', () => {
  it('deduplicates redundant packets, survives loss/reordering, and never duplicates or drops edge actions', () => {
    const queue = new ClientInputQueue();

    const mkCmd = (seq: number, overrides: Partial<PlayerInput>): InputCommand => ({
      seq,
      tick: seq,
      input: { ...createEmptyInput(), moveX: 1, ...overrides },
    });

    // Packet 0 arrives with seq 0 (jump edge = true)
    const cmd0 = mkCmd(0, { jump: true });
    // Packet 1 (seq 1: primaryAction = true) is DROPPED!
    const cmd1 = mkCmd(1, { primaryAction: true });
    // Packet 2 arrives carrying redundant [cmd0, cmd1, cmd2]
    const cmd2 = mkCmd(2, { dive: false });
    // Packet 3 arrives OUT OF ORDER before packet 2!
    const cmd3 = mkCmd(3, { secondaryAction: true });

    queue.enqueueBatch([cmd0]);
    const out0 = queue.consumeForTick();
    expect(out0.jump).toBe(true);
    expect(queue.lastProcessedSeq).toBe(0);

    // Starvation tick while packet 1 was lost -> MUST NOT re-fire jump!
    const starved = queue.consumeForTick();
    expect(starved.jump).toBe(false);
    expect(starved.primaryAction).toBe(false);
    expect(starved.moveX).toBe(1); // continuous movement held cleanly

    // Packet 3 arrives early, then Packet 2 arrives with redundant [cmd0, cmd1, cmd2]
    queue.enqueueBatch([cmd1, cmd2, cmd3]);
    queue.enqueueBatch([cmd0, cmd1, cmd2]); // cmd0 ignored because seq <= lastProcessedSeq

    const consumed: PlayerInput[] = [];
    while (queue.getPendingCount() > 0) {
      consumed.push(queue.consumeForTick());
    }

    // Total primaryAction triggers across all ticks must be strictly 1, secondaryAction strictly 1, jump strictly 1
    const primaryCount = consumed.filter((c) => c.primaryAction).length;
    const secondaryCount = consumed.filter((c) => c.secondaryAction).length;
    const extraJumpCount = consumed.filter((c) => c.jump).length;

    expect(primaryCount).toBe(1);
    expect(secondaryCount).toBe(1);
    expect(extraJumpCount).toBe(0);
    expect(queue.lastProcessedSeq).toBe(3);
  });

  it('reconciles predicted local player cleanly with authoritative server snapshot + pending inputs', () => {
    const dt = 1 / GAME_CONFIG.tickRate;
    const initial = makePlayer('A-0');
    const predictor = new LocalPredictor(initial);
    const serverPlayer = makePlayer('A-0');

    const opts = {
      courtSide: 1 as const,
      restrictBehindBaseline: false,
      freezeMovement: false,
    };

    // Client predicts 10 ticks moving right + jumping on tick 2
    const sentInputs: InputCommand[] = [];
    for (let t = 0; t < 10; t++) {
      const inp: PlayerInput = {
        ...createEmptyInput(),
        moveX: 1,
        moveZ: 0.5,
        jump: t === 2,
      };
      const { command } = predictor.predictTick(inp, t, dt, opts);
      sentInputs.push(command);
    }

    // Server has only processed up to seq 5 so far
    for (let i = 0; i <= 5; i++) {
      stepPlayer(serverPlayer, sentInputs[i].input, dt, opts);
    }

    const authSnap: SnapshotPlayer = { ...serverPlayer, position: { ...serverPlayer.position }, velocity: { ...serverPlayer.velocity } };
    predictor.reconcile(authSnap, 5, dt, opts);

    // Since client and server run identical stepPlayer, replaying seq 6..9 yields ~0 error!
    expect(predictor.getPendingCount()).toBe(4);
    expect(predictor.lastErrorMeters).toBeLessThan(0.001);

    // Now simulate server divergence (e.g. teleported on rally reset) -> snaps cleanly!
    const resetSnap: SnapshotPlayer = {
      ...authSnap,
      position: { x: 0, y: 0, z: 9.35 },
      velocity: { x: 0, y: 0, z: 0 },
    };
    predictor.reconcile(resetSnap, 9, dt, { ...opts, freezeMovement: true });
    expect(predictor.getPendingCount()).toBe(0);
    expect(predictor.getPredictedPlayer().position.z).toBeCloseTo(9.35, 3);
  });
});
