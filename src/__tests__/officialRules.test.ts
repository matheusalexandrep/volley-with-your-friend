import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../game/config';
import { createEmptyInput, type MatchConfig, type PlayerInput } from '../game/types';
import { MatchSim } from '../sim/MatchSim';
import { getSpikeHandPosition } from '../sim/TouchSystem';

const DT = 1 / GAME_CONFIG.tickRate;

function makeSim(overrides: Partial<MatchConfig> = {}): MatchSim {
  return new MatchSim({
    playerName: 'Tester',
    teamFormat: 3,
    difficulty: 'medium',
    pointsPerSet: 15,
    bestOf: 1,
    switchSides: false,
    ...overrides,
  });
}

describe('Regras Oficiais — Seção 4 (Ações de Jogo e Toques)', () => {
  it('permite toque com qualquer parte do corpo, inclusive defesa baixa com os pés', () => {
    const sim = makeSim();
    const s = sim.state;
    const p = s.players.find((pl) => pl.id === 'A-0')!;
    s.phase = 'rally';
    s.currentSideTeam = 'B';
    s.ball.inPlay = true;
    s.ball.lastTouchedByTeam = 'B';
    s.ball.isServeBall = false;

    p.position = { x: 0, y: 0, z: 4.0 };
    p.touchCooldown = 0;
    // Very low foot-level ball (0.12m above sand)
    s.ball.position = { x: 0.2, y: 0.28, z: 4.1 };
    s.ball.velocity = { x: 0, y: -0.5, z: 0 };

    const inp = { ...createEmptyInput(), primaryAction: true };
    const evs = sim.step(new Map([['A-0', inp]]), DT);
    expect(evs.some((e) => e.type === 'touch' && e.touch?.playerId === 'A-0')).toBe(true);
    expect(s.phase).toBe('rally');
  });

  it('marca FORA quando a bola passa fora/acima das antenas, toca nos postes ou em objetos fora da quadra', () => {
    // 1) Crossing outside antennas
    const simAnt = makeSim();
    simAnt.state.phase = 'rally';
    simAnt.state.ball.inPlay = true;
    simAnt.state.ball.lastTouchedByTeam = 'A';
    simAnt.state.ball.position = { x: GAME_CONFIG.court.halfWidth + 0.15, y: 3.1, z: 0.2 };
    simAnt.state.ball.velocity = { x: 0, y: 0, z: -18 };
    const evAnt = simAnt.step(new Map(), DT);
    expect(evAnt.some((e) => e.type === 'point' && e.point?.reason === 'antenna_or_object')).toBe(true);
    expect(simAnt.state.score.B).toBe(1);

    // 2) Hitting net post
    const simPost = makeSim();
    const postX = GAME_CONFIG.court.halfWidth + GAME_CONFIG.court.postOffset;
    simPost.state.phase = 'rally';
    simPost.state.ball.inPlay = true;
    simPost.state.ball.lastTouchedByTeam = 'A';
    simPost.state.ball.position = { x: postX - 0.1, y: 2.0, z: 0.15 };
    simPost.state.ball.velocity = { x: 2, y: 0, z: -12 };
    const evPost = simPost.step(new Map(), DT);
    expect(evPost.some((e) => e.type === 'point' && e.point?.reason === 'antenna_or_object')).toBe(true);
    expect(simPost.state.score.B).toBe(1);

    // 3) Hitting external object (bleachers)
    const simObj = makeSim();
    simObj.state.phase = 'rally';
    simObj.state.ball.inPlay = true;
    simObj.state.ball.lastTouchedByTeam = 'B';
    simObj.state.ball.position = { x: GAME_CONFIG.court.bleacherWallX + 0.1, y: 2.0, z: 2.0 };
    simObj.state.ball.velocity = { x: -10, y: 0, z: 0 };
    const evObj = simObj.step(new Map(), DT);
    expect(evObj.some((e) => e.type === 'point' && e.point?.reason === 'antenna_or_object')).toBe(true);
    expect(simObj.state.score.A).toBe(1);
  });

  it('toque simultâneo de 2 companheiros conta como 2 toques e qualquer um deles pode dar o próximo toque', () => {
    const sim = makeSim();
    const s = sim.state;
    const p0 = s.players.find((pl) => pl.id === 'A-0')!;
    const p1 = s.players.find((pl) => pl.id === 'A-1')!;

    s.phase = 'rally';
    s.currentSideTeam = 'B';
    s.teamTouchCount = 0;
    s.ball.inPlay = true;
    s.ball.lastTouchedByTeam = 'B';
    s.ball.isServeBall = false;

    p0.position = { x: -0.4, y: 0, z: 4.0 };
    p1.position = { x: 0.4, y: 0, z: 4.0 };
    p0.touchCooldown = 0;
    p1.touchCooldown = 0;
    s.ball.position = { x: 0, y: 1.15, z: 4.0 };
    s.ball.velocity = { x: 0, y: -1.0, z: 0 };

    const inputs = new Map<string, PlayerInput>([
      ['A-0', { ...createEmptyInput(), primaryAction: true }],
      ['A-1', { ...createEmptyInput(), primaryAction: true }],
    ]);
    const evs = sim.step(inputs, DT);
    expect(evs.some((e) => e.type === 'touch')).toBe(true);
    expect(s.teamTouchCount).toBe(2);
    // Neither player is restricted from making the 3rd touch!
    expect(s.lastTouchPlayerId).toBeNull();

    // p0 immediately makes the 3rd touch -> LEGAL (no double touch!)
    p0.touchCooldown = 0;
    s.ball.position = { x: p0.position.x, y: 1.2, z: p0.position.z };
    const evs3 = sim.step(new Map([['A-0', { ...createEmptyInput(), primaryAction: true }]]), DT);
    expect(evs3.some((e) => e.type === 'touch')).toBe(true);
    expect(s.teamTouchCount).toBe(3);
    expect(s.phase).toBe('rally');
  });

  it('toque simultâneo de 2 adversários acima da rede dá 3 novos toques e, se sair, a falta é do lado oposto', () => {
    const sim = makeSim();
    const s = sim.state;
    const pA = s.players.find((pl) => pl.id === 'A-1')!;
    const pB = s.players.find((pl) => pl.id === 'B-1')!;

    s.phase = 'rally';
    s.currentSideTeam = 'A';
    s.teamTouchCount = 2;
    s.ball.inPlay = true;
    s.ball.lastTouchedByTeam = 'A';
    s.ball.isServeBall = false;

    pA.position = { x: 0, y: 1.1, z: 0.6 };
    pA.isGrounded = false;
    pA.touchCooldown = 0;
    pB.position = { x: 0, y: 1.0, z: -0.6 };
    pB.isGrounded = false;
    pB.isBlocking = true;
    pB.touchCooldown = 0;

    s.ball.position = { x: 0, y: 2.65, z: 0.1 };
    s.ball.velocity = { x: 0, y: -0.5, z: -6.0 };

    const evs = sim.step(new Map([['A-1', { ...createEmptyInput(), primaryAction: true }]]), DT);
    expect(evs.some((e) => e.type === 'touch')).toBe(true);
    expect(s.ball.simultaneousNetContest).toBe(true);
    expect(s.teamTouchCount).toBe(0); // 3 fresh touches for receiving team!

    // Now force ball to land OUT on Team B's side (-Z): fault belongs to OPPOSITE side (Team A -> Team B scores!)
    s.ball.position = { x: 6.5, y: 0.25, z: -4.0 };
    s.ball.velocity = { x: 0, y: -5.0, z: 0 };
    const outEvs = sim.step(new Map(), DT);
    expect(outEvs.some((e) => e.type === 'point' && e.point?.winner === 'B')).toBe(true);
    expect(s.score.B).toBe(1);
  });

  it('marca TOQUE APOIADO quando jogador salta apoiado sobre companheiro para alcançar a bola', () => {
    const sim = makeSim();
    const s = sim.state;
    const p0 = s.players.find((pl) => pl.id === 'A-0')!;
    const p1 = s.players.find((pl) => pl.id === 'A-1')!;

    s.phase = 'rally';
    s.currentSideTeam = 'A';
    s.teamTouchCount = 1;
    s.ball.inPlay = true;
    s.ball.isServeBall = false;

    // p1 directly beneath airborne p0 (assisted hit!)
    p1.position = { x: 0, y: 0, z: 2.2 };
    p1.isGrounded = true;
    p0.position = { x: 0.1, y: 1.15, z: 2.2 };
    p0.isGrounded = false;
    p0.touchCooldown = 0;

    s.ball.position = getSpikeHandPosition(p0, 1);
    s.ball.velocity = { x: 0, y: 0, z: 0 };

    const evs = sim.step(new Map([['A-0', { ...createEmptyInput(), primaryAction: true }]]), DT);
    expect(evs.some((e) => e.type === 'point' && e.point?.reason === 'assisted_hit')).toBe(true);
    expect(s.score.B).toBe(1);
  });

  it('impede que o mesmo jogador toque duas vezes seguidas na bola (bloqueia novo contato até outro jogador tocar)', () => {
    const sim = makeSim();
    const s = sim.state;
    const p = s.players.find((pl) => pl.id === 'A-0')!;

    s.phase = 'rally';
    s.currentSideTeam = 'B';
    s.ball.inPlay = true;
    s.ball.lastTouchedByTeam = 'B';
    s.ball.lastTouchType = 'spike';
    s.ball.isServeBall = false;

    p.position = { x: 0, y: 0, z: 5.0 };
    p.touchCooldown = 0;
    s.ball.position = { x: 0.1, y: 1.1, z: 5.0 };
    s.ball.velocity = { x: 0, y: -4.0, z: 18.0 };

    // 1st touch by A-0 registers cleanly
    const ev1 = sim.step(new Map([['A-0', { ...createEmptyInput(), primaryAction: true }]]), DT);
    expect(ev1.some((e) => e.type === 'touch' && e.touch?.playerId === 'A-0')).toBe(true);
    expect(s.teamTouchCount).toBe(1);
    expect(s.lastTouchPlayerId).toBe('A-0');

    // Immediate retry by SAME player (ground or airborne spike) -> IMPOSSIBLE to touch again, no double_touch fault!
    p.touchCooldown = 0;
    s.ball.position = { x: 0.1, y: 1.15, z: 5.0 };
    s.ball.velocity = { x: 0, y: -0.5, z: 0 };
    const ev2 = sim.step(new Map([['A-0', { ...createEmptyInput(), primaryAction: true }]]), DT);
    expect(ev2.some((e) => e.type === 'touch')).toBe(false);
    expect(ev2.some((e) => e.type === 'point' && e.point?.reason === 'double_touch')).toBe(false);
    expect(s.teamTouchCount).toBe(1);
    expect(s.phase).toBe('rally');

    // Airborne spike attempt by SAME player -> also locked out (no spike_timing, no spike_miss, no double_touch)
    p.position = { x: 0, y: 1.0, z: 1.5 };
    p.isGrounded = false;
    p.touchCooldown = 0;
    s.ball.position = getSpikeHandPosition(p, 1);
    s.ball.velocity = { x: 0, y: 0, z: 0 };
    const ev3 = sim.step(new Map([['A-0', { ...createEmptyInput(), primaryAction: true }]]), DT);
    expect(ev3.some((e) => e.type === 'spike_timing' || e.type === 'touch' || e.type === 'point')).toBe(false);
    expect(s.spikeCharge).toBeNull();
  });

  it('marca BOLA CARREGADA quando o jogador retém a bola nas mãos por tempo excessivo', () => {
    const sim = makeSim();
    const s = sim.state;
    const p = s.players.find((pl) => pl.id === 'A-0')!;
    s.phase = 'rally';
    s.currentSideTeam = 'A';
    s.ball.inPlay = true;
    p.position = { x: 0, y: 0, z: 4.0 };

    let faulted = false;
    for (let i = 0; i < 30; i++) {
      // Keep ball sitting right inside player's hands while holding secondaryHeld
      s.ball.position = { x: 0, y: 1.45, z: 4.0 };
      s.ball.velocity = { x: 0, y: 0, z: 0 };
      const evs = sim.step(new Map([['A-0', { ...createEmptyInput(), secondaryHeld: true }]]), DT);
      if (evs.some((e) => e.type === 'point' && e.point?.reason === 'carried_ball')) {
        faulted = true;
        break;
      }
    }
    expect(faulted).toBe(true);
    expect(s.score.B).toBe(1);
  });
});

