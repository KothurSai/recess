import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { RoomSnapshot, TicTacToeState } from '@recess/shared';
import { MemoryStore } from '../src/lib/store.js';
import { gameStatistics, leaderboardEntries, matchPlayers, userAchievements, userProfiles } from '../src/db/schema.js';
import { aid, Client, connect, registerUser, resetDb, sleep, startServer, type Player, type TestServer } from './helpers.js';

let srv: TestServer;
beforeAll(async () => {
  await resetDb();
  srv = await startServer({ RECONNECT_GRACE_SECONDS: '2' });
});
afterAll(() => srv.close());

async function twoPlayers() {
  const a = await registerUser(srv.url);
  const b = await registerUser(srv.url);
  const pa = await connect(srv.url, a.client.cookie, a.id);
  const pb = await connect(srv.url, b.client.cookie, b.id);
  return { a, b, pa, pb };
}

async function roomWith(gameId: string, pa: Player, pb: Player, config?: unknown) {
  const res = await pa.emit<{ code: string }>('room:create', { gameId, isPrivate: true, config });
  if (!res.ok) throw new Error(res.error);
  const code = res.data!.code;
  expect((await pb.emit('room:join', { code })).ok).toBe(true);
  await pa.waitFor((s) => s.players.length === 2);
  return code;
}

const ttt = (s: RoomSnapshot) => s.game as TicTacToeState;
const close = (...ps: Player[]) => ps.forEach((p) => p.socket.disconnect());

describe('rooms and lobby', () => {
  it('rejects unauthenticated sockets and invalid room codes', async () => {
    await expect(connect(srv.url, 'recess_sid=nope', 'x')).rejects.toThrow(/unauthorized/);
    const { pa, pb } = await twoPlayers();
    expect(await pa.emit('room:join', { code: 'ZZZZZZ' })).toMatchObject({ ok: false, error: expect.stringMatching(/No room/) });
    expect(await pa.emit('room:join', { code: 'bad!' })).toMatchObject({ ok: false });
    expect(await pa.emit('room:create', { gameId: 'marbles-in-space' })).toMatchObject({ ok: false, error: expect.stringMatching(/isn’t available/) });
    close(pa, pb);
  });

  it('enforces host controls and ready checks', async () => {
    const { pa, pb } = await twoPlayers();
    const code = await roomWith('tic-tac-toe', pa, pb);
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    expect(await pb.emit('room:start')).toMatchObject({ ok: false, error: /host/ });
    expect(await pb.emit('room:config', { config: { size: 5 } })).toMatchObject({ ok: false });
    expect(await pa.emit('room:start')).toMatchObject({ ok: false, error: expect.stringMatching(/get ready/) });
    expect((await pa.emit('room:config', { config: { size: 5, winLength: 4 } })).ok).toBe(true);
    expect(await pa.emit('room:config', { config: { size: 99 } })).toMatchObject({ ok: false });
    await pb.emit('room:ready', { ready: true });
    expect((await pa.emit('room:start')).ok).toBe(true);
    const s = await pb.waitFor((x) => x.status === 'playing');
    expect(ttt(s).size).toBe(5);
    close(pa, pb);
  });

  it('third player joining a running game becomes a spectator', async () => {
    const { pa, pb } = await twoPlayers();
    const code = await roomWith('tic-tac-toe', pa, pb);
    await pb.emit('room:ready', { ready: true });
    await pa.emit('room:start');
    const c = await registerUser(srv.url);
    const pc = await connect(srv.url, c.client.cookie, c.id);
    expect((await pc.emit('room:join', { code })).ok).toBe(true);
    const s = await pc.waitFor((x) => x.players.length === 3);
    expect(s.players.find((p) => p.id === c.id)!.spectator).toBe(true);
    expect(await pc.emit('game:action', { actionId: aid(), action: { type: 'place', cell: 0 } })).toMatchObject({ ok: false, error: /watching/ });
    close(pa, pb, pc);
  });
});

