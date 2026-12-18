import { z } from 'zod';
import { GAME_CONFIG } from '../game/config';
import type {
  BestOfSets,
  BotDifficulty,
  CourtSide,
  MatchPhase,
  MatchState,
  PlayerControllerType,
  PlayerInput,
  PointsPerSet,
  SimEvent,
  SpikeChargeState,
  TeamFormat,
  TeamId,
  TeamStats,
  TouchType,
  Vec3,
} from '../game/types';

export const PROTOCOL_VERSION = GAME_CONFIG.net.protocolVersion;

export interface MatchConfigOnline {
  teamFormat: TeamFormat;
  difficulty: BotDifficulty;
  pointsPerSet: PointsPerSet;
  bestOf: BestOfSets;
  switchSides: boolean;
  isPublic: boolean;
  fillWithBots: boolean;
}

export interface RoomSlotInfo {
  team: TeamId;
  slotIndex: number;
  playerId: string;
  clientId: string | null;
  name: string;
  isBot: boolean;
  ready: boolean;
  connected: boolean;
  rttMs: number;
}

export type RoomPhase = 'lobby' | 'playing' | 'ended';

export interface RoomStatePayload {
  code: string;
  hostId: string;
  config: MatchConfigOnline;
  slots: RoomSlotInfo[];
  phase: RoomPhase;
  rematchVotes: string[];
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  teamFormat: TeamFormat;
  pointsPerSet: PointsPerSet;
  bestOf: BestOfSets;
  difficulty: BotDifficulty;
  fillWithBots: boolean;
  humanCount: number;
  maxPlayers: number;
  phase: RoomPhase;
}

export interface InputCommand {
  seq: number;
  tick: number;
  input: PlayerInput;
}

/** Compact authoritative player state transmitted in 25 Hz snapshots */
export interface SnapshotPlayer {
  id: string;
  name: string;
  team: TeamId;
  slotIndex: number;
  controller: PlayerControllerType;
  position: Vec3;
  velocity: Vec3;
  facingYaw: number;
  isGrounded: boolean;
  diveTimer: number;
  diveRecoveryTimer: number;
  diveCooldownTimer: number;
  diveDirX: number;
  diveDirZ: number;
  touchCooldown: number;
  setCharging: boolean;
  setCharge: number;
  setAimTarget: Vec3;
  lastAction: TouchType | 'dive' | 'none';
  actionAnimTimer: number;
  isBlocking: boolean;
  isFrontRow: boolean;
  aiRole: string;
  aiState: string;
  aiTargetX: number;
  aiTargetZ: number;
}

/** Compact authoritative match snapshot transmitted at 25 Hz */
export interface MatchSnapshot {
  tick: number;
  elapsedSec: number;
  phase: MatchPhase;
  phaseTimer: number;
  teamSides: Record<TeamId, CourtSide>;
  score: Record<TeamId, number>;
  setsWon: Record<TeamId, number>;
  currentSet: number;
  setHistory: Array<{ a: number; b: number }>;
  servingTeam: TeamId;
  activeServerId: string;
  serveCharge: number;
  serveCharging: boolean;
  serveTossed: boolean;
  serveAimTarget: Vec3;
  serveTossCharging: boolean;
  serveTossHeight: number;
  serveTossTarget: Vec3;
  serveClockRemaining: number;
  currentSideTeam: TeamId | null;
  teamTouchCount: number;
  lastTouchPlayerId: string | null;
  ball: {
    position: Vec3;
    velocity: Vec3;
    spin: Vec3;
    inPlay: boolean;
    lastTouchedByTeam: TeamId | null;
    lastTouchedByPlayerId: string | null;
    lastTouchType: TouchType | null;
    crossedNetSinceServe: boolean;
    isServeBall: boolean;
    simultaneousNetContest: boolean;
  };
  players: SnapshotPlayer[];
  stats: Record<TeamId, TeamStats>;
  spikeCharge: SpikeChargeState | null;
  postSpikeSlowMoTimer: number;
  incomingSpikeTarget: {
    playerId: string;
    team: TeamId;
    landingPos: Vec3;
    inBounds: boolean;
  } | null;
  winner: TeamId | null;
}

