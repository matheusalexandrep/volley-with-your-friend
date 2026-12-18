import { neon } from '@neondatabase/serverless';
import type {
  DatabaseHealth,
  LeaderboardEntry,
  OnlineMatchRecordInput,
  PlayerProfileRecord,
  RecentMatchRecord,
} from '../server/db/client';
import { SCHEMA_STATEMENTS } from '../server/db/schema';
import { sanitizeAppearance } from '../src/core/Storage';
import type { CharacterAppearance, TeamId } from '../src/game/types';
import { sanitizePlayerName } from '../src/net/protocol';

/**
 * Lightweight Neon DB client for Cloudflare Workers using `@neondatabase/serverless` HTTP queries.
 */
export class EdgeNeonDb {
  private readonly databaseUrl: string | null;
  private schemaReady = false;

  constructor(databaseUrl?: string | null) {
    const trimmed = databaseUrl?.trim() ?? '';
    this.databaseUrl = trimmed.length > 0 ? trimmed : null;
  }

  public isConfigured(): boolean {
    return this.databaseUrl !== null;
  }

  private getSql() {
    if (!this.databaseUrl) return null;
    return neon(this.databaseUrl);
  }

  private async ensureSchema(): Promise<void> {
    if (this.schemaReady || !this.databaseUrl) return;
    const sql = this.getSql();
    if (!sql) return;
    for (const stmt of SCHEMA_STATEMENTS) {
      await sql.query(stmt);
    }
    this.schemaReady = true;
  }

  public async ping(): Promise<DatabaseHealth> {
    if (!this.databaseUrl) {
      return { configured: false, connected: false, provider: 'none' };
    }
    const sql = this.getSql()!;
    const started = Date.now();
    try {
      await sql.query('SELECT 1');
      return {
        configured: true,
        connected: true,
        provider: 'neon-postgres',
        latencyMs: Math.max(0, Date.now() - started),
      };
    } catch (err) {
      return {
        configured: true,
        connected: false,
        provider: 'neon-postgres',
        error: err instanceof Error ? err.message : 'Neon query failed',
      };
    }
  }

  public async getPlayerProfile(clientId: string): Promise<PlayerProfileRecord | null> {
    const sql = this.getSql();
    if (!sql) return null;
    await this.ensureSchema();
    const rows = (await sql.query(
      `SELECT client_id, name, appearance, matches_played, wins, losses, aces, attacks, blocks, updated_at
       FROM players
       WHERE client_id = $1`,
      [clientId]
    )) as Array<{
      client_id: string;
      name: string;
      appearance: Partial<CharacterAppearance> | null;
      matches_played: number;
      wins: number;
      losses: number;
      aces: number;
      attacks: number;
      blocks: number;
      updated_at: string | Date;
    }>;
    const row = rows[0];
    if (!row) return null;
    return {
      clientId: row.client_id,
      name: sanitizePlayerName(row.name),
      appearance: sanitizeAppearance(row.appearance),
      matchesPlayed: Number(row.matches_played ?? 0),
      wins: Number(row.wins ?? 0),
      losses: Number(row.losses ?? 0),
      aces: Number(row.aces ?? 0),
      attacks: Number(row.attacks ?? 0),
      blocks: Number(row.blocks ?? 0),
      updatedAt:
        row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
    };
  }

  public async upsertPlayerProfile(
    clientId: string,
    rawName: string,
    rawAppearance?: Partial<CharacterAppearance> | null
  ): Promise<PlayerProfileRecord | null> {
    const sql = this.getSql();
    if (!sql) return null;
    await this.ensureSchema();
    const cleanName = sanitizePlayerName(rawName);
    const hasAppearance = rawAppearance !== undefined && rawAppearance !== null;
    const cleanAppearance = hasAppearance ? sanitizeAppearance(rawAppearance) : null;

    const rows = (await sql.query(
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
    )) as Array<{
      client_id: string;
      name: string;
      appearance: Partial<CharacterAppearance> | null;
      matches_played: number;
      wins: number;
      losses: number;
      aces: number;
      attacks: number;
      blocks: number;
      updated_at: string | Date;
    }>;

    const row = rows[0];
    if (!row) return null;
    return {
      clientId: row.client_id,
      name: sanitizePlayerName(row.name),
      appearance: sanitizeAppearance(row.appearance),
      matchesPlayed: Number(row.matches_played ?? 0),
      wins: Number(row.wins ?? 0),
      losses: Number(row.losses ?? 0),
      aces: Number(row.aces ?? 0),
      attacks: Number(row.attacks ?? 0),
      blocks: Number(row.blocks ?? 0),
      updatedAt:
        row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
    };
  }

