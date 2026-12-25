import { and, eq, gt, inArray, or, sql } from 'drizzle-orm';
import {
  ACHIEVEMENTS,
  COINS,
  PACKET,
  championAvatar,
  listGameMeta,
  MASTERY_POINTS,
  MASTERY_REWARD_TIER,
  MASTERY_TIERS,
  masteryFor,
  masteryItem,
  XP_REWARDS,
  getGame,
  matchCoins,
  dailyChallengesFor,
  isoWeekKey,
  levelFromXp,
  utcDateKey,
} from '@recess/shared';
import type { Db } from '../db/client.js';
import {
  dailyChallengeProgress,
  friendships,
  gameStatistics,
  leaderboardEntries,
  matchPlayers,
  matches,
  notifications,
  userAchievements,
  userProfiles,
  users,
} from '../db/schema.js';
import type { MatchRecord } from '../rooms/RoomManager.js';
import { recordBotResult } from './bots.js';
import { addCrunches, balanceOf, grantItem, featuredGame, moveCoins, payFirstWin, payMatchCoins, settleStakes } from './economy.js';

export interface Reward {
  userId: string;
  xp: number;
  levelUp: number | null;
  achievements: { id: string; name: string; icon: string }[];
  challenges: string[];
  coins: number;
  breakdown: { label: string; coins: number }[];
  balance: number;
  capped: boolean;
  /** Set when this match moved the player up a mastery tier. */
  mastery: { game: string; tier: string; item: string | null } | null;
  /** First counted game: the game's card joins the player's album. */
  newCard: string | null;
  /** Crunches towards the next chakri packet. */
  packet: { gained: number; crunches: number; packets: number } | null;
  streak: number;
}

const emptyReward = (userId: string): Reward => ({ userId, xp: 0, levelUp: null, achievements: [], challenges: [], coins: 0, breakdown: [], balance: 0, capped: false, mastery: null, newCard: null, packet: null, streak: 0 });

