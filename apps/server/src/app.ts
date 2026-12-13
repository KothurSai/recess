import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import path from 'node:path';
import fs from 'node:fs';
import { sql } from 'drizzle-orm';
import { type Config, webOrigins } from './config.js';
import { SESSION_COOKIE, type Deps } from './context.js';
import { createDb } from './db/client.js';
import { migrateAndSeedReference } from './db/migrate.js';
import { HttpError } from './lib/errors.js';
import { createMailer } from './lib/mailer.js';
import { createStore, type EphemeralStore } from './lib/store.js';
import { loadDictionary } from './lib/dictionary.js';
import { createRealtime, type Realtime } from './realtime/socket.js';
import { authRoutes } from './routes/auth.js';
import { socialRoutes } from './routes/social.js';
import { statsRoutes } from './routes/stats.js';
import { cleanup, userForSession } from './services/users.js';

export interface BuiltApp {
  app: FastifyInstance;
  rt: Realtime;
  deps: Deps;
  close(): Promise<void>;
}

export async function buildApp(cfg: Config, opts: { store?: EphemeralStore; migrate?: boolean } = {}): Promise<BuiltApp> {
  const app = Fastify({
    logger:
      cfg.NODE_ENV === 'test'
        ? false
        : {
            level: cfg.LOG_LEVEL,
            // Never log credentials or session material.
            redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]', '*.password', '*.token'],
            ...(cfg.NODE_ENV === 'development' ? { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } } : {}),
          },
    bodyLimit: 32 * 1024,
    trustProxy: true,
  });

  const handle = await createDb(cfg.DATABASE_URL, cfg.DATABASE_POOL_MAX);
  const { db } = handle;
  if (opts.migrate !== false) await migrateAndSeedReference(handle);
  if (handle.kind === 'pglite') app.log.warn('Using embedded PGlite database (local development only — use PostgreSQL in production)');
  const store = opts.store ?? (await createStore(cfg.REDIS_URL, app.log));
  const deps: Deps = { cfg, db, store, mailer: createMailer(cfg, app.log), log: app.log };
  loadDictionary();

  await app.register(helmet, { contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } });
  await app.register(cors, { origin: webOrigins(cfg), credentials: true, methods: ['GET', 'POST', 'PATCH', 'DELETE'] });
  await app.register(cookie);
  await app.register(rateLimit, { max: cfg.NODE_ENV === 'test' ? 10_000 : 300, timeWindow: '1 minute' });

  // CSRF defence for cookie-authenticated, state-changing requests: require a
  // JSON body/content-type (not sendable by plain HTML forms) and a known Origin.
  app.addHook('onRequest', async (req) => {
    if (['POST', 'PATCH', 'DELETE'].includes(req.method) && req.url.startsWith('/api/')) {
      const origin = req.headers.origin;
      if (origin && !webOrigins(cfg).includes(origin) && origin !== cfg.API_URL) throw new HttpError(403, 'Origin not allowed');
      const ct = req.headers['content-type'] ?? '';
      if (req.method !== 'DELETE' && req.headers['content-length'] !== '0' && !ct.startsWith('application/json') && req.body !== undefined)
        throw new HttpError(415, 'Use application/json');
    }
  });

  app.decorateRequest('user', null);
  app.addHook('preHandler', async (req) => {
    if (req.url.startsWith('/api/')) req.user = await userForSession(db, req.cookies[SESSION_COOKIE]);
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message, code: err.code });
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.code(status).send({ error: status === 429 ? 'Too many requests — slow down a little' : (err as Error).message });
    req.log.error({ err }, 'unhandled error');
    return reply.code(500).send({ error: 'Something went wrong on our side' });
  });

  const rt = createRealtime(app.server, deps);
  const restored = await rt.rooms.restore();
  if (restored) app.log.info(`restored ${restored} live room(s) from ${store.kind} store`);

  app.get('/api/health', async () => {
    await db.execute(sql`select 1`);
    return { ok: true, store: store.kind, ...rt.rooms.stats(), online: rt.presence.count() };
  });
  authRoutes(app, deps);
  socialRoutes(app, deps, rt);
  statsRoutes(app, deps, rt);

  // Optional single-service deploy: serve the built SPA with history fallback.
  if (cfg.SERVE_WEB_DIST) {
    const root = path.resolve(cfg.SERVE_WEB_DIST);
    if (fs.existsSync(path.join(root, 'index.html'))) {
      await app.register(fastifyStatic, { root, wildcard: false, maxAge: '1h' });
      app.setNotFoundHandler((req, reply) =>
        req.url.startsWith('/api/') ? reply.code(404).send({ error: 'Not found' }) : reply.type('text/html').sendFile('index.html', { maxAge: 0 }),
      );
    } else app.log.warn(`SERVE_WEB_DIST set but ${root}/index.html not found`);
  }

  const housekeeping = setInterval(() => void cleanup(db).catch((e) => app.log.warn({ err: e.message }, 'cleanup failed')), 3600_000);
  housekeeping.unref();

  return {
    app,
    rt,
    deps,
    async close() {
      clearInterval(housekeeping);
      // Disconnect sockets first so their final state lands in the last snapshot.
      await new Promise<void>((r) => rt.io.close(() => r()));
      await rt.rooms.flush();
      rt.rooms.shutdown();
      await app.close();
      await store.close();
      await handle.close();
    },
  };
}
