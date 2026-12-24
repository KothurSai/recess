import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import { utcDateKey } from '@recess/shared';
import type { Deps } from '../context.js';
import type { Db } from '../db/client.js';
import { MOD_ACTIONS, coinLedger, moderationActions, notifications, riskFlags, stakes, users, wallets } from '../db/schema.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import type { Realtime } from '../realtime/socket.js';
import { FOREVER, type UserRow } from './users.js';

export type ModAction = (typeof MOD_ACTIONS)[number];
const RANK = { player: 0, moderator: 1, admin: 2 } as const;
export const MAX_MODERATOR_DAYS = 30;

export interface Decision {
  action: ModAction;
  reason: string;
  /** Hours for mute and suspend. */
  hours?: number;
  role?: 'player' | 'moderator' | 'admin';
  reportId?: string;
}

/**
 * Carry out one staff decision: checks who may do what, changes the account, writes the history
 * row and tells the player, together or not at all. Live connections follow afterwards.
 */
export async function decide(deps: Deps, rt: Realtime, staff: UserRow, targetId: string, d: Decision) {
  const { db } = deps;
  if (staff.id === targetId) throw badRequest('You can’t moderate your own account');
  const target = await db.transaction(async (tx) => {
    const [t] = await tx.select().from(users).where(eq(users.id, targetId)).for('update');
    if (!t) throw notFound('Player not found');
    if (RANK[t.role] >= RANK[staff.role]) throw forbidden('You can only moderate accounts below your own role');
    const hours = d.hours ?? 0;
    const until = hours ? new Date(Date.now() + hours * 3600_000) : null;
    const set: Partial<UserRow> = {};
    let told: [string, string] | null = null;
    switch (d.action) {
      case 'warn':
        told = ['A message from the moderators', d.reason];
        break;
      case 'mute':
        if (!until || hours > 24 * MAX_MODERATOR_DAYS) throw badRequest(`Mutes last from 1 hour to ${MAX_MODERATOR_DAYS} days`);
        set.mutedUntil = until;
        told = ['You can’t chat for a while', d.reason];
        break;
      case 'unmute':
        set.mutedUntil = null;
        break;
      case 'suspend':
        if (!until || hours > 24 * MAX_MODERATOR_DAYS) throw badRequest(`Suspensions last from 1 hour to ${MAX_MODERATOR_DAYS} days`);
        Object.assign(set, { suspendedUntil: until, suspendReason: d.reason });
        break;
      case 'ban':
        if (staff.role !== 'admin') throw forbidden('Only an admin can ban for good. Suspend the account and pass it on.');
        Object.assign(set, { suspendedUntil: FOREVER, suspendReason: d.reason });
        break;
      case 'lift':
        Object.assign(set, { suspendedUntil: null, suspendReason: null });
        told = ['Your account is active again', d.reason];
        break;
      case 'rename':
        set.displayName = `Player ${t.id.slice(0, 8)}`;
        told = ['Your display name was reset', `${d.reason} You can pick a new one in Settings.`];
        break;
      case 'clear-bio':
        await tx.execute(sql`update user_profiles set bio = '' where user_id = ${t.id}`);
        told = ['Your bio was cleared', d.reason];
        break;
      case 'role':
        if (staff.role !== 'admin') throw forbidden('Only an admin can change roles');
        if (!d.role || t.isGuest) throw badRequest('Pick a role for a registered player');
        set.role = d.role;
        break;
    }
    if (Object.keys(set).length) await tx.update(users).set(set).where(eq(users.id, t.id));
    await tx.insert(moderationActions).values({
      targetId: t.id,
      moderatorId: staff.id,
      action: d.action,
      reason: d.action === 'role' ? `${d.reason} (now ${d.role})` : d.reason,
      until: d.action === 'ban' ? FOREVER : until,
      reportId: d.reportId ?? null,
    });
    if (told) await tx.insert(notifications).values({ userId: t.id, kind: 'moderation', title: told[0], body: told[1] });
    return { ...t, ...set, told };
  });
  await rt.refreshUser(targetId);
  if (d.action === 'suspend' || d.action === 'ban') {
    rt.rooms.leave(targetId, 'kicked');
    rt.matchmaker.leave(targetId);
    deps.drop({ user: targetId });
  }
  if (target.told) rt.io.to(`user:${targetId}`).emit('notify', { kind: 'info', title: target.told[0], body: target.told[1] });
}