describe('authoritative gameplay', () => {
  it('plays tic tac toe to a win, validates turns, records results and progression', async () => {
    const { a, b, pa, pb } = await twoPlayers();
    await roomWith('tic-tac-toe', pa, pb);
    await pb.emit('room:ready', { ready: true });
    await pa.emit('room:start');
    const s0 = await pa.waitFor((s) => s.status === 'playing');
    const [xId, oId] = ttt(s0).players;
    const X = xId === a.id ? pa : pb;
    const O = xId === a.id ? pb : pa;

    expect(await O.emit('game:action', { actionId: aid(), action: { type: 'place', cell: 0 } })).toMatchObject({ ok: false, error: /not your turn/ });
    expect(await X.emit('game:action', { actionId: aid(), action: { type: 'place', cell: 42 } })).toMatchObject({ ok: false });
    expect(await X.emit('game:action', { actionId: aid(), action: { type: 'teleport' } })).toMatchObject({ ok: false });

    // Duplicate action id is idempotent: acknowledged, applied once.
    const dup = aid();
    expect(await X.emit('game:action', { actionId: dup, action: { type: 'place', cell: 0 } })).toMatchObject({ ok: true });
    expect(await X.emit('game:action', { actionId: dup, action: { type: 'place', cell: 0 } })).toMatchObject({ ok: true, data: { duplicate: true } });
    expect(await O.emit('game:action', { actionId: aid(), action: { type: 'place', cell: 0 } })).toMatchObject({ ok: false, error: /taken/ });

    for (const [p, cell] of [[O, 3], [X, 1], [O, 4], [X, 2]] as const) {
      const r = await p.emit('game:action', { actionId: aid(), action: { type: 'place', cell } });
      expect(r.ok).toBe(true);
    }
    const end = await O.waitFor((s) => s.status === 'finished' && !!s.matchId);
    expect(end.outcome!.winners).toEqual([xId]);
    // Both clients converge on the same final snapshot (the match id arrives after the result).
    await pa.waitFor((s) => !!s.matchId);
    await pb.waitFor((s) => !!s.matchId);
    expect(pa.last!.version).toBe(pb.last!.version);

    const { db } = srv.built.deps;
    const mp = await db.select().from(matchPlayers).where(eq(matchPlayers.matchId, end.matchId!));
    expect(mp.map((r) => [r.userId, r.result]).sort()).toEqual([[xId, 'win'], [oId, 'loss']].sort());
    const [prof] = await db.select().from(userProfiles).where(eq(userProfiles.userId, xId));
    expect(prof).toMatchObject({ gamesPlayed: 1, wins: 1, winStreak: 1 });
    expect(prof!.xp).toBeGreaterThan(50);
    const ach = await db.select().from(userAchievements).where(eq(userAchievements.userId, xId));
    expect(ach.map((x) => x.achievementId)).toContain('first-victory');
    const gs = await db.select().from(gameStatistics).where(eq(gameStatistics.userId, oId));
    expect(gs[0]).toMatchObject({ gameId: 'tic-tac-toe', played: 1, losses: 1 });
    const lb = await db.select().from(leaderboardEntries).where(eq(leaderboardEntries.userId, xId));
    expect(lb.filter((r) => r.gameId === 'all').map((r) => r.points)).toEqual([3, 3]);

    // History endpoint
    const hist = await a.client.get<{ matches: { result: string; players: unknown[] }[] }>('/api/me/matches');
    expect(hist.body.matches[0]!.players).toHaveLength(2);

    // Rematch requires every player's vote, then starts a fresh game.
    await pa.emit('room:rematch', { vote: true });
    const mid = await pb.waitFor((s) => s.rematchVotes.length === 1);
    expect(mid.status).toBe('finished');
    await pb.emit('room:rematch', { vote: true });
    const again = await pa.waitFor((s) => s.status === 'playing');
    expect(ttt(again).board.every((c) => c === null)).toBe(true);
    close(pa, pb);
  });

  it('handles simultaneous conflicting moves safely', async () => {
    const { pa, pb } = await twoPlayers();
    await roomWith('dots-and-boxes', pa, pb);
    await pb.emit('room:ready', { ready: true });
    await pa.emit('room:start');
    const s = await pa.waitFor((x) => x.status === 'playing');
    const g = s.game as { players: string[]; turn: number };
    const mover = g.players[g.turn] === pa.id ? pa : pb;
    // Fire the same line 10 times concurrently plus both players at once.
    const shots = await Promise.all([
      ...Array.from({ length: 10 }, () => mover.emit('game:action', { actionId: aid(), action: { type: 'line', o: 'h', r: 0, c: 0 } })),
      pa.emit('game:action', { actionId: aid(), action: { type: 'line', o: 'v', r: 0, c: 0 } }),
      pb.emit('game:action', { actionId: aid(), action: { type: 'line', o: 'v', r: 0, c: 0 } }),
    ]);
    const okCount = shots.filter((r) => r.ok).length;
    expect(okCount).toBeGreaterThanOrEqual(1);
    expect(okCount).toBeLessThanOrEqual(2);
    await sleep(100);
    const st = pa.last!.game as { h: number[][]; v: number[][] };
    const drawn = [...st.h.flat(), ...st.v.flat()].filter((x) => x >= 0).length;
    expect(drawn).toBe(okCount);
    close(pa, pb);
  });

  it('never leaks a hidden hand-cricket throw to the opponent', async () => {
    const { pa, pb } = await twoPlayers();
    await roomWith('hand-cricket', pa, pb, { overs: 1, wicketsPerPlayer: 1, pickSeconds: 30 });
    await pb.emit('room:ready', { ready: true });
    await pa.emit('room:start');
    let s = await pa.waitFor((x) => x.status === 'playing');
    const caller = (s.game as { toss: { caller: string } }).toss.caller;
    const C = caller === pa.id ? pa : pb;
    const D = caller === pa.id ? pb : pa;
    await C.emit('game:action', { actionId: aid(), action: { type: 'call', call: 'odd' } });
    await C.emit('game:action', { actionId: aid(), action: { type: 'throw', n: 5 } });
    s = await D.waitFor((x) => ((x.game as { toss: { throws: Record<string, number> } }).toss.throws[C.id] ?? null) !== null);
    expect((s.game as { toss: { throws: Record<string, number> } }).toss.throws[C.id]).toBe(-1);
    expect(JSON.stringify(D.last!.game)).not.toMatch(/"picks":\{"/);
    close(pa, pb);
  });
});

describe('connection resilience', () => {
  it('reconnects into the same game after a refresh', async () => {
    const { b, pa, pb } = await twoPlayers();
    await roomWith('tic-tac-toe', pa, pb, { turnSeconds: 0 });
    await pb.emit('room:ready', { ready: true });
    await pa.emit('room:start');
    await pa.waitFor((s) => s.status === 'playing');
    pb.socket.disconnect();
    const s1 = await pa.waitFor((s) => s.players.some((p) => p.id === b.id && !p.connected));
    expect(s1.status).toBe('playing');
    const pb2 = await connect(srv.url, b.client.cookie, b.id);
    const sync = await pb2.emit<{ code: string }>('room:sync');
    expect(sync.ok).toBe(true);
    const s2 = await pb2.waitFor((s) => s.status === 'playing' && s.players.every((p) => p.connected));
    expect(s2.players.find((p) => p.id === b.id)!.spectator).toBe(false);
    close(pa, pb2);
  });

  it('forfeits a player who stays disconnected past the grace period', async () => {
    const { a, pa, pb } = await twoPlayers();
    await roomWith('tic-tac-toe', pa, pb, { turnSeconds: 0 });
    await pb.emit('room:ready', { ready: true });
    await pa.emit('room:start');
    await pa.waitFor((s) => s.status === 'playing');
    pb.socket.disconnect();
    const end = await pa.waitFor((s) => s.status === 'finished', 5000);
    expect(end.outcome!.winners).toEqual([a.id]);
    close(pa);
  });

  it('restores live rooms after a server restart', async () => {
    const store = new MemoryStore();
    const s1 = await startServer({ RECONNECT_GRACE_SECONDS: '30' }, store);
    const a = await registerUser(s1.url);
    const b = await registerUser(s1.url);
    const pa = await connect(s1.url, a.client.cookie, a.id);
    const pb = await connect(s1.url, b.client.cookie, b.id);
    const code = (await pa.emit<{ code: string }>('room:create', { gameId: 'sos', config: { size: 4, turnSeconds: 0 } })).data!.code;
    await pb.emit('room:join', { code });
    await pb.emit('room:ready', { ready: true });
    await pa.emit('room:start');
    const st = await pa.waitFor((s) => s.status === 'playing');
    const g = st.game as { players: string[]; turn: number };
    const mover = g.players[g.turn] === a.id ? pa : pb;
    await mover.emit('game:action', { actionId: aid(), action: { type: 'place', cell: 5, letter: 'S' } });
    await sleep(400); // let the debounced snapshot flush
    close(pa, pb);
    await s1.close();

    const s2 = await startServer({ RECONNECT_GRACE_SECONDS: '30' }, store);
    const c2 = new Client(s2.url);
    c2.cookie = a.client.cookie;
    const pa2 = await connect(s2.url, c2.cookie, a.id);
    const sync = await pa2.emit<{ code: string }>('room:sync');
    expect(sync.data!.code).toBe(code);
    const restored = await pa2.waitFor((s) => s.status === 'playing');
    expect((restored.game as { board: (string | null)[] }).board[5]).toBe('S');
    close(pa2);
    await s2.close();
  });
});

describe('matchmaking and social', () => {
  it('quick play pairs two queued players into a started game', async () => {
    const { pa, pb } = await twoPlayers();
    const matched = pa.waitEvent<{ code: string }>('queue:matched');
    const statusA = pa.waitEvent<{ waiting: number }>('queue:status');
    expect(await pa.emit('queue:join', { gameId: 'rock-paper-scissors' })).toMatchObject({ ok: true, data: { matched: null } });
    expect((await statusA).waiting).toBe(1);
    const r = await pb.emit<{ matched: string }>('queue:join', { gameId: 'rock-paper-scissors' });
    expect(r.data!.matched).toMatch(/^[A-Z2-9]{6}$/);
    expect((await matched).code).toBe(r.data!.matched);
    const s = await pa.waitFor((x) => x.status === 'playing');
    expect(s.isPrivate).toBe(false);
    close(pa, pb);
  });

  it('friends, invites, presence, blocks and reports', async () => {
    const a = await registerUser(srv.url);
    const b = await registerUser(srv.url);
    const pb = await connect(srv.url, b.client.cookie, b.id);
    const reqNote = pb.waitEvent<{ kind: string }>('notify');
    expect((await a.client.post('/api/friends/requests', { username: b.username })).status).toBe(201);
    expect((await reqNote).kind).toBe('friend-request');
    expect((await a.client.post('/api/friends/requests', { username: b.username })).status).toBe(409);
    const inc = await b.client.get<{ incoming: { id: string }[] }>('/api/friends/requests');
    expect((await b.client.post(`/api/friends/requests/${inc.body.incoming[0]!.id}/accept`)).status).toBe(200);
    const fl = await a.client.get<{ friends: { id: string; online: boolean }[] }>('/api/friends');
    expect(fl.body.friends).toEqual([expect.objectContaining({ id: b.id, online: true })]);

    const pa = await connect(srv.url, a.client.cookie, a.id);
    const code = (await pa.emit<{ code: string }>('room:create', { gameId: 'word-chain' })).data!.code;
    const invite = pb.waitEvent<{ code: string }>('invite:received');
    expect((await pa.emit('room:invite', { userId: b.id })).ok).toBe(true);
    expect((await invite).code).toBe(code);

    // A third player who has been blocked by the host cannot join.
    const c = await registerUser(srv.url);
    await a.client.post('/api/blocks', { userId: c.id });
    const pc = await connect(srv.url, c.client.cookie, c.id);
    expect(await pc.emit('room:join', { code })).toMatchObject({ ok: false, error: /can’t join/ });
    expect((await c.client.post('/api/reports', { userId: a.id, reason: 'spam', details: 'test' })).status).toBe(201);
    expect((await c.client.post('/api/reports', { userId: c.id, reason: 'spam' })).status).toBe(400);
    close(pa, pb, pc);
  });

  it('serves leaderboards for every scope', async () => {
    const { client } = await registerUser(srv.url);
    for (const scope of ['global', 'weekly', 'season', 'friends']) {
      const r = await client.get<{ entries: { rank: number }[] }>(`/api/leaderboards?scope=${scope}`);
      expect(r.status).toBe(200);
    }
    const g = await client.get<{ entries: { value: number }[]; metric: string }>('/api/leaderboards?scope=global&game=tic-tac-toe');
    expect(g.body.metric).toBe('wins');
    expect(g.body.entries.length).toBeGreaterThan(0);
    expect((await client.get('/api/leaderboards?game=marbles-in-space')).status).toBe(400);
  });
});

describe('new games', () => {
  it('keeps Truth or Dare private: rooms are forced private and quick play refuses it', async () => {
    const { pa, pb } = await twoPlayers();
    expect(await pa.emit('queue:join', { gameId: 'truth-or-dare' })).toMatchObject({ ok: false, error: expect.stringMatching(/friends only/) });
    const res = await pa.emit<{ code: string }>('room:create', { gameId: 'truth-or-dare', isPrivate: false });
    expect(res.ok).toBe(true);
    const s = await pa.waitFor((x) => x.code === res.data!.code);
    expect(s.isPrivate).toBe(true);
    await pa.emit('room:leave');
    // Switching a public lobby to Truth or Dare makes it private too.
    const pub = await pa.emit<{ code: string }>('room:create', { gameId: 'tic-tac-toe', isPrivate: false });
    expect((await pa.waitFor((x) => x.code === pub.data!.code)).isPrivate).toBe(false);
    expect((await pa.emit('room:game', { gameId: 'truth-or-dare' })).ok).toBe(true);
    expect((await pa.waitFor((x) => x.gameId === 'truth-or-dare')).isPrivate).toBe(true);
    close(pa, pb);
  });

  it('runs a real-time Kabaddi raid driven by server ticks', async () => {
    const { pa, pb } = await twoPlayers();
    await roomWith('kabaddi', pa, pb, { raidsEach: 2 });
    await pb.emit('room:ready', { ready: true });
    expect((await pa.emit('room:start')).ok).toBe(true);
    const raid = await pa.waitFor((x) => x.status === 'playing' && (x.game as { phase: string }).phase === 'raid', 6000);
    const g = raid.game as { raider: string; attacking: 0 | 1; players: Record<string, { x: number }> };
    const raider = g.raider === pa.id ? pa : pb;
    const x0 = g.players[raider.id]!.x;
    const dir = g.attacking === 0 ? 1 : -1;
    expect((await raider.emit('game:action', { actionId: aid(), action: { type: 'input', dx: dir, dy: 0 } })).ok).toBe(true);
    // The server moves the raider on its own ticks — no further input needed.
    const moved = await pa.waitFor((x) => Math.abs((x.game as typeof g).players[raider.id]!.x - x0) > 100, 4000);
    // Steering itself is not broadcast; each server tick is (100 units takes about 5 ticks).
    expect(moved.version).toBeGreaterThan(raid.version + 3);
    expect(await raider.emit('game:action', { actionId: aid(), action: { type: 'input', dx: 5, dy: 0 } })).toMatchObject({ ok: false });
    close(pa, pb);
  });
});
