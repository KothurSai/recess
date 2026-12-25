import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { SHOP_ITEMS } from '@recess/shared';
import { moderationActions, sessions, users } from '../src/db/schema.js';
import { aid, Client, connect, registerUser, resetDb, sleep, startServer, type TestServer } from './helpers.js';

let s: TestServer;
type U = Awaited<ReturnType<typeof registerUser>>;
let admin: U, mod: U, bad: U, good: U;
const act = (by: U, target: U, body: object) => by.client.post<{ error?: string }>(`/api/mod/users/${target.id}/actions`, { reason: 'Testing this action', ...body });
beforeAll(async () => {
  await resetDb();
  s = await startServer({ AUTH_RATE_LIMIT: '1000' });
  [admin, mod, bad, good] = [await registerUser(s.url, 'headmaster'), await registerUser(s.url, 'monitor1'), await registerUser(s.url, 'badapple'), await registerUser(s.url, 'goodapple')];
  await s.built.deps.db.update(users).set({ role: 'admin' }).where(eq(users.id, admin.id));
  await s.built.deps.db.update(users).set({ role: 'moderator' }).where(eq(users.id, mod.id));
});
afterAll(() => s.close());

describe('who may use the desk', () => {
  it('every staff route looks like it doesn’t exist to players and guests', async () => {
    const routes: [string, string][] = [['GET', 'overview'], ['GET', 'reports'], ['GET', 'users?q=ab'], ['GET', `users/${bad.id}`], ['GET', 'history'], ['GET', 'devices'], ['GET', 'flags'], ['GET', 'appeals'], ['POST', `users/${bad.id}/actions`], ['POST', `reports/${bad.id}`], ['POST', `flags/${bad.id}/close`], ['POST', `appeals/${bad.id}`]];
    for (const [m, r] of routes) expect([r, (await good.client.req(m, `/api/mod/${r}`, m === 'POST' ? { action: 'ban', reason: 'because I can', status: 'dismissed', accept: true, response: 'because I can' } : undefined)).status]).toEqual([r, 404]);
  });
  it('players can’t promote themselves through their profile', async () => {
    await good.client.patch('/api/me', { displayName: 'Good Apple', role: 'admin', suspendedUntil: null });
    const [u] = await s.built.deps.db.select().from(users).where(eq(users.id, good.id));
    expect(u!.role).toBe('player');
  });
  it('moderators can’t ban for good, change roles, or touch equals and admins', async () => {
    expect((await act(mod, bad, { action: 'ban' })).status).toBe(403);
    expect((await act(mod, bad, { action: 'role', role: 'admin' })).status).toBe(403);
    expect((await act(mod, admin, { action: 'mute', hours: 1 })).status).toBe(403);
    expect((await act(admin, admin, { action: 'warn' })).status).toBe(400);
    expect((await act(mod, bad, { action: 'suspend', hours: 24 * 31 })).status).toBe(400);
  });
  it('shows how busy the site is right now', async () => {
    const p = await connect(s.url, good.client.cookie, good.id);
    const { live } = (await admin.client.get<{ live: Record<string, number> }>('/api/mod/overview')).body;
    expect(live).toMatchObject({ online: 1, playing: 0, waiting: 0, joined: 4, played: 0 });
    p.socket.disconnect();
  });
  it('admins use every shop item without paying; moderators and players don’t', async () => {
    type W = { balance: number; owned: string[] };
    const before = (await admin.client.get<W>('/api/wallet')).body;
    const table = SHOP_ITEMS.find((i) => i.slot === 'table')!.id;
    expect(SHOP_ITEMS.every((i) => before.owned.includes(i.id))).toBe(true);
    const after = await admin.client.post<W & { equipped: { table?: string } }>('/api/shop/equip', { slot: 'table', itemId: table });
    expect(after.body).toMatchObject({ balance: before.balance, equipped: { table } });
    const paid = SHOP_ITEMS.find((i) => i.slot === 'avatar')!.id;
    expect((await admin.client.patch('/api/me', { avatar: paid })).status).toBe(200);
    for (const u of [mod, good]) {
      expect((await u.client.get<W>('/api/wallet')).body.owned).toEqual([]);
      expect((await u.client.post('/api/shop/equip', { slot: 'table', itemId: table })).status).toBe(403);
    }
  });
  it('lists guests too, points out rude names, and lets admins delete guests but never accounts', async () => {
    const { db } = s.built.deps;
    const g = new Client(s.url);
    const { body } = await g.post<{ user: { id: string } }>('/api/auth/guest', { displayName: 'Nice Guest', ageConfirmed: true });
    expect((await new Client(s.url).post('/api/auth/guest', { displayName: 'Gandu', ageConfirmed: true })).status).toBe(400);
    // Let in before the filter knew the word.
    await db.update(users).set({ displayName: 'Gandu' }).where(eq(users.id, body.user.id));
    type L = { total: number; users: { id: string; isGuest: boolean; rude: boolean }[] };
    const all = (await mod.client.get<L>('/api/mod/users')).body;
    expect(all.total).toBe(5);
    expect(all.users.filter((u) => u.rude).map((u) => u.id)).toEqual([body.user.id]);
    expect((await mod.client.get<L>('/api/mod/users?kind=guests')).body.users.map((u) => u.id)).toEqual([body.user.id]);
    const ids = [body.user.id, good.id];
    expect((await mod.client.post('/api/mod/guests/delete', { ids })).status).toBe(403);
    expect((await good.client.post('/api/mod/guests/delete', { ids })).status).toBe(404);
    expect((await admin.client.post('/api/mod/guests/delete', { ids })).body).toEqual({ deleted: 1 });
    expect(await db.select().from(users).where(eq(users.id, body.user.id))).toHaveLength(0);
    expect(await db.select().from(users).where(eq(users.id, good.id))).toHaveLength(1);
    expect((await g.get<{ user: unknown }>('/api/auth/me')).body.user).toBeNull();
    const log = (await admin.client.get<{ actions: { action: string; reason: string }[] }>('/api/mod/history')).body.actions[0];
    expect(log).toMatchObject({ action: 'delete-guest', reason: 'Gandu' });
  });
  it('counts each player once by the device they used last, without naming anyone', async () => {
    const { db } = s.built.deps;
    type D = { devices: { device: string; browser: string; players: number }[]; known: number; unknown: number };
    const before = (await mod.client.get<D>('/api/mod/devices')).body;
    const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36';
    const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';
    await db.insert(sessions).values([
      { id: 'dev-a', userId: good.id, userAgent: ANDROID, expiresAt: new Date(Date.now() + 9e6), lastSeenAt: new Date(Date.now() + 1000) },
      { id: 'dev-b', userId: good.id, userAgent: IPHONE, expiresAt: new Date(Date.now() + 9e6), lastSeenAt: new Date(Date.now() + 2000) },
    ]);
    const { body } = await mod.client.get<D>('/api/mod/devices');
    expect(body.devices).toContainEqual({ device: 'iPhone or iPad', browser: 'Safari', players: 1 });
    expect(body.devices.some((d) => d.device === 'Android')).toBe(false);
    expect(body.known + body.unknown).toBe(before.known + before.unknown);
    expect(JSON.stringify(body)).not.toContain('goodapple');
    await db.delete(sessions).where(inArray(sessions.id, ['dev-a', 'dev-b']));
  });
  it('in production, staff need two-step sign-in', async () => {
    const cfg = s.built.deps.cfg as { NODE_ENV: string };
    cfg.NODE_ENV = 'production';
    expect((await mod.client.get<{ code: string }>('/api/mod/overview')).body.code).toBe('two_step_required');
    cfg.NODE_ENV = 'test';
  });
});

