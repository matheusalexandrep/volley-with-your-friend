import { GAME_CONFIG } from '../game/config';
import type {
  BallState,
  BotDifficulty,
  CourtSide,
  PlayerInput,
  PlayerState,
  SpikeChargeState,
  TeamFormat,
  TeamId,
  TimingGrade,
  TouchType,
  Vec3,
} from '../game/types';
import { isPositionInBounds, predictBallLanding } from './BallPhysics';
import { clamp, distVec3, distXZ, lengthVec3, lerp, solveBallisticVelocity } from './math';

export interface TouchOutcome {
  touched: boolean;
  touchType: TouchType;
  grade: TimingGrade;
  errorRatio: number;
  newVelocity: Vec3;
  newSpin: Vec3;
  timingOffsetSec?: number;
  power?: number;
  speedKmh?: number;
  goldBonus?: boolean;
  tooledBlock?: boolean;
}

export interface SpikeContactEval {
  inRange: boolean;
  grade: TimingGrade;
  timingOffsetSec: number;
  errorRatio: number;
}

export interface SpikeLaunchResult {
  velocity: Vec3;
  spin: Vec3;
  speedMs: number;
  speedKmh: number;
  goldBonus: boolean;
  predictedLanding: Vec3;
  predictedInBounds: boolean;
}

/** Deterministic small signed hash in [-1, 1] for reproducible simulation variance */
function deterministicJitter(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

export function gradeTiming(errorRatio: number): TimingGrade {
  const { perfectMaxError, goodMaxError } = GAME_CONFIG.touch.timing;
  if (errorRatio <= perfectMaxError) return 'perfect';
  if (errorRatio <= goodMaxError) return 'good';
  return 'bad';
}

/**
 * Checks if a blocking player near the net intercepts an opponent's incoming ball.
 */
export function tryBlockTouch(
  player: PlayerState,
  playerSide: CourtSide,
  ball: BallState,
  tick: number
): TouchOutcome | null {
  if (!player.isBlocking || player.touchCooldown > 0) return null;
  if (ball.lastTouchedByTeam === player.team) return null;

  const cfg = GAME_CONFIG.touch;
  // Ball must be moving toward this player's court (e.g. +Z when playerSide is +1)
  const movingTowardUs = ball.velocity.z * playerSide > 0.4;
  if (!movingTowardUs) return null;

  const dx = Math.abs(ball.position.x - player.position.x);
  const dz = Math.abs(ball.position.z - player.position.z);
  // Blocker may penetrate hands slightly across the net plane once the opponent has attacked
  const nearNet = Math.abs(ball.position.z) <= 1.05 && ball.position.z * playerSide >= -0.45;

  const handsTopY = player.position.y + GAME_CONFIG.player.height + 0.72;
  const handsBottomY = Math.max(cfg.blockMinY, player.position.y + 1.35);

  if (
    dx <= cfg.blockHalfWidth &&
    (dz <= cfg.blockDepth || nearNet) &&
    ball.position.y >= handsBottomY &&
    ball.position.y <= handsTopY
  ) {
    const horizErr = clamp(dx / cfg.blockHalfWidth, 0, 1);
    const idealBlockY = handsTopY - 0.35;
    const vertErr = clamp(Math.abs(ball.position.y - idealBlockY) / 0.9, 0, 1);
    const errorRatio = clamp(horizErr * 0.6 + vertErr * 0.4, 0, 1);
    const grade = gradeTiming(errorRatio);

    const oppSide: CourtSide = (playerSide === 1 ? -1 : 1);
    const jitter = deterministicJitter(tick + ball.position.x * 17);
    const incomingSpeed = lengthVec3(ball.velocity);

    // Block-out ("explorar bloqueio") chance against very powerful spikes (>= 23.5 m/s)
    if (incomingSpeed >= 23.5) {
      const toolChance = clamp((incomingSpeed - 22) / 14, 0.14, 0.52) * (grade === 'perfect' ? 0.35 : 1.0);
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
          touchType: 'block',
          grade: 'bad',
          errorRatio: 0.9,
          newVelocity: toolVel,
          newSpin: { x: playerSide * 5, y: outSign * 10, z: 0 },
          tooledBlock: true,
        };
      }
    }

    // Roof block back onto opponent court!
    const targetX = clamp(
      ball.position.x + jitter * (grade === 'perfect' ? 0.85 : 1.9),
      -GAME_CONFIG.court.halfWidth + 0.6,
      GAME_CONFIG.court.halfWidth - 0.6
    );
    const targetZ =
      oppSide * (grade === 'perfect' ? 1.85 + Math.abs(jitter) * 1.1 : 3.6 + Math.abs(jitter) * 1.8);

    const flightTime = grade === 'perfect' ? 0.34 : grade === 'good' ? 0.56 : 0.85;
    const newVel = solveBallisticVelocity(
      ball.position,
      { x: targetX, y: 0.24, z: targetZ },
      flightTime,
      GAME_CONFIG.ball.gravity,
      GAME_CONFIG.ball.airDrag
    );

    // Ensure block clears net cleanly when perfect/good
    if (grade !== 'bad' && ball.position.y < GAME_CONFIG.court.netHeight + 0.25) {
      newVel.y = Math.max(newVel.y, 2.8);
    }

    return {
      touched: true,
      touchType: 'block',
      grade,
      errorRatio,
      newVelocity: newVel,
      newSpin: { x: oppSide * 8, y: jitter * 3, z: 0 },
    };
  }

  return null;
}

/**
 * Determines whether a player's rotated slot is in the Front Row (eligible to complete a block above the net).
 * - 1v1 & 2v2: all players are front-row.
 * - 3v3: 1 back-row (current server slot) + 2 front-row.
 * - 4v4: 2 back-row + 2 front-row, rotating with serverIndex.
 */
export function isFrontRowSlot(
  slotIndex: number,
  teamFormat: TeamFormat,
  serverIndex: number
): boolean {
  if (teamFormat <= 2) return true;
  const rot = ((serverIndex % teamFormat) + teamFormat) % teamFormat;
  if (teamFormat === 3) {
    return slotIndex !== rot;
  }
  // 4v4: rot and (rot + 1) % 4 are back-row; remaining 2 slots are front-row
  return slotIndex !== rot && slotIndex !== (rot + 1) % 4;
}

