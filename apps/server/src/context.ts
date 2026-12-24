import type { FastifyBaseLogger } from 'fastify';
import type { Config } from './config.js';
import type { Db } from './db/client.js';
import type { EphemeralStore } from './lib/store.js';
import type { Mailer } from './lib/mailer.js';
import type { UserRow } from './services/users.js';

export interface Deps {
  /** Room ownership hand-over between server instances (set during boot). */
  handover?: import('./lib/handover.js').Handover;
  cfg: Config;
  db: Db;
  store: EphemeralStore;
  mailer: Mailer;
  log: FastifyBaseLogger;
  /** Close live connections: one session's, or everything a user has open. Set by the realtime layer. */
  drop(target: { sessions?: string[]; user?: string }): void;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: UserRow | null;
    /** Hash of the session token (the row id), when signed in. */
    sessionId: string | null;
  }
}

export const SESSION_COOKIE = 'recess_sid';
