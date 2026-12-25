import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { GAME_MODULES, MASTERY_TIERS, masteryItem, type RoomSnapshot } from '@recess/shared';
import { botSkills, gameStatistics, leaderboardEntries, matches, userProfiles, users } from '../src/db/schema.js';
import { botSkillFor, nextSkill, START_SKILL } from '../src/services/bots.js';
import { recordMatch } from '../src/services/progression.js';
import { Client, connect as open, registerUser, resetDb, startServer, type TestServer } from './helpers.js';

let s: TestServer;
const connect = async (url: string, c: Client) => {
  const p = await open(url, c.cookie, '');
  return {
    socket: p.socket,
    close: () => p.socket.disconnect(),
    emit: <T = unknown>(e: string, d?: unknown) => p.emit<T>(e, d),
    get snap(): RoomSnapshot | null {
      return p.last;
    },
  };
};
beforeAll(async () => {
  await resetDb();
  s = await startServer({ BOT_OFFER_SECONDS: '0.3' });
});
afterAll(() => s.close());

const guest = async (name: string) => {
  const c = new Client(s.url);
  return { c, r: await c.post<{ user?: { id: string; displayName: string }; error?: string; suggestions?: string[] }>('/api/auth/guest', { displayName: name, ageConfirmed: true }) };
};
const until = async (f: () => boolean, ms = 8000) => {
  const end = Date.now() + ms;
  while (!f()) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 20));
  }
};

describe('names', () => {
  it('any number of players can share a display name; usernames stay unique', async () => {
    const rs = await Promise.all(Array.from({ length: 6 }, () => guest('Rohan K')));
    expect(rs.map((x) => x.r.status)).toEqual([200, 200, 200, 200, 200, 200]);
    const a = await registerUser(s.url, 'meera_01');
    expect((await a.client.patch<{ user: { displayName: string } }>('/api/me', { displayName: 'Rohan K' })).body.user.displayName).toBe('Rohan K');
    const same = { email: 'other@example.com', password: 'correct horse battery', ageConfirmed: true };
    expect((await new Client(s.url).post('/api/auth/register', { ...same, username: 'MEERA_01', displayName: 'Someone' })).status).toBe(409);
    const check = async (n: string) => (await new Client(s.url).get<{ available: boolean; suggestions: string[] }>(`/api/names/check?name=${n}`)).body;
    expect(await check('Meera_01')).toMatchObject({ available: false });
    expect((await check((await check('Meera_01')).suggestions[0]!)).available).toBe(true);
  });
  it('allows emoji, symbols and any script, but nothing invisible, rude or staff-sounding', async () => {
    for (const n of ['★ Sai ★', '🔥👨‍👩‍👧🔥', 'साई रेड्डी', 'సాయి', '<b>x</b>', 'Chalky', '???']) expect((await guest(n)).r.body.user?.displayName, n).toBe(n);
    expect((await guest('a\u202Eb\u200B  c')).r.body.user?.displayName).toBe('ab c');
    for (const n of ['   ', '\u200B\u2060', 'Admin', 'R.E.C.E.S.S', 'e' + '\u0301\u0302\u0303\u0304\u0305\u0306', 'x'.repeat(25)]) expect((await guest(n)).r.status, n).toBe(400);
    expect((await new Client(s.url).post('/api/auth/register', { username: 'admin', email: 'adm@example.com', password: 'correct horse battery', ageConfirmed: true })).status).toBe(409);
  });
  it('the old migration that made names unique still runs on databases that never had it', async () => {
    const file = readFileSync(new URL('../drizzle/0002_bots_names_mastery.sql', import.meta.url), 'utf8');
    const fix = file.split('--> statement-breakpoint').find((x) => x.includes('UPDATE "users"'))!;
    await s.built.deps.db.transaction(async (tx) => {
      await tx.execute(sql`insert into users (username, display_name, is_guest, created_at) values ('dup_g','Priya',true,now() - interval '9 days'),('dup_a','priya',false,now() - interval '5 days'),('dup_b','PRIYA',false,now())`);
      await tx.execute(sql.raw(fix));
      const { rows } = (await tx.execute(sql`select username, display_name from users where username like 'dup_%'`)) as unknown as { rows: { username: string; display_name: string }[] };
      expect(rows.find((r) => r.username === 'dup_a')!.display_name).toBe('priya');
      expect(new Set(rows.map((r) => r.display_name.toLowerCase())).size).toBe(3);
      await tx.execute(sql`delete from users where username like 'dup_%'`);
    });
  });
  it('numbers namesakes inside a room, and only there', async () => {
    const [a, b, c] = [await guest('Twin'), await guest('twin'), await guest('Other')];
    const [pa, pb, pc] = [await connect(s.url, a.c), await connect(s.url, b.c), await connect(s.url, c.c)];
    const { data } = await pa.emit<{ code: string }>('room:create', { gameId: 'ludo', isPrivate: true });
    await pb.emit('room:join', { code: data!.code });
    await pc.emit('room:join', { code: data!.code });
    const names = () => pa.snap?.players.map((p) => p.displayName);
    await until(() => names()?.length === 3);
    expect(names()).toEqual(['Twin', 'twin (2)', 'Other']);
    await c.c.patch('/api/me', { displayName: 'TWIN' });
    await until(() => names()?.[2] === 'TWIN (3)');
    expect((await c.c.get<{ user: { displayName: string } }>('/api/auth/me')).body.user.displayName).toBe('TWIN');
    [pa, pb, pc].forEach((p) => p.close());
  });
});

