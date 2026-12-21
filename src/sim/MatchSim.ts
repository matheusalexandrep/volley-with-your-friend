import { GAME_CONFIG } from '../game/config';
import type {
  BallState,
  CourtSide,
  MatchConfig,
  MatchState,
  PlayerControllerType,
  PlayerInput,
  PlayerState,
  PointBannerEvent,
  PointReason,
  SimEvent,
  TeamFormat,
  TeamId,
  TouchEvent,
} from '../game/types';
import { createEmptyInput } from '../game/types';
import {
  getCourtSide,
  isPositionInBounds,
  predictBallLanding,
  stepBallKinematics,
} from './BallPhysics';
import { clamp, distVec3, distXZ, lengthVec3, vec3 } from './math';
import { stepPlayer } from './PlayerSim';
import {
  checkAssistedHit,
  checkBlockNetInterference,
  checkServeScreening,
  chooseBotSpikeParams,
  computeServeSpikeLaunch,
  computeServeTossVelocity,
  computeSpikeLaunch,
  computeUnderhandServe,
  evaluateSpikeContact,
  getDiveContactCenter,
  getOpponentTeam,
  getSpikeHandPosition,
  isFrontRowSlot,
  tryBlockTouch,
  tryPlayerTouch,
  type SpikeContactEval,
  type TouchOutcome,
} from './TouchSystem';

const BOT_NAMES_ALLY = ['Léo', 'Caio', 'Bia'];
const BOT_NAMES_OPP = ['Vini', 'Rafa', 'Nina', 'Téo'];

/**
 * Base formation slots (x, zDistFromNet) for each format 1v1 .. 4v4.
 * Slot 0 for Team A is the human player.
 */
export function getFormationPositions(format: TeamFormat): Array<{ x: number; zDist: number; role: string }> {
  switch (format) {
    case 1:
      return [{ x: 0, zDist: 4.5, role: 'All-Round' }];
    case 2:
      return [
        { x: -1.8, zDist: 4.8, role: 'Defesa Esq' },
        { x: 1.8, zDist: 2.5, role: 'Rede Dir' },
      ];
    case 3:
      return [
        { x: 0, zDist: 5.5, role: 'Fundo' },
        { x: -2.3, zDist: 2.3, role: 'Ponta Esq' },
        { x: 2.3, zDist: 2.3, role: 'Levantador' },
      ];
    case 4:
      return [
        { x: -1.8, zDist: 5.8, role: 'Fundo Esq' },
        { x: 1.8, zDist: 5.8, role: 'Fundo Dir' },
        { x: -2.4, zDist: 2.1, role: 'Ponta Esq' },
        { x: 2.4, zDist: 2.1, role: 'Levantador' },
      ];
  }
}

export class MatchSim {
  public state: MatchState;
  public spikeSlowMoEnabled = true;
  private serveChargeDir = 1;
  private serveTossDir: 1 | -1 = 1;
  private prevJumpHeld = new Map<string, boolean>();
  private prevPrimaryHeld = new Map<string, boolean>();
  private serveTimeoutTimer = 0;
  /** Server's Z coordinate at the exact tick their feet left the sand for a jump serve (foot-fault check) */
  private serverTakeoffZ: number | null = null;
  /** Short deterministic ball history (last 7 ticks ≈ 116 ms) for remote online lag-compensated hit registration */
  private ballHistory: Array<{
    tick: number;
    touchEpoch: number;
    pos: { x: number; y: number; z: number };
    vel: { x: number; y: number; z: number };
  }> = [];

  constructor(config: MatchConfig) {
    this.state = this.createInitialState(config);
    this.positionPlayersForServe();
  }

  private createInitialState(config: MatchConfig): MatchState {
    const players: PlayerState[] = [];
    const teamSides: Record<TeamId, CourtSide> = { A: 1, B: -1 };
    const formation = getFormationPositions(config.teamFormat);

    const slotLookup = new Map<string, { name: string; controller: PlayerControllerType }>();
    if (config.slots) {
      for (const seed of config.slots) {
        slotLookup.set(`${seed.team}-${seed.slotIndex}`, {
          name: seed.name,
          controller: seed.controller,
        });
      }
    }

    // Team A
    for (let i = 0; i < config.teamFormat; i++) {
      const slot = formation[i];
      const id = `A-${i}`;
      const seeded = slotLookup.get(id);
      const isDefaultLocal = !config.slots && i === 0;
      const controller: PlayerControllerType = seeded
        ? seeded.controller
        : isDefaultLocal
          ? 'local'
          : 'bot';
      const name = seeded
        ? seeded.name
        : isDefaultLocal
          ? config.playerName || 'Jogador'
          : BOT_NAMES_ALLY[(i - 1 + BOT_NAMES_ALLY.length) % BOT_NAMES_ALLY.length];
      players.push({
        id,
        name,
        team: 'A',
        slotIndex: i,
        controller,
        position: vec3(slot.x * teamSides.A, 0, slot.zDist * teamSides.A),
        velocity: vec3(),
        facingYaw: Math.PI,
        isGrounded: true,
        diveTimer: 0,
        diveRecoveryTimer: 0,
        diveCooldownTimer: 0,
        diveDirX: 0,
        diveDirZ: -1,
        touchCooldown: 0,
        primaryBufferTimer: 0,
        secondaryBufferTimer: 0,
        setCharging: false,
        setCharge: 0,
        setChargeDir: 1,
        releasedSetPower: 0.45,
        setAimTarget: vec3(0, 0.04, GAME_CONFIG.touch.set.targetNetZ * teamSides.A),
        lastAction: 'none',
        actionAnimTimer: 0,
        isBlocking: false,
        isFrontRow: isFrontRowSlot(i, config.teamFormat, 0),
        carryContactTimer: 0,
        aiRole: slot.role,
        aiState: 'idle',
        aiTargetX: slot.x * teamSides.A,
        aiTargetZ: slot.zDist * teamSides.A,
      });
    }

    // Team B
    for (let i = 0; i < config.teamFormat; i++) {
      const slot = formation[i];
      const id = `B-${i}`;
      const seeded = slotLookup.get(id);
      const controller: PlayerControllerType = seeded ? seeded.controller : 'bot';
      const name = seeded ? seeded.name : BOT_NAMES_OPP[i % BOT_NAMES_OPP.length];
      players.push({
        id,
        name,
        team: 'B',
        slotIndex: i,
        controller,
        position: vec3(slot.x * teamSides.B, 0, slot.zDist * teamSides.B),
        velocity: vec3(),
        facingYaw: 0,
        isGrounded: true,
        diveTimer: 0,
        diveRecoveryTimer: 0,
        diveCooldownTimer: 0,
        diveDirX: 0,
        diveDirZ: 1,
        touchCooldown: 0,
        primaryBufferTimer: 0,
        secondaryBufferTimer: 0,
        setCharging: false,
        setCharge: 0,
        setChargeDir: 1,
        releasedSetPower: 0.45,
        setAimTarget: vec3(0, 0.04, GAME_CONFIG.touch.set.targetNetZ * teamSides.B),
        lastAction: 'none',
        actionAnimTimer: 0,
        isBlocking: false,
        isFrontRow: isFrontRowSlot(i, config.teamFormat, 0),
        carryContactTimer: 0,
        aiRole: slot.role,
        aiState: 'idle',
        aiTargetX: slot.x * teamSides.B,
        aiTargetZ: slot.zDist * teamSides.B,
      });
    }

    const ball: BallState = {
      position: vec3(0, 1.2, GAME_CONFIG.court.serveLineZ),
      velocity: vec3(),
      spin: vec3(),
      inPlay: false,
      lastTouchedByTeam: null,
      lastTouchedByPlayerId: null,
      lastTouchType: null,
      crossedNetSinceServe: false,
      isServeBall: true,
      simultaneousNetContest: false,
      prediction: {
        willLand: false,
        landingPos: vec3(),
        timeToLand: 0,
        landingSide: 1,
        inBounds: true,
        hitsNet: false,
        points: [],
      },
    };

    const playerName = config.playerName.trim() || 'Jogador';
    return {
      tick: 0,
      elapsedSec: 0,
      phase: 'serve_ready',
      phaseTimer: 0,
      config: { ...config, playerName },
      teamNames: config.teamNames ?? {
        A: `Time ${playerName}`,
        B: 'Solares Bots',
      },
      teamSides,
      score: { A: 0, B: 0 },
      setsWon: { A: 0, B: 0 },
      currentSet: 1,
      setHistory: [],
      servingTeam: 'A',
      serverIndex: { A: 0, B: 0 },
      activeServerId: 'A-0',
      serveCharge: 0,
      serveCharging: false,
      serveTossed: false,
      serveAimTarget: vec3(0, 0, -5.5),
      serveTossCharging: false,
      serveTossHeight: 0,
      serveTossTarget: vec3(0, 0.04, GAME_CONFIG.court.serveLineZ - 0.4),
      serveClockRemaining: GAME_CONFIG.serve.serveShotClockSec,
      serveTossUsed: false,
      currentSideTeam: 'A',
      teamTouchCount: 0,
      lastTouchPlayerId: null,
      firstTouchHardDefenseWindow: 0,
      players,
      ball,
      stats: {
        A: { aces: 0, attacks: 0, blocks: 0, errors: 0 },
        B: { aces: 0, attacks: 0, blocks: 0, errors: 0 },
      },
      lastTouchEvent: null,
      lastPointBanner: null,
      spikeCharge: null,
      postSpikeSlowMoTimer: 0,
      incomingSpikeTarget: null,
      lastSpikeDebug: null,
      winner: null,
    };
  }

  public getTeamBySide(side: CourtSide): TeamId {
    return this.state.teamSides.A === side ? 'A' : 'B';
  }

  public getLocalPlayer(localPlayerId?: string): PlayerState {
    if (localPlayerId) {
      const found = this.state.players.find((p) => p.id === localPlayerId);
      if (found) return found;
    }
    return this.state.players.find((p) => p.controller === 'local') ?? this.state.players[0];
  }

  public setPlayerController(
    playerId: string,
    controller: PlayerControllerType,
    name?: string
  ): void {
    const p = this.getPlayerById(playerId);
    if (!p) return;
    p.controller = controller;
    if (name !== undefined) {
      p.name = name;
    }
  }

  public getPlayerById(id: string): PlayerState | undefined {
    return this.state.players.find((p) => p.id === id);
  }

  /** Resets the current rally without changing the scoreboard (R key) */
  public restartRally(): SimEvent[] {
    if (this.state.phase === 'match_over') return [];
    this.state.phase = 'serve_ready';
    this.state.phaseTimer = 0;
    this.state.lastPointBanner = null;
    this.positionPlayersForServe();
    return [{ type: 'whistle' }];
  }

