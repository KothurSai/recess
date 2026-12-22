import { drizzle } from 'drizzle-orm/node-postgres';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate as pgMigrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import * as schema from './schema.js';

export type Db = NodePgDatabase<typeof schema>;

export interface DbHandle {
  db: Db;
  kind: 'postgres' | 'pglite';
  migrate(folder: string): Promise<void>;
  close(): Promise<void>;
}

/** `pglite:` URLs (e.g. `pglite:./.data/db`) use an embedded Postgres — zero-install local development. */
export const isPglite = (url: string) => url.startsWith('pglite:');

export async function createDb(url: string, max = 10): Promise<DbHandle> {
  if (isPglite(url)) {
    const dir = path.resolve(url.slice('pglite:'.length) || './.data/pglite');
    fs.mkdirSync(dir, { recursive: true });
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle: drizzleLite } = await import('drizzle-orm/pglite');
    const { migrate: liteMigrate } = await import('drizzle-orm/pglite/migrator');
    const client = new PGlite(dir);
    const db = drizzleLite(client, { schema });
    return {
      // Same Postgres dialect and query builder; only the driver differs.
      db: db as unknown as Db,
      kind: 'pglite',
      migrate: (folder) => liteMigrate(db, { migrationsFolder: folder }),
      close: () => client.close(),
    };
  }
  const pool = new pg.Pool({ connectionString: stripUnsupportedParams(url), max, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 15_000 });
  pool.on('error', (err) => console.error('[db] idle client error', err.message));
  const db = drizzle(pool, { schema });
  return { db, kind: 'postgres', migrate: (folder) => pgMigrate(db, { migrationsFolder: folder }), close: () => pool.end() };
}

/** Hosted providers (e.g. Neon) add parameters node-postgres doesn't understand; SSL settings are kept. */
function stripUnsupportedParams(url: string): string {
  try {
    const u = new URL(url);
    u.searchParams.delete('channel_binding');
    return u.toString();
  } catch {
    return url;
  }
}

export { schema };
