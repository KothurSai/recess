import { and, eq, gt, lt, sql } from 'drizzle-orm';
import { AVATARS, levelFromXp, type PublicUser } from '@recess/shared';
import type { Db } from '../db/client.js';
import { sessions, userProfiles, userSettings, users } from '../db/schema.js';
import { newToken, sha256 } from '../lib/crypto.js';
import { conflict } from '../lib/errors.js';

export type UserRow = typeof users.$inferSelect;
export interface AuthUser extends PublicUser {
  email: string | null;
  hasPassword: boolean;
  googleLinked: boolean;
  role: 'player' | 'moderator' | 'admin';
  twoStep: boolean;
  /** Set while the account is suspended. `permanent` when there is no end date. */
  suspension: { until: string; permanent: boolean; reason: string } | null;
  mutedUntil: string | null;
}
/** "For ever", for bans. */
export const FOREVER = new Date('9999-01-01T00:00:00Z');
export const isSuspended = (u: Pick<UserRow, 'suspendedUntil'>) => !!u.suspendedUntil && u.suspendedUntil.getTime() > Date.now();

export function toPublic(u: Pick<UserRow, 'id' | 'username' | 'displayName' | 'avatar' | 'isGuest'>, xp = 0): PublicUser {
  return { id: u.id, username: u.username, displayName: u.displayName, avatar: u.avatar, isGuest: u.isGuest, level: levelFromXp(xp).level };
}

export const safeAvatar = (a: string | undefined) => (a && (AVATARS as readonly string[]).includes(a) ? a : AVATARS[Math.floor(Math.random() * AVATARS.length)]!);

export async function usernameTaken(db: Db, username: string, exceptId?: string) {
  const rows = await db.select({ id: users.id }).from(users).where(sql`lower(${users.username}) = lower(${username})`).limit(1);
  return rows.length > 0 && rows[0]!.id !== exceptId;
}

export async function emailTaken(db: Db, email: string, exceptId?: string) {
  const rows = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = lower(${email})`).limit(1);
  return rows.length > 0 && rows[0]!.id !== exceptId;
}

/** Derive a free username from a seed, e.g. "Priya S" → "priya_s", "priya_s2"... */
export async function uniqueUsername(db: Db, seed: string): Promise<string> {
  const base = (seed.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'player').slice(0, 14).padEnd(3, '0');
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? base : `${base}${Math.floor(Math.random() * 9000) + 100}`;
    if (!(await usernameTaken(db, candidate))) return candidate;
  }
  return `player_${newToken(4).replace(/[^a-z0-9]/gi, '').slice(0, 8)}`;
}

export interface NewUser {
  username: string;
  displayName: string;
  avatar?: string;
  email?: string | null;
  passwordHash?: string | null;
  googleId?: string | null;
  isGuest?: boolean;
}

export async function createUser(db: Db, input: NewUser): Promise<UserRow> {
  return db.transaction(async (tx) => {
    if (await usernameTaken(tx as unknown as Db, input.username)) throw conflict('That username is taken');
    if (input.email && (await emailTaken(tx as unknown as Db, input.email))) throw conflict('An account with that email already exists');
    const [row] = await tx
      .insert(users)
      .values({
        username: input.username,
        displayName: input.displayName,
        avatar: safeAvatar(input.avatar),
        email: input.email ?? null,
        passwordHash: input.passwordHash ?? null,
        googleId: input.googleId ?? null,
        isGuest: input.isGuest ?? false,
      })
      .returning();
    await tx.insert(userProfiles).values({ userId: row!.id });
    await tx.insert(userSettings).values({ userId: row!.id });
    return row!;
  });
}

export async function getProfileXp(db: Db, userId: string): Promise<number> {
  const [p] = await db.select({ xp: userProfiles.xp }).from(userProfiles).where(eq(userProfiles.userId, userId));
  return p?.xp ?? 0;
}

export async function toAuthUser(db: Db, u: UserRow): Promise<AuthUser> {
  return { ...toPublic(u, await getProfileXp(db, u.id)), email: u.email, hasPassword: !!u.passwordHash, googleLinked: !!u.googleId,
    role: u.role,
    twoStep: !!u.totpEnabledAt,
    suspension: isSuspended(u) ? { until: u.suspendedUntil!.toISOString(), permanent: u.suspendedUntil!.getTime() >= FOREVER.getTime(), reason: u.suspendReason ?? '' } : null,
    mutedUntil: u.mutedUntil && u.mutedUntil.getTime() > Date.now() ? u.mutedUntil.toISOString() : null,
  };
}

// ── Sessions ────────────────────────────────────────────────────────────────

export async function createSession(db: Db, userId: string, ttlDays: number, userAgent?: string): Promise<string> {
  const token = newToken();
  await db.insert(sessions).values({
    id: sha256(token),
    userId,
    expiresAt: new Date(Date.now() + ttlDays * 86400_000),
    userAgent: userAgent?.slice(0, 200) ?? null,
  });
  return token;
}

export const userForSession = async (db: Db, token: string | undefined) => (await sessionFor(db, token))?.user ?? null;

const SEEN_EVERY_MS = 10 * 60_000;
export async function sessionFor(db: Db, token: string | undefined): Promise<{ user: UserRow; sessionId: string } | null> {
  if (!token || token.length > 100) return null;
  const rows = await db
    .select({ user: users, id: sessions.id, seen: sessions.lastSeenAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sha256(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const r = rows[0];
  if (!r) return null;
  if (Date.now() - r.seen.getTime() > SEEN_EVERY_MS) await db.update(sessions).set({ lastSeenAt: new Date() }).where(eq(sessions.id, r.id));
  return { user: r.user, sessionId: r.id };
}

export async function deleteSession(db: Db, token: string | undefined) {
  if (token) await db.delete(sessions).where(eq(sessions.id, sha256(token)));
}

export async function touchUser(db: Db, userId: string) {
  await db.update(users).set({ lastSeenAt: new Date() }).where(eq(users.id, userId));
}

/** Housekeeping: expired sessions and stale guests (no activity for 14 days). */
export async function cleanup(db: Db) {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.delete(users).where(and(eq(users.isGuest, true), lt(users.lastSeenAt, new Date(Date.now() - 14 * 86400_000))));
}
