import 'dotenv/config';
import { DatabaseService } from './client';

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url || !url.trim()) {
    console.error('[VWYF DB] DATABASE_URL não definida.');
    process.exit(1);
  }

  const db = new DatabaseService(url);
  try {
    await db.init();
    const health = await db.ping();
    if (!health.connected) {
      console.error('[VWYF DB] Falha ao conectar no Neon DB:', health.error);
      process.exit(1);
    }
    const version = await db.getServerVersion();
    console.log(
      `[VWYF DB] Conectado ao Neon DB (${health.latencyMs ?? 0} ms) — ${version?.split(',')[0] ?? 'PostgreSQL'}`
    );
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('[VWYF DB] Erro ao verificar Neon DB:', err);
  process.exit(1);
});
