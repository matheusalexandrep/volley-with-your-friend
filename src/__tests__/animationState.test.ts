import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../game/config';
import {
  createEmptyInput,
  type BallState,
  type MatchConfig,
  type PlayerState,
} from '../game/types';
import { PlayerAnimator, type PlayerAnimContext } from '../render/PlayerAnimator';
import { MatchSim } from '../sim/MatchSim';
import { stepPlayer } from '../sim/PlayerSim';
import { getSpikeHandPosition, tryPlayerTouch } from '../sim/TouchSystem';

function makePlayer(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    id: 'A-0',
    name: 'Jogador',
    team: 'A',
    slotIndex: 0,
    controller: 'local',
    position: { x: 0, y: 0, z: 4.5 },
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
    setAimTarget: { x: 0, y: 0.04, z: 1.5 },
    lastAction: 'none',
    actionAnimTimer: 0,
    isBlocking: false,
    isFrontRow: true,
    carryContactTimer: 0,
    aiRole: 'All-Round',
    aiState: 'idle',
    aiTargetX: 0,
    aiTargetZ: 4.5,
    ...overrides,
  };
}

function makeCtx(overrides: Partial<PlayerAnimContext> = {}): PlayerAnimContext {
  return {
    phase: 'rally',
    courtSide: 1,
    ballPos: { x: 0, y: 2.2, z: -2.0 },
    ballVel: { x: 0, y: 0, z: 4.0 },
    ballInPlay: true,
    isActiveServer: false,
    serveCharging: false,
    serveCharge: 0,
    serveTossCharging: false,
    serveTossHeight: 0,
    serveAimTarget: { x: 0, y: 0.04, z: -5.5 },
    isChargingSpike: false,
    spikeChargePower: 0,
    spikeChargeGrade: null,
    ...overrides,
  };
}

