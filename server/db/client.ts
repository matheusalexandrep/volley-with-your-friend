import { Pool, type PoolConfig } from 'pg';
import { sanitizeAppearance } from '../../src/core/Storage';
import type { CharacterAppearance, MatchState, TeamId } from '../../src/game/types';
import { sanitizePlayerName } from '../../src/net/protocol';
import { SCHEMA_STATEMENTS } from './schema';

export interface PlayerProfileRecord {
  clientId: string;
  name: string;
  appearance: CharacterAppearance;
  matchesPlayed: number;
  wins: number;
  losses: number;
  aces: number;
  attacks: number;
  blocks: number;
  updatedAt: string;
}

export interface LeaderboardEntry {
  clientId: string;
  name: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  aces: number;
  attacks: number;
  blocks: number;
}

export interface MatchParticipantSummary {
  clientId: string | null;
  playerId: string;
  name: string;
  team: TeamId;
  isBot: boolean;
}

export interface OnlineMatchRecordInput {
  roomCode: string;
  finalState: MatchState;
  participants: MatchParticipantSummary[];
}

export interface RecentMatchRecord {
  id: number;
  roomCode: string;
  teamFormat: number;
  pointsPerSet: number;
  bestOf: number;
  winnerTeam: TeamId;
  setsA: number;
  setsB: number;
  setHistory: Array<{ a: number; b: number }>;
  players: MatchParticipantSummary[];
  playedAt: string;
}

export interface DatabaseHealth {
  configured: boolean;
  connected: boolean;
  provider: 'neon-postgres' | 'none';
  latencyMs?: number;
  error?: string;
}

/**
 * Builds pg.PoolConfig tuned for Neon DB serverless PostgreSQL.
 * Automatically enables SSL for Neon and remote Postgres hosts while allowing local Postgres without SSL.
 */
export function buildPoolConfig(databaseUrl: string): PoolConfig {
  const isLocal =
    databaseUrl.includes('localhost') ||
    databaseUrl.includes('127.0.0.1') ||
    databaseUrl.includes('sslmode=disable');

  return {
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
  };
}

export class DatabaseService {
  private readonly databaseUrl: string | null;
  private pool: Pool | null = null;
  private ready = false;

  constructor(databaseUrl?: string | null) {
    const trimmed = databaseUrl?.trim() ?? '';
    this.databaseUrl = trimmed.length > 0 ? trimmed : null;
  }

  public isConfigured(): boolean {
    return this.databaseUrl !== null;
  }

  public isReady(): boolean {
    return this.ready && this.pool !== null;
  }

  public async init(): Promise<boolean> {
    if (!this.databaseUrl) {
      this.ready = false;
      return false;
    }
    if (!this.pool) {
      this.pool = new Pool(buildPoolConfig(this.databaseUrl));
      this.pool.on('error', (err) => {
        console.error('[VWYF DB] Unexpected idle client error:', err.message);
      });
    }

    await this.ensureSchema();
    this.ready = true;
    return true;
  }

  public async ensureSchema(): Promise<void> {
    if (!this.pool) {
      if (!this.databaseUrl) return;
      this.pool = new Pool(buildPoolConfig(this.databaseUrl));
    }
    const client = await this.pool.connect();
    try {
      for (const sql of SCHEMA_STATEMENTS) {
        await client.query(sql);
      }
    } finally {
      client.release();
    }
  }

  public async ping(): Promise<DatabaseHealth> {
    if (!this.databaseUrl) {
      return { configured: false, connected: false, provider: 'none' };
    }
    if (!this.pool) {
      return {
        configured: true,
        connected: false,
        provider: 'neon-postgres',
        error: 'Pool not initialized',
      };
    }

    const started = performance.now();
    try {
      await this.pool.query('SELECT 1');
      return {
        configured: true,
        connected: true,
        provider: 'neon-postgres',
        latencyMs: Math.round(performance.now() - started),
      };
    } catch (err) {
      return {
        configured: true,
        connected: false,
        provider: 'neon-postgres',
        error: err instanceof Error ? err.message : 'Database ping failed',
      };
    }
  }

