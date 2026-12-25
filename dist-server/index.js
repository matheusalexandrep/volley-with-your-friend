// server/index.ts
import "dotenv/config";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";

// src/game/config.ts
var GAME_CONFIG = {
  /** Fixed simulation tick rate (Hz) */
  tickRate: 60,
  /** Slow-motion multiplier toggled via T key */
  slowMoScale: 0.35,
  /** Court dimensions in meters (Z = 0 is the net) */
  court: {
    halfWidth: 4.5,
    // Total width = 9.0 m
    halfLength: 9,
    // Total length = 18.0 m (9m per side)
    netHeight: 2.43,
    // Standard volleyball net height
    netBottomHeight: 1.43,
    netThickness: 0.14,
    postOffset: 0.65,
    // Posts sit slightly outside sideline
    antennaHeightAboveNet: 0.8,
    // Official 80 cm antenna extension above top tape
    antennaRadius: 0.03,
    bleacherWallX: -10.8,
    // Left-side bleacher/spectator boundary (external object = OUT)
    playableMarginX: 5.8,
    // Extra sand area players can run into
    playableMarginZ: 6.8,
    // Generous sand behind baseline for jump-serve run-up & saves
    serveLineZ: 9.35,
    serveZoneExtraX: 1.6,
    // Lateral extra room beyond sidelines in serve zone
    serveZoneDepth: 4.5,
    // Depth behind baseline to take run-up for jump serves
    attackZoneZ: 3.3
    // Distance from net considered front/attack zone
  },
  /** Ball physics */
  ball: {
    radius: 0.24,
    gravity: 12.8,
    // Arcade-tuned gravity (m/s^2) for readable arcs
    airDrag: 0.055,
    // Mild aerodynamic drag
    groundRestitution: 0.56,
    groundFriction: 0.72,
    netRestitution: 0.32,
    netTopTapeHeight: 0.18,
    netTopBounceUp: 2.6,
    maxSpeed: 36,
    minBounceSpeed: 0.4,
    predictionMaxTime: 5,
    predictionStepDt: 1 / 60
  },
  /** Player locomotion & abilities */
  player: {
    radius: 0.45,
    height: 1.85,
    maxSpeed: 7.4,
    acceleration: 44,
    deceleration: 38,
    airControlFactor: 0.32,
    jumpVelocity: 8.15,
    gravity: 22,
    /** Dive (Shift + direction) */
    diveSpeed: 12.2,
    diveDuration: 0.32,
    diveRecovery: 0.46,
    diveCooldown: 0.95,
    diveReachBonus: 0.75,
    /** Touch cooldown to avoid double-triggering on a single press */
    touchActionCooldown: 0.22,
    inputBufferSec: 0.22,
    /** Net separation so players cannot walk through the net */
    netClearanceZ: 0.52
  },
  /** Touch hitboxes & contextual parameters */
  touch: {
    groundReach: 2.15,
    airReach: 2.55,
    diveReach: 1.35,
    diveForwardOffset: 0.35,
    minHeightGround: 0.05,
    // Allows low foot / kick saves (any body part legal)
    maxHeightGround: 2.85,
    maxHeightDive: 1.35,
    // Lying flat on sand: only low saves, never overhead balls
    minHeightAir: 1.35,
    maxHeightAir: 4.45,
    /** Block volume when jumping near the net */
    blockNetDist: 1.45,
    blockHalfWidth: 0.85,
    blockMinY: 1.95,
    blockMaxY: 3.85,
    blockDepth: 0.75,
    /** Timing window thresholds (normalized 0 = dead-center sweet spot, 1 = edge) */
    timing: {
      perfectMaxError: 0.46,
      goodMaxError: 0.84
    },
    /** Bump / receive tuning */
    bump: {
      idealHeight: 1.05,
      targetY: 2.2,
      flightTimePerfect: 1.38,
      flightTimeGood: 1.28,
      flightTimeBad: 1.05,
      badSpread: 2.3,
      goodSpread: 0.65
    },
    /** Set tuning (mouse-targeted + variable power bar) */
    set: {
      idealHeight: 1.75,
      targetNetZ: 1.35,
      minNetZ: 0.85,
      maxOwnZ: 7.4,
      chargeRate: 1.35,
      // Full bar sweep in ~0.74s
      minPower: 0.08,
      maxPower: 1,
      releaseBufferSec: 0.24,
      // Generous buffer after releasing right-click
      minFlightTime: 0.68,
      // Quick low shoot set (low power)
      maxFlightTime: 2.05,
      // High lob set (high power)
      minTargetY: 2.55,
      // Fast shoot peak arrival height
      maxTargetY: 4.15,
      // High lob arrival height
      minUpwardVy: 5.2,
      maxUpwardVy: 13.8,
      badSpread: 1.5,
      goodSpread: 0.4
    },
    /** Spike / attack tuning (2-stage Just Volleyball style: Timing -> Slow-Mo + Power Bar) */
    spike: {
      idealHeightOffset: 0.65,
      // Above player's feet + height
      attackSphereRadius: 2.65,
      attackNetZoneZ: 4.15,
      // Near-net distance required for full spike
      spikePerfectWindow: 0.08,
      // seconds (±0.08s from ideal contact)
      spikeGoodWindow: 0.15,
      // seconds (±0.15s from ideal contact)
      spikeSlowMoDuration: 0.72,
      // real seconds during slow-mo power bar (snappy & responsive)
      spikeNoSlowMoDuration: 0.4,
      // real seconds when slow-mo is disabled in settings
      spikeSlowMoTimeScale: 0.55,
      // smooth slow-down while charging (game stays alive and fluid)
      postSpikeSlowMoDuration: 0.24,
      // brief real seconds of uniform slowdown right off the hand so everyone reads the spike fairly
      postSpikeSlowMoTimeScale: 0.65,
      spikeSlowMoTransition: 0.08,
      // smooth ramp in/out (real seconds)
      spikeMinSpeed: 13.5,
      // m/s (~49 km/h)
      spikeMaxSpeed: 29.5,
      // m/s (~106 km/h)
      spikeGoldZoneStart: 0.75,
      spikeGoldZoneEnd: 0.9,
      spikeGoldSpeedBonus: 1.12,
      spikeBadDeviation: 2.6,
      // random aim deviation on bad timing
      botSpikesTriggerSlowMo: false,
      speedPerfect: 22.5,
      speedGood: 18.8,
      speedBad: 13.5,
      badSpread: 2.5,
      goodSpread: 0.75
    },
    /** Tip / dink tuning */
    tip: {
      flightTimePerfect: 0.82,
      flightTimeGood: 0.92,
      flightTimeBad: 1.05,
      targetNetZ: 2.1
    }
  },
  /** Serve mechanics (underhand serve + Levantar/toss with height/location + serve spike) */
  serve: {
    chargeRate: 1.15,
    // Full charge in ~0.87s
    minPower: 0.35,
    maxPower: 1,
    sweetSpotCenter: 0.78,
    sweetSpotPerfectHalf: 0.11,
    sweetSpotGoodHalf: 0.24,
    underhandFlightBase: 1.55,
    /** Variable serve toss controlled by Levantar (Right Click / K) */
    tossChargeRate: 0.95,
    // Full height sweep in ~1.05s
    tossMinHeightLevel: 0.08,
    tossMaxHeightLevel: 1,
    tossMinPeakY: 2.85,
    // Low quick serve toss peak (meters)
    tossMaxPeakY: 7.35,
    // Max red-level toss peak for high-power serve spike (meters)
    tossMinZFromNet: 7.6,
    // Closest to net a toss target can be placed (stays strictly on server's side!)
    tossVelocityY: 9.2,
    tossForwardSpeed: 2.6,
    /** Serve Spike power scaling (height + positioning + contact timing) */
    serveSpikeMinSpeed: 15,
    serveSpikeMaxSpeed: 30.5,
    jumpServeSpeedPerfect: 24.5,
    jumpServeSpeedGood: 19.5,
    jumpServeSpeedBad: 14,
    /** Official 8-second serve clock after referee whistle */
    serveShotClockSec: 8,
    serveTimeoutSec: 8
  },
  /** Rules & match defaults */
  rules: {
    maxTouchesPerTeam: 3,
    pointCelebrateDuration: 1.85,
    servePrepDuration: 0.45,
    winByTwo: true,
    defaultTeamSize: 3,
    defaultPointsPerSet: 15,
    defaultBestOf: 3,
    /** Official fault tolerances */
    baselineFootFaultMargin: 0.06,
    firstTouchMultiContactWindowSec: 0.28,
    hardDefenseBallSpeed: 13.5,
    maxCarryContactSec: 0.28,
    carryContactRadius: 0.92,
    assistedTeammateDist: 0.42,
    assistedPostDist: 0.72,
    screeningClusterDist: 1.15,
    screeningSightlineWidth: 1.25
  },
  /** Bot AI tuning by difficulty */
  ai: {
    easy: {
      reactionDelaySec: 0.32,
      speedMultiplier: 0.78,
      perfectChance: 0.18,
      goodChance: 0.54,
      aimJitter: 2.1,
      blockChance: 0.25,
      diveChance: 0.18,
      jumpServeChance: 0.1,
      errorRate: 0.18
    },
    medium: {
      reactionDelaySec: 0.16,
      speedMultiplier: 0.92,
      perfectChance: 0.44,
      goodChance: 0.44,
      aimJitter: 1.05,
      blockChance: 0.58,
      diveChance: 0.48,
      jumpServeChance: 0.42,
      errorRate: 0.08
    },
    hard: {
      reactionDelaySec: 0.06,
      speedMultiplier: 1,
      perfectChance: 0.72,
      goodChance: 0.24,
      aimJitter: 0.4,
      blockChance: 0.84,
      diveChance: 0.78,
      jumpServeChance: 0.72,
      errorRate: 0.025
    }
  },
  /** Camera tuning (wide elevated court view so own backcourt, corners, net & opponent stay visible) */
  camera: {
    followDistance: 8.8,
    minBackZ: 13.2,
    followHeight: 6.4,
    lookAheadZ: 4.5,
    smoothSpeed: 6,
    ballBiasX: 0.22,
    ballBiasY: 0.16,
    fov: 66,
    /** Subtle physical camera micro-juice (non-disorienting, easily tunable) */
    jumpLift: 0.14,
    landingDip: 0.11,
    landingDipDecay: 9.5,
    blockShakeIntensity: 0.19,
    serveShakeIntensity: 0.26
  },
  /** Procedural athletic character animation & footwork tuning */
  animation: {
    /** Exponential smoothing rates (1/s) per animation family */
    idleBlend: 11.5,
    locomotionBlend: 16.5,
    actionBlend: 24,
    airBlend: 18.5,
    recoveryBlend: 15,
    yawSmoothRate: 15,
    lookAtBlend: 10.5,
    /** Athletic ready stance posture */
    readyHipDrop: 0.055,
    readyKneeBend: 0.42,
    readyHipFlex: -0.25,
    readyTorsoLean: 0.19,
    /** Lean, acceleration, braking & approach weight */
    sprintPitchMax: 0.24,
    brakePitchMax: 0.16,
    lateralBankMax: 0.15,
    approachSpeedThreshold: 3.4,
    approachDipDepth: 0.065,
    /** Stride cadence & leg amplitude matched to ground speed (prevents foot skating) */
    walkStrideGain: 0.46,
    sprintStrideGain: 0.78,
    strafeStrideGain: 0.44,
    backpedalStrideGain: 0.48,
    walkCycleScale: 2.35,
    sprintCycleScale: 1.92,
    strafeCycleScale: 2.65,
    /** Landing shock absorption */
    landingDurationSec: 0.18,
    landingMaxDrop: 0.13,
    landingMaxKneeBend: 0.76,
    /** Ball gaze tracking bounds (radians) */
    headMaxYaw: 0.62,
    headMaxPitch: 0.52,
    torsoLookWeight: 0.18,
    /** Footwork VFX trigger thresholds */
    hardBrakeAccelThreshold: 14,
    hardStartSpeedThreshold: 2.4,
    swingArcDurationSec: 0.22
  },
  /** Living Ambient Walkers, Crowd Spectators, Reactions & LOD tuning (100% client-side) */
  npc: {
    /** Active NPC counts per graphics quality preset */
    walkerCount: { low: 4, medium: 10, high: 14 },
    spectatorCount: { low: 6, medium: 14, high: 20 },
    /** Walker locomotion individuality & steering avoidance */
    walkerMinSpeed: 1.05,
    walkerMaxSpeed: 2.05,
    walkerTurnSpeed: 5.5,
    walkerAvoidRadius: 1.35,
    playerAvoidRadius: 2.6,
    /** Idle pause chances when a walker reaches a point of interest (0..1) */
    walkerIdleChance: {
      watchCourt: 0.34,
      phone: 0.16,
      chat: 0.18,
      drink: 0.14,
      sitBench: 0.18
    },
    walkerIdleMinSec: 3.2,
    walkerIdleMaxSec: 8.5,
    walkerGlanceDist: 16.5,
    /** Spectator ball-tracking & staggered human reaction timing */
    gazeLagMin: 3.6,
    gazeLagMax: 7.4,
    reactionDelayMinSec: 0.06,
    reactionDelayMaxSec: 0.44,
    idleSwitchMinSec: 4.5,
    idleSwitchMaxSec: 11,
    /** Match-event thresholds */
    longRallyTouchesTier1: 5,
    longRallyTouchesTier2: 9,
    spectacularSpikeKmh: 76,
    /** Group cheer choreography (Mexican wave & rhythmic claps) */
    waveCooldownSec: 26,
    waveChanceOnBigPoint: 0.42,
    waveStepDelaySec: 0.13,
    clapCooldownSec: 18,
    clapChanceOnLongRally: 0.55,
    clapCadenceHz: 2.25,
    /** 3-tier camera distance LOD thresholds (meters) */
    lodNearDist: 26,
    lodMidDist: 52,
    lodMidSkipFrames: 2,
    lodFarSkipFrames: 6
  },
  /** Online networking & authoritative server tuning */
  net: {
    protocolVersion: 1,
    defaultServerPort: 8080,
    /** Authoritative snapshot broadcast frequency (Hz) */
    snapshotRateHz: 20,
    /** Client interpolation buffer delay for ball & remote players (ms) */
    interpDelayMs: 100,
    /** Number of recent inputs packed into every client input packet */
    redundantInputs: 3,
    /** Maximum ball extrapolation beyond newest snapshot (in snapshot intervals) */
    maxBallExtrapSnapshots: 1,
    /** Reconciliation correction thresholds (meters) */
    reconcileIgnoreError: 0.04,
    reconcileSmoothFactor: 0.28,
    reconcileSnapThreshold: 2.2,
    /** Heartbeat & timeout durations (ms) */
    heartbeatIntervalMs: 5e3,
    heartbeatTimeoutMs: 15e3,
    clientPingIntervalMs: 2e3,
    /** Reconnection backoff & grace windows (ms) */
    reconnectBaseMs: 500,
    reconnectMaxMs: 8e3,
    reconnectGraceMs: 6e4,
    emptyRoomTtlMs: 6e4,
    /** Security & anti-spam limits (16 KB allows WebRTC SDP signaling offers/answers) */
    maxMessageBytes: 16384,
    maxInputsPerSec: 120,
    maxChatPer10Sec: 5,
    maxChatLength: 120,
    maxNameLength: 16
  }
};

// src/net/codec.ts
var jsonCodec = {
  encode(msg) {
    return JSON.stringify(msg);
  },
  decode(raw) {
    let text;
    let byteLength;
    if (typeof raw === "string") {
      text = raw;
      byteLength = raw.length;
    } else if (raw instanceof Uint8Array) {
      byteLength = raw.byteLength;
      if (byteLength > GAME_CONFIG.net.maxMessageBytes) return null;
      text = new TextDecoder().decode(raw);
    } else {
      byteLength = raw.byteLength;
      if (byteLength > GAME_CONFIG.net.maxMessageBytes) return null;
      text = new TextDecoder().decode(new Uint8Array(raw));
    }
    if (byteLength > GAME_CONFIG.net.maxMessageBytes) {
      return null;
    }
    try {
      const data = JSON.parse(text);
      return { data, byteLength };
    } catch {
      return null;
    }
  }
};
function encodeMessage(msg) {
  return jsonCodec.encode(msg);
}
function decodeMessage(raw) {
  return jsonCodec.decode(raw);
}

// src/net/protocol.ts
import { z } from "zod";
var PROTOCOL_VERSION = GAME_CONFIG.net.protocolVersion;
var RtcSignalPayloadSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("offer"),
    sdp: z.string().min(10).max(12e3)
  }),
  z.object({
    type: z.literal("answer"),
    sdp: z.string().min(10).max(12e3)
  }),
  z.object({
    type: z.literal("candidate"),
    candidate: z.string().max(1500),
    sdpMid: z.string().nullable().optional(),
    sdpMLineIndex: z.number().int().nullable().optional()
  })
]);
var MatchConfigOnlineSchema = z.object({
  teamFormat: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  difficulty: z.enum(["easy", "medium", "hard"]),
  pointsPerSet: z.union([z.literal(15), z.literal(25)]),
  bestOf: z.union([z.literal(1), z.literal(3)]),
  switchSides: z.boolean(),
  isPublic: z.boolean().default(true),
  fillWithBots: z.boolean().default(true)
});
var PlayerInputSchema = z.object({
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
  setTargetZ: z.number().finite().default(0.12)
});
var InputCommandSchema = z.object({
  seq: z.number().int().nonnegative(),
  tick: z.number().int().nonnegative(),
  input: PlayerInputSchema
});
var BaseEnvelopeSchema = z.object({
  t: z.string(),
  v: z.number().int()
});
var ClientMessageSchema = z.discriminatedUnion("t", [
  z.object({
    t: z.literal("hello"),
    v: z.number().int(),
    clientId: z.string().min(4).max(64),
    name: z.string().min(1).max(32),
    protocolVersion: z.number().int()
  }),
  z.object({
    t: z.literal("create_room"),
    v: z.number().int(),
    config: MatchConfigOnlineSchema
  }),
  z.object({
    t: z.literal("join_room"),
    v: z.number().int(),
    code: z.string().min(3).max(10)
  }),
  z.object({
    t: z.literal("leave_room"),
    v: z.number().int()
  }),
  z.object({
    t: z.literal("quick_match"),
    v: z.number().int()
  }),
  z.object({
    t: z.literal("list_rooms"),
    v: z.number().int()
  }),
  z.object({
    t: z.literal("choose_slot"),
    v: z.number().int(),
    team: z.enum(["A", "B"]),
    slotIndex: z.number().int().min(0).max(3)
  }),
  z.object({
    t: z.literal("set_ready"),
    v: z.number().int(),
    ready: z.boolean()
  }),
  z.object({
    t: z.literal("update_room_config"),
    v: z.number().int(),
    config: MatchConfigOnlineSchema
  }),
  z.object({
    t: z.literal("start_match"),
    v: z.number().int()
  }),
  z.object({
    t: z.literal("input"),
    v: z.number().int(),
    inputs: z.array(InputCommandSchema).min(1).max(6)
  }),
  z.object({
    t: z.literal("ping"),
    v: z.number().int(),
    clientTime: z.number().finite()
  }),
  z.object({
    t: z.literal("chat"),
    v: z.number().int(),
    text: z.string().min(1).max(200)
  }),
  z.object({
    t: z.literal("request_rematch"),
    v: z.number().int()
  }),
  z.object({
    t: z.literal("pause_vote"),
    v: z.number().int()
  }),
  z.object({
    t: z.literal("rtc_signal"),
    v: z.number().int(),
    toClientId: z.string().min(4).max(64),
    signal: RtcSignalPayloadSchema
  })
]);
function validateClientMessage(raw) {
  const env = BaseEnvelopeSchema.safeParse(raw);
  if (!env.success) {
    return {
      ok: false,
      code: "INVALID_MESSAGE",
      message: 'Envelope inv\xE1lido (campos "t" e "v" s\xE3o obrigat\xF3rios).'
    };
  }
  if (env.data.v !== PROTOCOL_VERSION) {
    return {
      ok: false,
      code: "VERSION_MISMATCH",
      message: `Vers\xE3o de protocolo incompat\xEDvel (cliente v${env.data.v}, servidor v${PROTOCOL_VERSION}). Atualize o navegador.`
    };
  }
  const parsed = ClientMessageSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      code: "INVALID_MESSAGE",
      message: `Mensagem "${env.data.t}" inv\xE1lida.`
    };
  }
  if (parsed.data.t === "hello" && parsed.data.protocolVersion !== PROTOCOL_VERSION) {
    return {
      ok: false,
      code: "VERSION_MISMATCH",
      message: `Vers\xE3o de protocolo incompat\xEDvel (cliente v${parsed.data.protocolVersion}, servidor v${PROTOCOL_VERSION}).`
    };
  }
  return { ok: true, msg: parsed.data };
}
function clampNum(v, min, max) {
  if (!Number.isFinite(v)) return 0;
  return Math.max(min, Math.min(max, v));
}
function sanitizePlayerInput(input) {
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
    setTargetZ: clampNum(input.setTargetZ, 0, 1)
  };
}
function sanitizePlayerName(raw) {
  const cleaned = raw.replace(/\s+/g, " ").replace(/[\u0000-\u001F\u007F<>]/g, "").trim().slice(0, GAME_CONFIG.net.maxNameLength);
  return cleaned.length > 0 ? cleaned : "Jogador";
}
function sanitizeChatText(raw) {
  return raw.replace(/\s+/g, " ").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, GAME_CONFIG.net.maxChatLength);
}
function r2(v) {
  return Math.round(v * 100) / 100;
}
function r3(v) {
  return Math.round(v * 1e3) / 1e3;
}
function roundVec3(v) {
  return { x: r3(v.x), y: r3(v.y), z: r3(v.z) };
}
function extractMatchSnapshot(state) {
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
      simultaneousNetContest: state.ball.simultaneousNetContest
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
      aiTargetZ: r2(p.aiTargetZ)
    })),
    stats: {
      A: { ...state.stats.A },
      B: { ...state.stats.B }
    },
    spikeCharge: state.spikeCharge ? {
      ...state.spikeCharge,
      power: r3(state.spikeCharge.power),
      realElapsedSec: r3(state.spikeCharge.realElapsedSec),
      durationSec: r2(state.spikeCharge.durationSec),
      timingOffsetSec: r3(state.spikeCharge.timingOffsetSec),
      predictedLanding: roundVec3(state.spikeCharge.predictedLanding)
    } : null,
    postSpikeSlowMoTimer: r2(state.postSpikeSlowMoTimer),
    incomingSpikeTarget: state.incomingSpikeTarget ? {
      ...state.incomingSpikeTarget,
      landingPos: roundVec3(state.incomingSpikeTarget.landingPos)
    } : null,
    winner: state.winner
  };
}

// src/game/types.ts
function createEmptyInput() {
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
    setTargetZ: 0.12
  };
}

// server/ClientSession.ts
var WS_OPEN = 1;
var ClientInputQueue = class {
  lastProcessedSeq = -1;
  pending = /* @__PURE__ */ new Map();
  lastContinuousInput = createEmptyInput();
  reset() {
    this.lastProcessedSeq = -1;
    this.pending.clear();
    this.lastContinuousInput = createEmptyInput();
  }
  /** Accepts a redundant batch of inputs (typically the latest 3 commands) */
  enqueueBatch(commands) {
    for (const cmd of commands) {
      if (cmd.seq <= this.lastProcessedSeq) continue;
      if (this.pending.has(cmd.seq)) continue;
      this.pending.set(cmd.seq, {
        seq: cmd.seq,
        tick: cmd.tick,
        input: sanitizePlayerInput(cmd.input)
      });
    }
    if (this.pending.size > 30) {
      const sortedSeqs = Array.from(this.pending.keys()).sort((a, b) => a - b);
      const dropCount = sortedSeqs.length - 30;
      for (let i = 0; i < dropCount; i++) {
        this.pending.delete(sortedSeqs[i]);
      }
    }
  }
  /**
   * Produces the PlayerInput for a single authoritative 60 Hz tick.
   * Each `seq` is consumed strictly once. Edge triggers are preserved across catch-up
   * and cleared when repeating continuous state during packet starvation.
   */
  consumeForTick() {
    if (this.pending.size === 0) {
      return {
        moveX: this.lastContinuousInput.moveX,
        moveZ: this.lastContinuousInput.moveZ,
        jump: false,
        dive: false,
        primaryAction: false,
        primaryHeld: this.lastContinuousInput.primaryHeld,
        secondaryAction: false,
        secondaryHeld: this.lastContinuousInput.secondaryHeld,
        aimX: this.lastContinuousInput.aimX,
        aimDepth: this.lastContinuousInput.aimDepth,
        setTargetX: this.lastContinuousInput.setTargetX,
        setTargetZ: this.lastContinuousInput.setTargetZ
      };
    }
    const sortedSeqs = Array.from(this.pending.keys()).sort((a, b) => a - b);
    const takeCount = sortedSeqs.length > 4 ? 2 : 1;
    let mergedJump = false;
    let mergedDive = false;
    let mergedPrimary = false;
    let mergedSecondary = false;
    let latest = this.lastContinuousInput;
    for (let i = 0; i < takeCount; i++) {
      const seq = sortedSeqs[i];
      const cmd = this.pending.get(seq);
      this.pending.delete(seq);
      if (seq > this.lastProcessedSeq) {
        this.lastProcessedSeq = seq;
      }
      latest = cmd.input;
      mergedJump = mergedJump || cmd.input.jump;
      mergedDive = mergedDive || cmd.input.dive;
      mergedPrimary = mergedPrimary || cmd.input.primaryAction;
      mergedSecondary = mergedSecondary || cmd.input.secondaryAction;
    }
    this.lastContinuousInput = { ...latest };
    return {
      moveX: latest.moveX,
      moveZ: latest.moveZ,
      jump: mergedJump,
      dive: mergedDive,
      primaryAction: mergedPrimary,
      primaryHeld: latest.primaryHeld,
      secondaryAction: mergedSecondary,
      secondaryHeld: latest.secondaryHeld,
      aimX: latest.aimX,
      aimDepth: latest.aimDepth,
      setTargetX: latest.setTargetX,
      setTargetZ: latest.setTargetZ
    };
  }
  getPendingCount() {
    return this.pending.size;
  }
};
var ClientSession = class {
  ws;
  clientId = "";
  name = "Jogador";
  authenticated = false;
  roomCode = null;
  rttMs = 0;
  lastActivityAt = Date.now();
  inputQueue = new ClientInputQueue();
  inputTimestamps = [];
  chatTimestamps = [];
  constructor(ws) {
    this.ws = ws;
  }
  send(msg) {
    if (this.ws.readyState !== WS_OPEN) return;
    try {
      this.ws.send(encodeMessage(msg));
    } catch {
    }
  }
  sendError(code, message) {
    this.send({
      t: "error",
      v: PROTOCOL_VERSION,
      code,
      message
    });
  }
  allowInputPacket(nowMs = Date.now()) {
    const cutoff = nowMs - 1e3;
    while (this.inputTimestamps.length > 0 && this.inputTimestamps[0] < cutoff) {
      this.inputTimestamps.shift();
    }
    if (this.inputTimestamps.length >= GAME_CONFIG.net.maxInputsPerSec) {
      return false;
    }
    this.inputTimestamps.push(nowMs);
    return true;
  }
  allowChatMessage(nowMs = Date.now()) {
    const cutoff = nowMs - 1e4;
    while (this.chatTimestamps.length > 0 && this.chatTimestamps[0] < cutoff) {
      this.chatTimestamps.shift();
    }
    if (this.chatTimestamps.length >= GAME_CONFIG.net.maxChatPer10Sec) {
      return false;
    }
    this.chatTimestamps.push(nowMs);
    return true;
  }
};

// server/db/client.ts
import { Pool } from "pg";

