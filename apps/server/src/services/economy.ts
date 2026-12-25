import { and, asc, desc, eq, gte, inArray, like, lt, notLike, sql } from 'drizzle-orm';
import {
  COINS,
  cleanCosmetics,
  dailyRewardFor,
  PACKET,
  PUBLIC_WIN_CAP,
  SHOP_ITEMS,
  chakriId,
  dealsFor,
  drawChakri,
  parseChakri,
  priceToday,
  featuredGameFor,
  listGameMeta,
  shopItem,
  splitPot,
  SICK_NOTE_EVERY,
  streakToday,
  utcDateKey,
  type CoinReason,
  type Cosmetics,
  type ItemSlot,
  type LedgerEntry,
  type WalletInfo,
} from '@recess/shared';
import type { Db } from '../db/client.js';
import { coinLedger, gameStatistics, inventory, notifications, stakes, users, wallets } from '../db/schema.js';
import { HttpError } from '../lib/errors.js';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type DbOrTx = Db | Tx;

export class CoinError extends Error {}

/** Marks the escrow key of a game played in a public room. */
export const PUBLIC_ROUND = 'public:';

/** Admins can use everything in the shop without buying it. Nothing is written to their inventory. */
async function hasEverything(db: DbOrTx, userId: string) {
  const [u] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  return u?.role === 'admin';
}

export const featuredGame = (now = new Date()) => featuredGameFor(utcDateKey(now), listGameMeta().map((g) => g.id));

/**
 * Lock (and create on first use) a user's wallet inside a transaction.
 * New wallets start with a welcome balance, recorded in the ledger.
 */
export async function lockWallet(tx: Tx, userId: string) {
  const inserted = await tx
    .insert(wallets)
    .values({ userId, balance: COINS.startingBalance, lifetimeEarned: COINS.startingBalance })
    .onConflictDoNothing()
    .returning({ userId: wallets.userId });
  if (inserted.length) {
    await tx.insert(coinLedger).values({ userId, delta: COINS.startingBalance, balanceAfter: COINS.startingBalance, reason: 'starting', detail: 'Welcome to RECESS!', ref: 'welcome' });
  }
  const [w] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).for('update');
  return w!;
}

/**
 * Move coins for one user. Positive = credit, negative = debit (fails if it would go below
 * zero). With `ref`, a second call with the same (reason, ref) is a no-op returning null.
 * `earned` counts the credit towards lifetime earnings.
 */
export async function moveCoins(
  tx: Tx,
  userId: string,
  delta: number,
  reason: CoinReason,
  detail: string,
  opts: { ref?: string; earned?: boolean } = {},
): Promise<number | null> {
  if (!Number.isInteger(delta) || delta === 0) return null;
  const w = await lockWallet(tx, userId);
  if (w.balance + delta < 0) throw new CoinError(`Not enough coins — you have ${w.balance}`);
  if (opts.ref) {
    const dup = await tx
      .insert(coinLedger)
      .values({ userId, delta, balanceAfter: w.balance + delta, reason, detail: detail.slice(0, 120), ref: opts.ref })
      .onConflictDoNothing()
      .returning({ id: coinLedger.id });
    if (!dup.length) return null;
  } else {
    await tx.insert(coinLedger).values({ userId, delta, balanceAfter: w.balance + delta, reason, detail: detail.slice(0, 120) });
  }
  const balance = w.balance + delta;
  await tx
    .update(wallets)
    .set({ balance, ...(opts.earned && delta > 0 ? { lifetimeEarned: w.lifetimeEarned + delta } : {}) })
    .where(eq(wallets.userId, userId));
  return balance;
}

async function isGuest(db: DbOrTx, userId: string) {
  const [u] = await db.select({ isGuest: users.isGuest }).from(users).where(eq(users.id, userId));
  return !u || u.isGuest;
}