describe('matchmaking puts people first', () => {
  it('waits, offers a bot, and still matches a person who turns up later', async () => {
    const [a, b] = [await registerUser(s.url), await registerUser(s.url)];
    const [pa, pb] = [await connect(s.url, a.client), await connect(s.url, b.client)];
    const seen: { offerBot: boolean }[] = [];
    pa.socket.on('queue:status', (q) => q && seen.push(q));
    expect((await pa.emit('queue:join', { gameId: 'tic-tac-toe' })).data).toEqual({ matched: null });
    await until(() => seen.some((q) => q.offerBot));
    expect(seen[0]!.offerBot).toBe(false);
    const r = await pb.emit<{ matched: string }>('queue:join', { gameId: 'tic-tac-toe' });
    expect(r.data!.matched).toMatch(/^[A-Z0-9]{6}$/);
    await until(() => pa.snap?.status === 'playing');
    expect(pa.snap!.players.some((p) => p.isBot)).toBe(false);
    pa.close();
    pb.close();
  });
  it('choosing a bot gives you a person if one is waiting', async () => {
    const [a, b] = [await registerUser(s.url), await registerUser(s.url)];
    const [pa, pb] = [await connect(s.url, a.client), await connect(s.url, b.client)];
    await pa.emit('queue:join', { gameId: 'sos' });
    const r = await pb.emit<{ code: string; person: boolean }>('bot:play', { gameId: 'sos' });
    expect(r.data!.person).toBe(true);
    pa.close();
    pb.close();
  });
  it('is always one against one: open lobbies are left alone, and a pair is never listed', async () => {
    const us = await Promise.all([0, 1, 2].map(() => registerUser(s.url)));
    const [host, a, b] = await Promise.all(us.map((u) => connect(s.url, u.client)));
    const room = await host!.emit<{ code: string }>('room:create', { gameId: 'goli', isPrivate: false });
    expect((await a!.emit<{ matched: string | null }>('queue:join', { gameId: 'goli' })).data!.matched).toBeNull();
    const code = (await b!.emit<{ matched: string }>('queue:join', { gameId: 'goli' })).data!.matched;
    expect(code).not.toBe(room.data!.code);
    await until(() => a!.snap?.status === 'playing');
    expect(a!.snap).toMatchObject({ matched: true });
    expect(a!.snap!.players).toHaveLength(2);
    // Between games the pair's room still isn't a public table.
    await b!.emit('room:leave');
    await until(() => a!.snap?.status === 'finished');
    await a!.emit('room:lobby');
    const listed = (await new Client(s.url).get<{ rooms: { code: string }[] }>('/api/rooms/public')).body.rooms.map((r) => r.code);
    expect(listed).toContain(room.data!.code);
    expect(listed).not.toContain(code);
    [host, a, b].forEach((p) => p!.close());
  });
  it('games for three or more point to a lobby instead', async () => {
    const u = await registerUser(s.url);
    const p = await connect(s.url, u.client);
    expect(await p.emit('queue:join', { gameId: 'chinese-whispers' })).toMatchObject({ ok: false, error: expect.stringMatching(/public lobby/) });
    p.close();
  });
});