  public positionPlayersForServe(): void {
    const s = this.state;
    const formation = getFormationPositions(s.config.teamFormat);
    const servingTeam = s.servingTeam;
    const serveSlot = s.serverIndex[servingTeam] % s.config.teamFormat;
    s.activeServerId = `${servingTeam}-${serveSlot}`;

    for (const p of s.players) {
      const side = s.teamSides[p.team];
      const slot = formation[p.slotIndex];
      p.velocity = vec3();
      p.isGrounded = true;
      p.diveTimer = 0;
      p.diveRecoveryTimer = 0;
      p.diveCooldownTimer = 0;
      p.touchCooldown = 0;
      p.primaryBufferTimer = 0;
      p.secondaryBufferTimer = 0;
      p.setCharging = false;
      p.setCharge = 0;
      p.setChargeDir = 1;
      p.releasedSetPower = 0.45;
      p.setAimTarget = vec3(0, 0.04, GAME_CONFIG.touch.set.targetNetZ * side);
      p.isBlocking = false;
      p.isFrontRow = isFrontRowSlot(p.slotIndex, s.config.teamFormat, s.serverIndex[p.team]);
      p.carryContactTimer = 0;
      p.lastAction = 'none';
      p.actionAnimTimer = 0;
      p.facingYaw = side === 1 ? Math.PI : 0;

      if (p.id === s.activeServerId) {
        p.position = vec3(
          (slot.x === 0 ? 0 : Math.sign(slot.x) * 1.4) * side,
          0,
          GAME_CONFIG.court.serveLineZ * side
        );
      } else {
        p.position = vec3(slot.x * side, 0, slot.zDist * side);
      }
      p.aiTargetX = p.position.x;
      p.aiTargetZ = p.position.z;
    }

    const server = this.getPlayerById(s.activeServerId)!;
    const srvSide = s.teamSides[servingTeam];
    const oppSide: CourtSide = srvSide === 1 ? -1 : 1;

    s.ball.position = vec3(
      server.position.x + 0.32 * srvSide,
      1.18,
      server.position.z - 0.45 * srvSide
    );
    s.ball.velocity = vec3();
    s.ball.spin = vec3();
    s.ball.inPlay = false;
    s.ball.lastTouchedByTeam = servingTeam;
    s.ball.lastTouchedByPlayerId = server.id;
    s.ball.lastTouchType = null;
    s.ball.crossedNetSinceServe = false;
    s.ball.isServeBall = true;
    s.ball.simultaneousNetContest = false;
    s.ball.prediction = predictBallLanding(s.ball);

    s.serveCharge = 0;
    s.serveCharging = false;
    s.serveTossed = false;
    s.serveTossCharging = false;
    s.serveTossHeight = 0;
    s.serveTossTarget = vec3(
      server.position.x,
      0.04,
      server.position.z - 0.4 * srvSide
    );
    s.serveClockRemaining = GAME_CONFIG.serve.serveShotClockSec;
    s.serveTossUsed = false;
    s.firstTouchHardDefenseWindow = 0;
    this.serverTakeoffZ = null;
    this.ballHistory = [];
    s.spikeCharge = null;
    s.postSpikeSlowMoTimer = 0;
    s.incomingSpikeTarget = null;
    this.serveChargeDir = 1;
    this.serveTossDir = 1;
    this.serveTimeoutTimer = 0;
    s.serveAimTarget = vec3(0, 0, oppSide * 5.6);
    s.currentSideTeam = servingTeam;
    s.teamTouchCount = 0;
    s.lastTouchPlayerId = null;
  }

  /**
   * Advances the entire match simulation by one fixed tick `dt`.
   * `realDt` tracks unscaled wall-clock time so 2-stage spike slow-mo lasts 1.0 real second.
   */
  public step(inputs: Map<string, PlayerInput>, dt: number, realDt = dt): SimEvent[] {
    const events: SimEvent[] = [];
    const s = this.state;
    s.tick++;
    s.elapsedSec += dt;

    if (s.phase === 'match_over') {
      return events;
    }

    // Handle celebratory / inter-point timers
    if (s.phase === 'point_scored' || s.phase === 'set_over') {
      s.phaseTimer -= dt;
      // Keep ball bouncing gently during celebration
      if (s.ball.inPlay) {
        stepBallKinematics(s.ball.position, s.ball.velocity, dt);
        s.ball.prediction = predictBallLanding(s.ball);
      }
      // Allow players to coast/land smoothly
      for (const p of s.players) {
        stepPlayer(p, createEmptyInput(), dt, {
          courtSide: s.teamSides[p.team],
          freezeMovement: true,
        });
      }

      if (s.phaseTimer <= 0) {
        if (s.phase === 'set_over') {
          this.startNextSet();
        }
        s.phase = 'serve_ready';
        s.lastPointBanner = null;
        this.positionPlayersForServe();
        events.push({ type: 'whistle' });
      }
      return events;
    }

    // Step all players at slowed `dt` (0.5x during spike charge so the whole game keeps flowing naturally!)
    const aiSpeedMult = GAME_CONFIG.ai[s.config.difficulty].speedMultiplier;
    const chargingAttackerId = s.spikeCharge?.playerId ?? null;
    for (const p of s.players) {
      if (p.id === chargingAttackerId) {
        // Keep attacker's jump arc flowing naturally in 0.5x slow-mo (with mild air-hang gravity)
        p.velocity.y -= GAME_CONFIG.player.gravity * 0.45 * dt;
        p.position.x += p.velocity.x * dt;
        p.position.y = Math.max(0.55, p.position.y + p.velocity.y * dt);
        p.position.z += p.velocity.z * dt;
        continue;
      }
      const inp = inputs.get(p.id) ?? createEmptyInput();
      const isActiveServerReady = s.phase === 'serve_ready' && p.id === s.activeServerId;
      // Humans stay at full 1.0x speed during post-spike ball slow-mo so they can chase spikes;
      // bots match the slowed ball pace so player spikes remain genuinely scoreable!
      const playerStepDt =
        p.controller === 'bot' && s.postSpikeSlowMoTimer > 0
          ? dt * GAME_CONFIG.touch.spike.postSpikeSlowMoTimeScale
          : dt;
      const preJumpZ = p.position.z;
      const stepRes = stepPlayer(p, inp, playerStepDt, {
        courtSide: s.teamSides[p.team],
        speedMultiplier: p.controller === 'bot' ? aiSpeedMult : 1.0,
        restrictBehindBaseline: isActiveServerReady,
      });
      if (p.id === s.activeServerId && (s.phase === 'serve_ready' || s.phase === 'serve_toss')) {
        if (stepRes.startedJump) {
          this.serverTakeoffZ = preJumpZ;
        } else if (p.isGrounded) {
          this.serverTakeoffZ = null;
        }
      }
      if (stepRes.startedDive) {
        events.push({ type: 'dive', position: { ...p.position } });
      }
    }

    // Phase-specific ball & rule logic
    if (s.phase === 'serve_ready') {
      this.stepServeReady(inputs, dt, events);
    } else if (s.phase === 'serve_toss') {
      this.stepServeToss(inputs, dt, events);
    } else if (s.phase === 'rally') {
      if (s.spikeCharge) {
        this.stepSpikeCharge(inputs, realDt, events);
      } else {
        if (s.postSpikeSlowMoTimer > 0) {
          s.postSpikeSlowMoTimer = Math.max(0, s.postSpikeSlowMoTimer - realDt);
        }
        this.stepRally(inputs, dt, events);
      }
    }

    // Update previous button edge states
    for (const p of s.players) {
      const inp = inputs.get(p.id) ?? createEmptyInput();
      this.prevJumpHeld.set(p.id, inp.jump);
      this.prevPrimaryHeld.set(p.id, inp.primaryHeld);
    }

    return events;
  }