export async function walletInfo(db: Db, userId: string, now = new Date()): Promise<WalletInfo> {
  const today = utcDateKey(now);
  return db.transaction(async (tx) => {
    const w = await lockWallet(tx, userId);
    const owned = await tx.select({ id: inventory.itemId }).from(inventory).where(eq(inventory.userId, userId)).orderBy(asc(inventory.acquiredAt));
    const mastery = await tx.select({ gameId: gameStatistics.gameId, points: gameStatistics.mastery }).from(gameStatistics).where(eq(gameStatistics.userId, userId));
    const { streak, note } = streakToday(w.loginStreak, w.lastClaimDay, w.sickDay, today);
    const rest = w.sickDay ? (Date.parse(today) - Date.parse(w.sickDay)) / 86_400_000 : Infinity;
    return {
      balance: w.balance,
      lifetimeEarned: w.lifetimeEarned,
      earnedToday: w.dayKey === today ? w.earnedToday : 0,
      dailyCap: COINS.dailyMatchCap,
      loginStreak: streak,
      claimableDay: w.lastClaimDay === today ? null : (streak % 7) + 1,
      owned: (await hasEverything(tx, userId)) ? [...new Set([...owned.map((o) => o.id), ...SHOP_ITEMS.map((i) => i.id)])] : owned.map((o) => o.id),
      equipped: cleanCosmetics(w.equipped),
      featuredGame: featuredGame(now),
      firstWinAvailable: w.firstWinDay !== today,
      mastery: Object.fromEntries(mastery.map((m) => [m.gameId, m.points])),
      deals: dealsFor(today),
      crunches: w.crunches,
      packets: w.packets,
      sickNote: note ? 'covering' : rest > SICK_NOTE_EVERY ? 'ready' : 'used',
    };
  });
}

export async function claimDaily(db: Db, userId: string, now = new Date()) {
  if (await isGuest(db, userId)) throw new HttpError(403, 'Create a free account to collect daily coins');
  const today = utcDateKey(now);
  return db.transaction(async (tx) => {
    const w = await lockWallet(tx, userId);
    if (w.lastClaimDay === today) throw new HttpError(409, 'You already collected today’s coins — come back tomorrow');
    const kept = streakToday(w.loginStreak, w.lastClaimDay, w.sickDay, today);
    const streak = kept.streak + 1;
    const day = ((streak - 1) % 7) + 1;
    const amount = dailyRewardFor(day);
    await tx.update(wallets).set({ loginStreak: streak, lastClaimDay: today, ...(kept.note ? { sickDay: utcDateKey(new Date(Date.parse(today) - 86_400_000)) } : {}) }).where(eq(wallets.userId, userId));
    // Day 3 and day 7 come with a packet.
    const packet = day === 3 || day === 7;
    if (packet) await tx.update(wallets).set({ packets: w.packets + 1 }).where(eq(wallets.userId, userId));
    const balance = await moveCoins(tx, userId, amount, 'daily', `Day ${day} reward`, { ref: today, earned: true });
    return { amount, day, streak, packet, sickNote: kept.note, balance: balance ?? w.balance };
  });
}

/** Give an item for free (mastery rewards). False if they already had it. */
export async function grantItem(tx: Tx, userId: string, itemId: string): Promise<boolean> {
  const rows = await tx.insert(inventory).values({ userId, itemId }).onConflictDoNothing().returning({ id: inventory.itemId });
  return rows.length > 0;
}

/** A finished game adds crunches; a full packet goes on the pile. */
export async function addCrunches(tx: Tx, userId: string, gained: number) {
  const w = await lockWallet(tx, userId);
  const sum = w.crunches + gained;
  const next = { crunches: sum % PACKET.size, packets: w.packets + Math.floor(sum / PACKET.size) };
  await tx.update(wallets).set(next).where(eq(wallets.userId, userId));
  return { gained, ...next };
}