describe('from report to decision to appeal', () => {
  it('a report carries what was said, and only once per reporter', async () => {
    const [pa, pb] = [await connect(s.url, bad.client.cookie, bad.id), await connect(s.url, good.client.cookie, good.id)];
    const { data } = await pa.emit<{ code: string }>('room:create', { gameId: 'sos', isPrivate: true });
    await pb.emit('room:join', { code: data!.code });
    await pa.emit('room:chat', { text: 'you are rubbish at this' });
    const body = { userId: bad.id, reason: 'abuse', roomCode: data!.code };
    expect((await good.client.post('/api/reports', body)).status).toBe(201);
    expect((await good.client.post('/api/reports', body)).status).toBe(409);
    const { reports } = (await mod.client.get<{ reports: { id: string; evidence: string[]; target: object }[] }>('/api/mod/reports')).body;
    expect(reports[0]).toMatchObject({ evidence: ['you are rubbish at this'], target: { username: 'badapple' } });
    expect(JSON.stringify(reports)).not.toContain('@example.com');
    // Muted: can play, can't chat.
    expect((await act(mod, bad, { action: 'mute', hours: 2, reportId: reports[0]!.id })).status).toBe(200);
    expect((await pa.emit('room:chat', { text: 'hello?' })).error).toMatch(/can’t chat/);
    expect((await pa.emit('room:react', { emoji: '🔥' })).ok).toBe(true);
    expect((await mod.client.get<{ reports: unknown[] }>('/api/mod/reports')).body.reports).toHaveLength(0);
    pa.socket.close(); pb.socket.close();
  });
  it('a suspension ends the game and connection, blocks everything but the exits, and can be appealed', async () => {
    const [pa, pb] = [await connect(s.url, bad.client.cookie, bad.id), await connect(s.url, good.client.cookie, good.id)];
    const { data } = await pb.emit<{ code: string }>('room:create', { gameId: 'tic-tac-toe', isPrivate: true });
    await pa.emit('room:join', { code: data!.code });
    await pa.emit('room:ready', { ready: true });
    expect((await pb.emit('room:start')).ok).toBe(true);
    expect((await act(mod, bad, { action: 'suspend', hours: 24 })).status).toBe(200);
    expect((await pb.waitFor((x) => x.status === 'finished')).outcome!.winners).toEqual([good.id]);
    for (let i = 0; i < 20 && pa.socket.connected; i++) await sleep(50);
    expect(pa.socket.connected).toBe(false);
    await expect(connect(s.url, bad.client.cookie, bad.id)).rejects.toThrow('suspended');
    expect((await bad.client.get<{ code: string }>('/api/friends')).body.code).toBe('suspended');
    expect((await bad.client.patch('/api/me', { bio: 'x' })).status).toBe(403);
    expect((await bad.client.get<{ user: { suspension: object } }>('/api/auth/me')).body.user.suspension).toMatchObject({ permanent: false, reason: 'Testing this action' });
    expect((await bad.client.get('/api/me/export')).status).toBe(200);
    expect((await bad.client.post('/api/me/appeal', { message: 'I am sorry, it won’t happen again' })).status).toBe(200);
    expect((await bad.client.post('/api/me/appeal', { message: 'Hello, did you see my appeal?' })).status).toBe(409);
    const { appeals } = (await mod.client.get<{ appeals: { id: string }[] }>('/api/mod/appeals')).body;
    // The moderator who suspended them can't be the one to turn the appeal down.
    expect((await mod.client.post(`/api/mod/appeals/${appeals[0]!.id}`, { accept: false, response: 'No, I was right' })).status).toBe(403);
    expect((await admin.client.post(`/api/mod/appeals/${appeals[0]!.id}`, { accept: true, response: 'Welcome back, be kind' })).status).toBe(200);
    expect((await bad.client.get('/api/friends')).status).toBe(200);
    pb.socket.close();
    const log = await s.built.deps.db.select().from(moderationActions).where(eq(moderationActions.targetId, bad.id));
    expect(log.map((l) => l.action).sort()).toEqual(['lift', 'mute', 'suspend']);
    await expect(s.built.deps.db.update(moderationActions).set({ reason: 'edited' })).rejects.toThrow();
  });
  it('flooding the chat brings a short automatic mute and a flag, never a suspension', async () => {
    const u = await registerUser(s.url);
    const p = await connect(s.url, u.client.cookie, u.id);
    await p.emit('room:create', { gameId: 'sos', isPrivate: true });
    let refused = '';
    for (let i = 0; i < 5 && !refused; i++) {
      refused = (await p.emit('room:chat', { text: 'BUY NOW' })).error ?? '';
      await sleep(720);
    }
    expect(refused).toMatch(/paused/);
    expect((await p.emit('room:chat', { text: 'sorry' })).error).toMatch(/can’t chat/);
    const [row] = await s.built.deps.db.select().from(users).where(eq(users.id, u.id));
    expect(row!.suspendedUntil).toBeNull();
    expect((await mod.client.get<{ flags: { kind: string }[] }>('/api/mod/flags')).body.flags.some((f) => f.kind === 'chat-spam')).toBe(true);
    p.socket.close();
  });
});