  private stepServeReady(
    inputs: Map<string, PlayerInput>,
    dt: number,
    events: SimEvent[]
  ): void {
    const s = this.state;
    const server = this.getPlayerById(s.activeServerId)!;
    const srvSide = s.teamSides[server.team];
    const oppSide: CourtSide = srvSide === 1 ? -1 : 1;
    const inp = inputs.get(server.id) ?? createEmptyInput();
    const court = GAME_CONFIG.court;

    const srv = GAME_CONFIG.serve;

    // Rule 5 (8-second serve clock after referee whistle)
    s.serveClockRemaining = Math.max(0, s.serveClockRemaining - dt);
    if (s.serveClockRemaining <= 0) {
      const opp = getOpponentTeam(server.team);
      s.stats[server.team].errors++;
      this.awardPoint(
        opp,
        'serve_timeout',
        'ESTOURO DE 8s!',
        `${server.name} excedeu os 8 segundos após o apito`,
        events
      );
      return;
    }

    // Position ball in server's hand (follows jump height if server jumps — Jump never tosses the ball!)
    s.ball.position.x = server.position.x + 0.34 * srvSide;
    s.ball.position.y = server.position.y + 1.18 + Math.sin(s.elapsedSec * 4) * 0.03;
    s.ball.position.z = server.position.z - 0.44 * srvSide;
    s.ball.velocity = vec3();

    // Update serve aim reticle on opponent's court (allows running slightly outside lines!)
    const maxAimX = court.halfWidth + 1.35;
    const maxDepthZ = court.halfLength + 1.4;
    const aimWorldX = clamp(inp.aimX * srvSide * maxAimX, -maxAimX, maxAimX);
    const depthNorm = clamp((inp.aimDepth + 1) * 0.5, 0, 1);
    s.serveAimTarget = {
      x: aimWorldX,
      y: 0.04,
      z: oppSide * (1.8 + depthNorm * (maxDepthZ - 1.8)),
    };

    // Update serve toss target strictly on the SERVER'S side (Levantar can NEVER cross the net!)
    const maxTossX = court.halfWidth + court.serveZoneExtraX;
    const maxTossZ = court.serveLineZ + court.serveZoneDepth;
    const tossX = clamp(inp.setTargetX * srvSide * maxTossX, -maxTossX, maxTossX);
    const tossZMag = clamp(
      srv.tossMinZFromNet + clamp(inp.setTargetZ, 0, 1) * (maxTossZ - srv.tossMinZFromNet),
      srv.tossMinZFromNet,
      maxTossZ
    );
    s.serveTossTarget = {
      x: tossX,
      y: 0.04,
      z: srvSide * tossZMag,
    };

    // Option 1: Button Levantar (Right Click / K -> secondaryHeld) controls vertical serve toss height & location!
    // (Jump / Space does NOT toss the ball anymore.)
    if (inp.secondaryHeld && !s.serveCharging) {
      if (!s.serveTossCharging) {
        s.serveTossCharging = true;
        s.serveTossHeight = srv.tossMinHeightLevel;
        this.serveTossDir = 1;
      } else {
        s.serveTossHeight += this.serveTossDir * srv.tossChargeRate * dt;
        if (s.serveTossHeight >= srv.tossMaxHeightLevel) {
          s.serveTossHeight = srv.tossMaxHeightLevel;
          this.serveTossDir = -1;
        } else if (s.serveTossHeight <= srv.tossMinHeightLevel) {
          s.serveTossHeight = srv.tossMinHeightLevel;
          this.serveTossDir = 1;
        }
      }
      return;
    } else if (s.serveTossCharging && !inp.secondaryHeld && !s.serveTossUsed) {
      // Released Levantar -> execute single permitted vertical toss along exact previewed trajectory!
      const heightLevel = clamp(s.serveTossHeight, srv.tossMinHeightLevel, srv.tossMaxHeightLevel);
      s.serveTossCharging = false;
      s.serveTossHeight = heightLevel;
      s.serveTossUsed = true;
      s.phase = 'serve_toss';
      s.serveTossed = true;
      s.ball.inPlay = true;
      s.ball.velocity = computeServeTossVelocity(s.ball.position, s.serveTossTarget, heightLevel);
      s.ball.spin = { x: -srvSide * (2.5 + heightLevel * 4), y: 0, z: 0 };
      s.ball.prediction = predictBallLanding(s.ball);
      server.lastAction = 'set';
      server.actionAnimTimer = 0.34;
      server.secondaryBufferTimer = 0;
      return;
    }

    // Option 2: Hold & Release Primary for Underhand / Standing Serve
    if (inp.primaryHeld) {
      s.serveCharging = true;
      s.serveCharge += this.serveChargeDir * GAME_CONFIG.serve.chargeRate * dt;
      if (s.serveCharge >= 1) {
        s.serveCharge = 1;
        this.serveChargeDir = -1;
      } else if (s.serveCharge <= 0.25) {
        s.serveCharge = 0.25;
        this.serveChargeDir = 1;
      }
    } else if (s.serveCharging) {
      // Rule 5 (Local): server cannot step on or inside the baseline at the moment of the strike
      const strikeZ =
        !server.isGrounded && this.serverTakeoffZ !== null
          ? Math.abs(this.serverTakeoffZ)
          : Math.abs(server.position.z);
      if (strikeZ <= court.halfLength + GAME_CONFIG.rules.baselineFootFaultMargin) {
        const opp = getOpponentTeam(server.team);
        s.serveCharging = false;
        s.serveCharge = 0;
        s.stats[server.team].errors++;
        this.awardPoint(
          opp,
          'foot_fault',
          'FALTA DE PÉ!',
          `${server.name} pisou na linha de fundo ao sacar`,
          events
        );
        return;
      }

      // Rule 5 (Barreira / Cortina): serving teammates cannot screen the opponent's view
      if (checkServeScreening(server, srvSide, s.serveAimTarget, s.players)) {
        const opp = getOpponentTeam(server.team);
        s.serveCharging = false;
        s.serveCharge = 0;
        s.stats[server.team].errors++;
        this.awardPoint(
          opp,
          'screening',
          'BARREIRA (CORTINA)!',
          `${s.teamNames[server.team]} obstruiu a visão do saque`,
          events
        );
        return;
      }

      // Released! Fire standing serve
      const charge = clamp(s.serveCharge, GAME_CONFIG.serve.minPower, GAME_CONFIG.serve.maxPower);
      const { velocity, grade, errorRatio } = computeUnderhandServe(
        s.ball.position,
        s.serveAimTarget,
        charge,
        s.tick
      );
      s.ball.velocity = velocity;
      s.ball.spin = { x: oppSide * 7, y: 0, z: 0 };
      s.ball.inPlay = true;
      s.ball.lastTouchedByTeam = server.team;
      s.ball.lastTouchedByPlayerId = server.id;
      s.ball.lastTouchType = 'serve_underhand';
      s.ball.isServeBall = true;
      s.ball.crossedNetSinceServe = false;
      s.ball.prediction = predictBallLanding(s.ball);

      s.phase = 'rally';
      s.serveCharging = false;
      s.serveCharge = 0;
      s.currentSideTeam = server.team;
      s.teamTouchCount = 1;
      s.lastTouchPlayerId = server.id;
      server.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
      server.lastAction = 'serve_underhand';
      server.actionAnimTimer = 0.42;

      const touchEvent: TouchEvent = {
        tick: s.tick,
        playerId: server.id,
        playerName: server.name,
        team: server.team,
        touchType: 'serve_underhand',
        grade,
        errorRatio,
        position: { ...s.ball.position },
      };
      s.lastTouchEvent = touchEvent;
      events.push({ type: 'touch', touch: touchEvent });
    } else {
      // Safety timeout only for bots if stuck (never auto-penalize human casually aiming)
      if (server.controller === 'bot') {
        this.serveTimeoutTimer += dt;
        if (this.serveTimeoutTimer > GAME_CONFIG.serve.serveTimeoutSec) {
          s.serveCharging = true;
          s.serveCharge = 0.78;
        }
      }
    }
  }

  private stepServeToss(
    inputs: Map<string, PlayerInput>,
    dt: number,
    events: SimEvent[]
  ): void {
    const s = this.state;
    const server = this.getPlayerById(s.activeServerId)!;
    const srvSide = s.teamSides[server.team];
    const oppSide: CourtSide = srvSide === 1 ? -1 : 1;
    const inp = inputs.get(server.id) ?? createEmptyInput();
    const court = GAME_CONFIG.court;

    // Rule 5 (8-second serve clock continues until the tossed ball is struck)
    s.serveClockRemaining = Math.max(0, s.serveClockRemaining - dt);
    if (s.serveClockRemaining <= 0) {
      const opp = getOpponentTeam(server.team);
      s.serveTossHeight = 0;
      s.stats[server.team].errors++;
      this.awardPoint(
        opp,
        'serve_timeout',
        'ESTOURO DE 8s!',
        `${server.name} excedeu os 8 segundos para golpear o saque`,
        events
      );
      return;
    }

    // Update opponent aim reticle while running up for the serve strike
    const maxAimX = court.halfWidth + 1.35;
    const maxDepthZ = court.halfLength + 1.4;
    const aimWorldX = clamp(inp.aimX * srvSide * maxAimX, -maxAimX, maxAimX);
    const depthNorm = clamp((inp.aimDepth + 1) * 0.5, 0, 1);
    s.serveAimTarget = {
      x: aimWorldX,
      y: 0.04,
      z: oppSide * (1.8 + depthNorm * (maxDepthZ - 1.8)),
    };

    this.recordBallHistory();
    const stepRes = stepBallKinematics(s.ball.position, s.ball.velocity, dt);
    s.ball.prediction = predictBallLanding(s.ball);

    // Rule: Levantar (secondary) can NEVER be used to send the ball over the net during serve!
    server.secondaryBufferTimer = 0;

    const wantsHit = (inp.primaryAction || server.primaryBufferTimer > 0) && server.touchCooldown <= 0;
    if (wantsHit) {
      if (!server.isGrounded) {
        // High-power Serve Spike in midair! Power scales with toss height + positioning + contact timing.
        const { evalRes, contactPos } = this.evaluateSpikeWithLagComp(server, srvSide);
        if (!evalRes.inRange) {
          const handPos = getSpikeHandPosition(server, srvSide);
          const farWhiff =
            distVec3(s.ball.position, handPos) > GAME_CONFIG.touch.spike.attackSphereRadius + 1.4;
          if (inp.primaryAction && farWhiff) {
            server.lastAction = 'spike';
            server.actionAnimTimer = 0.36;
            server.touchCooldown = 0.24;
            server.primaryBufferTimer = 0;
            events.push({
              type: 'spike_miss',
              playerId: server.id,
              playerName: server.name,
              grade: 'miss',
              position: { ...server.position },
            });
          }
        } else {
          if (contactPos) {
            s.ball.position = { ...contactPos };
          }
          // Rule 5 (Foot Fault): takeoff before striking must be strictly behind the baseline
          // (landing inside the court AFTER striking is completely legal!)
          const takeoffZMag =
            this.serverTakeoffZ !== null
              ? Math.abs(this.serverTakeoffZ)
              : Math.abs(server.position.z);
          if (takeoffZMag <= court.halfLength + GAME_CONFIG.rules.baselineFootFaultMargin) {
            const opp = getOpponentTeam(server.team);
            s.serveTossHeight = 0;
            s.stats[server.team].errors++;
            this.awardPoint(
              opp,
              'foot_fault',
              'FALTA DE PÉ!',
              `${server.name} pisou na linha antes de saltar para o saque`,
              events
            );
            return;
          }

          // Rule 5 (Screening / Barreira)
          if (checkServeScreening(server, srvSide, s.serveAimTarget, s.players)) {
            const opp = getOpponentTeam(server.team);
            s.serveTossHeight = 0;
            s.stats[server.team].errors++;
            this.awardPoint(
              opp,
              'screening',
              'BARREIRA (CORTINA)!',
              `${s.teamNames[server.team]} obstruiu a visão do saque`,
              events
            );
            return;
          }

          const launch = computeServeSpikeLaunch(
            s.ball.position,
            server,
            srvSide,
            inp,
            s.serveTossHeight,
            evalRes,
            s.tick
          );
          s.ball.velocity = launch.velocity;
          s.ball.spin = launch.spin;
          s.ball.lastTouchedByTeam = server.team;
          s.ball.lastTouchedByPlayerId = server.id;
          s.ball.lastTouchType = 'serve_jump';
          s.ball.isServeBall = true;
          s.ball.crossedNetSinceServe = false;
          s.ball.prediction = predictBallLanding(s.ball);

          s.phase = 'rally';
          s.serveTossed = false;
          s.serveTossHeight = 0;
          s.postSpikeSlowMoTimer = this.spikeSlowMoEnabled
            ? GAME_CONFIG.touch.spike.postSpikeSlowMoDuration
            : 0;
          s.currentSideTeam = server.team;
          s.teamTouchCount = 1;
          s.lastTouchPlayerId = server.id;
          server.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
          server.primaryBufferTimer = 0;
          // Distinct spike animation differentiating serve spike from conventional serve!
          server.lastAction = 'spike';
          server.actionAnimTimer = 0.45;

          const touchEvent: TouchEvent = {
            tick: s.tick,
            playerId: server.id,
            playerName: server.name,
            team: server.team,
            touchType: 'serve_jump',
            grade: evalRes.grade,
            errorRatio: evalRes.errorRatio,
            position: { ...s.ball.position },
            timingOffsetSec: evalRes.timingOffsetSec,
            power: launch.power,
            speedKmh: launch.speedKmh,
            goldBonus: launch.goldBonus,
          };
          s.lastTouchEvent = touchEvent;
          events.push({ type: 'touch', touch: touchEvent, intensity: clamp(launch.power, 0.35, 1) });
          return;
        }
      } else {
        // Conventional grounded serve after tossing the ball (power informed by toss height)
        const hDist = Math.hypot(
          server.position.x - s.ball.position.x,
          server.position.z - s.ball.position.z
        );
        if (hDist <= GAME_CONFIG.touch.groundReach && s.ball.position.y <= GAME_CONFIG.touch.maxHeightGround) {
          // Rule 5 (Foot Fault): grounded strike must stay behind baseline
          if (Math.abs(server.position.z) <= court.halfLength + GAME_CONFIG.rules.baselineFootFaultMargin) {
            const opp = getOpponentTeam(server.team);
            s.serveTossHeight = 0;
            s.stats[server.team].errors++;
            this.awardPoint(
              opp,
              'foot_fault',
              'FALTA DE PÉ!',
              `${server.name} pisou na linha de fundo ao sacar`,
              events
            );
            return;
          }

          // Rule 5 (Screening / Barreira)
          if (checkServeScreening(server, srvSide, s.serveAimTarget, s.players)) {
            const opp = getOpponentTeam(server.team);
            s.serveTossHeight = 0;
            s.stats[server.team].errors++;
            this.awardPoint(
              opp,
              'screening',
              'BARREIRA (CORTINA)!',
              `${s.teamNames[server.team]} obstruiu a visão do saque`,
              events
            );
            return;
          }

          const chargeEquiv = clamp(0.45 + s.serveTossHeight * 0.42, 0.35, 0.92);
          const { velocity, grade, errorRatio } = computeUnderhandServe(
            s.ball.position,
            s.serveAimTarget,
            chargeEquiv,
            s.tick
          );
          s.ball.velocity = velocity;
          s.ball.spin = { x: oppSide * 7, y: 0, z: 0 };
          s.ball.lastTouchedByTeam = server.team;
          s.ball.lastTouchedByPlayerId = server.id;
          s.ball.lastTouchType = 'serve_underhand';
          s.ball.isServeBall = true;
          s.ball.crossedNetSinceServe = false;
          s.ball.prediction = predictBallLanding(s.ball);

          s.phase = 'rally';
          s.serveTossed = false;
          s.serveTossHeight = 0;
          s.currentSideTeam = server.team;
          s.teamTouchCount = 1;
          s.lastTouchPlayerId = server.id;
          server.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
          server.primaryBufferTimer = 0;
          server.lastAction = 'serve_underhand';
          server.actionAnimTimer = 0.42;

          const touchEvent: TouchEvent = {
            tick: s.tick,
            playerId: server.id,
            playerName: server.name,
            team: server.team,
            touchType: 'serve_underhand',
            grade,
            errorRatio,
            position: { ...s.ball.position },
          };
          s.lastTouchEvent = touchEvent;
          events.push({ type: 'touch', touch: touchEvent });
          return;
        }
      }
    }

    // If tossed ball drops onto the sand untouched -> serve fault!
    if (stepRes.hitGround) {
      const opp = getOpponentTeam(server.team);
      s.serveTossHeight = 0;
      s.stats[server.team].errors++;
      this.awardPoint(opp, 'net_fault', 'ERRO DE SAQUE!', `${server.name} perdeu o tempo do saque`, events);
    }
  }

