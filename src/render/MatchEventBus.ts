import { GAME_CONFIG } from '../game/config';
import type { MatchPhase, MatchState, PointReason, SimEvent, TeamId, Vec3 } from '../game/types';

export type CrowdMatchEvent =
  | {
      type: 'serve_prep';
      servingTeam: TeamId;
      intensity: number;
    }
  | {
      type: 'serve_hit';
      servingTeam: TeamId;
      isJumpServe: boolean;
      intensity: number;
    }
  | {
      type: 'rally_long';
      tier: 1 | 2;
      exchangeCount: number;
      intensity: number;
    }
  | {
      type: 'spectacular_play';
      kind: 'block' | 'power_spike' | 'dive_save' | 'gold_spike';
      team: TeamId;
      position: Vec3;
      intensity: number;
    }
  | {
      type: 'point';
      winner: TeamId;
      loser: TeamId;
      reason: PointReason;
      isError: boolean;
      isBigPlay: boolean;
      isMatchPointNext: boolean;
      isComeback: boolean;
      intensity: number;
    }
  | {
      type: 'set_end';
      winner: TeamId;
      intensity: number;
    }
  | {
      type: 'match_end';
      winner: TeamId;
      intensity: number;
    }
  | {
      type: 'wave';
      direction: 1 | -1;
      team: TeamId;
      intensity: number;
    }
  | {
      type: 'rhythmic_clap';
      team: TeamId;
      durationSec: number;
      intensity: number;
    };

export type CrowdEventListener = (event: CrowdMatchEvent) => void;

const ERROR_REASONS = new Set<PointReason>([
  'out_of_bounds',
  'antenna_or_object',
  'four_touches',
  'double_touch',
  'assisted_hit',
  'carried_ball',
  'serve_timeout',
  'foot_fault',
  'screening',
  'illegal_serve_attack',
  'back_row_block',
  'net_interference',
  'net_fault',
]);

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Lightweight central pub/sub event bus for ambient crowd, walkers, and crowd audio.
 * Subscribers react strictly on events without polling MatchState every frame.
 */
export class MatchEventBus {
  private readonly listeners = new Set<CrowdEventListener>();

