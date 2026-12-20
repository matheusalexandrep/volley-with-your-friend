import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../game/config';
import type { MatchConfig, SimEvent } from '../game/types';
import { MatchCrowdDirector, type CrowdMatchEvent } from '../render/MatchEventBus';
import {
  computeNpcLod,
  NpcCrowdSystem,
  type NpcFrameInput,
  type SpectatorPlacement,
} from '../render/NpcSystem';
import { MatchSim } from '../sim/MatchSim';

const TEST_CFG: MatchConfig = {
  playerName: 'Tester',
  teamFormat: 2,
  difficulty: 'medium',
  pointsPerSet: 15,
  bestOf: 3,
  switchSides: false,
};

function makeFrame(overrides: Partial<NpcFrameInput> = {}): NpcFrameInput {
  return {
    timeSec: 0,
    ballPos: { x: 0, y: 2.4, z: 0 },
    ballInPlay: true,
    playerPositions: [{ x: 0, y: 0, z: 4.5 }],
    cameraPos: { x: 0, y: 6.4, z: 15 },
    cameraForward: { x: 0, y: -0.25, z: -0.96 },
    ...overrides,
  };
}

function makeSpectatorPlacements(): SpectatorPlacement[] {
  return [
    { id: 0, x: -9.5, y: 0, z: -5.0, baseYaw: Math.PI * 0.46, favoriteTeam: 'B', seated: true, neighborIndex: 1, waveOrder: 0, seed: 11, side: -1 },
    { id: 1, x: -9.5, y: 0, z: -3.5, baseYaw: Math.PI * 0.48, favoriteTeam: 'B', seated: true, neighborIndex: 0, waveOrder: 1, seed: 17, side: -1 },
    { id: 2, x: -9.5, y: 0, z: 3.5, baseYaw: Math.PI * 0.54, favoriteTeam: 'A', seated: true, neighborIndex: 3, waveOrder: 2, seed: 31, side: -1 },
    { id: 3, x: -8.6, y: 0, z: 5.5, baseYaw: Math.PI * 0.58, favoriteTeam: 'A', seated: false, neighborIndex: 2, waveOrder: 3, seed: 43, side: -1 },
    { id: 4, x: 8.6, y: 0, z: -4.0, baseYaw: -Math.PI * 0.48, favoriteTeam: 'B', seated: false, neighborIndex: 5, waveOrder: 1, seed: 53, side: 1 },
    { id: 5, x: 8.6, y: 0, z: 4.0, baseYaw: -Math.PI * 0.54, favoriteTeam: 'A', seated: false, neighborIndex: 4, waveOrder: 2, seed: 61, side: 1 },
  ];
}

