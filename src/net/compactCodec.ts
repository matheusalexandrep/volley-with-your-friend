import type {
  MatchPhase,
  MatchState,
  PlayerInput,
  TeamId,
  TouchType,
} from '../game/types';
import type { InputCommand, MatchSnapshot, SnapshotPlayer } from './protocol';

type PlayerAction = TouchType | 'dive' | 'none';

const PHASES: readonly MatchPhase[] = [
  'serve_ready',
  'serve_toss',
  'rally',
  'point_scored',
  'set_over',
  'match_over',
];

const ACTIONS: readonly PlayerAction[] = [
  'none',
  'bump',
  'set',
  'spike',
  'tip',
  'block',
  'serve_underhand',
  'serve_jump',
  'dive',
];

const TOUCH_TYPES: readonly (TouchType | 'none')[] = [
  'none',
  'bump',
  'set',
  'spike',
  'tip',
  'block',
  'serve_underhand',
  'serve_jump',
];

function r2(v: number): number {
  return Math.round(v * 100) / 100;
}

function r3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

/**
 * Compact wire tuple for a single client InputCommand (~42 bytes vs ~210 bytes in verbose JSON).
 * [seq, tick, moveX, moveZ, flagsBitmask, aimX, aimDepth, setTargetX, setTargetZ]
 */
export type CompactInputTuple = [
  number, // 0: seq
  number, // 1: tick
  number, // 2: moveX
  number, // 3: moveZ
  number, // 4: bitmask (jump=1, dive=2, priAct=4, priHeld=8, secAct=16, secHeld=32)
  number, // 5: aimX
  number, // 6: aimDepth
  number, // 7: setTargetX
  number, // 8: setTargetZ
];

export function encodeCompactInput(cmd: InputCommand): CompactInputTuple {
  const i = cmd.input;
  const bits =
    (i.jump ? 1 : 0) |
    (i.dive ? 2 : 0) |
    (i.primaryAction ? 4 : 0) |
    (i.primaryHeld ? 8 : 0) |
    (i.secondaryAction ? 16 : 0) |
    (i.secondaryHeld ? 32 : 0);
  return [
    cmd.seq,
    cmd.tick,
    r3(i.moveX),
    r3(i.moveZ),
    bits,
    r3(i.aimX),
    r3(i.aimDepth),
    r3(i.setTargetX),
    r3(i.setTargetZ),
  ];
}

export function decodeCompactInput(tuple: CompactInputTuple): InputCommand | null {
  if (!Array.isArray(tuple) || tuple.length < 9) return null;
  const [seq, tick, moveX, moveZ, bits, aimX, aimDepth, setTargetX, setTargetZ] = tuple;
  if (
    !Number.isInteger(seq) ||
    seq < 0 ||
    !Number.isInteger(tick) ||
    tick < 0 ||
    typeof bits !== 'number'
  ) {
    return null;
  }
  const input: PlayerInput = {
    moveX: typeof moveX === 'number' && Number.isFinite(moveX) ? moveX : 0,
    moveZ: typeof moveZ === 'number' && Number.isFinite(moveZ) ? moveZ : 0,
    jump: (bits & 1) !== 0,
    dive: (bits & 2) !== 0,
    primaryAction: (bits & 4) !== 0,
    primaryHeld: (bits & 8) !== 0,
    secondaryAction: (bits & 16) !== 0,
    secondaryHeld: (bits & 32) !== 0,
    aimX: typeof aimX === 'number' && Number.isFinite(aimX) ? aimX : 0,
    aimDepth: typeof aimDepth === 'number' && Number.isFinite(aimDepth) ? aimDepth : 0,
    setTargetX: typeof setTargetX === 'number' && Number.isFinite(setTargetX) ? setTargetX : 0,
    setTargetZ: typeof setTargetZ === 'number' && Number.isFinite(setTargetZ) ? setTargetZ : 0.3,
  };
  return { seq, tick, input };
}

/**
 * Compact wire representation of MatchSnapshot (~550-750 bytes for 2v2 instead of ~3340 bytes).
 * Static fields (player names, aiRole, setHistory, stats) are preserved from baseState unless changed.
 */
export interface CompactSnapshotWire {
  /** Header: [tick, elapsed, phaseIdx, phaseTimer, sideA, scoreA, scoreB, setsA, setsB, curSet, srvTeamIdx, srvId, srvChg, srvBits, srvAx, srvAz, srvTh, srvTx, srvTz, srvClk, curSideIdx, touches, lastTouchPid, postSlow, winnerIdx] */
  h: [
    number,
    number,
    number,
    number,
    1 | -1,
    number,
    number,
    number,
    number,
    number,
    0 | 1,
    string,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    0 | 1,
    number,
    string | null,
    number,
    0 | 1 | 2,
  ];
  /** Ball: [px, py, pz, vx, vy, vz, sx, sy, sz, bits, lastTeamIdx, lastPid, lastTouchIdx] */
  b: [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    0 | 1 | 2,
    string | null,
    number,
  ];
  /** Players: [id, px, py, pz, vx, vy, vz, yaw, bits, dt, dr, dc, ddx, ddz, tc, sc, sax, saz, actIdx, aat, ctrlIdx, aiState] */
  p: Array<
    [
      string,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      0 | 1 | 2,
      string,
    ]
  >;
  /** Optional active spikeCharge */
  sc?: MatchSnapshot['spikeCharge'];
  /** Optional incomingSpikeTarget */
  it?: MatchSnapshot['incomingSpikeTarget'];
  /** Optional stats + setHistory (sent on point/set changes to keep steady rally ticks tiny) */
  st?: MatchSnapshot['stats'];
  sh?: MatchSnapshot['setHistory'];
}

