import { GAME_CONFIG } from '../game/config';
import type {
  CourtSide,
  MatchState,
  PlayerInput,
  PlayerState,
  TeamId,
} from '../game/types';
import { createEmptyInput } from '../game/types';
import { getCourtSide, predictBallAtTime } from '../sim/BallPhysics';
import { clamp, distXZ } from '../sim/math';
import { getFormationPositions } from '../sim/MatchSim';
import { getOpponentTeam } from '../sim/TouchSystem';

interface BotMemory {
  reactionTimer: number;
  knownBallX: number;
  knownBallZ: number;
  serveWaitTimer: number;
  serveUseJump: boolean;
  serveTargetCharge: number;
  serveAimX: number;
  serveAimDepth: number;
  plannedErrorOffset: number;
  lastBallEventTick: number;
}

/**
 * Generates pure PlayerInput commands for every bot on both teams.
 * Uses the exact same input contract and physical limits as human players.
 */
export class BotController {
  private memories = new Map<string, BotMemory>();

  public reset(): void {
    this.memories.clear();
  }

  private getMemory(botId: string): BotMemory {
    let mem = this.memories.get(botId);
    if (!mem) {
      mem = {
        reactionTimer: 0,
        knownBallX: 0,
        knownBallZ: 0,
        serveWaitTimer: 0.75,
        serveUseJump: false,
        serveTargetCharge: 0.78,
        serveAimX: 0,
        serveAimDepth: 0.4,
        plannedErrorOffset: 0,
        lastBallEventTick: -1,
      };
      this.memories.set(botId, mem);
    }
    return mem;
  }

  private pseudoRand(seed: number): number {
    const v = Math.sin(seed * 91.3458 + 47.123) * 43758.5453;
    return v - Math.floor(v);
  }