describe('Living Ambient Walkers, Crowd Spectators, MatchEventBus & LOD', () => {
  it('emits semantic crowd events (serve_prep, long rally, spectacular plays, drama-scaled points, set/match ovation)', () => {
    const sim = new MatchSim(TEST_CFG);
    const director = new MatchCrowdDirector();
    const received: CrowdMatchEvent[] = [];
    director.bus.subscribe((ev) => received.push(ev));

    // Entering serve_ready -> serve_prep
    director.updateFromState(sim.state, 1 / 60);
    expect(received.some((e) => e.type === 'serve_prep')).toBe(true);

    // Early game intensity vs late tied match-point intensity
    const earlyIntensity = director.computeMatchIntensity(sim.state);
    sim.state.setsWon = { A: 1, B: 1 };
    sim.state.score = { A: 14, B: 14 };
    const matchPointIntensity = director.computeMatchIntensity(sim.state);
    expect(matchPointIntensity).toBeGreaterThan(earlyIntensity + 0.4);

    // Serve hit + 9 touches -> triggers spectacular_play (block + power spike) & rally_long tier 1 & tier 2!
    const touchEvents: SimEvent[] = [
      {
        type: 'touch',
        touch: {
          tick: 1,
          playerId: 'A-0',
          playerName: 'Tester',
          team: 'A',
          touchType: 'serve_underhand',
          grade: 'perfect',
          errorRatio: 0.1,
          position: { x: 0, y: 1.2, z: 9.2 },
        },
      },
      {
        type: 'touch',
        touch: {
          tick: 2,
          playerId: 'B-0',
          playerName: 'Vini',
          team: 'B',
          touchType: 'block',
          grade: 'perfect',
          errorRatio: 0.1,
          position: { x: 0, y: 2.8, z: 0 },
        },
      },
      {
        type: 'touch',
        touch: {
          tick: 3,
          playerId: 'A-0',
          playerName: 'Tester',
          team: 'A',
          touchType: 'spike',
          grade: 'perfect',
          errorRatio: 0.05,
          position: { x: 0, y: 3.1, z: 1.2 },
          speedKmh: 94,
          goldBonus: true,
        },
      },
    ];
    for (let i = 0; i < 7; i++) {
      touchEvents.push({
        type: 'touch',
        touch: {
          tick: 10 + i,
          playerId: i % 2 === 0 ? 'B-1' : 'A-1',
          playerName: 'Bot',
          team: i % 2 === 0 ? 'B' : 'A',
          touchType: 'bump',
          grade: 'good',
          errorRatio: 0.4,
          position: { x: 0, y: 1.2, z: 3 },
        },
      });
    }
    director.processSimEvents(touchEvents, sim.state);

    expect(received.some((e) => e.type === 'serve_hit')).toBe(true);
    expect(received.some((e) => e.type === 'spectacular_play' && e.kind === 'block')).toBe(true);
    expect(received.some((e) => e.type === 'spectacular_play' && e.kind === 'gold_spike')).toBe(true);
    expect(received.some((e) => e.type === 'rally_long' && e.tier === 1)).toBe(true);
    expect(received.some((e) => e.type === 'rally_long' && e.tier === 2)).toBe(true);

    // Point + set_over -> emits point & set_end ovation
    director.processSimEvents(
      [
        {
          type: 'point',
          point: {
            tick: 30,
            winner: 'A',
            reason: 'block_point',
            label: 'BLOQUEIO!',
            detail: 'Bloqueio decisivo',
          },
        },
        { type: 'set_over' },
      ],
      sim.state
    );
    expect(received.some((e) => e.type === 'point' && e.winner === 'A' && e.isBigPlay)).toBe(true);
    expect(received.some((e) => e.type === 'set_end')).toBe(true);
  });

  it('navigates ambient walkers along waypoints with individual speeds, player avoidance, glances, and idle pauses', () => {
    const director = new MatchCrowdDirector();
    const system = new NpcCrowdSystem(makeSpectatorPlacements(), 10, director.bus);

    // Verify walkers have genuinely distinct individual walking speeds (not clones!)
    const speeds = new Set(system.walkers.map((w) => Math.round(w.baseSpeed * 100)));
    expect(speeds.size).toBeGreaterThan(5);

    const observedStates = new Set<string>();
    const initialPositions = system.walkers.map((w) => ({ x: w.pose.x, z: w.pose.z }));

    // Simulate 16 seconds of promenade strolling with active players & ball
    for (let i = 0; i < 16 * 30; i++) {
      const t = i / 30;
      system.update(
        1 / 30,
        makeFrame({
          timeSec: t,
          ballPos: { x: Math.sin(t) * 3.0, y: 2.6, z: Math.cos(t) * 5.0 },
          playerPositions: [
            { x: -3.2, y: 0, z: 3.0 },
            { x: 2.8, y: 0, z: -4.0 },
          ],
        })
      );
      for (const wk of system.walkers) {
        observedStates.add(wk.state);
        // Walkers NEVER enter the playable court (x ∈ [-4.5..4.5], z ∈ [-9..9])!
        const insideCourt = Math.abs(wk.pose.x) < 6.0 && Math.abs(wk.pose.z) < 11.0;
        expect(insideCourt).toBe(false);
      }
    }

    // Walkers actually moved smoothly & entered at least 2 distinct states (walk + idle pause)
    const movedCount = system.walkers.filter(
      (w, idx) =>
        Math.hypot(w.pose.x - initialPositions[idx].x, w.pose.z - initialPositions[idx].z) > 1.5
    ).length;
    expect(movedCount).toBeGreaterThanOrEqual(5);
    expect(observedStates.size).toBeGreaterThanOrEqual(2);

    // Spectacular play near court causes nearby walkers to pause and point!
    system.walkers[0].pose.x = -12.6;
    system.walkers[0].pose.z = 0.0;
    for (let k = 0; k < 6; k++) {
      director.bus.emit({
        type: 'spectacular_play',
        kind: 'power_spike',
        team: 'A',
        position: { x: 0, y: 3.0, z: 1.0 },
        intensity: 0.9,
      });
    }
    const anyReacted = system.walkers.some((w) => w.state === 'point_game');
    expect(anyReacted).toBe(true);
  });

  it('splits spectator reactions by favoriteTeam, staggers timing, lifts seated fans, and returns smoothly to idle', () => {
    const director = new MatchCrowdDirector();
    const system = new NpcCrowdSystem(makeSpectatorPlacements(), 4, director.bus);

    // Emit Team A point!
    director.bus.emit({
      type: 'point',
      winner: 'A',
      loser: 'B',
      reason: 'in_bounds',
      isError: false,
      isBigPlay: true,
      isMatchPointNext: false,
      isComeback: false,
      intensity: 0.85,
    });

    // Step 0.6s so every fan's individual random delay (0.06..0.44s) has fired
    for (let i = 0; i < 36; i++) {
      system.update(1 / 60, makeFrame({ timeSec: i / 60 }));
    }

    const teamAFans = system.spectators.filter((s) => s.info.favoriteTeam === 'A');
    const teamBFans = system.spectators.filter((s) => s.info.favoriteTeam === 'B');

    // Team A fans celebrate while Team B fans show disappointment!
    for (const fanA of teamAFans) {
      expect(fanA.reaction.startsWith('cheer_')).toBe(true);
    }
    for (const fanB of teamBFans) {
      expect(fanB.reaction.startsWith('disappointed_')).toBe(true);
    }

    // Step 4.5s more -> every short reaction finishes and returns cleanly to 'none' (base idle!)
    for (let i = 0; i < 270; i++) {
      system.update(1 / 60, makeFrame({ timeSec: 0.6 + i / 60 }));
    }
    for (const fan of system.spectators) {
      expect(fan.reaction).toBe('none');
    }

    // Seated fan rises up when standing_ovation fires!
    const seatedFan = system.spectators.find((s) => s.info.seated)!;
    const seatedY = seatedFan.pose.y;
    director.bus.emit({ type: 'set_end', winner: 'A', intensity: 0.95 });
    for (let i = 0; i < 75; i++) {
      system.update(1 / 60, makeFrame({ timeSec: 6 + i / 60 }));
    }
    expect(seatedFan.reaction).toBe('standing_ovation');
    expect(seatedFan.pose.y).toBeGreaterThan(seatedY + 0.14);
  });

  it('tracks ball smoothly with per-spectator lag and sweeps Mexican Wave sequentially by waveOrder', () => {
    const director = new MatchCrowdDirector();
    const system = new NpcCrowdSystem(makeSpectatorPlacements(), 2, director.bus);

    // Move ball high & far north (-Z) -> spectators smoothly rotate heads toward ball
    for (let i = 0; i < 45; i++) {
      system.update(
        1 / 60,
        makeFrame({ timeSec: i / 60, ballPos: { x: 0, y: 5.5, z: -7.5 } })
      );
    }
    // Looking up at y = 5.5 produces negative headX pitch
    expect(system.spectators[2].pose.headX).toBeLessThan(-0.12);

    // Trigger forward Mexican Wave ("Ola"): waveOrder 0 triggers BEFORE waveOrder 3!
    director.bus.emit({ type: 'wave', direction: 1, team: 'A', intensity: 0.85 });
    for (let i = 0; i < 14; i++) {
      system.update(1 / 60, makeFrame({ timeSec: 1 + i / 60 }));
    }
    const order0 = system.spectators.find((s) => s.info.waveOrder === 0)!;
    const order3 = system.spectators.find((s) => s.info.waveOrder === 3)!;
    expect(order0.reaction).toBe('mexican_wave');
    expect(order3.reaction).toBe('none');

    // Step another 0.45s -> wave reaches order 3!
    for (let i = 0; i < 27; i++) {
      system.update(1 / 60, makeFrame({ timeSec: 1.25 + i / 60 }));
    }
    expect(order3.reaction).toBe('mexican_wave');
  });

  it('computes 3-tier camera distance/frustum LOD and scales active NPC counts by GraphicsQuality', () => {
    const camPos = { x: 0, y: 6.4, z: 15 };
    const camFwd = { x: 0, y: -0.25, z: -0.96 };

    expect(computeNpcLod(-9, 2, camPos, camFwd)).toBe(0);   // Near & in front
    expect(computeNpcLod(-13, -24, camPos, camFwd)).toBe(1); // Mid distance (~41m)
    expect(computeNpcLod(-13, -48, camPos, camFwd)).toBe(2); // Far (> 52m)
    expect(computeNpcLod(-12, 34, camPos, camFwd)).toBe(2);  // Behind camera -> LOD 2!

    const system = new NpcCrowdSystem(
      Array.from({ length: 20 }, (_, i) => ({
        id: i,
        x: -9,
        y: 0,
        z: -8 + i * 0.8,
        baseYaw: Math.PI / 2,
        favoriteTeam: i % 2 === 0 ? 'A' : 'B',
        seated: i % 3 === 0,
        neighborIndex: -1,
        waveOrder: i,
        seed: 10 + i * 3,
        side: -1,
      })),
      GAME_CONFIG.npc.walkerCount.high
    );

    system.applyQuality('low');
    expect(system.walkers.filter((w) => w.active).length).toBe(GAME_CONFIG.npc.walkerCount.low);
    expect(system.spectators.filter((s) => s.active).length).toBe(GAME_CONFIG.npc.spectatorCount.low);

    system.applyQuality('high');
    expect(system.walkers.filter((w) => w.active).length).toBe(GAME_CONFIG.npc.walkerCount.high);
    expect(system.spectators.filter((s) => s.active).length).toBe(GAME_CONFIG.npc.spectatorCount.high);
  });
});
