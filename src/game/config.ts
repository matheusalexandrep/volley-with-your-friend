/**
 * Centralized tuning & configuration for Volley With Your Friends.
 * Adjust physics, timing windows, player speeds, court dimensions, and bot parameters here.
 */

export const GAME_CONFIG = {
  /** Fixed simulation tick rate (Hz) */
  tickRate: 60,
  /** Slow-motion multiplier toggled via T key */
  slowMoScale: 0.35,

  /** Court dimensions in meters (Z = 0 is the net) */
  court: {
    halfWidth: 4.5,       // Total width = 9.0 m
    halfLength: 9.0,      // Total length = 18.0 m (9m per side)
    netHeight: 2.43,      // Standard volleyball net height
    netBottomHeight: 1.43,
    netThickness: 0.14,
    postOffset: 0.65,     // Posts sit slightly outside sideline
    antennaHeightAboveNet: 0.8, // Official 80 cm antenna extension above top tape
    antennaRadius: 0.03,
    bleacherWallX: -10.8, // Left-side bleacher/spectator boundary (external object = OUT)
    playableMarginX: 5.8, // Extra sand area players can run into
    playableMarginZ: 6.8, // Generous sand behind baseline for jump-serve run-up & saves
    serveLineZ: 9.35,
    serveZoneExtraX: 1.6, // Lateral extra room beyond sidelines in serve zone
    serveZoneDepth: 4.5,  // Depth behind baseline to take run-up for jump serves
    attackZoneZ: 3.3,     // Distance from net considered front/attack zone
  },

  /** Ball physics */
  ball: {
    radius: 0.24,
    gravity: 12.8,        // Arcade-tuned gravity (m/s^2) for readable arcs
    airDrag: 0.055,       // Mild aerodynamic drag
    groundRestitution: 0.56,
    groundFriction: 0.72,
    netRestitution: 0.32,
    netTopTapeHeight: 0.18,
    netTopBounceUp: 2.6,
    maxSpeed: 36.0,
    minBounceSpeed: 0.4,
    predictionMaxTime: 5.0,
    predictionStepDt: 1 / 60,
  },

  /** Player locomotion & abilities */
  player: {
    radius: 0.45,
    height: 1.85,
    maxSpeed: 7.4,
    acceleration: 44.0,
    deceleration: 38.0,
    airControlFactor: 0.32,
    jumpVelocity: 8.15,
    gravity: 22.0,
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
    netClearanceZ: 0.52,
  },

  /** Touch hitboxes & contextual parameters */
  touch: {
    groundReach: 2.15,
    airReach: 2.55,
    diveReach: 1.35,
    diveForwardOffset: 0.35,
    minHeightGround: 0.05, // Allows low foot / kick saves (any body part legal)
    maxHeightGround: 2.85,
    maxHeightDive: 1.35,   // Lying flat on sand: only low saves, never overhead balls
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
      goodMaxError: 0.84,
    },
    /** Bump / receive tuning */
    bump: {
      idealHeight: 1.05,
      targetY: 2.2,
      flightTimePerfect: 1.38,
      flightTimeGood: 1.28,
      flightTimeBad: 1.05,
      badSpread: 2.3,
      goodSpread: 0.65,
    },
    /** Set tuning (mouse-targeted + variable power bar) */
    set: {
      idealHeight: 1.75,
      targetNetZ: 1.35,
      minNetZ: 0.85,
      maxOwnZ: 7.4,
      chargeRate: 1.35,         // Full bar sweep in ~0.74s
      minPower: 0.08,
      maxPower: 1.0,
      releaseBufferSec: 0.24,   // Generous buffer after releasing right-click
      minFlightTime: 0.68,      // Quick low shoot set (low power)
      maxFlightTime: 2.05,      // High lob set (high power)
      minTargetY: 2.55,         // Fast shoot peak arrival height
      maxTargetY: 4.15,         // High lob arrival height
      minUpwardVy: 5.2,
      maxUpwardVy: 13.8,
      badSpread: 1.5,
      goodSpread: 0.4,
    },
    /** Spike / attack tuning (2-stage Just Volleyball style: Timing -> Slow-Mo + Power Bar) */
    spike: {
      idealHeightOffset: 0.65, // Above player's feet + height
      attackSphereRadius: 2.65,
      attackNetZoneZ: 4.15,     // Near-net distance required for full spike
      spikePerfectWindow: 0.08,     // seconds (±0.08s from ideal contact)
      spikeGoodWindow: 0.15,        // seconds (±0.15s from ideal contact)
      spikeSlowMoDuration: 0.72,    // real seconds during slow-mo power bar (snappy & responsive)
      spikeNoSlowMoDuration: 0.4,   // real seconds when slow-mo is disabled in settings
      spikeSlowMoTimeScale: 0.55,   // smooth slow-down while charging (game stays alive and fluid)
      postSpikeSlowMoDuration: 0.24, // brief real seconds of uniform slowdown right off the hand so everyone reads the spike fairly
      postSpikeSlowMoTimeScale: 0.65,
      spikeSlowMoTransition: 0.08,  // smooth ramp in/out (real seconds)
      spikeMinSpeed: 13.5,          // m/s (~49 km/h)
      spikeMaxSpeed: 29.5,          // m/s (~106 km/h)
      spikeGoldZoneStart: 0.75,
      spikeGoldZoneEnd: 0.90,
      spikeGoldSpeedBonus: 1.12,
      spikeBadDeviation: 2.6,       // random aim deviation on bad timing
      botSpikesTriggerSlowMo: false,
      speedPerfect: 22.5,
      speedGood: 18.8,
      speedBad: 13.5,
      badSpread: 2.5,
      goodSpread: 0.75,
    },
    /** Tip / dink tuning */
    tip: {
      flightTimePerfect: 0.82,
      flightTimeGood: 0.92,
      flightTimeBad: 1.05,
      targetNetZ: 2.1,
    },
  },

  /** Serve mechanics (underhand serve + Levantar/toss with height/location + serve spike) */
  serve: {
    chargeRate: 1.15,        // Full charge in ~0.87s
    minPower: 0.35,
    maxPower: 1.0,
    sweetSpotCenter: 0.78,
    sweetSpotPerfectHalf: 0.11,
    sweetSpotGoodHalf: 0.24,
    underhandFlightBase: 1.55,
    /** Variable serve toss controlled by Levantar (Right Click / K) */
    tossChargeRate: 0.95,    // Full height sweep in ~1.05s
    tossMinHeightLevel: 0.08,
    tossMaxHeightLevel: 1.0,
    tossMinPeakY: 2.85,      // Low quick serve toss peak (meters)
    tossMaxPeakY: 7.35,      // Max red-level toss peak for high-power serve spike (meters)
    tossMinZFromNet: 7.6,    // Closest to net a toss target can be placed (stays strictly on server's side!)
    tossVelocityY: 9.2,
    tossForwardSpeed: 2.6,
    /** Serve Spike power scaling (height + positioning + contact timing) */
    serveSpikeMinSpeed: 15.0,
    serveSpikeMaxSpeed: 30.5,
    jumpServeSpeedPerfect: 24.5,
    jumpServeSpeedGood: 19.5,
    jumpServeSpeedBad: 14.0,
    /** Official 8-second serve clock after referee whistle */
    serveShotClockSec: 8.0,
    serveTimeoutSec: 8.0,
  },

  /** Rules & match defaults */
  rules: {
    maxTouchesPerTeam: 3,
    pointCelebrateDuration: 1.85,
    servePrepDuration: 0.45,
    winByTwo: true,
    defaultTeamSize: 3 as const,
    defaultPointsPerSet: 15 as const,
    defaultBestOf: 3 as const,
    /** Official fault tolerances */
    baselineFootFaultMargin: 0.06,
    firstTouchMultiContactWindowSec: 0.28,
    hardDefenseBallSpeed: 13.5,
    maxCarryContactSec: 0.28,
    carryContactRadius: 0.92,
    assistedTeammateDist: 0.42,
    assistedPostDist: 0.72,
    screeningClusterDist: 1.15,
    screeningSightlineWidth: 1.25,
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
      errorRate: 0.18,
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
      errorRate: 0.08,
    },
    hard: {
      reactionDelaySec: 0.06,
      speedMultiplier: 1.0,
      perfectChance: 0.72,
      goodChance: 0.24,
      aimJitter: 0.4,
      blockChance: 0.84,
      diveChance: 0.78,
      jumpServeChance: 0.72,
      errorRate: 0.025,
    },
  },

  /** Camera tuning (wide elevated court view so own backcourt, corners, net & opponent stay visible) */
  camera: {
    followDistance: 8.8,
    minBackZ: 13.2,
    followHeight: 6.4,
    lookAheadZ: 4.5,
    smoothSpeed: 6.0,
    ballBiasX: 0.22,
    ballBiasY: 0.16,
    fov: 66,
    /** Subtle physical camera micro-juice (non-disorienting, easily tunable) */
    jumpLift: 0.14,
    landingDip: 0.11,
    landingDipDecay: 9.5,
    blockShakeIntensity: 0.19,
    serveShakeIntensity: 0.26,
  },

  /** Procedural athletic character animation & footwork tuning */
  animation: {
    /** Exponential smoothing rates (1/s) per animation family */
    idleBlend: 11.5,
    locomotionBlend: 16.5,
    actionBlend: 24.0,
    airBlend: 18.5,
    recoveryBlend: 15.0,
    yawSmoothRate: 15.0,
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
    hardBrakeAccelThreshold: 14.0,
    hardStartSpeedThreshold: 2.4,
    swingArcDurationSec: 0.22,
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
      sitBench: 0.18,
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
    idleSwitchMaxSec: 11.0,
    /** Match-event thresholds */
    longRallyTouchesTier1: 5,
    longRallyTouchesTier2: 9,
    spectacularSpikeKmh: 76,
    /** Group cheer choreography (Mexican wave & rhythmic claps) */
    waveCooldownSec: 26.0,
    waveChanceOnBigPoint: 0.42,
    waveStepDelaySec: 0.13,
    clapCooldownSec: 18.0,
    clapChanceOnLongRally: 0.55,
    clapCadenceHz: 2.25,
    /** 3-tier camera distance LOD thresholds (meters) */
    lodNearDist: 26.0,
    lodMidDist: 52.0,
    lodMidSkipFrames: 2,
    lodFarSkipFrames: 6,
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
    heartbeatIntervalMs: 5000,
    heartbeatTimeoutMs: 15000,
    clientPingIntervalMs: 2000,
    /** Reconnection backoff & grace windows (ms) */
    reconnectBaseMs: 500,
    reconnectMaxMs: 8000,
    reconnectGraceMs: 60000,
    emptyRoomTtlMs: 60000,
    /** Security & anti-spam limits (16 KB allows WebRTC SDP signaling offers/answers) */
    maxMessageBytes: 16384,
    maxInputsPerSec: 120,
    maxChatPer10Sec: 5,
    maxChatLength: 120,
    maxNameLength: 16,
  },
} as const;

export type GameConfig = typeof GAME_CONFIG;
