import { describe, expect, it } from 'vitest';
import { BotController } from '../ai/BotController';
import type { BotDifficulty, MatchConfig, TeamFormat } from '../game/types';
import { MatchSim } from '../sim/MatchSim';

describe('BotController & Headless Match Simulation', () => {
  it('supports all formats (1v1, 2v2, 3v3, 4v4) and runs autonomous rallies cleanly', () => {
    const formats: TeamFormat[] = [1, 2, 3, 4];

    for (const teamFormat of formats) {
      const config: MatchConfig = {
        playerName: 'Tester',
        teamFormat,
        difficulty: 'medium',
        pointsPerSet: 15,
        bestOf: 1,
        switchSides: false,
      };
      const sim = new MatchSim(config);
      // Make all players bot-controlled for headless AI soak test
      for (const p of sim.state.players) p.controller = 'bot';
      const ai = new BotController();

      expect(sim.state.players.length).toBe(teamFormat * 2);

      let totalTouches = 0;
      let pointsScored = 0;

      // Simulate up to 240 seconds at 60 Hz (exiting immediately once touches and a point occur)
      for (let tick = 0; tick < 60 * 240; tick++) {
        const inputs = ai.computeInputs(sim.state, 1 / 60);
        const events = sim.step(inputs, 1 / 60);
        for (const ev of events) {
          if (ev.type === 'touch') totalTouches++;
          if (ev.type === 'point') pointsScored++;
        }
        expect(Number.isNaN(sim.state.ball.position.x)).toBe(false);
        expect(Number.isNaN(sim.state.ball.position.y)).toBe(false);
        expect(Number.isNaN(sim.state.ball.position.z)).toBe(false);
        if (totalTouches >= 4 && pointsScored >= 1) break;
      }

      expect(totalTouches).toBeGreaterThan(0);
      expect(pointsScored).toBeGreaterThan(0);
    }
  });

  it('plays across easy, medium, and hard difficulties without stalling', () => {
    const diffs: BotDifficulty[] = ['easy', 'medium', 'hard'];

    for (const difficulty of diffs) {
      const sim = new MatchSim({
        playerName: 'Tester',
        teamFormat: 3,
        difficulty,
        pointsPerSet: 15,
        bestOf: 1,
        switchSides: false,
      });
      for (const p of sim.state.players) p.controller = 'bot';
      const ai = new BotController();

      let touches = 0;
      for (let tick = 0; tick < 60 * 8; tick++) {
        const inputs = ai.computeInputs(sim.state, 1 / 60);
        const events = sim.step(inputs, 1 / 60);
        touches += events.filter((e) => e.type === 'touch').length;
      }

      expect(touches).toBeGreaterThanOrEqual(2);
    }
  });
});
