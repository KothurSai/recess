import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { gameStatistics, leaderboardEntries, userProfiles, users, wallets } from '../src/db/schema.js';
import { recordMatch } from '../src/services/progression.js';
import { Client, registerUser, resetDb, startServer, type TestServer } from './helpers.js';

let s: TestServer;
type Board = { entries: { rank: number; user: { id: string; isGuest: boolean; displayName: string }; value: number; played: number }[] };
const board = async (q: string) => (await new Client(s.url).get<Board>(`/api/leaderboards?${q}`)).body.entries;
const guest = async (displayName: string) => {
  const c = new Client(s.url);
  const { body } = await c.post<{ user: { id: string } }>('/api/auth/guest', { displayName, ageConfirmed: true });
  return { id: body.user.id, client: c, displayName, isGuest: true };
};
const played = (gameId: string, players: { id: string; displayName: string; isGuest: boolean }[], winners: string[], o: { bots?: number; draw?: boolean; solo?: boolean; at?: Date } = {}) =>
  recordMatch(s.built.deps.db, {
    room: { code: 'TESTAA', gameId, config: {}, startedAt: (o.at ?? new Date()).getTime() - 120_000 },
    players,
    outcome: { winners, draw: !!o.draw, scores: Object.fromEntries(players.map((p, i) => [p.id, 5 - i])), summary: 'x', ...(o.solo ? { solo: true } : {}) },
    ...(o.bots ? { bots: Array.from({ length: o.bots }, (_, i) => ({ id: `bot:${i}`, name: `Bot ${i}` })) } : {}),
    stake: null,
  }, o.at ?? new Date());
beforeAll(async () => {
  await resetDb();
  s = await startServer({ AUTH_RATE_LIMIT: '1000' });
});
afterAll(() => s.close());

