import { and, eq, gt, inArray, or, sql } from 'drizzle-orm';
import {
  ACHIEVEMENTS,
  XP_REWARDS,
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

export interface Reward {
  userId: string;
  xp: number;
  levelUp: number | null;
  achievements: { id: string; name: string; icon: string }[];
  challenges: string[];
}

export const seasonKey = (d = new Date()) => `S:${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
export const weekKey = (d = new Date()) => `W:${isoWeekKey(d)}`;

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Persist a finished match and apply all progression for registered players in a
 * single transaction: match history, per-game stats, streaks, XP/levels, daily
 * challenges, achievements, weekly + seasonal leaderboards, notifications.
 * Guests get match history rows (so opponents' history is complete) but no progression.
 */
export async function recordMatch(db: Db, rec: MatchRecord, now = new Date()): Promise<{ matchId: string; rewards: Reward[] }> {
  return db.transaction(async (tx) => {
    const ids = rec.players.map((p) => p.id);
    const existing = await tx.select({ id: users.id, isGuest: users.isGuest }).from(users).where(inArray(users.id, ids));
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
        playerCount: rec.players.length,
        startedAt: new Date(rec.room.startedAt),
        endedAt: now,
      })
      .returning({ id: matches.id });
    const matchId = m!.id;
    const today = utcDateKey(now);
    const rewards: Reward[] = [];

    for (const p of players) {
      const result: 'win' | 'loss' | 'draw' = rec.outcome.draw ? 'draw' : rec.outcome.winners.includes(p.id) ? 'win' : 'loss';
      const score = Math.round(rec.outcome.scores[p.id] ?? 0);
      const stats = rec.outcome.stats?.[p.id] ?? {};
      let xp = 0;
      const reward: Reward = { userId: p.id, xp: 0, levelUp: null, achievements: [], challenges: [] };

      if (!guestById.get(p.id)) {
        xp = await applyProgression(tx, p.id, rec, result, score, stats, today, now, reward);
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
): Promise<number> {
  const gameId = rec.room.gameId;
  const [prof] = await tx.select().from(userProfiles).where(eq(userProfiles.userId, userId)).for('update');
  if (!prof) return 0;
  const win = result === 'win';
  const newDay = prof.lastPlayedDay !== today;
  let xp = XP_REWARDS.play + (win ? XP_REWARDS.win : result === 'draw' ? XP_REWARDS.draw : 0) + (newDay ? XP_REWARDS.firstGameOfDay : 0);

  const next = {
    gamesPlayed: prof.gamesPlayed + 1,
    wins: prof.wins + (win ? 1 : 0),
    losses: prof.losses + (result === 'loss' ? 1 : 0),
    draws: prof.draws + (result === 'draw' ? 1 : 0),
    winStreak: win ? prof.winStreak + 1 : 0,
    bestWinStreak: Math.max(prof.bestWinStreak, win ? prof.winStreak + 1 : 0),
    lossStreak: result === 'loss' ? prof.lossStreak + 1 : 0,
    lastPlayedDay: today,
    daysPlayed: prof.daysPlayed + (newDay ? 1 : 0),
  };

  // Per-game statistics (upsert).
  await tx
    .insert(gameStatistics)
    .values({
      userId,
      gameId,
      played: 1,
      wins: win ? 1 : 0,
      losses: result === 'loss' ? 1 : 0,
      draws: result === 'draw' ? 1 : 0,
      bestScore: score,
      winStreak: win ? 1 : 0,
      bestWinStreak: win ? 1 : 0,
      lastPlayedAt: now,
    })
    .onConflictDoUpdate({
      target: [gameStatistics.userId, gameStatistics.gameId],
      set: {
        played: sql`${gameStatistics.played} + 1`,
        wins: sql`${gameStatistics.wins} + ${win ? 1 : 0}`,
        losses: sql`${gameStatistics.losses} + ${result === 'loss' ? 1 : 0}`,
        draws: sql`${gameStatistics.draws} + ${result === 'draw' ? 1 : 0}`,
        bestScore: sql`greatest(${gameStatistics.bestScore}, ${score})`,
        winStreak: win ? sql`${gameStatistics.winStreak} + 1` : sql`0`,
        bestWinStreak: win ? sql`greatest(${gameStatistics.bestWinStreak}, ${gameStatistics.winStreak} + 1)` : sql`${gameStatistics.bestWinStreak}`,
        lastPlayedAt: now,
      },
    });

  // Weekly + seasonal leaderboards, overall and per game. Win = 3 pts, draw = 1.
  const points = win ? 3 : result === 'draw' ? 1 : 0;
  for (const period of [weekKey(now), seasonKey(now)]) {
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
    }
  }

  // Achievements.
  const [gs] = await tx.select().from(gameStatistics).where(and(eq(gameStatistics.userId, userId), eq(gameStatistics.gameId, gameId)));
  const [{ distinctWins }] = (await tx
    .select({ distinctWins: sql<number>`count(*)::int` })
    .from(gameStatistics)
    .where(and(eq(gameStatistics.userId, userId), gt(gameStatistics.wins, 0)))) as [{ distinctWins: number }];
  const earned = new Set<string>();
  if (next.wins >= 1) earned.add('first-victory');
  if (next.gamesPlayed >= 10) earned.add('ten-games');
  if (next.daysPlayed >= 5) earned.add('recess-regular');
  if (next.winStreak >= 5) earned.add('unbeatable');
  if (gameId === 'hand-cricket' && (gs?.wins ?? 0) >= 10) earned.add('cricket-champion');
  if (gameId === 'hand-cricket' && (stats.sixes ?? 0) >= 3) earned.add('six-machine');
  if (gameId === 'word-chain' && (stats.longest ?? 0) >= 10) earned.add('word-wizard');
  if (gameId === 'name-place-animal-thing' && (stats.uniques ?? 0) >= 10) earned.add('original-thinker');
  if (gameId === 'dots-and-boxes' && (stats.boxes ?? 0) >= 10) earned.add('box-boss');
  if (win && prof.lossStreak >= 3) earned.add('comeback-king');
  if (distinctWins >= 5) earned.add('all-rounder');
  xp += await grantAchievements(tx, userId, [...earned], reward);

  const before = levelFromXp(prof.xp).level;
  const total = prof.xp + xp;
  const after = levelFromXp(total).level;
  await tx.update(userProfiles).set({ ...next, xp: total, level: after }).where(eq(userProfiles.userId, userId));
  if (after > before) {
    reward.levelUp = after;
    await tx.insert(notifications).values({ userId, kind: 'level-up', title: `Level ${after}!`, body: 'You levelled up. Keep playing to unlock more.' });
  }
  return xp;
}

/** Insert any not-yet-unlocked achievements; returns XP granted. */
export async function grantAchievements(tx: Tx | Db, userId: string, ids: string[], reward?: Reward): Promise<number> {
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
  const reward: Reward = { userId, xp: 0, levelUp: null, achievements: [], challenges: [] };
  await db.transaction(async (tx) => {
    const xp = await grantAchievements(tx, userId, ['social-butterfly'], reward);
    if (xp) {
      const [p] = await tx.select().from(userProfiles).where(eq(userProfiles.userId, userId));
      const total = (p?.xp ?? 0) + xp;
      await tx.update(userProfiles).set({ xp: total, level: levelFromXp(total).level }).where(eq(userProfiles.userId, userId));
    }
  });
  return reward.achievements;
}
