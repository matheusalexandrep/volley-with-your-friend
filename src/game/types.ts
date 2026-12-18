export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type TeamId = 'A' | 'B';
export type CourtSide = 1 | -1; // +1 = near (+Z), -1 = far (-Z)
export type TeamFormat = 1 | 2 | 3 | 4;
export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type PointsPerSet = 15 | 25;
export type BestOfSets = 1 | 3;
export type PlayerControllerType = 'local' | 'remote' | 'bot';

export type TimingGrade = 'perfect' | 'good' | 'bad' | 'miss';
export type TouchType =
  | 'bump'
  | 'set'
  | 'spike'
  | 'tip'
  | 'block'
  | 'serve_underhand'
  | 'serve_jump';

export type MatchPhase =
  | 'serve_ready'
  | 'serve_toss'
  | 'rally'
  | 'point_scored'
  | 'set_over'
  | 'match_over';

export type PointReason =
  | 'in_bounds'
  | 'out_of_bounds'
  | 'antenna_or_object'
  | 'four_touches'
  | 'double_touch'
  | 'assisted_hit'
  | 'carried_ball'
  | 'serve_timeout'
  | 'foot_fault'
  | 'screening'
  | 'illegal_serve_attack'
  | 'back_row_block'
  | 'net_interference'
  | 'net_fault'
  | 'block_point'
  | 'ace';

export interface PlayerSlotSeed {
  team: TeamId;
  slotIndex: number;
  name: string;
  controller: PlayerControllerType;
}

export interface MatchConfig {
  playerName: string;
  teamFormat: TeamFormat;
  difficulty: BotDifficulty;
  pointsPerSet: PointsPerSet;
  bestOf: BestOfSets;
  switchSides: boolean;
  /** Optional explicit roster (used by online rooms to assign human/bot slots) */
  slots?: PlayerSlotSeed[];
  teamNames?: Record<TeamId, string>;
}

export interface UserSettings {
  volume: number; // 0..1
  sensitivity: number; // 0.3..2.0
  quality: GraphicsQuality;
  spikeSlowMo: boolean; // Slow-mo on well-timed spike
}

/**
 * Unified input interface generated identically by both HumanInput and BotController.
 * Keeping this pure and serializable prepares the simulation for future online multiplayer.
 */
export interface PlayerInput {
  /** Movement in world-normalized camera-relative axes: moveX (-1 left..+1 right), moveZ (-1 back..+1 toward net) */
  moveX: number;
  moveZ: number;
  /** Jump / Toss for jump serve (edge-triggered or held) */
  jump: boolean;
  /** Dive trigger (Shift + direction) */
  dive: boolean;
  /** Primary action: bump / set (2nd touch) / spike (air) / serve charge */
  primaryAction: boolean;
  /** Primary action held state (used for serve power charge) */
  primaryHeld: boolean;
  /** Secondary action: set (ground) / tip (air) */
  secondaryAction: boolean;
  /** Secondary action held state (charges variable set power bar on ground) */
  secondaryHeld: boolean;
  /** Aim horizontal bias (-1 left sideline .. +1 right sideline, from player's perspective facing net) */
  aimX: number;
  /** Aim depth bias (-1 short near net .. +1 deep near baseline) */
  aimDepth: number;
  /** Own-court horizontal target for setting (-1 left sideline .. +1 right sideline) */
  setTargetX: number;
  /** Own-court depth target for setting (0 near net .. 1 backcourt) */
  setTargetZ: number;
}

export function createEmptyInput(): PlayerInput {
  return {
    moveX: 0,
    moveZ: 0,
    jump: false,
    dive: false,
    primaryAction: false,
    primaryHeld: false,
    secondaryAction: false,
    secondaryHeld: false,
    aimX: 0,
    aimDepth: 0.35,
    setTargetX: 0,
    setTargetZ: 0.12,
  };
}