  public async getServerVersion(): Promise<string | null> {
    if (!this.pool) return null;
    const res = await this.pool.query<{ version: string }>('SELECT version()');
    return res.rows[0]?.version ?? null;
  }

  public async getPlayerProfile(clientId: string): Promise<PlayerProfileRecord | null> {
    if (!this.isReady() || !this.pool) return null;
    const res = await this.pool.query<{
      client_id: string;
      name: string;
      appearance: Partial<CharacterAppearance> | null;
      matches_played: number;
      wins: number;
      losses: number;
      aces: number;
      attacks: number;
      blocks: number;
      updated_at: Date;
    }>(
      `SELECT client_id, name, appearance, matches_played, wins, losses, aces, attacks, blocks, updated_at
       FROM players
       WHERE client_id = $1`,
      [clientId]
    );
    const row = res.rows[0];
    if (!row) return null;

    return {
      clientId: row.client_id,
      name: sanitizePlayerName(row.name),
      appearance: sanitizeAppearance(row.appearance),
      matchesPlayed: row.matches_played,
      wins: row.wins,
      losses: row.losses,
      aces: row.aces,
      attacks: row.attacks,
      blocks: row.blocks,
      updatedAt: row.updated_at.toISOString(),
    };
  }

  public async upsertPlayerProfile(
    clientId: string,
    rawName: string,
    rawAppearance?: Partial<CharacterAppearance> | null
  ): Promise<PlayerProfileRecord | null> {
    if (!this.isReady() || !this.pool) return null;
    const cleanName = sanitizePlayerName(rawName);
    const hasAppearance = rawAppearance !== undefined && rawAppearance !== null;
    const cleanAppearance = hasAppearance ? sanitizeAppearance(rawAppearance) : null;

    const res = await this.pool.query<{
      client_id: string;
      name: string;
      appearance: Partial<CharacterAppearance> | null;
      matches_played: number;
      wins: number;
      losses: number;
      aces: number;
      attacks: number;
      blocks: number;
      updated_at: Date;
    }>(
      hasAppearance
        ? `INSERT INTO players (client_id, name, appearance, updated_at)
           VALUES ($1, $2, $3::jsonb, NOW())
           ON CONFLICT (client_id) DO UPDATE SET
             name = EXCLUDED.name,
             appearance = EXCLUDED.appearance,
             updated_at = NOW()
           RETURNING client_id, name, appearance, matches_played, wins, losses, aces, attacks, blocks, updated_at`
        : `INSERT INTO players (client_id, name, updated_at)
           VALUES ($1, $2, NOW())
           ON CONFLICT (client_id) DO UPDATE SET
             name = EXCLUDED.name,
             updated_at = NOW()
           RETURNING client_id, name, appearance, matches_played, wins, losses, aces, attacks, blocks, updated_at`,
      hasAppearance ? [clientId, cleanName, JSON.stringify(cleanAppearance)] : [clientId, cleanName]
    );

    const row = res.rows[0];
    if (!row) return null;
    return {
      clientId: row.client_id,
      name: sanitizePlayerName(row.name),
      appearance: sanitizeAppearance(row.appearance),
      matchesPlayed: row.matches_played,
      wins: row.wins,
      losses: row.losses,
      aces: row.aces,
      attacks: row.attacks,
      blocks: row.blocks,
      updatedAt: row.updated_at.toISOString(),
    };
  }