export function encodeCompactSnapshot(
  state: MatchState,
  includeMeta = false
): CompactSnapshotWire {
  const phaseIdx = Math.max(0, PHASES.indexOf(state.phase));
  const srvBits =
    (state.serveCharging ? 1 : 0) |
    (state.serveTossed ? 2 : 0) |
    (state.serveTossCharging ? 4 : 0);
  const winnerIdx: 0 | 1 | 2 = state.winner === 'A' ? 1 : state.winner === 'B' ? 2 : 0;

  const ballBits =
    (state.ball.inPlay ? 1 : 0) |
    (state.ball.crossedNetSinceServe ? 2 : 0) |
    (state.ball.isServeBall ? 4 : 0) |
    (state.ball.simultaneousNetContest ? 8 : 0);
  const lastTeamIdx: 0 | 1 | 2 =
    state.ball.lastTouchedByTeam === 'A' ? 1 : state.ball.lastTouchedByTeam === 'B' ? 2 : 0;
  const lastTouchIdx = Math.max(
    0,
    TOUCH_TYPES.indexOf(state.ball.lastTouchType ?? 'none')
  );

  const wire: CompactSnapshotWire = {
    h: [
      state.tick,
      r2(state.elapsedSec),
      phaseIdx,
      r2(state.phaseTimer),
      state.teamSides.A,
      state.score.A,
      state.score.B,
      state.setsWon.A,
      state.setsWon.B,
      state.currentSet,
      state.servingTeam === 'A' ? 0 : 1,
      state.activeServerId,
      r3(state.serveCharge),
      srvBits,
      r3(state.serveAimTarget.x),
      r3(state.serveAimTarget.z),
      r3(state.serveTossHeight),
      r3(state.serveTossTarget.x),
      r3(state.serveTossTarget.z),
      r2(state.serveClockRemaining),
      state.currentSideTeam === 'A' ? 0 : 1,
      state.teamTouchCount,
      state.lastTouchPlayerId,
      r2(state.postSpikeSlowMoTimer),
      winnerIdx,
    ],
    b: [
      r3(state.ball.position.x),
      r3(state.ball.position.y),
      r3(state.ball.position.z),
      r3(state.ball.velocity.x),
      r3(state.ball.velocity.y),
      r3(state.ball.velocity.z),
      r2(state.ball.spin.x),
      r2(state.ball.spin.y),
      r2(state.ball.spin.z),
      ballBits,
      lastTeamIdx,
      state.ball.lastTouchedByPlayerId,
      lastTouchIdx,
    ],
    p: state.players.map((p) => {
      const pBits =
        (p.isGrounded ? 1 : 0) |
        (p.setCharging ? 2 : 0) |
        (p.isBlocking ? 4 : 0) |
        (p.isFrontRow ? 8 : 0);
      const actIdx = Math.max(0, ACTIONS.indexOf(p.lastAction));
      const ctrlIdx: 0 | 1 | 2 =
        p.controller === 'local' ? 0 : p.controller === 'remote' ? 1 : 2;
      return [
        p.id,
        r3(p.position.x),
        r3(p.position.y),
        r3(p.position.z),
        r3(p.velocity.x),
        r3(p.velocity.y),
        r3(p.velocity.z),
        r3(p.facingYaw),
        pBits,
        r3(p.diveTimer),
        r3(p.diveRecoveryTimer),
        r2(p.diveCooldownTimer),
        r2(p.diveDirX),
        r2(p.diveDirZ),
        r2(p.touchCooldown),
        r3(p.setCharge),
        r3(p.setAimTarget.x),
        r3(p.setAimTarget.z),
        actIdx,
        r3(p.actionAnimTimer),
        ctrlIdx,
        p.aiState,
      ];
    }),
  };

  if (state.spikeCharge) {
    wire.sc = {
      ...state.spikeCharge,
      power: r3(state.spikeCharge.power),
      realElapsedSec: r3(state.spikeCharge.realElapsedSec),
      durationSec: r2(state.spikeCharge.durationSec),
      timingOffsetSec: r3(state.spikeCharge.timingOffsetSec),
      predictedLanding: {
        x: r3(state.spikeCharge.predictedLanding.x),
        y: r3(state.spikeCharge.predictedLanding.y),
        z: r3(state.spikeCharge.predictedLanding.z),
      },
    };
  }
  if (state.incomingSpikeTarget) {
    wire.it = {
      ...state.incomingSpikeTarget,
      landingPos: {
        x: r3(state.incomingSpikeTarget.landingPos.x),
        y: r3(state.incomingSpikeTarget.landingPos.y),
        z: r3(state.incomingSpikeTarget.landingPos.z),
      },
    };
  }
  if (includeMeta || state.phase === 'point_scored' || state.phase === 'set_over' || state.phase === 'match_over') {
    wire.st = { A: { ...state.stats.A }, B: { ...state.stats.B } };
    wire.sh = state.setHistory.map((h) => ({ a: h.a, b: h.b }));
  }

  return wire;
}

