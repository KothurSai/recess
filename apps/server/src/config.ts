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
  SESSION_TTL_DAYS: z.coerce.number().int().default(30),
  /** Override the Secure cookie flag. Unset = Secure in production (or with cross-site cookies). */
  COOKIE_SECURE: z.enum(['true', 'false', '1', '0']).optional().transform((v) => (v === undefined ? undefined : v === 'true' || v === '1')),
  /** Set when the web app and API are on different sites (cookies need SameSite=None; Secure). */
  CROSS_SITE_COOKIES: bool,
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default('RECESS <no-reply@recess.local>'),
  /** Serve the built web app from this server (single-service deploys). */
  SERVE_WEB_DIST: z.string().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Reconnect grace period for players who drop mid-game. */
  RECONNECT_GRACE_SECONDS: z.coerce.number().int().default(60),
  /** Sign-in / sign-up attempts per IP per minute (defaults: 10 in production, 200 in development). */
  AUTH_RATE_LIMIT: z.coerce.number().int().optional(),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(overrides: Partial<Record<keyof Config, string>> = {}): Config {
  const parsed = schema.safeParse({ ...process.env, ...overrides });
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ')}`);
  }
  return parsed.data;
}

export const webOrigins = (cfg: Config) => cfg.WEB_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean);
export const googleEnabled = (cfg: Config) => Boolean(cfg.GOOGLE_CLIENT_ID && cfg.GOOGLE_CLIENT_SECRET);
