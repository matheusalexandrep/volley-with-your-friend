import 'dotenv/config';
import { DatabaseService } from './client';

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url || !url.trim()) {
    console.error('[VWYF DB] DATABASE_URL não definida. Configure no .env ou nos Secrets do GitHub.');
    process.exit(1);
  }

  const db = new DatabaseService(url);
  try {
    await db.init();
    const health = await db.ping();
    const version = await db.getServerVersion();
    console.log(
      `[VWYF DB] Migração Neon DB concluída com sucesso! (${health.latencyMs ?? 0} ms) — ${version?.split(',')[0] ?? 'PostgreSQL'}`
    );
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('[VWYF DB] Erro ao aplicar migração no Neon DB:', err);
  process.exit(1);
});