/** Tear open one packet: always a chakri the player doesn't have, or coins once they have them all. */
export async function openPacket(db: Db, userId: string, rnd: () => number) {
  if (await isGuest(db, userId)) throw new HttpError(403, 'Create a free account to collect chakris');
  return db.transaction(async (tx) => {
    const w = await lockWallet(tx, userId);
    if (w.packets < 1) throw new HttpError(409, 'No packets left. Play a few games to fill the next one.');
    await tx.update(wallets).set({ packets: w.packets - 1 }).where(eq(wallets.userId, userId));
    const owned = new Set((await tx.select({ id: inventory.itemId }).from(inventory).where(eq(inventory.userId, userId))).map((r) => r.id));
    const played = await tx.select({ g: gameStatistics.gameId }).from(gameStatistics).where(eq(gameStatistics.userId, userId));
    const chakri = drawChakri(owned, listGameMeta().map((g) => g.id), new Set(played.map((p) => p.g)), rnd);
    if (!chakri) {
      await moveCoins(tx, userId, PACKET.allFoundCoins, 'chakri', 'Packet (you have every chakri)', { earned: true });
      return { chakri: null, coins: PACKET.allFoundCoins, setComplete: false, found: 128 };
    }
    await tx.insert(inventory).values({ userId, itemId: chakri });
    owned.add(chakri);
    const { game } = parseChakri(chakri)!;
    const setComplete = [1, 2, 3, 4].every((n) => owned.has(chakriId(game, n)));
    if (setComplete) await moveCoins(tx, userId, PACKET.setBonus, 'chakri', 'Full set of chakris', { ref: game, earned: true });
    return { chakri, coins: setComplete ? PACKET.setBonus : 0, setComplete, found: [...owned].filter((id) => parseChakri(id)).length };
  });
}

export async function buyItem(db: Db, userId: string, itemId: string) {
  const item = shopItem(itemId);
  if (!item) throw new HttpError(404, 'That item isn’t in the shop');
  if (item.mastery) throw new HttpError(403, 'This one can’t be bought. You earn it by playing the game.');
  if (await isGuest(db, userId)) throw new HttpError(403, 'Create a free account to use the shop');
  return db.transaction(async (tx) => {
    await lockWallet(tx, userId);
    const [have] = await tx.select().from(inventory).where(and(eq(inventory.userId, userId), eq(inventory.itemId, itemId)));
    if (have || (await hasEverything(tx, userId))) throw new HttpError(409, 'You already own that');
    let balance: number | null;
    try {
      balance = await moveCoins(tx, userId, -priceToday(item, dealsFor(utcDateKey())), 'purchase', item.name);
    } catch (e) {
      if (e instanceof CoinError) throw new HttpError(400, e.message);
      throw e;
    }
    await tx.insert(inventory).values({ userId, itemId });
    const [{ n }] = (await tx.select({ n: sql<number>`count(*)::int` }).from(inventory).where(and(eq(inventory.userId, userId), notLike(inventory.itemId, 'chakri-%')))) as [{ n: number }];
    return { balance: balance!, owned: n };
  });
}

/** Equip an owned item (or null to unequip). Avatars write to the user record. */
export async function equipItem(db: Db, userId: string, slot: ItemSlot, itemId: string | null, game?: string): Promise<{ equipped: Cosmetics; avatar?: string }> {
  return db.transaction(async (tx) => {
    const w = await lockWallet(tx, userId);
    if (itemId !== null) {
      const item = shopItem(itemId);
      if (!item || item.slot !== slot) throw new HttpError(400, 'That item doesn’t go there');
      const [have] = await tx.select().from(inventory).where(and(eq(inventory.userId, userId), eq(inventory.itemId, itemId)));
      if (!have && !(await hasEverything(tx, userId))) throw new HttpError(403, item.mastery ? 'You earn this one by playing the game' : 'Buy it in the shop first');
    }
    if (slot === 'avatar') {
      if (!itemId) throw new HttpError(400, 'Pick a free avatar in your settings instead');
      await tx.update(users).set({ avatar: itemId }).where(eq(users.id, userId));
      return { equipped: cleanCosmetics(w.equipped), avatar: itemId };
    }
    const cur = cleanCosmetics(w.equipped);
    let next: unknown;
    if (slot === 'gear') {
      const g = shopItem(itemId)?.game ?? game;
      if (!g) throw new HttpError(400, 'Which game?');
      const gear: Record<string, string> = { ...cur.gear };
      if (itemId) gear[g] = itemId;
      else delete gear[g];
      next = { ...cur, gear };
    } else next = { ...cur, [slot]: itemId ?? undefined };
    const equipped = cleanCosmetics(next);
    await tx.update(wallets).set({ equipped }).where(eq(wallets.userId, userId));
    return { equipped };
  });
}