  public computeInputs(state: MatchState, dt: number): Map<string, PlayerInput> {
    const out = new Map<string, PlayerInput>();
    const diffCfg = GAME_CONFIG.ai[state.config.difficulty];
    const formation = getFormationPositions(state.config.teamFormat);

    // Determine designated ball-chaser per team so bots coordinate cleanly
    const designatedByTeam: Record<TeamId, string | null> = {
      A: this.selectDesignatedPlayer(state, 'A'),
      B: this.selectDesignatedPlayer(state, 'B'),
    };

    for (const player of state.players) {
      if (player.controller !== 'bot') continue;

      const mem = this.getMemory(player.id);
      const input = createEmptyInput();
      const side = state.teamSides[player.team];
      const oppTeam = getOpponentTeam(player.team);
      const oppSide = state.teamSides[oppTeam];
      const slot = formation[player.slotIndex];

      // Refresh reaction timer whenever a new touch occurs
      const touchTick = state.lastTouchEvent?.tick ?? 0;
      if (touchTick !== mem.lastBallEventTick) {
        mem.lastBallEventTick = touchTick;
        mem.reactionTimer = diffCfg.reactionDelaySec * (0.75 + this.pseudoRand(state.tick + player.slotIndex) * 0.5);
        // Decide timing/error offset for this incoming play
        const r = this.pseudoRand(state.tick * 3 + player.slotIndex * 11);
        if (r < diffCfg.errorRate) {
          mem.plannedErrorOffset = 0.85; // intentionally late/off-center
        } else if (r < diffCfg.errorRate + diffCfg.perfectChance) {
          mem.plannedErrorOffset = 0.08; // crisp sweet-spot
        } else {
          mem.plannedErrorOffset = 0.42; // solid good
        }
      }

      if (mem.reactionTimer > 0) {
        mem.reactionTimer = Math.max(0, mem.reactionTimer - dt);
      } else {
        // Apply realistic read imperfection when bot rolled an error on this play
        const errBias = mem.plannedErrorOffset > 0.75 ? 1.05 : 0;
        const errSign = (this.pseudoRand(mem.lastBallEventTick + player.slotIndex) > 0.5 ? 1 : -1);
        mem.knownBallX = state.ball.prediction.landingPos.x + errBias * errSign;
        mem.knownBallZ = state.ball.prediction.landingPos.z + errBias * 0.6 * errSign;
      }

      // --- Phase 1: Serving ---
      if (state.phase === 'serve_ready') {
        if (state.activeServerId === player.id) {
          this.driveBotServeReady(state, player, mem, input, side, oppSide, dt);
        } else {
          // Hold base formation while staying clear of the server's sightline (avoids Screening fault!)
          player.aiState = 'ready';
          let waitX = slot.x * side;
          if (player.team === state.servingTeam) {
            const server = state.players.find((pl) => pl.id === state.activeServerId);
            if (server && Math.abs(waitX - server.position.x) < 1.65) {
              const offsetSign = player.slotIndex % 2 === 0 ? -1 : 1;
              waitX = clamp(server.position.x + offsetSign * 2.2, -GAME_CONFIG.court.halfWidth + 0.6, GAME_CONFIG.court.halfWidth - 0.6);
            }
          }
          this.steerToWorld(player, waitX, slot.zDist * side, side, input, 0.35);
        }
        out.set(player.id, input);
        continue;
      }

      if (state.phase === 'serve_toss') {
        if (state.activeServerId === player.id) {
          this.driveBotServeToss(state, player, mem, input, side);
        } else {
          player.aiState = 'ready';
          if (player.team === state.servingTeam) {
            const server = state.players.find((pl) => pl.id === state.activeServerId);
            if (server && Math.abs(player.position.x - server.position.x) < 1.65) {
              const offsetSign = player.slotIndex % 2 === 0 ? -1 : 1;
              const safeX = clamp(server.position.x + offsetSign * 2.2, -GAME_CONFIG.court.halfWidth + 0.6, GAME_CONFIG.court.halfWidth - 0.6);
              this.steerToWorld(player, safeX, slot.zDist * side, side, input, 0.35);
            }
          }
        }
        out.set(player.id, input);
        continue;
      }

      if (state.phase !== 'rally') {
        player.aiState = 'celebrate';
        out.set(player.id, input);
        continue;
      }

      // --- Phase 2: Active Rally ---
      const pred = state.ball.prediction;
      const ballOnOurSide = getCourtSide(state.ball.position.z) === side;
      const headingToUs = pred.willLand && pred.landingSide === side;
      const isDesignated = designatedByTeam[player.team] === player.id;

      // Check if an opponent is jumping to attack near the net -> Block!
      // Rule 6 compliance: ONLY front-row players may block, NEVER block a serve, and avoid net interference!
      const opponentAttacker = this.findOpponentNetAttacker(state, oppTeam, oppSide);
      if (
        !isDesignated &&
        player.isFrontRow &&
        !state.ball.isServeBall &&
        opponentAttacker &&
        slot.zDist <= 3.2 &&
        this.pseudoRand(state.tick * 0.05 + player.slotIndex) < diffCfg.blockChance + 0.15
      ) {
        player.aiState = 'block';
        const blockX = clamp(opponentAttacker.position.x, -GAME_CONFIG.court.halfWidth + 0.7, GAME_CONFIG.court.halfWidth - 0.7);
        const blockZ = side * 0.92;
        this.steerToWorld(player, blockX, blockZ, side, input, 0.2);

        const distToBlockSpot = Math.hypot(player.position.x - blockX, player.position.z - blockZ);
        const ballApproachingNet =
          Math.abs(state.ball.position.z) < 3.4 &&
          state.ball.position.y > 2.2 &&
          (state.ball.velocity.z * side > 3.5 || (opponentAttacker.position.y > 0.45 && Math.abs(state.ball.position.z) > 0.25));

        if (distToBlockSpot < 1.15 && ballApproachingNet && player.isGrounded) {
          input.jump = true;
        }
        out.set(player.id, input);
        continue;
      }

      if (isDesignated && (headingToUs || ballOnOurSide)) {
        // Smart out-of-bounds leave check on medium/hard (only when opponent last touched)
        const obviousOut =
          state.ball.lastTouchedByTeam !== player.team &&
          !pred.inBounds &&
          (Math.abs(pred.landingPos.x) > GAME_CONFIG.court.halfWidth + 1.1 ||
            Math.abs(pred.landingPos.z) > GAME_CONFIG.court.halfLength + 1.1);

        if (obviousOut && state.config.difficulty !== 'easy') {
          player.aiState = 'leave_out';
          this.steerToWorld(player, slot.x * side, slot.zDist * side, side, input, 0.4);
          out.set(player.id, input);
          continue;
        }

        this.driveDesignatedPlay(state, player, mem, input, side, oppTeam, oppSide);
      } else {
        // Support positioning based on current touch count
        const teamTouches = state.currentSideTeam === player.team ? state.teamTouchCount : 0;
        let targetX = slot.x * side;
        let targetZ = slot.zDist * side;

        const ownServeInFlight =
          state.ball.isServeBall &&
          !state.ball.crossedNetSinceServe &&
          (state.ball.lastTouchType === 'serve_underhand' ||
            state.ball.lastTouchType === 'serve_jump') &&
          player.team === state.servingTeam;

        if (!ownServeInFlight && (headingToUs || ballOnOurSide) && state.config.teamFormat >= 2) {
          if (teamTouches === 0 && slot.zDist < 3.5) {
            // Setter moves to front-center ready for touch 2
            player.aiState = 'support_set';
            targetX = clamp(slot.x * side * 0.35, -1.6, 1.6);
            targetZ = side * 1.9;
          } else if (teamTouches === 1) {
            // Attacker stages near attack line for touch 3
            player.aiState = 'support_attack';
            targetX = slot.x === 0 ? -1.8 * side : slot.x * side;
            targetZ = side * 2.4;
          } else {
            player.aiState = 'cover';
            targetZ = side * Math.max(3.2, slot.zDist);
          }
        } else {
          // Defending: shift slightly toward ball X
          player.aiState = 'defend';
          targetX = clamp(
            slot.x * side + state.ball.position.x * 0.18,
            -GAME_CONFIG.court.halfWidth + 0.6,
            GAME_CONFIG.court.halfWidth - 0.6
          );
          targetZ = slot.zDist * side;
        }

        this.steerToWorld(player, targetX, targetZ, side, input, 0.35);
      }

      out.set(player.id, input);
    }

    return out;
  }

