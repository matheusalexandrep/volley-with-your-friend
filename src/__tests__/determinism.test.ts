import { describe, expect, it } from 'vitest';
import { BotController } from '../ai/BotController';
import { createEmptyInput, type MatchConfig, type PlayerInput } from '../game/types';
import { MatchSim } from '../sim/MatchSim';

function runDeterministicScript(): MatchSim['state'] {
  const cfg: MatchConfig = {
    playerName: 'Determinism',
    teamFormat: 3,
    difficulty: 'medium',
    pointsPerSet: 15,
    bestOf: 3,
    switchSides: true,
  };

  const sim = new MatchSim(cfg);
  const bots = new BotController();
  const dt = 1 / 60;

  for (let tick = 0; tick < 60 * 10; tick++) {
    const humanInput: PlayerInput = createEmptyInput();

    // Charge serve ticks 10..50, release on tick 51
    if (tick >= 10 && tick <= 50) {
      humanInput.primaryHeld = true;
      humanInput.aimX = 0.4;
      humanInput.aimDepth = 0.6;
    }
    // Move, jump, dive, and swing deterministically during rally
    if (tick > 60) {
      humanInput.moveX = Math.sin(tick * 0.07);
      humanInput.moveZ = Math.cos(tick * 0.05);
      humanInput.jump = tick % 95 === 0;
      humanInput.dive = tick % 170 === 0;
      humanInput.primaryAction = tick % 24 === 0;
      humanInput.secondaryAction = tick % 55 === 0;
      humanInput.aimX = Math.cos(tick * 0.04);
      humanInput.aimDepth = 0.25;
    }

    const inputs = new Map<string, PlayerInput>();
    inputs.set('A-0', humanInput);
    for (const [id, bi] of bots.computeInputs(sim.state, dt)) {
      inputs.set(id, bi);
    }
    sim.step(inputs, dt);
  }

  return sim.state;
}

describe('MatchSim Determinism', () => {
  it('produces identical MatchState when replayed twice with identical inputs', () => {
    const runA = runDeterministicScript();
    const runB = runDeterministicScript();

    expect(runA.tick).toBe(600);
    expect(runA).toEqual(runB);
  });
});