  private stepRally(
    inputs: Map<string, PlayerInput>,
    dt: number,
    events: SimEvent[]
  ): void {
    const s = this.state;
    const court = GAME_CONFIG.court;
    const rules = GAME_CONFIG.rules;

    if (s.firstTouchHardDefenseWindow > 0) {
      s.firstTouchHardDefenseWindow = Math.max(0, s.firstTouchHardDefenseWindow - dt);
    }

    // Slow down ONLY the ball briefly after any spike while players keep moving at full 1.0x speed!
    const ballDt =
      s.postSpikeSlowMoTimer > 0
        ? dt * GAME_CONFIG.touch.spike.postSpikeSlowMoTimeScale
        : dt;
    const prevBallPos = { ...s.ball.position };
    this.recordBallHistory();
    const incomingBallSpeed = lengthVec3(s.ball.velocity);
    const stepRes = stepBallKinematics(s.ball.position, s.ball.velocity, ballDt);

    if (stepRes.hitNet) {
      events.push({ type: 'net_hit', position: { ...s.ball.position } });
    }

    // Rule 4 (Bola fora: antenas, postes ou objetos fora da quadra)
    if (stepRes.hitAntennaOrOutside || stepRes.hitPost || stepRes.hitExternalObject) {
      const faultTeam = s.ball.simultaneousNetContest
        ? this.getTeamBySide(getCourtSide(s.ball.position.z) === 1 ? -1 : 1)
        : (s.ball.lastTouchedByTeam ?? s.servingTeam);
      const winner = getOpponentTeam(faultTeam);
      s.ball.simultaneousNetContest = false;
      s.postSpikeSlowMoTimer = 0;
      s.stats[faultTeam].errors++;
      const label = stepRes.hitAntennaOrOutside
        ? 'ANTENA!'
        : stepRes.hitPost
          ? 'POSTE!'
          : 'FORA (OBJETO)!';
      const detail = stepRes.hitAntennaOrOutside
        ? `Bola de ${s.teamNames[faultTeam]} passou fora/na antena`
        : stepRes.hitPost
          ? `Bola de ${s.teamNames[faultTeam]} tocou no poste`
          : `Bola de ${s.teamNames[faultTeam]} tocou fora da área de jogo`;
      this.awardPoint(winner, 'antenna_or_object', label, detail, events);
      return;
    }

    // Rule 5 (Bola na rede no saque): crossing over or grazing the top tape is legal!
    if (stepRes.crossedNet) {
      const newSideTeam = this.getTeamBySide(stepRes.currentSide);
      if (s.ball.isServeBall) {
        s.ball.crossedNetSinceServe = true;
      }
      if (s.currentSideTeam !== newSideTeam) {
        s.currentSideTeam = newSideTeam;
        s.teamTouchCount = 0;
        s.lastTouchPlayerId = null;
        s.firstTouchHardDefenseWindow = 0;
      }
    }

    // Rule 5 (Barreira / Cortina): serving teammates cannot obstruct sightline until ball crosses net
    if (
      s.ball.isServeBall &&
      !s.ball.crossedNetSinceServe &&
      s.ball.lastTouchedByTeam === s.servingTeam
    ) {
      const server = this.getPlayerById(s.activeServerId);
      if (server) {
        const srvSide = s.teamSides[server.team];
        if (checkServeScreening(server, srvSide, s.serveAimTarget, s.players)) {
          const opp = getOpponentTeam(server.team);
          s.stats[server.team].errors++;
          this.awardPoint(
            opp,
            'screening',
            'BARREIRA (CORTINA)!',
            `${s.teamNames[server.team]} obstruiu a trajetória do saque`,
            events
          );
          return;
        }
      }
    }

    // 1. Check ground contact — allow last-millisecond sand-skim saves if a player ALREADY swung/dived in reach!
    if (stepRes.hitGround) {
      let savedOffSand = false;
      const skimY = Math.max(GAME_CONFIG.ball.radius + 0.04, Math.min(0.6, prevBallPos.y));
      for (const p of s.players) {
        const side = s.teamSides[p.team];
        if (prevBallPos.z * side < -0.25) continue;
        if (p.touchCooldown > 0 || this.isPlayerLockedFromTouching(p)) continue;
        const inp = inputs.get(p.id) ?? createEmptyInput();
        const activeSwing =
          p.primaryBufferTimer > 0 || p.secondaryBufferTimer > 0 || p.diveTimer > 0;
        if (!activeSwing) continue;
        const isDiving = p.diveTimer > 0;
        const reach = isDiving ? GAME_CONFIG.touch.diveReach : GAME_CONFIG.touch.groundReach;
        const maxY = isDiving
          ? GAME_CONFIG.touch.maxHeightDive
          : GAME_CONFIG.touch.maxHeightGround;
        const contactOrigin = isDiving ? getDiveContactCenter(p) : p.position;
        if (prevBallPos.y <= maxY && distXZ(contactOrigin, prevBallPos) <= reach) {
          // Lift ball just above sand so the regular touch resolution handles the save cleanly!
          s.ball.position.x = prevBallPos.x;
          s.ball.position.y = skimY;
          s.ball.position.z = prevBallPos.z;
          s.ball.velocity.y = Math.max(s.ball.velocity.y, -2.0);
          savedOffSand = true;
          void inp;
          break;
        }
      }
      if (!savedOffSand) {
        events.push({
          type: 'ground_bounce',
          position: { ...s.ball.position },
          intensity: clamp(Math.abs(s.ball.velocity.y) / 10, 0.2, 1),
        });
        this.resolveGroundPoint(events);
        return;
      }
    }

    // Rule 4 (Bola carregada / retida): holding primary/secondary continuously while ball sits inside hands
    for (const p of s.players) {
      if (this.isPlayerLockedFromTouching(p)) {
        p.carryContactTimer = 0;
        continue;
      }
      const inp = inputs.get(p.id) ?? createEmptyInput();
      const handCenterY = p.position.y + 1.45;
      const distToHands = Math.hypot(
        p.position.x - s.ball.position.x,
        handCenterY - s.ball.position.y,
        p.position.z - s.ball.position.z
      );
      if (
        (inp.primaryHeld || inp.secondaryHeld) &&
        distToHands <= rules.carryContactRadius &&
        s.ball.position.y >= 0.35 &&
        s.ball.position.y <= p.position.y + 2.45
      ) {
        p.carryContactTimer += dt;
        if (p.carryContactTimer >= rules.maxCarryContactSec) {
          const opp = getOpponentTeam(p.team);
          p.carryContactTimer = 0;
          s.stats[p.team].errors++;
          this.awardPoint(
            opp,
            'carried_ball',
            'BOLA CARREGADA!',
            `${p.name} reteve/carregou a bola em vez de rebatê-la`,
            events
          );
          return;
        }
      } else {
        p.carryContactTimer = Math.max(0, p.carryContactTimer - dt * 3);
      }
    }

    // 2. Check blocks & net interference first (airborne defenders near net)
    for (const p of s.players) {
      const side = s.teamSides[p.team];
      // Rule 6 (Invasão no bloqueio antes/durante ataque adversário)
      if (
        checkBlockNetInterference(
          p,
          side,
          s.ball,
          s.players,
          s.spikeCharge,
          s.teamTouchCount
        )
      ) {
        const opp = getOpponentTeam(p.team);
        s.stats[p.team].errors++;
        this.awardPoint(
          opp,
          'net_interference',
          'INVASÃO NO BLOQUEIO!',
          `${p.name} interferiu no espaço adversário antes do ataque`,
          events
        );
        return;
      }

      const block = tryBlockTouch(p, side, s.ball, s.tick);
      if (block) {
        // Rule 6 (Proibido bloquear o saque adversário)
        if (this.isActiveServeBall() && p.team !== s.servingTeam) {
          const opp = getOpponentTeam(p.team);
          s.stats[p.team].errors++;
          this.awardPoint(
            opp,
            'illegal_serve_attack',
            'BLOQUEIO NO SAQUE!',
            `${p.name} tentou bloquear o saque adversário`,
            events
          );
          return;
        }

        // Rule 6 (Apenas jogadores da linha de frente podem completar bloqueio acima da rede)
        if (!p.isFrontRow && s.ball.position.y >= court.netHeight - GAME_CONFIG.ball.radius) {
          const opp = getOpponentTeam(p.team);
          s.stats[p.team].errors++;
          this.awardPoint(
            opp,
            'back_row_block',
            'BLOQUEIO IRREGULAR!',
            `${p.name} é jogador de fundo e não pode bloquear acima da rede`,
            events
          );
          return;
        }

        // Rule 4 (Toque apoiado)
        const assisted = checkAssistedHit(p, s.players);
        if (assisted) {
          const opp = getOpponentTeam(p.team);
          s.stats[p.team].errors++;
          this.awardPoint(
            opp,
            'assisted_hit',
            'TOQUE APOIADO!',
            `${p.name} apoiou-se ${assisted === 'teammate' ? 'em um companheiro' : 'na estrutura da rede'}`,
            events
          );
          return;
        }

        // Check if an opponent player is simultaneously touching above the net (joust)
        const oppSimultaneous =
          Math.abs(s.ball.position.z) <= 1.25 &&
          s.ball.position.y >= court.netHeight - 0.25
            ? s.players.find((o) => {
                if (o.team === p.team || o.isGrounded || o.touchCooldown > 0) return false;
                if (!o.isBlocking && this.isPlayerLockedFromTouching(o)) return false;
                const oInp = inputs.get(o.id) ?? createEmptyInput();
                const wantsAct =
                  oInp.primaryAction ||
                  o.primaryBufferTimer > 0 ||
                  oInp.secondaryAction ||
                  o.secondaryBufferTimer > 0 ||
                  o.isBlocking;
                if (!wantsAct) return false;
                return distXZ(o.position, s.ball.position) <= GAME_CONFIG.touch.airReach;
              })
            : undefined;

        if (oppSimultaneous) {
          this.resolveSimultaneousOpponentNetTouch(p, oppSimultaneous, events);
          return;
        }

        s.ball.velocity = block.newVelocity;
        s.ball.spin = block.newSpin;
        s.ball.lastTouchedByTeam = p.team;
        s.ball.lastTouchedByPlayerId = p.id;
        s.ball.lastTouchType = 'block';
        s.ball.isServeBall = false;
        s.ball.simultaneousNetContest = false;
        s.ball.prediction = predictBallLanding(s.ball);

        // Rule 4 & 6: Block does NOT count as one of the team's 3 touches,
        // and the blocker is allowed to touch the ball again immediately after.
        s.postSpikeSlowMoTimer = 0;
        s.currentSideTeam = this.getTeamBySide(getCourtSide(s.ball.position.z));
        s.teamTouchCount = 0;
        s.lastTouchPlayerId = null;
        s.firstTouchHardDefenseWindow = 0;

        p.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
        p.lastAction = 'block';
        p.actionAnimTimer = 0.4;

        const touchEvent: TouchEvent = {
          tick: s.tick,
          playerId: p.id,
          playerName: p.name,
          team: p.team,
          touchType: 'block',
          grade: block.grade,
          errorRatio: block.errorRatio,
          position: { ...s.ball.position },
        };
        s.lastTouchEvent = touchEvent;
        events.push({ type: 'touch', touch: touchEvent });
        return;
      }
    }

    // 3. Check player touches (collecting all candidates on this tick for simultaneous touch rules)
    const ballSide = getCourtSide(s.ball.position.z);
    const orderedPlayers = [...s.players].sort((a, b) => {
      const aOnSide = s.teamSides[a.team] === ballSide ? 0 : 1;
      const bOnSide = s.teamSides[b.team] === ballSide ? 0 : 1;
      if (aOnSide !== bOnSide) return aOnSide - bOnSide;
      const da = Math.hypot(a.position.x - s.ball.position.x, a.position.z - s.ball.position.z);
      const db = Math.hypot(b.position.x - s.ball.position.x, b.position.z - s.ball.position.z);
      if (Math.abs(da - db) > 1e-6) return da - db;
      return a.id.localeCompare(b.id);
    });

    interface RegularTouchCandidate {
      player: PlayerState;
      outcome: TouchOutcome;
      side: CourtSide;
    }
    const regularCandidates: RegularTouchCandidate[] = [];

    for (const p of orderedPlayers) {
      const side = s.teamSides[p.team];
      // Prevent reaching across the net to hit balls far on opponent side
      if (s.ball.position.z * side < -0.35) continue;
      // Player who already took their touch cannot hit the ball again until another player/block/net crossing resets it
      if (this.isPlayerLockedFromTouching(p)) continue;

      const inp = inputs.get(p.id) ?? createEmptyInput();
      const spikeCfg = GAME_CONFIG.touch.spike;

      // --- 2-Stage Spike Check (Airborne near net + Primary Attack button) ---
      const wantsAirSpike =
        !p.isGrounded &&
        Math.abs(p.position.z) <= spikeCfg.attackNetZoneZ &&
        p.touchCooldown <= 0 &&
        (inp.primaryAction || p.primaryBufferTimer > 0) &&
        !inp.secondaryAction &&
        p.secondaryBufferTimer <= 0;

      if (wantsAirSpike) {
        const { evalRes, contactPos } = this.evaluateSpikeWithLagComp(p, side);
        if (!evalRes.inRange) {
          // Only trigger an immediate whiff/MISS if the ball is genuinely far from the hand;
          // if the ball is close and approaching, keep primaryBufferTimer alive so the click connects!
          const handPos = getSpikeHandPosition(p, side);
          const farWhiff = distVec3(s.ball.position, handPos) > spikeCfg.attackSphereRadius + 1.4;
          if (inp.primaryAction && farWhiff) {
            p.lastAction = 'spike';
            p.actionAnimTimer = 0.34;
            p.touchCooldown = 0.24;
            p.primaryBufferTimer = 0;
            s.lastSpikeDebug = {
              timingOffsetSec: evalRes.timingOffsetSec,
              grade: 'miss',
              power: 0,
              goldBonus: false,
              speedKmh: 0,
              speedMs: 0,
              predictedLanding: { ...s.ball.prediction.landingPos },
              predictedInBounds: s.ball.prediction.inBounds,
            };
            events.push({
              type: 'spike_miss',
              playerId: p.id,
              playerName: p.name,
              grade: 'miss',
              position: { ...p.position },
            });
          }
          continue;
        }
        if (contactPos) {
          s.ball.position = { ...contactPos };
        }

        // Rule 6 (Proibido atacar saque adversário na zona de frente inteiramente acima da rede)
        if (
          this.isActiveServeBall() &&
          p.team !== s.servingTeam &&
          Math.abs(p.position.z) <= court.attackZoneZ &&
          s.ball.position.y - GAME_CONFIG.ball.radius > court.netHeight
        ) {
          const opp = getOpponentTeam(p.team);
          s.stats[p.team].errors++;
          this.awardPoint(
            opp,
            'illegal_serve_attack',
            'ATAQUE NO SAQUE!',
            `${p.name} atacou o saque na zona de frente acima da rede`,
            events
          );
          return;
        }

        // Rule 4 (Toque apoiado)
        const assisted = checkAssistedHit(p, s.players);
        if (assisted) {
          const opp = getOpponentTeam(p.team);
          s.stats[p.team].errors++;
          this.awardPoint(
            opp,
            'assisted_hit',
            'TOQUE APOIADO!',
            `${p.name} apoiou-se ${assisted === 'teammate' ? 'em um companheiro' : 'na estrutura da rede'}`,
            events
          );
          return;
        }

        // Check simultaneous opponent touch above net before locking spike!
        if (
          Math.abs(s.ball.position.z) <= 1.25 &&
          s.ball.position.y >= court.netHeight - 0.25
        ) {
          const oppContest = orderedPlayers.find((o) => {
            if (o.team === p.team || o.isGrounded || o.touchCooldown > 0) return false;
            const oInp = inputs.get(o.id) ?? createEmptyInput();
            const oWants =
              oInp.primaryAction ||
              o.primaryBufferTimer > 0 ||
              oInp.secondaryAction ||
              o.secondaryBufferTimer > 0 ||
              o.isBlocking;
            return oWants && distXZ(o.position, s.ball.position) <= GAME_CONFIG.touch.airReach;
          });
          if (oppContest) {
            this.resolveSimultaneousOpponentNetTouch(p, oppContest, events);
            return;
          }
        }

        // In attack sphere! Check bot vs human 2-stage flow
        const isBot = p.controller === 'bot';
        const triggerSlowMoStage =
          (!isBot || spikeCfg.botSpikesTriggerSlowMo) &&
          (evalRes.grade === 'perfect' || evalRes.grade === 'good');

        // Validate possession/fault rules immediately before entering slow-mo
        if (triggerSlowMoStage) {
          if (s.currentSideTeam === p.team) {
            if (s.lastTouchPlayerId === p.id) {
              continue;
            }
            if (s.teamTouchCount + 1 > rules.maxTouchesPerTeam) {
              const opp = getOpponentTeam(p.team);
              s.stats[p.team].errors++;
              this.awardPoint(opp, 'four_touches', '4 TOQUES!', `${s.teamNames[p.team]} excedeu 3 toques`, events);
              return;
            }
          }

          // Lock ball to attacker's hand and start Stage 2 (Slow-Mo + Power Bar)!
          // Hold actionAnimTimer = 0 so the character coils in bow-and-arrow pose and ONLY whips on release!
          const handPos = getSpikeHandPosition(p, side);
          s.ball.position = { ...handPos };
          s.ball.velocity = vec3();
          p.primaryBufferTimer = 0;
          p.lastAction = 'spike';
          p.actionAnimTimer = 0;

          const useSlowMo = this.spikeSlowMoEnabled;
          const durationSec = useSlowMo
            ? spikeCfg.spikeSlowMoDuration
            : spikeCfg.spikeNoSlowMoDuration;
          const initialPower = 0.05;
          const preview = computeSpikeLaunch(handPos, side, inp, evalRes.grade, initialPower, s.tick);

          s.spikeCharge = {
            playerId: p.id,
            team: p.team,
            grade: evalRes.grade as 'perfect' | 'good',
            timingOffsetSec: evalRes.timingOffsetSec,
            realElapsedSec: 0,
            durationSec,
            power: initialPower,
            useSlowMo,
            hasGoldZone: evalRes.grade === 'perfect',
            predictedLanding: preview.predictedLanding,
            predictedInBounds: preview.predictedInBounds,
            predictedSpeedKmh: preview.speedKmh,
          };
          s.lastSpikeDebug = {
            timingOffsetSec: evalRes.timingOffsetSec,
            grade: evalRes.grade,
            power: initialPower,
            goldBonus: preview.goldBonus,
            speedKmh: preview.speedKmh,
            speedMs: preview.speedMs,
            predictedLanding: preview.predictedLanding,
            predictedInBounds: preview.predictedInBounds,
          };
          events.push({
            type: 'spike_timing',
            playerId: p.id,
            playerName: p.name,
            grade: evalRes.grade,
            position: { ...handPos },
          });
          return;
        }

        // Immediate spike execution: either BAD timing (no slow-mo!) or Bot spike
        const botChoice = isBot
          ? chooseBotSpikeParams(s.config.difficulty, inp.aimDepth, s.tick, p.slotIndex)
          : { grade: 'bad' as const, power: 0.15 };
        const launch = computeSpikeLaunch(
          s.ball.position,
          side,
          inp,
          botChoice.grade,
          botChoice.power,
          s.tick
        );
        this.applySpikeRelease(
          p,
          botChoice.grade,
          evalRes.timingOffsetSec,
          evalRes.errorRatio,
          botChoice.power,
          launch,
          events
        );
        return;
      }

      const teammates = s.players.filter((m) => m.team === p.team);
      const teamTouchesSoFar = s.currentSideTeam === p.team ? s.teamTouchCount : 0;

      const { outcome, contactPos: touchContactPos } = this.tryPlayerTouchWithLagComp(
        p,
        inp,
        side,
        teammates,
        teamTouchesSoFar
      );

      if (outcome) {
        if (touchContactPos) {
          s.ball.position = { ...touchContactPos };
        }
        regularCandidates.push({ player: p, outcome, side });
      }
    }

    if (regularCandidates.length > 0) {
      const primary = regularCandidates[0];
      const oppCand = regularCandidates.find((c) => c.player.team !== primary.player.team);

      // Rule 4 (Toques simultâneos: dois adversários acima da rede)
      if (
        oppCand &&
        Math.abs(s.ball.position.z) <= 1.25 &&
        s.ball.position.y >= court.netHeight - 0.25
      ) {
        this.resolveSimultaneousOpponentNetTouch(primary.player, oppCand.player, events);
        return;
      }

      // Rule 4 (Toques simultâneos: dois jogadores do mesmo time)
      const mateCand = regularCandidates.find(
        (c) => c.player.team === primary.player.team && c.player.id !== primary.player.id
      );

      if (mateCand) {
        const p1 = primary.player;
        const p2 = mateCand.player;

        // Check assisted hit on either teammate
        const a1 = checkAssistedHit(p1, s.players);
        const a2 = checkAssistedHit(p2, s.players);
        if (a1 || a2) {
          const opp = getOpponentTeam(p1.team);
          s.stats[p1.team].errors++;
          this.awardPoint(
            opp,
            'assisted_hit',
            'TOQUE APOIADO!',
            `${a1 ? p1.name : p2.name} apoiou-se para alcançar a bola`,
            events
          );
          return;
        }

        // Switching possession resets touch counter
        if (s.currentSideTeam !== p1.team) {
          s.currentSideTeam = p1.team;
          s.teamTouchCount = 0;
          s.lastTouchPlayerId = null;
          s.firstTouchHardDefenseWindow = 0;
        }

        // Simultaneous contact by 2 teammates counts as 2 touches (non-block)!
        const nextTouchCount = s.teamTouchCount + 2;
        if (nextTouchCount > rules.maxTouchesPerTeam) {
          const opp = getOpponentTeam(p1.team);
          s.stats[p1.team].errors++;
          this.awardPoint(
            opp,
            'four_touches',
            '4 TOQUES!',
            `Toque simultâneo de ${p1.name} e ${p2.name} excedeu 3 toques`,
            events
          );
          return;
        }

        s.postSpikeSlowMoTimer = 0;
        s.teamTouchCount = nextTouchCount;
        // Rule 4: Either of the two teammates is permitted to make the next touch!
        s.lastTouchPlayerId = null;
        s.firstTouchHardDefenseWindow = 0;
        s.ball.velocity = {
          x: (primary.outcome.newVelocity.x + mateCand.outcome.newVelocity.x) * 0.5,
          y: Math.max(primary.outcome.newVelocity.y, mateCand.outcome.newVelocity.y),
          z: (primary.outcome.newVelocity.z + mateCand.outcome.newVelocity.z) * 0.5,
        };
        s.ball.spin = primary.outcome.newSpin;
        s.ball.lastTouchedByTeam = p1.team;
        s.ball.lastTouchedByPlayerId = p1.id;
        s.ball.lastTouchType = primary.outcome.touchType;
        s.ball.isServeBall = false;
        s.ball.simultaneousNetContest = false;
        s.ball.prediction = predictBallLanding(s.ball);

        for (const pl of [p1, p2]) {
          pl.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
          pl.primaryBufferTimer = 0;
          pl.secondaryBufferTimer = 0;
          pl.carryContactTimer = 0;
          if (pl.setCharging) {
            pl.releasedSetPower = clamp(
              pl.setCharge,
              GAME_CONFIG.touch.set.minPower,
              GAME_CONFIG.touch.set.maxPower
            );
            pl.setCharging = false;
            pl.setCharge = 0;
            pl.setChargeDir = 1;
          }
          pl.lastAction = primary.outcome.touchType;
          pl.actionAnimTimer = 0.36;
        }

        const touchEvent: TouchEvent = {
          tick: s.tick,
          playerId: p1.id,
          playerName: `${p1.name} & ${p2.name}`,
          team: p1.team,
          touchType: primary.outcome.touchType,
          grade: primary.outcome.grade,
          errorRatio: primary.outcome.errorRatio,
          position: { ...s.ball.position },
        };
        s.lastTouchEvent = touchEvent;
        events.push({ type: 'touch', touch: touchEvent });
        return;
      }

      // Single player regular touch
      const p = primary.player;
      const outcome = primary.outcome;

      // Rule 6 (Proibido atacar saque adversário na zona de frente acima da rede)
      if (
        this.isActiveServeBall() &&
        p.team !== s.servingTeam &&
        (outcome.touchType === 'spike' || outcome.touchType === 'tip') &&
        Math.abs(p.position.z) <= court.attackZoneZ &&
        s.ball.position.y - GAME_CONFIG.ball.radius > court.netHeight
      ) {
        const opp = getOpponentTeam(p.team);
        s.stats[p.team].errors++;
        this.awardPoint(
          opp,
          'illegal_serve_attack',
          'ATAQUE NO SAQUE!',
          `${p.name} atacou o saque na zona de frente acima da rede`,
          events
        );
        return;
      }

      // Rule 4 (Toque apoiado)
      const assisted = checkAssistedHit(p, s.players);
      if (assisted) {
        const opp = getOpponentTeam(p.team);
        s.stats[p.team].errors++;
        this.awardPoint(
          opp,
          'assisted_hit',
          'TOQUE APOIADO!',
          `${p.name} apoiou-se ${assisted === 'teammate' ? 'em um companheiro' : 'na estrutura da rede'}`,
          events
        );
        return;
      }

      const wasServeBall = s.ball.isServeBall && s.ball.crossedNetSinceServe;
      const wasHardAttack =
        s.ball.lastTouchType === 'spike' ||
        s.ball.lastTouchType === 'serve_jump' ||
        incomingBallSpeed >= rules.hardDefenseBallSpeed;

      // Switching possession resets touch counter
      if (s.currentSideTeam !== p.team) {
        s.currentSideTeam = p.team;
        s.teamTouchCount = 0;
        s.lastTouchPlayerId = null;
        s.firstTouchHardDefenseWindow = 0;
      }

      // Player who already touched cannot hit again on the same team possession
      if (s.lastTouchPlayerId === p.id) {
        return;
      }

      // Rule 4 (Quatro toques): maximum 3 touches per team
      const nextTouchCount = s.teamTouchCount + 1;
      if (nextTouchCount > rules.maxTouchesPerTeam) {
        const opp = getOpponentTeam(p.team);
        s.stats[p.team].errors++;
        this.awardPoint(
          opp,
          'four_touches',
          '4 TOQUES!',
          `${s.teamNames[p.team]} excedeu 3 toques`,
          events
        );
        return;
      }

      void wasServeBall;
      void wasHardAttack;
      s.firstTouchHardDefenseWindow = 0;

      // Apply valid touch
      s.postSpikeSlowMoTimer = 0;
      s.teamTouchCount = nextTouchCount;
      s.lastTouchPlayerId = p.id;
      s.ball.velocity = outcome.newVelocity;
      s.ball.spin = outcome.newSpin;
      s.ball.lastTouchedByTeam = p.team;
      s.ball.lastTouchedByPlayerId = p.id;
      s.ball.lastTouchType = outcome.touchType;
      s.ball.isServeBall = false;
      s.ball.simultaneousNetContest = false;
      s.ball.prediction = predictBallLanding(s.ball);

      p.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
      p.primaryBufferTimer = 0;
      p.secondaryBufferTimer = 0;
      p.carryContactTimer = 0;
      if (p.setCharging) {
        p.releasedSetPower = clamp(
          p.setCharge,
          GAME_CONFIG.touch.set.minPower,
          GAME_CONFIG.touch.set.maxPower
        );
        p.setCharging = false;
        p.setCharge = 0;
        p.setChargeDir = 1;
      }
      p.lastAction = outcome.touchType;
      p.actionAnimTimer = 0.36;

      const touchEvent: TouchEvent = {
        tick: s.tick,
        playerId: p.id,
        playerName: p.name,
        team: p.team,
        touchType: outcome.touchType,
        grade: outcome.grade,
        errorRatio: outcome.errorRatio,
        position: { ...s.ball.position },
      };
      s.lastTouchEvent = touchEvent;
      events.push({ type: 'touch', touch: touchEvent });
      return;
    }

    s.ball.prediction = predictBallLanding(s.ball);

    // Telegraph an airborne bot's chosen spike landing spot BEFORE ball contact
    // so defenders immediately see where the spike is heading on the sand!
    s.incomingSpikeTarget = null;
    const spikeCfg = GAME_CONFIG.touch.spike;
    for (const p of s.players) {
      if (p.controller !== 'bot' || p.isGrounded) continue;
      const side = s.teamSides[p.team];
      if (Math.abs(p.position.z) > spikeCfg.attackNetZoneZ) continue;
      if (getCourtSide(s.ball.position.z) !== side) continue;
      const distToBall = Math.hypot(p.position.x - s.ball.position.x, p.position.z - s.ball.position.z);
      if (distToBall <= 3.6 && s.ball.position.y >= 1.65) {
        const inp = inputs.get(p.id) ?? createEmptyInput();
        const handPos = getSpikeHandPosition(p, side);
        const botChoice = chooseBotSpikeParams(s.config.difficulty, inp.aimDepth, s.tick, p.slotIndex);
        const preview = computeSpikeLaunch(handPos, side, inp, botChoice.grade, botChoice.power, s.tick);
        s.incomingSpikeTarget = {
          playerId: p.id,
          team: p.team,
          landingPos: preview.predictedLanding,
          inBounds: preview.predictedInBounds,
        };
        break;
      }
    }
  }

