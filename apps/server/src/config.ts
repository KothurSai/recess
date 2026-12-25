import 'dotenv/config';
import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  HOST: z.string().default('0.0.0.0'),
  /** Public URL of the web app (CORS origin + links in emails). Comma-separate to allow several. */
  WEB_ORIGIN: z.string().default('http://localhost:5173'),
  /** Public URL of this API (used for OAuth callback). */
  API_URL: z.string().default('http://localhost:4000'),
  /** Postgres URL, or `pglite:<dir>` for the embedded zero-install database (default). */
  DATABASE_URL: z.string().default('pglite:./.data/pglite'),
  DATABASE_POOL_MAX: z.coerce.number().int().default(10),
  /** Optional. Without it, ephemeral state is kept in process memory. */
  REDIS_URL: z.string().optional(),
  /** How many reverse proxies in front of the server to believe for the visitor's address. */
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  /** 32+ characters. Encrypts two-step sign-in secrets; without it (in production) that feature is off. */
  ENCRYPTION_KEY: z.string().min(32).optional().or(z.literal('').transform(() => undefined)),
  /** Days a finished game can be replayed. 0 turns replays off. */
  /** Off when a restricted database role runs the app and an owner runs `npm run db:migrate` first. */
  MIGRATE_ON_START: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  REPLAY_DAYS: z.coerce.number().int().min(0).max(365).default(30),
  SESSION_TTL_DAYS: z.coerce.number().int().default(30),
  /** Override the Secure cookie flag. Unset = Secure in production (or with cross-site cookies). */
  COOKIE_SECURE: z.enum(['true', 'false', '1', '0']).optional().transform((v) => (v === undefined ? undefined : v === 'true' || v === '1')),
  /** Set when the web app and API are on different sites (cookies need SameSite=None; Secure). */
  CROSS_SITE_COOKIES: bool,
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  SMTP_URL: z.string().optional(),
  /** New accounts are made only after a 6-digit code sent to the player's email comes back. Needs SMTP_URL. */
  EMAIL_CODES: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  MAIL_FROM: z.string().default('RECESS <no-reply@recess.local>'),
  /** Serve the built web app from this server (single-service deploys). */
  SERVE_WEB_DIST: z.string().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Reconnect grace period for players who drop mid-game. */
  RECONNECT_GRACE_SECONDS: z.coerce.number().int().default(60),
  /** Close a room after this many minutes without anyone doing anything (0 = never). */
  ROOM_IDLE_MINUTES: z.coerce.number().min(0).default(10),
  /** Matches shorter than this earn no coins (anti-farming). */
  COIN_MIN_MATCH_SECONDS: z.coerce.number().int().min(0).default(25),
  /** How long Quick Play looks for a real opponent before offering a bot. */
  BOT_OFFER_SECONDS: z.coerce.number().min(0).default(7),
  /** Sign-in / sign-up attempts per IP per minute (defaults: 10 in production, 200 in development). */
  AUTH_RATE_LIMIT: z.coerce.number().int().optional(),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(overrides: Partial<Record<keyof Config, string>> = {}): Config {
  const env: Record<string, string | undefined> = { ...process.env, ...overrides };
  // On Render, default the public URLs to the service's own onrender.com address.
  const external = env.RENDER_EXTERNAL_URL;
  if (external) {
    env.WEB_ORIGIN ||= external;
    env.API_URL ||= external;
  }
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ')}`);
  }
  const cfg = parsed.data;
  // The embedded database lives on the container's disk, which hosts like Render wipe on
  // every deploy or restart. Refuse to start rather than silently lose everyone's data.
  if (cfg.NODE_ENV === 'production' && cfg.DATABASE_URL.startsWith('pglite:') && env.ALLOW_PGLITE_IN_PRODUCTION !== 'true') {
    throw new Error('DATABASE_URL is not set. Production needs a real PostgreSQL database (for example a free Neon project).');
  }
  return cfg;
}

export const webOrigins = (cfg: Config) => cfg.WEB_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean);
export const googleEnabled = (cfg: Config) => Boolean(cfg.GOOGLE_CLIENT_ID && cfg.GOOGLE_CLIENT_SECRET);