describe('replays', () => {
  it('only the players can watch, until one of them shares a link', async () => {
    const third = await registerUser(s.url);
    const [pa, pb] = [await connect(s.url, bad.client.cookie, bad.id), await connect(s.url, good.client.cookie, good.id)];
    const { data } = await pa.emit<{ code: string }>('room:create', { gameId: 'tic-tac-toe', isPrivate: true });
    await pb.emit('room:join', { code: data!.code });
    await pb.emit('room:ready', { ready: true });
    await pa.emit('room:start');
    for (const cell of [0, 3, 1, 4, 2]) {
      const snap = await pa.waitFor((x) => x.status === 'playing' && !(x.game as { board: unknown[] }).board[cell] && x.activePlayers.length === 1);
      const p = snap.activePlayers[0] === pa.id ? pa : pb;
      expect((await p.emit('game:action', { actionId: aid(), action: { type: 'place', cell } })).ok).toBe(true);
      await sleep(30);
    }
    const id = (await pa.waitFor((x) => !!x.matchId)).matchId!;
    await sleep(100);
    const r = await bad.client.get<{ frames: { a: string[]; v: { board: (number | null)[] } }[]; seats: { name: string }[]; winners: string[] }>(`/api/matches/${id}/replay`);
    expect(r.body.frames).toHaveLength(6);
    expect(r.body.frames.at(-1)!.v.board.filter((x) => x !== null)).toHaveLength(5);
    expect(r.body.seats).toHaveLength(2);
    expect(r.body.winners).toHaveLength(1);
    expect((await third.client.get(`/api/matches/${id}/replay`)).status).toBe(404);
    expect((await third.client.post(`/api/matches/${id}/replay/share`, { on: true })).status).toBe(404);
    const { shareToken } = (await good.client.post<{ shareToken: string }>(`/api/matches/${id}/replay/share`, { on: true })).body;
    expect((await fetch(`${s.url}/api/replays/${shareToken}`)).status).toBe(200);
    await good.client.post(`/api/matches/${id}/replay/share`, { on: false });
    expect((await fetch(`${s.url}/api/replays/${shareToken}`)).status).toBe(404);
    pa.socket.close(); pb.socket.close();
  });
});
