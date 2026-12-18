/**
 * Idempotent PostgreSQL schema for Neon DB.
 * Stores player profiles (name + CharacterAppearance) and online match history/leaderboard stats.
 */
export const SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS players (
    client_id TEXT PRIMARY KEY,
    name VARCHAR(16) NOT NULL,
    appearance JSONB NOT NULL DEFAULT '{}'::jsonb,
    matches_played INTEGER NOT NULL DEFAULT 0,
    wins INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    aces INTEGER NOT NULL DEFAULT 0,
    attacks INTEGER NOT NULL DEFAULT 0,
    blocks INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,

  `CREATE INDEX IF NOT EXISTS idx_players_leaderboard
    ON players (wins DESC, matches_played DESC, aces DESC, updated_at DESC);`,

  `CREATE TABLE IF NOT EXISTS matches (
    id BIGSERIAL PRIMARY KEY,
    room_code VARCHAR(10) NOT NULL,
    team_format SMALLINT NOT NULL,
    points_per_set SMALLINT NOT NULL,
    best_of SMALLINT NOT NULL,
    winner_team VARCHAR(1) NOT NULL,
    sets_a SMALLINT NOT NULL,
    sets_b SMALLINT NOT NULL,
    set_history JSONB NOT NULL DEFAULT '[]'::jsonb,
    stats_a JSONB NOT NULL DEFAULT '{}'::jsonb,
    stats_b JSONB NOT NULL DEFAULT '{}'::jsonb,
    players JSONB NOT NULL DEFAULT '[]'::jsonb,
    played_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,

  `CREATE INDEX IF NOT EXISTS idx_matches_played_at
    ON matches (played_at DESC);`,
];
