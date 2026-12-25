import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, lt, ne } from 'drizzle-orm';
import type { Config } from '../config.js';
import type { Deps } from '../context.js';
import type { Db } from '../db/client.js';
import { passwordResets, recoveryCodes, sessions, users } from '../db/schema.js';
import { newToken, sha256 } from '../lib/crypto.js';
import { HttpError } from '../lib/errors.js';
import type { UserRow } from './users.js';

// ── Authenticator codes (RFC 6238: SHA-1, 6 digits, 30 seconds) ─────────────
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(buf: Buffer): string {
  let bits = '';
  for (const b of buf) bits += b.toString(2).padStart(8, '0');
  return (bits.match(/.{1,5}/g) ?? []).map((x) => B32[parseInt(x.padEnd(5, '0'), 2)]).join('');
}
function unbase32(s: string): Buffer {
  const bits = [...s].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((x) => parseInt(x, 2)));
}
export function totpAt(secret: string, step: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', unbase32(secret)).update(msg).digest();
  const o = h[h.length - 1]! & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
export const stepNow = (now = Date.now()) => Math.floor(now / 30_000);
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** The matching time step (one step of clock drift allowed), or null. */
export function totpStep(secret: string, code: string, after: number, now = Date.now()): number | null {
  const t = stepNow(now);
  for (const s of [t, t - 1, t + 1]) if (s > after && same(totpAt(secret, s), code)) return s;
  return null;
}

// ── Secret encryption (AES-256-GCM) ─────────────────────────────────────────
function key(cfg: Config): Buffer | null {
  if (cfg.ENCRYPTION_KEY) return createHash('sha256').update(cfg.ENCRYPTION_KEY).digest();
  // Local development and tests only; production without a key simply doesn't offer the feature.
  return cfg.NODE_ENV === 'production' ? null : createHash('sha256').update(`development-only:${cfg.DATABASE_URL}`).digest();
}
export const twoStepAvailable = (cfg: Config) => key(cfg) !== null;
export function seal(cfg: Config, text: string): string {
  const k = key(cfg);
  if (!k) throw new HttpError(503, 'Two-step sign-in isn’t set up on this server');
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString('base64url')).join('.');
}
export function unseal(cfg: Config, sealed: string): string {
  const k = key(cfg);
  if (!k) throw new HttpError(503, 'Two-step sign-in isn’t set up on this server');
  const [iv, tag, body] = sealed.split('.').map((x) => Buffer.from(x, 'base64url'));
  const d = createDecipheriv('aes-256-gcm', k, iv!);
  d.setAuthTag(tag!);
  return Buffer.concat([d.update(body!), d.final()]).toString('utf8');
}

// ── Checking a code ─────────────────────────────────────────────────────────
const RECOVERY_COUNT = 8;
const cleanCode = (c: string) => c.toLowerCase().replace(/[^a-z0-9]/g, '');
export async function newRecoveryCodes(db: Pick<Db, 'insert' | 'delete'>, userId: string): Promise<string[]> {
  const codes = Array.from({ length: RECOVERY_COUNT }, () => base32(randomBytes(7)).slice(0, 10).toLowerCase());
  await db.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
  await db.insert(recoveryCodes).values(codes.map((c) => ({ userId, codeHash: sha256(c) })));
  return codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`);
}
/** Accept an authenticator code (once per time step) or a recovery code (once ever). */
export async function checkSecondStep(deps: Pick<Deps, 'db' | 'cfg'>, u: UserRow, code: string): Promise<boolean> {
  const { db, cfg } = deps;
  if (!u.totpSecret) return false;
  const c = cleanCode(code);
  if (/^\d{6}$/.test(c)) {
    const step = totpStep(unseal(cfg, u.totpSecret), c, u.totpLastStep);
    if (step === null) return false;
    // Two requests with the same code: only the first one moves the counter.
    const won = await db.update(users).set({ totpLastStep: step }).where(and(eq(users.id, u.id), lt(users.totpLastStep, step))).returning({ id: users.id });
    return won.length === 1;
  }
  if (c.length !== 10) return false;
  const used = await db.delete(recoveryCodes).where(and(eq(recoveryCodes.userId, u.id), eq(recoveryCodes.codeHash, sha256(c)))).returning({ h: recoveryCodes.codeHash });
  return used.length === 1;
}

// ── Throttles that follow the account, not the address ──────────────────────
const FAIL_WINDOW = 15 * 60;
const FAIL_MAX = 15;
const failKey = (kind: string, who: string) => `fail:${kind}:${sha256(who.trim().toLowerCase())}`;
export async function assertNotLocked(deps: Pick<Deps, 'store'>, kind: string, who: string) {
  if (Number((await deps.store.get(failKey(kind, who))) ?? 0) >= FAIL_MAX)
    throw new HttpError(429, 'Too many wrong attempts for this account. Wait 15 minutes, or reset your password.');
}
export const recordFailure = (deps: Pick<Deps, 'store'>, kind: string, who: string) => deps.store.incr(failKey(kind, who), FAIL_WINDOW);
export const clearFailures = (deps: Pick<Deps, 'store'>, kind: string, who: string) => deps.store.del(failKey(kind, who));

/** Half-finished sign-ins waiting for the second step. Lives 5 minutes, allows 5 tries. */
export async function openTicket(deps: Pick<Deps, 'store'>, userId: string): Promise<string> {
  const t = newToken();
  await deps.store.set(`mfa:${sha256(t)}`, userId, 300);
  return t;
}
export async function ticketUser(deps: Pick<Deps, 'store'>, ticket: string | undefined): Promise<string | null> {
  if (!ticket || ticket.length > 100) return null;
  const k = `mfa:${sha256(ticket)}`;
  const id = await deps.store.get(k);
  if (id && (await deps.store.incr(`${k}:tries`, 300)) > 5) {
    await deps.store.del(k);
    return null;
  }
  return id;
}
export const closeTicket = (deps: Pick<Deps, 'store'>, ticket: string) => deps.store.del(`mfa:${sha256(ticket)}`);

// ── Sessions ────────────────────────────────────────────────────────────────
/** End sessions; returns their ids so live connections can be closed too. */
export async function endSessions(db: Db, userId: string, opts: { keep?: string; only?: string } = {}): Promise<string[]> {
  const rows = await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), opts.keep ? ne(sessions.id, opts.keep) : undefined, opts.only ? eq(sessions.id, opts.only) : undefined))
    .returning({ id: sessions.id });
  return rows.map((r) => r.id);
}
export const dropResetLinks = (db: Pick<Db, 'delete'>, userId: string) => db.delete(passwordResets).where(eq(passwordResets.userId, userId));

/** "Chrome on Android" from a user-agent string. Good enough to recognise your own phone. */
export function deviceParts(ua: string | null): { app: string; os: string } | null {
  if (!ua) return null;
  const app = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Browser';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone or iPad' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'unknown system';
  return { app, os };
}
export function deviceName(ua: string | null): string {
  const d = deviceParts(ua);
  return d ? `${d.app} on ${d.os}` : 'Unknown device';
}
