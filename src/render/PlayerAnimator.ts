import { GAME_CONFIG } from '../game/config';
import type { CourtSide, MatchPhase, PlayerState, Vec3 } from '../game/types';

/** High-level semantic animation state computed every frame */
export type PlayerAnimState =
  | 'ready_stance'
  | 'locomotion'
  | 'approach'
  | 'jump_air'
  | 'landing_absorb'
  | 'serve_prep'
  | 'serve_toss_release'
  | 'serve_underhand_swing'
  | 'serve_overhand_swing'
  | 'set_charge'
  | 'set_release'
  | 'bump_receive'
  | 'dive_launch'
  | 'dive_slide'
  | 'dive_recover'
  | 'spike_charge'
  | 'spike_swing'
  | 'tip_dink'
  | 'block_jump'
  | 'block_contact'
  | 'celebrate';

/** Match-level context passed from SceneRenderer into PlayerMesh -> PlayerAnimator */
export interface PlayerAnimContext {
  phase: MatchPhase;
  courtSide: CourtSide;
  ballPos: Vec3;
  ballVel: Vec3;
  ballInPlay: boolean;
  isActiveServer: boolean;
  serveCharging: boolean;
  serveCharge: number;
  serveTossCharging: boolean;
  serveTossHeight: number;
  serveAimTarget: Vec3;
  isChargingSpike: boolean;
  spikeChargePower: number;
  spikeChargeGrade: 'perfect' | 'good' | null;
}

/** Euler rotation target (radians) */
export interface Vec3Angles {
  x: number;
  y: number;
  z: number;
}

/** Complete smoothed joint pose output applied directly to PlayerMesh hierarchy */
export interface RigPose {
  bodyY: number;
  bodyPitch: number;
  bodyRoll: number;
  bodyYaw: number;
  upperBody: Vec3Angles;
  head: Vec3Angles;
  /**
   * NOTE on PlayerMesh rig coordinate convention (character faces local +Z):
   * - `leftArm` sits at local x = -0.21 (character's ANATOMICAL RIGHT / dominant hitting arm!)
   * - `rightArm` sits at local x = +0.21 (character's ANATOMICAL LEFT / guide & support arm!)
   * - `leftLeg` sits at local x = -0.106 (anatomical right leg)
   * - `rightLeg` sits at local x = +0.106 (anatomical left leg)
   */
  leftArmShoulder: Vec3Angles;
  leftArmElbow: Vec3Angles;
  rightArmShoulder: Vec3Angles;
  rightArmElbow: Vec3Angles;
  leftLegHip: Vec3Angles;
  leftLegKneeX: number;
  rightLegHip: Vec3Angles;
  rightLegKneeX: number;
}

