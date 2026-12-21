import { describe, expect, it } from 'vitest';
import type { MatchConfig, PlayerInput } from '../game/types';
import { createEmptyInput } from '../game/types';
import { MatchSim } from '../sim/MatchSim';

function createConfig(overrides: Partial<MatchConfig> = {}): MatchConfig {
  return {
    playerName: 'Matheus',
    teamFormat: 3,
    difficulty: 'medium',
    pointsPerSet: 15,
    bestOf: 3,
    switchSides: true,
    ...overrides,
  };
}

describe('MatchSim Rules, Touches, and Sets', () => {
  it('awards an ACE when a serve crosses the net and lands in-bounds untouched', () => {
    const sim = new MatchSim(createConfig());
    const s = sim.state;
    s.phase = 'rally';
    s.ball.inPlay = true;
    s.ball.isServeBall = true;
    s.ball.crossedNetSinceServe = true;
    s.ball.lastTouchedByTeam = 'A';
    s.ball.position = { x: 1.0, y: 0.3, z: -6.0 };
    s.ball.velocity = { x: 0, y: -5.0, z: 0 };

    const events = sim.step(new Map(), 1 / 60);
    expect(s.score.A).toBe(1);
    expect(s.stats.A.aces).toBe(1);
    expect(events.some((e) => e.type === 'point' && e.point?.reason === 'ace')).toBe(true);
  });

  it('awards point to opponent and logs error when ball lands OUT of bounds', () => {
    const sim = new MatchSim(createConfig());
    const s = sim.state;
    s.phase = 'rally';
    s.ball.inPlay = true;
    s.ball.isServeBall = false;
    s.ball.lastTouchedByTeam = 'A';
    s.ball.position = { x: 7.5, y: 0.28, z: -5.0 }; // well outside halfWidth=4.5
    s.ball.velocity = { x: 0, y: -4.0, z: 0 };

    const events = sim.step(new Map(), 1 / 60);
    expect(s.score.B).toBe(1);
    expect(s.stats.A.errors).toBe(1);
    expect(events.some((e) => e.type === 'point' && e.point?.reason === 'out_of_bounds')).toBe(true);
  });

  it('prevents the same player from touching the ball again until a teammate touches or the ball crosses the net', () => {
    const sim = new MatchSim(createConfig());
    const s = sim.state;
    const pA0 = s.players.find((p) => p.id === 'A-0')!;
    const pA1 = s.players.find((p) => p.id === 'A-1')!;
    s.phase = 'rally';
    s.currentSideTeam = 'A';
    s.teamTouchCount = 1;
    s.lastTouchPlayerId = pA0.id;

    pA0.position = { x: 0, y: 0, z: 4.0 };
    pA0.touchCooldown = 0;
    pA1.position = { x: 3.8, y: 0, z: 7.5 };
    s.ball.inPlay = true;
    s.ball.position = { x: 0.1, y: 1.1, z: 4.1 };
    s.ball.velocity = { x: 0, y: -1.0, z: 0 };

    // A-0 tries primary, secondary, and dive right next to the ball -> MUST NOT hit it or trigger double_touch!
    const inp = createEmptyInput();
    inp.primaryAction = true;
    inp.secondaryAction = true;
    inp.dive = true;
    const events1 = sim.step(new Map([[pA0.id, inp]]), 1 / 60);
    expect(events1.some((e) => e.type === 'touch')).toBe(false);
    expect(events1.some((e) => e.type === 'point' && e.point?.reason === 'double_touch')).toBe(false);
    expect(s.score.B).toBe(0);
    expect(s.teamTouchCount).toBe(1);

    // Once teammate A-1 takes touch #2, A-0 is unlocked and can hit touch #3!
    pA1.position = { x: 0.1, y: 0, z: 4.1 };
    pA1.touchCooldown = 0;
    s.ball.position = { x: 0.1, y: 1.5, z: 4.1 };
    s.ball.velocity = { x: 0, y: -0.5, z: 0 };
    const mateInp = createEmptyInput();
    mateInp.secondaryAction = true;
    const events2 = sim.step(new Map([[pA1.id, mateInp]]), 1 / 60);
    expect(events2.some((e) => e.type === 'touch' && e.touch?.playerId === pA1.id)).toBe(true);
    expect(s.lastTouchPlayerId).toBe(pA1.id);

    // Now A-0 can legally take touch #3!
    pA0.position = { x: 0.1, y: 0, z: 4.1 };
    pA0.diveTimer = 0;
    pA0.diveRecoveryTimer = 0;
    pA0.touchCooldown = 0;
    s.ball.position = { x: 0.1, y: 1.1, z: 4.1 };
    s.ball.velocity = { x: 0, y: -0.5, z: 0 };
    const hit3Inp = createEmptyInput();
    hit3Inp.primaryAction = true;
    const events3 = sim.step(new Map([[pA0.id, hit3Inp]]), 1 / 60);
    expect(events3.some((e) => e.type === 'touch' && e.touch?.playerId === pA0.id)).toBe(true);
    expect(s.teamTouchCount).toBe(3);
  });

  it('enforces the 4-touch rule (max 3 touches per team)', () => {
    const sim = new MatchSim(createConfig());
    const s = sim.state;
    const pA0 = s.players.find((p) => p.id === 'A-0')!;
    const pA1 = s.players.find((p) => p.id === 'A-1')!;
    s.phase = 'rally';
    s.currentSideTeam = 'A';
    s.teamTouchCount = 3; // Already used 3 touches!
    s.lastTouchPlayerId = pA1.id;

    pA0.position = { x: 0, y: 0, z: 4.0 };
    pA0.touchCooldown = 0;
    s.ball.inPlay = true;
    s.ball.position = { x: 0.1, y: 1.1, z: 4.1 };
    s.ball.velocity = { x: 0, y: -1.0, z: 0 };

    const inputs = new Map<string, PlayerInput>();
    const inp = createEmptyInput();
    inp.primaryAction = true;
    inputs.set(pA0.id, inp);

    const events = sim.step(inputs, 1 / 60);
    expect(s.score.B).toBe(1);
    expect(s.stats.A.errors).toBe(1);
    expect(events.some((e) => e.type === 'point' && e.point?.reason === 'four_touches')).toBe(true);
  });

  it('does not count a block as one of the team touches and allows blocker to touch next', () => {
    const sim = new MatchSim(createConfig());
    const s = sim.state;
    const blocker = s.players.find((p) => p.id === 'A-1')!;
    s.phase = 'rally';
    s.currentSideTeam = 'B';
    s.ball.inPlay = true;
    s.ball.lastTouchedByTeam = 'B';

    // Position blocker airborne right at the net
    blocker.position = { x: 0, y: 1.1, z: 0.75 };
    blocker.velocity = { x: 0, y: 0.5, z: 0 };
    blocker.isGrounded = false;
    blocker.isBlocking = true;
    blocker.touchCooldown = 0;

    // Opponent spike moving toward Team A (+Z) right into blocker's hands
    s.ball.position = { x: 0.05, y: 2.7, z: 0.35 };
    s.ball.velocity = { x: 0, y: -1.5, z: 12.0 };

    const events = sim.step(new Map(), 1 / 60);
    expect(events.some((e) => e.type === 'touch' && e.touch?.touchType === 'block')).toBe(true);
    expect(s.teamTouchCount).toBe(0);
    expect(s.lastTouchPlayerId).toBeNull();
    expect(s.ball.lastTouchType).toBe('block');
    expect(s.ball.velocity.z).toBeLessThan(0); // Deflected back toward Team B (-Z)
  });

  it('requires a 2-point lead to win a set, switches sides, and wins Best of 3 on 2 sets', () => {
    const sim = new MatchSim(createConfig({ pointsPerSet: 15, bestOf: 3, switchSides: true }));
    const s = sim.state;
    s.score.A = 14;
    s.score.B = 14;

    // 15-14 does NOT win the set yet
    sim.awardPoint('A', 'in_bounds', 'PONTO!', '', []);
    expect(s.setsWon.A).toBe(0);
    expect(s.phase).toBe('point_scored');

    // 16-14 wins Set 1!
    sim.awardPoint('A', 'in_bounds', 'PONTO!', '', []);
    expect(s.setsWon.A).toBe(1);
    expect(s.phase).toBe('set_over');
    expect(s.setHistory).toEqual([{ a: 16, b: 14 }]);

    // Advance timer through set_over into Set 2 -> sides should swap!
    const sideABefore = s.teamSides.A;
    for (let i = 0; i < 200; i++) {
      sim.step(new Map(), 1 / 60);
      if (s.phase === 'serve_ready') break;
    }
    expect(s.currentSet).toBe(2);
    expect(s.score.A).toBe(0);
    expect(s.score.B).toBe(0);
    expect(s.teamSides.A).toBe(-sideABefore);

    // Win Set 2 (15-10) -> Match Over!
    s.score.A = 14;
    s.score.B = 10;
    sim.awardPoint('A', 'in_bounds', 'PONTO!', '', []);
    expect(s.setsWon.A).toBe(2);
    expect(s.phase).toBe('match_over');
    expect(s.winner).toBe('A');
  });

  it('rotates server index on side-out and supports restartRally without altering score', () => {
    const sim = new MatchSim(createConfig({ teamFormat: 3 }));
    const s = sim.state;
    expect(s.servingTeam).toBe('A');
    expect(s.serverIndex.B).toBe(0);

    // Team B wins serve back (side-out) -> B rotates server index to 1
    sim.awardPoint('B', 'in_bounds', 'PONTO!', '', []);
    expect(s.servingTeam).toBe('B');
    expect(s.serverIndex.B).toBe(1);

    const scoreBefore = { ...s.score };
    sim.restartRally();
    expect(s.phase).toBe('serve_ready');
    expect(s.activeServerId).toBe('B-1');
    expect(s.score).toEqual(scoreBefore);
  });

  it('sets the ball toward the mouse target with variable power from the set power bar', () => {
    const runSet = (holdTicks: number, setTargetX: number, setTargetZ: number) => {
      const sim = new MatchSim(createConfig({ teamFormat: 3 }));
      const s = sim.state;
      const setter = s.players.find((p) => p.id === 'A-0')!;
      s.phase = 'rally';
      s.currentSideTeam = 'A';
      s.teamTouchCount = 1;
      s.lastTouchPlayerId = 'A-1';
      setter.position = { x: 0, y: 0, z: 3.5 };
      setter.touchCooldown = 0;

      // Hold secondary to charge the set power bar while ball floats above reach
      for (let i = 0; i < holdTicks; i++) {
        s.ball.inPlay = true;
        s.ball.position = { x: 0, y: 4.5, z: 3.5 };
        s.ball.velocity = { x: 0, y: 0, z: 0 };
        const inp = createEmptyInput();
        inp.secondaryHeld = true;
        inp.setTargetX = setTargetX;
        inp.setTargetZ = setTargetZ;
        sim.step(new Map([['A-0', inp]]), 1 / 60);
      }

      // Bring ball into ideal set height and release secondary
      s.ball.position = { x: 0, y: 1.75, z: 3.5 };
      s.ball.velocity = { x: 0, y: -0.5, z: 0 };
      const releaseInp = createEmptyInput();
      releaseInp.secondaryHeld = false;
      releaseInp.setTargetX = setTargetX;
      releaseInp.setTargetZ = setTargetZ;
      const events = sim.step(new Map([['A-0', releaseInp]]), 1 / 60);

      expect(events.some((e) => e.type === 'touch' && e.touch?.touchType === 'set')).toBe(true);
      return { vel: { ...s.ball.velocity }, pred: { ...s.ball.prediction.landingPos } };
    };

    // Quick low set aimed left near net vs high power set aimed right toward backcourt
    const quickLeft = runSet(5, -0.85, 0.05);
    const highRight = runSet(38, 0.85, 0.75);

    // High power bar must produce significantly higher upward velocity than low power bar (never a fixed default)
    expect(highRight.vel.y).toBeGreaterThan(quickLeft.vel.y + 3.0);
    // Horizontal direction follows mouse target (left -> negative X, right -> positive X)
    expect(quickLeft.vel.x).toBeLessThan(-1.5);
    expect(highRight.vel.x).toBeGreaterThan(1.0);
    // Depth follows mouse target (near net -> negative Z velocity toward net, backcourt -> positive Z velocity)
    expect(quickLeft.vel.z).toBeLessThan(-0.5);
    expect(highRight.vel.z).toBeGreaterThan(0.5);
  });

  it('executes a set immediately on contact while STILL holding the set button using current charged power', () => {
    const runHeldSet = (holdTicks: number, setTargetX: number, setTargetZ: number) => {
      const sim = new MatchSim(createConfig({ teamFormat: 3 }));
      const s = sim.state;
      const setter = s.players.find((p) => p.id === 'A-0')!;
      s.phase = 'rally';
      s.currentSideTeam = 'A';
      s.teamTouchCount = 1;
      s.lastTouchPlayerId = 'A-1';
      setter.position = { x: 0, y: 0, z: 3.5 };
      setter.touchCooldown = 0;

      // Hold secondary to build up charge while the incoming ball is still high
      for (let i = 0; i < holdTicks; i++) {
        s.ball.inPlay = true;
        s.ball.position = { x: 0, y: 4.5, z: 3.5 };
        s.ball.velocity = { x: 0, y: -1.5, z: 0 };
        const inp = createEmptyInput();
        inp.secondaryHeld = true;
        inp.setTargetX = setTargetX;
        inp.setTargetZ = setTargetZ;
        sim.step(new Map([['A-0', inp]]), 1 / 60);
      }
      expect(setter.setCharging).toBe(true);

      // Incoming ball arrives into set reach while player is STILL holding secondaryHeld = true!
      s.ball.position = { x: 0, y: 1.75, z: 3.5 };
      s.ball.velocity = { x: 0, y: -3.2, z: 0 };
      const stillHoldingInp = createEmptyInput();
      stillHoldingInp.secondaryHeld = true;
      stillHoldingInp.setTargetX = setTargetX;
      stillHoldingInp.setTargetZ = setTargetZ;
      const events = sim.step(new Map([['A-0', stillHoldingInp]]), 1 / 60);

      expect(events.some((e) => e.type === 'touch' && e.touch?.touchType === 'set')).toBe(true);
      expect(setter.setCharging).toBe(false);
      return { vel: { ...s.ball.velocity }, power: setter.releasedSetPower };
    };

    const lowHeld = runHeldSet(6, -0.8, 0.1);
    const highHeld = runHeldSet(38, 0.8, 0.7);

    expect(highHeld.power).toBeGreaterThan(lowHeld.power + 0.35);
    expect(highHeld.vel.y).toBeGreaterThan(lowHeld.vel.y + 3.0);
    expect(lowHeld.vel.x).toBeLessThan(-1.5);
    expect(highHeld.vel.x).toBeGreaterThan(1.0);
  });
});
