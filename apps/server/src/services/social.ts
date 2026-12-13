import { and, eq, inArray, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { blocks, friendships, userProfiles, users } from '../db/schema.js';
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