  private selectDesignatedPlayer(state: MatchState, team: TeamId): string | null {
    // Rule 5 (O Saque): serving team can never intercept or set its own serve before crossing the net
    if (
      state.ball.isServeBall &&
      !state.ball.crossedNetSinceServe &&
      (state.ball.lastTouchType === 'serve_underhand' ||
        state.ball.lastTouchType === 'serve_jump') &&
      team === state.servingTeam
    ) {
      return null;
    }

    const side = state.teamSides[team];
    const pred = state.ball.prediction;
    const ballOnOurSide = getCourtSide(state.ball.position.z) === side;
    const headingToUs = pred.willLand && pred.landingSide === side;

    if (!ballOnOurSide && !headingToUs) return null;

    const targetX = pred.willLand ? pred.landingPos.x : state.ball.position.x;
    const targetZ = pred.willLand ? pred.landingPos.z : state.ball.position.z;

    const teamPlayers = state.players.filter((p) => p.team === team);
    const cannotTouchId = state.currentSideTeam === team ? state.lastTouchPlayerId : null;

    let bestId: string | null = null;
    let bestScore = Infinity;

    for (const p of teamPlayers) {
      // Never elect the player who just touched the ball (avoids double touch)
      if (p.id === cannotTouchId && teamPlayers.length > 1) continue;

      const d = Math.hypot(p.position.x - targetX, p.position.z - targetZ);
      // Slight preference to let human players take balls that are close to them
      const humanBias = p.controller !== 'bot' ? -0.65 : 0;
      // Avoid electing someone recovering from a dive if a teammate is reasonably close
      const recoveryPenalty = p.diveRecoveryTimer > 0.1 ? 3.5 : 0;
      const score = d + humanBias + recoveryPenalty;

      if (score < bestScore - 1e-6 || (Math.abs(score - bestScore) <= 1e-6 && bestId !== null && p.id < bestId)) {
        bestScore = score;
        bestId = p.id;
      }
    }

    return bestId;
  }