export interface ChatBroadcast {
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export const RtcSignalPayloadSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('offer'),
    sdp: z.string().min(10).max(12000),
  }),
  z.object({
    type: z.literal('answer'),
    sdp: z.string().min(10).max(12000),
  }),
  z.object({
    type: z.literal('candidate'),
    candidate: z.string().max(1500),
    sdpMid: z.string().nullable().optional(),
    sdpMLineIndex: z.number().int().nullable().optional(),
  }),
]);

export type RtcSignalPayload = z.infer<typeof RtcSignalPayloadSchema>;

// --- Zod Validation Schemas (Client -> Server) ---

export const MatchConfigOnlineSchema = z.object({
  teamFormat: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  pointsPerSet: z.union([z.literal(15), z.literal(25)]),
  bestOf: z.union([z.literal(1), z.literal(3)]),
  switchSides: z.boolean(),
  isPublic: z.boolean().default(true),
  fillWithBots: z.boolean().default(true),
});

export const PlayerInputSchema = z.object({
  moveX: z.number().finite(),
  moveZ: z.number().finite(),
  jump: z.boolean(),
  dive: z.boolean(),
  primaryAction: z.boolean(),
  primaryHeld: z.boolean(),
  secondaryAction: z.boolean(),
  secondaryHeld: z.boolean().default(false),
  aimX: z.number().finite(),
  aimDepth: z.number().finite(),
  setTargetX: z.number().finite().default(0),
  setTargetZ: z.number().finite().default(0.12),
});

export const InputCommandSchema = z.object({
  seq: z.number().int().nonnegative(),
  tick: z.number().int().nonnegative(),
  input: PlayerInputSchema,
});

const BaseEnvelopeSchema = z.object({
  t: z.string(),
  v: z.number().int(),
});