describe('Regras Oficiais — Seção 5 (O Saque)', () => {
  it('marca ESTOURO DE 8s se o sacador não golpear a bola em 8 segundos após o apito', () => {
    const sim = makeSim();
    expect(sim.state.serveClockRemaining).toBeCloseTo(8.0, 2);

    let timedOut = false;
    for (let i = 0; i < 60 * 9; i++) {
      const evs = sim.step(new Map(), DT);
      if (evs.some((e) => e.type === 'point' && e.point?.reason === 'serve_timeout')) {
        timedOut = true;
        break;
      }
    }
    expect(timedOut).toBe(true);
    expect(sim.state.score.B).toBe(1);
  });

  it('marca FALTA DE PÉ ao pisar na linha de fundo no saque, mas permite cair dentro da quadra após saltar atrás da linha', () => {
    // 1) Foot fault: toss, run inside court BEFORE jumping, then strike -> FOOT FAULT!
    const simFault = makeSim({ teamFormat: 1 });
    for (let i = 0; i < 20; i++) {
      simFault.step(new Map([['A-0', { ...createEmptyInput(), secondaryHeld: true, setTargetZ: 0.05 }]]), DT);
    }
    simFault.step(new Map([['A-0', { ...createEmptyInput(), secondaryHeld: false, setTargetZ: 0.05 }]]), DT);
    const srv1 = simFault.getPlayerById('A-0')!;
    srv1.position = { x: 0, y: 0, z: 8.6 }; // stepped inside baseline (halfLength = 9.0)
    simFault.state.ball.position = { x: 0, y: 1.5, z: 8.6 };
    const evFault = simFault.step(new Map([['A-0', { ...createEmptyInput(), primaryAction: true }]]), DT);
    expect(evFault.some((e) => e.type === 'point' && e.point?.reason === 'foot_fault')).toBe(true);

    // 2) Legal jump serve: take off BEHIND baseline (z = 9.4), drift forward past 9.0 in midair, strike -> LEGAL!
    const simLegal = makeSim({ teamFormat: 1 });
    for (let i = 0; i < 25; i++) {
      simLegal.step(new Map([['A-0', { ...createEmptyInput(), secondaryHeld: true, setTargetZ: 0.25 }]]), DT);
    }
    simLegal.step(new Map([['A-0', { ...createEmptyInput(), secondaryHeld: false, setTargetZ: 0.25 }]]), DT);
    const srv2 = simLegal.getPlayerById('A-0')!;
    srv2.position = { x: 0, y: 0, z: 9.4 };
    // Jump from behind baseline!
    simLegal.step(new Map([['A-0', { ...createEmptyInput(), jump: true, moveZ: 1 }]]), DT);
    // Carry momentum inside court in midair before contact
    srv2.position = { x: 0, y: 1.15, z: 8.5 };
    srv2.velocity = { x: 0, y: 0, z: -4 };
    simLegal.state.ball.position = getSpikeHandPosition(srv2, 1);
    const evLegal = simLegal.step(new Map([['A-0', { ...createEmptyInput(), primaryAction: true }]]), DT);
    expect(evLegal.some((e) => e.type === 'touch' && e.touch?.touchType === 'serve_jump')).toBe(true);
    expect(simLegal.state.phase).toBe('rally');
  });

  it('saque tocando na borda superior da rede e passando segue o jogo normalmente (Let Serve)', () => {
    const sim = makeSim({ teamFormat: 1 });
    const s = sim.state;
    s.phase = 'rally';
    s.ball.inPlay = true;
    s.ball.isServeBall = true;
    s.ball.crossedNetSinceServe = false;
    s.ball.lastTouchedByTeam = 'A';
    // Approach top tape right at netHeight and pass to -Z
    s.ball.position = { x: 0, y: GAME_CONFIG.court.netHeight, z: 0.12 };
    s.ball.velocity = { x: 0, y: 0.5, z: -12.0 };

    const evs = sim.step(new Map(), DT);
    expect(evs.some((e) => e.type === 'net_hit')).toBe(true);
    expect(s.ball.crossedNetSinceServe).toBe(true);
    expect(s.phase).toBe('rally');
  });

  it('marca BARREIRA (CORTINA) quando companheiros obstruem a visão do saque pulando na linha de visão', () => {
    const sim = makeSim({ teamFormat: 3 });
    const s = sim.state;
    const server = s.players.find((p) => p.id === 'A-0')!;
    const mate = s.players.find((p) => p.id === 'A-1')!;

    server.position = { x: 0, y: 0, z: 9.35 };
    // Teammate jumps directly on sightline between server and opponent court!
    mate.position = { x: 0.1, y: 0.8, z: 3.0 };
    mate.isGrounded = false;
    mate.isBlocking = true;

    // Charge and release standing serve
    for (let i = 0; i < 15; i++) {
      sim.step(new Map([['A-0', { ...createEmptyInput(), primaryHeld: true, aimX: 0 }]]), DT);
      mate.position = { x: 0.1, y: 0.8, z: 3.0 };
      mate.isGrounded = false;
    }
    const evs = sim.step(new Map([['A-0', { ...createEmptyInput(), primaryHeld: false, aimX: 0 }]]), DT);
    expect(evs.some((e) => e.type === 'point' && e.point?.reason === 'screening')).toBe(true);
    expect(s.score.B).toBe(1);
  });

  it('impede que companheiros do time sacador levantem ou toquem na bola do próprio saque antes de cruzar a rede', () => {
    const sim = makeSim({ teamFormat: 2 });
    const s = sim.state;
    const server = s.players.find((p) => p.id === 'A-0')!;
    const mate = s.players.find((p) => p.id === 'A-1')!;
    mate.controller = 'remote';

    // Simulate serve already struck by A-0, flying across Team A's court directly over teammate A-1
    s.phase = 'rally';
    s.servingTeam = 'A';
    s.currentSideTeam = 'A';
    s.teamTouchCount = 1;
    s.lastTouchPlayerId = server.id;
    s.ball.inPlay = true;
    s.ball.isServeBall = true;
    s.ball.crossedNetSinceServe = false;
    s.ball.lastTouchedByTeam = 'A';
    s.ball.lastTouchedByPlayerId = server.id;
    s.ball.lastTouchType = 'serve_underhand';

    mate.position = { x: 0, y: 0, z: 4.0 };
    mate.touchCooldown = 0;
    s.ball.position = { x: 0, y: 1.75, z: 4.0 };
    s.ball.velocity = { x: 0, y: 5.5, z: -12.0 };

    // Teammate tries to set (secondary), bump (primary), and dive right under the serve ball -> MUST NOT touch!
    const evs = sim.step(
      new Map([
        [
          'A-1',
          {
            ...createEmptyInput(),
            primaryAction: true,
            secondaryAction: true,
            dive: true,
          },
        ],
      ]),
      DT
    );
    expect(evs.some((e) => e.type === 'touch')).toBe(false);
    expect(s.ball.velocity.z).toBeLessThan(-10.0); // Serve keeps flying cleanly toward opponent court!
    expect(s.ball.lastTouchType).toBe('serve_underhand');
  });
});

