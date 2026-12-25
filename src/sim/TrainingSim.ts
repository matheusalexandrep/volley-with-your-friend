import { GAME_CONFIG } from '../game/config';
import type {
  BallState,
  MatchState,
  PlayerInput,
  PlayerState,
  SimEvent,
  TouchEvent,
  TrainingActivity,
  TrainingConfig,
  TrainingStatusInfo,
} from '../game/types';
import {
  getCourtSide,
  isPositionInBounds,
  predictBallLanding,
  stepBallKinematics,
} from './BallPhysics';
import { clamp, lerp, solveBallisticVelocity, vec3 } from './math';
import { stepPlayer } from './PlayerSim';
import {
  computeServeSpikeLaunch,
  computeServeTossVelocity,
  computeSpikeLaunch,
  computeUnderhandServe,
  evaluateSpikeContact,
  getSpikeHandPosition,
  tryPlayerTouch,
} from './TouchSystem';

export function getDefaultTrainingConfig(activity: TrainingActivity): TrainingConfig {
  switch (activity) {
    case 'serve':
      return {
        activity: 'serve',
        playerStartX: 0,
        playerStartZ: 9.5,
        ballStartX: 0.34,
        ballStartY: 1.18,
        ballStartZ: 9.06,
        tossHeight: 0.72,
        tossDirectionX: 0,
        tossTargetX: 0,
        tossTargetZ: 9.15,
        servePower: 0.78,
      };
    case 'spike':
      return {
        activity: 'spike',
        playerStartX: -1.6,
        playerStartZ: 4.2,
        ballStartX: 1.7,
        ballStartY: 1.85,
        ballStartZ: 1.5,
        tossHeight: 0.52,
        tossDirectionX: 0,
        tossTargetX: -1.35,
        tossTargetZ: 1.45,
        servePower: 0.75,
      };
    case 'set':
      return {
        activity: 'set',
        playerStartX: 0,
        playerStartZ: 3.1,
        ballStartX: -2.0,
        ballStartY: 1.55,
        ballStartZ: 6.2,
        tossHeight: 0.55,
        tossDirectionX: 0,
        tossTargetX: 0,
        tossTargetZ: 3.1,
        servePower: 0.6,
      };
    case 'receive':
      return {
        activity: 'receive',
        playerStartX: 0,
        playerStartZ: 5.8,
        ballStartX: 0,
        ballStartY: 2.55,
        ballStartZ: -7.8,
        tossHeight: 0.5,
        tossDirectionX: 0,
        tossTargetX: 0,
        tossTargetZ: 5.6,
        servePower: 0.65,
      };
    case 'free':
      return {
        activity: 'free',
        playerStartX: 0,
        playerStartZ: 4.5,
        ballStartX: 1.6,
        ballStartY: 0.24,
        ballStartZ: 4.5,
        tossHeight: 0.55,
        tossDirectionX: 0,
        tossTargetX: 0,
        tossTargetZ: 4.0,
        servePower: 0.72,
      };
  }
}

/**
 * Pure, deterministic Training Mode simulation.
 * Reuses the exact PlayerSim, BallPhysics, and TouchSystem modules as standard matches,
 * with zero mandatory opponents, zero score penalties, and instant activity/serve resets.
 */
export class TrainingSim {
  public state: MatchState;
  public spikeSlowMoEnabled = true;

  private config: TrainingConfig;
  private serveChargeDir: 1 | -1 = 1;
  private serveTossDir: 1 | -1 = 1;
  private holdingBall = true;
  private attempts = 0;
  private lastShotSummary: string | null = null;
  private ballLandedRecorded = false;

  constructor(playerName: string, initialActivity: TrainingActivity = 'serve') {
    this.config = getDefaultTrainingConfig(initialActivity);
    this.state = this.createInitialState(playerName);
    this.setupCurrentActivity();
  }

