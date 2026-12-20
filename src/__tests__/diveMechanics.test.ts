import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../game/config';
import { createEmptyInput, type MatchConfig } from '../game/types';
import { MatchSim } from '../sim/MatchSim';
import { stepPlayer } from '../sim/PlayerSim';
import { getDiveContactCenter, tryPlayerTouch } from '../sim/TouchSystem';

function createConfig(overrides: Partial<MatchConfig> = {}): MatchConfig {
  return {
    playerName: 'Tester',
    teamFormat: 2,
    difficulty: 'medium',
    pointsPerSet: 15,
    bestOf: 3,
    switchSides: false,
    ...overrides,
  };
}

describe('Dive Mechanics (Reach & Mouse Targeting)', () => {
  it('rejects balls outside the tightened dive reach, behind the diver, or high above the sand', () => {
    const sim = new MatchSim(createConfig({ teamFormat: 2 }));
    const s = sim.state;
    const diver = s.players.find((p) => p.id === 'A-0')!;
    const teammates = s.players.filter((p) => p.team === 'A');

    s.phase = 'rally';
    diver.position = { x: 0, y: 0, z: 5.0 };
    diver.isGrounded = true;
    diver.diveTimer = 0.25;
    diver.diveDirX = 0;
    diver.diveDirZ = -1; // diving forward toward net (-Z)
    diver.touchCooldown = 0;

    const inp = createEmptyInput();
    inp.setTargetX = -0.5;
    inp.setTargetZ = 0.3;

    // 1. Far sideways ball (2.2m away — previously caught by 2.85m diveReach!) -> MUST miss
    s.ball.position = { x: 2.2, y: 0.55, z: 5.0 };
    s.ball.velocity = { x: 0, y: -2, z: 0 };
    expect(tryPlayerTouch(diver, inp, 1, s.ball, teammates, 0, 2, 10)).toBeNull();

    // 2. Ball behind the diver's feet (1.3m behind hips -> 1.65m from forward-shifted contact center) -> MUST miss
    s.ball.position = { x: 0, y: 0.55, z: 6.3 };
    expect(tryPlayerTouch(diver, inp, 1, s.ball, teammates, 0, 2, 11)).toBeNull();

    // 3. High overhead ball (2.0m above sand — previously caught by 2.25m!) -> MUST miss
    const center = getDiveContactCenter(diver);
    s.ball.position = { x: center.x, y: 2.0, z: center.z };
    expect(tryPlayerTouch(diver, inp, 1, s.ball, teammates, 0, 2, 12)).toBeNull();

    // 4. Low ball right in front of outstretched diving arms (1.5m ahead of hips, y = 0.55m) -> MUST connect!
    s.ball.position = { x: 0, y: 0.55, z: 3.5 };
    const hit = tryPlayerTouch(diver, inp, 1, s.ball, teammates, 0, 2, 13);
    expect(hit).not.toBeNull();
    expect(hit!.touchType).toBe('bump');
  });

  it('does not magically lift balls off the sand from outside dive reach', () => {
    const sim = new MatchSim(createConfig({ teamFormat: 2 }));
    const s = sim.state;
    const diver = s.players.find((p) => p.id === 'A-0')!;
    const mate = s.players.find((p) => p.id === 'A-1')!;

    s.phase = 'rally';
    s.currentSideTeam = 'A';
    s.teamTouchCount = 0;
    s.ball.inPlay = true;
    s.ball.lastTouchedByTeam = 'B';
    diver.position = { x: 0, y: 0, z: 5.0 };
    diver.diveTimer = 0.25;
    diver.diveDirX = 0;
    diver.diveDirZ = -1;
    diver.touchCooldown = 0;
    mate.position = { x: -4.0, y: 0, z: 8.0 };

    // Ball dropping into the sand 2.2m to the side of the diver -> point for Team B, NOT saved!
    s.ball.position = { x: 2.2, y: GAME_CONFIG.ball.radius + 0.02, z: 5.0 };
    s.ball.velocity = { x: 0, y: -8.0, z: 0 };

    const events = sim.step(new Map(), 1 / 60);
    expect(events.some((e) => e.type === 'point' && e.point?.winner === 'B')).toBe(true);
    expect(events.some((e) => e.type === 'touch')).toBe(false);
  });

  it('aims human dive saves toward the mouse cursor on own court instead of locking onto the teammate', () => {
    const sim = new MatchSim(createConfig({ teamFormat: 2 }));
    const s = sim.state;
    const diver = s.players.find((p) => p.id === 'A-0')!;
    const mate = s.players.find((p) => p.id === 'A-1')!;
    const teammates = s.players.filter((p) => p.team === 'A');

    s.phase = 'rally';
    diver.controller = 'local';
    diver.position = { x: 0, y: 0, z: 5.5 };
    diver.isGrounded = true;
    diver.diveTimer = 0.25;
    diver.diveDirX = 0;
    diver.diveDirZ = -1;
    diver.touchCooldown = 0;

    // Place teammate far on the RIGHT side of own court
    mate.position = { x: 3.4, y: 0, z: 2.0 };

    // Aim mouse far to the LEFT side of own court (setTargetX = -0.85, setTargetZ = 0.35)
    const inp = createEmptyInput();
    inp.setTargetX = -0.85;
    inp.setTargetZ = 0.35;
    inp.aimDepth = -1.0;

    // Update player.setAimTarget via stepPlayer (same path as live gameplay)
    stepPlayer(diver, inp, 1 / 60, { courtSide: 1 });
    expect(diver.setAimTarget.x).toBeLessThan(-3.0);

    // Place ball right at dive contact center
    const center = getDiveContactCenter(diver);
    s.ball.position = { x: center.x, y: 0.55, z: center.z };
    s.ball.velocity = { x: 0, y: -1.5, z: 0 };

    const outcome = tryPlayerTouch(diver, inp, 1, s.ball, teammates, 0, 2, 20);
    expect(outcome).not.toBeNull();
    // Ball MUST launch LEFT toward mouse cursor, NOT right toward teammate!
    expect(outcome!.newVelocity.x).toBeLessThan(-1.5);
  });

  it('sends human dive saves across the net to the opponent-court mouse cursor when aiming over the net', () => {
    const sim = new MatchSim(createConfig({ teamFormat: 2 }));
    const s = sim.state;
    const diver = s.players.find((p) => p.id === 'A-0')!;
    const mate = s.players.find((p) => p.id === 'A-1')!;
    const teammates = s.players.filter((p) => p.team === 'A');

    s.phase = 'rally';
    diver.controller = 'local';
    diver.position = { x: 0, y: 0, z: 5.5 };
    diver.isGrounded = true;
    diver.diveTimer = 0.25;
    diver.diveDirX = 0;
    diver.diveDirZ = -1;
    diver.touchCooldown = 0;
    mate.position = { x: 3.4, y: 0, z: 2.0 };

    // Mouse pointed over the net onto opponent's left backcourt (setTargetZ = 0 sentinel)
    const inp = createEmptyInput();
    inp.setTargetZ = 0;
    inp.aimX = -0.7;
    inp.aimDepth = 0.55;

    const center = getDiveContactCenter(diver);
    s.ball.position = { x: center.x, y: 0.55, z: center.z };
    s.ball.velocity = { x: 0, y: -1.5, z: 0 };

    const outcome = tryPlayerTouch(diver, inp, 1, s.ball, teammates, 0, 2, 24);
    expect(outcome).not.toBeNull();
    // Must cross net (-Z for side +1) and head left (-X) toward cursor, NOT toward teammate at +3.4!
    expect(outcome!.newVelocity.z).toBeLessThan(-5.0);
    expect(outcome!.newVelocity.x).toBeLessThan(-1.5);
  });

  it('lunges toward mouse when Shift is pressed without WASD, and keeps WASD direction when held', () => {
    const sim = new MatchSim(createConfig({ teamFormat: 2 }));
    const diver = sim.state.players.find((p) => p.id === 'A-0')!;
    diver.controller = 'local';
    diver.position = { x: 0, y: 0, z: 5.0 };
    diver.isGrounded = true;
    diver.diveCooldownTimer = 0;

    // 1. Shift without WASD -> lunges toward mouse on right side of own court
    const mouseDiveInp = createEmptyInput();
    mouseDiveInp.dive = true;
    mouseDiveInp.setTargetX = 0.85;
    mouseDiveInp.setTargetZ = 0.6;
    const res1 = stepPlayer(diver, mouseDiveInp, 1 / 60, { courtSide: 1 });
    expect(res1.startedDive).toBe(true);
    expect(diver.diveDirX).toBeGreaterThan(0.8);

    // 2. Shift WITH WASD (Left) -> respects WASD direction regardless of mouse on right
    diver.diveTimer = 0;
    diver.diveRecoveryTimer = 0;
    diver.diveCooldownTimer = 0;
    const wasdDiveInp = createEmptyInput();
    wasdDiveInp.dive = true;
    wasdDiveInp.moveX = -1;
    wasdDiveInp.moveZ = 0;
    wasdDiveInp.setTargetX = 0.85;
    wasdDiveInp.setTargetZ = 0.6;
    const res2 = stepPlayer(diver, wasdDiveInp, 1 / 60, { courtSide: 1 });
    expect(res2.startedDive).toBe(true);
    expect(diver.diveDirX).toBeCloseTo(-1, 3);
    expect(diver.diveDirZ).toBeCloseTo(0, 3);
  });
});