  public subscribe(listener: CrowdEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public emit(event: CrowdMatchEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  public clear(): void {
    this.listeners.clear();
  }
}

/**
 * Client-side Crowd Drama & Event Director.
 * Observes authoritative SimEvents + MatchState (works identically offline, training, and online
 * with ZERO extra network bandwidth) and dispatches rich semantic crowd events to MatchEventBus.
 */
export class MatchCrowdDirector {
  public readonly bus = new MatchEventBus();

  private prevPhase: MatchPhase | null = null;
  private rallyTouchCount = 0;
  private emittedLongTier1 = false;
  private emittedLongTier2 = false;
  private recentDivePlayerId: string | null = null;
  private recentDiveTimer = 0;
  private lastScorer: TeamId | null = null;
  private scoringStreak = 0;
  private waveCooldown = 10.0;
  private clapCooldown = 8.0;
  private eventSeq = 0;
  private lastIntensity = 0.25;

  public reset(): void {
    this.prevPhase = null;
    this.rallyTouchCount = 0;
    this.emittedLongTier1 = false;
    this.emittedLongTier2 = false;
    this.recentDivePlayerId = null;
    this.recentDiveTimer = 0;
    this.lastScorer = null;
    this.scoringStreak = 0;
    this.waveCooldown = 10.0;
    this.clapCooldown = 8.0;
    this.lastIntensity = 0.25;
  }

  public getCurrentIntensity(): number {
    return this.lastIntensity;
  }

  /** Deterministic pseudo-random [0..1] from internal event sequence for consistent varied triggers */
  private nextRoll(): number {
    this.eventSeq++;
    const x = Math.sin(this.eventSeq * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  /** Computes match drama intensity [0.2 .. 1.0] from scoreboard, closeness, sets, and match point */
  public computeMatchIntensity(state: MatchState): number {
    const target = state.config.pointsPerSet;
    const scoreA = state.score.A;
    const scoreB = state.score.B;
    const high = Math.max(scoreA, scoreB);
    const diff = Math.abs(scoreA - scoreB);
    const setsToWin = Math.ceil(state.config.bestOf / 2);

    // Base progression across the set (0.20 -> 0.58)
    let intensity = 0.2 + clamp(high / Math.max(1, target), 0, 1) * 0.38;

    // Close / tied game excitement boost
    if (high >= 4 && diff <= 2) {
      intensity += diff === 0 ? 0.16 : 0.1;
    }

    // Late-set deuce / set point / match point surge
    const isSetPoint = high >= target - 1 && diff >= 1;
    const isDeuce = scoreA >= target - 1 && scoreB >= target - 1 && diff <= 1;
    const isDecidingSet = state.setsWon.A === setsToWin - 1 && state.setsWon.B === setsToWin - 1;
    const isMatchPoint =
      (scoreA >= target - 1 && scoreA > scoreB && state.setsWon.A === setsToWin - 1) ||
      (scoreB >= target - 1 && scoreB > scoreA && state.setsWon.B === setsToWin - 1);

    if (isDecidingSet) intensity += 0.1;
    if (isDeuce) intensity += 0.22;
    else if (isSetPoint) intensity += 0.18;
    if (isMatchPoint) intensity += 0.18;

    // Long rally tension bonus
    if (this.rallyTouchCount >= GAME_CONFIG.npc.longRallyTouchesTier2) {
      intensity += 0.18;
    } else if (this.rallyTouchCount >= GAME_CONFIG.npc.longRallyTouchesTier1) {
      intensity += 0.1;
    }

    return clamp(intensity, 0.2, 1.0);
  }

  /** Step lightweight client-side timers & phase transitions */
  public updateFromState(state: MatchState, dt: number): void {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    if (this.waveCooldown > 0) this.waveCooldown = Math.max(0, this.waveCooldown - safeDt);
    if (this.clapCooldown > 0) this.clapCooldown = Math.max(0, this.clapCooldown - safeDt);
    if (this.recentDiveTimer > 0) {
      this.recentDiveTimer = Math.max(0, this.recentDiveTimer - safeDt);
      if (this.recentDiveTimer === 0) this.recentDivePlayerId = null;
    }

    this.lastIntensity = this.computeMatchIntensity(state);

    if (state.phase !== this.prevPhase) {
      if (state.phase === 'serve_ready') {
        this.rallyTouchCount = 0;
        this.emittedLongTier1 = false;
        this.emittedLongTier2 = false;
        this.bus.emit({
          type: 'serve_prep',
          servingTeam: state.servingTeam,
          intensity: this.lastIntensity,
        });
      }
      this.prevPhase = state.phase;
    }
  }

  /** Process authoritative SimEvents and dispatch semantic crowd reactions */
  public processSimEvents(events: SimEvent[], state: MatchState | null): void {
    const npcCfg = GAME_CONFIG.npc;
    const intensity = state ? this.computeMatchIntensity(state) : this.lastIntensity;
    this.lastIntensity = intensity;

    for (const ev of events) {
      if (ev.type === 'dive') {
        this.recentDivePlayerId = ev.playerId ?? 'any';
        this.recentDiveTimer = 0.45;
      } else if (ev.type === 'touch' && ev.touch) {
        const t = ev.touch;
        if (t.touchType === 'serve_underhand' || t.touchType === 'serve_jump') {
          this.rallyTouchCount = 1;
          this.emittedLongTier1 = false;
          this.emittedLongTier2 = false;
          this.bus.emit({
            type: 'serve_hit',
            servingTeam: t.team,
            isJumpServe: t.touchType === 'serve_jump',
            intensity,
          });
          if (t.touchType === 'serve_jump' && (t.speedKmh ?? 0) >= npcCfg.spectacularSpikeKmh) {
            this.bus.emit({
              type: 'spectacular_play',
              kind: t.goldBonus ? 'gold_spike' : 'power_spike',
              team: t.team,
              position: { ...t.position },
              intensity: clamp(intensity + 0.16, 0.35, 1),
            });
          }
        } else {
          this.rallyTouchCount++;

          // Spectacular play detection (roof block, gold/power spike, or diving save!)
          if (t.touchType === 'block' && t.grade !== 'bad') {
            this.bus.emit({
              type: 'spectacular_play',
              kind: 'block',
              team: t.team,
              position: { ...t.position },
              intensity: clamp(intensity + 0.22, 0.45, 1),
            });
          } else if (
            t.touchType === 'spike' &&
            (t.goldBonus ||
              (t.speedKmh ?? 0) >= npcCfg.spectacularSpikeKmh ||
              (t.grade === 'perfect' && (t.power ?? 0) >= 0.68))
          ) {
            this.bus.emit({
              type: 'spectacular_play',
              kind: t.goldBonus ? 'gold_spike' : 'power_spike',
              team: t.team,
              position: { ...t.position },
              intensity: clamp(intensity + (t.goldBonus ? 0.28 : 0.18), 0.45, 1),
            });
          } else if (
            t.touchType === 'bump' &&
            this.recentDiveTimer > 0 &&
            (this.recentDivePlayerId === 'any' || this.recentDivePlayerId === t.playerId)
          ) {
            this.recentDiveTimer = 0;
            this.recentDivePlayerId = null;
            this.bus.emit({
              type: 'spectacular_play',
              kind: 'dive_save',
              team: t.team,
              position: { ...t.position },
              intensity: clamp(intensity + 0.2, 0.45, 1),
            });
          }

          // Long-rally escalating tension + optional synchronized rhythmic claps!
          if (!this.emittedLongTier1 && this.rallyTouchCount >= npcCfg.longRallyTouchesTier1) {
            this.emittedLongTier1 = true;
            const rallyIntensity = clamp(intensity + 0.15, 0.4, 1);
            this.bus.emit({
              type: 'rally_long',
              tier: 1,
              exchangeCount: this.rallyTouchCount,
              intensity: rallyIntensity,
            });
            if (this.clapCooldown <= 0 && this.nextRoll() < npcCfg.clapChanceOnLongRally) {
              this.clapCooldown = npcCfg.clapCooldownSec;
              this.bus.emit({
                type: 'rhythmic_clap',
                team: t.team,
                durationSec: 2.6,
                intensity: rallyIntensity,
              });
            }
          } else if (
            !this.emittedLongTier2 &&
            this.rallyTouchCount >= npcCfg.longRallyTouchesTier2
          ) {
            this.emittedLongTier2 = true;
            this.bus.emit({
              type: 'rally_long',
              tier: 2,
              exchangeCount: this.rallyTouchCount,
              intensity: clamp(intensity + 0.28, 0.65, 1),
            });
          }
        }
      } else if (ev.type === 'point' && ev.point) {
        const winner = ev.point.winner;
        const loser: TeamId = winner === 'A' ? 'B' : 'A';
        const isError = ERROR_REASONS.has(ev.point.reason);
        const isBigPlay =
          ev.point.reason === 'ace' ||
          ev.point.reason === 'block_point' ||
          this.rallyTouchCount >= npcCfg.longRallyTouchesTier1;

        if (this.lastScorer === winner) {
          this.scoringStreak++;
        } else {
          this.lastScorer = winner;
          this.scoringStreak = 1;
        }
        const isComeback = Boolean(
          state &&
            this.scoringStreak >= 2 &&
            Math.abs(state.score.A - state.score.B) <= 2 &&
            Math.max(state.score.A, state.score.B) >= 5
        );
        const target = state?.config.pointsPerSet ?? 15;
        const setsToWin = state ? Math.ceil(state.config.bestOf / 2) : 2;
        const isMatchPointNext = Boolean(
          state &&
            ((state.score.A >= target - 1 && state.score.A > state.score.B && state.setsWon.A === setsToWin - 1) ||
              (state.score.B >= target - 1 && state.score.B > state.score.A && state.setsWon.B === setsToWin - 1))
        );

        const pointIntensity = clamp(
          intensity + (isBigPlay ? 0.18 : 0) + (isComeback ? 0.12 : 0) + (isMatchPointNext ? 0.15 : 0),
          0.3,
          1.0
        );

        this.bus.emit({
          type: 'point',
          winner,
          loser,
          reason: ev.point.reason,
          isError,
          isBigPlay,
          isMatchPointNext,
          isComeback,
          intensity: pointIntensity,
        });

        // Occasionally launch a sweeping Mexican Wave ("Ola") on big exciting points!
        if (
          isBigPlay &&
          this.waveCooldown <= 0 &&
          this.nextRoll() < npcCfg.waveChanceOnBigPoint + pointIntensity * 0.25
        ) {
          this.waveCooldown = npcCfg.waveCooldownSec;
          this.bus.emit({
            type: 'wave',
            direction: this.nextRoll() > 0.5 ? 1 : -1,
            team: winner,
            intensity: pointIntensity,
          });
        } else if (
          isMatchPointNext &&
          this.clapCooldown <= 0
        ) {
          this.clapCooldown = npcCfg.clapCooldownSec;
          this.bus.emit({
            type: 'rhythmic_clap',
            team: winner,
            durationSec: 2.8,
            intensity: pointIntensity,
          });
        }

        this.rallyTouchCount = 0;
        this.emittedLongTier1 = false;
        this.emittedLongTier2 = false;
      } else if (ev.type === 'set_over') {
        const winner: TeamId =
          state && state.score.A >= state.score.B ? 'A' : (this.lastScorer ?? 'A');
        this.bus.emit({
          type: 'set_end',
          winner,
          intensity: 0.92,
        });
      } else if (ev.type === 'match_over') {
        const winner: TeamId = state?.winner ?? this.lastScorer ?? 'A';
        this.bus.emit({
          type: 'match_end',
          winner,
          intensity: 1.0,
        });
      }
    }
  }
}