export async function ownsItem(db: DbOrTx, userId: string, itemId: string) {
  const [row] = await db.select().from(inventory).where(and(eq(inventory.userId, userId), eq(inventory.itemId, itemId)));
  return !!row || (!!shopItem(itemId) && (await hasEverything(db, userId)));
}

export async function cosmeticsFor(db: Db, userId: string): Promise<Cosmetics> {
  const [w] = await db.select({ equipped: wallets.equipped }).from(wallets).where(eq(wallets.userId, userId));
  return cleanCosmetics(w?.equipped);
}

export async function ledger(db: Db, userId: string, before?: string, limit = 30): Promise<LedgerEntry[]> {
  const rows = await db
    .select()
    .from(coinLedger)
    .where(and(eq(coinLedger.userId, userId), before ? lt(coinLedger.createdAt, new Date(before)) : undefined))
    .orderBy(desc(coinLedger.createdAt))
    .limit(Math.min(limit, 100));
  return rows.map((r) => ({ id: r.id, delta: r.delta, balanceAfter: r.balanceAfter, reason: r.reason, detail: r.detail, at: r.createdAt.toISOString() }));
}

// ── Match earnings (called inside the match-recording transaction) ─────────

/** Credit match coins, applying the daily cap. Returns what was actually paid and whether the cap bit. */
export async function payMatchCoins(tx: Tx, userId: string, amount: number, detail: string, today: string) {
  const w = await lockWallet(tx, userId);
  const earned = w.dayKey === today ? w.earnedToday : 0;
  const pay = Math.max(0, Math.min(amount, COINS.dailyMatchCap - earned));
  await tx.update(wallets).set({ dayKey: today, earnedToday: earned + pay }).where(eq(wallets.userId, userId));
  if (pay > 0) await moveCoins(tx, userId, pay, 'match', detail, { earned: true });
  return { paid: pay, capped: pay < amount };
}

/** First win of the (UTC) day bonus. Returns coins paid (0 if already taken today). */
export async function payFirstWin(tx: Tx, userId: string, today: string) {
  const w = await lockWallet(tx, userId);
  if (w.firstWinDay === today) return 0;
  await tx.update(wallets).set({ firstWinDay: today }).where(eq(wallets.userId, userId));
  await moveCoins(tx, userId, COINS.firstWinOfDay, 'first-win', 'First win of the day', { ref: today, earned: true });
  return COINS.firstWinOfDay;
}

export async function balanceOf(tx: DbOrTx, userId: string) {
  const [w] = await tx.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, userId));
  return w?.balance ?? 0;
}

// ── Friendly stakes ──────────────────────────────────────────────────────────

/**
 * Take the same stake from every player into escrow, atomically. Fails (taking nothing)
 * if anyone is a guest or can't afford it.
 */