  private createInitialState(playerName: string): MatchState {
    const cleanName = playerName.trim() || 'Jogador';
    const player: PlayerState = {
      id: 'A-0',
      name: cleanName,
      team: 'A',
      slotIndex: 0,
      controller: 'local',
      position: vec3(this.config.playerStartX, 0, this.config.playerStartZ),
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
      setAimTarget: vec3(0, 0.04, GAME_CONFIG.touch.set.targetNetZ),
      lastAction: 'none',
      actionAnimTimer: 0,
      isBlocking: false,
      isFrontRow: true,
      carryContactTimer: 0,
      aiRole: 'Treino',
      aiState: 'training',
      aiTargetX: 0,
      aiTargetZ: 4.5,
    };

    const ball: BallState = {
      position: vec3(this.config.ballStartX, this.config.ballStartY, this.config.ballStartZ),
      velocity: vec3(),
      spin: vec3(),
      inPlay: false,
      lastTouchedByTeam: 'A',
      lastTouchedByPlayerId: 'A-0',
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

    return {
      tick: 0,
      elapsedSec: 0,
      phase: 'serve_ready',
      phaseTimer: 0,
      config: {
        playerName: cleanName,
        teamFormat: 1,
        difficulty: 'medium',
        pointsPerSet: 15,
        bestOf: 1,
        switchSides: false,
      },
      teamNames: {
        A: `Treino • ${cleanName}`,
        B: 'Quadra Livre',
      },
      teamSides: { A: 1, B: -1 },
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
      serveTossHeight: this.config.tossHeight,
      serveTossTarget: vec3(this.config.tossTargetX, 0.04, this.config.tossTargetZ),
      serveClockRemaining: GAME_CONFIG.serve.serveShotClockSec,
      serveTossUsed: false,
      currentSideTeam: 'A',
      teamTouchCount: 0,
      lastTouchPlayerId: null,
      firstTouchHardDefenseWindow: 0,
      players: [player],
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

  public getConfig(): TrainingConfig {
    return { ...this.config };
  }

  public getStatus(): TrainingStatusInfo {
    return {
      activity: this.config.activity,
      attempts: this.attempts,
      holdingBall: this.holdingBall,
      lastShotSummary: this.lastShotSummary,
    };
  }

  public setActivity(activity: TrainingActivity): SimEvent[] {
    this.config = getDefaultTrainingConfig(activity);
    this.lastShotSummary = null;
    this.setupCurrentActivity();
    return [{ type: 'whistle' }];
  }

  public updateConfig(partial: Partial<TrainingConfig>, restartNow = false): SimEvent[] {
    const prevActivity = this.config.activity;
    if (partial.activity && partial.activity !== prevActivity) {
      this.config = { ...getDefaultTrainingConfig(partial.activity), ...partial };
      this.setupCurrentActivity();
      return [{ type: 'whistle' }];
    }

    this.config = this.sanitizeConfig({ ...this.config, ...partial });

    // Apply live toss/serve config immediately when holding the ball in serve_ready
    if (this.state.phase === 'serve_ready') {
      const targetX = clamp(
        this.config.tossTargetX + this.config.tossDirectionX * 1.4,
        -(GAME_CONFIG.court.halfWidth + GAME_CONFIG.court.serveZoneExtraX),
        GAME_CONFIG.court.halfWidth + GAME_CONFIG.court.serveZoneExtraX
      );
      this.state.serveTossTarget = vec3(targetX, 0.04, this.config.tossTargetZ);
      if (!this.state.serveTossCharging) {
        this.state.serveTossHeight = this.config.tossHeight;
      }
    }

    if (restartNow) {
      this.setupCurrentActivity();
      return [{ type: 'whistle' }];
    }
    return [];
  }

  /**
   * Instant Serve Reset: returns player & ball to serve readiness while PRESERVING
   * all user-configured height, direction, location, and power settings!
   */
  public restartServe(): SimEvent[] {
    if (this.config.activity !== 'serve') {
      // Preserve current height/direction/power settings when jumping straight to serve!
      const defaults = getDefaultTrainingConfig('serve');
      this.config = this.sanitizeConfig({
        ...defaults,
        tossHeight: this.config.tossHeight,
        tossDirectionX: this.config.tossDirectionX,
        servePower: this.config.servePower,
      });
    }
    this.setupCurrentActivity();
    return [{ type: 'whistle' }];
  }

  /** Instant reset of the active drill preserving all user settings */
  public restartDrill(): SimEvent[] {
    this.setupCurrentActivity();
    return [{ type: 'whistle' }];
  }

  /** Switches immediately into Free Movement mode */
  public enterFreeMove(): SimEvent[] {
    return this.setActivity('free');
  }

  /** Restores the entire training session to clean default state */
  public resetTraining(): SimEvent[] {
    this.attempts = 0;
    this.lastShotSummary = null;
    this.config = getDefaultTrainingConfig('serve');
    this.setupCurrentActivity();
    return [{ type: 'whistle' }];
  }

  /** Grabs/summons the ball into hand (or drops it at feet) for free experimentation */
  public toggleHoldBall(): SimEvent[] {
    const s = this.state;
    const p = s.players[0];
    s.spikeCharge = null;
    s.postSpikeSlowMoTimer = 0;
    this.ballLandedRecorded = false;

    if (this.holdingBall) {
      // Release/drop ball gently in front of the player
      this.holdingBall = false;
      s.phase = 'rally';
      s.serveCharging = false;
      s.serveTossCharging = false;
      s.ball.inPlay = true;
      s.ball.position = vec3(p.position.x, Math.max(0.5, p.position.y + 0.9), p.position.z - 0.65);
      s.ball.velocity = vec3(0, 1.8, 0);
      s.ball.prediction = predictBallLanding(s.ball);
    } else {
      // Summon ball directly into player's hand so they can position & toss freely
      this.holdingBall = true;
      s.phase = 'serve_ready';
      s.serveCharging = false;
      s.serveCharge = 0;
      s.serveTossed = false;
      s.serveTossCharging = false;
      s.serveTossHeight = this.config.tossHeight;
      s.serveTossTarget = vec3(
        clamp(p.position.x + this.config.tossDirectionX * 1.4, -5.2, 5.2),
        0.04,
        clamp(p.position.z - 0.5, 0.85, 13.5)
      );
      s.ball.inPlay = false;
      s.ball.velocity = vec3();
      s.ball.spin = vec3();
      s.ball.position = vec3(p.position.x + 0.34, p.position.y + 1.18, p.position.z - 0.44);
      s.ball.prediction = predictBallLanding(s.ball);
    }
    return [];
  }

  /** Launches a vertical toss immediately using the configured height, direction, and target location */
  public launchConfiguredToss(): SimEvent[] {
    const s = this.state;
    const p = s.players[0];
    if (!this.holdingBall && s.phase !== 'serve_ready') {
      this.toggleHoldBall();
    }
    const targetX = clamp(
      this.config.tossTargetX + this.config.tossDirectionX * 1.4,
      -(GAME_CONFIG.court.halfWidth + GAME_CONFIG.court.serveZoneExtraX),
      GAME_CONFIG.court.halfWidth + GAME_CONFIG.court.serveZoneExtraX
    );
    const targetZ =
      this.config.activity === 'serve'
        ? clamp(this.config.tossTargetZ, GAME_CONFIG.serve.tossMinZFromNet, GAME_CONFIG.court.serveLineZ + GAME_CONFIG.court.serveZoneDepth)
        : clamp(this.config.tossTargetZ, 0.85, 13.5);
    const target = vec3(targetX, 0.04, targetZ);

    this.holdingBall = false;
    this.ballLandedRecorded = false;
    s.serveTossCharging = false;
    s.serveTossHeight = this.config.tossHeight;
    s.serveTossTarget = target;
    s.phase = this.config.activity === 'serve' ? 'serve_toss' : 'rally';
    s.serveTossed = this.config.activity === 'serve';
    s.ball.inPlay = true;
    s.ball.isServeBall = this.config.activity === 'serve';
    s.ball.velocity = computeServeTossVelocity(s.ball.position, target, this.config.tossHeight);
    s.ball.spin = { x: -(2.5 + this.config.tossHeight * 4), y: 0, z: 0 };
    s.ball.prediction = predictBallLanding(s.ball);
    p.lastAction = 'set';
    p.actionAnimTimer = 0.28;
    return [];
  }

  private sanitizeConfig(cfg: TrainingConfig): TrainingConfig {
    const court = GAME_CONFIG.court;
    const maxServeZ = court.serveLineZ + court.serveZoneDepth - 0.3;
    return {
      activity: cfg.activity,
      playerStartX: clamp(cfg.playerStartX, -court.halfWidth - 1.0, court.halfWidth + 1.0),
      playerStartZ: clamp(cfg.playerStartZ, 0.9, maxServeZ),
      ballStartX: clamp(cfg.ballStartX, -court.halfWidth - 1.0, court.halfWidth + 1.0),
      ballStartY: clamp(cfg.ballStartY, GAME_CONFIG.ball.radius, 6.0),
      ballStartZ: clamp(cfg.ballStartZ, -court.halfLength, maxServeZ),
      tossHeight: clamp(cfg.tossHeight, GAME_CONFIG.serve.tossMinHeightLevel, GAME_CONFIG.serve.tossMaxHeightLevel),
      tossDirectionX: clamp(cfg.tossDirectionX, -1, 1),
      tossTargetX: clamp(cfg.tossTargetX, -court.halfWidth - 1.0, court.halfWidth + 1.0),
      tossTargetZ: clamp(cfg.tossTargetZ, 0.85, maxServeZ),
      servePower: clamp(cfg.servePower, GAME_CONFIG.serve.minPower, GAME_CONFIG.serve.maxPower),
    };
  }

  private setupCurrentActivity(): void {
    const s = this.state;
    const p = s.players[0];
    const cfg = this.config;

    // Reset player physics & timers cleanly (never reloads the 3D scene!)
    p.position = vec3(cfg.playerStartX, 0, cfg.playerStartZ);
    p.velocity = vec3();
    p.facingYaw = Math.PI;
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
    p.isBlocking = false;
    p.isFrontRow = true;
    p.carryContactTimer = 0;
    p.lastAction = 'none';
    p.actionAnimTimer = 0;

    // Clear ephemeral combat/slow-mo state
    s.spikeCharge = null;
    s.postSpikeSlowMoTimer = 0;
    s.incomingSpikeTarget = null;
    s.lastPointBanner = null;
    s.teamTouchCount = 0;
    s.lastTouchPlayerId = null;
    s.firstTouchHardDefenseWindow = 0;
    s.serveCharge = 0;
    s.serveCharging = false;
    s.serveTossed = false;
    s.serveTossCharging = false;
    s.serveTossHeight = cfg.tossHeight;
    s.serveClockRemaining = GAME_CONFIG.serve.serveShotClockSec;
    s.serveTossUsed = false;
    this.serveChargeDir = 1;
    this.serveTossDir = 1;
    this.ballLandedRecorded = false;

    const directedTargetX = clamp(
      cfg.tossTargetX + cfg.tossDirectionX * 1.4,
      -(GAME_CONFIG.court.halfWidth + GAME_CONFIG.court.serveZoneExtraX),
      GAME_CONFIG.court.halfWidth + GAME_CONFIG.court.serveZoneExtraX
    );
    s.serveTossTarget = vec3(directedTargetX, 0.04, cfg.tossTargetZ);
    s.serveAimTarget = vec3(clamp(cfg.tossDirectionX * 3.8, -4.4, 4.4), 0.04, -5.6);

    if (cfg.activity === 'serve') {
      this.holdingBall = true;
      s.phase = 'serve_ready';
      s.ball.position = vec3(p.position.x + 0.34, 1.18, p.position.z - 0.44);
      s.ball.velocity = vec3();
      s.ball.spin = vec3();
      s.ball.inPlay = false;
      s.ball.isServeBall = true;
      s.ball.crossedNetSinceServe = false;
      s.ball.lastTouchedByTeam = 'A';
      s.ball.lastTouchedByPlayerId = 'A-0';
      s.ball.lastTouchType = null;
      s.ball.prediction = predictBallLanding(s.ball);
    } else if (cfg.activity === 'spike') {
      // Auto-feed a repeatable set arc toward the attack spot based on tossHeight & direction!
      this.holdingBall = false;
      s.phase = 'rally';
      const start = vec3(cfg.ballStartX, Math.max(1.2, cfg.ballStartY), cfg.ballStartZ);
      const target = vec3(
        clamp(cfg.tossTargetX + cfg.tossDirectionX * 1.5, -GAME_CONFIG.court.halfWidth + 0.5, GAME_CONFIG.court.halfWidth - 0.5),
        0.04,
        clamp(cfg.tossTargetZ, 0.85, 4.0)
      );
      s.ball.position = start;
      s.ball.velocity = computeServeTossVelocity(start, target, cfg.tossHeight);
      s.ball.spin = vec3(-2.5, 0, 0);
      s.ball.inPlay = true;
      s.ball.isServeBall = false;
      s.ball.crossedNetSinceServe = false;
      s.ball.lastTouchedByTeam = 'A';
      s.ball.lastTouchedByPlayerId = null; // allow immediate hit by player
      s.ball.lastTouchType = 'set';
      s.teamTouchCount = 2; // contextualizes ground/air hits naturally to attack
      s.ball.prediction = predictBallLanding(s.ball);
    } else if (cfg.activity === 'set') {
      // Soft incoming feed right toward the player so they can practice mouse-targeted setting!
      this.holdingBall = false;
      s.phase = 'rally';
      const start = vec3(cfg.ballStartX, Math.max(1.0, cfg.ballStartY), cfg.ballStartZ);
      const target = vec3(
        clamp(cfg.playerStartX + cfg.tossDirectionX * 0.8, -4.0, 4.0),
        1.85,
        clamp(cfg.playerStartZ, 1.2, 8.2)
      );
      const flightTime = lerp(0.95, 1.65, cfg.tossHeight);
      s.ball.position = start;
      s.ball.velocity = solveBallisticVelocity(
        start,
        target,
        flightTime,
        GAME_CONFIG.ball.gravity,
        GAME_CONFIG.ball.airDrag
      );
      s.ball.spin = vec3(-2, 0, 0);
      s.ball.inPlay = true;
      s.ball.isServeBall = false;
      s.ball.crossedNetSinceServe = false;
      s.ball.lastTouchedByTeam = 'A';
      s.ball.lastTouchedByPlayerId = null;
      s.ball.lastTouchType = 'bump';
      s.teamTouchCount = 1; // contextualizes to Set!
      s.ball.prediction = predictBallLanding(s.ball);
    } else if (cfg.activity === 'receive') {
      // Incoming serve / drive from opponent court across the net to practice reception & movement!
      this.holdingBall = false;
      s.phase = 'rally';
      const start = vec3(cfg.ballStartX, Math.max(1.8, cfg.ballStartY), Math.min(-2.5, cfg.ballStartZ));
      const landX = clamp(cfg.tossTargetX + cfg.tossDirectionX * 2.4, -GAME_CONFIG.court.halfWidth + 0.5, GAME_CONFIG.court.halfWidth - 0.5);
      const landZ = clamp(cfg.tossTargetZ, 2.2, GAME_CONFIG.court.halfLength - 0.6);
      const flightTime = lerp(1.85, 0.98, clamp((cfg.servePower - 0.35) / 0.65, 0, 1));
      const vel = solveBallisticVelocity(
        start,
        vec3(landX, GAME_CONFIG.ball.radius, landZ),
        flightTime,
        GAME_CONFIG.ball.gravity,
        GAME_CONFIG.ball.airDrag
      );
      // Ensure incoming ball cleanly clears the net
      vel.y = Math.max(vel.y, 4.2);
      s.ball.position = start;
      s.ball.velocity = vel;
      s.ball.spin = vec3(9, 0, 0);
      s.ball.inPlay = true;
      s.ball.isServeBall = true;
      s.ball.crossedNetSinceServe = false;
      s.ball.lastTouchedByTeam = 'B';
      s.ball.lastTouchedByPlayerId = null;
      s.ball.lastTouchType = 'serve_underhand';
      s.teamTouchCount = 0;
      s.ball.prediction = predictBallLanding(s.ball);
    } else {
      // Free movement: player explores freely anywhere; ball sits ready to pick up or play!
      this.holdingBall = false;
      s.phase = 'rally';
      s.ball.position = vec3(cfg.ballStartX, cfg.ballStartY, cfg.ballStartZ);
      s.ball.velocity = vec3();
      s.ball.spin = vec3();
      s.ball.inPlay = true;
      s.ball.isServeBall = false;
      s.ball.crossedNetSinceServe = false;
      s.ball.lastTouchedByTeam = 'A';
      s.ball.lastTouchedByPlayerId = null;
      s.ball.lastTouchType = null;
      s.teamTouchCount = 0;
      s.ball.prediction = predictBallLanding(s.ball);
    }
  }

  public step(humanInput: PlayerInput, dt: number, realDt = dt): SimEvent[] {
    const events: SimEvent[] = [];
    const s = this.state;
    const p = s.players[0];
    s.tick++;
    s.elapsedSec += dt;

    // 1. Step player locomotion via the exact shared `stepPlayer`
    if (s.spikeCharge) {
      p.velocity.y -= GAME_CONFIG.player.gravity * 0.45 * dt;
      p.position.x += p.velocity.x * dt;
      p.position.y = Math.max(0.55, p.position.y + p.velocity.y * dt);
      p.position.z += p.velocity.z * dt;
      this.stepSpikeCharge(humanInput, realDt, events);
      return events;
    }

    const restrictBehindBaseline =
      this.config.activity === 'serve' && s.phase === 'serve_ready';

    const playerStepDt =
      s.postSpikeSlowMoTimer > 0
        ? dt * GAME_CONFIG.touch.spike.postSpikeSlowMoTimeScale
        : dt;

    const stepRes = stepPlayer(p, humanInput, playerStepDt, {
      courtSide: 1,
      speedMultiplier: 1.0,
      restrictBehindBaseline,
    });
    if (stepRes.startedDive) {
      events.push({ type: 'dive', position: { ...p.position } });
    }

    // 2. Phase-specific free training flow (ZERO fault penalties!)
    if (s.phase === 'serve_ready') {
      this.stepHoldingBall(humanInput, dt, events);
    } else if (s.phase === 'serve_toss') {
      this.stepServeTossTraining(humanInput, dt, events);
    } else {
      if (s.postSpikeSlowMoTimer > 0) {
        s.postSpikeSlowMoTimer = Math.max(0, s.postSpikeSlowMoTimer - realDt);
      }
      this.stepFreePlayBall(humanInput, dt, events);
    }

    return events;
  }

  private stepHoldingBall(inp: PlayerInput, dt: number, events: SimEvent[]): void {
    const s = this.state;
    const p = s.players[0];
    const court = GAME_CONFIG.court;
    const srv = GAME_CONFIG.serve;

    // Ball rests in player's hand (follows jump without ever being tossed by Space!)
    s.ball.position.x = p.position.x + 0.34;
    s.ball.position.y = p.position.y + 1.18 + Math.sin(s.elapsedSec * 4) * 0.03;
    s.ball.position.z = p.position.z - 0.44;
    s.ball.velocity = vec3();

    // Update opponent aim reticle
    const maxAimX = court.halfWidth + 1.35;
    const maxDepthZ = court.halfLength + 1.4;
    const aimWorldX = clamp(inp.aimX * maxAimX, -maxAimX, maxAimX);
    const depthNorm = clamp((inp.aimDepth + 1) * 0.5, 0, 1);
    s.serveAimTarget = {
      x: aimWorldX,
      y: 0.04,
      z: -(1.8 + depthNorm * (maxDepthZ - 1.8)),
    };

    // Update toss target strictly on own side (uses full own court in Free mode, serve zone in Serve mode)
    const maxTossX = court.halfWidth + court.serveZoneExtraX;
    const minTossZ = this.config.activity === 'serve' ? srv.tossMinZFromNet : 0.85;
    const maxTossZ = court.serveLineZ + court.serveZoneDepth;
    const tossX = clamp(inp.setTargetX * maxTossX, -maxTossX, maxTossX);
    const tossZ = clamp(
      minTossZ + clamp(inp.setTargetZ, 0, 1) * (maxTossZ - minTossZ),
      minTossZ,
      maxTossZ
    );
    s.serveTossTarget = { x: tossX, y: 0.04, z: tossZ };

    // Option 1: Levantar (Right Click / K) -> select height & location with dashed preview + color gradient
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
    } else if (s.serveTossCharging && !inp.secondaryHeld) {
      const heightLevel = clamp(s.serveTossHeight, srv.tossMinHeightLevel, srv.tossMaxHeightLevel);
      this.holdingBall = false;
      this.ballLandedRecorded = false;
      s.serveTossCharging = false;
      s.serveTossHeight = heightLevel;
      s.phase = this.config.activity === 'serve' ? 'serve_toss' : 'rally';
      s.serveTossed = this.config.activity === 'serve';
      s.ball.inPlay = true;
      s.ball.isServeBall = this.config.activity === 'serve';
      s.ball.velocity = computeServeTossVelocity(s.ball.position, s.serveTossTarget, heightLevel);
      s.ball.spin = { x: -(2.5 + heightLevel * 4), y: 0, z: 0 };
      s.ball.prediction = predictBallLanding(s.ball);
      p.lastAction = 'set';
      p.actionAnimTimer = 0.28;
      p.secondaryBufferTimer = 0;
      return;
    }

    // Option 2: Hold & Release Primary for Underhand Serve (starts near configured servePower!)
    if (inp.primaryHeld) {
      if (!s.serveCharging) {
        s.serveCharging = true;
        s.serveCharge = this.config.servePower;
        this.serveChargeDir = 1;
      } else {
        s.serveCharge += this.serveChargeDir * srv.chargeRate * dt;
        if (s.serveCharge >= 1) {
          s.serveCharge = 1;
          this.serveChargeDir = -1;
        } else if (s.serveCharge <= 0.25) {
          s.serveCharge = 0.25;
          this.serveChargeDir = 1;
        }
      }
    } else if (s.serveCharging) {
      const charge = clamp(s.serveCharge, srv.minPower, srv.maxPower);
      const { velocity, grade, errorRatio } = computeUnderhandServe(
        s.ball.position,
        s.serveAimTarget,
        charge,
        s.tick
      );
      this.holdingBall = false;
      this.ballLandedRecorded = false;
      this.attempts++;
      s.ball.velocity = velocity;
      s.ball.spin = { x: -7, y: 0, z: 0 };
      s.ball.inPlay = true;
      s.ball.lastTouchedByTeam = 'A';
      s.ball.lastTouchedByPlayerId = p.id;
      s.ball.lastTouchType = 'serve_underhand';
      s.ball.isServeBall = true;
      s.ball.crossedNetSinceServe = false;
      s.ball.prediction = predictBallLanding(s.ball);

      s.phase = 'rally';
      s.serveCharging = false;
      s.serveCharge = 0;
      p.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
      p.lastAction = 'serve_underhand';
      p.actionAnimTimer = 0.42;

      const touchEvent: TouchEvent = {
        tick: s.tick,
        playerId: p.id,
        playerName: p.name,
        team: 'A',
        touchType: 'serve_underhand',
        grade,
        errorRatio,
        position: { ...s.ball.position },
      };
      s.lastTouchEvent = touchEvent;
      events.push({ type: 'touch', touch: touchEvent });
    }
  }

  private stepServeTossTraining(inp: PlayerInput, dt: number, events: SimEvent[]): void {
    const s = this.state;
    const p = s.players[0];
    const court = GAME_CONFIG.court;

    const maxAimX = court.halfWidth + 1.35;
    const maxDepthZ = court.halfLength + 1.4;
    const aimWorldX = clamp(inp.aimX * maxAimX, -maxAimX, maxAimX);
    const depthNorm = clamp((inp.aimDepth + 1) * 0.5, 0, 1);
    s.serveAimTarget = {
      x: aimWorldX,
      y: 0.04,
      z: -(1.8 + depthNorm * (maxDepthZ - 1.8)),
    };

    const stepRes = stepBallKinematics(s.ball.position, s.ball.velocity, dt);
    s.ball.prediction = predictBallLanding(s.ball);
    p.secondaryBufferTimer = 0;

    const wantsHit = (inp.primaryAction || p.primaryBufferTimer > 0) && p.touchCooldown <= 0;
    if (wantsHit) {
      if (!p.isGrounded) {
        const evalRes = evaluateSpikeContact(p, 1, s.ball);
        if (!evalRes.inRange) {
          if (inp.primaryAction) {
            p.lastAction = 'spike';
            p.actionAnimTimer = 0.36;
            p.touchCooldown = 0.24;
            p.primaryBufferTimer = 0;
            events.push({
              type: 'spike_miss',
              playerId: p.id,
              playerName: p.name,
              grade: 'miss',
              position: { ...p.position },
            });
          }
        } else {
          const launch = computeServeSpikeLaunch(
            s.ball.position,
            p,
            1,
            inp,
            s.serveTossHeight,
            evalRes,
            s.tick
          );
          this.attempts++;
          this.ballLandedRecorded = false;
          s.ball.velocity = launch.velocity;
          s.ball.spin = launch.spin;
          s.ball.lastTouchedByTeam = 'A';
          s.ball.lastTouchedByPlayerId = p.id;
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
          p.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
          p.primaryBufferTimer = 0;
          p.lastAction = 'spike';
          p.actionAnimTimer = 0.45;

          const touchEvent: TouchEvent = {
            tick: s.tick,
            playerId: p.id,
            playerName: p.name,
            team: 'A',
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
          this.lastShotSummary = `Cortada de Saque • ${launch.speedKmh} km/h (${launch.predictedInBounds ? 'DENTRO' : 'FORA'})`;
          events.push({ type: 'touch', touch: touchEvent, intensity: clamp(launch.power, 0.35, 1) });
          return;
        }
      } else {
        const hDist = Math.hypot(p.position.x - s.ball.position.x, p.position.z - s.ball.position.z);
        if (hDist <= GAME_CONFIG.touch.groundReach && s.ball.position.y <= GAME_CONFIG.touch.maxHeightGround) {
          const chargeEquiv = clamp(0.45 + s.serveTossHeight * 0.42, 0.35, 0.92);
          const { velocity, grade, errorRatio } = computeUnderhandServe(
            s.ball.position,
            s.serveAimTarget,
            chargeEquiv,
            s.tick
          );
          this.attempts++;
          this.ballLandedRecorded = false;
          s.ball.velocity = velocity;
          s.ball.spin = { x: -7, y: 0, z: 0 };
          s.ball.lastTouchedByTeam = 'A';
          s.ball.lastTouchedByPlayerId = p.id;
          s.ball.lastTouchType = 'serve_underhand';
          s.ball.isServeBall = true;
          s.ball.crossedNetSinceServe = false;
          s.ball.prediction = predictBallLanding(s.ball);

          s.phase = 'rally';
          s.serveTossed = false;
          s.serveTossHeight = 0;
          p.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
          p.primaryBufferTimer = 0;
          p.lastAction = 'serve_underhand';
          p.actionAnimTimer = 0.42;

          const touchEvent: TouchEvent = {
            tick: s.tick,
            playerId: p.id,
            playerName: p.name,
            team: 'A',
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

    // No error punishment if tossed ball hits the sand — switch to free bounce & allow instant reset!
    if (stepRes.hitGround) {
      s.phase = 'rally';
      s.serveTossed = false;
      s.serveTossHeight = 0;
      this.lastShotSummary = 'Bola no chão — pressione R para reiniciar saque';
      events.push({ type: 'ground_bounce', position: { ...s.ball.position }, intensity: 0.4 });
    }
  }

  private stepFreePlayBall(inp: PlayerInput, dt: number, events: SimEvent[]): void {
    const s = this.state;
    const p = s.players[0];
    const ballDt =
      s.postSpikeSlowMoTimer > 0
        ? dt * GAME_CONFIG.touch.spike.postSpikeSlowMoTimeScale
        : dt;

    const stepRes = stepBallKinematics(s.ball.position, s.ball.velocity, ballDt);
    if (stepRes.hitNet) {
      events.push({ type: 'net_hit', position: { ...s.ball.position } });
    }
    if (stepRes.crossedNet && s.ball.isServeBall) {
      s.ball.crossedNetSinceServe = true;
    }

    if (stepRes.hitGround) {
      s.postSpikeSlowMoTimer = 0;
      const spd = Math.abs(s.ball.velocity.y);
      if (spd > 0.6) {
        events.push({
          type: 'ground_bounce',
          position: { ...s.ball.position },
          intensity: clamp(spd / 10, 0.2, 1),
        });
      }
      if (!this.ballLandedRecorded && (s.ball.lastTouchType === 'serve_underhand' || s.ball.lastTouchType === 'serve_jump' || s.ball.lastTouchType === 'spike' || s.ball.lastTouchType === 'tip')) {
        this.ballLandedRecorded = true;
        const inB = isPositionInBounds(s.ball.position.x, s.ball.position.z);
        const onOpp = getCourtSide(s.ball.position.z) === -1;
        this.lastShotSummary = onOpp
          ? inB
            ? '✓ BOLA DENTRO NA QUADRA ADVERSÁRIA!'
            : 'Bola fora das linhas — pressione R para repetir'
          : 'Bola caiu no seu lado — pressione R para repetir';
      }
      // Ball continues bouncing naturally without awarding points or ending session!
    }

    // Check 2-stage spike when airborne near net (no double-touch or 4-touch penalties!)
    const spikeCfg = GAME_CONFIG.touch.spike;
    const wantsAirSpike =
      !p.isGrounded &&
      Math.abs(p.position.z) <= spikeCfg.attackNetZoneZ &&
      p.touchCooldown <= 0 &&
      (inp.primaryAction || p.primaryBufferTimer > 0) &&
      !inp.secondaryAction &&
      p.secondaryBufferTimer <= 0;

    if (wantsAirSpike) {
      const evalRes = evaluateSpikeContact(p, 1, s.ball);
      if (!evalRes.inRange) {
        if (inp.primaryAction) {
          p.lastAction = 'spike';
          p.actionAnimTimer = 0.34;
          p.touchCooldown = 0.24;
          p.primaryBufferTimer = 0;
          events.push({
            type: 'spike_miss',
            playerId: p.id,
            playerName: p.name,
            grade: 'miss',
            position: { ...p.position },
          });
        }
      } else if (evalRes.grade === 'perfect' || evalRes.grade === 'good') {
        const handPos = getSpikeHandPosition(p, 1);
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
        const preview = computeSpikeLaunch(handPos, 1, inp, evalRes.grade, initialPower, s.tick);

        s.spikeCharge = {
          playerId: p.id,
          team: 'A',
          grade: evalRes.grade,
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
        events.push({
          type: 'spike_timing',
          playerId: p.id,
          playerName: p.name,
          grade: evalRes.grade,
          position: { ...handPos },
        });
        return;
      } else {
        const launch = computeSpikeLaunch(s.ball.position, 1, inp, 'bad', 0.15, s.tick);
        this.applyTrainingSpike(p, 'bad', evalRes.timingOffsetSec, evalRes.errorRatio, 0.15, launch, events);
        return;
      }
    }

    // Regular touches (bump, set, tip, dive save) with unlimited touches & zero penalties!
    const contextTouchCount =
      this.config.activity === 'set'
        ? 1
        : this.config.activity === 'receive'
          ? 0
          : this.config.activity === 'spike'
            ? 2
            : 0;

    // Pass teamSize = 3 so bump/set stay on own court cleanly instead of auto-sending over net like 1v1!
    const outcome = tryPlayerTouch(
      p,
      inp,
      1,
      s.ball,
      [p],
      contextTouchCount,
      3,
      s.tick,
      false
    );

    if (outcome) {
      this.attempts++;
      this.ballLandedRecorded = false;
      s.postSpikeSlowMoTimer = 0;
      s.ball.velocity = outcome.newVelocity;
      s.ball.spin = outcome.newSpin;
      s.ball.lastTouchedByTeam = 'A';
      s.ball.lastTouchedByPlayerId = p.id;
      s.ball.lastTouchType = outcome.touchType;
      s.ball.isServeBall = false;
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
        team: 'A',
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
  }

  private stepSpikeCharge(inp: PlayerInput, realDt: number, events: SimEvent[]): void {
    const s = this.state;
    const charge = s.spikeCharge;
    if (!charge) return;
    const p = s.players[0];

    charge.realElapsedSec = Math.min(charge.durationSec, charge.realElapsedSec + realDt);
    charge.power = clamp(charge.realElapsedSec / charge.durationSec, 0.05, 1.0);

    const handPos = getSpikeHandPosition(p, 1);
    s.ball.position = { ...handPos };
    s.ball.velocity = vec3();

    const preview = computeSpikeLaunch(handPos, 1, inp, charge.grade, charge.power, s.tick);
    charge.predictedLanding = preview.predictedLanding;
    charge.predictedInBounds = preview.predictedInBounds;
    charge.predictedSpeedKmh = preview.speedKmh;

    const released = !inp.primaryHeld && charge.realElapsedSec >= 0.035;
    const timedOut = charge.realElapsedSec >= charge.durationSec;

    if (released || timedOut) {
      const errorRatio = clamp(Math.abs(charge.timingOffsetSec) / 0.2, 0, 1);
      s.spikeCharge = null;
      this.applyTrainingSpike(p, charge.grade, charge.timingOffsetSec, errorRatio, charge.power, preview, events);
    }
  }

  private applyTrainingSpike(
    p: PlayerState,
    grade: 'perfect' | 'good' | 'bad' | 'miss',
    timingOffsetSec: number,
    errorRatio: number,
    power: number,
    launch: ReturnType<typeof computeSpikeLaunch>,
    events: SimEvent[]
  ): void {
    const s = this.state;
    this.attempts++;
    this.ballLandedRecorded = false;
    s.ball.velocity = launch.velocity;
    s.ball.spin = launch.spin;
    s.ball.lastTouchedByTeam = 'A';
    s.ball.lastTouchedByPlayerId = p.id;
    s.ball.lastTouchType = 'spike';
    s.ball.isServeBall = false;
    s.ball.prediction = predictBallLanding(s.ball);

    s.postSpikeSlowMoTimer = this.spikeSlowMoEnabled
      ? GAME_CONFIG.touch.spike.postSpikeSlowMoDuration
      : 0;
    p.touchCooldown = GAME_CONFIG.player.touchActionCooldown;
    p.primaryBufferTimer = 0;
    p.secondaryBufferTimer = 0;
    p.lastAction = 'spike';
    p.actionAnimTimer = 0.42;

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
      playerId: p.id,
      playerName: p.name,
      team: 'A',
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
    this.lastShotSummary = `Cortada • ${launch.speedKmh} km/h (${launch.predictedInBounds ? 'DENTRO' : 'FORA'})`;
    events.push({ type: 'touch', touch: touchEvent, intensity: clamp(power, 0.25, 1) });
  }
}