/** Automatic, short and reversible: the only thing the system may do on its own. */
export async function autoMute(db: Db, userId: string, minutes: number, why: string) {
  const until = new Date(Date.now() + minutes * 60_000);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ mutedUntil: until }).where(eq(users.id, userId));
    await tx.insert(moderationActions).values({ targetId: userId, moderatorId: null, action: 'mute', reason: why, until });
  });
  await flag(db, userId, 'chat-spam', why);
  return until;
}

type FlagKind = typeof riskFlags.$inferInsert['kind'];
/** One flag per person, kind and day. */
export const flag = (db: Db, userId: string, kind: FlagKind, detail: string, now = new Date()) =>
  db.insert(riskFlags).values({ userId, kind, detail: detail.slice(0, 300), day: utcDateKey(now) }).onConflictDoNothing().returning({ id: riskFlags.id });

export const LIMITS = { funnelCoins: 300, pairMatches: 40 };
/**
 * Look for coin patterns a person should check. Nothing is taken away automatically:
 *  - winning a lot of stakes from the same one opponent (a second account feeding the first),
 *  - very many games in a day against the same one opponent,
 *  - a wallet that doesn't equal the sum of its ledger (should be impossible; would be our bug or tampering).
 */
export async function sweepEconomy(db: Db, now = new Date()): Promise<number> {
  const since = new Date(now.getTime() - 86400_000);
  let n = 0;
  const add = async (id: string, kind: FlagKind, detail: string) => void (n += (await flag(db, id, kind, detail, now)).length);
  const paid = await db.select().from(stakes).where(and(eq(stakes.status, 'paid'), gt(stakes.settledAt, since)));
  const rounds = new Map<string, typeof paid>();
  for (const r of paid) rounds.set(r.roundKey, [...(rounds.get(r.roundKey) ?? []), r]);
  const net = new Map<string, number>();
  for (const rows of rounds.values()) {
    if (rows.length !== 2) continue;
    for (const [me, other] of [[rows[0]!, rows[1]!], [rows[1]!, rows[0]!]] as const) {
      const k = `${me.userId}|${other.userId}`;
      net.set(k, (net.get(k) ?? 0) + (me.payout ?? 0) - me.amount);
    }
  }
  const names = async (ids: string[]) => new Map((await db.select({ id: users.id, u: users.username }).from(users).where(inArray(users.id, ids))).map((r) => [r.id, r.u]));
  for (const [k, coins] of net) {
    if (coins < LIMITS.funnelCoins) continue;
    const [a, b] = k.split('|') as [string, string];
    await add(a, 'coin-funnel', `Won ${coins} coins in stakes from @${(await names([b])).get(b) ?? 'deleted'} in 24 hours`);
  }
  const pairs = await db.execute(sql`
    select a.user_id as a, b.user_id as b, count(*)::int as n
    from match_players a join match_players b on a.match_id = b.match_id and a.user_id < b.user_id
    join matches m on m.id = a.match_id
    where m.ended_at > ${since.toISOString()}::timestamptz and m.player_count = 2
    group by 1, 2 having count(*) >= ${LIMITS.pairMatches}`);
  for (const r of pairs.rows as { a: string; b: string; n: number }[]) {
    const who = await names([r.a, r.b]);
    await add(r.a, 'match-farming', `${r.n} two-player games with @${who.get(r.b)} in 24 hours`);
    await add(r.b, 'match-farming', `${r.n} two-player games with @${who.get(r.a)} in 24 hours`);
  }
  const off = await db
    .select({ id: wallets.userId, balance: wallets.balance, sum: sql<number>`coalesce(sum(${coinLedger.delta}), 0)::int` })
    .from(wallets)
    .leftJoin(coinLedger, eq(coinLedger.userId, wallets.userId))
    .groupBy(wallets.userId, wallets.balance)
    .having(sql`coalesce(sum(${coinLedger.delta}), 0) <> ${wallets.balance}`);
  for (const r of off) await add(r.id, 'ledger-mismatch', `Wallet says ${r.balance}, ledger adds up to ${r.sum}`);
  return n;
}