export function decodeCompactSnapshot(
  wire: CompactSnapshotWire,
  baseState: MatchState
): MatchSnapshot {
  const h = wire.h;
  const b = wire.b;
  const sideA = h[4];
  const sideB: 1 | -1 = sideA === 1 ? -1 : 1;
  const srvBits = h[13];
  const ballBits = b[9];

  const basePlayers = new Map(baseState.players.map((pl) => [pl.id, pl]));
  const players: SnapshotPlayer[] = wire.p.map((pt) => {
    const id = pt[0];
    const baseP = basePlayers.get(id);
    const bits = pt[8];
    const team: TeamId = (id.startsWith('B') ? 'B' : 'A');
    const slotIndex = Number(id.split('-')[1] ?? baseP?.slotIndex ?? 0);
    const ctrl = pt[20] === 0 ? 'local' : pt[20] === 1 ? 'remote' : 'bot';
    return {
      id,
      name: baseP?.name ?? id,
      team,
      slotIndex,
      controller: ctrl,
      position: { x: pt[1], y: pt[2], z: pt[3] },
      velocity: { x: pt[4], y: pt[5], z: pt[6] },
      facingYaw: pt[7],
      isGrounded: (bits & 1) !== 0,
      diveTimer: pt[9],
      diveRecoveryTimer: pt[10],
      diveCooldownTimer: pt[11],
      diveDirX: pt[12],
      diveDirZ: pt[13],
      touchCooldown: pt[14],
      setCharging: (bits & 2) !== 0,
      setCharge: pt[15],
      setAimTarget: { x: pt[16], y: 0.04, z: pt[17] },
      lastAction: ACTIONS[pt[18]] ?? 'none',
      actionAnimTimer: pt[19],
      isBlocking: (bits & 4) !== 0,
      isFrontRow: (bits & 8) !== 0,
      aiRole: baseP?.aiRole ?? 'Player',
      aiState: pt[21],
      aiTargetX: baseP?.aiTargetX ?? 0,
      aiTargetZ: baseP?.aiTargetZ ?? 0,
    };
  });

  const lastTouch = TOUCH_TYPES[b[12]];

  return {
    tick: h[0],
    elapsedSec: h[1],
    phase: PHASES[h[2]] ?? 'serve_ready',
    phaseTimer: h[3],
    teamSides: { A: sideA, B: sideB },
    score: { A: h[5], B: h[6] },
    setsWon: { A: h[7], B: h[8] },
    currentSet: h[9],
    setHistory: wire.sh ? wire.sh.map((x) => ({ a: x.a, b: x.b })) : baseState.setHistory,
    servingTeam: h[10] === 0 ? 'A' : 'B',
    activeServerId: h[11],
    serveCharge: h[12],
    serveCharging: (srvBits & 1) !== 0,
    serveTossed: (srvBits & 2) !== 0,
    serveAimTarget: { x: h[14], y: 0.04, z: h[15] },
    serveTossCharging: (srvBits & 4) !== 0,
    serveTossHeight: h[16],
    serveTossTarget: { x: h[17], y: 0.04, z: h[18] },
    serveClockRemaining: h[19],
    currentSideTeam: h[20] === 0 ? 'A' : 'B',
    teamTouchCount: h[21],
    lastTouchPlayerId: h[22],
    ball: {
      position: { x: b[0], y: b[1], z: b[2] },
      velocity: { x: b[3], y: b[4], z: b[5] },
      spin: { x: b[6], y: b[7], z: b[8] },
      inPlay: (ballBits & 1) !== 0,
      crossedNetSinceServe: (ballBits & 2) !== 0,
      isServeBall: (ballBits & 4) !== 0,
      simultaneousNetContest: (ballBits & 8) !== 0,
      lastTouchedByTeam: b[10] === 1 ? 'A' : b[10] === 2 ? 'B' : null,
      lastTouchedByPlayerId: b[11],
      lastTouchType: lastTouch && lastTouch !== 'none' ? lastTouch : null,
    },
    players,
    stats: wire.st
      ? { A: { ...wire.st.A }, B: { ...wire.st.B } }
      : { A: { ...baseState.stats.A }, B: { ...baseState.stats.B } },
    spikeCharge: wire.sc ?? null,
    postSpikeSlowMoTimer: h[23],
    incomingSpikeTarget: wire.it ?? null,
    winner: h[24] === 1 ? 'A' : h[24] === 2 ? 'B' : null,
  };
}