export const ClientMessageSchema = z.discriminatedUnion('t', [
  z.object({
    t: z.literal('hello'),
    v: z.number().int(),
    clientId: z.string().min(4).max(64),
    name: z.string().min(1).max(32),
    protocolVersion: z.number().int(),
  }),
  z.object({
    t: z.literal('create_room'),
    v: z.number().int(),
    config: MatchConfigOnlineSchema,
  }),
  z.object({
    t: z.literal('join_room'),
    v: z.number().int(),
    code: z.string().min(3).max(10),
  }),
  z.object({
    t: z.literal('leave_room'),
    v: z.number().int(),
  }),
  z.object({
    t: z.literal('quick_match'),
    v: z.number().int(),
  }),
  z.object({
    t: z.literal('list_rooms'),
    v: z.number().int(),
  }),
  z.object({
    t: z.literal('choose_slot'),
    v: z.number().int(),
    team: z.enum(['A', 'B']),
    slotIndex: z.number().int().min(0).max(3),
  }),
  z.object({
    t: z.literal('set_ready'),
    v: z.number().int(),
    ready: z.boolean(),
  }),
  z.object({
    t: z.literal('update_room_config'),
    v: z.number().int(),
    config: MatchConfigOnlineSchema,
  }),
  z.object({
    t: z.literal('start_match'),
    v: z.number().int(),
  }),
  z.object({
    t: z.literal('input'),
    v: z.number().int(),
    inputs: z.array(InputCommandSchema).min(1).max(6),
  }),
  z.object({
    t: z.literal('ping'),
    v: z.number().int(),
    clientTime: z.number().finite(),
  }),
  z.object({
    t: z.literal('chat'),
    v: z.number().int(),
    text: z.string().min(1).max(200),
  }),
  z.object({
    t: z.literal('request_rematch'),
    v: z.number().int(),
  }),
  z.object({
    t: z.literal('pause_vote'),
    v: z.number().int(),
  }),
  z.object({
    t: z.literal('rtc_signal'),
    v: z.number().int(),
    toClientId: z.string().min(4).max(64),
    signal: RtcSignalPayloadSchema,
  }),
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;

// --- Server -> Client Message Types ---

export type ServerMessage =
  | { t: 'welcome'; v: number; clientId: string; serverTime: number }
  | { t: 'error'; v: number; code: string; message: string }
  | { t: 'room_state'; v: number; room: RoomStatePayload }
  | { t: 'rooms_list'; v: number; rooms: PublicRoomSummary[] }
  | {
      t: 'match_start';
      v: number;
      yourPlayerId: string;
      initialState: MatchState;
      serverTick: number;
    }
  | {
      t: 'snapshot';
      v: number;
      tick: number;
      lastProcessedSeq: number;
      state: MatchSnapshot;
    }
  | { t: 'events'; v: number; tick: number; events: SimEvent[] }
  | { t: 'pong'; v: number; clientTime: number; serverTime: number }
  | { t: 'player_left'; v: number; playerId: string; name: string }
  | { t: 'player_reconnected'; v: number; playerId: string; name: string }
  | { t: 'match_end'; v: number; finalState: MatchState; rematchVotes: string[] }
  | { t: 'chat'; v: number; message: ChatBroadcast }
  | { t: 'rtc_signal'; v: number; fromClientId: string; signal: RtcSignalPayload };

export type ValidationResult =
  | { ok: true; msg: ClientMessage }
  | { ok: false; code: 'BAD_JSON' | 'VERSION_MISMATCH' | 'INVALID_MESSAGE'; message: string };

/**
 * Validates raw parsed JSON from a client, rejecting protocol version mismatches
 * with a clear error before schema validation.
 */
export function validateClientMessage(raw: unknown): ValidationResult {
  const env = BaseEnvelopeSchema.safeParse(raw);
  if (!env.success) {
    return {
      ok: false,
      code: 'INVALID_MESSAGE',
      message: 'Envelope inválido (campos "t" e "v" são obrigatórios).',
    };
  }
  if (env.data.v !== PROTOCOL_VERSION) {
    return {
      ok: false,
      code: 'VERSION_MISMATCH',
      message: `Versão de protocolo incompatível (cliente v${env.data.v}, servidor v${PROTOCOL_VERSION}). Atualize o navegador.`,
    };
  }

  const parsed = ClientMessageSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'INVALID_MESSAGE',
      message: `Mensagem "${env.data.t}" inválida.`,
    };
  }

  if (parsed.data.t === 'hello' && parsed.data.protocolVersion !== PROTOCOL_VERSION) {
    return {
      ok: false,
      code: 'VERSION_MISMATCH',
      message: `Versão de protocolo incompatível (cliente v${parsed.data.protocolVersion}, servidor v${PROTOCOL_VERSION}).`,
    };
  }

  return { ok: true, msg: parsed.data };
}

// --- Sanitization & Clamping Helpers ---

function clampNum(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(min, Math.min(max, v));
}

export function sanitizePlayerInput(input: PlayerInput): PlayerInput {
  let mx = clampNum(input.moveX, -1, 1);
  let mz = clampNum(input.moveZ, -1, 1);
  const len = Math.hypot(mx, mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  return {
    moveX: mx,
    moveZ: mz,
    jump: Boolean(input.jump),
    dive: Boolean(input.dive),
    primaryAction: Boolean(input.primaryAction),
    primaryHeld: Boolean(input.primaryHeld),
    secondaryAction: Boolean(input.secondaryAction),
    secondaryHeld: Boolean(input.secondaryHeld),
    aimX: clampNum(input.aimX, -1, 1),
    aimDepth: clampNum(input.aimDepth, -1, 1),
    setTargetX: clampNum(input.setTargetX, -1, 1),
    setTargetZ: clampNum(input.setTargetZ, 0, 1),
  };
}

export function sanitizePlayerName(raw: string): string {
  const cleaned = raw
    .replace(/\s+/g, ' ')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, GAME_CONFIG.net.maxNameLength);
  return cleaned.length > 0 ? cleaned : 'Jogador';
}

export function sanitizeChatText(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, GAME_CONFIG.net.maxChatLength);
}