describe('PlayerAnimator & Athletic Volleyball Footwork', () => {
  it('enters athletic low ready stance and tracks high/side ball with head gaze', () => {
    const anim = new PlayerAnimator(Math.PI, 0);
    const player = makePlayer();
    // Ball is high and to the right (+X world = local -X for yaw = π)
    const ctx = makeCtx({ ballPos: { x: 3.4, y: 4.8, z: -1.5 } });

    let cues = anim.step(player, 1 / 60, ctx);
    for (let i = 0; i < 25; i++) {
      cues = anim.step(player, 1 / 60, ctx);
    }

    expect(cues.state).toBe('ready_stance');
    // Knees bent & torso hinged forward in ready stance (never rigid upright!)
    expect(anim.pose.leftLegKneeX).toBeGreaterThan(0.32);
    expect(anim.pose.rightLegKneeX).toBeGreaterThan(0.32);
    expect(anim.pose.upperBody.x).toBeGreaterThan(0.14);
    expect(anim.pose.bodyY).toBeLessThan(0);
    // Head tilts upward (negative pitch) and turns toward the ball's side
    expect(anim.pose.head.x).toBeLessThan(-0.2);
    expect(anim.pose.head.y).toBeLessThan(-0.15);
  });

  it('keeps shoulders squared toward net during lateral strafe & net shuffle (PlayerSim + Animator)', () => {
    const player = makePlayer({ position: { x: 0, y: 0, z: 1.8 }, facingYaw: Math.PI });
    const anim = new PlayerAnimator(Math.PI, 0);
    const input = { ...createEmptyInput(), moveX: 1, moveZ: 0 };

    let lastCues = anim.step(player, 1 / 60, makeCtx());
    for (let i = 0; i < 18; i++) {
      stepPlayer(player, input, 1 / 60, { courtSide: 1 });
      lastCues = anim.step(player, 1 / 60, makeCtx());
    }

    // Player near net moving sideways stays mostly facing net (~π ± 0.45 rad), NOT turned 90° sideways
    const diffFromNet = Math.abs(Math.atan2(Math.sin(player.facingYaw - Math.PI), Math.cos(player.facingYaw - Math.PI)));
    expect(diffFromNet).toBeLessThan(0.5);
    expect(lastCues.locomotionMode).toBe('strafe');
  });

  it('detects jump approach near net, hard braking, and cushioned landing shock absorption', () => {
    const anim = new PlayerAnimator(Math.PI, 0);
    // Fast forward approach toward the net (-Z for courtSide +1)
    const player = makePlayer({
      position: { x: 0, y: 0, z: 3.4 },
      velocity: { x: 0, y: 0, z: -5.5 },
      facingYaw: Math.PI,
    });

    let cues = anim.step(player, 1 / 60, makeCtx());
    for (let i = 0; i < 12; i++) {
      cues = anim.step(player, 1 / 60, makeCtx());
    }
    expect(cues.state).toBe('approach');
    expect(cues.locomotionMode).toBe('approach');
    // Arms draw back during approach anticipation
    expect(anim.pose.leftArmShoulder.x).toBeGreaterThan(0.15);

    // Sudden hard deceleration triggers brake cue & stops skating
    player.velocity.z = -1.6;
    const brakeCues = anim.step(player, 1 / 60, makeCtx());
    expect(brakeCues.justBrakedHard).toBe(true);
    expect(brakeCues.locomotionMode).toBe('brake');

    // Jump & fall back onto the sand -> triggers cushioned landing absorb!
    player.isGrounded = false;
    player.position.y = 1.1;
    player.velocity = { x: 0, y: -6.8, z: 0 };
    anim.step(player, 1 / 60, makeCtx());

    player.isGrounded = true;
    player.position.y = 0;
    player.velocity = { x: 0, y: 0, z: 0 };
    const landCues = anim.step(player, 1 / 60, makeCtx());
    expect(landCues.justLanded).toBe(true);
    expect(landCues.landingImpactSpeed).toBeGreaterThan(6.0);
    // Step a couple frames into absorption peak
    let postLand = landCues;
    for (let i = 0; i < 4; i++) {
      postLand = anim.step(player, 1 / 60, makeCtx());
    }
    expect(postLand.state).toBe('landing_absorb');
    expect(anim.pose.bodyY).toBeLessThan(-0.07);
  });

  it('animates serve preparation, synchronized toss release, overhand float serve, and underhand serve', () => {
    const anim = new PlayerAnimator(Math.PI, 0);
    const server = makePlayer({ position: { x: 0, y: 0, z: 9.4 }, facingYaw: Math.PI });

    // 1. Toss height charge crouch
    const prepCtx = makeCtx({
      phase: 'serve_ready',
      isActiveServer: true,
      serveTossCharging: true,
      serveTossHeight: 0.85,
      ballInPlay: false,
    });
    let cues = anim.step(server, 1 / 60, prepCtx);
    for (let i = 0; i < 15; i++) cues = anim.step(server, 1 / 60, prepCtx);
    expect(cues.state).toBe('serve_prep');
    expect(anim.pose.leftLegKneeX).toBeGreaterThan(0.5);

    // 2. Toss release sweeps dominant hand smoothly up
    server.lastAction = 'set';
    server.actionAnimTimer = 0.34;
    const tossCtx = makeCtx({
      phase: 'serve_toss',
      isActiveServer: true,
      ballPos: { x: 0.3, y: 3.2, z: 8.9 },
    });
    for (let i = 0; i < 10; i++) {
      server.actionAnimTimer = Math.max(0.01, server.actionAnimTimer - 1 / 60);
      cues = anim.step(server, 1 / 60, tossCtx);
    }
    expect(cues.state).toBe('serve_toss_release');
    expect(anim.pose.leftArmShoulder.x).toBeLessThan(-1.4);

    // 3. Grounded strike right out of serve_toss triggers overhand float serve swing!
    server.lastAction = 'serve_underhand';
    server.actionAnimTimer = 0.42;
    const rallyCtx = makeCtx({ phase: 'rally', isActiveServer: true });
    cues = anim.step(server, 1 / 60, rallyCtx);
    expect(cues.state).toBe('serve_overhand_swing');
  });

  it('supports set charge, front set, back set arch, and airborne jump set without breaking tip', () => {
    const anim = new PlayerAnimator(Math.PI, 0);
    const setter = makePlayer({
      position: { x: 0, y: 0, z: 3.0 },
      facingYaw: Math.PI,
      setCharging: true,
      setCharge: 0.75,
    });

    // Charge stance crouches with hands overhead
    let cues = anim.step(setter, 1 / 60, makeCtx());
    for (let i = 0; i < 15; i++) cues = anim.step(setter, 1 / 60, makeCtx());
    expect(cues.state).toBe('set_charge');
    expect(anim.pose.leftArmShoulder.x).toBeLessThan(-1.6);

    // Back-set detection: target behind facingYaw (z = 6.5 is behind z = 3.0 when facing -Z)
    setter.setCharging = false;
    setter.setAimTarget = { x: 0, y: 0.04, z: 6.5 };
    setter.lastAction = 'set';
    setter.actionAnimTimer = 0.4;
    for (let i = 0; i < 10; i++) {
      setter.actionAnimTimer = Math.max(0.01, setter.actionAnimTimer - 1 / 60);
      cues = anim.step(setter, 1 / 60, makeCtx());
    }
    expect(cues.state).toBe('set_release');
    expect(cues.setVariant).toBe('back');
    expect(anim.pose.upperBody.x).toBeLessThan(-0.12); // Authentic back-set arch!

    // TouchSystem: airborne secondary on 2nd touch aiming back on own court -> Jump Set ('set')
    const airSetter = makePlayer({
      position: { x: 0, y: 0.85, z: 2.6 },
      isGrounded: false,
      secondaryBufferTimer: 0.15,
      setAimTarget: { x: -2.0, y: 0.04, z: 1.5 },
    });
    const ball: BallState = {
      position: { x: 0, y: 2.75, z: 2.4 },
      velocity: { x: 0, y: -1.0, z: 0 },
      spin: { x: 0, y: 0, z: 0 },
      inPlay: true,
      lastTouchedByTeam: 'A',
      lastTouchedByPlayerId: 'A-1',
      lastTouchType: 'bump',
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
    const jumpSetInp = { ...createEmptyInput(), secondaryAction: true, setTargetZ: 0.35 };
    const jumpSetRes = tryPlayerTouch(airSetter, jumpSetInp, 1, ball, [airSetter], 1, 3, 100);
    expect(jumpSetRes?.touchType).toBe('set');

    // Near net with opponent aim -> still Tip ('tip')!
    airSetter.position.z = 1.0;
    ball.position.z = 1.0;
    const tipInp = { ...createEmptyInput(), secondaryAction: true, setTargetZ: 0.0 };
    const tipRes = tryPlayerTouch(airSetter, tipInp, 1, ball, [airSetter], 2, 3, 101);
    expect(tipRes?.touchType).toBe('tip');
  });

  it('transitions cleanly through 3-stage dive (launch -> slide -> push-up recovery) and directional bump', () => {
    const anim = new PlayerAnimator(Math.PI, 0);
    const defender = makePlayer();

    // Stage 1: dive launch
    defender.diveTimer = GAME_CONFIG.player.diveDuration * 0.9;
    expect(anim.step(defender, 1 / 60, makeCtx()).state).toBe('dive_launch');

    // Stage 2: dive slide
    defender.diveTimer = GAME_CONFIG.player.diveDuration * 0.3;
    const slideCues = anim.step(defender, 1 / 60, makeCtx());
    expect(slideCues.state).toBe('dive_slide');
    expect(slideCues.isSlidingDive).toBe(true);

    // Stage 3: push-up recovery
    defender.diveTimer = 0;
    defender.diveRecoveryTimer = GAME_CONFIG.player.diveRecovery * 0.8;
    expect(anim.step(defender, 1 / 60, makeCtx()).state).toBe('dive_recover');

    // Bump platform with directional tilt
    defender.diveRecoveryTimer = 0;
    defender.lastAction = 'bump';
    defender.actionAnimTimer = 0.36;
    const bumpCtx = makeCtx({ ballVel: { x: 4.5, y: 8.5, z: -2.0 } });
    let cues = anim.step(defender, 1 / 60, bumpCtx);
    for (let i = 0; i < 8; i++) {
      defender.actionAnimTimer = Math.max(0.01, defender.actionAnimTimer - 1 / 60);
      cues = anim.step(defender, 1 / 60, bumpCtx);
    }
    expect(cues.state).toBe('bump_receive');
    // Both arms straight & pressed inward forming forearm platform
    expect(Math.abs(anim.pose.leftArmElbow.x)).toBeLessThan(0.5);
    expect(anim.pose.leftArmShoulder.z).toBeGreaterThan(0.1);
    expect(anim.pose.rightArmShoulder.z).toBeLessThan(-0.1);
  });

  it('holds bow-and-arrow coil during 2-stage spikeCharge and only whips + emits swing arc on release', () => {
    const cfg: MatchConfig = {
      playerName: 'Spiker',
      teamFormat: 3,
      difficulty: 'medium',
      pointsPerSet: 15,
      bestOf: 1,
      switchSides: false,
    };
    const sim = new MatchSim(cfg);
    const s = sim.state;
    const p = s.players.find((pl) => pl.id === 'A-0')!;
    s.phase = 'rally';
    s.currentSideTeam = 'A';
    s.teamTouchCount = 2;
    s.lastTouchPlayerId = 'A-1';
    p.position = { x: 0, y: 1.25, z: 1.5 };
    p.velocity = { x: 0, y: 0, z: 0 };
    p.isGrounded = false;
    s.ball.inPlay = true;
    s.ball.position = getSpikeHandPosition(p, 1);
    s.ball.velocity = { x: 0, y: -0.2, z: 0 };

    const anim = new PlayerAnimator(Math.PI, 0);

    // Trigger Stage 2 spike charge
    const clickInp = { ...createEmptyInput(), primaryAction: true, primaryHeld: true };
    sim.step(new Map([['A-0', clickInp]]), 1 / 60, 1 / 60);
    expect(s.spikeCharge).not.toBeNull();
    // Simulation holds actionAnimTimer at 0 while coiled!
    expect(p.actionAnimTimer).toBe(0);

    // Step animator while charging power -> bow-and-arrow coil!
    const chargeCtx = makeCtx({
      isChargingSpike: true,
      spikeChargePower: 0.72,
      spikeChargeGrade: 'perfect',
    });
    let chargeCues = anim.step(p, 1 / 60, chargeCtx);
    for (let i = 0; i < 15; i++) chargeCues = anim.step(p, 1 / 60, chargeCtx);
    expect(chargeCues.state).toBe('spike_charge');
    expect(chargeCues.swingArcIntensity).toBe(0);
    expect(anim.pose.upperBody.x).toBeLessThan(-0.2); // Arched back!
    expect(anim.pose.upperBody.y).toBeLessThan(-0.35); // Coiled shoulder open!

    // Advance past 35ms debounce then release primary -> unleashes explosive whip!
    const holdInp = { ...createEmptyInput(), primaryHeld: true };
    for (let i = 0; i < 5; i++) sim.step(new Map([['A-0', holdInp]]), 1 / 120, 1 / 60);
    sim.step(new Map([['A-0', { ...createEmptyInput(), primaryHeld: false }]]), 1 / 120, 1 / 60);
    expect(s.spikeCharge).toBeNull();
    expect(p.actionAnimTimer).toBeGreaterThan(0.4);

    // Animator fires spike_swing with visible swing arc!
    let swingCues = anim.step(p, 1 / 60, makeCtx());
    for (let i = 0; i < 5; i++) {
      p.actionAnimTimer = Math.max(0.01, p.actionAnimTimer - 1 / 60);
      swingCues = anim.step(p, 1 / 60, makeCtx());
    }
    expect(swingCues.state).toBe('spike_swing');
    expect(swingCues.swingArcIntensity).toBeGreaterThan(0.2);
  });

  it('prioritizes block contact recoil over static block_jump and distinguishes 1-handed tip_dink', () => {
    const anim = new PlayerAnimator(Math.PI, 0);
    const blocker = makePlayer({
      position: { x: 0, y: 1.0, z: 0.8 },
      isGrounded: false,
      isBlocking: true,
    });
    expect(anim.step(blocker, 1 / 60, makeCtx()).state).toBe('block_jump');

    // Upon stuffing a ball, block_contact takes priority even while isBlocking is still true!
    blocker.lastAction = 'block';
    blocker.actionAnimTimer = 0.4;
    expect(anim.step(blocker, 1 / 60, makeCtx()).state).toBe('block_contact');

    // Dedicated 1-handed tip_dink
    const tipper = makePlayer({
      position: { x: 0, y: 1.05, z: 1.4 },
      isGrounded: false,
      isBlocking: false,
      lastAction: 'tip',
      actionAnimTimer: 0.35,
    });
    let tipCues = anim.step(tipper, 1 / 60, makeCtx());
    for (let i = 0; i < 8; i++) tipCues = anim.step(tipper, 1 / 60, makeCtx());
    expect(tipCues.state).toBe('tip_dink');
    // Dominant hand high overhead, guide hand low for balance (distinct from 2-handed set!)
    expect(anim.pose.leftArmShoulder.x).toBeLessThan(-1.8);
    expect(anim.pose.rightArmShoulder.x).toBeGreaterThan(-1.2);
  });
});