export interface PlayerState {
  id: string;
  name: string;
  team: TeamId;
  slotIndex: number;
  controller: PlayerControllerType;
  position: Vec3;
  velocity: Vec3;
  facingYaw: number;
  isGrounded: boolean;
  /** Dive state */
  diveTimer: number;
  diveRecoveryTimer: number;
  diveCooldownTimer: number;
  diveDirX: number;
  diveDirZ: number;
  /** Touch cooldown & input buffering */
  touchCooldown: number;
  primaryBufferTimer: number;
  secondaryBufferTimer: number;
  /** Variable-power set charge state */
  setCharging: boolean;
  setCharge: number; // 0..1
  setChargeDir: 1 | -1;
  releasedSetPower: number; // 0..1 locked when releasing secondary
  setAimTarget: Vec3;
  /** Visual animation timers */
  lastAction: TouchType | 'dive' | 'none';
  actionAnimTimer: number;
  isBlocking: boolean;
  /** Front-row players may complete a block above net height; back-row players cannot */
  isFrontRow: boolean;
  /** Continuous ball-in-hands hold timer for carried/held ball fault detection */
  carryContactTimer: number;
  /** AI debug telemetry */
  aiRole: string;
  aiState: string;
  aiTargetX: number;
  aiTargetZ: number;
}

export interface BallPrediction {
  willLand: boolean;
  landingPos: Vec3;
  timeToLand: number;
  landingSide: CourtSide;
  inBounds: boolean;
  hitsNet: boolean;
  points: Vec3[];
}

export interface BallState {
  position: Vec3;
  velocity: Vec3;
  spin: Vec3;
  inPlay: boolean;
  lastTouchedByTeam: TeamId | null;
  lastTouchedByPlayerId: string | null;
  lastTouchType: TouchType | null;
  crossedNetSinceServe: boolean;
  isServeBall: boolean;
  /** True immediately after a simultaneous above-net touch by both opposing teams (joust) */
  simultaneousNetContest: boolean;
  prediction: BallPrediction;
}

export interface TeamStats {
  aces: number;
  attacks: number;
  blocks: number;
  errors: number;
}

export interface TouchEvent {
  tick: number;
  playerId: string;
  playerName: string;
  team: TeamId;
  touchType: TouchType;
  grade: TimingGrade;
  errorRatio: number;
  position: Vec3;
  /** Optional spike telemetry */
  timingOffsetSec?: number;
  power?: number;
  speedKmh?: number;
  goldBonus?: boolean;
}

export interface SpikeChargeState {
  playerId: string;
  team: TeamId;
  grade: 'perfect' | 'good';
  timingOffsetSec: number;
  realElapsedSec: number;
  durationSec: number;
  power: number; // 0..1
  useSlowMo: boolean;
  hasGoldZone: boolean;
  predictedLanding: Vec3;
  predictedInBounds: boolean;
  predictedSpeedKmh: number;
}

export interface SpikeDebugTelemetry {
  timingOffsetSec: number;
  grade: TimingGrade;
  power: number;
  goldBonus: boolean;
  speedKmh: number;
  speedMs: number;
  predictedLanding: Vec3;
  predictedInBounds: boolean;
}

export interface PointBannerEvent {
  tick: number;
  winner: TeamId;
  reason: PointReason;
  label: string;
  detail: string;
}

export interface MatchState {
  tick: number;
  elapsedSec: number;
  phase: MatchPhase;
  phaseTimer: number;
  config: MatchConfig;
  teamNames: Record<TeamId, string>;
  teamSides: Record<TeamId, CourtSide>;
  score: Record<TeamId, number>;
  setsWon: Record<TeamId, number>;
  currentSet: number;
  setHistory: Array<{ a: number; b: number }>;
  servingTeam: TeamId;
  serverIndex: Record<TeamId, number>;
  activeServerId: string;
  serveCharge: number; // 0..1
  serveCharging: boolean;
  serveTossed: boolean;
  serveAimTarget: Vec3;
  /** Variable serve toss state (controlled by Levantar: height + own-side location) */
  serveTossCharging: boolean;
  serveTossHeight: number; // 0..1 (0 = low/light, 1 = max/intense red)
  serveTossTarget: Vec3;
  /** Official 8-second countdown after referee whistle */
  serveClockRemaining: number;
  /** Enforces single toss limit per serve */
  serveTossUsed: boolean;
  /** Touches on current side */
  currentSideTeam: TeamId | null;
  teamTouchCount: number;
  lastTouchPlayerId: string | null;
  /** Short window allowing rapid multi-contact on team's 1st defensive touch (serve receive / hard attack) */
  firstTouchHardDefenseWindow: number;
  /** Entities */
  players: PlayerState[];
  ball: BallState;
  /** Stats */
  stats: Record<TeamId, TeamStats>;
  /** Ephemeral events consumed by UI/Audio/FX */
  lastTouchEvent: TouchEvent | null;
  lastPointBanner: PointBannerEvent | null;
  /** Active 2-stage spike charge (timing succeeded -> slow-mo + power bar) */
  spikeCharge: SpikeChargeState | null;
  /** Real-time countdown (seconds) keeping 0.5x slow-mo briefly AFTER any spike leaves the hand */
  postSpikeSlowMoTimer: number;
  /** Telegraph of an imminent airborne bot/attacker spike so ground marker appears BEFORE contact */
  incomingSpikeTarget: {
    playerId: string;
    team: TeamId;
    landingPos: Vec3;
    inBounds: boolean;
  } | null;
  /** Latest spike telemetry for F1 debug panel */
  lastSpikeDebug: SpikeDebugTelemetry | null;
  winner: TeamId | null;
}