/**
 * Rule 6 (Block — Net Interference):
 * A blocker may reach across into the opponent's space ONLY after the opponent executes their attack hit.
 * Reaching across to contact/interfere with the ball on the opponent's side BEFORE or DURING their attack
 * (e.g. while setting, rising, or during an active spike charge) is a net interference fault.
 */
export function checkBlockNetInterference(
  blocker: PlayerState,
  blockerSide: CourtSide,
  ball: BallState,
  allPlayers: PlayerState[],
  spikeCharge: SpikeChargeState | null,
  teamTouchCount: number
): boolean {
  if (!blocker.isBlocking || blocker.touchCooldown > 0) return false;
  if (ball.lastTouchedByTeam === blocker.team) return false;

  // Ball must be clearly in opponent's airspace across the net plane
  if (ball.position.z * blockerSide >= -0.1) return false;

  const cfg = GAME_CONFIG.touch;
  const dx = Math.abs(ball.position.x - blocker.position.x);
  const dz = Math.abs(ball.position.z - blocker.position.z);
  const handsTopY = blocker.position.y + GAME_CONFIG.player.height + 0.72;
  const handsBottomY = Math.max(cfg.blockMinY, blocker.position.y + 1.35);

  const handsReachBall =
    dx <= cfg.blockHalfWidth &&
    dz <= cfg.blockDepth + 0.55 &&
    Math.abs(ball.position.z) <= 0.68 &&
    ball.position.y >= handsBottomY &&
    ball.position.y <= handsTopY;
  if (!handsReachBall) return false;

  // Interfering while opponent is actively mid-spike-swing (Stage 2 charge)
  if (spikeCharge && spikeCharge.team !== blocker.team) {
    return true;
  }

  // If the ball has NOT been directed toward our court yet (still being set/played on opponent side)
  // AND opponent still has a play (touches < 3 with an opponent nearby or moving upward)
  const movingTowardBlocker = ball.velocity.z * blockerSide > 0.4;
  if (!movingTowardBlocker) {
    const oppNearby = allPlayers.some(
      (o) =>
        o.team !== blocker.team &&
        distXZ(o.position, ball.position) <= 2.8 &&
        o.touchCooldown <= 0.1
    );
    if (oppNearby || teamTouchCount < GAME_CONFIG.rules.maxTouchesPerTeam) {
      return true;
    }
  }
  return false;
}

/**
 * Rule 4 (Assisted Hit / Toque Apoiado):
 * Forbidden to lean/support on a teammate or on the net/post structure to reach the ball.
 */
export function checkAssistedHit(
  player: PlayerState,
  allPlayers: PlayerState[]
): 'teammate' | 'structure' | null {
  if (player.isGrounded || player.position.y <= 0.25) return null;

  const court = GAME_CONFIG.court;
  const rules = GAME_CONFIG.rules;
  const postX = court.halfWidth + court.postOffset;

  // Supporting on net mesh or net posts while airborne hitting
  if (
    Math.abs(player.position.z) < 0.3 ||
    (Math.abs(player.position.z) < rules.assistedPostDist &&
      (Math.hypot(player.position.x + postX, player.position.z) < rules.assistedPostDist ||
        Math.hypot(player.position.x - postX, player.position.z) < rules.assistedPostDist))
  ) {
    return 'structure';
  }

  // Supporting/jumping directly on top of a teammate
  for (const mate of allPlayers) {
    if (mate.team !== player.team || mate.id === player.id) continue;
    if (
      distXZ(player.position, mate.position) < rules.assistedTeammateDist &&
      player.position.y > mate.position.y + 0.25
    ) {
      return 'teammate';
    }
  }

  return null;
}

function pointToSegmentDist2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

/**
 * Rule 5 (Screening / Barreira / Cortina):
 * Serving teammates cannot block the opponent's view of the server and ball trajectory
 * by raising hands/jumping in the sightline OR clustering together across the sightline
 * before the serve crosses the net.
 */