  private findOpponentNetAttacker(
    state: MatchState,
    oppTeam: TeamId,
    oppSide: CourtSide
  ): PlayerState | null {
    const ballOnOppSide = getCourtSide(state.ball.position.z) === oppSide;
    if (!ballOnOppSide) return null;

    for (const p of state.players) {
      if (p.team !== oppTeam) continue;
      if (Math.abs(p.position.z) <= 3.1) {
        const nearBall = distXZ(p.position, state.ball.position) < 3.2;
        if (nearBall && (!p.isGrounded || state.ball.position.y > 2.5)) {
          return p;
        }
      }
    }
    return null;
  }

  private driveDesignatedPlay(
    state: MatchState,
    player: PlayerState,
    mem: BotMemory,
    input: PlayerInput,
    side: CourtSide,
    oppTeam: TeamId,
    oppSide: CourtSide
  ): void {
    const diffCfg = GAME_CONFIG.ai[state.config.difficulty];
    const ball = state.ball;
    const pred = ball.prediction;
    const teamTouches = state.currentSideTeam === player.team ? state.teamTouchCount : 0;
    const teamSize = state.config.teamFormat;

    // Choose open aim target on opponent court
    const openAim = this.findOpenCourtAim(state, oppTeam, side, oppSide, diffCfg.aimJitter);
    input.aimX = openAim.aimX;
    input.aimDepth = openAim.aimDepth;

    // Decide intended play:
    // Rule 6 compliance: NEVER jump-attack an opponent's serve in the front zone above net height!
    const isReceivingServe =
      ball.isServeBall && ball.crossedNetSinceServe && ball.lastTouchedByTeam !== player.team;
    // 1v1: attack/return immediately (grounded bump on serve receive)
    // Multi: touch 0 = bump, touch 1 = set, touch 2 = spike/attack
    const wantsAttack = !isReceivingServe && (teamSize === 1 || teamTouches >= 2);
    const wantsSet = !isReceivingServe && !wantsAttack && teamTouches === 1;

    // Predict where the ball will be when it reaches optimal contact height
    let targetX = mem.knownBallX;
    let targetZ = mem.knownBallZ;

    if (wantsAttack) {
      // Meet the ball slightly earlier at spike height (~2.7m)
      const interceptTime = clamp(pred.timeToLand - 0.34, 0.05, 1.4);
      const futurePos = predictBallAtTime(ball, interceptTime);
      if (getCourtSide(futurePos.z) === side) {
        targetX = futurePos.x;
        targetZ = futurePos.z;
      }
    } else if (wantsSet) {
      const interceptTime = clamp(pred.timeToLand - 0.2, 0.05, 1.4);
      const futurePos = predictBallAtTime(ball, interceptTime);
      if (getCourtSide(futurePos.z) === side) {
        targetX = futurePos.x;
        targetZ = futurePos.z;
      }
    }

    // Clamp target on own side of net
    targetZ = side === 1 ? Math.max(0.7, targetZ) : Math.min(-0.7, targetZ);

    player.aiState = wantsAttack ? 'attack' : wantsSet ? 'set' : 'receive';
    this.steerToWorld(player, targetX, targetZ, side, input, 0.22);

    const hDistToBall = distXZ(player.position, ball.position);
    const ballY = ball.position.y;
    const descending = ball.velocity.y < 1.2;

    // Emergency dive save when ball is dropping fast and slightly beyond running reach
    if (
      player.isGrounded &&
      player.diveCooldownTimer <= 0 &&
      pred.willLand &&
      pred.timeToLand < 0.42 &&
      hDistToBall > 1.85 &&
      hDistToBall < 2.95 &&
      ballY < 1.4 &&
      this.pseudoRand(state.tick + player.slotIndex * 7) < diffCfg.diveChance
    ) {
      input.dive = true;
      return;
    }

    if (wantsAttack) {
      // Jump to spike if near net & ball is high enough
      const nearNet = Math.abs(targetZ) <= 3.6;
      const distToIntercept = Math.hypot(player.position.x - targetX, player.position.z - targetZ);

      if (
        nearNet &&
        player.isGrounded &&
        distToIntercept < 1.55 &&
        pred.timeToLand > 0.28 &&
        pred.timeToLand < 0.72 &&
        ballY > 2.0
      ) {
        input.jump = true;
      }

      // Swing in air!
      if (!player.isGrounded && hDistToBall <= GAME_CONFIG.touch.airReach * 0.96) {
        const idealY = player.position.y + GAME_CONFIG.player.height + 0.55;
        const heightTolerance = 0.5 + mem.plannedErrorOffset * 0.8;
        if (Math.abs(ballY - idealY) <= heightTolerance || ballY < idealY) {
          // Occasionally tip over a blocker on medium/hard
          const blockerNearby = this.hasBlockerInFront(state, oppTeam, player.position.x);
          if (blockerNearby && state.config.difficulty !== 'easy' && this.pseudoRand(state.tick) < 0.35) {
            input.secondaryAction = true;
          } else {
            input.primaryAction = true;
          }
          return;
        }
      }

      // Fallback grounded hit if unable to jump in time
      if (
        player.isGrounded &&
        hDistToBall <= GAME_CONFIG.touch.groundReach * 0.95 &&
        ballY <= 2.35 &&
        descending
      ) {
        input.primaryAction = true;
      }
    } else if (wantsSet) {
      // Aim set directly toward the best attacking teammate on own court
      const mates = state.players.filter((m) => m.team === player.team && m.id !== player.id);
      const attacker = mates.sort((a, b) => Math.abs(a.position.z) - Math.abs(b.position.z))[0];
      const court = GAME_CONFIG.court;
      const setCfg = GAME_CONFIG.touch.set;

      const desiredWorldX = attacker
        ? clamp(attacker.position.x, -court.halfWidth + 0.7, court.halfWidth - 0.7)
        : 0;
      const desiredZMag = attacker
        ? clamp(Math.abs(attacker.position.z) * 0.55 + 0.75, setCfg.minNetZ, 3.2)
        : setCfg.targetNetZ;

      input.setTargetX = clamp((desiredWorldX / (court.halfWidth - 0.4)) * side, -1, 1);
      input.setTargetZ = clamp((desiredZMag - setCfg.minNetZ) / (setCfg.maxOwnZ - setCfg.minNetZ), 0, 1);

      // Vary bot set power dynamically (quick set if attacker is close to net, higher set if far)
      const attackerDist = attacker ? Math.hypot(attacker.position.x - desiredWorldX, Math.abs(attacker.position.z) - desiredZMag) : 2.0;
      const desiredPower = clamp(0.35 + attackerDist * 0.14 + (mem.plannedErrorOffset - 0.2) * 0.2, 0.25, 0.85);

      const idealSetY = setCfg.idealHeight + (mem.plannedErrorOffset - 0.25) * 0.6;
      const readyToRelease =
        hDistToBall <= GAME_CONFIG.touch.groundReach * 0.94 &&
        ballY <= Math.max(2.35, idealSetY + 0.4) &&
        (descending || ballY < 1.65);

      if (readyToRelease) {
        if (player.setCharging) {
          // Release to fire set at the charged power!
          input.secondaryHeld = false;
        } else {
          input.secondaryAction = true;
        }
      } else if (pred.willLand && pred.timeToLand < 0.75 && (!player.setCharging || player.setCharge < desiredPower)) {
        // Begin charging the variable set power bar ahead of contact
        input.secondaryHeld = true;
      } else if (player.setCharging && player.setCharge >= desiredPower) {
        // Hold near desired charge until ball enters reach
        input.secondaryHeld = true;
      }
    } else {
      // 1st touch Bump / Receive
      const idealBumpY = GAME_CONFIG.touch.bump.idealHeight + (mem.plannedErrorOffset - 0.2) * 0.55;
      if (
        hDistToBall <= GAME_CONFIG.touch.groundReach * 0.95 &&
        ballY <= Math.max(1.9, idealBumpY + 0.45) &&
        (descending || ballY < 1.2)
      ) {
        input.primaryAction = true;
      }
    }
  }