  private stepSpikeCharge(
    inputs: Map<string, PlayerInput>,
    realDt: number,
    events: SimEvent[]
  ): void {
    const s = this.state;
    const charge = s.spikeCharge;
    if (!charge) return;

    const attacker = this.getPlayerById(charge.playerId);
    if (!attacker) {
      s.spikeCharge = null;
      return;
    }

    const side = s.teamSides[attacker.team];
    const inp = inputs.get(attacker.id) ?? createEmptyInput();

    // Advance power bar in REAL time (0% -> 100% over durationSec = 1.0s slow-mo or 0.4s normal)
    charge.realElapsedSec = Math.min(charge.durationSec, charge.realElapsedSec + realDt);
    charge.power = clamp(charge.realElapsedSec / charge.durationSec, 0.05, 1.0);

    // Keep ball pinned to the attacker's hand so contact never slips
    const handPos = getSpikeHandPosition(attacker, side);
    s.ball.position = { ...handPos };
    s.ball.velocity = vec3();

    // Rule 6 (Invasão no bloqueio durante o golpe de ataque do adversário)
    for (const blocker of s.players) {
      if (blocker.team === attacker.team) continue;
      const bSide = s.teamSides[blocker.team];
      if (checkBlockNetInterference(blocker, bSide, s.ball, s.players, charge, s.teamTouchCount)) {
        const opp = getOpponentTeam(blocker.team);
        s.spikeCharge = null;
        s.stats[blocker.team].errors++;
        this.awardPoint(
          opp,
          'net_interference',
          'INVASÃO NO BLOQUEIO!',
          `${blocker.name} interferiu durante o golpe de ataque de ${attacker.name}`,
          events
        );
        return;
      }
    }

    // Live-preview trajectory & landing spot as player aims mouse and power rises
    const preview = computeSpikeLaunch(
      handPos,
      side,
      inp,
      charge.grade,
      charge.power,
      s.tick
    );
    charge.predictedLanding = preview.predictedLanding;
    charge.predictedInBounds = preview.predictedInBounds;
    charge.predictedSpeedKmh = preview.speedKmh;

    s.lastSpikeDebug = {
      timingOffsetSec: charge.timingOffsetSec,
      grade: charge.grade,
      power: charge.power,
      goldBonus: preview.goldBonus,
      speedKmh: preview.speedKmh,
      speedMs: preview.speedMs,
      predictedLanding: preview.predictedLanding,
      predictedInBounds: preview.predictedInBounds,
    };

    // Release on button up (after tiny 35ms debounce) OR when the 1.0s window completes
    const released = !inp.primaryHeld && charge.realElapsedSec >= 0.035;
    const timedOut = charge.realElapsedSec >= charge.durationSec;

    if (released || timedOut) {
      const errorRatio = clamp(Math.abs(charge.timingOffsetSec) / 0.2, 0, 1);
      s.spikeCharge = null;
      this.applySpikeRelease(
        attacker,
        charge.grade,
        charge.timingOffsetSec,
        errorRatio,
        charge.power,
        preview,
        events
      );
    }
  }

