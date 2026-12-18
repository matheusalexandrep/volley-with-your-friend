import { GAME_CONFIG } from '../game/config';
import type { BallPrediction, BallState, CourtSide, Vec3 } from '../game/types';
import { clamp, cloneVec3, lengthVec3 } from './math';

export interface BallStepResult {
  hitGround: boolean;
  hitNet: boolean;
  hitNetTopTape: boolean;
  hitPost: boolean;
  hitAntennaOrOutside: boolean;
  hitExternalObject: boolean;
  crossedNet: boolean;
  previousSide: CourtSide;
  currentSide: CourtSide;
}

export function getCourtSide(z: number): CourtSide {
  return z >= 0 ? 1 : -1;
}

export function isPositionInBounds(x: number, z: number): boolean {
  const { halfWidth, halfLength } = GAME_CONFIG.court;
  const lineGrace = GAME_CONFIG.ball.radius * 0.55;
  return Math.abs(x) <= halfWidth + lineGrace && Math.abs(z) <= halfLength + lineGrace;
}

/**
 * Pure ball kinematic & collision step used identically by the live simulation
 * and the landing-point trajectory predictor.
 */
export function stepBallKinematics(
  pos: Vec3,
  vel: Vec3,
  dt: number
): BallStepResult {
  const { ball: ballCfg, court } = GAME_CONFIG;
  const prevX = pos.x;
  const prevY = pos.y;
  const prevZ = pos.z;
  const previousSide = getCourtSide(prevZ);

  // Gravity & gentle air drag
  vel.y -= ballCfg.gravity * dt;
  const drag = Math.max(0, 1 - ballCfg.airDrag * dt);
  vel.x *= drag;
  vel.y *= drag;
  vel.z *= drag;

  // Clamp terminal speed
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

  // Net, antenna & post collisions
  const netHalfSpan = court.halfWidth + court.postOffset;
  const netHalfThick = court.netThickness * 0.5 + ballCfg.radius;
  const crossedNetPlane =
    (prevZ > 0 && pos.z <= 0) || (prevZ < 0 && pos.z >= 0);

  // Interpolated point where the ball crosses the net plane (z = 0)
  let crossX = pos.x;
  let crossY = pos.y;
  if (crossedNetPlane && Math.abs(pos.z - prevZ) > 1e-6) {
    const frac = Math.abs(prevZ) / Math.abs(pos.z - prevZ);
    crossX = prevX + (pos.x - prevX) * frac;
    crossY = prevY + (pos.y - prevY) * frac;
  }

  // Official Antenna rule: hitting an antenna OR crossing the net plane outside/directly over antennas = OUT!
  if (crossedNetPlane) {
    const antennaTopY = court.netHeight + court.antennaHeightAboveNet;
    const distLeftAnt = Math.abs(crossX + court.halfWidth);
    const distRightAnt = Math.abs(crossX - court.halfWidth);
    const hitAntennaRod =
      crossY >= court.netBottomHeight &&
      crossY <= antennaTopY + ballCfg.radius &&
      (distLeftAnt <= court.antennaRadius + ballCfg.radius ||
        distRightAnt <= court.antennaRadius + ballCfg.radius);
    const passedOutsideAntennas = Math.abs(crossX) >= court.halfWidth;
    if (hitAntennaRod || passedOutsideAntennas) {
      hitAntennaOrOutside = true;
    }
  } else if (Math.abs(pos.z) < ballCfg.radius + court.antennaRadius) {
    const antennaTopY = court.netHeight + court.antennaHeightAboveNet;
    if (
      pos.y >= court.netHeight &&
      pos.y <= antennaTopY + ballCfg.radius &&
      (Math.hypot(pos.x + court.halfWidth, pos.z) <= court.antennaRadius + ballCfg.radius ||
        Math.hypot(pos.x - court.halfWidth, pos.z) <= court.antennaRadius + ballCfg.radius)
    ) {
      hitAntennaOrOutside = true;
    }
  }

  if (
    Math.abs(pos.x) <= netHalfSpan + ballCfg.radius &&
    (Math.abs(pos.z) < netHalfThick || crossedNetPlane)
  ) {
    // Net posts check (hitting a post outside the antennas is immediately OUT)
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
      // Top tape collision (can roll over or pop up — legal on serves too!)
      const topTapeBottom = court.netHeight - ballCfg.netTopTapeHeight;
      const topTapeTop = court.netHeight + ballCfg.radius * 0.85;

      if (pos.y >= topTapeBottom && pos.y <= topTapeTop) {
        hitNet = true;
        hitNetTopTape = true;
        // Soft top-tape graze: slow down and pop upward slightly while keeping forward drift
        pos.y = court.netHeight + ballCfg.radius * 0.88;
        vel.y = Math.max(vel.y * 0.35 + ballCfg.netTopBounceUp, ballCfg.netTopBounceUp * 0.8);
        vel.z *= 0.48;
        vel.x *= 0.76;
      } else if (pos.y < topTapeBottom && pos.y >= court.netBottomHeight - ballCfg.radius) {
        // Hit the net mesh: push back to the side the ball approached from
        hitNet = true;
        const approachSide: CourtSide = prevZ >= 0 ? 1 : -1;
        pos.z = approachSide * netHalfThick;
        vel.z = -Math.abs(vel.z) * ballCfg.netRestitution * -approachSide;
        // Ensure velocity points away from the net onto approachSide
        if (vel.z * approachSide < 0.8) {
          vel.z = approachSide * Math.max(0.9, Math.abs(vel.z) * ballCfg.netRestitution);
        }
        vel.x *= 0.48;
        vel.y = Math.min(vel.y * 0.35, 1.4);
      }
    }
  }

  // External objects collision (left-side bleachers / spectator stand & outer arena boundary)
  if (
    pos.x <= court.bleacherWallX + ballCfg.radius &&
    Math.abs(pos.z) <= 10.5 &&
    pos.y <= 4.8
  ) {
    hitExternalObject = true;
  }

  // Ground collision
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

  // Keep ball within wide stadium walls so it never flies to infinity
  const maxArenaX = court.halfWidth + court.playableMarginX + 6;
  const maxArenaZ = court.halfLength + court.playableMarginZ + 6;
  if (Math.abs(pos.x) >= maxArenaX || Math.abs(pos.z) >= maxArenaZ) {
    hitExternalObject = true;
  }
  pos.x = clamp(pos.x, -maxArenaX, maxArenaX);
  pos.z = clamp(pos.z, -maxArenaZ, maxArenaZ);

  const currentSide = getCourtSide(pos.z);
  const crossedNet =
    (!hitNet || hitNetTopTape) &&
    !hitPost &&
    !hitAntennaOrOutside &&
    previousSide !== currentSide &&
    pos.y >= court.netHeight - ballCfg.netTopTapeHeight;

  return {
    hitGround,
    hitNet,
    hitNetTopTape,
    hitPost,
    hitAntennaOrOutside,
    hitExternalObject,
    crossedNet,
    previousSide,
    currentSide,
  };
}

/**
 * Predicts where the ball will land using the exact same kinematics as live physics.
 */
export function predictBallLanding(ball: BallState): BallPrediction {
  const { predictionMaxTime, predictionStepDt, radius } = GAME_CONFIG.ball;
  const simPos = cloneVec3(ball.position);
  const simVel = cloneVec3(ball.velocity);

  const points: Vec3[] = [cloneVec3(simPos)];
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
      points,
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
        points,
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
    points,
  };
}

/**
 * Predicts the ball position at a specific future time offset (in seconds).
 */
export function predictBallAtTime(ball: BallState, targetTimeSec: number): Vec3 {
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