describe('public lobbies', () => {
  it('seats people at the same table, opens one when there is none, and never picks a coin table', async () => {
    const us = await Promise.all([0, 1, 2, 3].map(() => registerUser(s.url)));
    const ps = await Promise.all(us.map((u) => connect(s.url, u.client)));
    const join = (i: number, gameId = 'chinese-whispers') => ps[i]!.emit<{ code: string; created: boolean }>('lobby:join', { gameId });
    const first = (await join(0)).data!;
    expect(first.created).toBe(true);
    expect((await join(0)).data).toEqual({ code: first.code, created: false });
    expect((await join(1)).data).toEqual({ code: first.code, created: false });
    await until(() => ps[0]!.snap?.players.length === 2);
    expect((await ps[0]!.emit('room:stake', { amount: 25 })).ok).toBe(true);
    const listed = (await new Client(s.url).get<{ rooms: { code: string; stake: number; players: number }[] }>('/api/rooms/public')).body.rooms.find((r) => r.code === first.code);
    expect(listed).toMatchObject({ stake: 25, players: 2 });
    const second = (await join(2)).data!;
    expect(second).toMatchObject({ created: true });
    expect(second.code).not.toBe(first.code);
    expect(await join(3, 'truth-or-dare')).toMatchObject({ ok: false });
    ps.forEach((p) => p.close());
  });
  it('the host can open a room to everyone and close it again', async () => {
    const [a, b] = [await registerUser(s.url), await registerUser(s.url)];
    const [pa, pb] = [await connect(s.url, a.client), await connect(s.url, b.client)];
    const { data } = await pa.emit<{ code: string }>('room:create', { gameId: 'ludo', isPrivate: true });
    await pb.emit('room:join', { code: data!.code });
    expect((await pa.emit('room:call', { url: 'https://meet.google.com/abc-defg-hij' })).ok).toBe(true);
    expect((await pb.emit('room:privacy', { isPrivate: false })).ok).toBe(false);
    const listed = async () => (await new Client(s.url).get<{ rooms: { code: string }[] }>('/api/rooms/public')).body.rooms.some((r) => r.code === data!.code);
    expect(await listed()).toBe(false);
    expect((await pa.emit('room:privacy', { isPrivate: false })).ok).toBe(true);
    expect(await listed()).toBe(true);
    await until(() => pb.snap?.isPrivate === false);
    expect(pb.snap!.call ?? null).toBeNull(); // friends' call link isn't for strangers
    await pa.emit('room:privacy', { isPrivate: true });
    expect(await listed()).toBe(false);
    await pa.emit('room:game', { gameId: 'truth-or-dare' });
    expect((await pa.emit('room:privacy', { isPrivate: false })).ok).toBe(false);
    pa.close();
    pb.close();
  });
  it('a declined rematch is shown to whoever asked, and can be taken back', async () => {
    const [a, b] = [await registerUser(s.url), await registerUser(s.url)];
    const [pa, pb] = [await connect(s.url, a.client), await connect(s.url, b.client)];
    await pa.emit('queue:join', { gameId: 'connect-four' });
    await pb.emit('queue:join', { gameId: 'connect-four' });
    await until(() => pa.snap?.status === 'playing' && pb.snap?.status === 'playing');
    for (let i = 0; pa.snap!.status === 'playing' && i < 60; i++) {
      const g = pa.snap!.game as { players: string[]; turn: number };
      const [p, col] = g.players[g.turn] === a.id ? [pa, 0] : [pb, 1];
      await p!.emit('game:action', { actionId: crypto.randomUUID(), action: { type: 'drop', col } });
      await new Promise((r) => setTimeout(r, 30));
    }
    expect(pa.snap!.status).toBe('finished');
    await pa.emit('room:rematch', { vote: true });
    await until(() => pb.snap!.rematchVotes.includes(a.id));
    await pb.emit('room:rematch', { vote: false, decline: true });
    await until(() => !!pa.snap!.rematchDeclined?.includes(b.id));
    expect(pa.snap!.status).toBe('finished');
    await pb.emit('room:rematch', { vote: true });
    await until(() => pa.snap!.status === 'playing');
    expect(pa.snap!.rematchDeclined).toBeUndefined();
    pa.close();
    pb.close();
  });
});