  private applySpikeRelease(
    player: PlayerState,
    grade: 'perfect' | 'good' | 'bad' | 'miss',
    timingOffsetSec: number,
    errorRatio: number,
    power: number,
    launch: ReturnType<typeof computeSpikeLaunch>,
    events: SimEvent[]
  ): void {
    const s = this.state;

    if (s.currentSideTeam !== player.team) {
      s.currentSideTeam = player.team;
      s.teamTouchCount = 0;
      s.lastTouchPlayerId = null;
    }

    if (this.isPlayerLockedFromTouching(player)) {
      return;
    }

    const nextTouchCount = s.teamTouchCount + 1;
    if (nextTouchCount > GAME_CONFIG.rules.maxTouchesPerTeam) {
      const opp = getOpponentTeam(player.team);
      s.stats[player.team].errors++;
      this.awardPoint(opp, 'four_touches', '4 TOQUES!', `${s.teamNames[player.team]} excedeu 3 toques`, events);
      return;
    }

    s.teamTouchCount = nextTouchCount;
    s.lastTouchPlayerId = player.id;
    s.ball.velocity = launch.velocity;
    s.ball.spin = launch.spin;
    s.ball.lastTouchedByTeam = player.team;
    s.ball.lastTouchedByPlayerId = player.id;
    s.ball.lastTouchType = 'spike';
    s.ball.isServeBall = false;
    s.ball.simultaneousNetContest = false;
    s.ball.prediction = predictBallLanding(s.ball);

    // Keep 0.5x slow-mo briefly AFTER any spike leaves the hand (human or bot!)
    // so defenders can clearly read the landing marker on the sand and chase the ball!
    s.postSpikeSlowMoTimer = this.spikeSlowMoEnabled
      ? GAME_CONFIG.touch.spike.postSpikeSlowMoDuration
      : 0;

    player.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
    player.primaryBufferTimer = 0;
    player.secondaryBufferTimer = 0;
    player.lastAction = 'spike';
    player.actionAnimTimer = 0.45;

    s.lastSpikeDebug = {
      timingOffsetSec,
      grade,
      power,
      goldBonus: launch.goldBonus,
      speedKmh: launch.speedKmh,
      speedMs: launch.speedMs,
      predictedLanding: launch.predictedLanding,
      predictedInBounds: launch.predictedInBounds,
    };

    const touchEvent: TouchEvent = {
      tick: s.tick,
      playerId: player.id,
      playerName: player.name,
      team: player.team,
      touchType: 'spike',
      grade,
      errorRatio,
      position: { ...s.ball.position },
      timingOffsetSec,
      power,
      speedKmh: launch.speedKmh,
      goldBonus: launch.goldBonus,
    };
    s.lastTouchEvent = touchEvent;
    events.push({ type: 'touch', touch: touchEvent, intensity: clamp(power, 0.25, 1) });
  }