// src/core/Storage.ts
var DEFAULT_APPEARANCE = {
  skinColor: "#f4c7a3",
  hairStyle: "short",
  hairColor: "#3b3532",
  eyeColor: "#2e2623",
  eyebrowStyle: "natural",
  topStyle: "volleyball_jersey",
  topColor: "#2e9a62",
  topAccentColor: "#f2d06b",
  jerseyNumber: 1,
  bottomStyle: "volleyball_shorts",
  bottomColor: "#23395b",
  shoeStyle: "sneaker",
  shoeColor: "#f5f5f5",
  headAccessory: "headband",
  accessoryColor: "#f2d06b",
  wristbands: "both",
  socks: "short"
};
var VALID_HAIR_STYLES = ["short", "medium", "long", "spiky", "buzz", "wavy", "curly"];
var VALID_EYEBROW_STYLES = ["natural", "thick", "arched", "determined"];
var VALID_TOP_STYLES = ["volleyball_jersey", "tank_top", "short_sleeve", "sport_shirt"];
var VALID_BOTTOM_STYLES = ["volleyball_shorts", "sport_shorts", "striped_shorts"];
var VALID_SHOE_STYLES = ["sneaker", "flip_flop", "barefoot"];
var VALID_HEAD_ACC = ["none", "headband", "cap", "visor"];
var VALID_WRISTBANDS = ["none", "both", "right"];
var VALID_SOCKS = ["none", "short", "long"];
function validHex(v, fallback) {
  return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;
}
function validEnum(v, allowed, fallback) {
  return typeof v === "string" && allowed.includes(v) ? v : fallback;
}
function sanitizeAppearance(raw) {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_APPEARANCE };
  const num = typeof raw.jerseyNumber === "number" && Number.isFinite(raw.jerseyNumber) ? Math.max(1, Math.min(99, Math.round(raw.jerseyNumber))) : DEFAULT_APPEARANCE.jerseyNumber;
  const rawShoe = raw.shoeStyle;
  const normalizedShoe = rawShoe === "sneaker_classic" || rawShoe === "sneaker_pro" || rawShoe === "sneaker_runner" ? "sneaker" : rawShoe;
  return {
    skinColor: validHex(raw.skinColor, DEFAULT_APPEARANCE.skinColor),
    hairStyle: validEnum(raw.hairStyle, VALID_HAIR_STYLES, DEFAULT_APPEARANCE.hairStyle),
    hairColor: validHex(raw.hairColor, DEFAULT_APPEARANCE.hairColor),
    eyeColor: validHex(raw.eyeColor, DEFAULT_APPEARANCE.eyeColor),
    eyebrowStyle: validEnum(raw.eyebrowStyle, VALID_EYEBROW_STYLES, DEFAULT_APPEARANCE.eyebrowStyle),
    topStyle: validEnum(raw.topStyle, VALID_TOP_STYLES, DEFAULT_APPEARANCE.topStyle),
    topColor: validHex(raw.topColor, DEFAULT_APPEARANCE.topColor),
    topAccentColor: validHex(raw.topAccentColor, DEFAULT_APPEARANCE.topAccentColor),
    jerseyNumber: num,
    bottomStyle: validEnum(raw.bottomStyle, VALID_BOTTOM_STYLES, DEFAULT_APPEARANCE.bottomStyle),
    bottomColor: validHex(raw.bottomColor, DEFAULT_APPEARANCE.bottomColor),
    shoeStyle: validEnum(normalizedShoe, VALID_SHOE_STYLES, DEFAULT_APPEARANCE.shoeStyle),
    shoeColor: validHex(raw.shoeColor, DEFAULT_APPEARANCE.shoeColor),
    headAccessory: validEnum(raw.headAccessory, VALID_HEAD_ACC, DEFAULT_APPEARANCE.headAccessory),
    accessoryColor: validHex(raw.accessoryColor, DEFAULT_APPEARANCE.accessoryColor),
    wristbands: validEnum(raw.wristbands, VALID_WRISTBANDS, DEFAULT_APPEARANCE.wristbands),
    socks: validEnum(raw.socks, VALID_SOCKS, DEFAULT_APPEARANCE.socks)
  };
}

// server/db/schema.ts
var SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS players (
    client_id TEXT PRIMARY KEY,
    name VARCHAR(16) NOT NULL,
    appearance JSONB NOT NULL DEFAULT '{}'::jsonb,
    matches_played INTEGER NOT NULL DEFAULT 0,
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    aces INTEGER NOT NULL DEFAULT 0,
    attacks INTEGER NOT NULL DEFAULT 0,
    blocks INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE INDEX IF NOT EXISTS idx_players_leaderboard
    ON players (wins DESC, matches_played DESC, aces DESC, updated_at DESC);`,
  `CREATE TABLE IF NOT EXISTS matches (
    id BIGSERIAL PRIMARY KEY,
    room_code VARCHAR(10) NOT NULL,
    team_format SMALLINT NOT NULL,
    points_per_set SMALLINT NOT NULL,
    best_of SMALLINT NOT NULL,
    winner_team VARCHAR(1) NOT NULL,
    sets_a SMALLINT NOT NULL,
    sets_b SMALLINT NOT NULL,
    set_history JSONB NOT NULL DEFAULT '[]'::jsonb,
    stats_a JSONB NOT NULL DEFAULT '{}'::jsonb,
    stats_b JSONB NOT NULL DEFAULT '{}'::jsonb,
    players JSONB NOT NULL DEFAULT '[]'::jsonb,
    played_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,
  `CREATE INDEX IF NOT EXISTS idx_matches_played_at
    ON matches (played_at DESC);`
];

// server/db/client.ts
function buildPoolConfig(databaseUrl) {
  const isLocal = databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1") || databaseUrl.includes("sslmode=disable");
  return {
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 3e4,
    connectionTimeoutMillis: 1e4,
    ssl: isLocal ? void 0 : { rejectUnauthorized: false }
  };
}
var DatabaseService = class {
  databaseUrl;
  pool = null;
  ready = false;
  constructor(databaseUrl) {
    const trimmed = databaseUrl?.trim() ?? "";
    this.databaseUrl = trimmed.length > 0 ? trimmed : null;
  }
  isConfigured() {
    return this.databaseUrl !== null;
  }
  isReady() {
    return this.ready && this.pool !== null;
  }
  async init() {
    if (!this.databaseUrl) {
      this.ready = false;
      return false;
    }
    if (!this.pool) {
      this.pool = new Pool(buildPoolConfig(this.databaseUrl));
      this.pool.on("error", (err) => {
        console.error("[VWYF DB] Unexpected idle client error:", err.message);
      });
    }
    await this.ensureSchema();
    this.ready = true;
    return true;
  }
  async ensureSchema() {
    if (!this.pool) {
      if (!this.databaseUrl) return;
      this.pool = new Pool(buildPoolConfig(this.databaseUrl));
    }
    const client = await this.pool.connect();
    try {
      for (const sql of SCHEMA_STATEMENTS) {
        await client.query(sql);
      }
    } finally {
      client.release();
    }
  }
  async ping() {
    if (!this.databaseUrl) {
      return { configured: false, connected: false, provider: "none" };
    }
    if (!this.pool) {
      return {
        configured: true,
        connected: false,
        provider: "neon-postgres",
        error: "Pool not initialized"
      };
    }
    const started = performance.now();
    try {
      await this.pool.query("SELECT 1");
      return {
        configured: true,
        connected: true,
        provider: "neon-postgres",
        latencyMs: Math.round(performance.now() - started)
      };
    } catch (err) {
      return {
        configured: true,
        connected: false,
        provider: "neon-postgres",
        error: err instanceof Error ? err.message : "Database ping failed"
      };
    }
  }
  async getServerVersion() {
    if (!this.pool) return null;
    const res = await this.pool.query("SELECT version()");
    return res.rows[0]?.version ?? null;
  }
  async getPlayerProfile(clientId) {
    if (!this.isReady() || !this.pool) return null;
    const res = await this.pool.query(
      `SELECT client_id, name, appearance, matches_played, wins, losses, aces, attacks, blocks, updated_at
       FROM players
       WHERE client_id = $1`,
      [clientId]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      clientId: row.client_id,
      name: sanitizePlayerName(row.name),
      appearance: sanitizeAppearance(row.appearance),
      matchesPlayed: row.matches_played,
      wins: row.wins,
      losses: row.losses,
      aces: row.aces,
      attacks: row.attacks,
      blocks: row.blocks,
      updatedAt: row.updated_at.toISOString()
    };
  }
  async upsertPlayerProfile(clientId, rawName, rawAppearance) {
    if (!this.isReady() || !this.pool) return null;
    const cleanName = sanitizePlayerName(rawName);
    const hasAppearance = rawAppearance !== void 0 && rawAppearance !== null;
    const cleanAppearance = hasAppearance ? sanitizeAppearance(rawAppearance) : null;
    const res = await this.pool.query(
      hasAppearance ? `INSERT INTO players (client_id, name, appearance, updated_at)
           VALUES ($1, $2, $3::jsonb, NOW())
           ON CONFLICT (client_id) DO UPDATE SET
             name = EXCLUDED.name,
             appearance = EXCLUDED.appearance,
             updated_at = NOW()
           RETURNING client_id, name, appearance, matches_played, wins, losses, aces, attacks, blocks, updated_at` : `INSERT INTO players (client_id, name, updated_at)
           VALUES ($1, $2, NOW())
           ON CONFLICT (client_id) DO UPDATE SET
             name = EXCLUDED.name,
             updated_at = NOW()
           RETURNING client_id, name, appearance, matches_played, wins, losses, aces, attacks, blocks, updated_at`,
      hasAppearance ? [clientId, cleanName, JSON.stringify(cleanAppearance)] : [clientId, cleanName]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      clientId: row.client_id,
      name: sanitizePlayerName(row.name),
      appearance: sanitizeAppearance(row.appearance),
      matchesPlayed: row.matches_played,
      wins: row.wins,
      losses: row.losses,
      aces: row.aces,
      attacks: row.attacks,
      blocks: row.blocks,
      updatedAt: row.updated_at.toISOString()
    };
  }
  async recordOnlineMatch(input) {
    if (!this.isReady() || !this.pool) return null;
    const { roomCode, finalState, participants } = input;
    const winnerTeam = finalState.winner ?? (finalState.setsWon.A >= finalState.setsWon.B ? "A" : "B");
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const insertRes = await client.query(
        `INSERT INTO matches (
          room_code, team_format, points_per_set, best_of,
          winner_team, sets_a, sets_b, set_history, stats_a, stats_b, players
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb)
        RETURNING id`,
        [
          roomCode.slice(0, 10),
          finalState.config.teamFormat,
          finalState.config.pointsPerSet,
          finalState.config.bestOf,
          winnerTeam,
          finalState.setsWon.A,
          finalState.setsWon.B,
          JSON.stringify(finalState.setHistory),
          JSON.stringify(finalState.stats.A),
          JSON.stringify(finalState.stats.B),
          JSON.stringify(participants)
        ]
      );
      for (const p of participants) {
        if (!p.clientId || p.isBot) continue;
        const won = p.team === winnerTeam;
        const teamStats = finalState.stats[p.team];
        await client.query(
          `INSERT INTO players (
            client_id, name, matches_played, wins, losses, aces, attacks, blocks, updated_at
          )
          VALUES ($1, $2, 1, $3, $4, $5, $6, $7, NOW())
          ON CONFLICT (client_id) DO UPDATE SET
            name = EXCLUDED.name,
            matches_played = players.matches_played + 1,
            wins = players.wins + $3,
            losses = players.losses + $4,
            aces = players.aces + $5,
            attacks = players.attacks + $6,
            blocks = players.blocks + $7,
            updated_at = NOW()`,
          [
            p.clientId,
            sanitizePlayerName(p.name),
            won ? 1 : 0,
            won ? 0 : 1,
            teamStats.aces,
            teamStats.attacks,
            teamStats.blocks
          ]
        );
      }
      await client.query("COMMIT");
      return Number(insertRes.rows[0]?.id ?? 0) || null;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {
      });
      throw err;
    } finally {
      client.release();
    }
  }
  async getLeaderboard(limit = 20) {
    if (!this.isReady() || !this.pool) return [];
    const safeLimit = Math.max(1, Math.min(100, Math.round(limit)));
    const res = await this.pool.query(
      `SELECT client_id, name, matches_played, wins, losses, aces, attacks, blocks
       FROM players
       WHERE matches_played > 0
       ORDER BY wins DESC, matches_played DESC, aces DESC, updated_at DESC
       LIMIT $1`,
      [safeLimit]
    );
    return res.rows.map((r) => ({
      clientId: r.client_id,
      name: sanitizePlayerName(r.name),
      matchesPlayed: r.matches_played,
      wins: r.wins,
      losses: r.losses,
      aces: r.aces,
      attacks: r.attacks,
      blocks: r.blocks
    }));
  }
  async getRecentMatches(limit = 20) {
    if (!this.isReady() || !this.pool) return [];
    const safeLimit = Math.max(1, Math.min(50, Math.round(limit)));
    const res = await this.pool.query(
      `SELECT id, room_code, team_format, points_per_set, best_of,
              winner_team, sets_a, sets_b, set_history, players, played_at
       FROM matches
       ORDER BY played_at DESC
       LIMIT $1`,
      [safeLimit]
    );
    return res.rows.map((r) => ({
      id: Number(r.id),
      roomCode: r.room_code,
      teamFormat: r.team_format,
      pointsPerSet: r.points_per_set,
      bestOf: r.best_of,
      winnerTeam: r.winner_team,
      setsA: r.sets_a,
      setsB: r.sets_b,
      setHistory: Array.isArray(r.set_history) ? r.set_history : [],
      players: Array.isArray(r.players) ? r.players : [],
      playedAt: r.played_at.toISOString()
    }));
  }
  async close() {
    this.ready = false;
    if (this.pool) {
      const p = this.pool;
      this.pool = null;
      await p.end();
    }
  }
};