  private driveBotServeReady(
    state: MatchState,
    player: PlayerState,
    mem: BotMemory,
    input: PlayerInput,
    side: CourtSide,
    oppSide: CourtSide,
    dt: number
  ): void {
    const diffCfg = GAME_CONFIG.ai[state.config.difficulty];
    const oppTeam = getOpponentTeam(player.team);
    player.aiState = 'serve';

    if (!state.serveCharging && mem.serveWaitTimer > 0) {
      // Pick aim and serve type at start of wait
      if (mem.serveWaitTimer >= 0.7) {
        const open = this.findOpenCourtAim(state, oppTeam, side, oppSide, diffCfg.aimJitter);
        mem.serveAimX = open.aimX;
        mem.serveAimDepth = open.aimDepth;
        mem.serveUseJump = this.pseudoRand(state.tick + state.score.A * 7 + state.score.B * 13) < diffCfg.jumpServeChance;
        const chargeErr = (this.pseudoRand(state.tick * 5) - 0.5) * (0.34 - diffCfg.perfectChance * 0.26);
        mem.serveTargetCharge = clamp(GAME_CONFIG.serve.sweetSpotCenter + chargeErr, 0.45, 0.96);
      }
      mem.serveWaitTimer -= dt;
      input.aimX = mem.serveAimX;
      input.aimDepth = mem.serveAimDepth;
      return;
    }

    input.aimX = mem.serveAimX;
    input.aimDepth = mem.serveAimDepth;

    if (mem.serveUseJump) {
      // Bots use the same Levantar (secondaryHeld) toss mechanic — never Jump to toss!
      const court = GAME_CONFIG.court;
      const maxTossX = court.halfWidth + court.serveZoneExtraX;
      input.setTargetX = clamp((player.position.x / maxTossX) * side, -1, 1);
      input.setTargetZ = 0.28; // keep toss behind baseline so jump takeoff avoids foot fault!
      const desiredHeight = clamp(0.55 + diffCfg.perfectChance * 0.4, 0.45, 0.94);
      if (!state.serveTossCharging || state.serveTossHeight < desiredHeight) {
        input.secondaryHeld = true;
      } else {
        input.secondaryHeld = false;
        mem.serveWaitTimer = 0.85;
      }
      return;
    }

    // Charge underhand serve until reaching target power, then release
    if (state.serveCharge < mem.serveTargetCharge) {
      input.primaryHeld = true;
    } else {
      input.primaryHeld = false;
      mem.serveWaitTimer = 0.85;
    }
  }