  private resolveGroundPoint(events: SimEvent[]): void {
    const s = this.state;
    s.postSpikeSlowMoTimer = 0;
    const pos = s.ball.position;
    const landedSide = getCourtSide(pos.z);
    const defendingTeam = this.getTeamBySide(landedSide);
    const inBounds = isPositionInBounds(pos.x, pos.z);
    const lastTeam = s.ball.lastTouchedByTeam ?? s.servingTeam;

    if (!inBounds) {
      // Rule 4 (Toque simultâneo adversário na rede): if ball goes OUT after a joust,
      // the fault belongs to the team on the OPPOSITE side of where the ball landed!
      if (s.ball.simultaneousNetContest) {
        const faultTeam = this.getTeamBySide(landedSide === 1 ? -1 : 1);
        const winner = getOpponentTeam(faultTeam);
        s.ball.simultaneousNetContest = false;
        s.stats[faultTeam].errors++;
        this.awardPoint(
          winner,
          'out_of_bounds',
          'FORA (DISPUTA)!',
          `Toque simultâneo na rede — falta do lado oposto (${s.teamNames[faultTeam]})`,
          events
        );
        return;
      }

      // Ball landed out of bounds -> point to the opponent of whoever last touched it
      const winner = getOpponentTeam(lastTeam);
      if (s.ball.lastTouchType === 'block') {
        s.stats[winner].attacks++;
        this.awardPoint(
          winner,
          'out_of_bounds',
          'EXPLOROU BLOQUEIO!',
          `Cortada de ${s.teamNames[winner]} explorou o bloqueio para fora`,
          events
        );
      } else {
        s.stats[lastTeam].errors++;
        this.awardPoint(
          winner,
          'out_of_bounds',
          'FORA!',
          `Bola fora de ${s.teamNames[lastTeam]}`,
          events
        );
      }
      return;
    }

    // Ball landed IN bounds on `defendingTeam`'s court -> opponent scores!
    const winner = getOpponentTeam(defendingTeam);

    if (lastTeam === defendingTeam) {
      // Failed to clear the net / dropped on own side
      s.stats[defendingTeam].errors++;
      const label = s.ball.isServeBall ? 'SAQUE NA REDE!' : 'REDE!';
      this.awardPoint(
        winner,
        'net_fault',
        label,
        `${s.teamNames[defendingTeam]} não passou a bola`,
        events
      );
      return;
    }

    if (s.ball.isServeBall && s.ball.crossedNetSinceServe) {
      s.stats[winner].aces++;
      this.awardPoint(winner, 'ace', 'ACE!', `Saque indefensável de ${s.teamNames[winner]}!`, events);
      return;
    }

    if (s.ball.lastTouchType === 'block') {
      s.stats[winner].blocks++;
      this.awardPoint(winner, 'block_point', 'BLOQUEIO!', `Paredão de ${s.teamNames[winner]}!`, events);
      return;
    }

    if (s.ball.lastTouchType === 'spike' || s.ball.lastTouchType === 'tip') {
      s.stats[winner].attacks++;
      const label = s.ball.lastTouchType === 'tip' ? 'LARGADA!' : 'CORTADA!';
      this.awardPoint(winner, 'in_bounds', label, `Ponto de ataque de ${s.teamNames[winner]}`, events);
      return;
    }

    this.awardPoint(winner, 'in_bounds', 'PONTO!', `Ponto para ${s.teamNames[winner]}`, events);
  }