export async function holdStakes(db: Db, roundKey: string, roomCode: string, gameId: string, userIds: string[], amount: number, names: Record<string, string>) {
  await db.transaction(async (tx) => {
    const rows = await tx.select({ id: users.id, isGuest: users.isGuest }).from(users).where(inArray(users.id, userIds));
    const guests = userIds.filter((id) => rows.find((r) => r.id === id)?.isGuest !== false);
    if (guests.length) throw new CoinError(`Coin games are for registered players — ${guests.map((g) => names[g] ?? 'a guest').join(', ')} needs an account`);
    // Lock wallets in a fixed order so two rooms can't deadlock.
    for (const id of [...userIds].sort()) {
      const w = await lockWallet(tx, id);
      if (w.balance < amount) throw new CoinError(`${names[id] ?? 'Someone'} doesn’t have ${amount} coins (has ${w.balance})`);
    }
    if (roundKey.startsWith(PUBLIC_ROUND)) {
      const today = new Date(`${utcDateKey()}T00:00:00Z`);
      const won = await tx
        .select({ id: stakes.userId, coins: sql<number>`sum(${stakes.payout} - ${stakes.amount})::int` })
        .from(stakes)
        .where(and(inArray(stakes.userId, userIds), eq(stakes.status, 'paid'), like(stakes.roundKey, `${PUBLIC_ROUND}%`), gte(stakes.settledAt, today)))
        .groupBy(stakes.userId);
      const full = won.find((w) => w.coins >= PUBLIC_WIN_CAP);
      if (full) throw new CoinError(`${names[full.id] ?? 'Someone'} has won the most coins allowed from public rooms today. Play for fun, or in a private room.`);
    }
    for (const id of userIds) {
      await moveCoins(tx, id, -amount, 'stake', `Stake in room ${roomCode}`, { ref: roundKey });
      await tx.insert(stakes).values({ roundKey, userId: id, roomCode, gameId, amount });
    }
  });
}

/** Pay out a staked match inside the match transaction. Returns payout per user. */
export async function settleStakes(tx: Tx, roundKey: string, winners: string[]) {
  const held = await tx.select().from(stakes).where(and(eq(stakes.roundKey, roundKey), eq(stakes.status, 'held'))).for('update');
  if (!held.length) return {} as Record<string, number>;
  const players = held.map((h) => h.userId);
  const payout = splitPot(held[0]!.amount, players, winners.filter((w) => players.includes(w)));
  const now = new Date();
  for (const h of held) {
    const amt = payout[h.userId] ?? 0;
    if (amt > 0) await moveCoins(tx, h.userId, amt, winners.length ? 'payout' : 'refund', winners.length ? 'Winnings' : 'Draw — stake returned', { ref: roundKey });
    await tx.update(stakes).set({ status: 'paid', payout: amt, settledAt: now }).where(and(eq(stakes.roundKey, roundKey), eq(stakes.userId, h.userId)));
  }
  return payout;
}

/** Return every held stake for a round (match abandoned before a result). */
export async function refundStakes(db: Db, roundKey: string) {
  await db.transaction(async (tx) => {
    const held = await tx.select().from(stakes).where(and(eq(stakes.roundKey, roundKey), eq(stakes.status, 'held'))).for('update');
    for (const h of held) {
      await moveCoins(tx, h.userId, h.amount, 'refund', 'Match abandoned — stake returned', { ref: roundKey });
      await tx.update(stakes).set({ status: 'refunded', settledAt: new Date() }).where(and(eq(stakes.roundKey, roundKey), eq(stakes.userId, h.userId)));
      await tx.insert(notifications).values({ userId: h.userId, kind: 'info', title: 'Stake returned', body: `${h.amount} coins from room ${h.roomCode} are back in your wallet.` });
    }
  });
}

/** After a restart: refund stakes whose room no longer exists. */
export async function refundOrphanStakes(db: Db, liveRoundKeys: Set<string>, olderThanMs = 60_000) {
  const held = await db
    .selectDistinct({ roundKey: stakes.roundKey })
    .from(stakes)
    .where(and(eq(stakes.status, 'held'), lt(stakes.createdAt, new Date(Date.now() - olderThanMs))));
  let n = 0;
  for (const { roundKey } of held) {
    if (liveRoundKeys.has(roundKey)) continue;
    await refundStakes(db, roundKey);
    n++;
  }
  return n;
}