/** Frame-level visual/VFX cues emitted by the animator (consumed by SceneRenderer & PlayerMesh) */
export interface AnimVisualCues {
  state: PlayerAnimState;
  justJumped: boolean;
  justLanded: boolean;
  landingImpactSpeed: number;
  justStartedSprint: boolean;
  justBrakedHard: boolean;
  isSlidingDive: boolean;
  /** 0..1 intensity of dominant hitting-arm swing arc VFX during spike / jump serve */
  swingArcIntensity: number;
  /** 0..1 progress along the swing arc */
  swingArcProgress: number;
  /** True when executing a back-set or jump-set variation (for debug/telemetry) */
  setVariant: 'front' | 'back' | 'jump';
  /** Current footwork sub-mode during locomotion */
  locomotionMode: 'idle' | 'walk' | 'sprint' | 'strafe' | 'backpedal' | 'brake' | 'approach';
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

function easeInOutQuad(t: number): number {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function makeAngles(x = 0, y = 0, z = 0): Vec3Angles {
  return { x, y, z };
}

function blendAngles(cur: Vec3Angles, tx: number, ty: number, tz: number, alpha: number): void {
  cur.x += (tx - cur.x) * alpha;
  cur.y += (ty - cur.y) * alpha;
  cur.z += (tz - cur.z) * alpha;
}

/**
 * Pure, modular athletic volleyball Animation State Machine & procedural pose solver.
 * Produces fluid, weighty, cancellable animations across locomotion, footwork, serves,
 * sets (front/back/jump), receives/dives, 2-stage spikes/tips, blocks, and ball tracking,
 * while staying 100% synchronized with deterministic 60 Hz physics and multiplayer snapshots.
 */
export class PlayerAnimator {
  public readonly pose: RigPose;
  public currentState: PlayerAnimState = 'ready_stance';

  private idlePhase: number;
  private stridePhase = 0;
  private celebrateTimer = 0;

  // Motion history for acceleration/braking/landing/serve-variant detection
  private prevGrounded = true;
  private prevVelX = 0;
  private prevVelY = 0;
  private prevVelZ = 0;
  private prevSpeed = 0;
  private prevPhase: MatchPhase = 'serve_ready';
  private prevActionTimer = 0;
  private prevAction: PlayerState['lastAction'] = 'none';

  // Transient animation sub-timers (always cancellable — never lock input!)
  private takeoffTimer = 0;
  private landingTimer = 0;
  private landingIntensity = 0;
  private actionDuration = 0.36;
  private serveSwingWasOverhand = false;
  private activeSetVariant: 'front' | 'back' | 'jump' = 'front';
  private swingArcTimer = 0;
  private startCueCooldown = 0;
  private brakeCueCooldown = 0;

  // Smoothed physical cues
  private smoothForwardLean = 0;
  private smoothLateralBank = 0;
  private smoothLookYaw = 0;
  private smoothLookPitch = 0;
  private initializedYaw = false;

  constructor(initialYaw = 0, seedPhase = 0) {
    this.idlePhase = seedPhase;
    this.pose = {
      bodyY: 0,
      bodyPitch: 0,
      bodyRoll: 0,
      bodyYaw: initialYaw,
      upperBody: makeAngles(),
      head: makeAngles(),
      leftArmShoulder: makeAngles(),
      leftArmElbow: makeAngles(),
      rightArmShoulder: makeAngles(),
      rightArmElbow: makeAngles(),
      leftLegHip: makeAngles(),
      leftLegKneeX: 0,
      rightLegHip: makeAngles(),
      rightLegKneeX: 0,
    };
  }

  public triggerCelebration(duration = 1.45): void {
    this.celebrateTimer = Math.max(this.celebrateTimer, duration);
  }

  public step(
    player: PlayerState,
    dt: number,
    ctx?: PlayerAnimContext
  ): AnimVisualCues {
    const cfg = GAME_CONFIG.animation;
    const safeDt = clamp(dt, 0.001, 0.1);
    this.idlePhase += safeDt * 3.2;

    if (!this.initializedYaw) {
      this.pose.bodyYaw = player.facingYaw;
      this.initializedYaw = true;
    }

    if (this.celebrateTimer > 0) {
      this.celebrateTimer = Math.max(0, this.celebrateTimer - safeDt);
    }
    if (this.takeoffTimer > 0) {
      this.takeoffTimer = Math.max(0, this.takeoffTimer - safeDt);
    }
    if (this.landingTimer > 0) {
      this.landingTimer = Math.max(0, this.landingTimer - safeDt);
    }
    if (this.swingArcTimer > 0) {
      this.swingArcTimer = Math.max(0, this.swingArcTimer - safeDt);
    }
    if (this.startCueCooldown > 0) {
      this.startCueCooldown = Math.max(0, this.startCueCooldown - safeDt);
    }
    if (this.brakeCueCooldown > 0) {
      this.brakeCueCooldown = Math.max(0, this.brakeCueCooldown - safeDt);
    }

    // --- 1. Detect Ground Transitions, Acceleration/Braking, & New Action Triggers ---
    const justJumped = this.prevGrounded && !player.isGrounded;
    const justLanded = !this.prevGrounded && player.isGrounded;
    let landingImpactSpeed = 0;

    if (justJumped) {
      this.takeoffTimer = 0.15;
      this.landingTimer = 0;
    }
    if (justLanded) {
      landingImpactSpeed = Math.max(0, -this.prevVelY);
      this.landingIntensity = clamp((landingImpactSpeed - 2.2) / 7.5, 0.28, 1.0);
      this.landingTimer = cfg.landingDurationSec * (0.75 + this.landingIntensity * 0.45);
    }

    // Detect fresh action trigger so we capture exact duration, serve variant, and set variant!
    const freshAction =
      player.actionAnimTimer > 0 &&
      (player.actionAnimTimer > this.prevActionTimer + 0.04 ||
        player.lastAction !== this.prevAction);

    if (freshAction) {
      this.actionDuration = Math.max(0.24, player.actionAnimTimer);

      if (player.lastAction === 'serve_underhand') {
        // Striking a tossed ball from the ground = Standing Overhand / Float Serve!
        this.serveSwingWasOverhand = this.prevPhase === 'serve_toss';
      } else {
        this.serveSwingWasOverhand = false;
      }

      if (player.lastAction === 'spike' || player.lastAction === 'serve_jump') {
        this.swingArcTimer = cfg.swingArcDurationSec;
      }

      if (player.lastAction === 'set') {
        if (!player.isGrounded) {
          this.activeSetVariant = 'jump';
        } else {
          // Check whether setAimTarget sits behind player's facing direction -> Back Set!
          const fwdX = Math.sin(player.facingYaw);
          const fwdZ = Math.cos(player.facingYaw);
          const toAimX = player.setAimTarget.x - player.position.x;
          const toAimZ = player.setAimTarget.z - player.position.z;
          const aimDist = Math.hypot(toAimX, toAimZ);
          const dotFwd = aimDist > 0.45 ? (toAimX * fwdX + toAimZ * fwdZ) / aimDist : 1;
          this.activeSetVariant = dotFwd < -0.22 ? 'back' : 'front';
        }
      }
    }

    // Horizontal kinematics in character's local coordinate frame (+Z forward, -X anatomical right)
    const speed = Math.hypot(player.velocity.x, player.velocity.z);
    const ax = (player.velocity.x - this.prevVelX) / safeDt;
    const az = (player.velocity.z - this.prevVelZ) / safeDt;
    const accelAlongVel =
      speed > 0.35 ? (ax * player.velocity.x + az * player.velocity.z) / speed : 0;

    // Smooth render yaw (prevents snapping across ±π)
    const yawAlpha = 1 - Math.exp(-cfg.yawSmoothRate * safeDt);
    this.pose.bodyYaw += shortestAngleDiff(this.pose.bodyYaw, player.facingYaw) * yawAlpha;

    const fwdX = Math.sin(this.pose.bodyYaw);
    const fwdZ = Math.cos(this.pose.bodyYaw);
    // In local space: +X is anatomical LEFT (`cosYaw, -sinYaw`), -X is anatomical RIGHT
    const localLeftX = Math.cos(this.pose.bodyYaw);
    const localLeftZ = -Math.sin(this.pose.bodyYaw);

    const localFwdVel = player.velocity.x * fwdX + player.velocity.z * fwdZ;
    const localLeftVel = player.velocity.x * localLeftX + player.velocity.z * localLeftZ;
    const localFwdAccel = ax * fwdX + az * fwdZ;
    const localLeftAccel = ax * localLeftX + az * localLeftZ;

    // Detect footwork VFX triggers (hard start burst or sharp braking cut — independent cooldowns!)
    let justStartedSprint = false;
    let justBrakedHard = false;
    if (player.isGrounded && player.diveTimer <= 0) {
      if (this.startCueCooldown <= 0 && this.prevSpeed < 1.1 && speed >= cfg.hardStartSpeedThreshold) {
        justStartedSprint = true;
        this.startCueCooldown = 0.24;
      } else if (
        this.brakeCueCooldown <= 0 &&
        this.prevSpeed > 3.6 &&
        accelAlongVel < -cfg.hardBrakeAccelThreshold
      ) {
        justBrakedHard = true;
        this.brakeCueCooldown = 0.22;
      }
    }

    // Smooth lean signals (forward acceleration/sprint pitch + lateral banking)
    const maxSpd = GAME_CONFIG.player.maxSpeed;
    const speedRatio = clamp(speed / maxSpd, 0, 1);
    const rawBrake =
      player.isGrounded && speed > 1.2 && accelAlongVel < -6.0
        ? clamp((-accelAlongVel - 6.0) / 28.0, 0, 1)
        : 0;
    const desiredFwdLean = player.isGrounded
      ? clamp(
          (localFwdVel / maxSpd) * cfg.sprintPitchMax +
            clamp(localFwdAccel / 45.0, -0.14, 0.14) -
            rawBrake * cfg.brakePitchMax * Math.sign(localFwdVel || 1),
          -cfg.brakePitchMax,
          cfg.sprintPitchMax
        )
      : 0;
    // Note: bodyRoll < 0 tilts toward +X local (anatomical left), > 0 tilts toward -X local (anatomical right)
    const desiredLatBank = player.isGrounded
      ? clamp(
          (-localLeftVel / maxSpd) * cfg.lateralBankMax * 0.72 +
            clamp(-localLeftAccel / 52.0, -0.09, 0.09),
          -cfg.lateralBankMax,
          cfg.lateralBankMax
        )
      : 0;
    const leanAlpha = 1 - Math.exp(-12 * safeDt);
    this.smoothForwardLean += (desiredFwdLean - this.smoothForwardLean) * leanAlpha;
    this.smoothLateralBank += (desiredLatBank - this.smoothLateralBank) * leanAlpha;

    // --- 2. Resolve Active Animation State & Compute Target Joint Angles ---
    let targetBodyY = player.position.y;
    let targetBodyPitch = 0;
    let targetBodyRoll = 0;
    let uX = 0, uY = 0, uZ = 0;
    let hX = 0, hY = 0;
    // Left arm = anatomical RIGHT (dominant hitting arm, local -X)
    let laSX = 0, laSY = 0, laSZ = 0;
    let laEX = 0, laEY = 0, laEZ = 0;
    // Right arm = anatomical LEFT (guide / support arm, local +X)
    let raSX = 0, raSY = 0, raSZ = 0;
    let raEX = 0, raEY = 0, raEZ = 0;
    // Legs (leftLeg = local -X / anatomical right, rightLeg = local +X / anatomical left)
    let llHX = 0, llHZ = 0, rlHX = 0, rlHZ = 0;
    let llKX = 0, rlKX = 0;
    let blendSpeed: number = cfg.locomotionBlend;
    let lookWeight = 0.85;
    let locomotionMode: AnimVisualCues['locomotionMode'] = 'idle';

    const courtSide: CourtSide = ctx?.courtSide ?? (player.team === 'A' ? 1 : -1);
    const isServerNow = Boolean(ctx?.isActiveServer);
    const isServeReady = Boolean(ctx && ctx.phase === 'serve_ready' && isServerNow);
    const isServeToss = Boolean(ctx && ctx.phase === 'serve_toss' && isServerNow);
    const isChargingSpike = Boolean(ctx?.isChargingSpike);
    const nearNet = Math.abs(player.position.z) <= 2.35;
    const movingTowardNet = -player.velocity.z * courtSide > 1.8;

    // Priority 1: Defensive Dive (Launch -> Slide/Reach -> Athletic Push-Up Recovery)
    if (player.diveTimer > 0 || player.diveRecoveryTimer > 0) {
      const diveDur = GAME_CONFIG.player.diveDuration;
      const recDur = GAME_CONFIG.player.diveRecovery;
      lookWeight = 0.35;

      if (player.diveTimer > 0) {
        const p = clamp(1 - player.diveTimer / diveDur, 0, 1);
        blendSpeed = cfg.actionBlend + 4;
        if (p < 0.42) {
          // Stage 1: Explosive low horizontal dive launch!
          this.currentState = 'dive_launch';
          const launchT = easeOutCubic(p / 0.42);
          targetBodyPitch = lerp(0.55, 1.38, launchT);
          targetBodyY = lerp(0.18, 0.44, Math.sin(launchT * Math.PI * 0.72));
          uX = -0.18;
          hX = -0.78;
          // Outstretched superman reach forward!
          laSX = -2.82; laSZ = 0.14; laEX = -0.12;
          raSX = -2.68; raSZ = -0.16; raEX = -0.16;
          llHX = 0.36; rlHX = 0.18;
          llKX = 0.28; rlKX = 0.42;
        } else {
          // Stage 2: Skimming sand slide with full arm extension & slight shoulder roll
          this.currentState = 'dive_slide';
          const slideT = (p - 0.42) / 0.58;
          targetBodyPitch = lerp(1.38, 1.44, slideT);
          targetBodyRoll = Math.sin(slideT * Math.PI) * 0.22;
          targetBodyY = lerp(0.32, 0.24, slideT);
          uX = -0.22;
          uY = Math.sin(slideT * Math.PI) * 0.18;
          hX = -0.88;
          laSX = -2.72 + slideT * 0.35; laSZ = 0.22; laEX = -0.15;
          raSX = -2.55 + slideT * 0.3; raSZ = -0.22; raEX = -0.2;
          llHX = 0.28; rlHX = 0.12;
          llKX = 0.48 + slideT * 0.24; rlKX = 0.32 + slideT * 0.2;
        }
      } else {
        // Stage 3: Fast athletic push-up & knee-tuck recovery back to ready stance!
        this.currentState = 'dive_recover';
        blendSpeed = cfg.recoveryBlend + 5;
        const r = clamp(1 - player.diveRecoveryTimer / recDur, 0, 1);
        if (r < 0.48) {
          // Hands plant on sand, pushing chest up while tucking one knee under
          const pushT = easeInOutQuad(r / 0.48);
          targetBodyPitch = lerp(1.35, 0.62, pushT);
          targetBodyRoll = lerp(0.18, 0, pushT);
          targetBodyY = lerp(0.24, 0.08, pushT);
          uX = lerp(-0.15, 0.28, pushT);
          hX = lerp(-0.72, -0.35, pushT);
          laSX = lerp(-2.2, -1.05, pushT); laSZ = -0.24; laEX = lerp(-0.95, -0.45, pushT);
          raSX = lerp(-2.1, -1.05, pushT); raSZ = 0.24; raEX = lerp(-0.95, -0.45, pushT);
          llHX = lerp(0.15, -0.78, pushT); llKX = lerp(0.65, 1.35, pushT);
          rlHX = lerp(0.22, -0.25, pushT); rlKX = lerp(0.42, 0.72, pushT);
        } else {
          // Spring cleanly upright into low ready stance
          const standT = easeOutCubic((r - 0.48) / 0.52);
          targetBodyPitch = lerp(0.62, 0, standT);
          targetBodyY = lerp(0.06, -cfg.readyHipDrop, standT);
          uX = lerp(0.32, cfg.readyTorsoLean, standT);
          hX = lerp(-0.32, -0.12, standT);
          laSX = lerp(-0.95, -0.42, standT); laSZ = -0.18; laEX = lerp(-0.55, -0.82, standT);
          raSX = lerp(-0.95, -0.42, standT); raSZ = 0.18; raEX = lerp(-0.55, -0.82, standT);
          llHX = lerp(-0.72, cfg.readyHipFlex, standT); llHZ = -0.07;
          rlHX = lerp(-0.3, cfg.readyHipFlex, standT); rlHZ = 0.07;
          llKX = lerp(1.22, cfg.readyKneeBend, standT);
          rlKX = lerp(0.75, cfg.readyKneeBend, standT);
        }
      }
    }
    // Priority 2: Midair 2-Stage Spike Charge (Bow-and-Arrow Coil — NEVER swings before release!)
    else if (isChargingSpike) {
      this.currentState = 'spike_charge';
      blendSpeed = cfg.actionBlend + 2;
      lookWeight = 0.55;
      const pwr = clamp(ctx?.spikeChargePower ?? 0.2, 0, 1);
      // Coils tighter & arches deeper as power bar rises 0% -> 100%!
      const coil = 0.55 + pwr * 0.45;
      uX = -0.24 - coil * 0.16; // Athletic backward thoracic arch
      uY = -0.42 - coil * 0.22; // Opens dominant right shoulder (-X) back!
      uZ = -0.08 - coil * 0.08;
      hX = -0.34;
      hY = 0.36; // Head stays locked forward onto the ball while chest coils open

      // Dominant hitting arm (leftArm at local -X): cocked high behind ear ("bowstring drawn")!
      laSX = -2.42 - coil * 0.32;
      laSY = -0.25;
      laSZ = -0.58 - coil * 0.22;
      laEX = -1.45 - coil * 0.22;
      laEZ = 0.16;

      // Guide left arm (rightArm at local +X): pointing high toward the ball!
      raSX = -2.35 + pwr * 0.15;
      raSY = 0.18;
      raSZ = 0.22;
      raEX = -0.32;

      // Dynamic aerial leg tuck (classic midair volleyball scorpion arch!)
      llHX = 0.26 + coil * 0.16;
      rlHX = 0.12 + coil * 0.14;
      llKX = 0.92 + coil * 0.22;
      rlKX = 0.78 + coil * 0.2;
    }
    // Priority 3: Block Contact Recoil (prioritized over static isBlocking so roof blocks visibly pop!)
    else if (player.lastAction === 'block' && player.actionAnimTimer > 0) {
      this.currentState = 'block_contact';
      blendSpeed = cfg.actionBlend + 6;
      lookWeight = 0.4;
      const p = clamp(1 - player.actionAnimTimer / Math.max(0.25, this.actionDuration), 0, 1);
      // Crisp over-net wrist/shoulder press followed by controlled rebound
      const press = Math.sin(clamp(p / 0.45, 0, 1) * Math.PI);
      uX = 0.14 + press * 0.2;
      hX = -0.26 + press * 0.08;
      laSX = -2.92 + press * 0.38; laSZ = 0.08; laEX = -0.08 - press * 0.2;
      raSX = -2.92 + press * 0.38; raSZ = -0.08; raEX = -0.08 - press * 0.2;
      llHX = -0.14 + press * 0.18; llHZ = -0.06;
      rlHX = -0.1 + press * 0.14; rlHZ = 0.06;
      llKX = 0.26 + press * 0.14;
      rlKX = 0.22 + press * 0.14;
    }
    // Priority 4: Active Vertical Block Reach near Net
    else if (player.isBlocking) {
      this.currentState = 'block_jump';
      blendSpeed = cfg.actionBlend;
      lookWeight = 0.45;
      const peakFactor = clamp(1 - Math.abs(player.velocity.y) / 6.5, 0, 1);
      // Strong pike + hands aggressively pressed slightly forward over net tape!
      uX = 0.08 + peakFactor * 0.1;
      hX = -0.28;
      laSX = -3.02 + peakFactor * 0.14; laSZ = 0.06; laEX = -0.06;
      raSX = -3.02 + peakFactor * 0.14; raSZ = -0.06; raEX = -0.06;
      llHX = -0.12; llHZ = -0.06;
      rlHX = -0.12; rlHZ = 0.06;
      llKX = 0.24 - peakFactor * 0.08;
      rlKX = 0.24 - peakFactor * 0.08;
    }
    // Priority 5: Contextual Action Animations (Spike Whip, Tip, Set, Serve Toss/Swing, Bump)
    else if (player.actionAnimTimer > 0) {
      blendSpeed = cfg.actionBlend + 4;
      const p = clamp(1 - player.actionAnimTimer / Math.max(0.24, this.actionDuration), 0, 1);

      if (player.lastAction === 'spike' || player.lastAction === 'serve_jump') {
        this.currentState = 'spike_swing';
        lookWeight = 0.35;

        if (p < 0.24) {
          // Whip Initiation: rapid torso uncoil + elbow leading high forward + guide arm pulling down!
          const t = easeInOutQuad(p / 0.24);
          uX = lerp(-0.36, 0.08, t);
          uY = lerp(-0.56, 0.14, t);
          uZ = lerp(-0.14, 0.1, t);
          hX = -0.22;
          hY = lerp(0.32, -0.08, t);

          laSX = lerp(-2.68, -2.18, t);
          laSZ = lerp(-0.68, -0.18, t);
          laEX = lerp(-1.55, -0.58, t);

          raSX = lerp(-2.25, -0.85, t); // Guide arm pulls down fast for rotational torque!
          raSZ = lerp(0.22, 0.34, t);
          raEX = lerp(-0.35, -1.25, t);

          llHX = lerp(0.34, -0.26, t); rlHX = lerp(0.22, -0.16, t);
          llKX = lerp(1.05, 0.45, t); rlKX = lerp(0.88, 0.4, t);
        } else if (p < 0.56) {
          // Explosive Contact & Snap: full arm extension whipping down through ball + pike snap!
          const t = easeOutCubic((p - 0.24) / 0.32);
          uX = lerp(0.08, 0.34, t);
          uY = lerp(0.14, 0.48, t);
          uZ = lerp(0.1, 0.12, t);
          hX = lerp(-0.22, -0.08, t);
          hY = lerp(-0.08, -0.26, t);

          laSX = lerp(-2.18, -0.55, t);
          laSZ = lerp(-0.18, 0.28, t); // Follows naturally across chest
          laEX = lerp(-0.58, -0.12, t);

          raSX = lerp(-0.85, 0.15, t);
          raSZ = 0.32;
          raEX = -1.15;

          llHX = lerp(-0.26, -0.08, t); rlHX = lerp(-0.16, -0.04, t);
          llKX = lerp(0.45, 0.32, t); rlKX = lerp(0.4, 0.28, t);
        } else {
          // Follow-Through & Cushioned Landing Preparation
          const t = easeInOutQuad((p - 0.56) / 0.44);
          uX = lerp(0.34, 0.14, t);
          uY = lerp(0.48, 0.08, t);
          uZ = lerp(0.12, 0, t);
          hX = -0.1;
          hY = lerp(-0.26, 0, t);

          laSX = lerp(-0.55, -0.35, t);
          laSZ = lerp(0.28, -0.12, t);
          laEX = lerp(-0.12, -0.68, t);

          raSX = lerp(0.15, -0.32, t);
          raSZ = lerp(0.32, 0.16, t);
          raEX = lerp(-1.15, -0.68, t);

          llHX = lerp(-0.08, -0.22, t); rlHX = lerp(-0.04, -0.18, t);
          llKX = lerp(0.32, 0.48, t); rlKX = lerp(0.28, 0.44, t);
        }
      } else if (player.lastAction === 'tip') {
        // Dedicated 1-handed soft fingertip dink over the block!
        this.currentState = 'tip_dink';
        lookWeight = 0.5;
        const reach = Math.sin(clamp(p / 0.65, 0, 1) * Math.PI * 0.85);
        uX = -0.08 + p * 0.14;
        uY = -0.2 + p * 0.32;
        uZ = 0.08;
        hX = -0.34;
        // Dominant right arm reaches delicately high & forward with open soft elbow
        laSX = lerp(-2.65, -2.05, p) - reach * 0.28;
        laSZ = -0.08;
        laEX = lerp(-0.52, -0.14, reach);
        // Guide arm stays low for midair balance
        raSX = -0.82; raSZ = 0.34; raEX = -0.92;
        llHX = -0.18; rlHX = 0.1;
        llKX = 0.55; rlKX = 0.42;
      } else if (player.lastAction === 'set' && isServeToss) {
        // Synchronized One-Hand Serve Toss Release!
        this.currentState = 'serve_toss_release';
        lookWeight = 0.7;
        const lift = easeOutCubic(clamp(p / 0.52, 0, 1));
        const settle = smoothstep(0.52, 1.0, p);
        targetBodyY = player.position.y + lerp(-0.08, 0.02, lift) * (1 - settle);
        uX = lerp(0.16, -0.08, lift) * (1 - settle) + 0.08 * settle;
        hX = lerp(-0.18, -0.46, lift);
        // Dominant tossing hand (leftArm at local -X, where the ball starts!) sweeps smoothly up!
        laSX = lerp(-0.62, -2.28, lift) + settle * 0.85;
        laSZ = lerp(0.06, -0.1, lift);
        laEX = lerp(-0.55, -0.12, lift) - settle * 0.35;
        // Opposite arm balances gently back-ready for approach
        raSX = lerp(-0.35, 0.22, lift);
        raSZ = 0.2;
        raEX = -0.58;
        llHX = lerp(-0.36, -0.08, lift); rlHX = lerp(0.16, -0.12, lift);
        llKX = lerp(0.58, 0.16, lift); rlKX = lerp(0.32, 0.22, lift);
      } else if (player.lastAction === 'set') {
        // Coordinated Overhead Set: knee/hip load -> diamond above forehead -> full smooth upward extension!
        this.currentState = 'set_release';
        lookWeight = 0.55;
        const isBack = this.activeSetVariant === 'back';
        const isJump = this.activeSetVariant === 'jump' || !player.isGrounded;
        const ext = easeOutCubic(clamp(p / 0.5, 0, 1));
        const relax = smoothstep(0.62, 1.0, p);

        if (!isJump) {
          targetBodyY = player.position.y + lerp(-0.1, 0.03, ext) * (1 - relax);
        }
        // Back-set arches gracefully backward; front/jump-set extends tall upward!
        uX = (isBack ? lerp(-0.08, -0.34, ext) : lerp(0.12, -0.12, ext)) * (1 - relax) + cfg.readyTorsoLean * relax;
        hX = (isBack ? lerp(-0.36, -0.58, ext) : lerp(-0.32, -0.44, ext)) * (1 - relax * 0.65);

        const armOverhead = isBack ? lerp(-2.35, -3.22, ext) : lerp(-2.12, -2.76, ext);
        const elbowOpen = lerp(-1.12, -0.18, ext);
        laSX = lerp(armOverhead, -0.55, relax);
        laSZ = lerp(-0.32, -0.14, ext);
        laEX = lerp(elbowOpen, -0.72, relax);
        laEZ = lerp(0.28, 0.08, ext);

        raSX = lerp(armOverhead, -0.55, relax);
        raSZ = lerp(0.32, 0.14, ext);
        raEX = lerp(elbowOpen, -0.72, relax);
        raEZ = lerp(-0.28, -0.08, ext);

        if (isJump) {
          llHX = -0.18; rlHX = -0.06;
          llKX = 0.54; rlKX = 0.44;
        } else {
          llHX = lerp(-0.42, -0.06, ext) * (1 - relax) + cfg.readyHipFlex * relax;
          rlHX = lerp(-0.38, -0.06, ext) * (1 - relax) + cfg.readyHipFlex * relax;
          llHZ = -0.07; rlHZ = 0.07;
          llKX = lerp(0.74, 0.12, ext) * (1 - relax) + cfg.readyKneeBend * relax;
          rlKX = lerp(0.7, 0.12, ext) * (1 - relax) + cfg.readyKneeBend * relax;
        }
      } else if (player.lastAction === 'serve_underhand') {
        if (this.serveSwingWasOverhand) {
          // Standing Overhand / Float Serve (grounded strike after tossing ball!)
          this.currentState = 'serve_overhand_swing';
          lookWeight = 0.45;
          const strike = easeOutCubic(clamp(p / 0.46, 0, 1));
          const follow = smoothstep(0.46, 1.0, p);
          uX = lerp(-0.18, 0.22, strike) * (1 - follow * 0.45);
          uY = lerp(-0.44, 0.36, strike) * (1 - follow * 0.55);
          hX = lerp(-0.36, -0.12, strike);

          // Crisp flat-palm float serve drive (shorter follow-through than topspin spike!)
          laSX = lerp(-2.55, -1.18, strike) + follow * 0.45;
          laSZ = lerp(-0.42, 0.08, strike);
          laEX = lerp(-1.25, -0.16, strike) - follow * 0.32;

          raSX = lerp(-1.85, -0.22, strike);
          raSZ = 0.22;
          raEX = -0.68;

          // Step-in weight transfer (back leg pushes forward)
          llHX = lerp(0.24, -0.28, strike); rlHX = lerp(-0.32, 0.12, strike);
          llKX = lerp(0.32, 0.44, strike); rlKX = lerp(0.46, 0.24, strike);
        } else {
          // Classic Underhand Serve: low pendulum drive -> tall balanced follow-through + step-in
          this.currentState = 'serve_underhand_swing';
          lookWeight = 0.55;
          const swingT = easeOutCubic(clamp(p / 0.48, 0, 1));
          const recT = smoothstep(0.54, 1.0, p);
          targetBodyY = player.position.y + lerp(-0.07, 0.01, swingT) * (1 - recT);
          uX = lerp(0.32, 0.08, swingT) * (1 - recT) + cfg.readyTorsoLean * recT;
          uY = lerp(-0.34, 0.36, swingT) * (1 - recT);
          hX = lerp(-0.22, -0.18, swingT);

          // Dominant arm (leftArm, local -X) swings cleanly from back-low to high-front follow-through!
          laSX = lerp(0.76, -1.78, swingT) * (1 - recT) + -0.4 * recT;
          laSZ = lerp(-0.14, 0.16, swingT);
          laEX = lerp(-0.18, -0.32, swingT);

          // Support hand releases the ball cleanly to the side
          raSX = lerp(-0.92, -0.35, swingT);
          raSZ = lerp(-0.22, 0.26, swingT);
          raEX = -0.52;

          llHX = lerp(0.28, -0.32, swingT); rlHX = lerp(-0.34, 0.12, swingT);
          llKX = lerp(0.42, 0.38, swingT); rlKX = lerp(0.56, 0.24, swingT);
        }
      } else {
        // Low Athletic Forearm Pass / Manchete: angled platform + impact cushion + smooth leg lift!
        this.currentState = 'bump_receive';
        lookWeight = 0.65;
        // Cushion dip on first 30%, smooth leg-driven platform lift 30%->68%, recovery 68%->100%
        const cushion = Math.sin(clamp(p / 0.34, 0, 1) * Math.PI);
        const lift = smoothstep(0.18, 0.65, p);
        const rec = smoothstep(0.66, 1.0, p);

        // Compute subtle shoulder/platform tilt toward ball's outgoing pass direction
        let passTiltY = 0;
        let passTiltZ = 0;
        if (ctx && Math.hypot(ctx.ballVel.x, ctx.ballVel.z) > 0.5) {
          const passLeft = ctx.ballVel.x * localLeftX + ctx.ballVel.z * localLeftZ;
          passTiltY = clamp(passLeft * 0.045, -0.26, 0.26);
          passTiltZ = clamp(-passLeft * 0.028, -0.16, 0.16);
        }

        targetBodyY = player.position.y - 0.11 * (1 - rec) - cushion * 0.055 + lift * 0.065 * (1 - rec);
        uX = (0.36 + cushion * 0.09 - lift * 0.14) * (1 - rec) + cfg.readyTorsoLean * rec;
        uY = passTiltY * (1 - rec);
        uZ = passTiltZ * (1 - rec);
        hX = -0.28 * (1 - rec) + -0.12 * rec;

        // Joined straight forearms forming a true volleyball passing platform!
        const armPitch = lerp(-0.88 - cushion * 0.12, -1.28, lift);
        laSX = lerp(armPitch, -0.44, rec);
        laSZ = lerp(0.36, -0.16, rec); // Pulls inward toward centerline (+X)
        laEX = lerp(-0.1, -0.78, rec); // Nearly locked straight elbows during platform!

        raSX = lerp(armPitch, -0.44, rec);
        raSZ = lerp(-0.36, 0.16, rec); // Pulls inward toward centerline (-X)
        raEX = lerp(-0.1, -0.78, rec);

        // Wide athletic squat legs driving smoothly upward
        llHX = lerp(-0.46 - cushion * 0.12, -0.22, lift) * (1 - rec) + cfg.readyHipFlex * rec;
        rlHX = lerp(-0.42 - cushion * 0.12, -0.22, lift) * (1 - rec) + cfg.readyHipFlex * rec;
        llHZ = -0.1; rlHZ = 0.1;
        llKX = lerp(0.84 + cushion * 0.18, 0.42, lift) * (1 - rec) + cfg.readyKneeBend * rec;
        rlKX = lerp(0.78 + cushion * 0.18, 0.42, lift) * (1 - rec) + cfg.readyKneeBend * rec;
      }
    }
    // Priority 6: Active Overhead Set Charge (Player holding Clique Direito / K on ground!)
    else if (player.setCharging && player.isGrounded) {
      this.currentState = 'set_charge';
      blendSpeed = cfg.actionBlend - 4;
      lookWeight = 0.72;
      const c = clamp(player.setCharge, 0, 1);

      // Deepens athletic base smoothly as charge rises; hands cupped right above forehead!
      targetBodyY = player.position.y - (0.065 + c * 0.07);
      uX = 0.1 - c * 0.12;
      hX = -0.34 - c * 0.08;

      // Subtle foot-adjustment step if player is repositioning under the ball while charging
      const adjSwing = speed > 0.2 ? Math.sin((this.stridePhase += safeDt * speed * 3.1)) * 0.24 : 0;

      laSX = -1.96 - c * 0.26;
      laSZ = -0.42;
      laEX = -1.24 + c * 0.14;
      laEZ = 0.34;

      raSX = -1.96 - c * 0.26;
      raSZ = 0.42;
      raEX = -1.24 + c * 0.14;
      raEZ = -0.34;

      llHX = -0.34 - c * 0.14 + adjSwing; llHZ = -0.09;
      rlHX = -0.34 - c * 0.14 - adjSwing; rlHZ = 0.09;
      llKX = 0.62 + c * 0.24;
      rlKX = 0.62 + c * 0.24;
    }
    // Priority 7: Serve Preparation Stances (Holding Ball / Underhand Charge / Toss Height Charge)
    else if (isServeReady && player.isGrounded) {
      this.currentState = 'serve_prep';
      blendSpeed = cfg.locomotionBlend;
      lookWeight = 0.65;
      const breath = Math.sin(this.idlePhase * 0.85) * 0.01;
      const moveStep = speed > 0.25 ? Math.sin((this.stridePhase += safeDt * speed * 2.5)) * 0.32 : 0;

      if (ctx?.serveCharging) {
        // Underhand serve wind-up: dominant arm pulls back smoothly with serveCharge!
        const ch = clamp(ctx.serveCharge, 0, 1);
        targetBodyY = player.position.y - (0.045 + ch * 0.06);
        uX = 0.2 + ch * 0.14;
        uY = -0.14 - ch * 0.26;
        hX = -0.16;

        // Dominant right arm (leftArm, local -X) coils back for pendulum swing
        laSX = 0.18 + ch * 0.72;
        laSZ = -0.16;
        laEX = -0.22 - ch * 0.12;

        // Guide left arm (rightArm, local +X) cradles ball cleanly in front
        raSX = -0.84;
        raSZ = -0.26;
        raEX = -0.44;

        llHX = 0.16 + ch * 0.12 + moveStep; llHZ = -0.06;
        rlHX = -0.28 - ch * 0.1 - moveStep; rlHZ = 0.06;
        llKX = 0.34 + ch * 0.16;
        rlKX = 0.46 + ch * 0.18;
      } else if (ctx?.serveTossCharging) {
        // Vertical serve toss preparation: dips lower & coils tossing arm as height rises 0..1!
        const hLvl = clamp(ctx.serveTossHeight, 0, 1);
        targetBodyY = player.position.y - (0.04 + hLvl * 0.085);
        uX = 0.14 + hLvl * 0.1;
        uY = -0.08 - hLvl * 0.1;
        hX = -0.22 - hLvl * 0.14;

        // Tossing hand (leftArm, local -X) lowers into an elastic upward scoop synced to ball height
        laSX = -0.78 + hLvl * 0.38;
        laSZ = -0.04;
        laEX = -0.58 - hLvl * 0.18;

        raSX = -0.52;
        raSZ = 0.16;
        raEX = -0.68;

        llHX = -0.24 - hLvl * 0.14 + moveStep; llHZ = -0.07;
        rlHX = -0.12 - hLvl * 0.1 - moveStep; rlHZ = 0.07;
        llKX = 0.44 + hLvl * 0.26;
        rlKX = 0.36 + hLvl * 0.22;
      } else {
        // Athletic Serve Ready: holding ball poised in front, staggered serve footwork
        targetBodyY = player.position.y - 0.03 + breath;
        uX = 0.11 + breath * 0.5;
        uY = -0.08;
        hX = -0.1;

        // Dominant hand cradles ball gently at local (-0.28, 1.18, +0.44), guide hand steadies it
        laSX = -0.78 + breath * 2.0;
        laSZ = 0.04;
        laEX = -0.68;

        raSX = -0.72 + breath * 2.0;
        raSZ = -0.24;
        raEX = -0.64;

        llHX = 0.1 + moveStep; llHZ = -0.06;
        rlHX = -0.22 - moveStep; rlHZ = 0.06;
        llKX = 0.26 + Math.abs(moveStep) * 0.35;
        rlKX = 0.34 + Math.abs(moveStep) * 0.35;
      }
    }
    // Priority 8: Mid-Air Athletic Jump (Takeoff Burst -> Archer Apex Prep -> Landing Descent Prep)
    else if (!player.isGrounded) {
      this.currentState = 'jump_air';
      blendSpeed = cfg.airBlend;
      lookWeight = 0.72;
      const rising = player.velocity.y > 0.9;
      const nearApex = Math.abs(player.velocity.y) <= 2.4;
      const attackingContext = nearNet || isServeToss || (ctx?.ballInPlay && ctx.ballPos.y > 1.85);

      if (this.takeoffTimer > 0) {
        // Explosive takeoff extension & upward double-arm swing!
        const tk = easeOutCubic(1 - this.takeoffTimer / 0.15);
        uX = lerp(0.18, -0.1, tk);
        hX = -0.24;
        laSX = lerp(0.45, -2.35, tk); laSZ = -0.2; laEX = lerp(-0.35, -0.52, tk);
        raSX = lerp(0.45, -2.15, tk); raSZ = 0.2; raEX = lerp(-0.35, -0.45, tk);
        llHX = lerp(-0.1, 0.14, tk); rlHX = lerp(-0.1, 0.08, tk);
        llKX = lerp(0.12, 0.52, tk); rlKX = lerp(0.12, 0.42, tk);
      } else if ((rising || nearApex) && attackingContext) {
        // Athletic midair spike-ready archer prep (dominant arm drawing up-back, guide arm tracking ball!)
        uX = -0.16;
        uY = -0.28;
        hX = -0.24;
        laSX = -2.42; laSZ = -0.38; laEX = -1.18;
        raSX = -2.12; raSZ = 0.18; raEX = -0.36;
        llHX = 0.18; rlHX = 0.08;
        llKX = 0.82; rlKX = 0.68;
      } else {
        // Controlled aerial descent — legs opening forward anticipating cushioned landing!
        const fallT = clamp(-player.velocity.y / 7.5, 0, 1);
        uX = lerp(-0.08, 0.1, fallT);
        hX = -0.14;
        laSX = lerp(-1.85, -0.75, fallT); laSZ = -0.26; laEX = -0.58;
        raSX = lerp(-1.75, -0.75, fallT); raSZ = 0.26; raEX = -0.58;
        llHX = lerp(0.08, -0.24, fallT); llHZ = -0.06;
        rlHX = lerp(0.04, -0.18, fallT); rlHZ = 0.06;
        llKX = lerp(0.55, 0.34, fallT);
        rlKX = lerp(0.48, 0.3, fallT);
      }
    }
    // Priority 9: Victory Point Celebration (cancellable immediately if moving)
    else if (this.celebrateTimer > 0 && speed < 1.2) {
      this.currentState = 'celebrate';
      blendSpeed = cfg.locomotionBlend;
      lookWeight = 0.25;
      const hop = Math.abs(Math.sin(this.idlePhase * 2.6));
      targetBodyY = player.position.y + hop * 0.22;
      uX = -0.06;
      uZ = Math.sin(this.idlePhase * 2.6) * 0.09;
      hX = -0.22;
      hY = Math.sin(this.idlePhase * 1.3) * 0.18;
      laSX = -2.72 + Math.sin(this.idlePhase * 2.6) * 0.3; laSZ = -0.34; laEX = -0.32;
      raSX = -2.72 - Math.sin(this.idlePhase * 2.6) * 0.3; raSZ = 0.34; raEX = -0.32;
      llHX = -0.18 * hop; rlHX = -0.18 * hop;
      llKX = 0.36 * hop; rlKX = 0.36 * hop;
    }
    // Priority 10: Ground Locomotion (Forward Sprint, Approach Dip, Lateral Strafe, Backpedal, Hard Brake)
    else if (speed > 0.26) {
      blendSpeed = cfg.locomotionBlend;
      lookWeight = 0.85;

      const absFwd = Math.abs(localFwdVel);
      const absLat = Math.abs(localLeftVel);
      const isStrafe = absLat > absFwd * 1.12;
      const isBackpedal = localFwdVel < -0.45 && absFwd >= absLat * 0.72;
      const isBraking = speed > 1.35 && accelAlongVel < -7.5;
      const isApproach =
        !isStrafe &&
        !isBackpedal &&
        !isBraking &&
        speed >= cfg.approachSpeedThreshold &&
        ((movingTowardNet && Math.abs(player.position.z) <= 5.4 && Math.abs(player.position.z) >= 1.15) ||
          isServeToss);
      const isSprinting = speed >= 3.5;

      if (isApproach) {
        // Athletic Jump Approach: fast rhythm + lowered CoG + arms sweeping back-ready for takeoff!
        this.currentState = 'approach';
        locomotionMode = 'approach';
        this.stridePhase += safeDt * speed * (cfg.sprintCycleScale * 1.08);
        const swing = Math.sin(this.stridePhase) * (cfg.sprintStrideGain * 1.04);
        const dip = cfg.approachDipDepth * clamp((speed - cfg.approachSpeedThreshold) / 3.5, 0.35, 1.0);
        const bounce = Math.abs(Math.cos(this.stridePhase)) * 0.042;
        targetBodyY = player.position.y - dip + bounce;
        targetBodyPitch = this.smoothForwardLean * 0.65;
        targetBodyRoll = this.smoothLateralBank * 0.65;

        uX = 0.25 + dip * 1.2;
        uY = Math.sin(this.stridePhase) * 0.1;
        hX = -0.22;

        // Legs drive fast and low
        llHX = swing - 0.12; llHZ = -0.05;
        rlHX = -swing - 0.12; rlHZ = 0.05;
        llKX = Math.max(0.24, -swing * 1.05 + 0.44);
        rlKX = Math.max(0.24, swing * 1.05 + 0.44);

        // Arms swing strongly backward-low in athletic volleyball approach backswing!
        const backSwing = 0.42 + dip * 3.8;
        laSX = backSwing - swing * 0.32; laSZ = -0.2; laEX = -0.45;
        raSX = backSwing + swing * 0.32; raSZ = 0.2; raEX = -0.45;
      } else if (isBraking) {
        // Crisp Deceleration / Plant Brake (no ice-skating!)
        this.currentState = 'locomotion';
        locomotionMode = 'brake';
        blendSpeed = cfg.actionBlend - 2;
        const brakeIntensity = clamp((-accelAlongVel - 7.5) / 26.0, 0.25, 1.0);
        targetBodyY = player.position.y - (0.065 + brakeIntensity * 0.06);
        targetBodyPitch = this.smoothForwardLean * 0.85;
        targetBodyRoll = this.smoothLateralBank * 0.9;

        uX = 0.12 - brakeIntensity * 0.14;
        hX = -0.14;
        // Lead foot plants forward absorbing momentum, trail knee bends low
        llHX = -0.46 - brakeIntensity * 0.16; llHZ = -0.1;
        rlHX = 0.14 - brakeIntensity * 0.08; rlHZ = 0.1;
        llKX = 0.56 + brakeIntensity * 0.22;
        rlKX = 0.72 + brakeIntensity * 0.2;
        // Arms flare slightly for dynamic balance
        laSX = -0.32; laSZ = -0.34 - brakeIntensity * 0.18; laEX = -0.64;
        raSX = -0.32; raSZ = 0.34 + brakeIntensity * 0.18; raEX = -0.64;
      } else if (isStrafe) {
        // Fast Defensive / Net-Block Lateral Shuffle!
        this.currentState = 'locomotion';
        locomotionMode = 'strafe';
        this.stridePhase += safeDt * speed * cfg.strafeCycleScale;
        const shuffle = Math.sin(this.stridePhase);
        const dirSign = localLeftVel >= 0 ? 1 : -1;
        const bounce = Math.abs(Math.cos(this.stridePhase)) * 0.028;

        targetBodyY = player.position.y - 0.065 + bounce;
        targetBodyPitch = this.smoothForwardLean * 0.45;
        targetBodyRoll = this.smoothLateralBank * 0.95;

        uX = nearNet ? 0.12 : 0.24;
        uY = dirSign * 0.1 + shuffle * 0.06;
        uZ = -dirSign * 0.06;
        hX = -0.15;

        // Quick athletic scissor-shuffle legs (abducting outward & flexing knees!)
        const spread = cfg.strafeStrideGain * (0.45 + 0.55 * speedRatio);
        llHX = -0.26 + shuffle * 0.16;
        rlHX = -0.26 - shuffle * 0.16;
        llHZ = -0.14 - Math.max(0, -shuffle) * spread * 0.55;
        rlHZ = 0.14 + Math.max(0, shuffle) * spread * 0.55;
        llKX = 0.48 + Math.max(0, shuffle) * 0.28;
        rlKX = 0.48 + Math.max(0, -shuffle) * 0.28;

        // Near net: hands held high & alert for instant block! Backcourt: low defensive platform ready!
        if (nearNet) {
          laSX = -1.28 + shuffle * 0.14; laSZ = -0.22; laEX = -1.18;
          raSX = -1.28 - shuffle * 0.14; raSZ = 0.22; raEX = -1.18;
        } else {
          laSX = -0.56 + shuffle * 0.16; laSZ = -0.26; laEX = -0.78;
          raSX = -0.56 - shuffle * 0.16; raSZ = 0.26; raEX = -0.78;
        }
      } else if (isBackpedal) {
        // Athletic Defensive Backpedal keeping eyes locked on the court!
        this.currentState = 'locomotion';
        locomotionMode = 'backpedal';
        this.stridePhase -= safeDt * speed * cfg.walkCycleScale;
        const swing = Math.sin(this.stridePhase) * cfg.backpedalStrideGain * (0.55 + 0.45 * speedRatio);
        const bounce = Math.abs(Math.cos(this.stridePhase)) * 0.025;

        targetBodyY = player.position.y - 0.055 + bounce;
        targetBodyPitch = this.smoothForwardLean * 0.4;
        targetBodyRoll = this.smoothLateralBank * 0.65;

        uX = 0.22; // Stay leaned slightly forward over toes so you never fall backward!
        uY = swing * 0.08;
        hX = -0.18;

        llHX = swing - 0.18; llHZ = -0.07;
        rlHX = -swing - 0.18; rlHZ = 0.07;
        llKX = Math.max(0.24, -swing * 0.85 + 0.42);
        rlKX = Math.max(0.24, swing * 0.85 + 0.42);

        laSX = -0.54 - swing * 0.36; laSZ = -0.2; laEX = -0.86;
        raSX = -0.54 + swing * 0.36; raSZ = 0.2; raEX = -0.86;
      } else {
        // Crisp Forward Walk -> Athletic Sprint (speed-matched cadence = zero foot skating!)
        this.currentState = 'locomotion';
        locomotionMode = isSprinting ? 'sprint' : 'walk';
        const runBlend = smoothstep(1.2, 4.8, speed);
        const strideGain = lerp(cfg.walkStrideGain, cfg.sprintStrideGain, runBlend) * clamp(speed / 2.2, 0.45, 1.05);
        const cycleScale = lerp(cfg.walkCycleScale, cfg.sprintCycleScale, runBlend);

        this.stridePhase += safeDt * speed * cycleScale;
        const swing = Math.sin(this.stridePhase) * strideGain;
        const bounce = Math.abs(Math.cos(this.stridePhase)) * lerp(0.018, 0.052, runBlend);

        targetBodyY = player.position.y - lerp(0.025, 0.045, runBlend) + bounce;
        targetBodyPitch = this.smoothForwardLean * 0.55;
        targetBodyRoll = this.smoothLateralBank * 0.72;

        uX = lerp(0.12, 0.24, runBlend);
        uY = Math.sin(this.stridePhase) * lerp(0.05, 0.12, runBlend);
        uZ = -Math.cos(this.stridePhase) * lerp(0.015, 0.04, runBlend);
        hX = -0.1;

        llHX = swing - 0.04; llHZ = -0.04;
        rlHX = -swing - 0.04; rlHZ = 0.04;
        // High knee drive on forward swing + clean push-off extension behind
        llKX = Math.max(0.12, -swing * 1.02 + lerp(0.18, 0.34, runBlend));
        rlKX = Math.max(0.12, swing * 1.02 + lerp(0.18, 0.34, runBlend));

        // Contralateral athletic arm pump
        const armSwing = lerp(0.55, 0.82, runBlend);
        const armBase = lerp(-0.1, -0.24, runBlend);
        laSX = -swing * armSwing + armBase; laSZ = -0.15; laEX = lerp(-0.55, -1.08, runBlend);
        raSX = swing * armSwing + armBase; raSZ = 0.15; raEX = lerp(-0.55, -1.08, runBlend);
      }
    }
    // Priority 11: Athletic Low Volleyball Ready Stance (idle / anticipating rally!)
    else {
      this.currentState = 'ready_stance';
      locomotionMode = 'idle';
      blendSpeed = cfg.idleBlend;
      lookWeight = 0.92;

      const breath = Math.sin(this.idlePhase) * 0.011;
      const sway = Math.sin(this.idlePhase * 0.55) * 0.018;
      // Slightly deeper/more alert when ball is actively in play
      const alertBoost = ctx?.ballInPlay ? 1.15 : 0.92;

      targetBodyY = player.position.y - cfg.readyHipDrop * alertBoost + breath;
      uX = cfg.readyTorsoLean * alertBoost + breath * 0.7;
      uZ = sway;
      hX = -0.14;

      // Low wide athletic volleyball base (bent knees, ready on balls of feet)
      llHX = cfg.readyHipFlex * alertBoost; llHZ = -0.085;
      rlHX = cfg.readyHipFlex * alertBoost; rlHZ = 0.085;
      llKX = cfg.readyKneeBend * alertBoost;
      rlKX = cfg.readyKneeBend * alertBoost;

      // Near net: hands held slightly higher in block-ready posture; backcourt: low defensive readiness!
      if (nearNet && ctx?.ballInPlay) {
        laSX = -1.02 + breath * 1.5; laSZ = -0.22; laEX = -1.16; laEZ = 0.14;
        raSX = -1.02 + breath * 1.5; raSZ = 0.22; raEX = -1.16; raEZ = -0.14;
      } else {
        laSX = -0.48 + breath * 1.6; laSZ = -0.22; laEX = -0.84; laEZ = 0.16;
        raSX = -0.48 + breath * 1.6; raSZ = 0.22; raEX = -0.84; raEZ = -0.16;
      }
    }

    // --- 3. Additive Cushioned Landing Absorption (never blocks locomotion or actions!) ---
    if (
      this.landingTimer > 0 &&
      player.isGrounded &&
      player.diveTimer <= 0 &&
      player.diveRecoveryTimer <= 0
    ) {
      const lFrac = clamp(this.landingTimer / Math.max(0.08, cfg.landingDurationSec), 0, 1);
      // Smooth bell curve peaking right after touchdown and springing smoothly back up
      const absorb = Math.sin(lFrac * Math.PI) * this.landingIntensity;
      // Scale down absorption cleanly if the player already triggered another action or fast sprint
      const cancelScale = player.actionAnimTimer > 0 ? 0.35 : speed > 4.0 ? 0.5 : 1.0;
      const w = absorb * cancelScale;

      if (this.currentState === 'ready_stance' && w > 0.22) {
        this.currentState = 'landing_absorb';
        blendSpeed = Math.max(blendSpeed, cfg.actionBlend);
      }

      targetBodyY -= cfg.landingMaxDrop * w;
      uX += 0.22 * w;
      llHX -= 0.28 * w;
      rlHX -= 0.28 * w;
      llKX = Math.min(1.28, llKX + (cfg.landingMaxKneeBend - 0.3) * w);
      rlKX = Math.min(1.28, rlKX + (cfg.landingMaxKneeBend - 0.3) * w);
      laSZ -= 0.18 * w;
      raSZ += 0.18 * w;
    }

    // --- 4. Additive Live Ball Look-At Tracking (Subtle Head + Upper-Torso Gaze) ---
    let targetLookYaw = 0;
    let targetLookPitch = 0;
    if (ctx && lookWeight > 0.05) {
      // Look at ball in play (or aim target when preparing a serve!)
      const targetPos =
        isServeReady && !ctx.serveTossCharging ? ctx.serveAimTarget : ctx.ballPos;
      const dx = targetPos.x - player.position.x;
      const dy = targetPos.y - (player.position.y + 1.52);
      const dz = targetPos.z - player.position.z;
      const horizDist = Math.hypot(dx, dz);

      if (horizDist > 0.25) {
        const worldLookYaw = Math.atan2(dx, dz);
        const relYaw = shortestAngleDiff(this.pose.bodyYaw, worldLookYaw);
        // If ball is far behind player, reduce head twist gracefully so neck never twists unnaturally
        const frontFalloff = clamp(1 - Math.max(0, Math.abs(relYaw) - 1.35) / 1.0, 0, 1);
        targetLookYaw = clamp(relYaw, -cfg.headMaxYaw, cfg.headMaxYaw) * frontFalloff;
        // Negative headPivot.rotation.x pitches head UP toward high balls
        const rawPitch = -Math.atan2(dy, Math.max(0.8, horizDist));
        targetLookPitch = clamp(rawPitch, -cfg.headMaxPitch, cfg.headMaxPitch * 0.65) * frontFalloff;
      }
    }
    const lookAlpha = 1 - Math.exp(-cfg.lookAtBlend * safeDt);
    this.smoothLookYaw += (targetLookYaw - this.smoothLookYaw) * lookAlpha;
    this.smoothLookPitch += (targetLookPitch - this.smoothLookPitch) * lookAlpha;

    hY += this.smoothLookYaw * lookWeight;
    hX = clamp(hX + this.smoothLookPitch * lookWeight * 0.72, -0.78, 0.45);
    uY += this.smoothLookYaw * lookWeight * cfg.torsoLookWeight;

    // --- 5. Smooth Exponential Joint Blending (zero robotic pops!) ---
    const alpha = 1 - Math.exp(-blendSpeed * safeDt);
    if (!player.isGrounded && player.diveTimer <= 0) {
      // Keep vertical airborne position crisp and 1:1 with physics jump height
      this.pose.bodyY = targetBodyY;
    } else {
      // On exact touchdown frame, plant feet cleanly on the sand before absorbing downward
      if (justLanded && this.pose.bodyY > 0) {
        this.pose.bodyY = 0;
      }
      this.pose.bodyY += (targetBodyY - this.pose.bodyY) * Math.min(1, alpha * 1.25);
    }
    this.pose.bodyPitch += (targetBodyPitch - this.pose.bodyPitch) * alpha;
    this.pose.bodyRoll += (targetBodyRoll - this.pose.bodyRoll) * alpha;

    blendAngles(this.pose.upperBody, uX, uY, uZ, alpha);
    blendAngles(this.pose.head, hX, hY, 0, alpha);
    blendAngles(this.pose.leftArmShoulder, laSX, laSY, laSZ, alpha);
    blendAngles(this.pose.leftArmElbow, laEX, laEY, laEZ, alpha);
    blendAngles(this.pose.rightArmShoulder, raSX, raSY, raSZ, alpha);
    blendAngles(this.pose.rightArmElbow, raEX, raEY, raEZ, alpha);
    blendAngles(this.pose.leftLegHip, llHX, 0, llHZ, alpha);
    blendAngles(this.pose.rightLegHip, rlHX, 0, rlHZ, alpha);
    this.pose.leftLegKneeX += (llKX - this.pose.leftLegKneeX) * alpha;
    this.pose.rightLegKneeX += (rlKX - this.pose.rightLegKneeX) * alpha;

    // Save frame history for next tick
    this.prevGrounded = player.isGrounded;
    this.prevVelX = player.velocity.x;
    this.prevVelY = player.velocity.y;
    this.prevVelZ = player.velocity.z;
    this.prevSpeed = speed;
    if (ctx) this.prevPhase = ctx.phase;
    this.prevActionTimer = player.actionAnimTimer;
    this.prevAction = player.lastAction;

    const arcProgress =
      this.swingArcTimer > 0
        ? clamp(1 - this.swingArcTimer / Math.max(0.05, cfg.swingArcDurationSec), 0, 1)
        : 0;
    const arcIntensity =
      this.swingArcTimer > 0 ? Math.sin(arcProgress * Math.PI) : 0;

    return {
      state: this.currentState,
      justJumped,
      justLanded,
      landingImpactSpeed,
      justStartedSprint,
      justBrakedHard,
      isSlidingDive: this.currentState === 'dive_slide',
      swingArcIntensity: arcIntensity,
      swingArcProgress: arcProgress,
      setVariant: this.activeSetVariant,
      locomotionMode,
    };
  }
}