describe('bot games', () => {
  it('starts for every game, labels bots, and never reveals their strength', async () => {
    const u = await registerUser(s.url);
    const p = await connect(s.url, u.client);
    for (const id of Object.keys(GAME_MODULES)) {
      const r = await p.emit<{ code: string }>('bot:play', { gameId: id });
      expect(r.ok, `${id}: ${r.error ?? ''}`).toBe(true);
      await until(() => p.snap?.gameId === id && p.snap.status === 'playing');
      expect(p.snap!.players.filter((x) => x.isBot).length).toBeGreaterThan(0);
      expect(JSON.stringify(p.snap)).not.toMatch(/skill|difficultyLevel|"mem"/i);
      await p.emit('room:leave');
      await new Promise((r) => setTimeout(r, 140));
    }
    p.close();
  }, 30_000);

  it('plays to the end; the match is saved but unranked, and the next bot adapts', async () => {
    const u = await registerUser(s.url);
    const p = await connect(s.url, u.client);
    await p.emit('bot:play', { gameId: 'tic-tac-toe' });
    await until(() => p.snap?.status === 'playing');
    const end = Date.now() + 25_000;
    while (p.snap!.status === 'playing' && Date.now() < end) {
      const g = p.snap!.game as { board: (number | null)[]; players: string[]; turn: number };
      if (g.players[g.turn] === u.id) await p.emit('game:action', { actionId: crypto.randomUUID(), action: { type: 'place', cell: g.board.indexOf(null) } });
      await new Promise((r) => setTimeout(r, 40));
    }
    expect(p.snap!.status).toBe('finished');
    await until(() => !!p.snap!.matchId);
    const [prof] = await s.built.deps.db.select().from(userProfiles).where(eq(userProfiles.userId, u.id));
    expect([prof!.wins, prof!.losses, prof!.draws, prof!.gamesPlayed]).toEqual([0, 0, 0, 1]);
    const [gs] = await s.built.deps.db.select().from(gameStatistics).where(eq(gameStatistics.userId, u.id));
    expect([gs!.played, gs!.botPlayed]).toEqual([0, 1]);
    expect(await s.built.deps.db.select().from(leaderboardEntries).where(eq(leaderboardEntries.userId, u.id))).toHaveLength(0);
    const [m] = await s.built.deps.db.select().from(matches).where(eq(matches.id, p.snap!.matchId!));
    expect(m!.bots).toHaveLength(1);
    const [sk] = await s.built.deps.db.select().from(botSkills).where(eq(botSkills.userId, u.id));
    expect(sk!.skill).not.toBe(START_SKILL);
    // One vote is enough for a rematch: the bot is always up for it.
    await p.emit('room:rematch', { vote: true });
    await until(() => p.snap!.status === 'playing');
    p.close();
  }, 40_000);

  it('lobby: host adds and removes bots, people take their chairs, and bots never play for coins', async () => {
    const [a, b] = [await registerUser(s.url), await registerUser(s.url)];
    const [pa, pb] = [await connect(s.url, a.client), await connect(s.url, b.client)];
    const { data } = await pa.emit<{ code: string }>('room:create', { gameId: 'connect-four' });
    expect((await pa.emit('room:add-bot')).ok).toBe(true);
    await until(() => pa.snap!.players.length === 2);
    expect((await pa.emit('room:stake', { amount: 10 })).ok).toBe(false);
    const bot = pa.snap!.players.find((x) => x.isBot)!;
    expect(bot.ready).toBe(true);
    expect((await pa.emit('room:transfer-host', { playerId: bot.id })).ok).toBe(false);
    expect((await pb.emit('room:join', { code: data!.code })).ok).toBe(true);
    await until(() => pa.snap!.players.some((x) => x.id === b.id));
    expect(pa.snap!.players.some((x) => x.isBot)).toBe(false);
    pb.close();
    pa.close();
  });

  it('closes when the last person leaves', async () => {
    const u = await registerUser(s.url);
    const p = await connect(s.url, u.client);
    const { data } = await p.emit<{ code: string }>('bot:play', { gameId: 'ludo' });
    await p.emit('room:leave');
    expect(s.built.rt.rooms.has(data!.code)).toBe(false);
    p.close();
  });
});

