import { describe, expect, it } from 'vitest';
import { TrainingSession } from '../core/TrainingSession';
import { GAME_CONFIG } from '../game/config';
import { createEmptyInput } from '../game/types';

const DT = 1 / GAME_CONFIG.tickRate;

describe('Modo Treinamento (Área Exclusiva, Atividades, Configurações e Reinicialização Rápida)', () => {
  it('inicia solo (sem adversários obrigatórios) e sem contagem/punição de erros', () => {
    const session = new TrainingSession('Matheus', 'serve');
    const state = session.getRenderState();
    expect(session.mode).toBe('training');
    expect(state.players.length).toBe(1);
    expect(state.players[0].id).toBe('A-0');
    expect(state.phase).toBe('serve_ready');

    // Wait > 10 seconds without serving -> NO 8-second timeout penalty or score change!
    for (let i = 0; i < 60 * 10; i++) {
      const evs = session.step(DT, createEmptyInput());
      expect(evs.some((e) => e.type === 'point')).toBe(false);
    }
    expect(state.score.A).toBe(0);
    expect(state.score.B).toBe(0);
    expect(state.phase).toBe('serve_ready');
  });

  it('Reiniciar Saque reposiciona jogador e bola preservando altura, direção, local e potência configurados', () => {
    const session = new TrainingSession('Matheus', 'serve');
    session.updateConfig(
      {
        playerStartX: 2.2,
        playerStartZ: 10.6,
        tossHeight: 0.92,
        tossDirectionX: -0.45,
        tossTargetX: 1.5,
        tossTargetZ: 9.8,
        servePower: 0.88,
      },
      true
    );

    // Move away and fire a standing serve
    for (let i = 0; i < 20; i++) {
      session.step(DT, { ...createEmptyInput(), moveX: -1, primaryHeld: true });
    }
    session.step(DT, { ...createEmptyInput(), primaryHeld: false });
    expect(session.getRenderState().phase).toBe('rally');

    // Instant Serve Reset!
    session.restartServe();
    const st = session.getRenderState();
    const cfg = session.getConfig();

    expect(st.phase).toBe('serve_ready');
    expect(st.players[0].position.x).toBeCloseTo(2.2, 2);
    expect(st.players[0].position.z).toBeCloseTo(10.6, 2);
    expect(cfg.tossHeight).toBeCloseTo(0.92, 2);
    expect(cfg.tossDirectionX).toBeCloseTo(-0.45, 2);
    expect(cfg.servePower).toBeCloseTo(0.88, 2);
    expect(st.serveTossHeight).toBeCloseTo(0.92, 2);
  });

  it('suporta todas as 5 atividades (saque, cortada, levantamento, recepção e movimentação livre) e reinicialização rápida', () => {
    const session = new TrainingSession('Matheus', 'serve');

    // 1) Spike drill feeds a set ball automatically into the air
    session.setActivity('spike');
    let st = session.getRenderState();
    expect(session.getConfig().activity).toBe('spike');
    expect(st.phase).toBe('rally');
    expect(st.ball.velocity.y).toBeGreaterThan(3.0);

    // 2) Set drill feeds a soft ball toward the player
    session.setActivity('set');
    st = session.getRenderState();
    expect(session.getConfig().activity).toBe('set');
    expect(st.phase).toBe('rally');
    expect(st.ball.inPlay).toBe(true);

    // 3) Receive drill launches an incoming ball from the opponent side (-Z -> +Z)
    session.setActivity('receive');
    st = session.getRenderState();
    expect(session.getConfig().activity).toBe('receive');
    expect(st.ball.position.z).toBeLessThan(0);
    expect(st.ball.velocity.z).toBeGreaterThan(2.0);

    // 4) Free movement allows walking anywhere without baseline lock and picking up/tossing the ball
    session.enterFreeMove();
    st = session.getRenderState();
    expect(session.getConfig().activity).toBe('free');
    expect(session.getStatus().holdingBall).toBe(false);

    // Walk forward & jump freely without touching the ball
    for (let i = 0; i < 30; i++) {
      session.step(DT, { ...createEmptyInput(), moveZ: 1, jump: i === 10 });
    }
    expect(st.players[0].position.z).toBeLessThan(4.0);

    // Grab ball into hand & launch configured toss
    session.toggleHoldBall();
    expect(session.getStatus().holdingBall).toBe(true);
    expect(st.phase).toBe('serve_ready');

    session.launchConfiguredToss();
    expect(session.getStatus().holdingBall).toBe(false);
    expect(st.ball.velocity.y).toBeGreaterThan(3.0);

    // Reset entire training restores defaults cleanly
    session.resetTraining();
    expect(session.getConfig().activity).toBe('serve');
    expect(session.getStatus().attempts).toBe(0);
  });

  it('permite múltiplos toques seguidos sem punição de toque duplo ou 4 toques', () => {
    const session = new TrainingSession('Matheus', 'free');
    const st = session.getRenderState();
    const p = st.players[0];

    for (let hit = 0; hit < 5; hit++) {
      p.touchCooldown = 0;
      st.ball.position = { x: p.position.x, y: 1.2, z: p.position.z };
      st.ball.velocity = { x: 0, y: -1.0, z: 0 };
      const evs = session.step(DT, { ...createEmptyInput(), primaryAction: true });
      expect(evs.some((e) => e.type === 'touch')).toBe(true);
      expect(evs.some((e) => e.type === 'point')).toBe(false);
    }
    expect(session.getStatus().attempts).toBe(5);
    expect(st.score.A).toBe(0);
    expect(st.score.B).toBe(0);
  });
});
