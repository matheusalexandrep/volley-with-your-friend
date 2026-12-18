import { describe, expect, it } from 'vitest';
import { buildPoolConfig, DatabaseService } from '../../server/db/client';
import { SCHEMA_STATEMENTS } from '../../server/db/schema';
import { createGameServer } from '../../server/index';

describe('Neon DB (PostgreSQL) Integration', () => {
  it('define schema SQL idempotente para tabelas players, matches e índices', () => {
    const joined = SCHEMA_STATEMENTS.join('\n');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS players');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS matches');
    expect(joined).toContain('idx_players_leaderboard');
    expect(joined).toContain('idx_matches_played_at');
  });

  it('ativa SSL automaticamente para Neon DB e desativa para localhost', () => {
    const neonCfg = buildPoolConfig(
      'postgresql://user:pass@ep-cool-wave-123456.us-east-2.aws.neon.tech/neondb?sslmode=require'
    );
    expect(neonCfg.ssl).toEqual({ rejectUnauthorized: false });
    expect(neonCfg.max).toBe(5);

    const localCfg = buildPoolConfig('postgresql://postgres:postgres@localhost:5432/volley');
    expect(localCfg.ssl).toBeUndefined();
  });

  it('opera em fallback seguro quando DATABASE_URL não está configurada', async () => {
    const db = new DatabaseService(null);
    expect(db.isConfigured()).toBe(false);
    expect(await db.init()).toBe(false);
    expect(db.isReady()).toBe(false);

    const health = await db.ping();
    expect(health).toEqual({
      configured: false,
      connected: false,
      provider: 'none',
    });

    expect(await db.getPlayerProfile('client_12345678')).toBeNull();
    expect(await db.getLeaderboard(10)).toEqual([]);
    expect(await db.getRecentMatches(10)).toEqual([]);
    await db.close();
  });

  it('expõe /health com status do banco e endpoints REST /api/* no servidor', async () => {
    const srv = await createGameServer({ port: 0, host: '127.0.0.1', disableDb: true });
    try {
      const base = `http://127.0.0.1:${srv.port}`;

      const healthRes = await fetch(`${base}/health`);
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as {
        status: string;
        database: { configured: boolean; connected: boolean; provider: string };
      };
      expect(health.status).toBe('ok');
      expect(health.database).toEqual({
        configured: false,
        connected: false,
        provider: 'none',
      });

      const lbRes = await fetch(`${base}/api/leaderboard`);
      expect(lbRes.status).toBe(200);
      const lb = (await lbRes.json()) as { databaseReady: boolean; leaderboard: unknown[] };
      expect(lb.databaseReady).toBe(false);
      expect(lb.leaderboard).toEqual([]);

      const matchesRes = await fetch(`${base}/api/matches/recent`);
      expect(matchesRes.status).toBe(200);
      const recent = (await matchesRes.json()) as { databaseReady: boolean; matches: unknown[] };
      expect(recent.databaseReady).toBe(false);
      expect(recent.matches).toEqual([]);

      // Invalid clientId returns 400; valid clientId with disabled DB returns 503
      const badProfile = await fetch(`${base}/api/profile/bad`);
      expect(badProfile.status).toBe(400);
      const unavailableProfile = await fetch(`${base}/api/profile/cli_valid_123456`);
      expect(unavailableProfile.status).toBe(503);
    } finally {
      await srv.close();
    }
  });
});