describe('Regras Oficiais — Seção 6 (Ataque e Bloqueio)', () => {
  it('proíbe bloquear ou atacar saque adversário na zona de frente inteiramente acima da borda da rede', () => {
    // 1) Blocking a serve -> FAULT
    const simBlk = makeSim();
    const sb = simBlk.state;
    const blocker = sb.players.find((p) => p.id === 'B-1')!;
    sb.phase = 'rally';
    sb.ball.inPlay = true;
    sb.ball.isServeBall = true;
    sb.ball.crossedNetSinceServe = true;
    sb.ball.lastTouchedByTeam = 'A';
    blocker.isFrontRow = true;
    blocker.position = { x: 0, y: 1.0, z: -0.7 };
    blocker.isGrounded = false;
    blocker.isBlocking = true;
    blocker.touchCooldown = 0;
    sb.ball.position = { x: 0, y: 2.65, z: -0.3 };
    sb.ball.velocity = { x: 0, y: -1.0, z: -12.0 };
    const evBlk = simBlk.step(new Map(), DT);
    expect(evBlk.some((e) => e.type === 'point' && e.point?.reason === 'illegal_serve_attack')).toBe(true);
    expect(sb.score.A).toBe(1);

    // 2) Attacking a serve in front zone entirely above net height -> FAULT
    const simAtk = makeSim();
    const sa = simAtk.state;
    const attacker = sa.players.find((p) => p.id === 'B-1')!;
    sa.phase = 'rally';
    sa.ball.inPlay = true;
    sa.ball.isServeBall = true;
    sa.ball.crossedNetSinceServe = true;
    sa.ball.lastTouchedByTeam = 'A';
    attacker.position = { x: 0, y: 1.15, z: -1.8 }; // inside front zone (<= 3.3m)
    attacker.velocity = { x: 0, y: 0, z: 0 };
    attacker.isGrounded = false;
    attacker.touchCooldown = 0;
    const hand = getSpikeHandPosition(attacker, -1);
    sa.ball.position = { ...hand, y: GAME_CONFIG.court.netHeight + GAME_CONFIG.ball.radius + 0.35 };
    sa.ball.velocity = { x: 0, y: -0.5, z: -4.0 };
    const evAtk = simAtk.step(new Map([['B-1', { ...createEmptyInput(), primaryAction: true }]]), DT);
    expect(evAtk.some((e) => e.type === 'point' && e.point?.reason === 'illegal_serve_attack')).toBe(true);
    expect(sa.score.A).toBe(1);
  });

  it('permite bloqueio acima da rede apenas para jogadores da linha de frente (bloqueio de fundo é falta)', () => {
    const sim = makeSim({ teamFormat: 3 });
    const s = sim.state;
    const backRow = s.players.find((p) => p.id === 'A-0')!;
    expect(backRow.isFrontRow).toBe(false); // slot 0 starts as back-row in 3v3

    s.phase = 'rally';
    s.ball.inPlay = true;
    s.ball.isServeBall = false;
    s.ball.lastTouchedByTeam = 'B';
    backRow.position = { x: 0, y: 1.1, z: 0.75 };
    backRow.isGrounded = false;
    backRow.isBlocking = true;
    backRow.touchCooldown = 0;

    s.ball.position = { x: 0, y: 2.75, z: 0.35 }; // above net height
    s.ball.velocity = { x: 0, y: -1.2, z: 12.0 };

    const evs = sim.step(new Map(), DT);
    expect(evs.some((e) => e.type === 'point' && e.point?.reason === 'back_row_block')).toBe(true);
    expect(s.score.B).toBe(1);
  });

  it('marca INVASÃO NO BLOQUEIO se bloquear no espaço adversário antes do ataque, mas permite após o golpe', () => {
    const sim = makeSim();
    const s = sim.state;
    const blocker = s.players.find((p) => p.id === 'A-1')!;
    const setterB = s.players.find((p) => p.id === 'B-2')!;

    s.phase = 'rally';
    s.currentSideTeam = 'B';
    s.teamTouchCount = 1; // Team B still setting up (not an attack yet!)
    s.ball.inPlay = true;
    s.ball.isServeBall = false;
    s.ball.lastTouchedByTeam = 'B';

    blocker.isFrontRow = true;
    blocker.position = { x: 0, y: 1.1, z: 0.55 };
    blocker.isGrounded = false;
    blocker.isBlocking = true;
    blocker.touchCooldown = 0;

    setterB.position = { x: 0.2, y: 0, z: -1.2 };
    // Ball still rising on Team B's side (-Z), NOT moving toward Team A yet
    s.ball.position = { x: 0, y: 2.7, z: -0.35 };
    s.ball.velocity = { x: 0, y: 2.5, z: -0.2 };

    const evs = sim.step(new Map(), DT);
    expect(evs.some((e) => e.type === 'point' && e.point?.reason === 'net_interference')).toBe(true);
    expect(s.score.B).toBe(1);
  });
});
