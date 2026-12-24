import { and, eq, gt, inArray, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Db } from '../db/client.js';
import { blocks, friendships, matchPlayers, matches, userProfiles, users } from '../db/schema.js';
import { toPublic } from './users.js';

export const pair = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);

export async function areFriends(db: Db, a: string, b: string): Promise<boolean> {
  const [x, y] = pair(a, b);
  const rows = await db.select({ a: friendships.userA }).from(friendships).where(and(eq(friendships.userA, x), eq(friendships.userB, y))).limit(1);
  return rows.length > 0;
}

export async function friendIds(db: Db, userId: string): Promise<string[]> {
  const rows = await db
    .select({ a: friendships.userA, b: friendships.userB })
    .from(friendships)
    .where(or(eq(friendships.userA, userId), eq(friendships.userB, userId)));
  return rows.map((r) => (r.a === userId ? r.b : r.a));
}

export async function friendsWithProfiles(db: Db, userId: string) {
  const ids = await friendIds(db, userId);
  if (!ids.length) return [];
  const rows = await db
    .select({ u: users, xp: userProfiles.xp })
    .from(users)
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(inArray(users.id, ids));
  return rows.map((r) => toPublic(r.u, r.xp ?? 0));
}

/** True if `userId` and any of `others` have blocked each other (either direction). */
export async function isBlockedBetween(db: Db, userId: string, others: string[]): Promise<boolean> {
  if (!others.length) return false;
  const rows = await db
    .select({ x: blocks.blockerId })
    .from(blocks)
    .where(
      or(
        and(eq(blocks.blockerId, userId), inArray(blocks.blockedId, others)),
        and(eq(blocks.blockedId, userId), inArray(blocks.blockerId, others)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function removeFriendship(db: Db, a: string, b: string) {
  const [x, y] = pair(a, b);
  await db.delete(friendships).where(and(eq(friendships.userA, x), eq(friendships.userB, y)));
}

export async function addFriendship(db: Db, a: string, b: string) {
  const [x, y] = pair(a, b);
  await db.insert(friendships).values({ userA: x, userB: y }).onConflictDoNothing();
}

export const countSql = sql<number>`count(*)::int`;

/**
 * Days in a row each friend and this player have finished a game together, up to today (or
 * yesterday, so a streak isn't shown as lost before today's game). Worked out from match history.
 */
export async function friendStreaks(db: Db, userId: string, friends: string[], now = new Date()): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!friends.length) return out;
  const mine = alias(matchPlayers, 'mine');
  const day = sql<string>`to_char(${matches.endedAt} at time zone 'UTC', 'YYYY-MM-DD')`;
  const rows = await db
    .selectDistinct({ friend: matchPlayers.userId, day })
    .from(mine)
    .innerJoin(matches, eq(matches.id, mine.matchId))
    .innerJoin(matchPlayers, and(eq(matchPlayers.matchId, mine.matchId), inArray(matchPlayers.userId, friends)))
    .where(and(eq(mine.userId, userId), gt(matches.endedAt, new Date(now.getTime() - 120 * 86_400_000))));
  const today = Math.floor(now.getTime() / 86_400_000);
  for (const f of friends) {
    const days = new Set(rows.filter((r) => r.friend === f).map((r) => Math.floor(Date.parse(`${r.day}T00:00:00Z`) / 86_400_000)));
    let d = days.has(today) ? today : today - 1;
    let n = 0;
    while (days.has(d--)) n++;
    if (n) out.set(f, n);
  }
  return out;
}
