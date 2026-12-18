import { GAME_CONFIG } from '../game/config';
import type { CourtSide, PlayerInput, PlayerState } from '../game/types';
import { clamp } from './math';

export interface PlayerStepOptions {
  courtSide: CourtSide;
  speedMultiplier?: number;
  restrictBehindBaseline?: boolean;
  freezeMovement?: boolean;
}

export interface PlayerStepResult {
  startedDive: boolean;
  startedJump: boolean;
}

/**
 * Advances one player's locomotion, jump, dive, recovery, and court clamping for one fixed tick.
 */
export function stepPlayer(
  player: PlayerState,
  input: PlayerInput,
  dt: number,
  options: PlayerStepOptions
): PlayerStepResult {
  const cfg = GAME_CONFIG.player;
  const court = GAME_CONFIG.court;
  const { courtSide, speedMultiplier = 1, restrictBehindBaseline = false, freezeMovement = false } = options;

  let startedDive = false;
  let startedJump = false;

  // Tick down timers
  player.touchCooldown = Math.max(0, player.touchCooldown - dt);
  player.diveCooldownTimer = Math.max(0, player.diveCooldownTimer - dt);
  player.actionAnimTimer = Math.max(0, player.actionAnimTimer - dt);

  if (input.primaryAction) {
    player.primaryBufferTimer = cfg.inputBufferSec;
  } else {
    player.primaryBufferTimer = Math.max(0, player.primaryBufferTimer - dt);
  }

  // Own-court mouse target for setting (continuously updated so reticle follows pointer live)
  const setCfg = GAME_CONFIG.touch.set;
  const setWorldX = clamp(
    input.setTargetX * courtSide * (court.halfWidth - 0.4),
    -(court.halfWidth - 0.4),
    court.halfWidth - 0.4
  );
  const setWorldZ =
    courtSide *
    (setCfg.minNetZ + clamp(input.setTargetZ, 0, 1) * (setCfg.maxOwnZ - setCfg.minNetZ));
  player.setAimTarget = { x: setWorldX, y: 0.04, z: setWorldZ };

  // Secondary action / Variable-power Set Bar
  if (player.isGrounded && !restrictBehindBaseline && !freezeMovement) {
    if (input.secondaryHeld) {
      if (!player.setCharging) {
        player.setCharging = true;
        player.setCharge = setCfg.minPower;
        player.setChargeDir = 1;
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
      // Keep buffer cleared while actively holding so set fires on release at chosen power
      player.secondaryBufferTimer = Math.max(0, player.secondaryBufferTimer - dt);
    } else if (player.setCharging) {
      // Released secondary -> lock charged set power & open generous release touch window!
      player.releasedSetPower = clamp(player.setCharge, setCfg.minPower, setCfg.maxPower);
      player.secondaryBufferTimer = setCfg.releaseBufferSec;
      player.setCharging = false;
      player.setCharge = 0;
      player.setChargeDir = 1;
    } else if (input.secondaryAction) {
      // Instant tap without holding -> minimal quick-shoot power (never a fixed default)
      player.releasedSetPower = setCfg.minPower;
      player.secondaryBufferTimer = cfg.inputBufferSec;
    } else {
      player.secondaryBufferTimer = Math.max(0, player.secondaryBufferTimer - dt);
    }
  } else {
    // Airborne (tip) or serve/frozen: cancel ground set charge, keep instant secondary buffer for tip
    player.setCharging = false;
    player.setCharge = 0;
    player.setChargeDir = 1;
    if (input.secondaryAction) {
      player.secondaryBufferTimer = cfg.inputBufferSec;
    } else {
      player.secondaryBufferTimer = Math.max(0, player.secondaryBufferTimer - dt);
    }
  }

  // Convert camera-relative input into world XZ
  // Facing the net from courtSide (+1 or -1):
  //   Forward (moveZ = +1) => worldZ = -courtSide
  //   Right   (moveX = +1) => worldX = +courtSide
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

  // Handle dive recovery (player is getting up off the sand)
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
    // Active dive slide
    player.diveTimer = Math.max(0, player.diveTimer - dt);
    const progress = 1 - player.diveTimer / cfg.diveDuration;
    const currentDiveSpeed = cfg.diveSpeed * (1 - progress * 0.45);
    player.velocity.x = player.diveDirX * currentDiveSpeed;
    player.velocity.z = player.diveDirZ * currentDiveSpeed;
    if (player.diveTimer === 0) {
      player.diveRecoveryTimer = cfg.diveRecovery;
    }
  } else {
    // Check dive trigger (only when grounded & not restricted to serve line)
    if (
      !freezeMovement &&
      !restrictBehindBaseline &&
      input.dive &&
      player.isGrounded &&
      player.diveCooldownTimer <= 0
    ) {
      let dirX = desiredWorldX;
      let dirZ = desiredWorldZ;
      if (Math.hypot(dirX, dirZ) < 0.15) {
        // Default dive direction: forward toward the net
        dirX = 0;
        dirZ = -courtSide;
      } else {
        const len = Math.hypot(dirX, dirZ);
        dirX /= len;
        dirZ /= len;
      }
      player.diveDirX = dirX;
      player.diveDirZ = dirZ;
      player.diveTimer = cfg.diveDuration;
      player.diveCooldownTimer = cfg.diveCooldown;
      player.lastAction = 'dive';
      player.actionAnimTimer = cfg.diveDuration + cfg.diveRecovery * 0.6;
      player.facingYaw = Math.atan2(dirX, dirZ);
      startedDive = true;
    } else {
      // Standard locomotion with crisp acceleration/deceleration
      const maxSpd = cfg.maxSpeed * speedMultiplier;
      const targetVx = desiredWorldX * maxSpd;
      const targetVz = desiredWorldZ * maxSpd;

      const control = player.isGrounded ? 1.0 : cfg.airControlFactor;
      const accelRate = (inputLen > 0.05 ? cfg.acceleration : cfg.deceleration) * control;

      const dvx = targetVx - player.velocity.x;
      const dvz = targetVz - player.velocity.z;
      const distV = Math.hypot(dvx, dvz);
      const maxStep = accelRate * dt;

      if (distV <= maxStep) {
        player.velocity.x = targetVx;
        player.velocity.z = targetVz;
      } else if (distV > 1e-6) {
        player.velocity.x += (dvx / distV) * maxStep;
        player.velocity.z += (dvz / distV) * maxStep;
      }

      // Jump trigger (always only jumps — never tosses or launches the ball!)
      if (!freezeMovement && input.jump && player.isGrounded) {
        player.velocity.y = cfg.jumpVelocity;
        player.isGrounded = false;
        startedJump = true;
      }
    }
  }

  // Vertical gravity
  if (!player.isGrounded) {
    player.velocity.y -= cfg.gravity * dt;
  }

  // Integrate position
  player.position.x += player.velocity.x * dt;
  player.position.y += player.velocity.y * dt;
  player.position.z += player.velocity.z * dt;

  // Ground landing
  if (player.position.y <= 0) {
    player.position.y = 0;
    player.velocity.y = 0;
    player.isGrounded = true;
  }

  // Clamp player inside playable area & own side of net
  const maxX = court.halfWidth + court.playableMarginX;
  const maxZ = court.halfLength + court.playableMarginZ;

  if (restrictBehindBaseline) {
    // Active server has a generous serve zone behind the baseline for angles & jump-serve run-ups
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

  // Update facing yaw: face movement if moving fast, otherwise face net
  const horizSpeed = Math.hypot(player.velocity.x, player.velocity.z);
  const netYaw = courtSide === 1 ? Math.PI : 0;
  if (player.diveTimer > 0) {
    player.facingYaw = Math.atan2(player.diveDirX, player.diveDirZ);
  } else if (horizSpeed > 0.8 && player.isGrounded) {
    const moveYaw = Math.atan2(player.velocity.x, player.velocity.z);
    // Blend gently toward net when strafing so character stays athletic
    player.facingYaw = lerpAngle(player.facingYaw, moveYaw, Math.min(1, dt * 12));
  } else {
    player.facingYaw = lerpAngle(player.facingYaw, netYaw, Math.min(1, dt * 10));
  }

  // Active block state when airborne close to the net
  player.isBlocking =
    !player.isGrounded &&
    Math.abs(player.position.z) <= GAME_CONFIG.touch.blockNetDist &&
    player.position.y >= 0.42;

  return { startedDive, startedJump };
}

function lerpAngle(current: number, target: number, t: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}