// src/sim/math.ts
function vec3(x = 0, y = 0, z2 = 0) {
  return { x, y, z: z2 };
}
function cloneVec3(v) {
  return { x: v.x, y: v.y, z: v.z };
}
function lengthVec3(v) {
  return Math.hypot(v.x, v.y, v.z);
}
function distVec3(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
function distXZ(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function solveBallisticVelocity(start, target, flightTime, gravity, drag = 0.055) {
  const t = Math.max(0.22, flightTime);
  const dragComp = 1 + drag * t * 0.5;
  const vx = (target.x - start.x) / t * dragComp;
  const vz = (target.z - start.z) / t * dragComp;
  const vy = (target.y - start.y + 0.5 * gravity * t * t) / t * (1 + drag * t * 0.22);
  return { x: vx, y: vy, z: vz };
}

// src/sim/BallPhysics.ts
function getCourtSide(z2) {
  return z2 >= 0 ? 1 : -1;
}
function isPositionInBounds(x, z2) {
  const { halfWidth, halfLength } = GAME_CONFIG.court;
  const lineGrace = GAME_CONFIG.ball.radius * 0.55;
  return Math.abs(x) <= halfWidth + lineGrace && Math.abs(z2) <= halfLength + lineGrace;
}
function stepBallKinematics(pos, vel, dt) {
  const { ball: ballCfg, court } = GAME_CONFIG;
  const prevX = pos.x;
  const prevY = pos.y;
  const prevZ = pos.z;
  const previousSide = getCourtSide(prevZ);
  vel.y -= ballCfg.gravity * dt;
  const drag = Math.max(0, 1 - ballCfg.airDrag * dt);
  vel.x *= drag;
  vel.y *= drag;
  vel.z *= drag;
  const speed = lengthVec3(vel);
  if (speed > ballCfg.maxSpeed) {
    const ratio = ballCfg.maxSpeed / speed;
    vel.x *= ratio;
    vel.y *= ratio;
    vel.z *= ratio;
  }
  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
  pos.z += vel.z * dt;
  let hitNet = false;
  let hitNetTopTape = false;
  let hitPost = false;
  let hitAntennaOrOutside = false;
  let hitExternalObject = false;
  let hitGround = false;
  const netHalfSpan = court.halfWidth + court.postOffset;
  const netHalfThick = court.netThickness * 0.5 + ballCfg.radius;
  const crossedNetPlane = prevZ > 0 && pos.z <= 0 || prevZ < 0 && pos.z >= 0;
  let crossX = pos.x;
  let crossY = pos.y;
  if (crossedNetPlane && Math.abs(pos.z - prevZ) > 1e-6) {
    const frac = Math.abs(prevZ) / Math.abs(pos.z - prevZ);
    crossX = prevX + (pos.x - prevX) * frac;
    crossY = prevY + (pos.y - prevY) * frac;
  }
  if (crossedNetPlane) {
    const antennaTopY = court.netHeight + court.antennaHeightAboveNet;
    const distLeftAnt = Math.abs(crossX + court.halfWidth);
    const distRightAnt = Math.abs(crossX - court.halfWidth);
    const hitAntennaRod = crossY >= court.netBottomHeight && crossY <= antennaTopY + ballCfg.radius && (distLeftAnt <= court.antennaRadius + ballCfg.radius || distRightAnt <= court.antennaRadius + ballCfg.radius);
    const passedOutsideAntennas = Math.abs(crossX) >= court.halfWidth;
    if (hitAntennaRod || passedOutsideAntennas) {
      hitAntennaOrOutside = true;
    }
  } else if (Math.abs(pos.z) < ballCfg.radius + court.antennaRadius) {
    const antennaTopY = court.netHeight + court.antennaHeightAboveNet;
    if (pos.y >= court.netHeight && pos.y <= antennaTopY + ballCfg.radius && (Math.hypot(pos.x + court.halfWidth, pos.z) <= court.antennaRadius + ballCfg.radius || Math.hypot(pos.x - court.halfWidth, pos.z) <= court.antennaRadius + ballCfg.radius)) {
      hitAntennaOrOutside = true;
    }
  }
  if (Math.abs(pos.x) <= netHalfSpan + ballCfg.radius && (Math.abs(pos.z) < netHalfThick || crossedNetPlane)) {
    const postX = court.halfWidth + court.postOffset;
    const distLeftPost = Math.hypot(pos.x + postX, pos.z);
    const distRightPost = Math.hypot(pos.x - postX, pos.z);
    const postRadius = 0.09 + ballCfg.radius;
    if (pos.y <= court.netHeight + 0.25 && (distLeftPost < postRadius || distRightPost < postRadius)) {
      const signPost = distLeftPost < postRadius ? -1 : 1;
      const dx = pos.x - signPost * postX;
      const dz = pos.z;
      const d = Math.max(1e-4, Math.hypot(dx, dz));
      const nx = dx / d;
      const nz = dz / d;
      pos.x = signPost * postX + nx * postRadius;
      pos.z = nz * postRadius;
      const dot = vel.x * nx + vel.z * nz;
      if (dot < 0) {
        vel.x -= 1.65 * dot * nx;
        vel.z -= 1.65 * dot * nz;
      }
      hitNet = true;
      hitPost = true;
    } else if (Math.abs(pos.x) <= netHalfSpan) {
      const topTapeBottom = court.netHeight - ballCfg.netTopTapeHeight;
      const topTapeTop = court.netHeight + ballCfg.radius * 0.85;
      if (pos.y >= topTapeBottom && pos.y <= topTapeTop) {
        hitNet = true;
        hitNetTopTape = true;
        pos.y = court.netHeight + ballCfg.radius * 0.88;
        vel.y = Math.max(vel.y * 0.35 + ballCfg.netTopBounceUp, ballCfg.netTopBounceUp * 0.8);
        vel.z *= 0.48;
        vel.x *= 0.76;
      } else if (pos.y < topTapeBottom && pos.y >= court.netBottomHeight - ballCfg.radius) {
        hitNet = true;
        const approachSide = prevZ >= 0 ? 1 : -1;
        pos.z = approachSide * netHalfThick;
        vel.z = -Math.abs(vel.z) * ballCfg.netRestitution * -approachSide;
        if (vel.z * approachSide < 0.8) {
          vel.z = approachSide * Math.max(0.9, Math.abs(vel.z) * ballCfg.netRestitution);
        }
        vel.x *= 0.48;
        vel.y = Math.min(vel.y * 0.35, 1.4);
      }
    }
  }
  if (pos.x <= court.bleacherWallX + ballCfg.radius && Math.abs(pos.z) <= 10.5 && pos.y <= 4.8) {
    hitExternalObject = true;
  }
  if (pos.y <= ballCfg.radius) {
    pos.y = ballCfg.radius;
    hitGround = true;
    if (Math.abs(vel.y) > ballCfg.minBounceSpeed) {
      vel.y = Math.abs(vel.y) * ballCfg.groundRestitution;
    } else {
      vel.y = 0;
    }
    vel.x *= ballCfg.groundFriction;
    vel.z *= ballCfg.groundFriction;
  }
  const maxArenaX = court.halfWidth + court.playableMarginX + 6;
  const maxArenaZ = court.halfLength + court.playableMarginZ + 6;
  if (Math.abs(pos.x) >= maxArenaX || Math.abs(pos.z) >= maxArenaZ) {
    hitExternalObject = true;
  }
  pos.x = clamp(pos.x, -maxArenaX, maxArenaX);
  pos.z = clamp(pos.z, -maxArenaZ, maxArenaZ);
  const currentSide = getCourtSide(pos.z);
  const crossedNet = (!hitNet || hitNetTopTape) && !hitPost && !hitAntennaOrOutside && previousSide !== currentSide && pos.y >= court.netHeight - ballCfg.netTopTapeHeight;
  return {
    hitGround,
    hitNet,
    hitNetTopTape,
    hitPost,
    hitAntennaOrOutside,
    hitExternalObject,
    crossedNet,
    previousSide,
    currentSide
  };
}
function predictBallLanding(ball) {
  const { predictionMaxTime, predictionStepDt, radius } = GAME_CONFIG.ball;
  const simPos = cloneVec3(ball.position);
  const simVel = cloneVec3(ball.velocity);
  const points = [cloneVec3(simPos)];
  let time = 0;
  let hitsNet = false;
  let step = 0;
  if (!ball.inPlay && simPos.y <= radius + 0.05 && lengthVec3(simVel) < 0.2) {
    return {
      willLand: false,
      landingPos: { x: simPos.x, y: 0, z: simPos.z },
      timeToLand: 0,
      landingSide: getCourtSide(simPos.z),
      inBounds: isPositionInBounds(simPos.x, simPos.z),
      hitsNet: false,
      points
    };
  }
  while (time < predictionMaxTime) {
    const res = stepBallKinematics(simPos, simVel, predictionStepDt);
    time += predictionStepDt;
    step++;
    if (res.hitNet) hitsNet = true;
    if (step % 3 === 0 || res.hitGround) {
      points.push(cloneVec3(simPos));
    }
    if (res.hitGround) {
      return {
        willLand: true,
        landingPos: { x: simPos.x, y: 0, z: simPos.z },
        timeToLand: time,
        landingSide: getCourtSide(simPos.z),
        inBounds: isPositionInBounds(simPos.x, simPos.z),
        hitsNet,
        points
      };
    }
  }
  return {
    willLand: false,
    landingPos: { x: simPos.x, y: 0, z: simPos.z },
    timeToLand: predictionMaxTime,
    landingSide: getCourtSide(simPos.z),
    inBounds: isPositionInBounds(simPos.x, simPos.z),
    hitsNet,
    points
  };
}
function predictBallAtTime(ball, targetTimeSec) {
  const dt = GAME_CONFIG.ball.predictionStepDt;
  const simPos = cloneVec3(ball.position);
  const simVel = cloneVec3(ball.velocity);
  const steps = Math.max(0, Math.round(targetTimeSec / dt));
  for (let i = 0; i < steps; i++) {
    const res = stepBallKinematics(simPos, simVel, dt);
    if (res.hitGround) break;
  }
  return simPos;
}

// src/sim/PlayerSim.ts
function stepPlayer(player, input, dt, options) {
  const cfg = GAME_CONFIG.player;
  const court = GAME_CONFIG.court;
  const { courtSide, speedMultiplier = 1, restrictBehindBaseline = false, freezeMovement = false } = options;
  let startedDive = false;
  let startedJump = false;
  player.touchCooldown = Math.max(0, player.touchCooldown - dt);
  player.diveCooldownTimer = Math.max(0, player.diveCooldownTimer - dt);
  player.actionAnimTimer = Math.max(0, player.actionAnimTimer - dt);
  if (input.primaryAction) {
    player.primaryBufferTimer = cfg.inputBufferSec;
  } else {
    player.primaryBufferTimer = Math.max(0, player.primaryBufferTimer - dt);
  }
  const setCfg = GAME_CONFIG.touch.set;
  const setWorldX = clamp(
    input.setTargetX * courtSide * (court.halfWidth - 0.4),
    -(court.halfWidth - 0.4),
    court.halfWidth - 0.4
  );
  const setWorldZ = courtSide * (setCfg.minNetZ + clamp(input.setTargetZ, 0, 1) * (setCfg.maxOwnZ - setCfg.minNetZ));
  player.setAimTarget = { x: setWorldX, y: 0.04, z: setWorldZ };
  if (player.isGrounded && !restrictBehindBaseline && !freezeMovement) {
    if (input.secondaryHeld) {
      if (!player.setCharging) {
        if (player.touchCooldown <= 0) {
          player.setCharging = true;
          player.setCharge = setCfg.minPower;
          player.setChargeDir = 1;
        }
      } else {
        player.setCharge += player.setChargeDir * setCfg.chargeRate * dt;
        if (player.setCharge >= setCfg.maxPower) {
          player.setCharge = setCfg.maxPower;
          player.setChargeDir = -1;
        } else if (player.setCharge <= setCfg.minPower) {
          player.setCharge = setCfg.minPower;
          player.setChargeDir = 1;
        }
      }
      player.secondaryBufferTimer = Math.max(0, player.secondaryBufferTimer - dt);
    } else if (player.setCharging) {
      player.releasedSetPower = clamp(player.setCharge, setCfg.minPower, setCfg.maxPower);
      player.secondaryBufferTimer = setCfg.releaseBufferSec;
      player.setCharging = false;
      player.setCharge = 0;
      player.setChargeDir = 1;
    } else if (input.secondaryAction) {
      player.releasedSetPower = setCfg.minPower;
      player.secondaryBufferTimer = cfg.inputBufferSec;
    } else {
      player.secondaryBufferTimer = Math.max(0, player.secondaryBufferTimer - dt);
    }
  } else {
    player.setCharging = false;
    player.setCharge = 0;
    player.setChargeDir = 1;
    if (input.secondaryAction) {
      player.secondaryBufferTimer = cfg.inputBufferSec;
    } else {
      player.secondaryBufferTimer = Math.max(0, player.secondaryBufferTimer - dt);
    }
  }
  let desiredWorldX = input.moveX * courtSide;
  let desiredWorldZ = -input.moveZ * courtSide;
  const inputLen = Math.hypot(desiredWorldX, desiredWorldZ);
  if (inputLen > 1) {
    desiredWorldX /= inputLen;
    desiredWorldZ /= inputLen;
  }
  if (freezeMovement) {
    desiredWorldX = 0;
    desiredWorldZ = 0;
  }
  if (player.diveRecoveryTimer > 0) {
    player.diveRecoveryTimer = Math.max(0, player.diveRecoveryTimer - dt);
    const decel = cfg.deceleration * 0.85 * dt;
    const hSpeed = Math.hypot(player.velocity.x, player.velocity.z);
    if (hSpeed <= decel) {
      player.velocity.x = 0;
      player.velocity.z = 0;
    } else {
      const ratio = (hSpeed - decel) / hSpeed;
      player.velocity.x *= ratio;
      player.velocity.z *= ratio;
    }
  } else if (player.diveTimer > 0) {
    player.diveTimer = Math.max(0, player.diveTimer - dt);
    const progress = 1 - player.diveTimer / cfg.diveDuration;
    const currentDiveSpeed = cfg.diveSpeed * (1 - progress * 0.45);
    player.velocity.x = player.diveDirX * currentDiveSpeed;
    player.velocity.z = player.diveDirZ * currentDiveSpeed;
    if (player.diveTimer === 0) {
      player.diveRecoveryTimer = cfg.diveRecovery;
    }
  } else {
    if (!freezeMovement && !restrictBehindBaseline && input.dive && player.isGrounded && player.diveCooldownTimer <= 0) {
      let dirX = desiredWorldX;
      let dirZ = desiredWorldZ;
      if (Math.hypot(dirX, dirZ) < 0.15) {
        if (player.controller !== "bot") {
          const cursorOnOpp = input.setTargetZ <= 5e-3;
          const oppSide = courtSide === 1 ? -1 : 1;
          const maxAimX = court.halfWidth + 1.35;
          const maxDepthZ = court.halfLength + 1.4;
          const rawDepthNorm = clamp((input.aimDepth + 1) * 0.5, 0, 1);
          const mouseX = cursorOnOpp ? clamp(input.aimX * courtSide * maxAimX, -maxAimX, maxAimX) : player.setAimTarget.x;
          const mouseZ = cursorOnOpp ? oppSide * (1.8 + rawDepthNorm * (maxDepthZ - 1.8)) : player.setAimTarget.z;
          const dx = mouseX - player.position.x;
          const dz = mouseZ - player.position.z;
          const dLen = Math.hypot(dx, dz);
          if (dLen >= 0.25) {
            dirX = dx / dLen;
            dirZ = dz / dLen;
          } else {
            dirX = 0;
            dirZ = -courtSide;
          }
        } else {
          dirX = 0;
          dirZ = -courtSide;
        }
      } else {
        const len = Math.hypot(dirX, dirZ);
        dirX /= len;
        dirZ /= len;
      }
      player.diveDirX = dirX;
      player.diveDirZ = dirZ;
      player.diveTimer = cfg.diveDuration;
      player.diveCooldownTimer = cfg.diveCooldown;
      player.lastAction = "dive";
      player.actionAnimTimer = cfg.diveDuration + cfg.diveRecovery * 0.6;
      player.facingYaw = Math.atan2(dirX, dirZ);
      startedDive = true;
    } else {
      const maxSpd = cfg.maxSpeed * speedMultiplier;
      const targetVx = desiredWorldX * maxSpd;
      const targetVz = desiredWorldZ * maxSpd;
      const control = player.isGrounded ? 1 : cfg.airControlFactor;
      const accelRate = (inputLen > 0.05 ? cfg.acceleration : cfg.deceleration) * control;
      const dvx = targetVx - player.velocity.x;
      const dvz = targetVz - player.velocity.z;
      const distV = Math.hypot(dvx, dvz);
      const maxStep = accelRate * dt;
      if (distV <= maxStep) {
        player.velocity.x = targetVx;
        player.velocity.z = targetVz;
      } else if (distV > 1e-6) {
        player.velocity.x += dvx / distV * maxStep;
        player.velocity.z += dvz / distV * maxStep;
      }
      if (!freezeMovement && input.jump && player.isGrounded) {
        player.velocity.y = cfg.jumpVelocity;
        player.isGrounded = false;
        startedJump = true;
      }
    }
  }
  if (!player.isGrounded) {
    player.velocity.y -= cfg.gravity * dt;
  }
  player.position.x += player.velocity.x * dt;
  player.position.y += player.velocity.y * dt;
  player.position.z += player.velocity.z * dt;
  if (player.position.y <= 0) {
    player.position.y = 0;
    player.velocity.y = 0;
    player.isGrounded = true;
  }
  const maxX = court.halfWidth + court.playableMarginX;
  const maxZ = court.halfLength + court.playableMarginZ;
  if (restrictBehindBaseline) {
    const maxServeX = court.halfWidth + court.serveZoneExtraX;
    player.position.x = clamp(player.position.x, -maxServeX, maxServeX);
    const minServeZ = court.serveLineZ;
    const maxServeZ = court.serveLineZ + court.serveZoneDepth;
    if (courtSide === 1) {
      player.position.z = clamp(player.position.z, minServeZ, maxServeZ);
    } else {
      player.position.z = clamp(player.position.z, -maxServeZ, -minServeZ);
    }
  } else {
    player.position.x = clamp(player.position.x, -maxX, maxX);
    if (courtSide === 1) {
      player.position.z = clamp(player.position.z, cfg.netClearanceZ, maxZ);
    } else {
      player.position.z = clamp(player.position.z, -maxZ, -cfg.netClearanceZ);
    }
  }
  const horizSpeed = Math.hypot(player.velocity.x, player.velocity.z);
  const netYaw = courtSide === 1 ? Math.PI : 0;
  const forwardSpeedTowardNet = -player.velocity.z * courtSide;
  const lateralSpeed = player.velocity.x * courtSide;
  if (player.diveTimer > 0) {
    player.facingYaw = Math.atan2(player.diveDirX, player.diveDirZ);
  } else if (restrictBehindBaseline || player.setCharging) {
    const slightBias = clamp(lateralSpeed / Math.max(1, cfg.maxSpeed), -1, 1) * -0.22;
    player.facingYaw = lerpAngle(player.facingYaw, netYaw + slightBias, Math.min(1, dt * 13));
  } else if (!player.isGrounded) {
    player.facingYaw = lerpAngle(player.facingYaw, netYaw, Math.min(1, dt * 9));
  } else if (horizSpeed > 0.55) {
    const nearNet = Math.abs(player.position.z) <= 2.35;
    const isLateralStrafe = Math.abs(lateralSpeed) > Math.abs(forwardSpeedTowardNet) * 1.15;
    const isBackpedal = forwardSpeedTowardNet < -0.5 && Math.abs(forwardSpeedTowardNet) >= Math.abs(lateralSpeed) * 0.65;
    if (nearNet && isLateralStrafe) {
      const openAngle = clamp(lateralSpeed / cfg.maxSpeed, -1, 1) * -0.36;
      player.facingYaw = lerpAngle(player.facingYaw, netYaw + openAngle, Math.min(1, dt * 14));
    } else if (isBackpedal && horizSpeed < cfg.maxSpeed * 0.88) {
      const openAngle = clamp(lateralSpeed / cfg.maxSpeed, -1, 1) * -0.28;
      player.facingYaw = lerpAngle(player.facingYaw, netYaw + openAngle, Math.min(1, dt * 12));
    } else if (isLateralStrafe && horizSpeed < cfg.maxSpeed * 0.82) {
      const openAngle = clamp(lateralSpeed / cfg.maxSpeed, -1, 1) * -0.52;
      player.facingYaw = lerpAngle(player.facingYaw, netYaw + openAngle, Math.min(1, dt * 12));
    } else {
      const moveYaw = Math.atan2(player.velocity.x, player.velocity.z);
      player.facingYaw = lerpAngle(player.facingYaw, moveYaw, Math.min(1, dt * 13));
    }
  } else {
    player.facingYaw = lerpAngle(player.facingYaw, netYaw, Math.min(1, dt * 10));
  }
  player.isBlocking = !player.isGrounded && Math.abs(player.position.z) <= GAME_CONFIG.touch.blockNetDist && player.position.y >= 0.42;
  return { startedDive, startedJump };
}
function lerpAngle(current, target, t) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

// src/sim/TouchSystem.ts
function deterministicJitter(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}
function gradeTiming(errorRatio) {
  const { perfectMaxError, goodMaxError } = GAME_CONFIG.touch.timing;
  if (errorRatio <= perfectMaxError) return "perfect";
  if (errorRatio <= goodMaxError) return "good";
  return "bad";
}
function tryBlockTouch(player, playerSide, ball, tick) {
  if (!player.isBlocking || player.touchCooldown > 0) return null;
  if (ball.lastTouchedByTeam === player.team) return null;
  const cfg = GAME_CONFIG.touch;
  const movingTowardUs = ball.velocity.z * playerSide > 0.4;
  if (!movingTowardUs) return null;
  const dx = Math.abs(ball.position.x - player.position.x);
  const dz = Math.abs(ball.position.z - player.position.z);
  const nearNet = Math.abs(ball.position.z) <= 1.05 && ball.position.z * playerSide >= -0.45;
  const handsTopY = player.position.y + GAME_CONFIG.player.height + 0.72;
  const handsBottomY = Math.max(cfg.blockMinY, player.position.y + 1.35);
  if (dx <= cfg.blockHalfWidth && (dz <= cfg.blockDepth || nearNet) && ball.position.y >= handsBottomY && ball.position.y <= handsTopY) {
    const horizErr = clamp(dx / cfg.blockHalfWidth, 0, 1);
    const idealBlockY = handsTopY - 0.35;
    const vertErr = clamp(Math.abs(ball.position.y - idealBlockY) / 0.9, 0, 1);
    const errorRatio = clamp(horizErr * 0.6 + vertErr * 0.4, 0, 1);
    const grade = gradeTiming(errorRatio);
    const oppSide = playerSide === 1 ? -1 : 1;
    const jitter = deterministicJitter(tick + ball.position.x * 17);
    const incomingSpeed = lengthVec3(ball.velocity);
    if (incomingSpeed >= 23.5) {
      const toolChance = clamp((incomingSpeed - 22) / 14, 0.14, 0.52) * (grade === "perfect" ? 0.35 : 1);
      const roll = (deterministicJitter(tick * 3.7 + incomingSpeed * 7.1) + 1) * 0.5;
      if (roll < toolChance) {
        const outSign = jitter >= 0 ? 1 : -1;
        const outTargetX = outSign * (GAME_CONFIG.court.halfWidth + 2.6 + Math.abs(jitter) * 1.4);
        const outTargetZ = playerSide * (2.5 + Math.abs(jitter) * 2.5);
        const toolVel = solveBallisticVelocity(
          ball.position,
          { x: outTargetX, y: 0.24, z: outTargetZ },
          0.95,
          GAME_CONFIG.ball.gravity,
          GAME_CONFIG.ball.airDrag
        );
        toolVel.y = Math.max(toolVel.y, 4.8);
        return {
          touched: true,
          touchType: "block",
          grade: "bad",
          errorRatio: 0.9,
          newVelocity: toolVel,
          newSpin: { x: playerSide * 5, y: outSign * 10, z: 0 },
          tooledBlock: true
        };
      }
    }
    const targetX = clamp(
      ball.position.x + jitter * (grade === "perfect" ? 0.85 : 1.9),
      -GAME_CONFIG.court.halfWidth + 0.6,
      GAME_CONFIG.court.halfWidth - 0.6
    );
    const targetZ = oppSide * (grade === "perfect" ? 1.85 + Math.abs(jitter) * 1.1 : 3.6 + Math.abs(jitter) * 1.8);
    const flightTime = grade === "perfect" ? 0.34 : grade === "good" ? 0.56 : 0.85;
    const newVel = solveBallisticVelocity(
      ball.position,
      { x: targetX, y: 0.24, z: targetZ },
      flightTime,
      GAME_CONFIG.ball.gravity,
      GAME_CONFIG.ball.airDrag
    );
    if (grade !== "bad" && ball.position.y < GAME_CONFIG.court.netHeight + 0.25) {
      newVel.y = Math.max(newVel.y, 2.8);
    }
    return {
      touched: true,
      touchType: "block",
      grade,
      errorRatio,
      newVelocity: newVel,
      newSpin: { x: oppSide * 8, y: jitter * 3, z: 0 }
    };
  }
  return null;
}
function isFrontRowSlot(slotIndex, teamFormat, serverIndex) {
  if (teamFormat <= 2) return true;
  const rot = (serverIndex % teamFormat + teamFormat) % teamFormat;
  if (teamFormat === 3) {
    return slotIndex !== rot;
  }
  return slotIndex !== rot && slotIndex !== (rot + 1) % 4;
}
function checkBlockNetInterference(blocker, blockerSide, ball, allPlayers, spikeCharge, teamTouchCount) {
  if (!blocker.isBlocking || blocker.touchCooldown > 0) return false;
  if (ball.lastTouchedByTeam === blocker.team) return false;
  if (ball.position.z * blockerSide >= -0.1) return false;
  const cfg = GAME_CONFIG.touch;
  const dx = Math.abs(ball.position.x - blocker.position.x);
  const dz = Math.abs(ball.position.z - blocker.position.z);
  const handsTopY = blocker.position.y + GAME_CONFIG.player.height + 0.72;
  const handsBottomY = Math.max(cfg.blockMinY, blocker.position.y + 1.35);
  const handsReachBall = dx <= cfg.blockHalfWidth && dz <= cfg.blockDepth + 0.55 && Math.abs(ball.position.z) <= 0.68 && ball.position.y >= handsBottomY && ball.position.y <= handsTopY;
  if (!handsReachBall) return false;
  if (spikeCharge && spikeCharge.team !== blocker.team) {
    return true;
  }
  const movingTowardBlocker = ball.velocity.z * blockerSide > 0.4;
  if (!movingTowardBlocker) {
    const oppNearby = allPlayers.some(
      (o) => o.team !== blocker.team && distXZ(o.position, ball.position) <= 2.8 && o.touchCooldown <= 0.1
    );
    if (oppNearby || teamTouchCount < GAME_CONFIG.rules.maxTouchesPerTeam) {
      return true;
    }
  }
  return false;
}
function checkAssistedHit(player, allPlayers) {
  if (player.isGrounded || player.position.y <= 0.25) return null;
  const court = GAME_CONFIG.court;
  const rules = GAME_CONFIG.rules;
  const postX = court.halfWidth + court.postOffset;
  if (Math.abs(player.position.z) < 0.3 || Math.abs(player.position.z) < rules.assistedPostDist && (Math.hypot(player.position.x + postX, player.position.z) < rules.assistedPostDist || Math.hypot(player.position.x - postX, player.position.z) < rules.assistedPostDist)) {
    return "structure";
  }
  for (const mate of allPlayers) {
    if (mate.team !== player.team || mate.id === player.id) continue;
    if (distXZ(player.position, mate.position) < rules.assistedTeammateDist && player.position.y > mate.position.y + 0.25) {
      return "teammate";
    }
  }
  return null;
}
function pointToSegmentDist2D(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}
function checkServeScreening(server, servingSide, aimTarget, teammates) {
  const rules = GAME_CONFIG.rules;
  const inSightline = [];
  for (const mate of teammates) {
    if (mate.team !== server.team || mate.id === server.id) continue;
    const zOwn = mate.position.z * servingSide;
    const srvZOwn = server.position.z * servingSide;
    if (zOwn < 0.35 || zOwn >= srvZOwn - 0.5) continue;
    const lateralDist = pointToSegmentDist2D(
      mate.position.x,
      mate.position.z,
      server.position.x,
      server.position.z,
      aimTarget.x,
      aimTarget.z
    );
    if (lateralDist <= rules.screeningSightlineWidth) {
      if (!mate.isGrounded || mate.isBlocking || mate.lastAction === "set" && mate.actionAnimTimer > 0) {
        return true;
      }
      inSightline.push(mate);
    }
  }
  for (let i = 0; i < inSightline.length; i++) {
    for (let j = i + 1; j < inSightline.length; j++) {
      if (distXZ(inSightline[i].position, inSightline[j].position) <= rules.screeningClusterDist) {
        return true;
      }
    }
  }
  return false;
}
function getDiveContactCenter(player) {
  const offset = GAME_CONFIG.touch.diveForwardOffset;
  return {
    x: player.position.x + player.diveDirX * offset,
    y: player.position.y,
    z: player.position.z + player.diveDirZ * offset
  };
}
function tryPlayerTouch(player, input, playerSide, ball, teammates, teamTouchCount, teamSize, tick, isJumpServeHit = false) {
  if (player.touchCooldown > 0) return null;
  const isDiving = player.diveTimer > 0;
  const wantsPrimary = player.primaryBufferTimer > 0;
  const ballSpeed = Math.hypot(ball.velocity.x, ball.velocity.y, ball.velocity.z);
  const wantsHeldSet = player.isGrounded && player.setCharging && ballSpeed > 0.55;
  const wantsSecondary = player.secondaryBufferTimer > 0 || wantsHeldSet;
  if (!wantsPrimary && !wantsSecondary && !isDiving) return null;
  const cfg = GAME_CONFIG.touch;
  const court = GAME_CONFIG.court;
  const ballCfg = GAME_CONFIG.ball;
  const reach = isDiving ? cfg.diveReach : player.isGrounded ? cfg.groundReach : cfg.airReach;
  const minY = player.isGrounded ? cfg.minHeightGround : Math.max(cfg.minHeightAir, player.position.y + 0.55);
  const maxY = isDiving ? cfg.maxHeightDive : player.isGrounded ? cfg.maxHeightGround : Math.min(cfg.maxHeightAir, player.position.y + GAME_CONFIG.player.height + 0.95);
  const contactOrigin = isDiving ? getDiveContactCenter(player) : player.position;
  const hDist = distXZ(contactOrigin, ball.position);
  if (hDist > reach) return null;
  if (ball.position.y < minY || ball.position.y > maxY) return null;
  let touchType;
  if (isJumpServeHit) {
    touchType = "serve_jump";
  } else if (!player.isGrounded) {
    if (wantsSecondary && !wantsPrimary) {
      const isJumpSet = teamSize > 1 && teamTouchCount === 1 && input.setTargetZ > 0.15 && Math.abs(player.position.z) > 1.35;
      touchType = isJumpSet ? "set" : "tip";
    } else {
      touchType = "spike";
    }
  } else if (isDiving) {
    touchType = "bump";
  } else if (teamSize === 1) {
    touchType = wantsSecondary ? "tip" : "bump";
  } else if (teamTouchCount >= 2) {
    touchType = wantsSecondary ? "tip" : "bump";
  } else if (wantsSecondary) {
    touchType = "set";
  } else if (teamTouchCount === 1) {
    touchType = "set";
  } else {
    touchType = "bump";
  }
  let idealY = isDiving ? 0.55 : cfg.bump.idealHeight;
  if (touchType === "set") idealY = cfg.set.idealHeight;
  else if (touchType === "spike" || touchType === "serve_jump" || touchType === "tip") {
    idealY = player.position.y + GAME_CONFIG.player.height + cfg.spike.idealHeightOffset;
  }
  const horizErr = clamp(hDist / reach, 0, 1);
  const vertErr = clamp(Math.abs(ball.position.y - idealY) / 1.35, 0, 1);
  const divePenalty = isDiving ? 0.16 : 0;
  const errorRatio = clamp(horizErr * 0.58 + vertErr * 0.42 + divePenalty, 0, 1);
  const grade = gradeTiming(errorRatio);
  const oppSide = playerSide === 1 ? -1 : 1;
  const jitterX = deterministicJitter(tick * 1.7 + player.position.x * 13);
  const jitterZ = deterministicJitter(tick * 2.3 + ball.position.z * 19);
  const aimWorldX = clamp(
    input.aimX * playerSide * (court.halfWidth - 0.55),
    -(court.halfWidth - 0.45),
    court.halfWidth - 0.45
  );
  const depthNorm = clamp((input.aimDepth + 1) * 0.5, 0.15, 0.95);
  const aimWorldZ = oppSide * (1.8 + depthNorm * (court.halfLength - 2.3));
  const otherTeammates = teammates.filter((t) => t.id !== player.id);
  let newVelocity;
  let newSpin = { x: 0, y: 0, z: 0 };
  if (touchType === "serve_jump") {
    const spread = grade === "perfect" ? 0.25 : grade === "good" ? 0.9 : 2.3;
    const target = {
      x: aimWorldX + jitterX * spread,
      y: ballCfg.radius,
      z: oppSide * clamp(5.2 + depthNorm * 3.5 + jitterZ * spread, 2.5, court.halfLength + (grade === "bad" ? 1.8 : -0.4))
    };
    const speed = grade === "perfect" ? GAME_CONFIG.serve.jumpServeSpeedPerfect : grade === "good" ? GAME_CONFIG.serve.jumpServeSpeedGood : GAME_CONFIG.serve.jumpServeSpeedBad;
    newVelocity = solveDrivenShotVelocity(ball.position, target, speed, oppSide, grade === "bad" ? 2.25 : court.netHeight + 0.28);
    newSpin = { x: oppSide * 14, y: jitterX * 4, z: 0 };
  } else if (touchType === "spike") {
    const spread = grade === "perfect" ? 0.22 : grade === "good" ? cfg.spike.goodSpread : cfg.spike.badSpread;
    const distFromNet = Math.abs(ball.position.z);
    const minTargetZ = distFromNet < 3 ? 2.2 : 4.2;
    const targetZMag = clamp(
      minTargetZ + depthNorm * (court.halfLength - minTargetZ - 0.45) + jitterZ * spread,
      1.7,
      court.halfLength + (grade === "bad" ? 2.1 : -0.35)
    );
    const target = {
      x: clamp(
        aimWorldX + jitterX * spread,
        -(court.halfWidth + (grade === "bad" ? 1.6 : -0.35)),
        court.halfWidth + (grade === "bad" ? 1.6 : -0.35)
      ),
      y: ballCfg.radius,
      z: oppSide * targetZMag
    };
    const speed = grade === "perfect" ? cfg.spike.speedPerfect : grade === "good" ? cfg.spike.speedGood : cfg.spike.speedBad;
    const minClearance = grade === "bad" ? court.netHeight - 0.15 : court.netHeight + 0.24;
    newVelocity = solveDrivenShotVelocity(ball.position, target, speed, oppSide, minClearance);
    newSpin = { x: oppSide * 16, y: jitterX * 5, z: 0 };
  } else if (touchType === "tip") {
    const spread = grade === "perfect" ? 0.28 : grade === "good" ? 0.75 : 1.75;
    const target = {
      x: clamp(aimWorldX + jitterX * spread, -court.halfWidth + 0.4, court.halfWidth - 0.4),
      y: ballCfg.radius,
      z: oppSide * clamp(cfg.tip.targetNetZ + depthNorm * 2.6 + jitterZ * spread, 1.3, court.halfLength - 0.6)
    };
    const ft = grade === "perfect" ? cfg.tip.flightTimePerfect : grade === "good" ? cfg.tip.flightTimeGood : cfg.tip.flightTimeBad;
    newVelocity = solveArcClearingNet(
      ball.position,
      target,
      ft,
      court.netHeight + (grade === "bad" ? 0.1 : 0.75)
    );
    newSpin = { x: oppSide * 4, y: 0, z: 0 };
  } else if (touchType === "set") {
    const spread = grade === "perfect" ? 0.12 : grade === "good" ? cfg.set.goodSpread : cfg.set.badSpread;
    const setX = clamp(
      player.setAimTarget.x + jitterX * spread,
      -court.halfWidth + 0.35,
      court.halfWidth - 0.35
    );
    const setZMag = clamp(
      Math.abs(player.setAimTarget.z) + jitterZ * (spread * 0.5),
      cfg.set.minNetZ,
      cfg.set.maxOwnZ
    );
    const setZ = playerSide * setZMag;
    let setPower;
    if (wantsHeldSet) {
      setPower = clamp(player.setCharge, cfg.set.minPower, cfg.set.maxPower);
    } else if (wantsSecondary) {
      setPower = clamp(player.releasedSetPower, cfg.set.minPower, cfg.set.maxPower);
    } else {
      const distToTarget = Math.hypot(setX - ball.position.x, setZ - ball.position.z);
      setPower = clamp(0.18 + distToTarget / 8.5 * 0.72, cfg.set.minPower, cfg.set.maxPower);
    }
    const timingPowerMult = grade === "bad" ? 0.85 : 1;
    const effectivePower = clamp(setPower * timingPowerMult, cfg.set.minPower, cfg.set.maxPower);
    const ft = cfg.set.minFlightTime + (cfg.set.maxFlightTime - cfg.set.minFlightTime) * effectivePower;
    const targetY = cfg.set.minTargetY + (cfg.set.maxTargetY - cfg.set.minTargetY) * effectivePower;
    const target = { x: setX, y: targetY, z: setZ };
    newVelocity = solveBallisticVelocity(
      ball.position,
      target,
      ft,
      ballCfg.gravity,
      ballCfg.airDrag
    );
    const minVyForPower = cfg.set.minUpwardVy + (cfg.set.maxUpwardVy - cfg.set.minUpwardVy) * effectivePower * 0.65;
    newVelocity.y = clamp(Math.max(newVelocity.y, minVyForPower), cfg.set.minUpwardVy * 0.7, cfg.set.maxUpwardVy);
    newSpin = { x: -playerSide * (1.8 + effectivePower * 2.5), y: 0, z: 0 };
  } else {
    const sendOverNet = teamSize === 1 || teamTouchCount >= 2;
    if (isDiving && player.controller !== "bot") {
      const cursorOnOpponentCourt = input.setTargetZ <= 5e-3;
      const diveSendOverNet = sendOverNet || cursorOnOpponentCourt;
      if (diveSendOverNet) {
        const spread = grade === "perfect" ? 0.25 : grade === "good" ? 0.85 : 2.1;
        const maxDiveAimX = court.halfWidth + 1.35;
        const maxDiveDepthZ = court.halfLength + 1.4;
        const rawDepthNorm = clamp((input.aimDepth + 1) * 0.5, 0, 1);
        const mouseOppX = cursorOnOpponentCourt ? clamp(input.aimX * playerSide * maxDiveAimX, -maxDiveAimX, maxDiveAimX) : clamp(player.setAimTarget.x, -(court.halfWidth - 0.45), court.halfWidth - 0.45);
        const mouseOppZMag = cursorOnOpponentCourt ? 1.8 + rawDepthNorm * (maxDiveDepthZ - 1.8) : 3.2;
        const target = {
          x: clamp(
            mouseOppX + jitterX * spread,
            -(court.halfWidth + 1.8),
            court.halfWidth + 1.8
          ),
          y: ballCfg.radius,
          z: oppSide * clamp(mouseOppZMag + jitterZ * spread, 1.8, court.halfLength + 1.8)
        };
        const ft = grade === "perfect" ? 1.12 : grade === "good" ? 1.24 : 1.38;
        newVelocity = solveArcClearingNet(
          ball.position,
          target,
          ft,
          court.netHeight + (grade === "bad" ? 0.12 : 0.85)
        );
        newSpin = { x: oppSide * 5, y: jitterX * 2, z: 0 };
      } else {
        const spread = grade === "perfect" ? 0.22 : grade === "good" ? cfg.bump.goodSpread : cfg.bump.badSpread;
        const targetX = clamp(
          player.setAimTarget.x + jitterX * spread,
          -court.halfWidth + 0.35,
          court.halfWidth - 0.35
        );
        const targetZ = playerSide * clamp(
          Math.abs(player.setAimTarget.z) + jitterZ * spread * 0.6,
          cfg.set.minNetZ,
          court.halfLength - 0.35
        );
        const ft = grade === "perfect" ? cfg.bump.flightTimePerfect : grade === "good" ? cfg.bump.flightTimeGood : cfg.bump.flightTimeBad;
        newVelocity = solveBallisticVelocity(
          ball.position,
          { x: targetX, y: cfg.bump.targetY, z: targetZ },
          ft,
          ballCfg.gravity,
          ballCfg.airDrag
        );
        newVelocity.y = Math.max(newVelocity.y, grade === "bad" ? 6.8 : 8.8);
        newSpin = { x: -playerSide * 3, y: jitterX * 2, z: 0 };
      }
    } else if (sendOverNet) {
      const spread = grade === "perfect" ? 0.35 : grade === "good" ? 0.95 : 2.2;
      const target = {
        x: clamp(
          aimWorldX + jitterX * spread,
          -(court.halfWidth + (grade === "bad" ? 1.5 : -0.45)),
          court.halfWidth + (grade === "bad" ? 1.5 : -0.45)
        ),
        y: ballCfg.radius,
        z: oppSide * clamp(Math.abs(aimWorldZ) + jitterZ * spread, 2, court.halfLength + (grade === "bad" ? 1.6 : -0.5))
      };
      const ft = grade === "perfect" ? 1.12 : grade === "good" ? 1.24 : 1.38;
      newVelocity = solveArcClearingNet(
        ball.position,
        target,
        ft,
        court.netHeight + (grade === "bad" ? 0.12 : 0.85)
      );
      newSpin = { x: oppSide * 5, y: jitterX * 2, z: 0 };
    } else {
      const setter = pickBestTargetTeammate(otherTeammates, playerSide, 0, false);
      const spread = grade === "perfect" ? 0.25 : grade === "good" ? cfg.bump.goodSpread : cfg.bump.badSpread;
      const targetX = clamp(
        (setter ? setter.position.x * 0.55 : 0) + jitterX * spread,
        -court.halfWidth + 0.7,
        court.halfWidth - 0.7
      );
      const targetZ = playerSide * clamp((setter ? Math.abs(setter.position.z) * 0.6 + 0.9 : 2.3) + jitterZ * spread * 0.6, 1.1, 4.6);
      const ft = grade === "perfect" ? cfg.bump.flightTimePerfect : grade === "good" ? cfg.bump.flightTimeGood : cfg.bump.flightTimeBad;
      newVelocity = solveBallisticVelocity(
        ball.position,
        { x: targetX, y: cfg.bump.targetY, z: targetZ },
        ft,
        ballCfg.gravity,
        ballCfg.airDrag
      );
      newVelocity.y = Math.max(newVelocity.y, grade === "bad" ? 6.8 : 8.8);
      newSpin = { x: -playerSide * 3, y: jitterX * 2, z: 0 };
    }
  }
  return {
    touched: true,
    touchType,
    grade,
    errorRatio,
    newVelocity,
    newSpin
  };
}
function computeUnderhandServe(startPos, targetPos, charge, tick) {
  const srv = GAME_CONFIG.serve;
  const court = GAME_CONFIG.court;
  const distFromSweet = Math.abs(charge - srv.sweetSpotCenter);
  let grade = "bad";
  if (distFromSweet <= srv.sweetSpotPerfectHalf) grade = "perfect";
  else if (distFromSweet <= srv.sweetSpotGoodHalf) grade = "good";
  const errorRatio = clamp(distFromSweet / 0.45, 0, 1);
  const jitterX = deterministicJitter(tick * 3.1 + charge * 17);
  const jitterZ = deterministicJitter(tick * 2.7 + targetPos.x * 11);
  const oppSide = targetPos.z >= 0 ? 1 : -1;
  const aimedZ = clamp(Math.abs(targetPos.z), 1.8, court.halfLength + 1.5);
  const powerDelta = (clamp(charge, 0.2, 1) - srv.sweetSpotCenter) * 7.5;
  const powerDepth = clamp(aimedZ + powerDelta, 1.8, court.halfLength + 4.2);
  const spread = grade === "perfect" ? 0.22 : grade === "good" ? 0.78 : 1.9;
  const actualTarget = {
    x: clamp(targetPos.x + jitterX * spread, -(court.halfWidth + 2.4), court.halfWidth + 2.4),
    y: GAME_CONFIG.ball.radius,
    z: oppSide * clamp(powerDepth + jitterZ * spread, 1.8, court.halfLength + 4.5)
  };
  const flightTime = srv.underhandFlightBase - charge * 0.32;
  const velocity = solveArcClearingNet(
    startPos,
    actualTarget,
    flightTime,
    court.netHeight + (grade === "bad" ? 0.15 : 0.72)
  );
  return { velocity, grade, errorRatio };
}
function pickBestTargetTeammate(teammates, side, preferX, preferFront) {
  if (teammates.length === 0) return null;
  let best = teammates[0];
  let bestScore = Infinity;
  for (const mate of teammates) {
    const distToNet = Math.abs(mate.position.z);
    const xDiff = Math.abs(mate.position.x - preferX);
    const score = preferFront ? distToNet * 1.1 + xDiff * 0.75 + (mate.position.z * side > 6 ? 2 : 0) : Math.abs(distToNet - 2.4) + Math.abs(mate.position.x) * 0.5;
    if (score < bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}
function solveDrivenShotVelocity(start, target, desiredSpeed, _oppSide, minNetClearanceY) {
  const g = GAME_CONFIG.ball.gravity;
  const drag = GAME_CONFIG.ball.airDrag;
  const horizDist = Math.max(1.5, Math.hypot(target.x - start.x, target.z - start.z));
  let flightTime = clamp(horizDist / desiredSpeed, 0.26, 1.2);
  let vel = solveBallisticVelocity(start, target, flightTime, g, drag);
  if (Math.abs(vel.z) > 0.1 && start.z * target.z < 0) {
    const tNet = clamp(Math.abs(start.z) / Math.abs(vel.z), 0.02, flightTime * 0.95);
    const yAtNet = start.y + vel.y * tNet - 0.5 * g * tNet * tNet;
    if (yAtNet < minNetClearanceY) {
      const neededBoost = (minNetClearanceY - yAtNet) / Math.max(0.08, tNet);
      flightTime = clamp(flightTime + neededBoost * 0.045, flightTime + 0.06, 1.3);
      vel = solveBallisticVelocity(start, target, flightTime, g, drag);
      const tNet2 = clamp(Math.abs(start.z) / Math.max(0.1, Math.abs(vel.z)), 0.02, flightTime * 0.95);
      const yAtNet2 = start.y + vel.y * tNet2 - 0.5 * g * tNet2 * tNet2;
      if (yAtNet2 < minNetClearanceY) {
        vel.y += (minNetClearanceY - yAtNet2) / Math.max(0.08, tNet2);
      }
    }
  }
  return vel;
}
function solveArcClearingNet(start, target, flightTime, minNetClearanceY) {
  const g = GAME_CONFIG.ball.gravity;
  const drag = GAME_CONFIG.ball.airDrag;
  let vel = solveBallisticVelocity(start, target, flightTime, g, drag);
  if (Math.abs(vel.z) > 0.1 && start.z * target.z < 0) {
    const tNet = clamp(-start.z / vel.z, 0.04, flightTime * 0.95);
    const yAtNet = start.y + vel.y * tNet - 0.5 * g * tNet * tNet;
    if (yAtNet < minNetClearanceY) {
      vel = solveBallisticVelocity(start, target, flightTime + 0.22, g, drag);
    }
  }
  return vel;
}
function getOpponentTeam(team) {
  return team === "A" ? "B" : "A";
}
function getSpikeHandPosition(player, playerSide) {
  return {
    x: player.position.x + 0.16 * playerSide,
    y: player.position.y + GAME_CONFIG.player.height + 0.62,
    z: player.position.z - 0.44 * playerSide
  };
}
function evaluateSpikeContact(player, playerSide, ball) {
  const spikeCfg = GAME_CONFIG.touch.spike;
  const handPos = getSpikeHandPosition(player, playerSide);
  const dist3D = distVec3(ball.position, handPos);
  if (dist3D > spikeCfg.attackSphereRadius || ball.position.y < player.position.y + 0.55) {
    return {
      inRange: false,
      grade: "miss",
      timingOffsetSec: 0.35,
      errorRatio: 1
    };
  }
  const apexOffsetSec = player.velocity.y / GAME_CONFIG.player.gravity;
  const heightOffsetSec = (ball.position.y - handPos.y) / 7.2;
  const horizOffsetSec = distXZ(ball.position, handPos) / 11.5;
  const absOffset = Math.hypot(apexOffsetSec * 0.48, heightOffsetSec * 0.72, horizOffsetSec * 0.6);
  const dominantSign = Math.abs(apexOffsetSec) >= Math.abs(heightOffsetSec) ? apexOffsetSec >= 0 ? 1 : -1 : heightOffsetSec >= 0 ? 1 : -1;
  const timingOffsetSec = dominantSign * absOffset;
  let grade = "bad";
  if (absOffset <= spikeCfg.spikePerfectWindow) {
    grade = "perfect";
  } else if (absOffset <= spikeCfg.spikeGoodWindow) {
    grade = "good";
  }
  const errorRatio = clamp(absOffset / (spikeCfg.spikeGoodWindow * 1.4), 0, 1);
  return {
    inRange: true,
    grade,
    timingOffsetSec,
    errorRatio
  };
}
function computeSpikeLaunch(ballPos, playerSide, input, grade, rawPower, tick) {
  const spikeCfg = GAME_CONFIG.touch.spike;
  const court = GAME_CONFIG.court;
  const ballCfg = GAME_CONFIG.ball;
  const oppSide = playerSide === 1 ? -1 : 1;
  const power = clamp(rawPower, 0, 1);
  const jitterX = deterministicJitter(tick * 1.7 + ballPos.x * 13 + 3.1);
  const jitterZ = deterministicJitter(tick * 2.3 + ballPos.z * 19 + 7.7);
  const maxAimX = court.halfWidth + 1.35;
  const aimWorldX = clamp(input.aimX * playerSide * maxAimX, -maxAimX, maxAimX);
  const depthNorm = clamp((input.aimDepth + 1) * 0.5, 0, 1);
  if (grade === "bad") {
    const dev = spikeCfg.spikeBadDeviation;
    const targetX2 = clamp(aimWorldX + jitterX * dev, -(court.halfWidth + 2.4), court.halfWidth + 2.4);
    const targetZMag2 = clamp(
      3.5 + depthNorm * 5.8 + jitterZ * dev,
      1.6,
      court.halfLength + 2.6
    );
    const target2 = { x: targetX2, y: ballCfg.radius, z: oppSide * targetZMag2 };
    const weakSpeed = spikeCfg.spikeMinSpeed * 0.9;
    const velocity2 = solveDrivenShotVelocity(ballPos, target2, weakSpeed, oppSide, court.netHeight - 0.35);
    const spin2 = { x: oppSide * 7, y: jitterX * 5, z: 0 };
    return finalizeSpikeLaunch(ballPos, velocity2, spin2, false);
  }
  const goldBonus = grade === "perfect" && power >= spikeCfg.spikeGoldZoneStart && power <= spikeCfg.spikeGoldZoneEnd;
  const baseSpeed = lerp(spikeCfg.spikeMinSpeed, spikeCfg.spikeMaxSpeed, power);
  const desiredSpeed = goldBonus ? baseSpeed * spikeCfg.spikeGoldSpeedBonus : baseSpeed;
  const spread = goldBonus ? 0.04 : grade === "perfect" ? 0.16 : 0.65;
  const minDistZ = lerp(1.7, 4.9, power);
  const depthSpanZ = lerp(2.2, 10.6, power);
  let targetZMag = minDistZ + depthNorm * depthSpanZ;
  if (goldBonus) {
    targetZMag = Math.max(2.1, targetZMag - 1.4);
  }
  targetZMag = clamp(targetZMag + jitterZ * spread, 1.6, court.halfLength + 6.5);
  const targetX = clamp(
    aimWorldX + jitterX * spread,
    -(court.halfWidth + 2.8),
    court.halfWidth + 2.8
  );
  const target = { x: targetX, y: ballCfg.radius, z: oppSide * targetZMag };
  const minClearance = court.netHeight + (goldBonus ? 0.16 : lerp(0.38, 0.18, power));
  const velocity = solveDrivenShotVelocity(ballPos, target, desiredSpeed, oppSide, minClearance);
  const spin = {
    x: oppSide * lerp(10, goldBonus ? 24 : 20, power),
    y: jitterX * 3,
    z: 0
  };
  return finalizeSpikeLaunch(ballPos, velocity, spin, goldBonus);
}
function finalizeSpikeLaunch(ballPos, velocity, spin, goldBonus) {
  const speedMs = lengthVec3(velocity);
  const speedKmh = Math.round(speedMs * 3.6);
  const tempBall = {
    position: { ...ballPos },
    velocity: { ...velocity },
    spin: { ...spin },
    inPlay: true,
    lastTouchedByTeam: null,
    lastTouchedByPlayerId: null,
    lastTouchType: "spike",
    crossedNetSinceServe: true,
    isServeBall: false,
    simultaneousNetContest: false,
    prediction: {
      willLand: false,
      landingPos: { x: 0, y: 0, z: 0 },
      timeToLand: 0,
      landingSide: 1,
      inBounds: true,
      hitsNet: false,
      points: []
    }
  };
  const pred = predictBallLanding(tempBall);
  return {
    velocity,
    spin,
    speedMs,
    speedKmh,
    goldBonus,
    predictedLanding: pred.landingPos,
    predictedInBounds: pred.willLand ? pred.inBounds : isPositionInBounds(pred.landingPos.x, pred.landingPos.z)
  };
}
function chooseBotSpikeParams(difficulty, aimDepth, tick, slotIndex) {
  const r1 = (deterministicJitter(tick * 2.1 + slotIndex * 11.3) + 1) * 0.5;
  const r22 = (deterministicJitter(tick * 3.7 + slotIndex * 5.9 + 19) + 1) * 0.5;
  const depthNorm = clamp((aimDepth + 1) * 0.5, 0, 1);
  if (difficulty === "easy") {
    const grade2 = r1 < 0.48 ? "bad" : r1 < 0.85 ? "good" : "perfect";
    const power = r22 < 0.4 ? 0.2 + r22 * 0.4 : 0.72 + (r22 - 0.4) * 0.46;
    return { grade: grade2, power: clamp(power, 0.15, 1) };
  }
  if (difficulty === "medium") {
    const grade2 = r1 < 0.22 ? "bad" : r1 < 0.68 ? "good" : "perfect";
    const safeMax = lerp(0.92, 0.78, depthNorm);
    const power = clamp(0.55 + r22 * (safeMax - 0.42), 0.45, 0.94);
    return { grade: grade2, power };
  }
  const grade = r1 < 0.06 ? "bad" : r1 < 0.32 ? "good" : "perfect";
  if (grade === "perfect" && depthNorm <= 0.82) {
    const power = 0.76 + r22 * 0.13;
    return { grade, power };
  }
  const safePower = lerp(0.9, 0.68, depthNorm);
  return { grade, power: clamp(safePower + (r22 - 0.5) * 0.12, 0.52, 0.93) };
}
function computeServeTossVelocity(startPos, targetPos, heightLevel) {
  const srv = GAME_CONFIG.serve;
  const ballCfg = GAME_CONFIG.ball;
  const g = ballCfg.gravity;
  const drag = ballCfg.airDrag;
  const hNorm = clamp(heightLevel, srv.tossMinHeightLevel, srv.tossMaxHeightLevel);
  const peakY = lerp(srv.tossMinPeakY, srv.tossMaxPeakY, hNorm);
  const riseH = Math.max(0.35, peakY - startPos.y);
  const fallH = Math.max(0.35, peakY - ballCfg.radius);
  const tUp = Math.sqrt(2 * riseH / g);
  const tDown = Math.sqrt(2 * fallH / g);
  const totalT = Math.max(0.45, tUp + tDown);
  const vy = Math.sqrt(2 * g * riseH) * (1 + drag * tUp * 0.34);
  const horizComp = 1 + drag * totalT * 0.5;
  const vx = (targetPos.x - startPos.x) / totalT * horizComp;
  const vz = (targetPos.z - startPos.z) / totalT * horizComp;
  return { x: vx, y: vy, z: vz };
}
function computeServeSpikeLaunch(ballPos, server, playerSide, input, tossHeightLevel, evalRes, tick) {
  const srv = GAME_CONFIG.serve;
  const court = GAME_CONFIG.court;
  const ballCfg = GAME_CONFIG.ball;
  const oppSide = playerSide === 1 ? -1 : 1;
  const hNorm = clamp(tossHeightLevel, 0, 1);
  const handPos = getSpikeHandPosition(server, playerSide);
  const posDist = distVec3(ballPos, handPos);
  const posQuality = 1 - clamp(posDist / GAME_CONFIG.touch.spike.attackSphereRadius, 0, 1);
  const timingMult = evalRes.grade === "perfect" ? 1 : evalRes.grade === "good" ? 0.86 : 0.56;
  const rawPower = clamp((0.24 + hNorm * 0.56 + posQuality * 0.24) * timingMult, 0.14, 1);
  const goldBonus = evalRes.grade === "perfect" && hNorm >= 0.72 && posQuality >= 0.45;
  const jitterX = deterministicJitter(tick * 1.9 + ballPos.x * 11 + 2.3);
  const jitterZ = deterministicJitter(tick * 2.5 + ballPos.z * 17 + 5.1);
  const maxAimX = court.halfWidth + 1.35;
  const aimWorldX = clamp(input.aimX * playerSide * maxAimX, -maxAimX, maxAimX);
  const depthNorm = clamp((input.aimDepth + 1) * 0.5, 0, 1);
  if (evalRes.grade === "bad") {
    const dev = GAME_CONFIG.touch.spike.spikeBadDeviation;
    const target2 = {
      x: clamp(aimWorldX + jitterX * dev, -(court.halfWidth + 2.6), court.halfWidth + 2.6),
      y: ballCfg.radius,
      z: oppSide * clamp(3.6 + depthNorm * 6.5 + jitterZ * dev, 1.6, court.halfLength + 3.2)
    };
    const velocity2 = solveDrivenShotVelocity(
      ballPos,
      target2,
      srv.jumpServeSpeedBad,
      oppSide,
      court.netHeight - 0.3
    );
    const spin2 = { x: oppSide * 8, y: jitterX * 5, z: 0 };
    return { ...finalizeSpikeLaunch(ballPos, velocity2, spin2, false), power: rawPower };
  }
  const baseSpeed = lerp(srv.serveSpikeMinSpeed, srv.serveSpikeMaxSpeed, rawPower);
  const desiredSpeed = goldBonus ? baseSpeed * 1.08 : baseSpeed;
  const spread = goldBonus ? 0.08 : evalRes.grade === "perfect" ? 0.25 : 0.72;
  const minZ = lerp(2.8, 5, rawPower);
  const spanZ = lerp(3.4, 7.6, rawPower);
  let targetZMag = minZ + depthNorm * spanZ;
  if (goldBonus) targetZMag = Math.max(2.6, targetZMag - 1.1);
  targetZMag = clamp(targetZMag + jitterZ * spread, 1.8, court.halfLength + 4.8);
  const targetX = clamp(
    aimWorldX + jitterX * spread,
    -(court.halfWidth + 2.4),
    court.halfWidth + 2.4
  );
  const target = { x: targetX, y: ballCfg.radius, z: oppSide * targetZMag };
  const minClearance = court.netHeight + (goldBonus ? 0.18 : lerp(0.42, 0.2, rawPower));
  const velocity = solveDrivenShotVelocity(ballPos, target, desiredSpeed, oppSide, minClearance);
  const spin = {
    x: oppSide * lerp(11, goldBonus ? 24 : 20, rawPower),
    y: jitterX * 3.5,
    z: 0
  };
  return { ...finalizeSpikeLaunch(ballPos, velocity, spin, goldBonus), power: rawPower };
}

// src/sim/MatchSim.ts
var BOT_NAMES_ALLY = ["L\xE9o", "Caio", "Bia"];
var BOT_NAMES_OPP = ["Vini", "Rafa", "Nina", "T\xE9o"];
function getFormationPositions(format) {
  switch (format) {
    case 1:
      return [{ x: 0, zDist: 4.5, role: "All-Round" }];
    case 2:
      return [
        { x: -1.8, zDist: 4.8, role: "Defesa Esq" },
        { x: 1.8, zDist: 2.5, role: "Rede Dir" }
      ];
    case 3:
      return [
        { x: 0, zDist: 5.5, role: "Fundo" },
        { x: -2.3, zDist: 2.3, role: "Ponta Esq" },
        { x: 2.3, zDist: 2.3, role: "Levantador" }
      ];
    case 4:
      return [
        { x: -1.8, zDist: 5.8, role: "Fundo Esq" },
        { x: 1.8, zDist: 5.8, role: "Fundo Dir" },
        { x: -2.4, zDist: 2.1, role: "Ponta Esq" },
        { x: 2.4, zDist: 2.1, role: "Levantador" }
      ];
  }
}
var MatchSim = class {
  state;
  spikeSlowMoEnabled = true;
  serveChargeDir = 1;
  serveTossDir = 1;
  prevJumpHeld = /* @__PURE__ */ new Map();
  prevPrimaryHeld = /* @__PURE__ */ new Map();
  serveTimeoutTimer = 0;
  /** Server's Z coordinate at the exact tick their feet left the sand for a jump serve (foot-fault check) */
  serverTakeoffZ = null;
  /** Short deterministic ball history (last 7 ticks ≈ 116 ms) for remote online lag-compensated hit registration */
  ballHistory = [];
  constructor(config) {
    this.state = this.createInitialState(config);
    this.positionPlayersForServe();
  }
  createInitialState(config) {
    const players = [];
    const teamSides = { A: 1, B: -1 };
    const formation = getFormationPositions(config.teamFormat);
    const slotLookup = /* @__PURE__ */ new Map();
    if (config.slots) {
      for (const seed of config.slots) {
        slotLookup.set(`${seed.team}-${seed.slotIndex}`, {
          name: seed.name,
          controller: seed.controller
        });
      }
    }
    for (let i = 0; i < config.teamFormat; i++) {
      const slot = formation[i];
      const id = `A-${i}`;
      const seeded = slotLookup.get(id);
      const isDefaultLocal = !config.slots && i === 0;
      const controller = seeded ? seeded.controller : isDefaultLocal ? "local" : "bot";
      const name = seeded ? seeded.name : isDefaultLocal ? config.playerName || "Jogador" : BOT_NAMES_ALLY[(i - 1 + BOT_NAMES_ALLY.length) % BOT_NAMES_ALLY.length];
      players.push({
        id,
        name,
        team: "A",
        slotIndex: i,
        controller,
        position: vec3(slot.x * teamSides.A, 0, slot.zDist * teamSides.A),
        velocity: vec3(),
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
        setAimTarget: vec3(0, 0.04, GAME_CONFIG.touch.set.targetNetZ * teamSides.A),
        lastAction: "none",
        actionAnimTimer: 0,
        isBlocking: false,
        isFrontRow: isFrontRowSlot(i, config.teamFormat, 0),
        carryContactTimer: 0,
        aiRole: slot.role,
        aiState: "idle",
        aiTargetX: slot.x * teamSides.A,
        aiTargetZ: slot.zDist * teamSides.A
      });
    }
    for (let i = 0; i < config.teamFormat; i++) {
      const slot = formation[i];
      const id = `B-${i}`;
      const seeded = slotLookup.get(id);
      const controller = seeded ? seeded.controller : "bot";
      const name = seeded ? seeded.name : BOT_NAMES_OPP[i % BOT_NAMES_OPP.length];
      players.push({
        id,
        name,
        team: "B",
        slotIndex: i,
        controller,
        position: vec3(slot.x * teamSides.B, 0, slot.zDist * teamSides.B),
        velocity: vec3(),
        facingYaw: 0,
        isGrounded: true,
        diveTimer: 0,
        diveRecoveryTimer: 0,
        diveCooldownTimer: 0,
        diveDirX: 0,
        diveDirZ: 1,
        touchCooldown: 0,
        primaryBufferTimer: 0,
        secondaryBufferTimer: 0,
        setCharging: false,
        setCharge: 0,
        setChargeDir: 1,
        releasedSetPower: 0.45,
        setAimTarget: vec3(0, 0.04, GAME_CONFIG.touch.set.targetNetZ * teamSides.B),
        lastAction: "none",
        actionAnimTimer: 0,
        isBlocking: false,
        isFrontRow: isFrontRowSlot(i, config.teamFormat, 0),
        carryContactTimer: 0,
        aiRole: slot.role,
        aiState: "idle",
        aiTargetX: slot.x * teamSides.B,
        aiTargetZ: slot.zDist * teamSides.B
      });
    }
    const ball = {
      position: vec3(0, 1.2, GAME_CONFIG.court.serveLineZ),
      velocity: vec3(),
      spin: vec3(),
      inPlay: false,
      lastTouchedByTeam: null,
      lastTouchedByPlayerId: null,
      lastTouchType: null,
      crossedNetSinceServe: false,
      isServeBall: true,
      simultaneousNetContest: false,
      prediction: {
        willLand: false,
        landingPos: vec3(),
        timeToLand: 0,
        landingSide: 1,
        inBounds: true,
        hitsNet: false,
        points: []
      }
    };
    const playerName = config.playerName.trim() || "Jogador";
    return {
      tick: 0,
      elapsedSec: 0,
      phase: "serve_ready",
      phaseTimer: 0,
      config: { ...config, playerName },
      teamNames: config.teamNames ?? {
        A: `Time ${playerName}`,
        B: "Solares Bots"
      },
      teamSides,
      score: { A: 0, B: 0 },
      setsWon: { A: 0, B: 0 },
      currentSet: 1,
      setHistory: [],
      servingTeam: "A",
      serverIndex: { A: 0, B: 0 },
      activeServerId: "A-0",
      serveCharge: 0,
      serveCharging: false,
      serveTossed: false,
      serveAimTarget: vec3(0, 0, -5.5),
      serveTossCharging: false,
      serveTossHeight: 0,
      serveTossTarget: vec3(0, 0.04, GAME_CONFIG.court.serveLineZ - 0.4),
      serveClockRemaining: GAME_CONFIG.serve.serveShotClockSec,
      serveTossUsed: false,
      currentSideTeam: "A",
      teamTouchCount: 0,
      lastTouchPlayerId: null,
      firstTouchHardDefenseWindow: 0,
      players,
      ball,
      stats: {
        A: { aces: 0, attacks: 0, blocks: 0, errors: 0 },
        B: { aces: 0, attacks: 0, blocks: 0, errors: 0 }
      },
      lastTouchEvent: null,
      lastPointBanner: null,
      spikeCharge: null,
      postSpikeSlowMoTimer: 0,
      incomingSpikeTarget: null,
      lastSpikeDebug: null,
      winner: null
    };
  }
  getTeamBySide(side) {
    return this.state.teamSides.A === side ? "A" : "B";
  }
  getLocalPlayer(localPlayerId) {
    if (localPlayerId) {
      const found = this.state.players.find((p) => p.id === localPlayerId);
      if (found) return found;
    }
    return this.state.players.find((p) => p.controller === "local") ?? this.state.players[0];
  }
  setPlayerController(playerId, controller, name) {
    const p = this.getPlayerById(playerId);
    if (!p) return;
    p.controller = controller;
    if (name !== void 0) {
      p.name = name;
    }
  }
  getPlayerById(id) {
    return this.state.players.find((p) => p.id === id);
  }
  /** Resets the current rally without changing the scoreboard (R key) */
  restartRally() {
    if (this.state.phase === "match_over") return [];
    this.state.phase = "serve_ready";
    this.state.phaseTimer = 0;
    this.state.lastPointBanner = null;
    this.positionPlayersForServe();
    return [{ type: "whistle" }];
  }
  positionPlayersForServe() {
    const s = this.state;
    const formation = getFormationPositions(s.config.teamFormat);
    const servingTeam = s.servingTeam;
    const serveSlot = s.serverIndex[servingTeam] % s.config.teamFormat;
    s.activeServerId = `${servingTeam}-${serveSlot}`;
    for (const p of s.players) {
      const side = s.teamSides[p.team];
      const slot = formation[p.slotIndex];
      p.velocity = vec3();
      p.isGrounded = true;
      p.diveTimer = 0;
      p.diveRecoveryTimer = 0;
      p.diveCooldownTimer = 0;
      p.touchCooldown = 0;
      p.primaryBufferTimer = 0;
      p.secondaryBufferTimer = 0;
      p.setCharging = false;
      p.setCharge = 0;
      p.setChargeDir = 1;
      p.releasedSetPower = 0.45;
      p.setAimTarget = vec3(0, 0.04, GAME_CONFIG.touch.set.targetNetZ * side);
      p.isBlocking = false;
      p.isFrontRow = isFrontRowSlot(p.slotIndex, s.config.teamFormat, s.serverIndex[p.team]);
      p.carryContactTimer = 0;
      p.lastAction = "none";
      p.actionAnimTimer = 0;
      p.facingYaw = side === 1 ? Math.PI : 0;
      if (p.id === s.activeServerId) {
        p.position = vec3(
          (slot.x === 0 ? 0 : Math.sign(slot.x) * 1.4) * side,
          0,
          GAME_CONFIG.court.serveLineZ * side
        );
      } else {
        p.position = vec3(slot.x * side, 0, slot.zDist * side);
      }
      p.aiTargetX = p.position.x;
      p.aiTargetZ = p.position.z;
    }
    const server = this.getPlayerById(s.activeServerId);
    const srvSide = s.teamSides[servingTeam];
    const oppSide = srvSide === 1 ? -1 : 1;
    s.ball.position = vec3(
      server.position.x + 0.32 * srvSide,
      1.18,
      server.position.z - 0.45 * srvSide
    );
    s.ball.velocity = vec3();
    s.ball.spin = vec3();
    s.ball.inPlay = false;
    s.ball.lastTouchedByTeam = servingTeam;
    s.ball.lastTouchedByPlayerId = server.id;
    s.ball.lastTouchType = null;
    s.ball.crossedNetSinceServe = false;
    s.ball.isServeBall = true;
    s.ball.simultaneousNetContest = false;
    s.ball.prediction = predictBallLanding(s.ball);
    s.serveCharge = 0;
    s.serveCharging = false;
    s.serveTossed = false;
    s.serveTossCharging = false;
    s.serveTossHeight = 0;
    s.serveTossTarget = vec3(
      server.position.x,
      0.04,
      server.position.z - 0.4 * srvSide
    );
    s.serveClockRemaining = GAME_CONFIG.serve.serveShotClockSec;
    s.serveTossUsed = false;
    s.firstTouchHardDefenseWindow = 0;
    this.serverTakeoffZ = null;
    this.ballHistory = [];
    s.spikeCharge = null;
    s.postSpikeSlowMoTimer = 0;
    s.incomingSpikeTarget = null;
    this.serveChargeDir = 1;
    this.serveTossDir = 1;
    this.serveTimeoutTimer = 0;
    s.serveAimTarget = vec3(0, 0, oppSide * 5.6);
    s.currentSideTeam = servingTeam;
    s.teamTouchCount = 0;
    s.lastTouchPlayerId = null;
  }
  /**
   * Advances the entire match simulation by one fixed tick `dt`.
   * `realDt` tracks unscaled wall-clock time so 2-stage spike slow-mo lasts 1.0 real second.
   */
  step(inputs, dt, realDt = dt) {
    const events = [];
    const s = this.state;
    s.tick++;
    s.elapsedSec += dt;
    if (s.phase === "match_over") {
      return events;
    }
    if (s.phase === "point_scored" || s.phase === "set_over") {
      s.phaseTimer -= dt;
      if (s.ball.inPlay) {
        stepBallKinematics(s.ball.position, s.ball.velocity, dt);
        s.ball.prediction = predictBallLanding(s.ball);
      }
      for (const p of s.players) {
        stepPlayer(p, createEmptyInput(), dt, {
          courtSide: s.teamSides[p.team],
          freezeMovement: true
        });
      }
      if (s.phaseTimer <= 0) {
        if (s.phase === "set_over") {
          this.startNextSet();
        }
        s.phase = "serve_ready";
        s.lastPointBanner = null;
        this.positionPlayersForServe();
        events.push({ type: "whistle" });
      }
      return events;
    }
    const aiSpeedMult = GAME_CONFIG.ai[s.config.difficulty].speedMultiplier;
    const chargingAttackerId = s.spikeCharge?.playerId ?? null;
    for (const p of s.players) {
      if (p.id === chargingAttackerId) {
        p.velocity.y -= GAME_CONFIG.player.gravity * 0.45 * dt;
        p.position.x += p.velocity.x * dt;
        p.position.y = Math.max(0.55, p.position.y + p.velocity.y * dt);
        p.position.z += p.velocity.z * dt;
        continue;
      }
      const inp = inputs.get(p.id) ?? createEmptyInput();
      const isActiveServerReady = s.phase === "serve_ready" && p.id === s.activeServerId;
      const playerStepDt = s.postSpikeSlowMoTimer > 0 ? dt * GAME_CONFIG.touch.spike.postSpikeSlowMoTimeScale : dt;
      const preJumpZ = p.position.z;
      const stepRes = stepPlayer(p, inp, playerStepDt, {
        courtSide: s.teamSides[p.team],
        speedMultiplier: p.controller === "bot" ? aiSpeedMult : 1,
        restrictBehindBaseline: isActiveServerReady
      });
      if (p.id === s.activeServerId && (s.phase === "serve_ready" || s.phase === "serve_toss")) {
        if (stepRes.startedJump) {
          this.serverTakeoffZ = preJumpZ;
        } else if (p.isGrounded) {
          this.serverTakeoffZ = null;
        }
      }
      if (stepRes.startedDive) {
        events.push({ type: "dive", position: { ...p.position } });
      }
    }
    if (s.phase === "serve_ready") {
      this.stepServeReady(inputs, dt, events);
    } else if (s.phase === "serve_toss") {
      this.stepServeToss(inputs, dt, events);
    } else if (s.phase === "rally") {
      if (s.spikeCharge) {
        this.stepSpikeCharge(inputs, realDt, events);
      } else {
        if (s.postSpikeSlowMoTimer > 0) {
          s.postSpikeSlowMoTimer = Math.max(0, s.postSpikeSlowMoTimer - realDt);
        }
        this.stepRally(inputs, dt, events);
      }
    }
    for (const p of s.players) {
      const inp = inputs.get(p.id) ?? createEmptyInput();
      this.prevJumpHeld.set(p.id, inp.jump);
      this.prevPrimaryHeld.set(p.id, inp.primaryHeld);
    }
    return events;
  }
  stepServeReady(inputs, dt, events) {
    const s = this.state;
    const server = this.getPlayerById(s.activeServerId);
    const srvSide = s.teamSides[server.team];
    const oppSide = srvSide === 1 ? -1 : 1;
    const inp = inputs.get(server.id) ?? createEmptyInput();
    const court = GAME_CONFIG.court;
    const srv = GAME_CONFIG.serve;
    s.serveClockRemaining = Math.max(0, s.serveClockRemaining - dt);
    if (s.serveClockRemaining <= 0) {
      const opp = getOpponentTeam(server.team);
      s.stats[server.team].errors++;
      this.awardPoint(
        opp,
        "serve_timeout",
        "ESTOURO DE 8s!",
        `${server.name} excedeu os 8 segundos ap\xF3s o apito`,
        events
      );
      return;
    }
    s.ball.position.x = server.position.x + 0.34 * srvSide;
    s.ball.position.y = server.position.y + 1.18 + Math.sin(s.elapsedSec * 4) * 0.03;
    s.ball.position.z = server.position.z - 0.44 * srvSide;
    s.ball.velocity = vec3();
    const maxAimX = court.halfWidth + 1.35;
    const maxDepthZ = court.halfLength + 1.4;
    const aimWorldX = clamp(inp.aimX * srvSide * maxAimX, -maxAimX, maxAimX);
    const depthNorm = clamp((inp.aimDepth + 1) * 0.5, 0, 1);
    s.serveAimTarget = {
      x: aimWorldX,
      y: 0.04,
      z: oppSide * (1.8 + depthNorm * (maxDepthZ - 1.8))
    };
    const maxTossX = court.halfWidth + court.serveZoneExtraX;
    const maxTossZ = court.serveLineZ + court.serveZoneDepth;
    const tossX = clamp(inp.setTargetX * srvSide * maxTossX, -maxTossX, maxTossX);
    const tossZMag = clamp(
      srv.tossMinZFromNet + clamp(inp.setTargetZ, 0, 1) * (maxTossZ - srv.tossMinZFromNet),
      srv.tossMinZFromNet,
      maxTossZ
    );
    s.serveTossTarget = {
      x: tossX,
      y: 0.04,
      z: srvSide * tossZMag
    };
    if (inp.secondaryHeld && !s.serveCharging) {
      if (!s.serveTossCharging) {
        s.serveTossCharging = true;
        s.serveTossHeight = srv.tossMinHeightLevel;
        this.serveTossDir = 1;
      } else {
        s.serveTossHeight += this.serveTossDir * srv.tossChargeRate * dt;
        if (s.serveTossHeight >= srv.tossMaxHeightLevel) {
          s.serveTossHeight = srv.tossMaxHeightLevel;
          this.serveTossDir = -1;
        } else if (s.serveTossHeight <= srv.tossMinHeightLevel) {
          s.serveTossHeight = srv.tossMinHeightLevel;
          this.serveTossDir = 1;
        }
      }
      return;
    } else if (s.serveTossCharging && !inp.secondaryHeld && !s.serveTossUsed) {
      const heightLevel = clamp(s.serveTossHeight, srv.tossMinHeightLevel, srv.tossMaxHeightLevel);
      s.serveTossCharging = false;
      s.serveTossHeight = heightLevel;
      s.serveTossUsed = true;
      s.phase = "serve_toss";
      s.serveTossed = true;
      s.ball.inPlay = true;
      s.ball.velocity = computeServeTossVelocity(s.ball.position, s.serveTossTarget, heightLevel);
      s.ball.spin = { x: -srvSide * (2.5 + heightLevel * 4), y: 0, z: 0 };
      s.ball.prediction = predictBallLanding(s.ball);
      server.lastAction = "set";
      server.actionAnimTimer = 0.34;
      server.secondaryBufferTimer = 0;
      return;
    }
    if (inp.primaryHeld) {
      s.serveCharging = true;
      s.serveCharge += this.serveChargeDir * GAME_CONFIG.serve.chargeRate * dt;
      if (s.serveCharge >= 1) {
        s.serveCharge = 1;
        this.serveChargeDir = -1;
      } else if (s.serveCharge <= 0.25) {
        s.serveCharge = 0.25;
        this.serveChargeDir = 1;
      }
    } else if (s.serveCharging) {
      const strikeZ = !server.isGrounded && this.serverTakeoffZ !== null ? Math.abs(this.serverTakeoffZ) : Math.abs(server.position.z);
      if (strikeZ <= court.halfLength + GAME_CONFIG.rules.baselineFootFaultMargin) {
        const opp = getOpponentTeam(server.team);
        s.serveCharging = false;
        s.serveCharge = 0;
        s.stats[server.team].errors++;
        this.awardPoint(
          opp,
          "foot_fault",
          "FALTA DE P\xC9!",
          `${server.name} pisou na linha de fundo ao sacar`,
          events
        );
        return;
      }
      if (checkServeScreening(server, srvSide, s.serveAimTarget, s.players)) {
        const opp = getOpponentTeam(server.team);
        s.serveCharging = false;
        s.serveCharge = 0;
        s.stats[server.team].errors++;
        this.awardPoint(
          opp,
          "screening",
          "BARREIRA (CORTINA)!",
          `${s.teamNames[server.team]} obstruiu a vis\xE3o do saque`,
          events
        );
        return;
      }
      const charge = clamp(s.serveCharge, GAME_CONFIG.serve.minPower, GAME_CONFIG.serve.maxPower);
      const { velocity, grade, errorRatio } = computeUnderhandServe(
        s.ball.position,
        s.serveAimTarget,
        charge,
        s.tick
      );
      s.ball.velocity = velocity;
      s.ball.spin = { x: oppSide * 7, y: 0, z: 0 };
      s.ball.inPlay = true;
      s.ball.lastTouchedByTeam = server.team;
      s.ball.lastTouchedByPlayerId = server.id;
      s.ball.lastTouchType = "serve_underhand";
      s.ball.isServeBall = true;
      s.ball.crossedNetSinceServe = false;
      s.ball.prediction = predictBallLanding(s.ball);
      s.phase = "rally";
      s.serveCharging = false;
      s.serveCharge = 0;
      s.currentSideTeam = server.team;
      s.teamTouchCount = 1;
      s.lastTouchPlayerId = server.id;
      server.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
      server.lastAction = "serve_underhand";
      server.actionAnimTimer = 0.42;
      const touchEvent = {
        tick: s.tick,
        playerId: server.id,
        playerName: server.name,
        team: server.team,
        touchType: "serve_underhand",
        grade,
        errorRatio,
        position: { ...s.ball.position }
      };
      s.lastTouchEvent = touchEvent;
      events.push({ type: "touch", touch: touchEvent });
    } else {
      if (server.controller === "bot") {
        this.serveTimeoutTimer += dt;
        if (this.serveTimeoutTimer > GAME_CONFIG.serve.serveTimeoutSec) {
          s.serveCharging = true;
          s.serveCharge = 0.78;
        }
      }
    }
  }
  stepServeToss(inputs, dt, events) {
    const s = this.state;
    const server = this.getPlayerById(s.activeServerId);
    const srvSide = s.teamSides[server.team];
    const oppSide = srvSide === 1 ? -1 : 1;
    const inp = inputs.get(server.id) ?? createEmptyInput();
    const court = GAME_CONFIG.court;
    s.serveClockRemaining = Math.max(0, s.serveClockRemaining - dt);
    if (s.serveClockRemaining <= 0) {
      const opp = getOpponentTeam(server.team);
      s.serveTossHeight = 0;
      s.stats[server.team].errors++;
      this.awardPoint(
        opp,
        "serve_timeout",
        "ESTOURO DE 8s!",
        `${server.name} excedeu os 8 segundos para golpear o saque`,
        events
      );
      return;
    }
    const maxAimX = court.halfWidth + 1.35;
    const maxDepthZ = court.halfLength + 1.4;
    const aimWorldX = clamp(inp.aimX * srvSide * maxAimX, -maxAimX, maxAimX);
    const depthNorm = clamp((inp.aimDepth + 1) * 0.5, 0, 1);
    s.serveAimTarget = {
      x: aimWorldX,
      y: 0.04,
      z: oppSide * (1.8 + depthNorm * (maxDepthZ - 1.8))
    };
    this.recordBallHistory();
    const stepRes = stepBallKinematics(s.ball.position, s.ball.velocity, dt);
    s.ball.prediction = predictBallLanding(s.ball);
    server.secondaryBufferTimer = 0;
    const wantsHit = (inp.primaryAction || server.primaryBufferTimer > 0) && server.touchCooldown <= 0;
    if (wantsHit) {
      if (!server.isGrounded) {
        const { evalRes, contactPos } = this.evaluateSpikeWithLagComp(server, srvSide);
        if (!evalRes.inRange) {
          const handPos = getSpikeHandPosition(server, srvSide);
          const farWhiff = distVec3(s.ball.position, handPos) > GAME_CONFIG.touch.spike.attackSphereRadius + 1.4;
          if (inp.primaryAction && farWhiff) {
            server.lastAction = "spike";
            server.actionAnimTimer = 0.36;
            server.touchCooldown = 0.24;
            server.primaryBufferTimer = 0;
            events.push({
              type: "spike_miss",
              playerId: server.id,
              playerName: server.name,
              grade: "miss",
              position: { ...server.position }
            });
          }
        } else {
          if (contactPos) {
            s.ball.position = { ...contactPos };
          }
          const takeoffZMag = this.serverTakeoffZ !== null ? Math.abs(this.serverTakeoffZ) : Math.abs(server.position.z);
          if (takeoffZMag <= court.halfLength + GAME_CONFIG.rules.baselineFootFaultMargin) {
            const opp = getOpponentTeam(server.team);
            s.serveTossHeight = 0;
            s.stats[server.team].errors++;
            this.awardPoint(
              opp,
              "foot_fault",
              "FALTA DE P\xC9!",
              `${server.name} pisou na linha antes de saltar para o saque`,
              events
            );
            return;
          }
          if (checkServeScreening(server, srvSide, s.serveAimTarget, s.players)) {
            const opp = getOpponentTeam(server.team);
            s.serveTossHeight = 0;
            s.stats[server.team].errors++;
            this.awardPoint(
              opp,
              "screening",
              "BARREIRA (CORTINA)!",
              `${s.teamNames[server.team]} obstruiu a vis\xE3o do saque`,
              events
            );
            return;
          }
          const launch = computeServeSpikeLaunch(
            s.ball.position,
            server,
            srvSide,
            inp,
            s.serveTossHeight,
            evalRes,
            s.tick
          );
          s.ball.velocity = launch.velocity;
          s.ball.spin = launch.spin;
          s.ball.lastTouchedByTeam = server.team;
          s.ball.lastTouchedByPlayerId = server.id;
          s.ball.lastTouchType = "serve_jump";
          s.ball.isServeBall = true;
          s.ball.crossedNetSinceServe = false;
          s.ball.prediction = predictBallLanding(s.ball);
          s.phase = "rally";
          s.serveTossed = false;
          s.serveTossHeight = 0;
          s.postSpikeSlowMoTimer = this.spikeSlowMoEnabled ? GAME_CONFIG.touch.spike.postSpikeSlowMoDuration : 0;
          s.currentSideTeam = server.team;
          s.teamTouchCount = 1;
          s.lastTouchPlayerId = server.id;
          server.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
          server.primaryBufferTimer = 0;
          server.lastAction = "spike";
          server.actionAnimTimer = 0.45;
          const touchEvent = {
            tick: s.tick,
            playerId: server.id,
            playerName: server.name,
            team: server.team,
            touchType: "serve_jump",
            grade: evalRes.grade,
            errorRatio: evalRes.errorRatio,
            position: { ...s.ball.position },
            timingOffsetSec: evalRes.timingOffsetSec,
            power: launch.power,
            speedKmh: launch.speedKmh,
            goldBonus: launch.goldBonus
          };
          s.lastTouchEvent = touchEvent;
          events.push({ type: "touch", touch: touchEvent, intensity: clamp(launch.power, 0.35, 1) });
          return;
        }
      } else {
        const hDist = Math.hypot(
          server.position.x - s.ball.position.x,
          server.position.z - s.ball.position.z
        );
        if (hDist <= GAME_CONFIG.touch.groundReach && s.ball.position.y <= GAME_CONFIG.touch.maxHeightGround) {
          if (Math.abs(server.position.z) <= court.halfLength + GAME_CONFIG.rules.baselineFootFaultMargin) {
            const opp = getOpponentTeam(server.team);
            s.serveTossHeight = 0;
            s.stats[server.team].errors++;
            this.awardPoint(
              opp,
              "foot_fault",
              "FALTA DE P\xC9!",
              `${server.name} pisou na linha de fundo ao sacar`,
              events
            );
            return;
          }
          if (checkServeScreening(server, srvSide, s.serveAimTarget, s.players)) {
            const opp = getOpponentTeam(server.team);
            s.serveTossHeight = 0;
            s.stats[server.team].errors++;
            this.awardPoint(
              opp,
              "screening",
              "BARREIRA (CORTINA)!",
              `${s.teamNames[server.team]} obstruiu a vis\xE3o do saque`,
              events
            );
            return;
          }
          const chargeEquiv = clamp(0.45 + s.serveTossHeight * 0.42, 0.35, 0.92);
          const { velocity, grade, errorRatio } = computeUnderhandServe(
            s.ball.position,
            s.serveAimTarget,
            chargeEquiv,
            s.tick
          );
          s.ball.velocity = velocity;
          s.ball.spin = { x: oppSide * 7, y: 0, z: 0 };
          s.ball.lastTouchedByTeam = server.team;
          s.ball.lastTouchedByPlayerId = server.id;
          s.ball.lastTouchType = "serve_underhand";
          s.ball.isServeBall = true;
          s.ball.crossedNetSinceServe = false;
          s.ball.prediction = predictBallLanding(s.ball);
          s.phase = "rally";
          s.serveTossed = false;
          s.serveTossHeight = 0;
          s.currentSideTeam = server.team;
          s.teamTouchCount = 1;
          s.lastTouchPlayerId = server.id;
          server.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
          server.primaryBufferTimer = 0;
          server.lastAction = "serve_underhand";
          server.actionAnimTimer = 0.42;
          const touchEvent = {
            tick: s.tick,
            playerId: server.id,
            playerName: server.name,
            team: server.team,
            touchType: "serve_underhand",
            grade,
            errorRatio,
            position: { ...s.ball.position }
          };
          s.lastTouchEvent = touchEvent;
          events.push({ type: "touch", touch: touchEvent });
          return;
        }
      }
    }
    if (stepRes.hitGround) {
      const opp = getOpponentTeam(server.team);
      s.serveTossHeight = 0;
      s.stats[server.team].errors++;
      this.awardPoint(opp, "net_fault", "ERRO DE SAQUE!", `${server.name} perdeu o tempo do saque`, events);
    }
  }
  stepRally(inputs, dt, events) {
    const s = this.state;
    const court = GAME_CONFIG.court;
    const rules = GAME_CONFIG.rules;
    if (s.firstTouchHardDefenseWindow > 0) {
      s.firstTouchHardDefenseWindow = Math.max(0, s.firstTouchHardDefenseWindow - dt);
    }
    const ballDt = s.postSpikeSlowMoTimer > 0 ? dt * GAME_CONFIG.touch.spike.postSpikeSlowMoTimeScale : dt;
    const prevBallPos = { ...s.ball.position };
    this.recordBallHistory();
    const incomingBallSpeed = lengthVec3(s.ball.velocity);
    const stepRes = stepBallKinematics(s.ball.position, s.ball.velocity, ballDt);
    if (stepRes.hitNet) {
      events.push({ type: "net_hit", position: { ...s.ball.position } });
    }
    if (stepRes.hitAntennaOrOutside || stepRes.hitPost || stepRes.hitExternalObject) {
      const faultTeam = s.ball.simultaneousNetContest ? this.getTeamBySide(getCourtSide(s.ball.position.z) === 1 ? -1 : 1) : s.ball.lastTouchedByTeam ?? s.servingTeam;
      const winner = getOpponentTeam(faultTeam);
      s.ball.simultaneousNetContest = false;
      s.postSpikeSlowMoTimer = 0;
      s.stats[faultTeam].errors++;
      const label = stepRes.hitAntennaOrOutside ? "ANTENA!" : stepRes.hitPost ? "POSTE!" : "FORA (OBJETO)!";
      const detail = stepRes.hitAntennaOrOutside ? `Bola de ${s.teamNames[faultTeam]} passou fora/na antena` : stepRes.hitPost ? `Bola de ${s.teamNames[faultTeam]} tocou no poste` : `Bola de ${s.teamNames[faultTeam]} tocou fora da \xE1rea de jogo`;
      this.awardPoint(winner, "antenna_or_object", label, detail, events);
      return;
    }
    if (stepRes.crossedNet) {
      const newSideTeam = this.getTeamBySide(stepRes.currentSide);
      if (s.ball.isServeBall) {
        s.ball.crossedNetSinceServe = true;
      }
      if (s.currentSideTeam !== newSideTeam) {
        s.currentSideTeam = newSideTeam;
        s.teamTouchCount = 0;
        s.lastTouchPlayerId = null;
        s.firstTouchHardDefenseWindow = 0;
      }
    }
    if (s.ball.isServeBall && !s.ball.crossedNetSinceServe && s.ball.lastTouchedByTeam === s.servingTeam) {
      const server = this.getPlayerById(s.activeServerId);
      if (server) {
        const srvSide = s.teamSides[server.team];
        if (checkServeScreening(server, srvSide, s.serveAimTarget, s.players)) {
          const opp = getOpponentTeam(server.team);
          s.stats[server.team].errors++;
          this.awardPoint(
            opp,
            "screening",
            "BARREIRA (CORTINA)!",
            `${s.teamNames[server.team]} obstruiu a trajet\xF3ria do saque`,
            events
          );
          return;
        }
      }
    }
    if (stepRes.hitGround) {
      let savedOffSand = false;
      const skimY = Math.max(GAME_CONFIG.ball.radius + 0.04, Math.min(0.6, prevBallPos.y));
      for (const p of s.players) {
        const side = s.teamSides[p.team];
        if (prevBallPos.z * side < -0.25) continue;
        if (p.touchCooldown > 0 || this.isPlayerLockedFromTouching(p)) continue;
        const inp = inputs.get(p.id) ?? createEmptyInput();
        const activeSwing = p.primaryBufferTimer > 0 || p.secondaryBufferTimer > 0 || p.diveTimer > 0;
        if (!activeSwing) continue;
        const isDiving = p.diveTimer > 0;
        const reach = isDiving ? GAME_CONFIG.touch.diveReach : GAME_CONFIG.touch.groundReach;
        const maxY = isDiving ? GAME_CONFIG.touch.maxHeightDive : GAME_CONFIG.touch.maxHeightGround;
        const contactOrigin = isDiving ? getDiveContactCenter(p) : p.position;
        if (prevBallPos.y <= maxY && distXZ(contactOrigin, prevBallPos) <= reach) {
          s.ball.position.x = prevBallPos.x;
          s.ball.position.y = skimY;
          s.ball.position.z = prevBallPos.z;
          s.ball.velocity.y = Math.max(s.ball.velocity.y, -2);
          savedOffSand = true;
          void inp;
          break;
        }
      }
      if (!savedOffSand) {
        events.push({
          type: "ground_bounce",
          position: { ...s.ball.position },
          intensity: clamp(Math.abs(s.ball.velocity.y) / 10, 0.2, 1)
        });
        this.resolveGroundPoint(events);
        return;
      }
    }
    for (const p of s.players) {
      if (this.isPlayerLockedFromTouching(p)) {
        p.carryContactTimer = 0;
        continue;
      }
      const inp = inputs.get(p.id) ?? createEmptyInput();
      const handCenterY = p.position.y + 1.45;
      const distToHands = Math.hypot(
        p.position.x - s.ball.position.x,
        handCenterY - s.ball.position.y,
        p.position.z - s.ball.position.z
      );
      if ((inp.primaryHeld || inp.secondaryHeld) && distToHands <= rules.carryContactRadius && s.ball.position.y >= 0.35 && s.ball.position.y <= p.position.y + 2.45) {
        p.carryContactTimer += dt;
        if (p.carryContactTimer >= rules.maxCarryContactSec) {
          const opp = getOpponentTeam(p.team);
          p.carryContactTimer = 0;
          s.stats[p.team].errors++;
          this.awardPoint(
            opp,
            "carried_ball",
            "BOLA CARREGADA!",
            `${p.name} reteve/carregou a bola em vez de rebat\xEA-la`,
            events
          );
          return;
        }
      } else {
        p.carryContactTimer = Math.max(0, p.carryContactTimer - dt * 3);
      }
    }
    for (const p of s.players) {
      const side = s.teamSides[p.team];
      if (checkBlockNetInterference(
        p,
        side,
        s.ball,
        s.players,
        s.spikeCharge,
        s.teamTouchCount
      )) {
        const opp = getOpponentTeam(p.team);
        s.stats[p.team].errors++;
        this.awardPoint(
          opp,
          "net_interference",
          "INVAS\xC3O NO BLOQUEIO!",
          `${p.name} interferiu no espa\xE7o advers\xE1rio antes do ataque`,
          events
        );
        return;
      }
      const block = tryBlockTouch(p, side, s.ball, s.tick);
      if (block) {
        if (this.isActiveServeBall() && p.team !== s.servingTeam) {
          const opp = getOpponentTeam(p.team);
          s.stats[p.team].errors++;
          this.awardPoint(
            opp,
            "illegal_serve_attack",
            "BLOQUEIO NO SAQUE!",
            `${p.name} tentou bloquear o saque advers\xE1rio`,
            events
          );
          return;
        }
        if (!p.isFrontRow && s.ball.position.y >= court.netHeight - GAME_CONFIG.ball.radius) {
          const opp = getOpponentTeam(p.team);
          s.stats[p.team].errors++;
          this.awardPoint(
            opp,
            "back_row_block",
            "BLOQUEIO IRREGULAR!",
            `${p.name} \xE9 jogador de fundo e n\xE3o pode bloquear acima da rede`,
            events
          );
          return;
        }
        const assisted = checkAssistedHit(p, s.players);
        if (assisted) {
          const opp = getOpponentTeam(p.team);
          s.stats[p.team].errors++;
          this.awardPoint(
            opp,
            "assisted_hit",
            "TOQUE APOIADO!",
            `${p.name} apoiou-se ${assisted === "teammate" ? "em um companheiro" : "na estrutura da rede"}`,
            events
          );
          return;
        }
        const oppSimultaneous = Math.abs(s.ball.position.z) <= 1.25 && s.ball.position.y >= court.netHeight - 0.25 ? s.players.find((o) => {
          if (o.team === p.team || o.isGrounded || o.touchCooldown > 0) return false;
          if (!o.isBlocking && this.isPlayerLockedFromTouching(o)) return false;
          const oInp = inputs.get(o.id) ?? createEmptyInput();
          const wantsAct = oInp.primaryAction || o.primaryBufferTimer > 0 || oInp.secondaryAction || o.secondaryBufferTimer > 0 || o.isBlocking;
          if (!wantsAct) return false;
          return distXZ(o.position, s.ball.position) <= GAME_CONFIG.touch.airReach;
        }) : void 0;
        if (oppSimultaneous) {
          this.resolveSimultaneousOpponentNetTouch(p, oppSimultaneous, events);
          return;
        }
        s.ball.velocity = block.newVelocity;
        s.ball.spin = block.newSpin;
        s.ball.lastTouchedByTeam = p.team;
        s.ball.lastTouchedByPlayerId = p.id;
        s.ball.lastTouchType = "block";
        s.ball.isServeBall = false;
        s.ball.simultaneousNetContest = false;
        s.ball.prediction = predictBallLanding(s.ball);
        s.postSpikeSlowMoTimer = 0;
        s.currentSideTeam = this.getTeamBySide(getCourtSide(s.ball.position.z));
        s.teamTouchCount = 0;
        s.lastTouchPlayerId = null;
        s.firstTouchHardDefenseWindow = 0;
        p.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
        p.lastAction = "block";
        p.actionAnimTimer = 0.4;
        const touchEvent = {
          tick: s.tick,
          playerId: p.id,
          playerName: p.name,
          team: p.team,
          touchType: "block",
          grade: block.grade,
          errorRatio: block.errorRatio,
          position: { ...s.ball.position }
        };
        s.lastTouchEvent = touchEvent;
        events.push({ type: "touch", touch: touchEvent });
        return;
      }
    }
    const ballSide = getCourtSide(s.ball.position.z);
    const orderedPlayers = [...s.players].sort((a, b) => {
      const aOnSide = s.teamSides[a.team] === ballSide ? 0 : 1;
      const bOnSide = s.teamSides[b.team] === ballSide ? 0 : 1;
      if (aOnSide !== bOnSide) return aOnSide - bOnSide;
      const da = Math.hypot(a.position.x - s.ball.position.x, a.position.z - s.ball.position.z);
      const db = Math.hypot(b.position.x - s.ball.position.x, b.position.z - s.ball.position.z);
      if (Math.abs(da - db) > 1e-6) return da - db;
      return a.id.localeCompare(b.id);
    });
    const regularCandidates = [];
    for (const p of orderedPlayers) {
      const side = s.teamSides[p.team];
      if (s.ball.position.z * side < -0.35) continue;
      if (this.isPlayerLockedFromTouching(p)) continue;
      const inp = inputs.get(p.id) ?? createEmptyInput();
      const spikeCfg2 = GAME_CONFIG.touch.spike;
      const wantsAirSpike = !p.isGrounded && Math.abs(p.position.z) <= spikeCfg2.attackNetZoneZ && p.touchCooldown <= 0 && (inp.primaryAction || p.primaryBufferTimer > 0) && !inp.secondaryAction && p.secondaryBufferTimer <= 0;
      if (wantsAirSpike) {
        const { evalRes, contactPos } = this.evaluateSpikeWithLagComp(p, side);
        if (!evalRes.inRange) {
          const handPos = getSpikeHandPosition(p, side);
          const farWhiff = distVec3(s.ball.position, handPos) > spikeCfg2.attackSphereRadius + 1.4;
          if (inp.primaryAction && farWhiff) {
            p.lastAction = "spike";
            p.actionAnimTimer = 0.34;
            p.touchCooldown = 0.24;
            p.primaryBufferTimer = 0;
            s.lastSpikeDebug = {
              timingOffsetSec: evalRes.timingOffsetSec,
              grade: "miss",
              power: 0,
              goldBonus: false,
              speedKmh: 0,
              speedMs: 0,
              predictedLanding: { ...s.ball.prediction.landingPos },
              predictedInBounds: s.ball.prediction.inBounds
            };
            events.push({
              type: "spike_miss",
              playerId: p.id,
              playerName: p.name,
              grade: "miss",
              position: { ...p.position }
            });
          }
          continue;
        }
        if (contactPos) {
          s.ball.position = { ...contactPos };
        }
        if (this.isActiveServeBall() && p.team !== s.servingTeam && Math.abs(p.position.z) <= court.attackZoneZ && s.ball.position.y - GAME_CONFIG.ball.radius > court.netHeight) {
          const opp = getOpponentTeam(p.team);
          s.stats[p.team].errors++;
          this.awardPoint(
            opp,
            "illegal_serve_attack",
            "ATAQUE NO SAQUE!",
            `${p.name} atacou o saque na zona de frente acima da rede`,
            events
          );
          return;
        }
        const assisted = checkAssistedHit(p, s.players);
        if (assisted) {
          const opp = getOpponentTeam(p.team);
          s.stats[p.team].errors++;
          this.awardPoint(
            opp,
            "assisted_hit",
            "TOQUE APOIADO!",
            `${p.name} apoiou-se ${assisted === "teammate" ? "em um companheiro" : "na estrutura da rede"}`,
            events
          );
          return;
        }
        if (Math.abs(s.ball.position.z) <= 1.25 && s.ball.position.y >= court.netHeight - 0.25) {
          const oppContest = orderedPlayers.find((o) => {
            if (o.team === p.team || o.isGrounded || o.touchCooldown > 0) return false;
            const oInp = inputs.get(o.id) ?? createEmptyInput();
            const oWants = oInp.primaryAction || o.primaryBufferTimer > 0 || oInp.secondaryAction || o.secondaryBufferTimer > 0 || o.isBlocking;
            return oWants && distXZ(o.position, s.ball.position) <= GAME_CONFIG.touch.airReach;
          });
          if (oppContest) {
            this.resolveSimultaneousOpponentNetTouch(p, oppContest, events);
            return;
          }
        }
        const isBot = p.controller === "bot";
        const triggerSlowMoStage = (!isBot || spikeCfg2.botSpikesTriggerSlowMo) && (evalRes.grade === "perfect" || evalRes.grade === "good");
        if (triggerSlowMoStage) {
          if (s.currentSideTeam === p.team) {
            if (s.lastTouchPlayerId === p.id) {
              continue;
            }
            if (s.teamTouchCount + 1 > rules.maxTouchesPerTeam) {
              const opp = getOpponentTeam(p.team);
              s.stats[p.team].errors++;
              this.awardPoint(opp, "four_touches", "4 TOQUES!", `${s.teamNames[p.team]} excedeu 3 toques`, events);
              return;
            }
          }
          const handPos = getSpikeHandPosition(p, side);
          s.ball.position = { ...handPos };
          s.ball.velocity = vec3();
          p.primaryBufferTimer = 0;
          p.lastAction = "spike";
          p.actionAnimTimer = 0;
          const useSlowMo = this.spikeSlowMoEnabled;
          const durationSec = useSlowMo ? spikeCfg2.spikeSlowMoDuration : spikeCfg2.spikeNoSlowMoDuration;
          const initialPower = 0.05;
          const preview = computeSpikeLaunch(handPos, side, inp, evalRes.grade, initialPower, s.tick);
          s.spikeCharge = {
            playerId: p.id,
            team: p.team,
            grade: evalRes.grade,
            timingOffsetSec: evalRes.timingOffsetSec,
            realElapsedSec: 0,
            durationSec,
            power: initialPower,
            useSlowMo,
            hasGoldZone: evalRes.grade === "perfect",
            predictedLanding: preview.predictedLanding,
            predictedInBounds: preview.predictedInBounds,
            predictedSpeedKmh: preview.speedKmh
          };
          s.lastSpikeDebug = {
            timingOffsetSec: evalRes.timingOffsetSec,
            grade: evalRes.grade,
            power: initialPower,
            goldBonus: preview.goldBonus,
            speedKmh: preview.speedKmh,
            speedMs: preview.speedMs,
            predictedLanding: preview.predictedLanding,
            predictedInBounds: preview.predictedInBounds
          };
          events.push({
            type: "spike_timing",
            playerId: p.id,
            playerName: p.name,
            grade: evalRes.grade,
            position: { ...handPos }
          });
          return;
        }
        const botChoice = isBot ? chooseBotSpikeParams(s.config.difficulty, inp.aimDepth, s.tick, p.slotIndex) : { grade: "bad", power: 0.15 };
        const launch = computeSpikeLaunch(
          s.ball.position,
          side,
          inp,
          botChoice.grade,
          botChoice.power,
          s.tick
        );
        this.applySpikeRelease(
          p,
          botChoice.grade,
          evalRes.timingOffsetSec,
          evalRes.errorRatio,
          botChoice.power,
          launch,
          events
        );
        return;
      }
      const teammates = s.players.filter((m) => m.team === p.team);
      const teamTouchesSoFar = s.currentSideTeam === p.team ? s.teamTouchCount : 0;
      const { outcome, contactPos: touchContactPos } = this.tryPlayerTouchWithLagComp(
        p,
        inp,
        side,
        teammates,
        teamTouchesSoFar
      );
      if (outcome) {
        if (touchContactPos) {
          s.ball.position = { ...touchContactPos };
        }
        regularCandidates.push({ player: p, outcome, side });
      }
    }
    if (regularCandidates.length > 0) {
      const primary = regularCandidates[0];
      const oppCand = regularCandidates.find((c) => c.player.team !== primary.player.team);
      if (oppCand && Math.abs(s.ball.position.z) <= 1.25 && s.ball.position.y >= court.netHeight - 0.25) {
        this.resolveSimultaneousOpponentNetTouch(primary.player, oppCand.player, events);
        return;
      }
      const mateCand = regularCandidates.find(
        (c) => c.player.team === primary.player.team && c.player.id !== primary.player.id
      );
      if (mateCand) {
        const p1 = primary.player;
        const p2 = mateCand.player;
        const a1 = checkAssistedHit(p1, s.players);
        const a2 = checkAssistedHit(p2, s.players);
        if (a1 || a2) {
          const opp = getOpponentTeam(p1.team);
          s.stats[p1.team].errors++;
          this.awardPoint(
            opp,
            "assisted_hit",
            "TOQUE APOIADO!",
            `${a1 ? p1.name : p2.name} apoiou-se para alcan\xE7ar a bola`,
            events
          );
          return;
        }
        if (s.currentSideTeam !== p1.team) {
          s.currentSideTeam = p1.team;
          s.teamTouchCount = 0;
          s.lastTouchPlayerId = null;
          s.firstTouchHardDefenseWindow = 0;
        }
        const nextTouchCount2 = s.teamTouchCount + 2;
        if (nextTouchCount2 > rules.maxTouchesPerTeam) {
          const opp = getOpponentTeam(p1.team);
          s.stats[p1.team].errors++;
          this.awardPoint(
            opp,
            "four_touches",
            "4 TOQUES!",
            `Toque simult\xE2neo de ${p1.name} e ${p2.name} excedeu 3 toques`,
            events
          );
          return;
        }
        s.postSpikeSlowMoTimer = 0;
        s.teamTouchCount = nextTouchCount2;
        s.lastTouchPlayerId = null;
        s.firstTouchHardDefenseWindow = 0;
        s.ball.velocity = {
          x: (primary.outcome.newVelocity.x + mateCand.outcome.newVelocity.x) * 0.5,
          y: Math.max(primary.outcome.newVelocity.y, mateCand.outcome.newVelocity.y),
          z: (primary.outcome.newVelocity.z + mateCand.outcome.newVelocity.z) * 0.5
        };
        s.ball.spin = primary.outcome.newSpin;
        s.ball.lastTouchedByTeam = p1.team;
        s.ball.lastTouchedByPlayerId = p1.id;
        s.ball.lastTouchType = primary.outcome.touchType;
        s.ball.isServeBall = false;
        s.ball.simultaneousNetContest = false;
        s.ball.prediction = predictBallLanding(s.ball);
        for (const pl of [p1, p2]) {
          pl.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
          pl.primaryBufferTimer = 0;
          pl.secondaryBufferTimer = 0;
          pl.carryContactTimer = 0;
          if (pl.setCharging) {
            pl.releasedSetPower = clamp(
              pl.setCharge,
              GAME_CONFIG.touch.set.minPower,
              GAME_CONFIG.touch.set.maxPower
            );
            pl.setCharging = false;
            pl.setCharge = 0;
            pl.setChargeDir = 1;
          }
          pl.lastAction = primary.outcome.touchType;
          pl.actionAnimTimer = 0.36;
        }
        const touchEvent2 = {
          tick: s.tick,
          playerId: p1.id,
          playerName: `${p1.name} & ${p2.name}`,
          team: p1.team,
          touchType: primary.outcome.touchType,
          grade: primary.outcome.grade,
          errorRatio: primary.outcome.errorRatio,
          position: { ...s.ball.position }
        };
        s.lastTouchEvent = touchEvent2;
        events.push({ type: "touch", touch: touchEvent2 });
        return;
      }
      const p = primary.player;
      const outcome = primary.outcome;
      if (this.isActiveServeBall() && p.team !== s.servingTeam && (outcome.touchType === "spike" || outcome.touchType === "tip") && Math.abs(p.position.z) <= court.attackZoneZ && s.ball.position.y - GAME_CONFIG.ball.radius > court.netHeight) {
        const opp = getOpponentTeam(p.team);
        s.stats[p.team].errors++;
        this.awardPoint(
          opp,
          "illegal_serve_attack",
          "ATAQUE NO SAQUE!",
          `${p.name} atacou o saque na zona de frente acima da rede`,
          events
        );
        return;
      }
      const assisted = checkAssistedHit(p, s.players);
      if (assisted) {
        const opp = getOpponentTeam(p.team);
        s.stats[p.team].errors++;
        this.awardPoint(
          opp,
          "assisted_hit",
          "TOQUE APOIADO!",
          `${p.name} apoiou-se ${assisted === "teammate" ? "em um companheiro" : "na estrutura da rede"}`,
          events
        );
        return;
      }
      const wasServeBall = s.ball.isServeBall && s.ball.crossedNetSinceServe;
      const wasHardAttack = s.ball.lastTouchType === "spike" || s.ball.lastTouchType === "serve_jump" || incomingBallSpeed >= rules.hardDefenseBallSpeed;
      if (s.currentSideTeam !== p.team) {
        s.currentSideTeam = p.team;
        s.teamTouchCount = 0;
        s.lastTouchPlayerId = null;
        s.firstTouchHardDefenseWindow = 0;
      }
      if (s.lastTouchPlayerId === p.id) {
        return;
      }
      const nextTouchCount = s.teamTouchCount + 1;
      if (nextTouchCount > rules.maxTouchesPerTeam) {
        const opp = getOpponentTeam(p.team);
        s.stats[p.team].errors++;
        this.awardPoint(
          opp,
          "four_touches",
          "4 TOQUES!",
          `${s.teamNames[p.team]} excedeu 3 toques`,
          events
        );
        return;
      }
      void wasServeBall;
      void wasHardAttack;
      s.firstTouchHardDefenseWindow = 0;
      s.postSpikeSlowMoTimer = 0;
      s.teamTouchCount = nextTouchCount;
      s.lastTouchPlayerId = p.id;
      s.ball.velocity = outcome.newVelocity;
      s.ball.spin = outcome.newSpin;
      s.ball.lastTouchedByTeam = p.team;
      s.ball.lastTouchedByPlayerId = p.id;
      s.ball.lastTouchType = outcome.touchType;
      s.ball.isServeBall = false;
      s.ball.simultaneousNetContest = false;
      s.ball.prediction = predictBallLanding(s.ball);
      p.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
      p.primaryBufferTimer = 0;
      p.secondaryBufferTimer = 0;
      p.carryContactTimer = 0;
      if (p.setCharging) {
        p.releasedSetPower = clamp(
          p.setCharge,
          GAME_CONFIG.touch.set.minPower,
          GAME_CONFIG.touch.set.maxPower
        );
        p.setCharging = false;
        p.setCharge = 0;
        p.setChargeDir = 1;
      }
      p.lastAction = outcome.touchType;
      p.actionAnimTimer = 0.36;
      const touchEvent = {
        tick: s.tick,
        playerId: p.id,
        playerName: p.name,
        team: p.team,
        touchType: outcome.touchType,
        grade: outcome.grade,
        errorRatio: outcome.errorRatio,
        position: { ...s.ball.position }
      };
      s.lastTouchEvent = touchEvent;
      events.push({ type: "touch", touch: touchEvent });
      return;
    }
    s.ball.prediction = predictBallLanding(s.ball);
    s.incomingSpikeTarget = null;
    const spikeCfg = GAME_CONFIG.touch.spike;
    for (const p of s.players) {
      if (p.controller !== "bot" || p.isGrounded) continue;
      const side = s.teamSides[p.team];
      if (Math.abs(p.position.z) > spikeCfg.attackNetZoneZ) continue;
      if (getCourtSide(s.ball.position.z) !== side) continue;
      const distToBall = Math.hypot(p.position.x - s.ball.position.x, p.position.z - s.ball.position.z);
      if (distToBall <= 3.6 && s.ball.position.y >= 1.65) {
        const inp = inputs.get(p.id) ?? createEmptyInput();
        const handPos = getSpikeHandPosition(p, side);
        const botChoice = chooseBotSpikeParams(s.config.difficulty, inp.aimDepth, s.tick, p.slotIndex);
        const preview = computeSpikeLaunch(handPos, side, inp, botChoice.grade, botChoice.power, s.tick);
        s.incomingSpikeTarget = {
          playerId: p.id,
          team: p.team,
          landingPos: preview.predictedLanding,
          inBounds: preview.predictedInBounds
        };
        break;
      }
    }
  }
  stepSpikeCharge(inputs, realDt, events) {
    const s = this.state;
    const charge = s.spikeCharge;
    if (!charge) return;
    const attacker = this.getPlayerById(charge.playerId);
    if (!attacker) {
      s.spikeCharge = null;
      return;
    }
    const side = s.teamSides[attacker.team];
    const inp = inputs.get(attacker.id) ?? createEmptyInput();
    charge.realElapsedSec = Math.min(charge.durationSec, charge.realElapsedSec + realDt);
    charge.power = clamp(charge.realElapsedSec / charge.durationSec, 0.05, 1);
    const handPos = getSpikeHandPosition(attacker, side);
    s.ball.position = { ...handPos };
    s.ball.velocity = vec3();
    for (const blocker of s.players) {
      if (blocker.team === attacker.team) continue;
      const bSide = s.teamSides[blocker.team];
      if (checkBlockNetInterference(blocker, bSide, s.ball, s.players, charge, s.teamTouchCount)) {
        const opp = getOpponentTeam(blocker.team);
        s.spikeCharge = null;
        s.stats[blocker.team].errors++;
        this.awardPoint(
          opp,
          "net_interference",
          "INVAS\xC3O NO BLOQUEIO!",
          `${blocker.name} interferiu durante o golpe de ataque de ${attacker.name}`,
          events
        );
        return;
      }
    }
    const preview = computeSpikeLaunch(
      handPos,
      side,
      inp,
      charge.grade,
      charge.power,
      s.tick
    );
    charge.predictedLanding = preview.predictedLanding;
    charge.predictedInBounds = preview.predictedInBounds;
    charge.predictedSpeedKmh = preview.speedKmh;
    s.lastSpikeDebug = {
      timingOffsetSec: charge.timingOffsetSec,
      grade: charge.grade,
      power: charge.power,
      goldBonus: preview.goldBonus,
      speedKmh: preview.speedKmh,
      speedMs: preview.speedMs,
      predictedLanding: preview.predictedLanding,
      predictedInBounds: preview.predictedInBounds
    };
    const released = !inp.primaryHeld && charge.realElapsedSec >= 0.035;
    const timedOut = charge.realElapsedSec >= charge.durationSec;
    if (released || timedOut) {
      const errorRatio = clamp(Math.abs(charge.timingOffsetSec) / 0.2, 0, 1);
      s.spikeCharge = null;
      this.applySpikeRelease(
        attacker,
        charge.grade,
        charge.timingOffsetSec,
        errorRatio,
        charge.power,
        preview,
        events
      );
    }
  }
  applySpikeRelease(player, grade, timingOffsetSec, errorRatio, power, launch, events) {
    const s = this.state;
    if (s.currentSideTeam !== player.team) {
      s.currentSideTeam = player.team;
      s.teamTouchCount = 0;
      s.lastTouchPlayerId = null;
    }
    if (this.isPlayerLockedFromTouching(player)) {
      return;
    }
    const nextTouchCount = s.teamTouchCount + 1;
    if (nextTouchCount > GAME_CONFIG.rules.maxTouchesPerTeam) {
      const opp = getOpponentTeam(player.team);
      s.stats[player.team].errors++;
      this.awardPoint(opp, "four_touches", "4 TOQUES!", `${s.teamNames[player.team]} excedeu 3 toques`, events);
      return;
    }
    s.teamTouchCount = nextTouchCount;
    s.lastTouchPlayerId = player.id;
    s.ball.velocity = launch.velocity;
    s.ball.spin = launch.spin;
    s.ball.lastTouchedByTeam = player.team;
    s.ball.lastTouchedByPlayerId = player.id;
    s.ball.lastTouchType = "spike";
    s.ball.isServeBall = false;
    s.ball.simultaneousNetContest = false;
    s.ball.prediction = predictBallLanding(s.ball);
    s.postSpikeSlowMoTimer = this.spikeSlowMoEnabled ? GAME_CONFIG.touch.spike.postSpikeSlowMoDuration : 0;
    player.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
    player.primaryBufferTimer = 0;
    player.secondaryBufferTimer = 0;
    player.lastAction = "spike";
    player.actionAnimTimer = 0.45;
    s.lastSpikeDebug = {
      timingOffsetSec,
      grade,
      power,
      goldBonus: launch.goldBonus,
      speedKmh: launch.speedKmh,
      speedMs: launch.speedMs,
      predictedLanding: launch.predictedLanding,
      predictedInBounds: launch.predictedInBounds
    };
    const touchEvent = {
      tick: s.tick,
      playerId: player.id,
      playerName: player.name,
      team: player.team,
      touchType: "spike",
      grade,
      errorRatio,
      position: { ...s.ball.position },
      timingOffsetSec,
      power,
      speedKmh: launch.speedKmh,
      goldBonus: launch.goldBonus
    };
    s.lastTouchEvent = touchEvent;
    events.push({ type: "touch", touch: touchEvent, intensity: clamp(power, 0.25, 1) });
  }
  resolveGroundPoint(events) {
    const s = this.state;
    s.postSpikeSlowMoTimer = 0;
    const pos = s.ball.position;
    const landedSide = getCourtSide(pos.z);
    const defendingTeam = this.getTeamBySide(landedSide);
    const inBounds = isPositionInBounds(pos.x, pos.z);
    const lastTeam = s.ball.lastTouchedByTeam ?? s.servingTeam;
    if (!inBounds) {
      if (s.ball.simultaneousNetContest) {
        const faultTeam = this.getTeamBySide(landedSide === 1 ? -1 : 1);
        const winner3 = getOpponentTeam(faultTeam);
        s.ball.simultaneousNetContest = false;
        s.stats[faultTeam].errors++;
        this.awardPoint(
          winner3,
          "out_of_bounds",
          "FORA (DISPUTA)!",
          `Toque simult\xE2neo na rede \u2014 falta do lado oposto (${s.teamNames[faultTeam]})`,
          events
        );
        return;
      }
      const winner2 = getOpponentTeam(lastTeam);
      if (s.ball.lastTouchType === "block") {
        s.stats[winner2].attacks++;
        this.awardPoint(
          winner2,
          "out_of_bounds",
          "EXPLOROU BLOQUEIO!",
          `Cortada de ${s.teamNames[winner2]} explorou o bloqueio para fora`,
          events
        );
      } else {
        s.stats[lastTeam].errors++;
        this.awardPoint(
          winner2,
          "out_of_bounds",
          "FORA!",
          `Bola fora de ${s.teamNames[lastTeam]}`,
          events
        );
      }
      return;
    }
    const winner = getOpponentTeam(defendingTeam);
    if (lastTeam === defendingTeam) {
      s.stats[defendingTeam].errors++;
      const label = s.ball.isServeBall ? "SAQUE NA REDE!" : "REDE!";
      this.awardPoint(
        winner,
        "net_fault",
        label,
        `${s.teamNames[defendingTeam]} n\xE3o passou a bola`,
        events
      );
      return;
    }
    if (s.ball.isServeBall && s.ball.crossedNetSinceServe) {
      s.stats[winner].aces++;
      this.awardPoint(winner, "ace", "ACE!", `Saque indefens\xE1vel de ${s.teamNames[winner]}!`, events);
      return;
    }
    if (s.ball.lastTouchType === "block") {
      s.stats[winner].blocks++;
      this.awardPoint(winner, "block_point", "BLOQUEIO!", `Pared\xE3o de ${s.teamNames[winner]}!`, events);
      return;
    }
    if (s.ball.lastTouchType === "spike" || s.ball.lastTouchType === "tip") {
      s.stats[winner].attacks++;
      const label = s.ball.lastTouchType === "tip" ? "LARGADA!" : "CORTADA!";
      this.awardPoint(winner, "in_bounds", label, `Ponto de ataque de ${s.teamNames[winner]}`, events);
      return;
    }
    this.awardPoint(winner, "in_bounds", "PONTO!", `Ponto para ${s.teamNames[winner]}`, events);
  }
  /**
   * Rule 4 (Toques simultâneos: dois adversários acima da rede — joust).
   * Ball stays in play, receiving team gets 3 fresh touches, and if the ball lands OUT directly
   * afterward, the fault belongs to the team on the opposite side of where it fell.
   */
  resolveSimultaneousOpponentNetTouch(p1, p2, events) {
    const s = this.state;
    const s1 = s.teamSides[p1.team];
    const s2 = s.teamSides[p2.team];
    const receivingSide = p1.position.y >= p2.position.y ? s2 : s1;
    const receivingTeam = this.getTeamBySide(receivingSide);
    s.ball.velocity = {
      x: clamp((p1.velocity.x + p2.velocity.x) * 0.35, -3.5, 3.5),
      y: 5.8,
      z: receivingSide * 3.2
    };
    s.ball.spin = { x: receivingSide * 4, y: 0, z: 0 };
    s.ball.lastTouchedByTeam = p1.team;
    s.ball.lastTouchedByPlayerId = null;
    s.ball.lastTouchType = "block";
    s.ball.isServeBall = false;
    s.ball.simultaneousNetContest = true;
    s.ball.prediction = predictBallLanding(s.ball);
    s.postSpikeSlowMoTimer = 0;
    s.currentSideTeam = receivingTeam;
    s.teamTouchCount = 0;
    s.lastTouchPlayerId = null;
    s.firstTouchHardDefenseWindow = 0;
    for (const pl of [p1, p2]) {
      pl.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
      pl.primaryBufferTimer = 0;
      pl.secondaryBufferTimer = 0;
      pl.lastAction = "block";
      pl.actionAnimTimer = 0.38;
    }
    const touchEvent = {
      tick: s.tick,
      playerId: p1.id,
      playerName: `${p1.name} \xD7 ${p2.name}`,
      team: p1.team,
      touchType: "block",
      grade: "good",
      errorRatio: 0.35,
      position: { ...s.ball.position }
    };
    s.lastTouchEvent = touchEvent;
    events.push({ type: "touch", touch: touchEvent });
  }
  awardPoint(winner, reason, label, detail, events) {
    const s = this.state;
    const prevServerTeam = s.servingTeam;
    s.score[winner]++;
    if (winner !== prevServerTeam) {
      s.servingTeam = winner;
      s.serverIndex[winner] = (s.serverIndex[winner] + 1) % s.config.teamFormat;
    }
    const banner = {
      tick: s.tick,
      winner,
      reason,
      label,
      detail
    };
    s.lastPointBanner = banner;
    events.push({ type: "point", point: banner });
    const opp = getOpponentTeam(winner);
    const targetPts = s.config.pointsPerSet;
    const wonSet = s.score[winner] >= targetPts && (!GAME_CONFIG.rules.winByTwo || s.score[winner] - s.score[opp] >= 2);
    if (wonSet) {
      s.setsWon[winner]++;
      s.setHistory.push({ a: s.score.A, b: s.score.B });
      const setsNeeded = Math.ceil(s.config.bestOf / 2);
      if (s.setsWon[winner] >= setsNeeded) {
        s.phase = "match_over";
        s.winner = winner;
        s.phaseTimer = 0;
        events.push({ type: "match_over" });
      } else {
        s.phase = "set_over";
        s.phaseTimer = GAME_CONFIG.rules.pointCelebrateDuration + 0.8;
        s.lastPointBanner = {
          tick: s.tick,
          winner,
          reason,
          label: `SET ${s.currentSet} \u2014 ${s.teamNames[winner]}!`,
          detail: `${s.score.A} x ${s.score.B}`
        };
        events.push({ type: "set_over" });
      }
    } else {
      s.phase = "point_scored";
      s.phaseTimer = GAME_CONFIG.rules.pointCelebrateDuration;
    }
  }
  startNextSet() {
    const s = this.state;
    s.currentSet++;
    s.score = { A: 0, B: 0 };
    if (s.config.switchSides) {
      const oldA = s.teamSides.A;
      s.teamSides.A = s.teamSides.B;
      s.teamSides.B = oldA;
    }
    s.servingTeam = s.currentSet % 2 === 1 ? "A" : "B";
  }
  /** True when the ball is genuinely a struck serve currently in play (excludes uninitialized test balls) */
  isActiveServeBall() {
    const b = this.state.ball;
    return b.isServeBall && (b.lastTouchType === "serve_underhand" || b.lastTouchType === "serve_jump" || b.crossedNetSinceServe);
  }
  /**
   * Returns true when this player is not permitted to contact the ball right now:
   *  1. Rule 5 (O Saque): NO player on the serving team may touch/set/intercept their own
   *     team's serve before it crosses the net.
   *  2. Consecutive-touch lockout: after a player takes their touch on their team's current
   *     possession, they cannot hit the ball again until a teammate touches, a block occurs,
   *     or the ball crosses the net.
   */
  isPlayerLockedFromTouching(player) {
    const s = this.state;
    if (this.isActiveServeBall() && !s.ball.crossedNetSinceServe && player.team === s.servingTeam) {
      return true;
    }
    return s.currentSideTeam === player.team && s.lastTouchPlayerId === player.id;
  }
  /** Records ball kinematics into a short 7-tick (~116 ms) ring buffer for remote online lag compensation */
  recordBallHistory() {
    const s = this.state;
    const touchEpoch = s.lastTouchEvent?.tick ?? 0;
    this.ballHistory.push({
      tick: s.tick,
      touchEpoch,
      pos: { ...s.ball.position },
      vel: { ...s.ball.velocity }
    });
    if (this.ballHistory.length > 7) {
      this.ballHistory.shift();
    }
  }
  /**
   * Evaluates airborne spike contact with deterministic ~116 ms ball-history lag compensation
   * for online `remote` players (compensating for ~50-60 ms ping + client interpolation delay).
   */
  evaluateSpikeWithLagComp(player, side) {
    const s = this.state;
    let bestEval = evaluateSpikeContact(player, side, s.ball);
    let bestPos = null;
    if (player.controller !== "remote") {
      return { evalRes: bestEval, contactPos: null };
    }
    if (bestEval.inRange && bestEval.grade === "perfect") {
      return { evalRes: bestEval, contactPos: null };
    }
    const touchEpoch = s.lastTouchEvent?.tick ?? 0;
    const rank = (g) => g === "perfect" ? 3 : g === "good" ? 2 : g === "bad" ? 1 : 0;
    for (let i = this.ballHistory.length - 1; i >= 0; i--) {
      const hist = this.ballHistory[i];
      if (hist.touchEpoch !== touchEpoch) break;
      if (hist.pos.z * side < -0.35) continue;
      const candBall = {
        ...s.ball,
        position: hist.pos,
        velocity: hist.vel
      };
      const candEval = evaluateSpikeContact(player, side, candBall);
      if (!candEval.inRange) continue;
      const isBetter = !bestEval.inRange || rank(candEval.grade) > rank(bestEval.grade) || rank(candEval.grade) === rank(bestEval.grade) && candEval.errorRatio < bestEval.errorRatio;
      if (isBetter) {
        bestEval = candEval;
        bestPos = hist.pos;
        if (bestEval.grade === "perfect") break;
      }
    }
    return { evalRes: bestEval, contactPos: bestPos };
  }
  /**
   * Evaluates ground/air/dive touch with deterministic ~116 ms ball-history lag compensation
   * for online `remote` players so shots that look hittable at 50-60 ms ping register cleanly.
   */
  tryPlayerTouchWithLagComp(player, input, side, teammates, teamTouchesSoFar) {
    const s = this.state;
    const liveOutcome = tryPlayerTouch(
      player,
      input,
      side,
      s.ball,
      teammates,
      teamTouchesSoFar,
      s.config.teamFormat,
      s.tick,
      false
    );
    if (player.controller !== "remote") {
      return { outcome: liveOutcome, contactPos: null };
    }
    if (liveOutcome && liveOutcome.grade === "perfect") {
      return { outcome: liveOutcome, contactPos: null };
    }
    const touchEpoch = s.lastTouchEvent?.tick ?? 0;
    const rank = (g) => g === "perfect" ? 3 : g === "good" ? 2 : 1;
    let bestOutcome = liveOutcome;
    let bestPos = null;
    const maxRewindTicks = player.diveTimer > 0 ? 3 : this.ballHistory.length;
    const minHistIdx = Math.max(0, this.ballHistory.length - maxRewindTicks);
    for (let i = this.ballHistory.length - 1; i >= minHistIdx; i--) {
      const hist = this.ballHistory[i];
      if (hist.touchEpoch !== touchEpoch) break;
      if (hist.pos.z * side < -0.35) continue;
      const candBall = {
        ...s.ball,
        position: hist.pos,
        velocity: hist.vel
      };
      const cand = tryPlayerTouch(
        player,
        input,
        side,
        candBall,
        teammates,
        teamTouchesSoFar,
        s.config.teamFormat,
        s.tick,
        false
      );
      if (!cand) continue;
      const isBetter = !bestOutcome || rank(cand.grade) > rank(bestOutcome.grade) || rank(cand.grade) === rank(bestOutcome.grade) && cand.errorRatio < bestOutcome.errorRatio;
      if (isBetter) {
        bestOutcome = cand;
        bestPos = hist.pos;
        if (bestOutcome.grade === "perfect") break;
      }
    }
    return { outcome: bestOutcome, contactPos: bestPos };
  }
};

// src/ai/BotController.ts
var BotController = class {
  memories = /* @__PURE__ */ new Map();
  reset() {
    this.memories.clear();
  }
  getMemory(botId) {
    let mem = this.memories.get(botId);
    if (!mem) {
      mem = {
        reactionTimer: 0,
        knownBallX: 0,
        knownBallZ: 0,
        serveWaitTimer: 0.75,
        serveUseJump: false,
        serveTargetCharge: 0.78,
        serveAimX: 0,
        serveAimDepth: 0.4,
        plannedErrorOffset: 0,
        lastBallEventTick: -1
      };
      this.memories.set(botId, mem);
    }
    return mem;
  }
  pseudoRand(seed) {
    const v = Math.sin(seed * 91.3458 + 47.123) * 43758.5453;
    return v - Math.floor(v);
  }
  computeInputs(state, dt) {
    const out = /* @__PURE__ */ new Map();
    const diffCfg = GAME_CONFIG.ai[state.config.difficulty];
    const formation = getFormationPositions(state.config.teamFormat);
    const designatedByTeam = {
      A: this.selectDesignatedPlayer(state, "A"),
      B: this.selectDesignatedPlayer(state, "B")
    };
    for (const player of state.players) {
      if (player.controller !== "bot") continue;
      const mem = this.getMemory(player.id);
      const input = createEmptyInput();
      const side = state.teamSides[player.team];
      const oppTeam = getOpponentTeam(player.team);
      const oppSide = state.teamSides[oppTeam];
      const slot = formation[player.slotIndex];
      const touchTick = state.lastTouchEvent?.tick ?? 0;
      if (touchTick !== mem.lastBallEventTick) {
        mem.lastBallEventTick = touchTick;
        mem.reactionTimer = diffCfg.reactionDelaySec * (0.75 + this.pseudoRand(state.tick + player.slotIndex) * 0.5);
        const r = this.pseudoRand(state.tick * 3 + player.slotIndex * 11);
        if (r < diffCfg.errorRate) {
          mem.plannedErrorOffset = 0.85;
        } else if (r < diffCfg.errorRate + diffCfg.perfectChance) {
          mem.plannedErrorOffset = 0.08;
        } else {
          mem.plannedErrorOffset = 0.42;
        }
      }
      if (mem.reactionTimer > 0) {
        mem.reactionTimer = Math.max(0, mem.reactionTimer - dt);
      } else {
        const errBias = mem.plannedErrorOffset > 0.75 ? 1.05 : 0;
        const errSign = this.pseudoRand(mem.lastBallEventTick + player.slotIndex) > 0.5 ? 1 : -1;
        mem.knownBallX = state.ball.prediction.landingPos.x + errBias * errSign;
        mem.knownBallZ = state.ball.prediction.landingPos.z + errBias * 0.6 * errSign;
      }
      if (state.phase === "serve_ready") {
        if (state.activeServerId === player.id) {
          this.driveBotServeReady(state, player, mem, input, side, oppSide, dt);
        } else {
          player.aiState = "ready";
          let waitX = slot.x * side;
          if (player.team === state.servingTeam) {
            const server = state.players.find((pl) => pl.id === state.activeServerId);
            if (server && Math.abs(waitX - server.position.x) < 1.65) {
              const offsetSign = player.slotIndex % 2 === 0 ? -1 : 1;
              waitX = clamp(server.position.x + offsetSign * 2.2, -GAME_CONFIG.court.halfWidth + 0.6, GAME_CONFIG.court.halfWidth - 0.6);
            }
          }
          this.steerToWorld(player, waitX, slot.zDist * side, side, input, 0.35);
        }
        out.set(player.id, input);
        continue;
      }
      if (state.phase === "serve_toss") {
        if (state.activeServerId === player.id) {
          this.driveBotServeToss(state, player, mem, input, side);
        } else {
          player.aiState = "ready";
          if (player.team === state.servingTeam) {
            const server = state.players.find((pl) => pl.id === state.activeServerId);
            if (server && Math.abs(player.position.x - server.position.x) < 1.65) {
              const offsetSign = player.slotIndex % 2 === 0 ? -1 : 1;
              const safeX = clamp(server.position.x + offsetSign * 2.2, -GAME_CONFIG.court.halfWidth + 0.6, GAME_CONFIG.court.halfWidth - 0.6);
              this.steerToWorld(player, safeX, slot.zDist * side, side, input, 0.35);
            }
          }
        }
        out.set(player.id, input);
        continue;
      }
      if (state.phase !== "rally") {
        player.aiState = "celebrate";
        out.set(player.id, input);
        continue;
      }
      const pred = state.ball.prediction;
      const ballOnOurSide = getCourtSide(state.ball.position.z) === side;
      const headingToUs = pred.willLand && pred.landingSide === side;
      const isDesignated = designatedByTeam[player.team] === player.id;
      const opponentAttacker = this.findOpponentNetAttacker(state, oppTeam, oppSide);
      if (!isDesignated && player.isFrontRow && !state.ball.isServeBall && opponentAttacker && slot.zDist <= 3.2 && this.pseudoRand(state.tick * 0.05 + player.slotIndex) < diffCfg.blockChance + 0.15) {
        player.aiState = "block";
        const blockX = clamp(opponentAttacker.position.x, -GAME_CONFIG.court.halfWidth + 0.7, GAME_CONFIG.court.halfWidth - 0.7);
        const blockZ = side * 0.92;
        this.steerToWorld(player, blockX, blockZ, side, input, 0.2);
        const distToBlockSpot = Math.hypot(player.position.x - blockX, player.position.z - blockZ);
        const ballApproachingNet = Math.abs(state.ball.position.z) < 3.4 && state.ball.position.y > 2.2 && (state.ball.velocity.z * side > 3.5 || opponentAttacker.position.y > 0.45 && Math.abs(state.ball.position.z) > 0.25);
        if (distToBlockSpot < 1.15 && ballApproachingNet && player.isGrounded) {
          input.jump = true;
        }
        out.set(player.id, input);
        continue;
      }
      if (isDesignated && (headingToUs || ballOnOurSide)) {
        const obviousOut = state.ball.lastTouchedByTeam !== player.team && !pred.inBounds && (Math.abs(pred.landingPos.x) > GAME_CONFIG.court.halfWidth + 1.1 || Math.abs(pred.landingPos.z) > GAME_CONFIG.court.halfLength + 1.1);
        if (obviousOut && state.config.difficulty !== "easy") {
          player.aiState = "leave_out";
          this.steerToWorld(player, slot.x * side, slot.zDist * side, side, input, 0.4);
          out.set(player.id, input);
          continue;
        }
        this.driveDesignatedPlay(state, player, mem, input, side, oppTeam, oppSide);
      } else {
        const teamTouches = state.currentSideTeam === player.team ? state.teamTouchCount : 0;
        let targetX = slot.x * side;
        let targetZ = slot.zDist * side;
        const ownServeInFlight = state.ball.isServeBall && !state.ball.crossedNetSinceServe && (state.ball.lastTouchType === "serve_underhand" || state.ball.lastTouchType === "serve_jump") && player.team === state.servingTeam;
        if (!ownServeInFlight && (headingToUs || ballOnOurSide) && state.config.teamFormat >= 2) {
          if (teamTouches === 0 && slot.zDist < 3.5) {
            player.aiState = "support_set";
            targetX = clamp(slot.x * side * 0.35, -1.6, 1.6);
            targetZ = side * 1.9;
          } else if (teamTouches === 1) {
            player.aiState = "support_attack";
            targetX = slot.x === 0 ? -1.8 * side : slot.x * side;
            targetZ = side * 2.4;
          } else {
            player.aiState = "cover";
            targetZ = side * Math.max(3.2, slot.zDist);
          }
        } else {
          player.aiState = "defend";
          targetX = clamp(
            slot.x * side + state.ball.position.x * 0.18,
            -GAME_CONFIG.court.halfWidth + 0.6,
            GAME_CONFIG.court.halfWidth - 0.6
          );
          targetZ = slot.zDist * side;
        }
        this.steerToWorld(player, targetX, targetZ, side, input, 0.35);
      }
      out.set(player.id, input);
    }
    return out;
  }
  selectDesignatedPlayer(state, team) {
    if (state.ball.isServeBall && !state.ball.crossedNetSinceServe && (state.ball.lastTouchType === "serve_underhand" || state.ball.lastTouchType === "serve_jump") && team === state.servingTeam) {
      return null;
    }
    const side = state.teamSides[team];
    const pred = state.ball.prediction;
    const ballOnOurSide = getCourtSide(state.ball.position.z) === side;
    const headingToUs = pred.willLand && pred.landingSide === side;
    if (!ballOnOurSide && !headingToUs) return null;
    const targetX = pred.willLand ? pred.landingPos.x : state.ball.position.x;
    const targetZ = pred.willLand ? pred.landingPos.z : state.ball.position.z;
    const teamPlayers = state.players.filter((p) => p.team === team);
    const cannotTouchId = state.currentSideTeam === team ? state.lastTouchPlayerId : null;
    let bestId = null;
    let bestScore = Infinity;
    for (const p of teamPlayers) {
      if (p.id === cannotTouchId && teamPlayers.length > 1) continue;
      const d = Math.hypot(p.position.x - targetX, p.position.z - targetZ);
      const humanBias = p.controller !== "bot" ? -0.65 : 0;
      const recoveryPenalty = p.diveRecoveryTimer > 0.1 ? 3.5 : 0;
      const score = d + humanBias + recoveryPenalty;
      if (score < bestScore - 1e-6 || Math.abs(score - bestScore) <= 1e-6 && bestId !== null && p.id < bestId) {
        bestScore = score;
        bestId = p.id;
      }
    }
    return bestId;
  }
  findOpponentNetAttacker(state, oppTeam, oppSide) {
    const ballOnOppSide = getCourtSide(state.ball.position.z) === oppSide;
    if (!ballOnOppSide) return null;
    for (const p of state.players) {
      if (p.team !== oppTeam) continue;
      if (Math.abs(p.position.z) <= 3.1) {
        const nearBall = distXZ(p.position, state.ball.position) < 3.2;
        if (nearBall && (!p.isGrounded || state.ball.position.y > 2.5)) {
          return p;
        }
      }
    }
    return null;
  }
  driveDesignatedPlay(state, player, mem, input, side, oppTeam, oppSide) {
    const diffCfg = GAME_CONFIG.ai[state.config.difficulty];
    const ball = state.ball;
    const pred = ball.prediction;
    const teamTouches = state.currentSideTeam === player.team ? state.teamTouchCount : 0;
    const teamSize = state.config.teamFormat;
    const openAim = this.findOpenCourtAim(state, oppTeam, side, oppSide, diffCfg.aimJitter);
    input.aimX = openAim.aimX;
    input.aimDepth = openAim.aimDepth;
    const isReceivingServe = ball.isServeBall && ball.crossedNetSinceServe && ball.lastTouchedByTeam !== player.team;
    const wantsAttack = !isReceivingServe && (teamSize === 1 || teamTouches >= 2);
    const wantsSet = !isReceivingServe && !wantsAttack && teamTouches === 1;
    let targetX = mem.knownBallX;
    let targetZ = mem.knownBallZ;
    if (wantsAttack) {
      const interceptTime = clamp(pred.timeToLand - 0.34, 0.05, 1.4);
      const futurePos = predictBallAtTime(ball, interceptTime);
      if (getCourtSide(futurePos.z) === side) {
        targetX = futurePos.x;
        targetZ = futurePos.z;
      }
    } else if (wantsSet) {
      const interceptTime = clamp(pred.timeToLand - 0.2, 0.05, 1.4);
      const futurePos = predictBallAtTime(ball, interceptTime);
      if (getCourtSide(futurePos.z) === side) {
        targetX = futurePos.x;
        targetZ = futurePos.z;
      }
    }
    targetZ = side === 1 ? Math.max(0.7, targetZ) : Math.min(-0.7, targetZ);
    player.aiState = wantsAttack ? "attack" : wantsSet ? "set" : "receive";
    this.steerToWorld(player, targetX, targetZ, side, input, 0.22);
    const hDistToBall = distXZ(player.position, ball.position);
    const ballY = ball.position.y;
    const descending = ball.velocity.y < 1.2;
    if (player.isGrounded && player.diveCooldownTimer <= 0 && pred.willLand && pred.timeToLand < 0.42 && hDistToBall > 1.85 && hDistToBall < 2.95 && ballY < 1.4 && this.pseudoRand(state.tick + player.slotIndex * 7) < diffCfg.diveChance) {
      input.dive = true;
      return;
    }
    if (wantsAttack) {
      const nearNet = Math.abs(targetZ) <= 3.6;
      const distToIntercept = Math.hypot(player.position.x - targetX, player.position.z - targetZ);
      if (nearNet && player.isGrounded && distToIntercept < 1.55 && pred.timeToLand > 0.28 && pred.timeToLand < 0.72 && ballY > 2) {
        input.jump = true;
      }
      if (!player.isGrounded && hDistToBall <= GAME_CONFIG.touch.airReach * 0.96) {
        const idealY = player.position.y + GAME_CONFIG.player.height + 0.55;
        const heightTolerance = 0.5 + mem.plannedErrorOffset * 0.8;
        if (Math.abs(ballY - idealY) <= heightTolerance || ballY < idealY) {
          const blockerNearby = this.hasBlockerInFront(state, oppTeam, player.position.x);
          if (blockerNearby && state.config.difficulty !== "easy" && this.pseudoRand(state.tick) < 0.35) {
            input.secondaryAction = true;
          } else {
            input.primaryAction = true;
          }
          return;
        }
      }
      if (player.isGrounded && hDistToBall <= GAME_CONFIG.touch.groundReach * 0.95 && ballY <= 2.35 && descending) {
        input.primaryAction = true;
      }
    } else if (wantsSet) {
      const mates = state.players.filter((m) => m.team === player.team && m.id !== player.id);
      const attacker = mates.sort((a, b) => Math.abs(a.position.z) - Math.abs(b.position.z))[0];
      const court = GAME_CONFIG.court;
      const setCfg = GAME_CONFIG.touch.set;
      const desiredWorldX = attacker ? clamp(attacker.position.x, -court.halfWidth + 0.7, court.halfWidth - 0.7) : 0;
      const desiredZMag = attacker ? clamp(Math.abs(attacker.position.z) * 0.55 + 0.75, setCfg.minNetZ, 3.2) : setCfg.targetNetZ;
      input.setTargetX = clamp(desiredWorldX / (court.halfWidth - 0.4) * side, -1, 1);
      input.setTargetZ = clamp((desiredZMag - setCfg.minNetZ) / (setCfg.maxOwnZ - setCfg.minNetZ), 0, 1);
      const attackerDist = attacker ? Math.hypot(attacker.position.x - desiredWorldX, Math.abs(attacker.position.z) - desiredZMag) : 2;
      const desiredPower = clamp(0.35 + attackerDist * 0.14 + (mem.plannedErrorOffset - 0.2) * 0.2, 0.25, 0.85);
      const idealSetY = setCfg.idealHeight + (mem.plannedErrorOffset - 0.25) * 0.6;
      const readyToRelease = hDistToBall <= GAME_CONFIG.touch.groundReach * 0.94 && ballY <= Math.max(2.35, idealSetY + 0.4) && (descending || ballY < 1.65);
      if (readyToRelease) {
        if (player.setCharging) {
          input.secondaryHeld = false;
        } else {
          input.secondaryAction = true;
        }
      } else if (pred.willLand && pred.timeToLand < 0.75 && (!player.setCharging || player.setCharge < desiredPower)) {
        input.secondaryHeld = true;
      } else if (player.setCharging && player.setCharge >= desiredPower) {
        input.secondaryHeld = true;
      }
    } else {
      const idealBumpY = GAME_CONFIG.touch.bump.idealHeight + (mem.plannedErrorOffset - 0.2) * 0.55;
      if (hDistToBall <= GAME_CONFIG.touch.groundReach * 0.95 && ballY <= Math.max(1.9, idealBumpY + 0.45) && (descending || ballY < 1.2)) {
        input.primaryAction = true;
      }
    }
  }
  driveBotServeReady(state, player, mem, input, side, oppSide, dt) {
    const diffCfg = GAME_CONFIG.ai[state.config.difficulty];
    const oppTeam = getOpponentTeam(player.team);
    player.aiState = "serve";
    if (!state.serveCharging && mem.serveWaitTimer > 0) {
      if (mem.serveWaitTimer >= 0.7) {
        const open = this.findOpenCourtAim(state, oppTeam, side, oppSide, diffCfg.aimJitter);
        mem.serveAimX = open.aimX;
        mem.serveAimDepth = open.aimDepth;
        mem.serveUseJump = this.pseudoRand(state.tick + state.score.A * 7 + state.score.B * 13) < diffCfg.jumpServeChance;
        const chargeErr = (this.pseudoRand(state.tick * 5) - 0.5) * (0.34 - diffCfg.perfectChance * 0.26);
        mem.serveTargetCharge = clamp(GAME_CONFIG.serve.sweetSpotCenter + chargeErr, 0.45, 0.96);
      }
      mem.serveWaitTimer -= dt;
      input.aimX = mem.serveAimX;
      input.aimDepth = mem.serveAimDepth;
      return;
    }
    input.aimX = mem.serveAimX;
    input.aimDepth = mem.serveAimDepth;
    if (mem.serveUseJump) {
      const court = GAME_CONFIG.court;
      const maxTossX = court.halfWidth + court.serveZoneExtraX;
      input.setTargetX = clamp(player.position.x / maxTossX * side, -1, 1);
      input.setTargetZ = 0.28;
      const desiredHeight = clamp(0.55 + diffCfg.perfectChance * 0.4, 0.45, 0.94);
      if (!state.serveTossCharging || state.serveTossHeight < desiredHeight) {
        input.secondaryHeld = true;
      } else {
        input.secondaryHeld = false;
        mem.serveWaitTimer = 0.85;
      }
      return;
    }
    if (state.serveCharge < mem.serveTargetCharge) {
      input.primaryHeld = true;
    } else {
      input.primaryHeld = false;
      mem.serveWaitTimer = 0.85;
    }
  }
  driveBotServeToss(state, player, mem, input, side) {
    player.aiState = "jump_serve";
    input.aimX = mem.serveAimX;
    input.aimDepth = mem.serveAimDepth;
    const ball = state.ball;
    const minLegalTakeoffZ = GAME_CONFIG.court.halfLength + 0.35;
    let targetZ = ball.position.z + side * 0.45;
    if (player.isGrounded) {
      targetZ = side === 1 ? Math.max(minLegalTakeoffZ, targetZ) : Math.min(-minLegalTakeoffZ, targetZ);
    }
    this.steerToWorld(player, ball.position.x, targetZ, side, input, 0.25);
    if (player.isGrounded && ball.velocity.y < 2 && ball.position.y > 2.5) {
      input.jump = true;
    }
    const hDist = distXZ(player.position, ball.position);
    if (!player.isGrounded && hDist < GAME_CONFIG.touch.airReach && ball.position.y < 3.9 && ball.velocity.y < 0.8) {
      input.primaryAction = true;
    } else if (player.isGrounded && hDist < GAME_CONFIG.touch.groundReach && ball.position.y < 1.8 && ball.velocity.y < 0) {
      input.primaryAction = true;
    }
  }
  findOpenCourtAim(state, oppTeam, mySide, oppSide, jitter) {
    const court = GAME_CONFIG.court;
    const opps = state.players.filter((p) => p.team === oppTeam);
    let bestX = 0;
    let bestZMag = 5.5;
    let bestClearance = -1;
    const xSamples = [-3.2, -1.5, 0, 1.5, 3.2];
    const zSamples = [2.6, 5, 7.6];
    for (const cx of xSamples) {
      for (const czMag of zSamples) {
        const cz = oppSide * czMag;
        let minDist = Infinity;
        for (const opp of opps) {
          const d = Math.hypot(opp.position.x - cx, opp.position.z - cz);
          if (d < minDist) minDist = d;
        }
        const tie = this.pseudoRand(state.tick * 0.13 + cx * 3.1 + czMag * 7.7) * 0.8;
        if (minDist + tie > bestClearance) {
          bestClearance = minDist + tie;
          bestX = cx;
          bestZMag = czMag;
        }
      }
    }
    const jx = (this.pseudoRand(state.tick * 1.9 + 5) - 0.5) * 2 * jitter;
    const jz = (this.pseudoRand(state.tick * 2.3 + 9) - 0.5) * 2 * jitter;
    const aimedWorldX = clamp(bestX + jx, -court.halfWidth + 0.5, court.halfWidth - 0.5);
    const aimedZMag = clamp(bestZMag + jz, 2, court.halfLength - 0.5);
    const aimX = clamp(aimedWorldX / (court.halfWidth + 1.35) * mySide, -1, 1);
    const depthNorm = clamp((aimedZMag - 1.8) / (court.halfLength + 1.4 - 1.8), 0, 1);
    const aimDepth = depthNorm * 2 - 1;
    return { aimX, aimDepth };
  }
  hasBlockerInFront(state, oppTeam, myX) {
    for (const p of state.players) {
      if (p.team === oppTeam && p.isBlocking && Math.abs(p.position.x - myX) < 1.35) {
        return true;
      }
    }
    return false;
  }
  steerToWorld(player, worldX, worldZ, side, input, deadzone) {
    player.aiTargetX = worldX;
    player.aiTargetZ = worldZ;
    const dx = worldX - player.position.x;
    const dz = worldZ - player.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= deadzone) {
      input.moveX = 0;
      input.moveZ = 0;
      return;
    }
    const nx = dx / dist;
    const nz = dz / dist;
    const speedFactor = clamp(dist / 1.1, 0.35, 1);
    input.moveX = clamp(nx * side * speedFactor, -1, 1);
    input.moveZ = clamp(-nz * side * speedFactor, -1, 1);
  }
};

// server/Room.ts
var BOT_FILL_NAMES_A = ["Bot L\xE9o", "Bot Caio", "Bot Bia", "Bot Duda"];
var BOT_FILL_NAMES_B = ["Bot Vini", "Bot Rafa", "Bot Nina", "Bot T\xE9o"];
var Room = class {
  code;
  hostId;
  config;
  phase = "lobby";
  emptySince = null;
  members = /* @__PURE__ */ new Map();
  rematchVotes = /* @__PURE__ */ new Set();
  sim = null;
  botController = new BotController();
  loopTimer = null;
  lastLoopMs = 0;
  accumulatorSec = 0;
  snapshotAccumSec = 0;
  fixedDt = 1 / GAME_CONFIG.tickRate;
  snapshotIntervalSec = 1 / GAME_CONFIG.net.snapshotRateHz;
  onMemberRemoved;
  onMatchEnded;
  constructor(code, hostSession, config, onMemberRemoved, onMatchEnded) {
    this.code = code;
    this.hostId = hostSession.clientId;
    this.config = { ...config };
    this.onMemberRemoved = onMemberRemoved;
    this.onMatchEnded = onMatchEnded;
    this.addClient(hostSession);
  }
  getConnectedCount() {
    let count = 0;
    for (const m of this.members.values()) {
      if (m.connected) count++;
    }
    return count;
  }
  getMemberCount() {
    return this.members.size;
  }
  hasClient(clientId) {
    return this.members.has(clientId);
  }
  isOpenForQuickMatch() {
    if (!this.config.isPublic || this.phase !== "lobby") return false;
    return this.findFirstFreeSlot() !== null;
  }
  getPublicSummary() {
    const host = this.members.get(this.hostId);
    let connectedHumans = 0;
    for (const m of this.members.values()) {
      if (m.connected) connectedHumans++;
    }
    return {
      code: this.code,
      hostName: host?.name ?? "Host",
      teamFormat: this.config.teamFormat,
      pointsPerSet: this.config.pointsPerSet,
      bestOf: this.config.bestOf,
      difficulty: this.config.difficulty,
      fillWithBots: this.config.fillWithBots,
      humanCount: connectedHumans,
      maxPlayers: this.config.teamFormat * 2,
      phase: this.phase
    };
  }
  getPlayerId(team, slotIndex) {
    return `${team}-${slotIndex}`;
  }
  addClient(session) {
    const existing = this.members.get(session.clientId);
    if (existing) {
      existing.session = session;
      existing.connected = true;
      existing.disconnectedAt = null;
      existing.name = session.name;
      session.roomCode = this.code;
      session.inputQueue.reset();
      this.emptySince = null;
      const playerId = this.getPlayerId(existing.team, existing.slotIndex);
      if (this.phase === "playing" && this.sim) {
        this.sim.setPlayerController(playerId, "remote", existing.name);
        session.send({
          t: "match_start",
          v: PROTOCOL_VERSION,
          yourPlayerId: playerId,
          initialState: this.sim.state,
          serverTick: this.sim.state.tick
        });
        this.broadcast({
          t: "player_reconnected",
          v: PROTOCOL_VERSION,
          playerId,
          name: existing.name
        });
      }
      this.broadcastRoomState();
      return { ok: true, reconnected: true };
    }
    if (this.phase !== "lobby") {
      return {
        ok: false,
        code: "MATCH_IN_PROGRESS",
        message: "A partida desta sala j\xE1 come\xE7ou."
      };
    }
    const freeSlot = this.findFirstFreeSlot();
    if (!freeSlot) {
      return {
        ok: false,
        code: "ROOM_FULL",
        message: "Esta sala j\xE1 est\xE1 lotada."
      };
    }
    const member = {
      clientId: session.clientId,
      name: session.name,
      team: freeSlot.team,
      slotIndex: freeSlot.slotIndex,
      ready: false,
      connected: true,
      disconnectedAt: null,
      session
    };
    this.members.set(session.clientId, member);
    session.roomCode = this.code;
    session.inputQueue.reset();
    this.emptySince = null;
    if (!this.members.has(this.hostId) || !this.members.get(this.hostId)?.connected) {
      this.hostId = session.clientId;
    }
    this.broadcastRoomState();
    return { ok: true, reconnected: false };
  }
  removeClient(clientId, intentional, nowMs = Date.now()) {
    const member = this.members.get(clientId);
    if (!member) return;
    const playerId = this.getPlayerId(member.team, member.slotIndex);
    if (member.session) {
      member.session.roomCode = null;
      member.session = null;
    }
    if (!intentional && this.phase === "playing" && this.sim) {
      member.connected = false;
      member.disconnectedAt = nowMs;
      this.sim.setPlayerController(playerId, "bot", `${member.name} (Bot)`);
      this.broadcast({
        t: "player_left",
        v: PROTOCOL_VERSION,
        playerId,
        name: member.name
      });
      this.transferHostIfNeeded();
      if (this.getConnectedCount() === 0) {
        this.emptySince = nowMs;
      }
      this.broadcastRoomState();
      return;
    }
    this.members.delete(clientId);
    this.rematchVotes.delete(clientId);
    this.onMemberRemoved?.(clientId, this.code);
    if (this.phase === "playing" && this.sim) {
      this.sim.setPlayerController(
        playerId,
        "bot",
        member.team === "A" ? BOT_FILL_NAMES_A[member.slotIndex % BOT_FILL_NAMES_A.length] : BOT_FILL_NAMES_B[member.slotIndex % BOT_FILL_NAMES_B.length]
      );
      this.broadcast({
        t: "player_left",
        v: PROTOCOL_VERSION,
        playerId,
        name: member.name
      });
    }
    this.transferHostIfNeeded();
    if (this.getConnectedCount() === 0) {
      this.emptySince = nowMs;
      this.stopMatchLoop();
    } else {
      this.broadcastRoomState();
    }
  }
  chooseSlot(clientId, team, slotIndex) {
    if (this.phase !== "lobby") {
      return { ok: false, code: "NOT_IN_LOBBY", message: "S\xF3 \xE9 poss\xEDvel trocar de posi\xE7\xE3o no lobby." };
    }
    const member = this.members.get(clientId);
    if (!member) return { ok: false, code: "NOT_IN_ROOM", message: "Jogador n\xE3o est\xE1 na sala." };
    if (slotIndex < 0 || slotIndex >= this.config.teamFormat) {
      return { ok: false, code: "INVALID_SLOT", message: "Posi\xE7\xE3o inv\xE1lida para o formato atual." };
    }
    for (const other of this.members.values()) {
      if (other.clientId !== clientId && other.team === team && other.slotIndex === slotIndex) {
        return { ok: false, code: "SLOT_TAKEN", message: "Esta posi\xE7\xE3o j\xE1 est\xE1 ocupada." };
      }
    }
    member.team = team;
    member.slotIndex = slotIndex;
    this.broadcastRoomState();
    return { ok: true };
  }
  setReady(clientId, ready) {
    if (this.phase !== "lobby") {
      return { ok: false, code: "NOT_IN_LOBBY", message: "Pronto s\xF3 pode ser alterado no lobby." };
    }
    const member = this.members.get(clientId);
    if (!member) return { ok: false, code: "NOT_IN_ROOM", message: "Jogador n\xE3o est\xE1 na sala." };
    member.ready = ready;
    this.broadcastRoomState();
    return { ok: true };
  }
  updateConfig(clientId, newConfig) {
    if (this.phase !== "lobby") {
      return { ok: false, code: "NOT_IN_LOBBY", message: "Configura\xE7\xE3o s\xF3 pode mudar no lobby." };
    }
    if (clientId !== this.hostId) {
      return { ok: false, code: "NOT_HOST", message: "Apenas o host pode alterar as configura\xE7\xF5es da sala." };
    }
    const maxSlots = newConfig.teamFormat * 2;
    if (this.members.size > maxSlots) {
      return {
        ok: false,
        code: "TOO_MANY_PLAYERS",
        message: `H\xE1 ${this.members.size} jogadores na sala; escolha um formato maior.`
      };
    }
    const prevFormat = this.config.teamFormat;
    this.config = { ...newConfig };
    if (this.config.teamFormat > prevFormat && this.members.size < this.config.teamFormat * 2) {
      this.config.fillWithBots = true;
    }
    const displaced = [];
    for (const m of this.members.values()) {
      if (m.slotIndex >= this.config.teamFormat) {
        displaced.push(m);
      }
    }
    for (const m of displaced) {
      const free = this.findFirstFreeSlot(m.clientId);
      if (free) {
        m.team = free.team;
        m.slotIndex = free.slotIndex;
      }
    }
    this.broadcastRoomState();
    return { ok: true };
  }
  startMatch(clientId) {
    if (this.phase !== "lobby") {
      return { ok: false, code: "ALREADY_STARTED", message: "A partida j\xE1 est\xE1 em andamento." };
    }
    if (clientId !== this.hostId) {
      return { ok: false, code: "NOT_HOST", message: "Apenas o host pode iniciar a partida." };
    }
    const hostMember = this.members.get(clientId);
    if (hostMember) {
      hostMember.ready = true;
    }
    const connectedMembers = Array.from(this.members.values()).filter((m) => m.connected);
    if (connectedMembers.length === 0) {
      return { ok: false, code: "NO_PLAYERS", message: "Sem jogadores conectados." };
    }
    const notReady = connectedMembers.filter((m) => m.clientId !== this.hostId && !m.ready);
    if (notReady.length > 0) {
      return {
        ok: false,
        code: "NOT_ALL_READY",
        message: 'Todos os jogadores precisam marcar "Pronto" antes de iniciar.'
      };
    }
    const totalSlots = this.config.teamFormat * 2;
    if (!this.config.fillWithBots && connectedMembers.length < totalSlots) {
      return {
        ok: false,
        code: "SLOTS_OPEN",
        message: 'Ative "\u{1F916} +Bots" ou aguarde todos os slots serem preenchidos.'
      };
    }
    this.beginAuthoritativeMatch();
    return { ok: true };
  }
  handleChat(session, rawText) {
    if (!session.allowChatMessage()) {
      return { ok: false, code: "RATE_LIMITED", message: "Aguarde um instante antes de enviar outra mensagem." };
    }
    const text = sanitizeChatText(rawText);
    if (!text) return { ok: true };
    this.broadcast({
      t: "chat",
      v: PROTOCOL_VERSION,
      message: {
        senderId: session.clientId,
        senderName: session.name,
        text,
        timestamp: Date.now()
      }
    });
    return { ok: true };
  }
  requestRematch(clientId) {
    if (this.phase !== "ended") {
      return { ok: false, code: "MATCH_NOT_ENDED", message: "A partida ainda n\xE3o terminou." };
    }
    if (!this.members.has(clientId)) {
      return { ok: false, code: "NOT_IN_ROOM", message: "Jogador n\xE3o est\xE1 na sala." };
    }
    this.rematchVotes.add(clientId);
    const connectedIds = Array.from(this.members.values()).filter((m) => m.connected).map((m) => m.clientId);
    if (connectedIds.length > 0 && connectedIds.every((id) => this.rematchVotes.has(id))) {
      this.beginAuthoritativeMatch();
    } else {
      this.broadcastRoomState();
    }
    return { ok: true };
  }
  /** Periodic cleanup for expired reconnect grace timers */
  sweepExpiredMembers(nowMs = Date.now()) {
    const expired = [];
    for (const m of this.members.values()) {
      if (!m.connected && m.disconnectedAt !== null && nowMs - m.disconnectedAt >= GAME_CONFIG.net.reconnectGraceMs) {
        expired.push(m.clientId);
      }
    }
    for (const id of expired) {
      this.members.delete(id);
      this.rematchVotes.delete(id);
      this.onMemberRemoved?.(id, this.code);
    }
    if (expired.length > 0) {
      this.broadcastRoomState();
    }
  }
  getRoomStatePayload() {
    const slots = [];
    for (const team of ["A", "B"]) {
      for (let slotIndex = 0; slotIndex < this.config.teamFormat; slotIndex++) {
        const playerId = this.getPlayerId(team, slotIndex);
        const member = this.findMemberAtSlot(team, slotIndex);
        if (member) {
          slots.push({
            team,
            slotIndex,
            playerId,
            clientId: member.clientId,
            name: member.name,
            isBot: false,
            ready: member.ready,
            connected: member.connected,
            rttMs: member.session?.rttMs ?? 0
          });
        } else {
          const botName = team === "A" ? BOT_FILL_NAMES_A[slotIndex % BOT_FILL_NAMES_A.length] : BOT_FILL_NAMES_B[slotIndex % BOT_FILL_NAMES_B.length];
          slots.push({
            team,
            slotIndex,
            playerId,
            clientId: null,
            name: this.config.fillWithBots ? botName : "Vazio",
            isBot: this.config.fillWithBots,
            ready: this.config.fillWithBots,
            connected: this.config.fillWithBots,
            rttMs: 0
          });
        }
      }
    }
    return {
      code: this.code,
      hostId: this.hostId,
      config: { ...this.config },
      slots,
      phase: this.phase,
      rematchVotes: Array.from(this.rematchVotes)
    };
  }
  getSim() {
    return this.sim;
  }
  dispose() {
    this.stopMatchLoop();
    this.members.clear();
  }
  /** Exposed for deterministic tests to step the authoritative room directly */
  stepAuthoritativeTick() {
    if (!this.sim || this.phase !== "playing") return;
    const inputs = /* @__PURE__ */ new Map();
    for (const m of this.members.values()) {
      if (m.connected && m.session) {
        const pid = this.getPlayerId(m.team, m.slotIndex);
        inputs.set(pid, m.session.inputQueue.consumeForTick());
      }
    }
    const inChargeSlowMo = Boolean(this.sim.state.spikeCharge?.useSlowMo);
    const simDt = inChargeSlowMo ? this.fixedDt * GAME_CONFIG.touch.spike.spikeSlowMoTimeScale : this.fixedDt;
    const botInputs = this.botController.computeInputs(this.sim.state, simDt);
    for (const [pid, inp] of botInputs) {
      if (!inputs.has(pid)) {
        inputs.set(pid, inp);
      }
    }
    const events = this.sim.step(inputs, simDt, this.fixedDt);
    if (events.length > 0) {
      this.broadcast({
        t: "events",
        v: PROTOCOL_VERSION,
        tick: this.sim.state.tick,
        events
      });
    }
    this.snapshotAccumSec += this.fixedDt;
    const targetSnapInterval = this.sim.state.spikeCharge !== null ? Math.min(this.snapshotIntervalSec, 1 / 30) : this.snapshotIntervalSec;
    if (this.snapshotAccumSec >= targetSnapInterval - 1e-6 || events.length > 0) {
      this.snapshotAccumSec = 0;
      const snap = extractMatchSnapshot(this.sim.state);
      for (const m of this.members.values()) {
        if (m.connected && m.session) {
          m.session.send({
            t: "snapshot",
            v: PROTOCOL_VERSION,
            tick: snap.tick,
            lastProcessedSeq: m.session.inputQueue.lastProcessedSeq,
            state: snap
          });
        }
      }
    }
    if (this.sim.state.phase === "match_over") {
      this.phase = "ended";
      this.rematchVotes.clear();
      this.stopMatchLoop();
      const finalState = this.sim.state;
      const participants = [];
      for (const team of ["A", "B"]) {
        for (let slotIndex = 0; slotIndex < this.config.teamFormat; slotIndex++) {
          const member = this.findMemberAtSlot(team, slotIndex);
          const playerId = this.getPlayerId(team, slotIndex);
          if (member) {
            participants.push({
              clientId: member.clientId,
              playerId,
              name: member.name,
              team,
              isBot: false
            });
          } else {
            const pState = finalState.players.find((p) => p.id === playerId);
            participants.push({
              clientId: null,
              playerId,
              name: pState?.name ?? "Bot",
              team,
              isBot: true
            });
          }
        }
      }
      this.onMatchEnded?.({
        roomCode: this.code,
        finalState,
        participants
      });
      this.broadcast({
        t: "match_end",
        v: PROTOCOL_VERSION,
        finalState,
        rematchVotes: []
      });
      this.broadcastRoomState();
    }
  }
  beginAuthoritativeMatch() {
    this.stopMatchLoop();
    this.rematchVotes.clear();
    this.botController.reset();
    const slotSeeds = [];
    for (const team of ["A", "B"]) {
      for (let slotIndex = 0; slotIndex < this.config.teamFormat; slotIndex++) {
        const m = this.findMemberAtSlot(team, slotIndex);
        if (m && m.connected) {
          m.session?.inputQueue.reset();
          slotSeeds.push({
            team,
            slotIndex,
            name: m.name,
            controller: "remote"
          });
        } else {
          const botName = team === "A" ? BOT_FILL_NAMES_A[slotIndex % BOT_FILL_NAMES_A.length] : BOT_FILL_NAMES_B[slotIndex % BOT_FILL_NAMES_B.length];
          slotSeeds.push({
            team,
            slotIndex,
            name: botName,
            controller: "bot"
          });
        }
      }
    }
    const matchCfg = {
      playerName: "Online",
      teamFormat: this.config.teamFormat,
      difficulty: this.config.difficulty,
      pointsPerSet: this.config.pointsPerSet,
      bestOf: this.config.bestOf,
      switchSides: this.config.switchSides,
      slots: slotSeeds,
      teamNames: {
        A: "Time A (Praia)",
        B: "Time B (Sol)"
      }
    };
    this.sim = new MatchSim(matchCfg);
    this.sim.spikeSlowMoEnabled = true;
    this.phase = "playing";
    for (const m of this.members.values()) {
      if (m.connected && m.session) {
        m.session.send({
          t: "match_start",
          v: PROTOCOL_VERSION,
          yourPlayerId: this.getPlayerId(m.team, m.slotIndex),
          initialState: this.sim.state,
          serverTick: this.sim.state.tick
        });
      }
    }
    this.broadcastRoomState();
    this.startMatchLoop();
  }
  startMatchLoop() {
    this.lastLoopMs = performance.now();
    this.accumulatorSec = 0;
    this.snapshotAccumSec = 0;
    this.loopTimer = setInterval(() => {
      const now = performance.now();
      const rawDt = Math.min(0.1, Math.max(0, (now - this.lastLoopMs) / 1e3));
      this.lastLoopMs = now;
      this.accumulatorSec += rawDt;
      let steps = 0;
      while (this.accumulatorSec >= this.fixedDt && steps < 5) {
        this.stepAuthoritativeTick();
        this.accumulatorSec -= this.fixedDt;
        steps++;
        if (this.phase !== "playing") break;
      }
      if (steps >= 5) {
        this.accumulatorSec = 0;
      }
    }, 16);
  }
  stopMatchLoop() {
    if (this.loopTimer !== null) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }
  findMemberAtSlot(team, slotIndex) {
    for (const m of this.members.values()) {
      if (m.team === team && m.slotIndex === slotIndex) return m;
    }
    return void 0;
  }
  findFirstFreeSlot(ignoreClientId) {
    let countA = 0;
    let countB = 0;
    for (const m of this.members.values()) {
      if (m.clientId === ignoreClientId) continue;
      if (m.team === "A") countA++;
      else countB++;
    }
    const order = countA <= countB ? ["A", "B"] : ["B", "A"];
    for (const team of order) {
      for (let slotIndex = 0; slotIndex < this.config.teamFormat; slotIndex++) {
        const occ = this.findMemberAtSlot(team, slotIndex);
        if (!occ || occ.clientId === ignoreClientId) {
          return { team, slotIndex };
        }
      }
    }
    return null;
  }
  transferHostIfNeeded() {
    const cur = this.members.get(this.hostId);
    if (cur && cur.connected) return;
    for (const m of this.members.values()) {
      if (m.connected) {
        this.hostId = m.clientId;
        return;
      }
    }
  }
  broadcastRoomState() {
    this.broadcast({
      t: "room_state",
      v: PROTOCOL_VERSION,
      room: this.getRoomStatePayload()
    });
  }
  broadcast(msg) {
    for (const m of this.members.values()) {
      if (m.connected && m.session) {
        m.session.send(msg);
      }
    }
  }
};

// server/RoomManager.ts
var CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var DEFAULT_ONLINE_CONFIG = {
  teamFormat: 3,
  difficulty: "medium",
  pointsPerSet: 15,
  bestOf: 3,
  switchSides: true,
  isPublic: true,
  fillWithBots: true
};
var RoomManager = class {
  rooms = /* @__PURE__ */ new Map();
  clientToRoom = /* @__PURE__ */ new Map();
  onMatchEnded;
  constructor(options) {
    this.onMatchEnded = options?.onMatchEnded;
  }
  generateRoomCode() {
    for (let attempt = 0; attempt < 200; attempt++) {
      let code = "";
      for (let i = 0; i < 5; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `R${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }
  getRoom(code) {
    return this.rooms.get(code.trim().toUpperCase());
  }
  getRoomCount() {
    return this.rooms.size;
  }
  listPublicRooms() {
    const list = [];
    for (const room of this.rooms.values()) {
      if (!room.config.isPublic) continue;
      if (room.getConnectedCount() === 0) continue;
      list.push(room.getPublicSummary());
    }
    list.sort((a, b) => {
      if (a.phase === "lobby" && b.phase !== "lobby") return -1;
      if (a.phase !== "lobby" && b.phase === "lobby") return 1;
      return b.humanCount - a.humanCount;
    });
    return list;
  }
  getRoomForClient(clientId) {
    const code = this.clientToRoom.get(clientId);
    if (!code) return void 0;
    return this.rooms.get(code);
  }
  createRoom(session, config) {
    this.leaveCurrentRoom(session, true);
    const code = this.generateRoomCode();
    const room = new Room(
      code,
      session,
      config,
      (removedClientId, removedCode) => {
        if (this.clientToRoom.get(removedClientId) === removedCode) {
          this.clientToRoom.delete(removedClientId);
        }
      },
      this.onMatchEnded
    );
    this.rooms.set(code, room);
    this.clientToRoom.set(session.clientId, code);
    return room;
  }
  joinRoom(session, rawCode) {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, code: "ROOM_NOT_FOUND", message: `Sala "${code}" n\xE3o encontrada.` };
    }
    if (session.roomCode && session.roomCode !== code) {
      this.leaveCurrentRoom(session, true);
    }
    const res = room.addClient(session);
    if (!res.ok) return res;
    this.clientToRoom.set(session.clientId, code);
    return { ok: true, room, reconnected: res.reconnected };
  }
  quickMatch(session) {
    const prev = this.getRoomForClient(session.clientId);
    if (prev && prev.hasClient(session.clientId)) {
      prev.addClient(session);
      return prev;
    }
    for (const room of this.rooms.values()) {
      if (room.isOpenForQuickMatch()) {
        const joined = this.joinRoom(session, room.code);
        if (joined.ok) return joined.room;
      }
    }
    return this.createRoom(session, { ...DEFAULT_ONLINE_CONFIG, isPublic: true });
  }
  tryReconnect(session) {
    const prevCode = this.clientToRoom.get(session.clientId);
    if (!prevCode) return null;
    const room = this.rooms.get(prevCode);
    if (!room || !room.hasClient(session.clientId)) {
      this.clientToRoom.delete(session.clientId);
      return null;
    }
    const res = room.addClient(session);
    return res.ok ? room : null;
  }
  leaveCurrentRoom(session, intentional) {
    const code = session.roomCode ?? this.clientToRoom.get(session.clientId);
    if (!code) return;
    const room = this.rooms.get(code);
    if (!room) {
      session.roomCode = null;
      this.clientToRoom.delete(session.clientId);
      return;
    }
    room.removeClient(session.clientId, intentional);
  }
  sweep(nowMs = Date.now()) {
    for (const [code, room] of this.rooms) {
      room.sweepExpiredMembers(nowMs);
      if (room.emptySince !== null && room.getConnectedCount() === 0 && nowMs - room.emptySince >= GAME_CONFIG.net.emptyRoomTtlMs) {
        room.dispose();
        this.rooms.delete(code);
      }
    }
  }
  disposeAll() {
    for (const room of this.rooms.values()) {
      room.dispose();
    }
    this.rooms.clear();
    this.clientToRoom.clear();
  }
};

// server/index.ts
var MAX_HTTP_BODY_BYTES = 8192;
var CLIENT_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_HTTP_BODY_BYTES) {
        reject(new Error("PAYLOAD_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}
function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}
async function createGameServer(options) {
  const port = options?.port ?? Number(process.env.PORT ?? GAME_CONFIG.net.defaultServerPort);
  const host = options?.host ?? "0.0.0.0";
  const startedAt = Date.now();
  const dbUrl = options?.disableDb ? null : options?.databaseUrl !== void 0 ? options.databaseUrl : process.env.DATABASE_URL ?? null;
  const db = new DatabaseService(dbUrl);
  if (db.isConfigured()) {
    try {
      await db.init();
      console.log("[VWYF Server] Neon DB (PostgreSQL) conectado e schema verificado.");
    } catch (err) {
      console.error(
        "[VWYF Server] Aviso: falha ao inicializar Neon DB (continuando sem persist\xEAncia):",
        err instanceof Error ? err.message : err
      );
    }
  }
  const roomManager = new RoomManager({
    onMatchEnded: (record) => {
      if (!db.isReady()) return;
      void db.recordOnlineMatch(record).catch((err) => {
        console.error("[VWYF DB] Falha ao salvar partida:", err instanceof Error ? err.message : err);
      });
    }
  });
  const sessions = /* @__PURE__ */ new Set();
  const activeClientIdToSession = /* @__PURE__ */ new Map();
  const sendRoomsListTo = (target) => {
    target.send({
      t: "rooms_list",
      v: PROTOCOL_VERSION,
      rooms: roomManager.listPublicRooms()
    });
  };
  const broadcastPublicRooms = () => {
    const rooms = roomManager.listPublicRooms();
    for (const s of sessions) {
      if (s.authenticated && !s.roomCode) {
        s.send({ t: "rooms_list", v: PROTOCOL_VERSION, rooms });
      }
    }
  };
  const httpServer = http.createServer((req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, PUT, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    const parsedUrl = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    const pathname = parsedUrl.pathname;
    void (async () => {
      if (req.method === "GET" && (pathname === "/health" || pathname === "/health/")) {
        const dbHealth = await db.ping();
        sendJson(res, 200, {
          status: "ok",
          protocolVersion: PROTOCOL_VERSION,
          rooms: roomManager.getRoomCount(),
          clients: sessions.size,
          uptimeSec: Math.round((Date.now() - startedAt) / 1e3),
          database: dbHealth
        });
        return;
      }
      if (pathname.startsWith("/api/profile/")) {
        const clientId = decodeURIComponent(pathname.slice("/api/profile/".length));
        if (!CLIENT_ID_RE.test(clientId)) {
          sendJson(res, 400, { error: "clientId inv\xE1lido." });
          return;
        }
        if (!db.isReady()) {
          sendJson(res, 503, { error: "Banco de dados n\xE3o configurado ou indispon\xEDvel." });
          return;
        }
        if (req.method === "GET") {
          const profile = await db.getPlayerProfile(clientId);
          if (!profile) {
            sendJson(res, 404, { error: "Perfil n\xE3o encontrado." });
            return;
          }
          sendJson(res, 200, { profile });
          return;
        }
        if (req.method === "PUT") {
          let body;
          try {
            body = await readJsonBody(req);
          } catch (err) {
            const msg = err instanceof Error ? err.message : "INVALID_JSON";
            sendJson(res, msg === "PAYLOAD_TOO_LARGE" ? 413 : 400, { error: msg });
            return;
          }
          if (!body || typeof body !== "object") {
            sendJson(res, 400, { error: "Corpo JSON inv\xE1lido." });
            return;
          }
          const payload = body;
          const rawName = typeof payload.name === "string" ? payload.name : "Jogador";
          const profile = await db.upsertPlayerProfile(
            clientId,
            rawName,
            payload.appearance ?? void 0
          );
          sendJson(res, 200, { profile });
          return;
        }
      }
      if (req.method === "GET" && pathname === "/api/leaderboard") {
        const limit = Number(parsedUrl.searchParams.get("limit") ?? 20);
        const leaderboard = db.isReady() ? await db.getLeaderboard(Number.isFinite(limit) ? limit : 20) : [];
        sendJson(res, 200, { databaseReady: db.isReady(), leaderboard });
        return;
      }
      if (req.method === "GET" && pathname === "/api/matches/recent") {
        const limit = Number(parsedUrl.searchParams.get("limit") ?? 20);
        const matches = db.isReady() ? await db.getRecentMatches(Number.isFinite(limit) ? limit : 20) : [];
        sendJson(res, 200, { databaseReady: db.isReady(), matches });
        return;
      }
      sendJson(res, 404, { error: "Not found" });
    })().catch((err) => {
      console.error("[VWYF HTTP] Erro ao processar requisi\xE7\xE3o:", err);
      if (!res.headersSent) {
        sendJson(res, 500, { error: "Internal server error" });
      }
    });
  });
  const wss = new WebSocketServer({
    server: httpServer,
    maxPayload: GAME_CONFIG.net.maxMessageBytes
  });
  const handleMessage = (session, msg) => {
    session.lastActivityAt = Date.now();
    if (msg.t === "ping") {
      session.send({
        t: "pong",
        v: PROTOCOL_VERSION,
        clientTime: msg.clientTime,
        serverTime: Date.now()
      });
      return;
    }
    if (msg.t === "hello") {
      const sanitizedName = sanitizePlayerName(msg.name);
      const oldSession = activeClientIdToSession.get(msg.clientId);
      if (oldSession && oldSession !== session) {
        if (oldSession.ws.terminate) oldSession.ws.terminate();
        else oldSession.ws.close(4e3, "Replaced by new connection");
        sessions.delete(oldSession);
      }
      session.clientId = msg.clientId;
      session.name = sanitizedName;
      session.authenticated = true;
      activeClientIdToSession.set(session.clientId, session);
      session.send({
        t: "welcome",
        v: PROTOCOL_VERSION,
        clientId: session.clientId,
        serverTime: Date.now()
      });
      if (db.isReady()) {
        void db.upsertPlayerProfile(session.clientId, sanitizedName).catch((err) => {
          console.error("[VWYF DB] Falha ao registrar perfil:", err instanceof Error ? err.message : err);
        });
      }
      const restored = roomManager.tryReconnect(session);
      if (!restored) {
        sendRoomsListTo(session);
      }
      return;
    }
    if (!session.authenticated) {
      session.sendError("NOT_AUTHENTICATED", 'Envie "hello" antes de outras mensagens.');
      return;
    }
    switch (msg.t) {
      case "list_rooms": {
        sendRoomsListTo(session);
        break;
      }
      case "create_room": {
        roomManager.createRoom(session, msg.config);
        broadcastPublicRooms();
        break;
      }
      case "join_room": {
        const res = roomManager.joinRoom(session, msg.code);
        if (!res.ok) session.sendError(res.code, res.message);
        else broadcastPublicRooms();
        break;
      }
      case "leave_room": {
        roomManager.leaveCurrentRoom(session, true);
        sendRoomsListTo(session);
        broadcastPublicRooms();
        break;
      }
      case "quick_match": {
        roomManager.quickMatch(session);
        broadcastPublicRooms();
        break;
      }
      case "choose_slot": {
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : void 0;
        if (!room) {
          session.sendError("NOT_IN_ROOM", "Voc\xEA n\xE3o est\xE1 em nenhuma sala.");
          return;
        }
        const res = room.chooseSlot(session.clientId, msg.team, msg.slotIndex);
        if (!res.ok) session.sendError(res.code, res.message);
        break;
      }
      case "set_ready": {
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : void 0;
        if (!room) {
          session.sendError("NOT_IN_ROOM", "Voc\xEA n\xE3o est\xE1 em nenhuma sala.");
          return;
        }
        const res = room.setReady(session.clientId, msg.ready);
        if (!res.ok) session.sendError(res.code, res.message);
        break;
      }
      case "update_room_config": {
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : void 0;
        if (!room) {
          session.sendError("NOT_IN_ROOM", "Voc\xEA n\xE3o est\xE1 em nenhuma sala.");
          return;
        }
        const res = room.updateConfig(session.clientId, msg.config);
        if (!res.ok) session.sendError(res.code, res.message);
        else broadcastPublicRooms();
        break;
      }
      case "start_match": {
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : void 0;
        if (!room) {
          session.sendError("NOT_IN_ROOM", "Voc\xEA n\xE3o est\xE1 em nenhuma sala.");
          return;
        }
        const res = room.startMatch(session.clientId);
        if (!res.ok) session.sendError(res.code, res.message);
        else broadcastPublicRooms();
        break;
      }
      case "input": {
        if (!session.allowInputPacket()) {
          return;
        }
        session.inputQueue.enqueueBatch(msg.inputs);
        break;
      }
      case "chat": {
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : void 0;
        if (!room) return;
        const res = room.handleChat(session, msg.text);
        if (!res.ok) session.sendError(res.code, res.message);
        break;
      }
      case "request_rematch": {
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : void 0;
        if (!room) return;
        const res = room.requestRematch(session.clientId);
        if (!res.ok) session.sendError(res.code, res.message);
        break;
      }
      case "pause_vote": {
        break;
      }
      case "rtc_signal": {
        const room = session.roomCode ? roomManager.getRoom(session.roomCode) : void 0;
        if (!room || !room.hasClient(msg.toClientId)) return;
        const target = activeClientIdToSession.get(msg.toClientId);
        if (target && target.authenticated) {
          target.send({
            t: "rtc_signal",
            v: PROTOCOL_VERSION,
            fromClientId: session.clientId,
            signal: msg.signal
          });
        }
        break;
      }
    }
  };
  wss.on("connection", (ws) => {
    const session = new ClientSession(ws);
    sessions.add(session);
    let lastPingSentAt = 0;
    ws.on("pong", () => {
      session.lastActivityAt = Date.now();
      if (lastPingSentAt > 0) {
        session.rttMs = Math.max(0, Date.now() - lastPingSentAt);
      }
    });
    ws.on("message", (raw) => {
      let buf;
      if (typeof raw === "string") {
        buf = raw;
      } else if (Buffer.isBuffer(raw)) {
        buf = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
      } else if (Array.isArray(raw)) {
        const merged = Buffer.concat(raw);
        buf = new Uint8Array(merged.buffer, merged.byteOffset, merged.byteLength);
      } else {
        buf = new Uint8Array(raw);
      }
      const decoded = decodeMessage(buf);
      if (!decoded) {
        session.sendError("BAD_JSON", "Mensagem inv\xE1lida ou excede 4 KB.");
        return;
      }
      const validated = validateClientMessage(decoded.data);
      if (!validated.ok) {
        session.sendError(validated.code, validated.message);
        if (validated.code === "VERSION_MISMATCH") {
          ws.close(4001, validated.message);
        }
        return;
      }
      handleMessage(session, validated.msg);
    });
    ws.on("close", () => {
      sessions.delete(session);
      if (session.clientId && activeClientIdToSession.get(session.clientId) === session) {
        activeClientIdToSession.delete(session.clientId);
        roomManager.leaveCurrentRoom(session, false);
        broadcastPublicRooms();
      }
    });
    ws.on("error", () => {
    });
    session.markPingSent = () => {
      lastPingSentAt = Date.now();
    };
  });
  const heartbeatTimer = setInterval(() => {
    const now = Date.now();
    for (const s of sessions) {
      if (now - s.lastActivityAt >= GAME_CONFIG.net.heartbeatTimeoutMs) {
        if (s.ws.terminate) s.ws.terminate();
        else s.ws.close(4002, "Heartbeat timeout");
        continue;
      }
      if (s.ws.readyState === 1) {
        s.markPingSent?.();
        try {
          s.ws.ping?.();
        } catch {
        }
      }
    }
    roomManager.sweep(now);
  }, GAME_CONFIG.net.heartbeatIntervalMs);
  return new Promise((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(port, host, () => {
      const addr = httpServer.address();
      const actualPort = typeof addr === "object" && addr ? addr.port : port;
      resolve({
        httpServer,
        wss,
        roomManager,
        db,
        port: actualPort,
        close: () => new Promise((resClose) => {
          clearInterval(heartbeatTimer);
          roomManager.disposeAll();
          for (const s of sessions) {
            try {
              if (s.ws.terminate) s.ws.terminate();
              else s.ws.close(1001, "Server shutting down");
            } catch {
            }
          }
          sessions.clear();
          wss.close(() => {
            httpServer.close(() => {
              void db.close().finally(() => resClose());
            });
          });
        })
      });
    });
  });
}
var isDirectEntry = typeof process !== "undefined" && process.argv[1] && (fileURLToPath(import.meta.url) === process.argv[1] || process.argv[1].endsWith("server/index.ts") || process.argv[1].endsWith("server\\index.ts") || process.argv[1].endsWith("dist-server/index.js") || process.argv[1].endsWith("dist-server\\index.js"));
if (isDirectEntry) {
  createGameServer().then((srv) => {
    console.log(
      `[VWYF Server] WebSocket + HTTP listening on http://localhost:${srv.port} (protocol v${PROTOCOL_VERSION})`
    );
  }).catch((err) => {
    console.error("[VWYF Server] Failed to start:", err);
    process.exit(1);
  });
}
export {
  createGameServer
};
//# sourceMappingURL=index.js.map
