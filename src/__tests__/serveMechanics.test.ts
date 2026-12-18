import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../game/config';
import { createEmptyInput, type MatchConfig, type PlayerInput } from '../game/types';
import { computeServeTossHeightColor } from '../render/BallMesh';
import { MatchSim } from '../sim/MatchSim';
import { computeServeTossPreview, evaluateSpikeContact } from '../sim/TouchSystem';

const TEST_CFG: MatchConfig = {
  playerName: 'Tester',
  teamFormat: 1,
  difficulty: 'medium',
  pointsPerSet: 15,
  bestOf: 1,
  switchSides: false,
};

const DT = 1 / GAME_CONFIG.tickRate;

function stepOne(sim: MatchSim, serverInput: Partial<PlayerInput>) {
  const map = new Map<string, PlayerInput>();
  for (const p of sim.state.players) {
    map.set(p.id, createEmptyInput());
  }
  const sid = sim.state.activeServerId;
  map.set(sid, { ...createEmptyInput(), ...serverInput });
  return sim.step(map, DT);
}

describe('Nova Mecânica de Saque (Lançamento com Levantar + Trajetória + Cortada)', () => {
  it('botão Pular (Space) apenas salta durante serve_ready e NUNCA lança a bola', () => {
    const sim = new MatchSim(TEST_CFG);
    const server = sim.getPlayerById(sim.state.activeServerId)!;
    expect(sim.state.phase).toBe('serve_ready');
    expect(server.isGrounded).toBe(true);

    // Press jump for several frames
    stepOne(sim, { jump: true });
    for (let i = 0; i < 12; i++) {
      stepOne(sim, { jump: false });
    }

    expect(server.isGrounded).toBe(false);
    expect(server.position.y).toBeGreaterThan(0.5);
    expect(sim.state.phase).toBe('serve_ready');
    expect(sim.state.serveTossed).toBe(false);
    expect(sim.state.ball.inPlay).toBe(false);
  });

  it('botão Levantar lança a bola verticalmente no próprio lado com altura e local controláveis', () => {
    // Low toss on left side
    const simLow = new MatchSim(TEST_CFG);
    for (let i = 0; i < 4; i++) {
      stepOne(simLow, { secondaryHeld: true, setTargetX: -0.6, setTargetZ: 0.25 });
    }
    expect(simLow.state.serveTossCharging).toBe(true);
    const lowHeightLvl = simLow.state.serveTossHeight;
    stepOne(simLow, { secondaryHeld: false, setTargetX: -0.6, setTargetZ: 0.25 });
    expect(simLow.state.phase).toBe('serve_toss');

    let lowPeakY = 0;
    let lowMinZ = Infinity;
    for (let i = 0; i < 120 && simLow.state.phase === 'serve_toss'; i++) {
      stepOne(simLow, {});
      lowPeakY = Math.max(lowPeakY, simLow.state.ball.position.y);
      lowMinZ = Math.min(lowMinZ, simLow.state.ball.position.z);
    }

    // High toss on right side
    const simHigh = new MatchSim(TEST_CFG);
    for (let i = 0; i < 55; i++) {
      stepOne(simHigh, { secondaryHeld: true, setTargetX: 0.6, setTargetZ: 0.55 });
    }
    const highHeightLvl = simHigh.state.serveTossHeight;
    expect(highHeightLvl).toBeGreaterThan(lowHeightLvl + 0.4);

    stepOne(simHigh, { secondaryHeld: false, setTargetX: 0.6, setTargetZ: 0.55 });
    expect(simHigh.state.phase).toBe('serve_toss');
    // Launch target stays strictly on server's own side (+Z)
    expect(simHigh.state.serveTossTarget.z).toBeGreaterThan(0);
    expect(simHigh.state.serveTossTarget.x).toBeGreaterThan(1.5);
    expect(simLow.state.serveTossTarget.x).toBeLessThan(-1.5);

    let highPeakY = 0;
    let highMinZ = Infinity;
    for (let i = 0; i < 180 && simHigh.state.phase === 'serve_toss'; i++) {
      stepOne(simHigh, {});
      highPeakY = Math.max(highPeakY, simHigh.state.ball.position.y);
      highMinZ = Math.min(highMinZ, simHigh.state.ball.position.z);
    }

    // Higher toss reaches clearly higher peak, and NEVER crosses the net (z > 0)
    expect(highPeakY).toBeGreaterThan(lowPeakY + 1.8);
    expect(lowMinZ).toBeGreaterThan(0);
    expect(highMinZ).toBeGreaterThan(0);
  });

  it('prévia tracejada (computeServeTossPreview) corresponde fielmente à trajetória real da bola', () => {
    const sim = new MatchSim(TEST_CFG);
    for (let i = 0; i < 36; i++) {
      stepOne(sim, { secondaryHeld: true, setTargetX: 0.35, setTargetZ: 0.2 });
    }
    const startPos = { ...sim.state.ball.position };
    const targetPos = { ...sim.state.serveTossTarget };
    const heightLvl = sim.state.serveTossHeight;
    const { points: previewPts, peakY: previewPeakY } = computeServeTossPreview(
      startPos,
      targetPos,
      heightLvl
    );
    expect(previewPts.length).toBeGreaterThan(10);
    const previewEnd = previewPts[previewPts.length - 1];

    // Release toss and step physics without touching
    stepOne(sim, { secondaryHeld: false, setTargetX: 0.35, setTargetZ: 0.2 });
    let realPeakY = 0;
    let lastBallPos = { ...sim.state.ball.position };
    for (let i = 0; i < 200 && sim.state.phase === 'serve_toss'; i++) {
      stepOne(sim, {});
      realPeakY = Math.max(realPeakY, sim.state.ball.position.y);
      lastBallPos = { ...sim.state.ball.position };
    }

    expect(Math.abs(realPeakY - previewPeakY)).toBeLessThan(0.15);
    expect(Math.hypot(lastBallPos.x - previewEnd.x, lastBallPos.z - previewEnd.z)).toBeLessThan(
      0.35
    );
  });

  it('botão Levantar NÃO pode passar a bola para o outro lado da rede durante o saque', () => {
    const sim = new MatchSim(TEST_CFG);
    for (let i = 0; i < 25; i++) {
      stepOne(sim, { secondaryHeld: true, setTargetX: 0, setTargetZ: 0.1 });
    }
    stepOne(sim, { secondaryHeld: false, setTargetX: 0, setTargetZ: 0.1 });
    expect(sim.state.phase).toBe('serve_toss');

    // Spam secondaryAction and secondaryHeld while ball is tossed
    for (let i = 0; i < 90 && sim.state.phase === 'serve_toss'; i++) {
      stepOne(sim, { secondaryAction: true, secondaryHeld: true });
    }

    // Must never enter rally via Levantar; ball drops on own side -> point_scored
    expect(sim.state.phase).not.toBe('rally');
    expect(sim.state.ball.crossedNetSinceServe).toBe(false);
  });

  it('cor gradual da bola muda com a altura e vermelho intenso aparece SOMENTE na altura máxima', () => {
    const low = computeServeTossHeightColor(GAME_CONFIG.serve.tossMinHeightLevel);
    const mid = computeServeTossHeightColor(0.5);
    const high = computeServeTossHeightColor(0.88);
    const max = computeServeTossHeightColor(GAME_CONFIG.serve.tossMaxHeightLevel);

    expect(low.isMax).toBe(false);
    expect(mid.isMax).toBe(false);
    expect(high.isMax).toBe(false);
    expect(max.isMax).toBe(true);

    expect(low.hex).not.toBe(mid.hex);
    expect(mid.hex).not.toBe(high.hex);
    expect(high.hex).not.toBe(max.hex);
    expect(max.hex).toBe(0xe00b14);
    expect(max.emissiveIntensity).toBeGreaterThan(high.emissiveIntensity);
  });

  it('cortada no saque executa animação de cortada e gera mais potência com lançamento mais alto', () => {
    const executeServeSpike = (chargeTicks: number) => {
      const sim = new MatchSim(TEST_CFG);
      // Toss right in front of server so server can jump & spike cleanly
      for (let i = 0; i < chargeTicks; i++) {
        stepOne(sim, { secondaryHeld: true, setTargetX: 0, setTargetZ: 0.25 });
      }
      stepOne(sim, { secondaryHeld: false, setTargetX: 0, setTargetZ: 0.25 });
      expect(sim.state.phase).toBe('serve_toss');

      const server = sim.getPlayerById(sim.state.activeServerId)!;
      let spikeEventSpeed = 0;
      let lastActionOnHit = '';
      let touchTypeOnHit = '';

      for (let i = 0; i < 220 && sim.state.phase === 'serve_toss'; i++) {
        const b = sim.state.ball;
        // Position slightly behind ball (hand is ~0.45m in front of body)
        const dx = b.position.x - server.position.x;
        const dz = b.position.z + 0.45 - server.position.z;
        // In PlayerSim, moveZ = +1 moves toward the net (-Z for side +1)
        const moveX = Math.max(-1, Math.min(1, dx * 2.5));
        const moveZ = Math.max(-1, Math.min(1, -dz * 2.5));
        // Anticipate fall time so the jump apex (~0.35s) meets the ball right at hand height (~3.3m)
        const fallSpeed = Math.max(0.5, -b.velocity.y);
        const estTimeToHand = (b.position.y - 3.3) / fallSpeed;
        const shouldJump =
          server.isGrounded &&
          b.velocity.y < 0.8 &&
          estTimeToHand <= 0.36 &&
          b.position.y >= 2.2 &&
          Math.hypot(dx, dz) < 1.4;
        const contact = !server.isGrounded ? evaluateSpikeContact(server, 1, b) : null;
        const shouldHit = Boolean(
          contact?.inRange &&
            (contact.grade === 'perfect' ||
              (contact.grade === 'good' && b.position.y <= server.position.y + 2.45))
        );

        const evs = stepOne(sim, {
          moveX,
          moveZ,
          jump: shouldJump,
          primaryAction: shouldHit,
          aimX: 0.2,
          aimDepth: 0.35,
        });
        const touchEv = evs.find((e) => e.type === 'touch' && e.touch);
        if (touchEv && touchEv.touch) {
          spikeEventSpeed = touchEv.touch.speedKmh ?? 0;
          touchTypeOnHit = touchEv.touch.touchType;
          lastActionOnHit = server.lastAction;
          break;
        }
      }

      return { spikeEventSpeed, touchTypeOnHit, lastActionOnHit, phase: sim.state.phase };
    };

    const lowRes = executeServeSpike(14);
    const highRes = executeServeSpike(58);

    expect(lowRes.phase).toBe('rally');
    expect(highRes.phase).toBe('rally');
    expect(lowRes.touchTypeOnHit).toBe('serve_jump');
    expect(highRes.touchTypeOnHit).toBe('serve_jump');
    // Distinct spike animation!
    expect(lowRes.lastActionOnHit).toBe('spike');
    expect(highRes.lastActionOnHit).toBe('spike');
    // Higher toss produces stronger serve spike!
    expect(highRes.spikeEventSpeed).toBeGreaterThan(lowRes.spikeEventSpeed);
  });
});