export function checkServeScreening(
  server: PlayerState,
  servingSide: CourtSide,
  aimTarget: Vec3,
  teammates: PlayerState[]
): boolean {
  const rules = GAME_CONFIG.rules;
  const inSightline: PlayerState[] = [];

  for (const mate of teammates) {
    if (mate.team !== server.team || mate.id === server.id) continue;
    // Must stand between the server and the net on the serving team's side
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
      // Individual screen: jumping or raising hands above head in the sightline
      if (!mate.isGrounded || mate.isBlocking || (mate.lastAction === 'set' && mate.actionAnimTimer > 0)) {
        return true;
      }
      inSightline.push(mate);
    }
  }

  // Collective screen: 2+ teammates clustered tightly across the server's sightline
  for (let i = 0; i < inSightline.length; i++) {
    for (let j = i + 1; j < inSightline.length; j++) {
      if (distXZ(inSightline[i].position, inSightline[j].position) <= rules.screeningClusterDist) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Forward-shifted dive contact origin representing the diving player's outstretched arms
 * rather than an oversized 360-degree circle around the hips.
 */
export function getDiveContactCenter(player: PlayerState): Vec3 {
  const offset = GAME_CONFIG.touch.diveForwardOffset;
  return {
    x: player.position.x + player.diveDirX * offset,
    y: player.position.y,
    z: player.position.z + player.diveDirZ * offset,
  };
}

/**
 * Evaluates whether a player's buffered Primary/Secondary/Dive action connects with the ball,
 * determines the contextual touch type (bump/set/spike/tip), computes timing grade,
 * and outputs the new ball velocity & spin.
 */
export function tryPlayerTouch(
  player: PlayerState,
  input: PlayerInput,
  playerSide: CourtSide,
  ball: BallState,
  teammates: PlayerState[],
  teamTouchCount: number,
  teamSize: number,
  tick: number,
  isJumpServeHit = false
): TouchOutcome | null {
  if (player.touchCooldown > 0) return null;

  const isDiving = player.diveTimer > 0;
  const wantsPrimary = player.primaryBufferTimer > 0;
  const ballSpeed = Math.hypot(ball.velocity.x, ball.velocity.y, ball.velocity.z);
  // Allow setting immediately on contact while holding the Set button at the current charged power
  // (requires incoming/moving ball above 1-tick rest gravity so a dead-still held ball still triggers carried-ball)
  const wantsHeldSet = player.isGrounded && player.setCharging && ballSpeed > 0.55;
  const wantsSecondary = player.secondaryBufferTimer > 0 || wantsHeldSet;

  if (!wantsPrimary && !wantsSecondary && !isDiving) return null;

  const cfg = GAME_CONFIG.touch;
  const court = GAME_CONFIG.court;
  const ballCfg = GAME_CONFIG.ball;

  const reach = isDiving
    ? cfg.diveReach
    : player.isGrounded
      ? cfg.groundReach
      : cfg.airReach;

  const minY = player.isGrounded
    ? cfg.minHeightGround
    : Math.max(cfg.minHeightAir, player.position.y + 0.55);
  const maxY = isDiving
    ? cfg.maxHeightDive
    : player.isGrounded
      ? cfg.maxHeightGround
      : Math.min(cfg.maxHeightAir, player.position.y + GAME_CONFIG.player.height + 0.95);

  const contactOrigin = isDiving ? getDiveContactCenter(player) : player.position;
  const hDist = distXZ(contactOrigin, ball.position);
  if (hDist > reach) return null;
  if (ball.position.y < minY || ball.position.y > maxY) return null;

  // Contextual touch selection
  let touchType: TouchType;
  if (isJumpServeHit) {
    touchType = 'serve_jump';
  } else if (!player.isGrounded) {
    if (wantsSecondary && !wantsPrimary) {
      // Airborne secondary on 2nd touch aimed clearly on own court -> Jump Set!
      // Near net / opponent court / 3rd touch / 1v1 stays Tip (Largada)!
      const isJumpSet =
        teamSize > 1 &&
        teamTouchCount === 1 &&
        input.setTargetZ > 0.15 &&
        Math.abs(player.position.z) > 1.35;
      touchType = isJumpSet ? 'set' : 'tip';
    } else {
      touchType = 'spike';
    }
  } else if (isDiving) {
    touchType = 'bump';
  } else if (teamSize === 1) {
    // 1v1: single touch returns over the net
    touchType = wantsSecondary ? 'tip' : 'bump';
  } else if (teamTouchCount >= 2) {
    // 3rd touch on ground: always send over the net safely
    touchType = wantsSecondary ? 'tip' : 'bump';
  } else if (wantsSecondary) {
    touchType = 'set';
  } else if (teamTouchCount === 1) {
    // 2nd touch with primary button auto-contextualizes to a Set!
    touchType = 'set';
  } else {
    touchType = 'bump';
  }

  // Compute ideal contact height for timing quality
  let idealY: number = isDiving ? 0.55 : cfg.bump.idealHeight;
  if (touchType === 'set') idealY = cfg.set.idealHeight;
  else if (touchType === 'spike' || touchType === 'serve_jump' || touchType === 'tip') {
    idealY = player.position.y + GAME_CONFIG.player.height + cfg.spike.idealHeightOffset;
  }

  const horizErr = clamp(hDist / reach, 0, 1);
  const vertErr = clamp(Math.abs(ball.position.y - idealY) / 1.35, 0, 1);
  // Diving saves are slightly harder to perfect
  const divePenalty = isDiving ? 0.16 : 0;
  const errorRatio = clamp(horizErr * 0.58 + vertErr * 0.42 + divePenalty, 0, 1);
  const grade = gradeTiming(errorRatio);

  const oppSide: CourtSide = playerSide === 1 ? -1 : 1;
  const jitterX = deterministicJitter(tick * 1.7 + player.position.x * 13);
  const jitterZ = deterministicJitter(tick * 2.3 + ball.position.z * 19);

  // Convert player's camera-relative aim (-1..+1) into world opponent court target
  const aimWorldX = clamp(
    input.aimX * playerSide * (court.halfWidth - 0.55),
    -(court.halfWidth - 0.45),
    court.halfWidth - 0.45
  );
  const depthNorm = clamp((input.aimDepth + 1) * 0.5, 0.15, 0.95); // 0 = near net, 1 = baseline
  const aimWorldZ = oppSide * (1.8 + depthNorm * (court.halfLength - 2.3));

  const otherTeammates = teammates.filter((t) => t.id !== player.id);

  let newVelocity: Vec3;
  let newSpin: Vec3 = { x: 0, y: 0, z: 0 };

  if (touchType === 'serve_jump') {
    const spread = grade === 'perfect' ? 0.25 : grade === 'good' ? 0.9 : 2.3;
    const target: Vec3 = {
      x: aimWorldX + jitterX * spread,
      y: ballCfg.radius,
      z: oppSide * clamp(5.2 + depthNorm * 3.5 + jitterZ * spread, 2.5, court.halfLength + (grade === 'bad' ? 1.8 : -0.4)),
    };
    const speed =
      grade === 'perfect'
        ? GAME_CONFIG.serve.jumpServeSpeedPerfect
        : grade === 'good'
          ? GAME_CONFIG.serve.jumpServeSpeedGood
          : GAME_CONFIG.serve.jumpServeSpeedBad;

    newVelocity = solveDrivenShotVelocity(ball.position, target, speed, oppSide, grade === 'bad' ? 2.25 : court.netHeight + 0.28);
    newSpin = { x: oppSide * 14, y: jitterX * 4, z: 0 };
  } else if (touchType === 'spike') {
    const spread =
      grade === 'perfect'
        ? 0.22
        : grade === 'good'
          ? cfg.spike.goodSpread
          : cfg.spike.badSpread;

    // Near the net, spikes can strike sharply downward; from backcourt they need more clearance
    const distFromNet = Math.abs(ball.position.z);
    const minTargetZ = distFromNet < 3.0 ? 2.2 : 4.2;
    const targetZMag = clamp(
      minTargetZ + depthNorm * (court.halfLength - minTargetZ - 0.45) + jitterZ * spread,
      1.7,
      court.halfLength + (grade === 'bad' ? 2.1 : -0.35)
    );
    const target: Vec3 = {
      x: clamp(
        aimWorldX + jitterX * spread,
        -(court.halfWidth + (grade === 'bad' ? 1.6 : -0.35)),
        court.halfWidth + (grade === 'bad' ? 1.6 : -0.35)
      ),
      y: ballCfg.radius,
      z: oppSide * targetZMag,
    };

    const speed =
      grade === 'perfect'
        ? cfg.spike.speedPerfect
        : grade === 'good'
          ? cfg.spike.speedGood
          : cfg.spike.speedBad;

    const minClearance =
      grade === 'bad' ? court.netHeight - 0.15 : court.netHeight + 0.24;
    newVelocity = solveDrivenShotVelocity(ball.position, target, speed, oppSide, minClearance);
    newSpin = { x: oppSide * 16, y: jitterX * 5, z: 0 };
  } else if (touchType === 'tip') {
    const spread = grade === 'perfect' ? 0.28 : grade === 'good' ? 0.75 : 1.75;
    const target: Vec3 = {
      x: clamp(aimWorldX + jitterX * spread, -court.halfWidth + 0.4, court.halfWidth - 0.4),
      y: ballCfg.radius,
      z: oppSide * clamp(cfg.tip.targetNetZ + depthNorm * 2.6 + jitterZ * spread, 1.3, court.halfLength - 0.6),
    };
    const ft =
      grade === 'perfect'
        ? cfg.tip.flightTimePerfect
        : grade === 'good'
          ? cfg.tip.flightTimeGood
          : cfg.tip.flightTimeBad;
    newVelocity = solveArcClearingNet(
      ball.position,
      target,
      ft,
      court.netHeight + (grade === 'bad' ? 0.1 : 0.75)
    );
    newSpin = { x: oppSide * 4, y: 0, z: 0 };
  } else if (touchType === 'set') {
    // Mouse-targeted set on own court with variable power from the Set Power Bar!
    const spread = grade === 'perfect' ? 0.12 : grade === 'good' ? cfg.set.goodSpread : cfg.set.badSpread;

    // Target X/Z comes directly from the player's own-court mouse position (`setAimTarget`)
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

    // Variable power: uses live charged power (if still holding secondary on contact),
    // released bar power (if released just before contact), or scales with distance on 2nd-touch primary
    let setPower: number;
    if (wantsHeldSet) {
      setPower = clamp(player.setCharge, cfg.set.minPower, cfg.set.maxPower);
    } else if (wantsSecondary) {
      setPower = clamp(player.releasedSetPower, cfg.set.minPower, cfg.set.maxPower);
    } else {
      const distToTarget = Math.hypot(setX - ball.position.x, setZ - ball.position.z);
      setPower = clamp(0.18 + (distToTarget / 8.5) * 0.72, cfg.set.minPower, cfg.set.maxPower);
    }

    // Timing grade modulates consistency without flattening the player's chosen power curve
    const timingPowerMult = grade === 'bad' ? 0.85 : 1.0;
    const effectivePower = clamp(setPower * timingPowerMult, cfg.set.minPower, cfg.set.maxPower);

    const ft =
      cfg.set.minFlightTime +
      (cfg.set.maxFlightTime - cfg.set.minFlightTime) * effectivePower;
    const targetY =
      cfg.set.minTargetY +
      (cfg.set.maxTargetY - cfg.set.minTargetY) * effectivePower;

    const target: Vec3 = { x: setX, y: targetY, z: setZ };

    newVelocity = solveBallisticVelocity(
      ball.position,
      target,
      ft,
      ballCfg.gravity,
      ballCfg.airDrag
    );

    // Preserve distinct low/medium/high arcs instead of forcing a single default upward floor
    const minVyForPower =
      cfg.set.minUpwardVy + (cfg.set.maxUpwardVy - cfg.set.minUpwardVy) * effectivePower * 0.65;
    newVelocity.y = clamp(Math.max(newVelocity.y, minVyForPower), cfg.set.minUpwardVy * 0.7, cfg.set.maxUpwardVy);
    newSpin = { x: -playerSide * (1.8 + effectivePower * 2.5), y: 0, z: 0 };
  } else {
    // Bump / Receive / Dive save
    const sendOverNet = teamSize === 1 || teamTouchCount >= 2;
    if (isDiving && player.controller !== 'bot') {
      // Human dive save: ALWAYS aim strictly toward the mouse cursor (never auto-lock onto a teammate!)
      const cursorOnOpponentCourt = input.setTargetZ <= 0.005;
      const diveSendOverNet = sendOverNet || cursorOnOpponentCourt;

      if (diveSendOverNet) {
        const spread = grade === 'perfect' ? 0.25 : grade === 'good' ? 0.85 : 2.1;
        const maxDiveAimX = court.halfWidth + 1.35;
        const maxDiveDepthZ = court.halfLength + 1.4;
        const rawDepthNorm = clamp((input.aimDepth + 1) * 0.5, 0, 1);

        const mouseOppX = cursorOnOpponentCourt
          ? clamp(input.aimX * playerSide * maxDiveAimX, -maxDiveAimX, maxDiveAimX)
          : clamp(player.setAimTarget.x, -(court.halfWidth - 0.45), court.halfWidth - 0.45);
        const mouseOppZMag = cursorOnOpponentCourt
          ? 1.8 + rawDepthNorm * (maxDiveDepthZ - 1.8)
          : 3.2;

        const target: Vec3 = {
          x: clamp(
            mouseOppX + jitterX * spread,
            -(court.halfWidth + 1.8),
            court.halfWidth + 1.8
          ),
          y: ballCfg.radius,
          z: oppSide * clamp(mouseOppZMag + jitterZ * spread, 1.8, court.halfLength + 1.8),
        };
        const ft = grade === 'perfect' ? 1.12 : grade === 'good' ? 1.24 : 1.38;
        newVelocity = solveArcClearingNet(
          ball.position,
          target,
          ft,
          court.netHeight + (grade === 'bad' ? 0.12 : 0.85)
        );
        newSpin = { x: oppSide * 5, y: jitterX * 2, z: 0 };
      } else {
        // Mouse is on own court -> direct dive save toward exact mouse target (`player.setAimTarget`)
        const spread = grade === 'perfect' ? 0.22 : grade === 'good' ? cfg.bump.goodSpread : cfg.bump.badSpread;
        const targetX = clamp(
          player.setAimTarget.x + jitterX * spread,
          -court.halfWidth + 0.35,
          court.halfWidth - 0.35
        );
        const targetZ =
          playerSide *
          clamp(
            Math.abs(player.setAimTarget.z) + jitterZ * spread * 0.6,
            cfg.set.minNetZ,
            court.halfLength - 0.35
          );
        const ft =
          grade === 'perfect'
            ? cfg.bump.flightTimePerfect
            : grade === 'good'
              ? cfg.bump.flightTimeGood
              : cfg.bump.flightTimeBad;

        newVelocity = solveBallisticVelocity(
          ball.position,
          { x: targetX, y: cfg.bump.targetY, z: targetZ },
          ft,
          ballCfg.gravity,
          ballCfg.airDrag
        );
        newVelocity.y = Math.max(newVelocity.y, grade === 'bad' ? 6.8 : 8.8);
        newSpin = { x: -playerSide * 3, y: jitterX * 2, z: 0 };
      }
    } else if (sendOverNet) {
      const spread = grade === 'perfect' ? 0.35 : grade === 'good' ? 0.95 : 2.2;
      const target: Vec3 = {
        x: clamp(
          aimWorldX + jitterX * spread,
          -(court.halfWidth + (grade === 'bad' ? 1.5 : -0.45)),
          court.halfWidth + (grade === 'bad' ? 1.5 : -0.45)
        ),
        y: ballCfg.radius,
        z: oppSide * clamp(Math.abs(aimWorldZ) + jitterZ * spread, 2.0, court.halfLength + (grade === 'bad' ? 1.6 : -0.5)),
      };
      const ft = grade === 'perfect' ? 1.12 : grade === 'good' ? 1.24 : 1.38;
      newVelocity = solveArcClearingNet(
        ball.position,
        target,
        ft,
        court.netHeight + (grade === 'bad' ? 0.12 : 0.85)
      );
      newSpin = { x: oppSide * 5, y: jitterX * 2, z: 0 };
    } else {
      // 1st touch pass toward setter / front-center of own court
      const setter = pickBestTargetTeammate(otherTeammates, playerSide, 0, false);
      const spread = grade === 'perfect' ? 0.25 : grade === 'good' ? cfg.bump.goodSpread : cfg.bump.badSpread;
      const targetX = clamp(
        (setter ? setter.position.x * 0.55 : 0) + jitterX * spread,
        -court.halfWidth + 0.7,
        court.halfWidth - 0.7
      );
      const targetZ =
        playerSide * clamp((setter ? Math.abs(setter.position.z) * 0.6 + 0.9 : 2.3) + jitterZ * spread * 0.6, 1.1, 4.6);

      const ft =
        grade === 'perfect'
          ? cfg.bump.flightTimePerfect
          : grade === 'good'
            ? cfg.bump.flightTimeGood
            : cfg.bump.flightTimeBad;

      newVelocity = solveBallisticVelocity(
        ball.position,
        { x: targetX, y: cfg.bump.targetY, z: targetZ },
        ft,
        ballCfg.gravity,
        ballCfg.airDrag
      );
      newVelocity.y = Math.max(newVelocity.y, grade === 'bad' ? 6.8 : 8.8);
      newSpin = { x: -playerSide * 3, y: jitterX * 2, z: 0 };
    }
  }

  return {
    touched: true,
    touchType,
    grade,
    errorRatio,
    newVelocity,
    newSpin,
  };
}

/**
 * Computes underhand serve velocity from power charge [0..1] and aim target.
 */
export function computeUnderhandServe(
  startPos: Vec3,
  targetPos: Vec3,
  charge: number,
  tick: number
): { velocity: Vec3; grade: TimingGrade; errorRatio: number } {
  const srv = GAME_CONFIG.serve;
  const court = GAME_CONFIG.court;
  const distFromSweet = Math.abs(charge - srv.sweetSpotCenter);
  let grade: TimingGrade = 'bad';
  if (distFromSweet <= srv.sweetSpotPerfectHalf) grade = 'perfect';
  else if (distFromSweet <= srv.sweetSpotGoodHalf) grade = 'good';

  const errorRatio = clamp(distFromSweet / 0.45, 0, 1);
  const jitterX = deterministicJitter(tick * 3.1 + charge * 17);
  const jitterZ = deterministicJitter(tick * 2.7 + targetPos.x * 11);

  const oppSide: CourtSide = targetPos.z >= 0 ? 1 : -1;
  // Combine aimed depth + serve power: sweet-spot hits aimed spot, max power (1.0) overshoots deep OUT!
  const aimedZ = clamp(Math.abs(targetPos.z), 1.8, court.halfLength + 1.5);
  const powerDelta = (clamp(charge, 0.2, 1.0) - srv.sweetSpotCenter) * 7.5;
  const powerDepth = clamp(aimedZ + powerDelta, 1.8, court.halfLength + 4.2);
  const spread = grade === 'perfect' ? 0.22 : grade === 'good' ? 0.78 : 1.9;

  const actualTarget: Vec3 = {
    x: clamp(targetPos.x + jitterX * spread, -(court.halfWidth + 2.4), court.halfWidth + 2.4),
    y: GAME_CONFIG.ball.radius,
    z: oppSide * clamp(powerDepth + jitterZ * spread, 1.8, court.halfLength + 4.5),
  };

  const flightTime = srv.underhandFlightBase - charge * 0.32;
  const velocity = solveArcClearingNet(
    startPos,
    actualTarget,
    flightTime,
    court.netHeight + (grade === 'bad' ? 0.15 : 0.72)
  );

  return { velocity, grade, errorRatio };
}

function pickBestTargetTeammate(
  teammates: PlayerState[],
  side: CourtSide,
  preferX: number,
  preferFront: boolean
): PlayerState | null {
  if (teammates.length === 0) return null;
  let best = teammates[0];
  let bestScore = Infinity;
  for (const mate of teammates) {
    const distToNet = Math.abs(mate.position.z);
    const xDiff = Math.abs(mate.position.x - preferX);
    const score = preferFront
      ? distToNet * 1.1 + xDiff * 0.75 + (mate.position.z * side > 6 ? 2 : 0)
      : Math.abs(distToNet - 2.4) + Math.abs(mate.position.x) * 0.5;
    if (score < bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/**
 * Solves a fast driven trajectory (spike / jump serve) that hits `target` at approximately `desiredSpeed`
 * while guaranteeing at least `minNetClearanceY` when crossing z = 0.
 */
function solveDrivenShotVelocity(
  start: Vec3,
  target: Vec3,
  desiredSpeed: number,
  _oppSide: CourtSide,
  minNetClearanceY: number
): Vec3 {
  const g = GAME_CONFIG.ball.gravity;
  const drag = GAME_CONFIG.ball.airDrag;
  const horizDist = Math.max(1.5, Math.hypot(target.x - start.x, target.z - start.z));
  let flightTime = clamp(horizDist / desiredSpeed, 0.26, 1.2);

  let vel = solveBallisticVelocity(start, target, flightTime, g, drag);

  // Check height when crossing z = 0
  if (Math.abs(vel.z) > 0.1 && start.z * target.z < 0) {
    const tNet = clamp(Math.abs(start.z) / Math.abs(vel.z), 0.02, flightTime * 0.95);
    const yAtNet = start.y + vel.y * tNet - 0.5 * g * tNet * tNet;
    if (yAtNet < minNetClearanceY) {
      // Increase flight time slightly to lift the arc cleanly over the net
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

function solveArcClearingNet(
  start: Vec3,
  target: Vec3,
  flightTime: number,
  minNetClearanceY: number
): Vec3 {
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

export function getOpponentTeam(team: TeamId): TeamId {
  return team === 'A' ? 'B' : 'A';
}

/**
 * World-space hand contact center (slightly in front and above the attacker's head).
 */
export function getSpikeHandPosition(player: PlayerState, playerSide: CourtSide): Vec3 {
  return {
    x: player.position.x + 0.16 * playerSide,
    y: player.position.y + GAME_CONFIG.player.height + 0.62,
    z: player.position.z - 0.44 * playerSide,
  };
}

/**
 * Stage 1 of the 2-stage Spike: evaluates whether the ball is inside the attacker's
 * attack sphere and computes the timing offset (seconds) from the ideal contact point.
 */
export function evaluateSpikeContact(
  player: PlayerState,
  playerSide: CourtSide,
  ball: BallState
): SpikeContactEval {
  const spikeCfg = GAME_CONFIG.touch.spike;
  const handPos = getSpikeHandPosition(player, playerSide);
  const dist3D = distVec3(ball.position, handPos);

  if (dist3D > spikeCfg.attackSphereRadius || ball.position.y < player.position.y + 0.55) {
    return {
      inRange: false,
      grade: 'miss',
      timingOffsetSec: 0.35,
      errorRatio: 1,
    };
  }

  // Ideal contact = player near jump apex (vy ~ 0) and ball right at maximum hand height.
  // Combine error magnitudes with hypot so opposing early/low errors NEVER cancel out!
  const apexOffsetSec = player.velocity.y / GAME_CONFIG.player.gravity; // + early (rising), - late (falling)
  const heightOffsetSec = (ball.position.y - handPos.y) / 7.2;
  const horizOffsetSec = distXZ(ball.position, handPos) / 11.5;

  const absOffset = Math.hypot(apexOffsetSec * 0.48, heightOffsetSec * 0.72, horizOffsetSec * 0.60);
  const dominantSign =
    Math.abs(apexOffsetSec) >= Math.abs(heightOffsetSec)
      ? apexOffsetSec >= 0
        ? 1
        : -1
      : heightOffsetSec >= 0
        ? 1
        : -1;
  const timingOffsetSec = dominantSign * absOffset;

  let grade: TimingGrade = 'bad';
  if (absOffset <= spikeCfg.spikePerfectWindow) {
    grade = 'perfect';
  } else if (absOffset <= spikeCfg.spikeGoodWindow) {
    grade = 'good';
  }

  const errorRatio = clamp(absOffset / (spikeCfg.spikeGoodWindow * 1.4), 0, 1);
  return {
    inRange: true,
    grade,
    timingOffsetSec,
    errorRatio,
  };
}

/**
 * Stage 2 / Launch solver for the 2-stage Spike.
 * Computes exact velocity, spin, speed in km/h, gold-zone bonus, and predicted landing spot.
 * Power genuinely matters: low = short/slow, medium = balanced, high = blazing fast & long
 * (aiming deep at max power can overshoot out of bounds!).
 */
export function computeSpikeLaunch(
  ballPos: Vec3,
  playerSide: CourtSide,
  input: PlayerInput,
  grade: TimingGrade,
  rawPower: number,
  tick: number
): SpikeLaunchResult {
  const spikeCfg = GAME_CONFIG.touch.spike;
  const court = GAME_CONFIG.court;
  const ballCfg = GAME_CONFIG.ball;
  const oppSide: CourtSide = playerSide === 1 ? -1 : 1;

  const power = clamp(rawPower, 0, 1);
  const jitterX = deterministicJitter(tick * 1.7 + ballPos.x * 13 + 3.1);
  const jitterZ = deterministicJitter(tick * 2.3 + ballPos.z * 19 + 7.7);

  // Allow pointer to extend ~1.35m outside sidelines so player has real risk of hitting OUT
  const maxAimX = court.halfWidth + 1.35;
  const aimWorldX = clamp(input.aimX * playerSide * maxAimX, -maxAimX, maxAimX);
  const depthNorm = clamp((input.aimDepth + 1) * 0.5, 0, 1); // 0 = near net, 1 = slightly past baseline

  // Bad timing -> NO slow-mo, weak deviated shot with real risk of hitting net or going out
  if (grade === 'bad') {
    const dev = spikeCfg.spikeBadDeviation;
    const targetX = clamp(aimWorldX + jitterX * dev, -(court.halfWidth + 2.4), court.halfWidth + 2.4);
    const targetZMag = clamp(
      3.5 + depthNorm * 5.8 + jitterZ * dev,
      1.6,
      court.halfLength + 2.6
    );
    const target: Vec3 = { x: targetX, y: ballCfg.radius, z: oppSide * targetZMag };
    const weakSpeed = spikeCfg.spikeMinSpeed * 0.9;
    // Lower net clearance so bad spikes can catch the net tape/mesh
    const velocity = solveDrivenShotVelocity(ballPos, target, weakSpeed, oppSide, court.netHeight - 0.35);
    const spin: Vec3 = { x: oppSide * 7, y: jitterX * 5, z: 0 };
    return finalizeSpikeLaunch(ballPos, velocity, spin, false);
  }

  // Perfect or Good timing -> power bar drives speed, downward angle, and distance!
  const goldBonus =
    grade === 'perfect' &&
    power >= spikeCfg.spikeGoldZoneStart &&
    power <= spikeCfg.spikeGoldZoneEnd;

  const baseSpeed = lerp(spikeCfg.spikeMinSpeed, spikeCfg.spikeMaxSpeed, power);
  const desiredSpeed = goldBonus ? baseSpeed * spikeCfg.spikeGoldSpeedBonus : baseSpeed;

  // Precision: gold zone = pinpoint, perfect = very tight, good = slightly wider spread
  const spread = goldBonus ? 0.04 : grade === 'perfect' ? 0.16 : 0.65;

  // Strategic Distance = f(aimDepth, power):
  // - power=0.0 -> 1.7m .. 3.9m (short / safe / slower near net)
  // - power=0.5 -> 3.0m .. 8.2m (balanced, controllable near lines)
  // - power=1.0 -> 4.9m .. 15.5m (full power rockets WAY past the 9.0m baseline -> OUT!)
  const minDistZ = lerp(1.7, 4.9, power);
  const depthSpanZ = lerp(2.2, 10.6, power);
  let targetZMag = minDistZ + depthNorm * depthSpanZ;

  // Gold zone topspin dips the ball sharply (-1.4m overshoot protection + steeper downward angle)
  if (goldBonus) {
    targetZMag = Math.max(2.1, targetZMag - 1.4);
  }

  targetZMag = clamp(targetZMag + jitterZ * spread, 1.6, court.halfLength + 6.5);
  const targetX = clamp(
    aimWorldX + jitterX * spread,
    -(court.halfWidth + 2.8),
    court.halfWidth + 2.8
  );

  const target: Vec3 = { x: targetX, y: ballCfg.radius, z: oppSide * targetZMag };
  // Stronger spikes drive tighter over the top tape with a steeper downward angle
  const minClearance = court.netHeight + (goldBonus ? 0.16 : lerp(0.38, 0.18, power));
  const velocity = solveDrivenShotVelocity(ballPos, target, desiredSpeed, oppSide, minClearance);
  const spin: Vec3 = {
    x: oppSide * lerp(10, goldBonus ? 24 : 20, power),
    y: jitterX * 3,
    z: 0,
  };

  return finalizeSpikeLaunch(ballPos, velocity, spin, goldBonus);
}

function finalizeSpikeLaunch(
  ballPos: Vec3,
  velocity: Vec3,
  spin: Vec3,
  goldBonus: boolean
): SpikeLaunchResult {
  const speedMs = lengthVec3(velocity);
  const speedKmh = Math.round(speedMs * 3.6);
  const tempBall: BallState = {
    position: { ...ballPos },
    velocity: { ...velocity },
    spin: { ...spin },
    inPlay: true,
    lastTouchedByTeam: null,
    lastTouchedByPlayerId: null,
    lastTouchType: 'spike',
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
      points: [],
    },
  };
  const pred = predictBallLanding(tempBall);
  return {
    velocity,
    spin,
    speedMs,
    speedKmh,
    goldBonus,
    predictedLanding: pred.landingPos,
    predictedInBounds: pred.willLand ? pred.inBounds : isPositionInBounds(pred.landingPos.x, pred.landingPos.z),
  };
}

/**
 * Selects bot spike timing grade and bar power directly according to difficulty.
 */
export function chooseBotSpikeParams(
  difficulty: BotDifficulty,
  aimDepth: number,
  tick: number,
  slotIndex: number
): { grade: TimingGrade; power: number } {
  const r1 = (deterministicJitter(tick * 2.1 + slotIndex * 11.3) + 1) * 0.5;
  const r2 = (deterministicJitter(tick * 3.7 + slotIndex * 5.9 + 19) + 1) * 0.5;
  const depthNorm = clamp((aimDepth + 1) * 0.5, 0, 1);

  if (difficulty === 'easy') {
    const grade: TimingGrade = r1 < 0.48 ? 'bad' : r1 < 0.85 ? 'good' : 'perfect';
    // Easy bots pick poorly calibrated power (often too soft or over-powered deep -> OUT)
    const power = r2 < 0.4 ? 0.2 + r2 * 0.4 : 0.72 + (r2 - 0.4) * 0.46;
    return { grade, power: clamp(power, 0.15, 1.0) };
  }

  if (difficulty === 'medium') {
    const grade: TimingGrade = r1 < 0.22 ? 'bad' : r1 < 0.68 ? 'good' : 'perfect';
    // Punchy power that creates decisive kills and occasional deep overshoots
    const safeMax = lerp(0.92, 0.78, depthNorm);
    const power = clamp(0.55 + r2 * (safeMax - 0.42), 0.45, 0.94);
    return { grade, power };
  }

  // Hard: frequent Perfect timing + smart power calibration (aims for gold zone when safe!)
  const grade: TimingGrade = r1 < 0.06 ? 'bad' : r1 < 0.32 ? 'good' : 'perfect';
  if (grade === 'perfect' && depthNorm <= 0.82) {
    // Hit inside the gold zone (0.75..0.90)
    const power = 0.76 + r2 * 0.13;
    return { grade, power };
  }
  const safePower = lerp(0.90, 0.68, depthNorm);
  return { grade, power: clamp(safePower + (r2 - 0.5) * 0.12, 0.52, 0.93) };
}

/**
 * Pure ballistic solver for the vertical Serve Toss controlled by Levantar (Right Click / K).
 * Uses the exact same gravity & air drag as live ball physics so the dashed preview matches
 * the launched ball's trajectory 1:1.
 */
export function computeServeTossVelocity(
  startPos: Vec3,
  targetPos: Vec3,
  heightLevel: number
): Vec3 {
  const srv = GAME_CONFIG.serve;
  const ballCfg = GAME_CONFIG.ball;
  const g = ballCfg.gravity;
  const drag = ballCfg.airDrag;

  const hNorm = clamp(heightLevel, srv.tossMinHeightLevel, srv.tossMaxHeightLevel);
  const peakY = lerp(srv.tossMinPeakY, srv.tossMaxPeakY, hNorm);
  const riseH = Math.max(0.35, peakY - startPos.y);
  const fallH = Math.max(0.35, peakY - ballCfg.radius);

  const tUp = Math.sqrt((2 * riseH) / g);
  const tDown = Math.sqrt((2 * fallH) / g);
  const totalT = Math.max(0.45, tUp + tDown);

  // Compensate mildly for linear air drag so peak height and landing spot stay faithful
  const vy = Math.sqrt(2 * g * riseH) * (1 + drag * tUp * 0.34);
  const horizComp = 1 + drag * totalT * 0.5;
  const vx = ((targetPos.x - startPos.x) / totalT) * horizComp;
  const vz = ((targetPos.z - startPos.z) / totalT) * horizComp;

  return { x: vx, y: vy, z: vz };
}

/**
 * Computes the exact dashed trajectory points for the serve toss preview using live kinematics.
 */
export function computeServeTossPreview(
  startPos: Vec3,
  targetPos: Vec3,
  heightLevel: number
): { points: Vec3[]; velocity: Vec3; peakY: number } {
  const velocity = computeServeTossVelocity(startPos, targetPos, heightLevel);
  const tempBall: BallState = {
    position: { ...startPos },
    velocity: { ...velocity },
    spin: { x: 0, y: 0, z: 0 },
    inPlay: true,
    lastTouchedByTeam: null,
    lastTouchedByPlayerId: null,
    lastTouchType: null,
    crossedNetSinceServe: false,
    isServeBall: true,
    simultaneousNetContest: false,
    prediction: {
      willLand: false,
      landingPos: { x: 0, y: 0, z: 0 },
      timeToLand: 0,
      landingSide: 1,
      inBounds: true,
      hitsNet: false,
      points: [],
    },
  };
  const pred = predictBallLanding(tempBall);
  let peakY = startPos.y;
  for (const pt of pred.points) {
    if (pt.y > peakY) peakY = pt.y;
  }
  return { points: pred.points, velocity, peakY };
}

/**
 * High-power Serve Spike solver (airborne spike hit during `serve_toss`).
 * Power scales with 3 factors: toss height level, player positioning, and contact timing.
 */
export function computeServeSpikeLaunch(
  ballPos: Vec3,
  server: PlayerState,
  playerSide: CourtSide,
  input: PlayerInput,
  tossHeightLevel: number,
  evalRes: SpikeContactEval,
  tick: number
): SpikeLaunchResult & { power: number } {
  const srv = GAME_CONFIG.serve;
  const court = GAME_CONFIG.court;
  const ballCfg = GAME_CONFIG.ball;
  const oppSide: CourtSide = playerSide === 1 ? -1 : 1;

  const hNorm = clamp(tossHeightLevel, 0, 1);
  const handPos = getSpikeHandPosition(server, playerSide);
  const posDist = distVec3(ballPos, handPos);
  const posQuality = 1 - clamp(posDist / GAME_CONFIG.touch.spike.attackSphereRadius, 0, 1);

  const timingMult =
    evalRes.grade === 'perfect' ? 1.0 : evalRes.grade === 'good' ? 0.86 : 0.56;

  // Height unlocks top power; positioning & timing determine how cleanly it's converted
  const rawPower = clamp((0.24 + hNorm * 0.56 + posQuality * 0.24) * timingMult, 0.14, 1.0);
  const goldBonus = evalRes.grade === 'perfect' && hNorm >= 0.72 && posQuality >= 0.45;

  const jitterX = deterministicJitter(tick * 1.9 + ballPos.x * 11 + 2.3);
  const jitterZ = deterministicJitter(tick * 2.5 + ballPos.z * 17 + 5.1);
  const maxAimX = court.halfWidth + 1.35;
  const aimWorldX = clamp(input.aimX * playerSide * maxAimX, -maxAimX, maxAimX);
  const depthNorm = clamp((input.aimDepth + 1) * 0.5, 0, 1);

  if (evalRes.grade === 'bad') {
    const dev = GAME_CONFIG.touch.spike.spikeBadDeviation;
    const target: Vec3 = {
      x: clamp(aimWorldX + jitterX * dev, -(court.halfWidth + 2.6), court.halfWidth + 2.6),
      y: ballCfg.radius,
      z: oppSide * clamp(3.6 + depthNorm * 6.5 + jitterZ * dev, 1.6, court.halfLength + 3.2),
    };
    const velocity = solveDrivenShotVelocity(
      ballPos,
      target,
      srv.jumpServeSpeedBad,
      oppSide,
      court.netHeight - 0.3
    );
    const spin: Vec3 = { x: oppSide * 8, y: jitterX * 5, z: 0 };
    return { ...finalizeSpikeLaunch(ballPos, velocity, spin, false), power: rawPower };
  }

  const baseSpeed = lerp(srv.serveSpikeMinSpeed, srv.serveSpikeMaxSpeed, rawPower);
  const desiredSpeed = goldBonus ? baseSpeed * 1.08 : baseSpeed;
  const spread = goldBonus ? 0.08 : evalRes.grade === 'perfect' ? 0.25 : 0.72;

  const minZ = lerp(2.8, 5.0, rawPower);
  const spanZ = lerp(3.4, 7.6, rawPower);
  let targetZMag = minZ + depthNorm * spanZ;
  if (goldBonus) targetZMag = Math.max(2.6, targetZMag - 1.1);
  targetZMag = clamp(targetZMag + jitterZ * spread, 1.8, court.halfLength + 4.8);

  const targetX = clamp(
    aimWorldX + jitterX * spread,
    -(court.halfWidth + 2.4),
    court.halfWidth + 2.4
  );
  const target: Vec3 = { x: targetX, y: ballCfg.radius, z: oppSide * targetZMag };
  const minClearance = court.netHeight + (goldBonus ? 0.18 : lerp(0.42, 0.2, rawPower));

  const velocity = solveDrivenShotVelocity(ballPos, target, desiredSpeed, oppSide, minClearance);
  const spin: Vec3 = {
    x: oppSide * lerp(11, goldBonus ? 24 : 20, rawPower),
    y: jitterX * 3.5,
    z: 0,
  };

  return { ...finalizeSpikeLaunch(ballPos, velocity, spin, goldBonus), power: rawPower };
}
