import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { ACHIEVEMENTS, GAME_MODULES, ROADMAP_GAMES } from '@recess/shared';
import { createDb, type DbHandle } from './client.js';
import { achievements, games } from './schema.js';
import { loadConfig } from '../config.js';

const here = path.dirname(fileURLToPath(import.meta.url));
/** Works from src/ (tsx) and dist/ (compiled) because both sit one level under the package. */
export const MIGRATIONS_DIR = path.resolve(here, '../../drizzle');

/** Apply migrations then upsert reference data (games catalog, achievements). Idempotent. */
export async function migrateAndSeedReference(handle: DbHandle) {
  const { db } = handle;
  await handle.migrate(MIGRATIONS_DIR);
  const catalog = [
    ...Object.values(GAME_MODULES).map((m) => ({ id: m.meta.id, name: m.meta.name, category: m.meta.category, available: true })),
    ...ROADMAP_GAMES.map((g) => ({ id: g.id, name: g.name, category: g.category, available: false })),
  ];
  await db
    .insert(games)
    .values(catalog)
    .onConflictDoUpdate({ target: games.id, set: { name: sql`excluded.name`, category: sql`excluded.category`, available: sql`excluded.available` } });
  await db
    .insert(achievements)
    .values(ACHIEVEMENTS.map(({ id, name, description, icon, xp }) => ({ id, name, description, icon, xp })))
    .onConflictDoUpdate({
      target: achievements.id,
      set: { name: sql`excluded.name`, description: sql`excluded.description`, icon: sql`excluded.icon`, xp: sql`excluded.xp` },
    });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const cfg = loadConfig();
  createDb(cfg.DATABASE_URL, 2)
    .then(async (h) => {
      try {
        await migrateAndSeedReference(h);
      } finally {
        await h.close();
      }
    })
    .then(() => console.log('✔ migrations applied and reference data seeded'))
    .catch((e) => {
      console.error('✖ migration failed:', e.message);
      process.exitCode = 1;
    });
}