describe('hidden difficulty', () => {
  it('settles where the player wins a bit more than half the time', () => {
    // A player whose true level is `level` beats a bot of `skill` with a logistic chance.
    for (const level of [0.2, 0.5, 0.75]) {
      let cur = { skill: START_SKILL, run: 0 };
      let wins = 0;
      let seed = 7;
      const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 600; i++) {
        const win = rand() < 1 / (1 + Math.exp((cur.skill - level) * 9));
        if (i >= 100 && win) wins++;
        cur = nextSkill(cur, win ? 'win' : 'loss');
      }
      expect(wins / 500).toBeGreaterThan(0.5);
      expect(wins / 500).toBeLessThan(0.72);
    }
  });
  it('eases off after losses and never turns nastier during a losing run', async () => {
    const u = await registerUser(s.url);
    await s.built.deps.db.insert(botSkills).values({ userId: u.id, gameId: 'sos', skill: 0.4, run: -3 });
    for (const x of [0, 0.1, 0.4, 0.9]) expect(await botSkillFor(s.built.deps.db, [u.id], 'sos', () => x)).toBeLessThanOrEqual(0.48);
  });
});

describe('mastery', () => {
  it('unlocks the unbuyable item at Captain, once', async () => {
    const u = await registerUser(s.url);
    const item = masteryItem('ludo')!;
    expect((await u.client.post('/api/shop/buy', { itemId: item.id })).status).toBe(403);
    expect((await u.client.post('/api/shop/equip', { slot: 'gear', itemId: item.id })).status).toBe(403);
    await s.built.deps.db.insert(gameStatistics).values({ userId: u.id, gameId: 'ludo', mastery: MASTERY_TIERS[2].at - 1 });
    const rec = { room: { code: 'TESTTT', gameId: 'ludo', config: {}, startedAt: Date.now() - 300_000 }, players: [{ id: u.id, displayName: u.username, isGuest: false }], bots: [{ id: 'bot:x', name: 'Inky' }], outcome: { winners: [u.id], draw: false, scores: { [u.id]: 4 }, summary: 'x' } };
    const { rewards } = await recordMatch(s.built.deps.db, rec);
    expect(rewards[0]!.mastery).toEqual({ game: 'ludo', tier: 'Captain', item: item.name });
    expect((await recordMatch(s.built.deps.db, rec)).rewards[0]!.mastery).toBeNull();
    const eq1 = await u.client.post<{ equipped: { gear: Record<string, string> } }>('/api/shop/equip', { slot: 'gear', itemId: item.id });
    expect(eq1.body.equipped.gear).toEqual({ ludo: item.id });
    const p = await connect(s.url, u.client);
    await p.emit('room:create', { gameId: 'ludo' });
    await until(() => !!(p.snap as RoomSnapshot | null));
    expect(p.snap!.players[0]!.cosmetics?.gear).toEqual({ ludo: item.id });
    await p.emit('room:game', { gameId: 'sos' });
    await until(() => p.snap!.gameId === 'sos');
    expect(p.snap!.players[0]!.cosmetics?.gear).toBeUndefined();
    const off = await u.client.post<{ equipped: { gear?: object } }>('/api/shop/equip', { slot: 'gear', itemId: null, game: 'ludo' });
    expect(off.body.equipped.gear).toBeUndefined();
    p.close();
  });
});
