import { desc, eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { gameStatistics, userProfiles } from '../db/schema.js';

const rate = (won: number, of: number) => (of ? Math.round((won / of) * 100) : 0);

/**
 * A player's record, with games against people, games against bots and solo practice kept apart.
 * Win rates are wins out of all games of that kind, so they always match the numbers beside them.
 */
export async function reportCard(db: Db, userId: string) {
  const [[p], rows] = await Promise.all([
    db.select().from(userProfiles).where(eq(userProfiles.userId, userId)),
    db.select().from(gameStatistics).where(eq(gameStatistics.userId, userId)),
  ]);
  const games = rows
    .map((g) => {
      const people = g.wins + g.losses + g.draws;
      return {
        gameId: g.gameId, bestScore: g.bestScore, bestWinStreak: g.bestWinStreak, mastery: g.mastery,
        people: { played: people, wins: g.wins, losses: g.losses, draws: g.draws },
        bots: { played: g.botPlayed, wins: g.botWins },
        practice: Math.max(0, g.played - people),
        total: g.played + g.botPlayed,
      };
    })
    .sort((a, b) => b.total - a.total || a.gameId.localeCompare(b.gameId));
  const sum = (f: (g: (typeof games)[number]) => number) => games.reduce((n, g) => n + f(g), 0);
  const people = { played: sum((g) => g.people.played), wins: sum((g) => g.people.wins), losses: sum((g) => g.people.losses), draws: sum((g) => g.people.draws) };
  const bots = { played: sum((g) => g.bots.played), wins: sum((g) => g.bots.wins) };
  return {
    totals: {
      played: p?.gamesPlayed ?? 0,
      people: { ...people, winRate: rate(people.wins, people.played) },
      bots: { ...bots, winRate: rate(bots.wins, bots.played) },
      practice: sum((g) => g.practice),
      winStreak: p?.winStreak ?? 0,
      bestWinStreak: p?.bestWinStreak ?? 0,
      daysPlayed: p?.daysPlayed ?? 0,
    },
    games,
  };
}