  /**
   * Rule 4 (Toques simultâneos: dois adversários acima da rede — joust).
   * Ball stays in play, receiving team gets 3 fresh touches, and if the ball lands OUT directly
   * afterward, the fault belongs to the team on the opposite side of where it fell.
   */
  private resolveSimultaneousOpponentNetTouch(
    p1: PlayerState,
    p2: PlayerState,
    events: SimEvent[]
  ): void {
    const s = this.state;
    const s1 = s.teamSides[p1.team];
    const s2 = s.teamSides[p2.team];
    // Push ball slightly toward whichever player had lower vertical height (lost the joust)
    const receivingSide: CourtSide = p1.position.y >= p2.position.y ? s2 : s1;
    const receivingTeam = this.getTeamBySide(receivingSide);

    s.ball.velocity = {
      x: clamp((p1.velocity.x + p2.velocity.x) * 0.35, -3.5, 3.5),
      y: 5.8,
      z: receivingSide * 3.2,
    };
    s.ball.spin = { x: receivingSide * 4, y: 0, z: 0 };
    s.ball.lastTouchedByTeam = p1.team;
    s.ball.lastTouchedByPlayerId = null;
    s.ball.lastTouchType = 'block';
    s.ball.isServeBall = false;
    s.ball.simultaneousNetContest = true;
    s.ball.prediction = predictBallLanding(s.ball);

    // Receiving team gets 3 fresh touches!
    s.postSpikeSlowMoTimer = 0;
    s.currentSideTeam = receivingTeam;
    s.teamTouchCount = 0;
    s.lastTouchPlayerId = null;
    s.firstTouchHardDefenseWindow = 0;

    for (const pl of [p1, p2]) {
      pl.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
      pl.primaryBufferTimer = 0;
      pl.secondaryBufferTimer = 0;
      pl.lastAction = 'block';
      pl.actionAnimTimer = 0.38;
    }

    const touchEvent: TouchEvent = {
      tick: s.tick,
      playerId: p1.id,
      playerName: `${p1.name} × ${p2.name}`,
      team: p1.team,
      touchType: 'block',
      grade: 'good',
      errorRatio: 0.35,
      position: { ...s.ball.position },
    };
    s.lastTouchEvent = touchEvent;
    events.push({ type: 'touch', touch: touchEvent });
  }

  public awardPoint(
    winner: TeamId,
    reason: PointReason,
    label: string,
    detail: string,
    events: SimEvent[]
  ): void {
    const s = this.state;
    const prevServerTeam = s.servingTeam;

    s.score[winner]++;

    // Serve rotation when winning serve back (side-out)
    if (winner !== prevServerTeam) {
      s.servingTeam = winner;
      s.serverIndex[winner] = (s.serverIndex[winner] + 1) % s.config.teamFormat;
    }

    const banner: PointBannerEvent = {
      tick: s.tick,
      winner,
      reason,
      label,
      detail,
    };
    s.lastPointBanner = banner;
    events.push({ type: 'point', point: banner });

    // Check set win condition (pointsPerSet with 2-point lead)
    const opp = getOpponentTeam(winner);
    const targetPts = s.config.pointsPerSet;
    const wonSet =
      s.score[winner] >= targetPts &&
      (!GAME_CONFIG.rules.winByTwo || s.score[winner] - s.score[opp] >= 2);

    if (wonSet) {
      s.setsWon[winner]++;
      s.setHistory.push({ a: s.score.A, b: s.score.B });

      const setsNeeded = Math.ceil(s.config.bestOf / 2);
      if (s.setsWon[winner] >= setsNeeded) {
        s.phase = 'match_over';
        s.winner = winner;
        s.phaseTimer = 0;
        events.push({ type: 'match_over' });
      } else {
        s.phase = 'set_over';
        s.phaseTimer = GAME_CONFIG.rules.pointCelebrateDuration + 0.8;
        s.lastPointBanner = {
          tick: s.tick,
          winner,
          reason,
          label: `SET ${s.currentSet} — ${s.teamNames[winner]}!`,
          detail: `${s.score.A} x ${s.score.B}`,
        };
        events.push({ type: 'set_over' });
      }
    } else {
      s.phase = 'point_scored';
      s.phaseTimer = GAME_CONFIG.rules.pointCelebrateDuration;
    }
  }

  private startNextSet(): void {
    const s = this.state;
    s.currentSet++;
    s.score = { A: 0, B: 0 };
    if (s.config.switchSides) {
      const oldA = s.teamSides.A;
      s.teamSides.A = s.teamSides.B;
      s.teamSides.B = oldA;
    }
    // Alternate first server each set
    s.servingTeam = s.currentSet % 2 === 1 ? 'A' : 'B';
  }

  /** True when the ball is genuinely a struck serve currently in play (excludes uninitialized test balls) */
  private isActiveServeBall(): boolean {
    const b = this.state.ball;
    return (
      b.isServeBall &&
      (b.lastTouchType === 'serve_underhand' ||
        b.lastTouchType === 'serve_jump' ||
        b.crossedNetSinceServe)
    );
  }

  /**
   * Returns true when this player is not permitted to contact the ball right now:
   *  1. Rule 5 (O Saque): NO player on the serving team may touch/set/intercept their own
   *     team's serve before it crosses the net.
   *  2. Consecutive-touch lockout: after a player takes their touch on their team's current
   *     possession, they cannot hit the ball again until a teammate touches, a block occurs,
   *     or the ball crosses the net.
   */
  private isPlayerLockedFromTouching(player: PlayerState): boolean {
    const s = this.state;
    if (this.isActiveServeBall() && !s.ball.crossedNetSinceServe && player.team === s.servingTeam) {
      return true;
    }
    return s.currentSideTeam === player.team && s.lastTouchPlayerId === player.id;
  }

  /** Records ball kinematics into a short 7-tick (~116 ms) ring buffer for remote online lag compensation */
  private recordBallHistory(): void {
    const s = this.state;
    const touchEpoch = s.lastTouchEvent?.tick ?? 0;
    this.ballHistory.push({
      tick: s.tick,
      touchEpoch,
      pos: { ...s.ball.position },
      vel: { ...s.ball.velocity },
    });
    if (this.ballHistory.length > 7) {
      this.ballHistory.shift();
    }
  }

  /**
   * Evaluates airborne spike contact with deterministic ~116 ms ball-history lag compensation
   * for online `remote` players (compensating for ~50-60 ms ping + client interpolation delay).
   */
  private evaluateSpikeWithLagComp(
    player: PlayerState,
    side: CourtSide
  ): { evalRes: SpikeContactEval; contactPos: { x: number; y: number; z: number } | null } {
    const s = this.state;
    let bestEval = evaluateSpikeContact(player, side, s.ball);
    let bestPos: { x: number; y: number; z: number } | null = null;

    if (player.controller !== 'remote') {
      return { evalRes: bestEval, contactPos: null };
    }
    // Already got a clean perfect hit on the live ball -> no rewind needed
    if (bestEval.inRange && bestEval.grade === 'perfect') {
      return { evalRes: bestEval, contactPos: null };
    }

    const touchEpoch = s.lastTouchEvent?.tick ?? 0;
    const rank = (g: SpikeContactEval['grade']) => (g === 'perfect' ? 3 : g === 'good' ? 2 : g === 'bad' ? 1 : 0);

    for (let i = this.ballHistory.length - 1; i >= 0; i--) {
      const hist = this.ballHistory[i];
      if (hist.touchEpoch !== touchEpoch) break;
      if (hist.pos.z * side < -0.35) continue;

      const candBall: BallState = {
        ...s.ball,
        position: hist.pos,
        velocity: hist.vel,
      };
      const candEval = evaluateSpikeContact(player, side, candBall);
      if (!candEval.inRange) continue;

      const isBetter =
        !bestEval.inRange ||
        rank(candEval.grade) > rank(bestEval.grade) ||
        (rank(candEval.grade) === rank(bestEval.grade) && candEval.errorRatio < bestEval.errorRatio);
      if (isBetter) {
        bestEval = candEval;
        bestPos = hist.pos;
        if (bestEval.grade === 'perfect') break;
      }
    }

    return { evalRes: bestEval, contactPos: bestPos };
  }

  /**
   * Evaluates ground/air/dive touch with deterministic ~116 ms ball-history lag compensation
   * for online `remote` players so shots that look hittable at 50-60 ms ping register cleanly.
   */
  private tryPlayerTouchWithLagComp(
    player: PlayerState,
    input: PlayerInput,
    side: CourtSide,
    teammates: PlayerState[],
    teamTouchesSoFar: number
  ): { outcome: TouchOutcome | null; contactPos: { x: number; y: number; z: number } | null } {
    const s = this.state;
    const liveOutcome = tryPlayerTouch(
      player,
      input,
      side,
      s.ball,
      teammates,
      teamTouchesSoFar,
      s.config.teamFormat,
      s.tick,
      false
    );

    if (player.controller !== 'remote') {
      return { outcome: liveOutcome, contactPos: null };
    }
    if (liveOutcome && liveOutcome.grade === 'perfect') {
      return { outcome: liveOutcome, contactPos: null };
    }

    const touchEpoch = s.lastTouchEvent?.tick ?? 0;
    const rank = (g: TouchOutcome['grade']) => (g === 'perfect' ? 3 : g === 'good' ? 2 : 1);
    let bestOutcome = liveOutcome;
    let bestPos: { x: number; y: number; z: number } | null = null;
    // Keep dive lag-comp brief (~50 ms) so online dives cannot grab fast balls far outside reach
    const maxRewindTicks = player.diveTimer > 0 ? 3 : this.ballHistory.length;
    const minHistIdx = Math.max(0, this.ballHistory.length - maxRewindTicks);

    for (let i = this.ballHistory.length - 1; i >= minHistIdx; i--) {
      const hist = this.ballHistory[i];
      if (hist.touchEpoch !== touchEpoch) break;
      if (hist.pos.z * side < -0.35) continue;

      const candBall: BallState = {
        ...s.ball,
        position: hist.pos,
        velocity: hist.vel,
      };
      const cand = tryPlayerTouch(
        player,
        input,
        side,
        candBall,
        teammates,
        teamTouchesSoFar,
        s.config.teamFormat,
        s.tick,
        false
      );
      if (!cand) continue;

      const isBetter =
        !bestOutcome ||
        rank(cand.grade) > rank(bestOutcome.grade) ||
        (rank(cand.grade) === rank(bestOutcome.grade) && cand.errorRatio < bestOutcome.errorRatio);
      if (isBetter) {
        bestOutcome = cand;
        bestPos = hist.pos;
        if (bestOutcome.grade === 'perfect') break;
      }
    }

    return { outcome: bestOutcome, contactPos: bestPos };
  }
}