export const seasonKey = (d = new Date()) => `S:${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
export const weekKey = (d = new Date()) => `W:${isoWeekKey(d)}`;

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Persist a finished match and apply all progression for registered players in a
 * single transaction: match history, per-game stats, streaks, XP/levels, daily
 * challenges, achievements, weekly + seasonal leaderboards, notifications.
 * Guests get XP, records and a place on the leaderboards, but no coins, badges, mastery or challenges.
 */
export async function recordMatch(db: Db, rec: MatchRecord, now = new Date(), opts: { minMatchSeconds?: number } = {}): Promise<{ matchId: string; rewards: Reward[] }> {
  return db.transaction(async (tx) => {
    const ids = rec.players.map((p) => p.id);
    // Locked: an account deleted at this very moment must not take the other players' result with it.
    const existing = await tx.select({ id: users.id, isGuest: users.isGuest }).from(users).where(inArray(users.id, ids)).for('key share');
    const guestById = new Map(existing.map((u) => [u.id, u.isGuest]));
    const players = rec.players.filter((p) => guestById.has(p.id));

    const [m] = await tx
      .insert(matches)
      .values({
        gameId: rec.room.gameId,
        roomCode: rec.room.code,
        config: rec.room.config as object,
        summary: rec.outcome.summary.slice(0, 200),
        isDraw: rec.outcome.draw,
        playerCount: rec.players.length + (rec.bots?.length ?? 0),
        bots: (rec.bots ?? []).map((b) => b.name),
        startedAt: new Date(rec.room.startedAt),
        endedAt: now,
      })
      .returning({ id: matches.id });
    const matchId = m!.id;
    const today = utcDateKey(now);
    const rewards: Reward[] = [];
    const payouts = rec.stake ? await settleStakes(tx, rec.stake.roundKey, rec.outcome.winners) : {};

    for (const p of players) {
      // Solo practice runs are stored as draws in history but never touch W/L/D records.
      const result: 'win' | 'loss' | 'draw' = rec.outcome.draw || rec.outcome.solo ? 'draw' : rec.outcome.winners.includes(p.id) ? 'win' : 'loss';
      const score = Math.round(rec.outcome.scores[p.id] ?? 0);
      const stats = rec.outcome.stats?.[p.id] ?? {};
      let xp = 0;
      const reward = emptyReward(p.id);

      // Guests get bots that adapt as well.
      if (rec.bots?.length && rec.players.length === 1 && !rec.outcome.solo) await recordBotResult(tx, p.id, rec.room.gameId, result);
      const guest = !!guestById.get(p.id);
      xp = await applyProgression(tx, p.id, rec, result, score, stats, today, now, reward, opts.minMatchSeconds ?? COINS.minMatchSeconds, guest);
      if (!guest) {
        const won = payouts[p.id];
        if (rec.stake && won !== undefined) {
          const net = won - rec.stake.amount;
          reward.breakdown.push({ label: net > 0 ? 'Stake winnings' : net === 0 ? 'Stake returned' : 'Stake lost', coins: net });
        }
        reward.balance = await balanceOf(tx, p.id);
      }
      reward.xp = xp;
      await tx.insert(matchPlayers).values({ matchId, userId: p.id, result, score, xpGained: xp, stats, displayName: p.displayName });
      if (!guestById.get(p.id)) rewards.push(reward);
    }
    return { matchId, rewards };
  });
}

async function applyProgression(
  tx: Tx,
  userId: string,
  rec: MatchRecord,
  result: 'win' | 'loss' | 'draw',
  score: number,
  stats: Record<string, number>,
  today: string,
  now: Date,
  reward: Reward,
  minMatchSeconds: number,
  guest = false,
): Promise<number> {
  const gameId = rec.room.gameId;
  const [prof] = await tx.select().from(userProfiles).where(eq(userProfiles.userId, userId)).for('update');
  if (!prof) return 0;
  const solo = !!rec.outcome.solo;
  // One person against bots: real rewards at half rate, but nothing that ranks.
  const vsBots = !!rec.bots?.length && rec.players.length === 1 && !solo;
  const win = result === 'win' && !solo;
  const loss = result === 'loss' && !solo;
  const draw = result === 'draw' && !solo;
  const newDay = prof.lastPlayedDay !== today;
  let xp = (solo ? Math.round(XP_REWARDS.play / 2) : XP_REWARDS.play) + (win ? XP_REWARDS.win : draw ? XP_REWARDS.draw : 0) + (newDay ? XP_REWARDS.firstGameOfDay : 0);

  if (vsBots) xp = Math.round(xp / 2);

  // Coins: base pay (featured game doubles), daily cap, then the first-win bonus.
  const meta = getGame(gameId)?.meta;
  const longEnough = now.getTime() - rec.room.startedAt >= minMatchSeconds * 1000;
  if (meta && longEnough && !guest) {
    const featured = featuredGame(now) === gameId;
    const full = matchCoins({ meta, result: solo ? 'solo' : win ? 'win' : draw ? 'draw' : 'loss', featured });
    const base = vsBots ? Math.ceil(full / 2) : full;
    const { paid, capped } = await payMatchCoins(tx, userId, base, `${meta.name}${win ? ' win' : ''}`, today);
    reward.capped = capped;
    if (paid > 0) reward.breakdown.push({ label: featured ? `${solo ? 'Practice' : win ? 'Win' : draw ? 'Draw' : 'Played'} (featured ×${COINS.featuredMultiplier})` : vsBots ? (win ? 'Beat the bot' : 'Played a bot') : solo ? 'Practice run' : win ? 'Win' : draw ? 'Draw' : 'Played', coins: paid });
    reward.coins += paid;
    let crunches: number = win ? PACKET.win : PACKET.play;
    if (win) {
      const bonus = await payFirstWin(tx, userId, today);
      if (bonus) {
        reward.breakdown.push({ label: 'First win of the day', coins: bonus });
        reward.coins += bonus;
        crunches += PACKET.firstWinOfDay;
      }
    }
    reward.packet = await addCrunches(tx, userId, crunches);
  }

  const next = {
    gamesPlayed: prof.gamesPlayed + 1,
    wins: prof.wins + (win && !vsBots ? 1 : 0),
    losses: prof.losses + (loss && !vsBots ? 1 : 0),
    draws: prof.draws + (draw && !vsBots ? 1 : 0),
    winStreak: solo || vsBots ? prof.winStreak : win ? prof.winStreak + 1 : 0,
    bestWinStreak: Math.max(prof.bestWinStreak, win && !vsBots ? prof.winStreak + 1 : 0),
    lossStreak: solo || vsBots ? prof.lossStreak : loss ? prof.lossStreak + 1 : 0,
    lastPlayedDay: today,
    daysPlayed: prof.daysPlayed + (newDay ? 1 : 0),
  };

  // Per-game statistics (upsert). Bot games only move their own counters and mastery.
  const gained = vsBots ? (win ? MASTERY_POINTS.botWin : MASTERY_POINTS.botPlay) : win ? MASTERY_POINTS.win : draw ? MASTERY_POINTS.draw : MASTERY_POINTS.loss;
  // Mastery comes with prizes, so it starts with the account.
  const masteryGain = longEnough && !guest ? gained : 0;
  if (vsBots) {
    await tx
      .insert(gameStatistics)
      .values({ userId, gameId, botPlayed: 1, botWins: win ? 1 : 0, bestScore: score, mastery: masteryGain, lastPlayedAt: now })
      .onConflictDoUpdate({
        target: [gameStatistics.userId, gameStatistics.gameId],
        set: {
          botPlayed: sql`${gameStatistics.botPlayed} + 1`,
          botWins: sql`${gameStatistics.botWins} + ${win ? 1 : 0}`,
          bestScore: sql`greatest(${gameStatistics.bestScore}, ${score})`,
          mastery: sql`${gameStatistics.mastery} + ${masteryGain}`,
          lastPlayedAt: now,
        },
      });
  } else await tx
    .insert(gameStatistics)
    .values({
      userId,
      gameId,
      played: 1,
      wins: win ? 1 : 0,
      losses: loss ? 1 : 0,
      draws: draw ? 1 : 0,
      bestScore: score,
      winStreak: win ? 1 : 0,
      bestWinStreak: win ? 1 : 0,
      mastery: masteryGain,
      lastPlayedAt: now,
    })
    .onConflictDoUpdate({
      target: [gameStatistics.userId, gameStatistics.gameId],
      set: {
        played: sql`${gameStatistics.played} + 1`,
        wins: sql`${gameStatistics.wins} + ${win ? 1 : 0}`,
        losses: sql`${gameStatistics.losses} + ${loss ? 1 : 0}`,
        draws: sql`${gameStatistics.draws} + ${draw ? 1 : 0}`,
        bestScore: sql`greatest(${gameStatistics.bestScore}, ${score})`,
        winStreak: win ? sql`${gameStatistics.winStreak} + 1` : solo ? sql`${gameStatistics.winStreak}` : sql`0`,
        bestWinStreak: win ? sql`greatest(${gameStatistics.bestWinStreak}, ${gameStatistics.winStreak} + 1)` : sql`${gameStatistics.bestWinStreak}`,
        mastery: sql`${gameStatistics.mastery} + ${masteryGain}`,
        lastPlayedAt: now,
      },
    });

  // Weekly + seasonal leaderboards, overall and per game. Win = 3 pts, draw = 1. Solo runs don't rank.
  const points = win ? 3 : draw ? 1 : 0;
  for (const period of solo || vsBots ? [] : [weekKey(now), seasonKey(now)]) {
    for (const g of ['all', gameId]) {
      await tx
        .insert(leaderboardEntries)
        .values({ period, gameId: g, userId, points, wins: win ? 1 : 0, played: 1 })
        .onConflictDoUpdate({
          target: [leaderboardEntries.period, leaderboardEntries.gameId, leaderboardEntries.userId],
          set: {
            points: sql`${leaderboardEntries.points} + ${points}`,
            wins: sql`${leaderboardEntries.wins} + ${win ? 1 : 0}`,
            played: sql`${leaderboardEntries.played} + 1`,
          },
        });
    }
  }

  if (guest) {
    const total = prof.xp + xp;
    await tx.update(userProfiles).set({ ...next, xp: total, level: levelFromXp(total).level }).where(eq(userProfiles.userId, userId));
    return xp;
  }

  // Daily challenges.
  for (const ch of dailyChallengesFor(today)) {
    const counts =
      (ch.metric === 'play') ||
      (ch.metric === 'win' && win) ||
      (ch.metric === 'play-game' && ch.gameId === gameId) ||
      (ch.metric === 'win-game' && ch.gameId === gameId && win);
    if (!counts) continue;
    const [row] = await tx
      .insert(dailyChallengeProgress)
      .values({ userId, dateKey: today, challengeId: ch.id, progress: 1 })
      .onConflictDoUpdate({
        target: [dailyChallengeProgress.userId, dailyChallengeProgress.dateKey, dailyChallengeProgress.challengeId],
        set: { progress: sql`least(${dailyChallengeProgress.progress} + 1, ${ch.target})` },
      })
      .returning();
    if (row && row.progress >= ch.target && !row.completedAt) {
      await tx
        .update(dailyChallengeProgress)
        .set({ completedAt: now })
        .where(and(eq(dailyChallengeProgress.userId, userId), eq(dailyChallengeProgress.dateKey, today), eq(dailyChallengeProgress.challengeId, ch.id)));
      xp += ch.xp;
      reward.challenges.push(ch.title);
      await moveCoins(tx, userId, COINS.challenge, 'challenge', ch.title, { ref: `${today}:${ch.id}`, earned: true });
      reward.coins += COINS.challenge;
      reward.breakdown.push({ label: `Challenge: ${ch.title}`, coins: COINS.challenge });
    }
  }

  // Achievements.
  const [gs] = await tx.select().from(gameStatistics).where(and(eq(gameStatistics.userId, userId), eq(gameStatistics.gameId, gameId)));
  const [{ distinctWins }] = (await tx
    .select({ distinctWins: sql<number>`count(*)::int` })
    .from(gameStatistics)
    .where(and(eq(gameStatistics.userId, userId), gt(gameStatistics.wins, 0)))) as [{ distinctWins: number }];
  const earned = new Set<string>();
  // Mastery: reaching Captain unlocks an item that can't be bought.
  const tierNow = masteryFor(gs?.mastery ?? 0).tier;
  if (masteryGain > 0 && (gs?.mastery ?? 0) === masteryGain) reward.newCard = gameId;
  if (tierNow > masteryFor((gs?.mastery ?? 0) - masteryGain).tier) {
    const item = tierNow >= MASTERY_REWARD_TIER ? masteryItem(gameId) : undefined;
    const fresh = item ? await grantItem(tx, userId, item.id) : false;
    // Champions also get the game's medallion to wear.
    const medal = tierNow >= MASTERY_REWARD_TIER + 1 ? championAvatar(gameId) : undefined;
    const freshMedal = medal ? await grantItem(tx, userId, medal.id) : false;
    reward.mastery = { game: gameId, tier: MASTERY_TIERS[tierNow]!.name, item: fresh ? item!.name : freshMedal ? `${meta?.name} Champion medallion` : null };
    await tx.insert(notifications).values({ userId, kind: 'info', title: `${meta?.name ?? 'Game'}: ${MASTERY_TIERS[tierNow]!.name}`, body: fresh ? `You unlocked “${item!.name}”. Equip it in the shop.` : freshMedal ? 'You unlocked the champion’s medallion. Wear it as your avatar.' : 'You moved up a mastery tier.' });
  }
  if (tierNow >= MASTERY_REWARD_TIER) earned.add('team-captain');
  if (reward.newCard) {
    const [{ n }] = (await tx.select({ n: sql<number>`count(*)::int` }).from(gameStatistics).where(and(eq(gameStatistics.userId, userId), gt(gameStatistics.mastery, 0)))) as [{ n: number }];
    if (n >= listGameMeta().length) earned.add('whole-school');
  }
  if (vsBots && win) {
    const beaten = await tx.select({ g: gameStatistics.gameId }).from(gameStatistics).where(and(eq(gameStatistics.userId, userId), gt(gameStatistics.botWins, 0)));
    if (beaten.length >= 5) earned.add('bot-buster');
  }
  if (next.wins >= 1) earned.add('first-victory');
  if (next.gamesPlayed >= 10) earned.add('ten-games');
  if (next.daysPlayed >= 5) earned.add('recess-regular');
  if (next.winStreak >= 5) earned.add('unbeatable');
  if (gameId === 'hand-cricket' && (gs?.wins ?? 0) >= 10) earned.add('cricket-champion');
  if (gameId === 'hand-cricket' && (stats.sixes ?? 0) >= 3) earned.add('six-machine');
  if (gameId === 'word-chain' && (stats.longest ?? 0) >= 10) earned.add('word-wizard');
  if (gameId === 'name-place-animal-thing' && (stats.uniques ?? 0) >= 10) earned.add('original-thinker');
  if (gameId === 'dots-and-boxes' && (stats.boxes ?? 0) >= 10) earned.add('box-boss');
  if (win && !vsBots && prof.lossStreak >= 3) earned.add('comeback-king');
  if (distinctWins >= 5) earned.add('all-rounder');
  if ((gameId === 'type-racer' || gameId === 'typing-test') && (stats.wpm ?? 0) >= 80) earned.add('speed-demon');
  if (gameId === 'wordle-race' && (stats.bestGuesses ?? 0) >= 1 && (stats.bestGuesses ?? 0) <= 2) earned.add('wordle-genius');
  if (gameId === 'sequence-memory' && (stats.level ?? 0) >= 12) earned.add('elephant-memory');
  if (gameId === 'connect-four' && (gs?.wins ?? 0) >= 10) earned.add('connect-master');
  if (gameId === 'ludo' && (gs?.wins ?? 0) >= 10) earned.add('ludo-king');
  if (win && rec.stake) earned.add('high-roller');
  if (next.gamesPlayed >= 100) earned.add('centurion');
  xp += await grantAchievements(tx, userId, [...earned], reward);

  reward.streak = win && !vsBots ? next.winStreak : 0;
  const before = levelFromXp(prof.xp).level;
  const total = prof.xp + xp;
  const after = levelFromXp(total).level;
  await tx.update(userProfiles).set({ ...next, xp: total, level: after }).where(eq(userProfiles.userId, userId));
  if (after > before) {
    reward.levelUp = after;
    const bonus = COINS.levelUpPerLevel * after;
    await moveCoins(tx, userId, bonus, 'level-up', `Reached level ${after}`, { ref: `level-${after}`, earned: true });
    reward.coins += bonus;
    reward.breakdown.push({ label: `Level ${after} reached`, coins: bonus });
    await tx.insert(notifications).values({ userId, kind: 'level-up', title: `Level ${after}!`, body: `You levelled up and earned ${bonus} coins.` });
  }
  return xp;
}

/** Insert any not-yet-unlocked achievements (paying their coins); returns XP granted. */
export async function grantAchievements(tx: Tx, userId: string, ids: string[], reward?: Reward): Promise<number> {
  if (!ids.length) return 0;
  const inserted = await tx
    .insert(userAchievements)
    .values(ids.map((achievementId) => ({ userId, achievementId })))
    .onConflictDoNothing()
    .returning({ id: userAchievements.achievementId });
  let xp = 0;
  for (const { id } of inserted) {
    const def = ACHIEVEMENTS.find((a) => a.id === id)!;
    xp += def.xp;
    reward?.achievements.push({ id, name: def.name, icon: def.icon });
    if (def.coins) {
      await moveCoins(tx, userId, def.coins, 'achievement', def.name, { ref: id, earned: true });
      if (reward) {
        reward.coins += def.coins;
        reward.breakdown.push({ label: `${def.icon} ${def.name}`, coins: def.coins });
      }
    }
    await tx.insert(notifications).values({ userId, kind: 'achievement', title: `${def.icon} ${def.name}`, body: def.description });
  }
  return xp;
}

/** Social achievement checked when friendships change. Returns newly unlocked names. */
export async function checkSocialAchievements(db: Db, userId: string): Promise<Reward['achievements']> {
  const [{ n }] = (await db
    .select({ n: sql<number>`count(*)::int` })
    .from(friendships)
    .where(or(eq(friendships.userA, userId), eq(friendships.userB, userId)))) as [{ n: number }];
  if (n < 3) return [];
  const reward = emptyReward(userId);
  await db.transaction((tx) => grantAndApply(tx, userId, ['social-butterfly'], reward));
  return reward.achievements;
}

/** Grant achievements outside a match (social, shop) and add their XP to the profile. */
export async function grantAndApply(tx: Tx, userId: string, ids: string[], reward = emptyReward(userId)) {
  const xp = await grantAchievements(tx, userId, ids, reward);
  if (xp) {
    const [p] = await tx.select().from(userProfiles).where(eq(userProfiles.userId, userId));
    const total = (p?.xp ?? 0) + xp;
    await tx.update(userProfiles).set({ xp: total, level: levelFromXp(total).level }).where(eq(userProfiles.userId, userId));
  }
  return reward;
}