  public async recordOnlineMatch(input: OnlineMatchRecordInput): Promise<number | null> {
    if (!this.isReady() || !this.pool) return null;
    const { roomCode, finalState, participants } = input;
    const winnerTeam: TeamId = finalState.winner ?? (finalState.setsWon.A >= finalState.setsWon.B ? 'A' : 'B');

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const insertRes = await client.query<{ id: string }>(
        `INSERT INTO matches (
          room_code, team_format, points_per_set, best_of,
          winner_team, sets_a, sets_b, set_history, stats_a, stats_b, players
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb)
        RETURNING id`,
        [
          roomCode.slice(0, 10),
          finalState.config.teamFormat,
          finalState.config.pointsPerSet,
          finalState.config.bestOf,
          winnerTeam,
          finalState.setsWon.A,
          finalState.setsWon.B,
          JSON.stringify(finalState.setHistory),
          JSON.stringify(finalState.stats.A),
          JSON.stringify(finalState.stats.B),
          JSON.stringify(participants),
        ]
      );

      // Update win/loss & team stat counters for each human participant
      for (const p of participants) {
        if (!p.clientId || p.isBot) continue;
        const won = p.team === winnerTeam;
        const teamStats = finalState.stats[p.team];
        await client.query(
          `INSERT INTO players (
            client_id, name, matches_played, wins, losses, aces, attacks, blocks, updated_at
          )
          VALUES ($1, $2, 1, $3, $4, $5, $6, $7, NOW())
          ON CONFLICT (client_id) DO UPDATE SET
            name = EXCLUDED.name,
            matches_played = players.matches_played + 1,
            wins = players.wins + $3,
            losses = players.losses + $4,
            aces = players.aces + $5,
            attacks = players.attacks + $6,
            blocks = players.blocks + $7,
            updated_at = NOW()`,
          [
            p.clientId,
            sanitizePlayerName(p.name),
            won ? 1 : 0,
            won ? 0 : 1,
            teamStats.aces,
            teamStats.attacks,
            teamStats.blocks,
          ]
        );
      }

      await client.query('COMMIT');
      return Number(insertRes.rows[0]?.id ?? 0) || null;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  public async getLeaderboard(limit = 20): Promise<LeaderboardEntry[]> {
    if (!this.isReady() || !this.pool) return [];
    const safeLimit = Math.max(1, Math.min(100, Math.round(limit)));
    const res = await this.pool.query<{
      client_id: string;
      name: string;
      matches_played: number;
      wins: number;
      losses: number;
      aces: number;
      attacks: number;
      blocks: number;
    }>(
      `SELECT client_id, name, matches_played, wins, losses, aces, attacks, blocks
       FROM players
       WHERE matches_played > 0
       ORDER BY wins DESC, matches_played DESC, aces DESC, updated_at DESC
       LIMIT $1`,
      [safeLimit]
    );
    return res.rows.map((r) => ({
      clientId: r.client_id,
      name: sanitizePlayerName(r.name),
      matchesPlayed: r.matches_played,
      wins: r.wins,
      losses: r.losses,
      aces: r.aces,
      attacks: r.attacks,
      blocks: r.blocks,
    }));
  }

  public async getRecentMatches(limit = 20): Promise<RecentMatchRecord[]> {
    if (!this.isReady() || !this.pool) return [];
    const safeLimit = Math.max(1, Math.min(50, Math.round(limit)));
    const res = await this.pool.query<{
      id: string;
      room_code: string;
      team_format: number;
      points_per_set: number;
      best_of: number;
      winner_team: TeamId;
      sets_a: number;
      sets_b: number;
      set_history: Array<{ a: number; b: number }>;
      players: MatchParticipantSummary[];
      played_at: Date;
    }>(
      `SELECT id, room_code, team_format, points_per_set, best_of,
              winner_team, sets_a, sets_b, set_history, players, played_at
       FROM matches
       ORDER BY played_at DESC
       LIMIT $1`,
      [safeLimit]
    );
    return res.rows.map((r) => ({
      id: Number(r.id),
      roomCode: r.room_code,
      teamFormat: r.team_format,
      pointsPerSet: r.points_per_set,
      bestOf: r.best_of,
      winnerTeam: r.winner_team,
      setsA: r.sets_a,
      setsB: r.sets_b,
      setHistory: Array.isArray(r.set_history) ? r.set_history : [],
      players: Array.isArray(r.players) ? r.players : [],
      playedAt: r.played_at.toISOString(),
    }));
  }

  public async close(): Promise<void> {
    this.ready = false;
    if (this.pool) {
      const p = this.pool;
      this.pool = null;
      await p.end();
    }
  }
}
