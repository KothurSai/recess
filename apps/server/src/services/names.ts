import { and, eq, lt, ne, sql } from 'drizzle-orm';
import { BOT_PERSONAS } from '@recess/shared';
import type { Db } from '../db/client.js';
import { nameKeySql, users } from '../db/schema.js';
import { HttpError } from '../lib/errors.js';

/** The same rule as the database index: letters and digits only, lower case. */
export const nameKey = (s: string) => s.normalize('NFKC').replace(/[\s_.'-]+/g, '').toLowerCase();
export const cleanName = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();

const RESERVED = new Set([...BOT_PERSONAS.map((p) => nameKey(p.name)), 'recess', 'admin', 'administrator', 'moderator', 'mod', 'system', 'support', 'official', 'bot', 'deleted']);
const STALE_GUEST_MS = 2 * 86400_000;

/** Who holds this name? `null` = free. Another member's @username counts as taken too. */
async function holder(db: Db, name: string, exceptId?: string) {
  const key = nameKey(name);
  const rows = await db
    .select({ id: users.id, isGuest: users.isGuest, seen: users.lastSeenAt, shown: sql<boolean>`${nameKeySql(users.displayName)} = lower(${key})` })
    .from(users)
    .where(and(sql`(${nameKeySql(users.displayName)} = lower(${key}) or (${users.isGuest} = false and ${nameKeySql(users.username)} = lower(${key})))`, exceptId ? ne(users.id, exceptId) : undefined))
    .limit(2);
  return rows[0] ?? null;
}

const stale = (h: { isGuest: boolean; seen: Date }) => h.isGuest && h.seen.getTime() < Date.now() - STALE_GUEST_MS;

export async function nameFree(db: Db, name: string, exceptId?: string): Promise<boolean> {
  if (!nameKey(name) || RESERVED.has(nameKey(name))) return false;
  const h = await holder(db, name, exceptId);
  return !h || stale(h);
}

/** Free alternatives close to what the player typed. */
export async function suggestNames(db: Db, name: string, n = 3): Promise<string[]> {
  const base = cleanName(name).slice(0, 15).trim() || 'Player';
  const num = () => String(Math.floor(Math.random() * 90) + 10);
  const ideas = [`${base} ${num()}`, `Captain ${base}`, `${base} XI`, `${base} ${num()}`, `Super ${base}`, `${base} Jr`, `${base} ${num()}${num()}`, `${base} ${num()}${num()}`, `${base} ${num()}${num()}`];
  const out: string[] = [];
  for (const idea of ideas) {
    if (out.length >= n) break;
    if (idea.length <= 24 && !out.includes(idea) && (await nameFree(db, idea))) out.push(idea);
  }
  return out;
}

/** 409 with ready-to-use alternatives. */
export async function nameTaken(db: Db, name: string) {
  const suggestions = await suggestNames(db, name);
  return Object.assign(new HttpError(409, `“${cleanName(name)}” is taken${suggestions[0] ? ` — how about “${suggestions[0]}”?` : ''}`), { suggestions });
}

/** Make sure a name can be used, moving a long-gone guest out of the way if one was sitting on it. */
export async function claimName(db: Db, name: string, exceptId?: string): Promise<void> {
  if (!nameKey(name) || RESERVED.has(nameKey(name))) throw await nameTaken(db, name);
  const h = await holder(db, name, exceptId);
  if (!h) return;
  if (!stale(h)) throw await nameTaken(db, name);
  await db
    .update(users)
    .set({ displayName: `Guest ${h.id.slice(0, 8)}` })
    .where(and(eq(users.id, h.id), eq(users.isGuest, true), lt(users.lastSeenAt, new Date(Date.now() - STALE_GUEST_MS))));
}

/** First free version of a name we chose for someone (Google sign-in). */
export async function uniqueDisplayName(db: Db, name: string): Promise<string> {
  const clean = cleanName(name).replace(/[^\p{L}\p{N} _.'-]+/gu, '').slice(0, 24).trim() || 'Player';
  if (await nameFree(db, clean)) return clean;
  return (await suggestNames(db, clean, 1))[0] ?? `Player ${Math.random().toString(36).slice(2, 8)}`;
}

/** Two people picking the same free name at the same instant: the database decides. */
export const isNameClash = (e: unknown) => {
  const x = e as { constraint?: string; cause?: { constraint?: string }; message?: string };
  return x?.constraint === 'users_display_name_key_idx' || x?.cause?.constraint === 'users_display_name_key_idx' || /users_display_name_key_idx/.test(`${x?.message ?? ''}${(x?.cause as Error | undefined)?.message ?? ''}`);
};