function r2(v: number): number {
  return Math.round(v * 100) / 100;
}

function r3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function roundVec3(v: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
  return { x: r3(v.x), y: r3(v.y), z: r3(v.z) };
}

export function extractMatchSnapshot(state: MatchState): MatchSnapshot {
  return {
    tick: state.tick,
    elapsedSec: r2(state.elapsedSec),
    phase: state.phase,
    phaseTimer: r2(state.phaseTimer),
    teamSides: { A: state.teamSides.A, B: state.teamSides.B },
    score: { A: state.score.A, B: state.score.B },
    setsWon: { A: state.setsWon.A, B: state.setsWon.B },
    currentSet: state.currentSet,
    setHistory: state.setHistory.map((h) => ({ a: h.a, b: h.b })),
    servingTeam: state.servingTeam,
    activeServerId: state.activeServerId,
    serveCharge: r3(state.serveCharge),
    serveCharging: state.serveCharging,
    serveTossed: state.serveTossed,
    serveAimTarget: roundVec3(state.serveAimTarget),
    serveTossCharging: state.serveTossCharging,
    serveTossHeight: r3(state.serveTossHeight),
    serveTossTarget: roundVec3(state.serveTossTarget),
    serveClockRemaining: r2(state.serveClockRemaining),
    currentSideTeam: state.currentSideTeam,
    teamTouchCount: state.teamTouchCount,
    lastTouchPlayerId: state.lastTouchPlayerId,
    ball: {
      position: roundVec3(state.ball.position),
      velocity: roundVec3(state.ball.velocity),
      spin: roundVec3(state.ball.spin),
      inPlay: state.ball.inPlay,
      lastTouchedByTeam: state.ball.lastTouchedByTeam,
      lastTouchedByPlayerId: state.ball.lastTouchedByPlayerId,
      lastTouchType: state.ball.lastTouchType,
      crossedNetSinceServe: state.ball.crossedNetSinceServe,
      isServeBall: state.ball.isServeBall,
      simultaneousNetContest: state.ball.simultaneousNetContest,
    },
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team,
      slotIndex: p.slotIndex,
      controller: p.controller,
      position: roundVec3(p.position),
      velocity: roundVec3(p.velocity),
      facingYaw: r3(p.facingYaw),
      isGrounded: p.isGrounded,
      diveTimer: r3(p.diveTimer),
      diveRecoveryTimer: r3(p.diveRecoveryTimer),
      diveCooldownTimer: r2(p.diveCooldownTimer),
      diveDirX: r2(p.diveDirX),
      diveDirZ: r2(p.diveDirZ),
      touchCooldown: r2(p.touchCooldown),
      setCharging: p.setCharging,
      setCharge: r3(p.setCharge),
      setAimTarget: roundVec3(p.setAimTarget),
      lastAction: p.lastAction,
      actionAnimTimer: r3(p.actionAnimTimer),
      isBlocking: p.isBlocking,
      isFrontRow: p.isFrontRow,
      aiRole: p.aiRole,
      aiState: p.aiState,
      aiTargetX: r2(p.aiTargetX),
      aiTargetZ: r2(p.aiTargetZ),
    })),
    stats: {
      A: { ...state.stats.A },
      B: { ...state.stats.B },
    },
    spikeCharge: state.spikeCharge
      ? {
          ...state.spikeCharge,
          power: r3(state.spikeCharge.power),
          realElapsedSec: r3(state.spikeCharge.realElapsedSec),
          durationSec: r2(state.spikeCharge.durationSec),
          timingOffsetSec: r3(state.spikeCharge.timingOffsetSec),
          predictedLanding: roundVec3(state.spikeCharge.predictedLanding),
        }
      : null,
    postSpikeSlowMoTimer: r2(state.postSpikeSlowMoTimer),
    incomingSpikeTarget: state.incomingSpikeTarget
      ? {
          ...state.incomingSpikeTarget,
          landingPos: roundVec3(state.incomingSpikeTarget.landingPos),
        }
      : null,
    winner: state.winner,
  };
}
