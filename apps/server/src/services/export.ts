import { desc, eq, or } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { appeals, blocks, bugReports, coinLedger, friendships, gameStatistics, inventory, matchPlayers, matches, moderationActions, notifications, reports, sessions, userAchievements, userProfiles, userSettings, users, wallets } from '../db/schema.js';
import { deviceName } from './security.js';
import type { UserRow } from './users.js';

/** Everything we hold about one person, in plain words, without anyone else's private details or any secret. */
export async function exportAccount(db: Db, me: UserRow) {
  const mine = <T extends { userId: unknown }>(t: T) => eq(t.userId as never, me.id);
  const names = new Map((await db.select({ id: users.id, u: users.username }).from(friendships).innerJoin(users, or(eq(users.id, friendships.userA), eq(users.id, friendships.userB))).where(or(eq(friendships.userA, me.id), eq(friendships.userB, me.id)))).map((r) => [r.id, r.u]));
  names.delete(me.id);
  const [profile] = await db.select().from(userProfiles).where(mine(userProfiles));
  const [settings] = await db.select().from(userSettings).where(mine(userSettings));
  const [wallet] = await db.select().from(wallets).where(mine(wallets));
  const drop = <T extends object>(o: T | undefined) => {
    if (!o) return null;
    const { userId: _u, ...rest } = o as T & { userId?: string };
    return rest;
  };
  return {
    exportedAt: new Date().toISOString(),
    account: { id: me.id, username: me.username, displayName: me.displayName, email: me.email, guest: me.isGuest, avatar: me.avatar, googleLinked: !!me.googleId, passwordSet: !!me.passwordHash, twoStepSignIn: !!me.totpEnabledAt, createdAt: me.createdAt, lastSeenAt: me.lastSeenAt, suspendedUntil: me.suspendedUntil, suspendReason: me.suspendReason, mutedUntil: me.mutedUntil },
    profile: drop(profile),
    settings: drop(settings),
    devices: (await db.select().from(sessions).where(mine(sessions))).map((s) => ({ device: deviceName(s.userAgent), signedInAt: s.createdAt, lastSeenAt: s.lastSeenAt })),
    friends: [...names.values()],
    blocked: (await db.select({ u: users.username }).from(blocks).innerJoin(users, eq(users.id, blocks.blockedId)).where(eq(blocks.blockerId, me.id))).map((r) => r.u),
    games: (await db.select().from(gameStatistics).where(mine(gameStatistics))).map(drop),
    achievements: (await db.select().from(userAchievements).where(mine(userAchievements))).map(drop),
    matches: (await db.select({ game: matches.gameId, endedAt: matches.endedAt, summary: matches.summary, result: matchPlayers.result, score: matchPlayers.score }).from(matchPlayers).innerJoin(matches, eq(matches.id, matchPlayers.matchId)).where(eq(matchPlayers.userId, me.id)).orderBy(desc(matches.endedAt)).limit(5000)),
    wallet: drop(wallet),
    coinHistory: (await db.select({ at: coinLedger.createdAt, delta: coinLedger.delta, balanceAfter: coinLedger.balanceAfter, reason: coinLedger.reason, detail: coinLedger.detail }).from(coinLedger).where(mine(coinLedger)).orderBy(desc(coinLedger.createdAt)).limit(5000)),
    items: (await db.select().from(inventory).where(mine(inventory))).map(drop),
    notifications: (await db.select({ title: notifications.title, body: notifications.body, at: notifications.createdAt }).from(notifications).where(mine(notifications))),
    reportsYouSent: (await db.select({ reason: reports.reason, details: reports.details, status: reports.status, at: reports.createdAt }).from(reports).where(eq(reports.reporterId, me.id))),
    bugsYouReported: (await db.select({ message: bugReports.message, context: bugReports.context, at: bugReports.createdAt }).from(bugReports).where(eq(bugReports.userId, me.id))),
    moderationOfYourAccount: (await db.select({ action: moderationActions.action, reason: moderationActions.reason, until: moderationActions.until, at: moderationActions.createdAt }).from(moderationActions).where(eq(moderationActions.targetId, me.id))),
    appeals: (await db.select({ message: appeals.message, status: appeals.status, response: appeals.response, at: appeals.createdAt }).from(appeals).where(mine(appeals))),
  };
}