export interface SimEvent {
  type:
    | 'touch'
    | 'spike_timing'
    | 'spike_miss'
    | 'whistle'
    | 'point'
    | 'dive'
    | 'net_hit'
    | 'ground_bounce'
    | 'set_over'
    | 'match_over';
  touch?: TouchEvent;
  point?: PointBannerEvent;
  position?: Vec3;
  intensity?: number;
  grade?: TimingGrade;
  playerId?: string;
  playerName?: string;
}

export type TrainingActivity = 'serve' | 'spike' | 'set' | 'receive' | 'free';

export interface TrainingConfig {
  activity: TrainingActivity;
  /** Initial player start coordinates on own side */
  playerStartX: number;
  playerStartZ: number;
  /** Initial ball coordinates */
  ballStartX: number;
  ballStartY: number;
  ballStartZ: number;
  /** Preset vertical toss height (0.08..1.0) */
  tossHeight: number;
  /** Preset launch horizontal direction bias (-1 left .. +1 right) */
  tossDirectionX: number;
  /** Preset launch target location on own court */
  tossTargetX: number;
  tossTargetZ: number;
  /** Preset serve / feed power (0.35..1.0) */
  servePower: number;
}

export interface TrainingStatusInfo {
  activity: TrainingActivity;
  attempts: number;
  holdingBall: boolean;
  lastShotSummary: string | null;
}

export type HairStyle = 'short' | 'medium' | 'long' | 'spiky' | 'buzz' | 'wavy' | 'curly';
export type EyebrowStyle = 'natural' | 'thick' | 'arched' | 'determined';
export type TopStyle = 'volleyball_jersey' | 'tank_top' | 'short_sleeve' | 'sport_shirt';
export type BottomStyle = 'volleyball_shorts' | 'sport_shorts' | 'striped_shorts';
export type ShoeStyle = 'sneaker' | 'flip_flop' | 'barefoot';
export type HeadAccessory = 'none' | 'headband' | 'cap' | 'visor';
export type WristbandStyle = 'none' | 'both' | 'right';
export type SockStyle = 'none' | 'short' | 'long';

export interface CharacterAppearance {
  skinColor: string;
  hairStyle: HairStyle;
  hairColor: string;
  eyeColor: string;
  eyebrowStyle: EyebrowStyle;
  topStyle: TopStyle;
  topColor: string;
  topAccentColor: string;
  jerseyNumber: number; // 1..99
  bottomStyle: BottomStyle;
  bottomColor: string;
  shoeStyle: ShoeStyle;
  shoeColor: string;
  headAccessory: HeadAccessory;
  accessoryColor: string;
  wristbands: WristbandStyle;
  socks: SockStyle;
}

/** Identifiable visual layers of the character model (used for customizer layer toggles) */
export type CharacterLayer =
  | 'body'
  | 'face'
  | 'hair'
  | 'top'
  | 'bottom'
  | 'shoes'
  | 'accessories';

export const CHARACTER_LAYERS: readonly CharacterLayer[] = [
  'body',
  'face',
  'hair',
  'top',
  'bottom',
  'shoes',
  'accessories',
];

export type ServeGuideStyleId =
  | 'standing'
  | 'jump'
  | 'jump_curve'
  | 'jump_float'
  | 'power'
  | 'super_power';