describe('guests on the leaderboards', () => {
  it('rank next to registered players in every list, but earn no coins', async () => {
    const [g, h] = [await guest('Gita'), await guest('Hari')];
    const r = await registerUser(s.url, 'regular1');
    const reg = { id: r.id, displayName: 'regular1', isGuest: false };
    await played('ludo', [g, reg], [g.id]);
    await played('ludo', [g, h], [g.id]);
    await played('sos', [h], [h.id], { bots: 1 });
    const ids = (e: Board['entries']) => e.map((x) => x.user.id);
    expect(ids(await board('scope=weekly')).slice(0, 1)).toEqual([g.id]);
    expect(ids(await board('scope=season&game=ludo'))).toEqual(expect.arrayContaining([g.id, h.id, r.id]));
    expect((await board('scope=global&game=ludo'))[0]).toMatchObject({ value: 2, user: { id: g.id, isGuest: true } });
    expect(ids(await board('scope=global'))).toEqual(expect.arrayContaining([g.id, h.id, r.id]));
    // Beating a bot gives XP but no weekly points.
    expect((await board('scope=weekly')).find((x) => x.user.id === h.id)).toMatchObject({ value: 0, played: 1 });
    expect(await s.built.deps.db.select().from(wallets).where(eq(wallets.userId, g.id))).toHaveLength(0);
    // Making an account keeps the place.
    const before = (await board('scope=global')).find((x) => x.user.id === g.id)!;
    expect((await g.client.post('/api/auth/register', { username: 'gita_1', email: 'gita@example.com', password: 'correct horse battery', ageConfirmed: true })).status).toBeLessThan(300);
    expect((await board('scope=global')).find((x) => x.user.id === g.id)).toMatchObject({ value: before.value, user: { isGuest: false } });
  });

  it('the report card keeps people, bots and practice apart, and staff see it for guests', async () => {
    const [a, b] = [await guest('Kiran'), await guest('Latha')];
    await played('ludo', [a, b], [a.id]);
    await played('ludo', [a, b], [b.id]);
    await played('ludo', [a, b], [], { draw: true });
    await played('sos', [a], [a.id], { bots: 1 });
    await played('sos', [a], [], { bots: 1 });
    await played('typing-test', [a], [], { solo: true });
    const [u] = await s.built.deps.db.select().from(users).where(eq(users.id, a.id));
    const { body } = await new Client(s.url).get<{ totals: object; games: { gameId: string }[] }>(`/api/users/${u!.username}`);
    expect(body.totals).toMatchObject({ played: 6, people: { played: 3, wins: 1, losses: 1, draws: 1, winRate: 33 }, bots: { played: 2, wins: 1, winRate: 50 }, practice: 1, bestWinStreak: 1 });
    expect(body.games.find((g) => g.gameId === 'sos')).toMatchObject({ people: { played: 0 }, bots: { played: 2, wins: 1 }, total: 2 });
    const boss = await registerUser(s.url, 'bosslady');
    await s.built.deps.db.update(users).set({ role: 'admin' }).where(eq(users.id, boss.id));
    expect((await boss.client.get<{ card: object }>(`/api/mod/users/${a.id}`)).body.card).toEqual({ totals: body.totals, games: body.games });
  });

  it('the streak migration gives guests the streaks they would have now, and never lowers one', async () => {
    const { db } = s.built.deps;
    const [a, b] = [await guest('Mani'), await guest('Nila')];
    const at = (n: number) => ({ at: new Date(Date.now() - n * 60_000) });
    await played('goli', [a, b], [a.id], at(90));
    await played('goli', [a, b], [a.id], at(80));
    await played('sos', [a], [], { bots: 1, ...at(75) });
    await played('ludo', [a, b], [a.id], at(70));
    await played('goli', [a, b], [b.id], at(60));
    await played('typing-test', [b], [], { solo: true, ...at(55) });
    await played('ludo', [a, b], [b.id], at(50));
    const look = async () => [
      (await db.select().from(userProfiles).where(sql`${userProfiles.userId} in (${a.id}, ${b.id})`)).map((p) => [p.userId, p.winStreak, p.bestWinStreak].join()).sort(),
      (await db.select().from(gameStatistics).where(sql`${gameStatistics.userId} in (${a.id}, ${b.id})`)).map((g) => [g.userId, g.gameId, g.winStreak, g.bestWinStreak].join()).sort(),
    ];
    const live = await look();
    expect(live[0]).toEqual([`${a.id},0,3`, `${b.id},2,2`].sort());
    const file = readFileSync(new URL('../drizzle/0009_guest_streaks.sql', import.meta.url), 'utf8');
    const migrate = () => db.transaction(async (tx) => { for (const part of file.split('--> statement-breakpoint')) await tx.execute(sql.raw(part)); });
    await db.execute(sql`update user_profiles set win_streak=0, best_win_streak=0 where user_id in (${a.id}, ${b.id})`);
    await db.execute(sql`update game_statistics set win_streak=0, best_win_streak=0 where user_id in (${a.id}, ${b.id})`);
    await migrate();
    expect(await look()).toEqual(live);
    await migrate();
    expect(await look()).toEqual(live);
  });

  it('the migration counts earlier guest games exactly as they would count now', async () => {
    const { db } = s.built.deps;
    const [a, b] = [await guest('Asha'), await guest('Bala')];
    const day = (n: number) => new Date(Date.now() - n * 86_400_000);
    await played('goli', [a, b], [a.id], { at: day(9) });
    await played('goli', [a, b], [], { draw: true, at: day(1) });
    await played('sos', [a], [a.id], { bots: 1, at: day(1) });
    await played('trump-cards', [b], [], { bots: 2, at: day(0) });
    await played('typing-test', [b], [], { solo: true, at: day(0) });
    const look = async () => ({
      profiles: (await db.select().from(userProfiles).where(sql`${userProfiles.userId} in (${a.id}, ${b.id})`)).map(({ level: _l, winStreak: _w, bestWinStreak: _b, lossStreak: _s, ...p }) => p).sort((x, y) => x.userId.localeCompare(y.userId)),
      stats: (await db.select().from(gameStatistics).where(sql`${gameStatistics.userId} in (${a.id}, ${b.id})`)).map((g) => [g.userId, g.gameId, g.played, g.wins, g.losses, g.draws, g.botPlayed, g.botWins, g.bestScore].join()).sort(),
      ranks: (await db.select().from(leaderboardEntries).where(sql`${leaderboardEntries.userId} in (${a.id}, ${b.id})`)).map((e) => Object.values(e).join()).sort(),
    });
    const live = await look();
    expect(live.ranks.length).toBeGreaterThan(0);
    await db.execute(sql`update user_profiles set xp=0, games_played=0, wins=0, losses=0, draws=0, days_played=0, last_played_day=null where user_id in (${a.id}, ${b.id})`);
    await db.execute(sql`delete from game_statistics where user_id in (${a.id}, ${b.id})`);
    await db.execute(sql`delete from leaderboard_entries where user_id in (${a.id}, ${b.id})`);
    const file = readFileSync(new URL('../drizzle/0008_guests_on_the_board.sql', import.meta.url), 'utf8');
    await db.transaction(async (tx) => {
      for (const part of file.split('--> statement-breakpoint')) await tx.execute(sql.raw(part));
    });
    expect(await look()).toEqual(live);
  });
});