  private driveBotServeToss(
    state: MatchState,
    player: PlayerState,
    mem: BotMemory,
    input: PlayerInput,
    side: CourtSide
  ): void {
    player.aiState = 'jump_serve';
    input.aimX = mem.serveAimX;
    input.aimDepth = mem.serveAimDepth;

    const ball = state.ball;
    const minLegalTakeoffZ = GAME_CONFIG.court.halfLength + 0.35;
    let targetZ = ball.position.z + side * 0.45;
    // Rule 5 (Foot Fault compliance): stay behind baseline while grounded before jumping!
    if (player.isGrounded) {
      targetZ = side === 1 ? Math.max(minLegalTakeoffZ, targetZ) : Math.min(-minLegalTakeoffZ, targetZ);
    }
    this.steerToWorld(player, ball.position.x, targetZ, side, input, 0.25);

    // Jump when tossed ball nears apex & begins descending
    if (player.isGrounded && ball.velocity.y < 2.0 && ball.position.y > 2.5) {
      input.jump = true;
    }

    // Strike in midair
    const hDist = distXZ(player.position, ball.position);
    if (!player.isGrounded && hDist < GAME_CONFIG.touch.airReach && ball.position.y < 3.9 && ball.velocity.y < 0.8) {
      input.primaryAction = true;
    } else if (player.isGrounded && hDist < GAME_CONFIG.touch.groundReach && ball.position.y < 1.8 && ball.velocity.y < 0) {
      // Safety hit if bot missed jump timing
      input.primaryAction = true;
    }
  }

