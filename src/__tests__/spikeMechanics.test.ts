import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../game/config';
import { createEmptyInput, type MatchConfig } from '../game/types';
import { MatchSim } from '../sim/MatchSim';
import { computeSpikeLaunch, getSpikeHandPosition } from '../sim/TouchSystem';

function makeSim(spikeSlowMo = true): MatchSim {
  const cfg: MatchConfig = {
    playerName: 'Spiker',
    teamFormat: 3,
    difficulty: 'medium',
    pointsPerSet: 15,
    bestOf: 3,
    switchSides: false,
  };
  const sim = new MatchSim(cfg);
  sim.spikeSlowMoEnabled = spikeSlowMo;
  return sim;
}

describe('2-Stage Spike Mechanics (Timing + Slow-Mo + Power Bar)', () => {
  it('triggers 1s slow-mo with gold zone on PERFECT timing, pins ball to hand, and launches on release', () => {
    const sim = makeSim(true);
    const s = sim.state;
    const p = s.players.find((pl) => pl.id === 'A-0')!;

    s.phase = 'rally';
    s.currentSideTeam = 'A';
    s.teamTouchCount = 2;
    s.lastTouchPlayerId = 'A-1';

    // Position player airborne near net right at jump apex (vy = 0)
    p.position = { x: 0, y: 1.25, z: 1.5 };
    p.velocity = { x: 0, y: 0, z: 0 };
    p.isGrounded = false;
    p.touchCooldown = 0;

    // Place ball right at ideal hand contact spot -> PERFECT timing!
    const handPos = getSpikeHandPosition(p, 1);
    s.ball.inPlay = true;
    s.ball.position = { ...handPos };
    s.ball.velocity = { x: 0, y: -0.4, z: 0 };

    const clickInp = createEmptyInput();
    clickInp.primaryAction = true;
    clickInp.primaryHeld = true;
    clickInp.aimX = 0.2;
    clickInp.aimDepth = 0.2;

    const events1 = sim.step(new Map([['A-0', clickInp]]), 1 / 60, 1 / 60);
    expect(events1.some((e) => e.type === 'spike_timing' && e.grade === 'perfect')).toBe(true);
    expect(s.spikeCharge).not.toBeNull();
    expect(s.spikeCharge!.useSlowMo).toBe(true);
    expect(s.spikeCharge!.durationSec).toBe(GAME_CONFIG.touch.spike.spikeSlowMoDuration);
    expect(s.spikeCharge!.hasGoldZone).toBe(true);

    // Hold for ~0.82s real time (inside 75%..90% gold zone!) at slowed simDt (0.5x)
    const holdInp = createEmptyInput();
    holdInp.primaryHeld = true;
    holdInp.aimX = 0.2;
    holdInp.aimDepth = 0.2;
    const slowScale = GAME_CONFIG.touch.spike.spikeSlowMoTimeScale;
    for (let i = 0; i < 49; i++) {
      sim.step(new Map([['A-0', holdInp]]), (1 / 60) * slowScale, 1 / 60);
    }
    expect(s.spikeCharge).not.toBeNull();
    expect(s.spikeCharge!.power).toBeGreaterThanOrEqual(0.75);
    expect(s.spikeCharge!.power).toBeLessThanOrEqual(0.90);

    // Release primary -> fires PERFECT SPIKE with gold bonus!
    const releaseInp = createEmptyInput();
    releaseInp.primaryHeld = false;
    releaseInp.aimX = 0.2;
    releaseInp.aimDepth = 0.2;
    const releaseEvents = sim.step(new Map([['A-0', releaseInp]]), (1 / 60) * slowScale, 1 / 60);

    expect(s.spikeCharge).toBeNull();
    expect(s.postSpikeSlowMoTimer).toBeCloseTo(GAME_CONFIG.touch.spike.postSpikeSlowMoDuration, 2);
    const touchEv = releaseEvents.find((e) => e.type === 'touch')?.touch;
    expect(touchEv).toBeDefined();
    expect(touchEv!.touchType).toBe('spike');
    expect(touchEv!.goldBonus).toBe(true);
    expect(touchEv!.speedKmh).toBeGreaterThan(95);
    expect(s.ball.velocity.z).toBeLessThan(-10);
  });

  it('does NOT trigger slow-mo on BAD timing and fires an immediate weak spike', () => {
    const sim = makeSim(true);
    const s = sim.state;
    const p = s.players.find((pl) => pl.id === 'A-0')!;

    s.phase = 'rally';
    s.currentSideTeam = 'A';
    s.teamTouchCount = 2;
    s.lastTouchPlayerId = 'A-1';

    // Player rising rapidly early AND ball well below hand height -> BAD timing (> 0.15s offset)
    p.position = { x: 0, y: 0.7, z: 1.5 };
    p.velocity = { x: 0, y: 6.5, z: 0 };
    p.isGrounded = false;
    p.touchCooldown = 0;

    const handPos = getSpikeHandPosition(p, 1);
    s.ball.inPlay = true;
    s.ball.position = { x: handPos.x + 1.35, y: handPos.y - 1.35, z: handPos.z };
    s.ball.velocity = { x: 0, y: -1.0, z: 0 };

    const clickInp = createEmptyInput();
    clickInp.primaryAction = true;
    clickInp.primaryHeld = true;

    const events = sim.step(new Map([['A-0', clickInp]]), 1 / 60, 1 / 60);
    expect(s.spikeCharge).toBeNull();
    const touchEv = events.find((e) => e.type === 'touch')?.touch;
    expect(touchEv).toBeDefined();
    expect(touchEv!.grade).toBe('bad');
  });

  it('emits MISS without touching the ball when attacking out of reach', () => {
    const sim = makeSim(true);
    const s = sim.state;
    const p = s.players.find((pl) => pl.id === 'A-0')!;

    s.phase = 'rally';
    s.currentSideTeam = 'A';
    s.teamTouchCount = 2;
    p.position = { x: 0, y: 1.1, z: 1.5 };
    p.isGrounded = false;

    s.ball.inPlay = true;
    s.ball.position = { x: 3.8, y: 3.0, z: 4.5 }; // far outside attack sphere
    s.ball.velocity = { x: 0, y: 1.0, z: 0 };

    const clickInp = createEmptyInput();
    clickInp.primaryAction = true;
    const events = sim.step(new Map([['A-0', clickInp]]), 1 / 60, 1 / 60);

    expect(s.spikeCharge).toBeNull();
    expect(events.some((e) => e.type === 'spike_miss')).toBe(true);
    expect(events.some((e) => e.type === 'touch')).toBe(false);
    expect(p.lastAction).toBe('spike');
  });

  it('scales spike speed & landing depth with power and overshoots OUT when aiming deep at max power', () => {
    const startPos = { x: 0, y: 3.1, z: 1.2 };
    const deepAim = { ...createEmptyInput(), aimX: 0, aimDepth: 0.95 };

    const lowPower = computeSpikeLaunch(startPos, 1, deepAim, 'perfect', 0.15, 100);
    const midPower = computeSpikeLaunch(startPos, 1, deepAim, 'perfect', 0.55, 100);
    const maxPower = computeSpikeLaunch(startPos, 1, deepAim, 'perfect', 1.0, 100);

    // Speed grows clearly with power
    expect(midPower.speedMs).toBeGreaterThan(lowPower.speedMs + 3.0);
    expect(maxPower.speedMs).toBeGreaterThan(midPower.speedMs + 3.0);

    // Landing distance grows clearly with power (deep + max power goes OUT past 9.0m!)
    expect(Math.abs(lowPower.predictedLanding.z)).toBeLessThan(5.8);
    expect(Math.abs(midPower.predictedLanding.z)).toBeGreaterThan(
      Math.abs(lowPower.predictedLanding.z) + 1.5
    );
    expect(lowPower.predictedInBounds).toBe(true);
    expect(Math.abs(maxPower.predictedLanding.z)).toBeGreaterThan(GAME_CONFIG.court.halfLength);
    expect(maxPower.predictedInBounds).toBe(false);
  });

  it('uses fast 0.4s bar without slow-mo when spikeSlowMoEnabled is false, and bots do not trigger slow-mo', () => {
    const sim = makeSim(false);
    const s = sim.state;
    const p = s.players.find((pl) => pl.id === 'A-0')!;
    s.phase = 'rally';
    s.currentSideTeam = 'A';
    s.teamTouchCount = 2;
    p.position = { x: 0, y: 1.25, z: 1.5 };
    p.velocity = { x: 0, y: 0, z: 0 };
    p.isGrounded = false;

    s.ball.inPlay = true;
    s.ball.position = getSpikeHandPosition(p, 1);
    s.ball.velocity = { x: 0, y: 0, z: 0 };

    const inp = createEmptyInput();
    inp.primaryAction = true;
    inp.primaryHeld = true;
    sim.step(new Map([['A-0', inp]]), 1 / 60, 1 / 60);

    expect(s.spikeCharge).not.toBeNull();
    expect(s.spikeCharge!.useSlowMo).toBe(false);
    expect(s.spikeCharge!.durationSec).toBe(GAME_CONFIG.touch.spike.spikeNoSlowMoDuration);

    // Bot spike test: never triggers slow-mo when botSpikesTriggerSlowMo === false
    const botSim = makeSim(true);
    const bs = botSim.state;
    const bot = bs.players.find((pl) => pl.id === 'B-1')!;
    bs.phase = 'rally';
    bs.currentSideTeam = 'B';
    bs.teamTouchCount = 2;
    bot.position = { x: 0, y: 1.25, z: -1.5 };
    bot.velocity = { x: 0, y: 0, z: 0 };
    bot.isGrounded = false;
    bs.ball.inPlay = true;
    bs.ball.position = getSpikeHandPosition(bot, -1);
    bs.ball.velocity = { x: 0, y: 0, z: 0 };

    const botInp = createEmptyInput();
    botInp.primaryAction = true;
    const botEvents = botSim.step(new Map([['B-1', botInp]]), 1 / 60, 1 / 60);
    expect(bs.spikeCharge).toBeNull();
    expect(bs.postSpikeSlowMoTimer).toBeCloseTo(GAME_CONFIG.touch.spike.postSpikeSlowMoDuration, 2);
    expect(botEvents.some((e) => e.type === 'touch' && e.touch?.touchType === 'spike')).toBe(true);
  });
});