  public async recordOnlineMatch(input: OnlineMatchRecordInput): Promise<void> {
    const sql = this.getSql();
    if (!sql) return;
    await this.ensureSchema();
    const { roomCode, finalState, participants } = input;
    const winnerTeam: TeamId =
      finalState.winner ?? (finalState.setsWon.A >= finalState.setsWon.B ? 'A' : 'B');

    await sql.query(
      `INSERT INTO matches (
        room_code, team_format, points_per_set, best_of,
        winner_team, sets_a, sets_b, set_history, stats_a, stats_b, players
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb)`,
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

    for (const p of participants) {
      if (!p.clientId || p.isBot) continue;
      const won = p.team === winnerTeam;
      const teamStats = finalState.stats[p.team];
      await sql.query(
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
  }

  public async getLeaderboard(limit = 20): Promise<LeaderboardEntry[]> {
    const sql = this.getSql();
    if (!sql) return [];
    await this.ensureSchema();
    const safeLimit = Math.max(1, Math.min(100, Math.round(limit)));
    const rows = (await sql.query(
      `SELECT client_id, name, matches_played, wins, losses, aces, attacks, blocks
       FROM players
       WHERE matches_played > 0
       ORDER BY wins DESC, matches_played DESC, aces DESC, updated_at DESC
       LIMIT $1`,
      [safeLimit]
    )) as Array<{
      client_id: string;
      name: string;
      matches_played: number;
      wins: number;
      losses: number;
      aces: number;
      attacks: number;
      blocks: number;
    }>;
    return rows.map((r) => ({
      clientId: r.client_id,
      name: sanitizePlayerName(r.name),
      matchesPlayed: Number(r.matches_played ?? 0),
      wins: Number(r.wins ?? 0),
      losses: Number(r.losses ?? 0),
      aces: Number(r.aces ?? 0),
      attacks: Number(r.attacks ?? 0),
      blocks: Number(r.blocks ?? 0),
    }));
  }

  public async getRecentMatches(limit = 20): Promise<RecentMatchRecord[]> {
    const sql = this.getSql();
    if (!sql) return [];
    await this.ensureSchema();
    const safeLimit = Math.max(1, Math.min(50, Math.round(limit)));
    const rows = (await sql.query(
      `SELECT id, room_code, team_format, points_per_set, best_of,
              winner_team, sets_a, sets_b, set_history, players, played_at
       FROM matches
       ORDER BY played_at DESC
       LIMIT $1`,
      [safeLimit]
    )) as Array<{
      id: string | number;
      room_code: string;
      team_format: number;
      points_per_set: number;
      best_of: number;
      winner_team: TeamId;
      sets_a: number;
      sets_b: number;
      set_history: Array<{ a: number; b: number }>;
      players: RecentMatchRecord['players'];
      played_at: string | Date;
    }>;
    return rows.map((r) => ({
      id: Number(r.id),
      roomCode: r.room_code,
      teamFormat: Number(r.team_format),
      pointsPerSet: Number(r.points_per_set),
      bestOf: Number(r.best_of),
      winnerTeam: r.winner_team,
      setsA: Number(r.sets_a),
      setsB: Number(r.sets_b),
      setHistory: Array.isArray(r.set_history) ? r.set_history : [],
      players: Array.isArray(r.players) ? r.players : [],
      playedAt:
        r.played_at instanceof Date ? r.played_at.toISOString() : String(r.played_at),
    }));
  }
}