  private findOpenCourtAim(
    state: MatchState,
    oppTeam: TeamId,
    mySide: CourtSide,
    oppSide: CourtSide,
    jitter: number
  ): { aimX: number; aimDepth: number } {
    const court = GAME_CONFIG.court;
    const opps = state.players.filter((p) => p.team === oppTeam);

    // Evaluate a grid of candidate landing zones on opponent court
    let bestX = 0;
    let bestZMag = 5.5;
    let bestClearance = -1;

    const xSamples = [-3.2, -1.5, 0, 1.5, 3.2];
    const zSamples = [2.6, 5.0, 7.6];

    for (const cx of xSamples) {
      for (const czMag of zSamples) {
        const cz = oppSide * czMag;
        let minDist = Infinity;
        for (const opp of opps) {
          const d = Math.hypot(opp.position.x - cx, opp.position.z - cz);
          if (d < minDist) minDist = d;
        }
        // Small deterministic tie-breaker so bots vary shots naturally
        const tie = this.pseudoRand(state.tick * 0.13 + cx * 3.1 + czMag * 7.7) * 0.8;
        if (minDist + tie > bestClearance) {
          bestClearance = minDist + tie;
          bestX = cx;
          bestZMag = czMag;
        }
      }
    }

    // Apply difficulty jitter
    const jx = (this.pseudoRand(state.tick * 1.9 + 5) - 0.5) * 2 * jitter;
    const jz = (this.pseudoRand(state.tick * 2.3 + 9) - 0.5) * 2 * jitter;
    const aimedWorldX = clamp(bestX + jx, -court.halfWidth + 0.5, court.halfWidth - 0.5);
    const aimedZMag = clamp(bestZMag + jz, 2.0, court.halfLength - 0.5);

    const aimX = clamp((aimedWorldX / (court.halfWidth + 1.35)) * mySide, -1, 1);
    const depthNorm = clamp((aimedZMag - 1.8) / (court.halfLength + 1.4 - 1.8), 0, 1);
    const aimDepth = depthNorm * 2 - 1;

    return { aimX, aimDepth };
  }

  private hasBlockerInFront(state: MatchState, oppTeam: TeamId, myX: number): boolean {
    for (const p of state.players) {
      if (p.team === oppTeam && p.isBlocking && Math.abs(p.position.x - myX) < 1.35) {
        return true;
      }
    }
    return false;
  }

  private steerToWorld(
    player: PlayerState,
    worldX: number,
    worldZ: number,
    side: CourtSide,
    input: PlayerInput,
    deadzone: number
  ): void {
    player.aiTargetX = worldX;
    player.aiTargetZ = worldZ;

    const dx = worldX - player.position.x;
    const dz = worldZ - player.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist <= deadzone) {
      input.moveX = 0;
      input.moveZ = 0;
      return;
    }

    // Invert camera-relative transform:
    // worldX = moveX * side  => moveX = worldX * side
    // worldZ = -moveZ * side => moveZ = -worldZ * side
    const nx = dx / dist;
    const nz = dz / dist;
    const speedFactor = clamp(dist / 1.1, 0.35, 1.0);
    input.moveX = clamp(nx * side * speedFactor, -1, 1);
    input.moveZ = clamp(-nz * side * speedFactor, -1, 1);
  }
}
