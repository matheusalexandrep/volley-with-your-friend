import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../game/config';
import type { BallState } from '../game/types';
import {
  isPositionInBounds,
  predictBallLanding,
  stepBallKinematics,
} from '../sim/BallPhysics';

function makeBall(pos: { x: number; y: number; z: number }, vel: { x: number; y: number; z: number }): BallState {
  return {
    position: { ...pos },
    velocity: { ...vel },
    spin: { x: 0, y: 0, z: 0 },
    inPlay: true,
    lastTouchedByTeam: 'A',
    lastTouchedByPlayerId: 'A-0',
    lastTouchType: 'bump',
    crossedNetSinceServe: false,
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
}

describe('BallPhysics', () => {
  it('applies gravity and bounces off the sand with restitution', () => {
    const pos = { x: 0, y: 3.0, z: 4.0 };
    const vel = { x: 0, y: 0, z: 0 };
    const dt = 1 / 60;
    let bounced = false;

    for (let i = 0; i < 120; i++) {
      const res = stepBallKinematics(pos, vel, dt);
      if (res.hitGround) {
        bounced = true;
        expect(pos.y).toBeCloseTo(GAME_CONFIG.ball.radius, 3);
        expect(vel.y).toBeGreaterThan(0);
        break;
      }
    }
    expect(bounced).toBe(true);
  });

  it('blocks a low ball hitting the net mesh and keeps it on the approach side', () => {
    const pos = { x: 0, y: 1.85, z: 1.0 };
    const vel = { x: 0, y: 0.4, z: -12.0 };
    const dt = 1 / 60;
    let hitNet = false;

    for (let i = 0; i < 30; i++) {
      const res = stepBallKinematics(pos, vel, dt);
      if (res.hitNet) {
        hitNet = true;
        break;
      }
    }

    expect(hitNet).toBe(true);
    expect(pos.z).toBeGreaterThan(0);
    expect(vel.z).toBeGreaterThan(0);
  });

  it('lets a high arc cleanly cross the net to the opponent court', () => {
    const pos = { x: 0, y: 1.5, z: 5.0 };
    const vel = { x: 0, y: 8.5, z: -9.5 };
    const dt = 1 / 60;
    let crossed = false;

    for (let i = 0; i < 90; i++) {
      const res = stepBallKinematics(pos, vel, dt);
      if (res.crossedNet) {
        crossed = true;
        break;
      }
    }

    expect(crossed).toBe(true);
    expect(pos.z).toBeLessThan(0);
  });

  it('predictBallLanding accurately matches live stepped physics', () => {
    const ball = makeBall({ x: -1.2, y: 2.4, z: 5.2 }, { x: 1.8, y: 7.4, z: -8.6 });
    const pred = predictBallLanding(ball);

    expect(pred.willLand).toBe(true);
    expect(pred.points.length).toBeGreaterThan(4);

    // Step actual physics until ground hit
    const pos = { ...ball.position };
    const vel = { ...ball.velocity };
    const dt = 1 / 60;
    let t = 0;
    for (let i = 0; i < 300; i++) {
      const res = stepBallKinematics(pos, vel, dt);
      t += dt;
      if (res.hitGround) break;
    }

    expect(Math.abs(pos.x - pred.landingPos.x)).toBeLessThan(0.01);
    expect(Math.abs(pos.z - pred.landingPos.z)).toBeLessThan(0.01);
    expect(Math.abs(t - pred.timeToLand)).toBeLessThan(0.02);
  });

  it('evaluates court boundaries with line grace accurately', () => {
    expect(isPositionInBounds(0, 0)).toBe(true);
    expect(isPositionInBounds(GAME_CONFIG.court.halfWidth, GAME_CONFIG.court.halfLength)).toBe(true);
    expect(isPositionInBounds(GAME_CONFIG.court.halfWidth + 0.6, 2)).toBe(false);
    expect(isPositionInBounds(0, -GAME_CONFIG.court.halfLength - 0.8)).toBe(false);
  });
});
