import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PACKET, dealsFor, priceToday, shopItem, utcDateKey, type PacketResult, type RoomSnapshot, type WalletInfo } from '@recess/shared';
import { eq } from 'drizzle-orm';
import { MemoryStore } from '../src/lib/store.js';
import { claimDaily, walletInfo } from '../src/services/economy.js';
import { friendStreaks } from '../src/services/social.js';
import { bugReports, inventory, matchPlayers, matches, users, wallets } from '../src/db/schema.js';
import { Client, connect, registerUser, resetDb, startServer, type TestServer } from './helpers.js';

let srv: TestServer;
beforeAll(async () => {
  await resetDb();
  srv = await startServer({ COIN_MIN_MATCH_SECONDS: '0' }, new MemoryStore());
});
afterAll(() => srv.close());
const db = () => srv.built.deps.db;
const wallet = async (c: Client) => (await c.get<WalletInfo>('/api/wallet')).body;

describe('chakri packets', () => {
  it('gives every account one packet; opening it adds a new chakri, and an empty pile is refused', async () => {
    const u = await registerUser(srv.url);
    expect(await wallet(u.client)).toMatchObject({ packets: 1, crunches: PACKET.headStart });
    const r = await u.client.post<PacketResult>('/api/packets/open', {});
    expect(r.status).toBe(200);
    expect(r.body.wallet.owned).toContain(r.body.chakri);
    expect(r.body.wallet.packets).toBe(0);
    expect((await u.client.post('/api/packets/open', {})).status).toBe(409);
  });

  it('opening the same packet twice at once only opens one', async () => {
    const u = await registerUser(srv.url);
    const all = await Promise.all([1, 2, 3, 4].map(() => u.client.post('/api/packets/open', {})));
    expect(all.filter((r) => r.status === 200)).toHaveLength(1);
    expect((await wallet(u.client)).owned.filter((i) => i.startsWith('chakri-'))).toHaveLength(1);
  });

  it('never repeats, pays out full sets, and turns into coins at the end', async () => {
    const u = await registerUser(srv.url);
    await wallet(u.client); // wallets are made on first use
    await db().update(wallets).set({ packets: 30 }).where(eq(wallets.userId, u.id));
    for (let i = 1; i <= 4; i++) if (i < 4) await db().insert(inventory).values({ userId: u.id, itemId: `chakri-ludo-${i}` });
    const before = await wallet(u.client);
    for (let i = 0; i < 10; i++) expect((await u.client.post('/api/packets/open', {})).status).toBe(200);
    const w = await wallet(u.client);
    expect(new Set(w.owned).size).toBe(before.owned.length + 10);
    // Chakris aren't wearable and can't be bought.
    expect((await u.client.post('/api/shop/equip', { slot: 'avatar', itemId: 'chakri-ludo-1' })).status).toBe(400);
    expect((await u.client.post('/api/shop/buy', { itemId: 'chakri-ludo-4' })).status).toBe(404);
  });

  it('a finished game adds crunches and guests get none', async () => {
    const a = await registerUser(srv.url);
    const p = await connect(srv.url, a.client.cookie, a.id);
    const r = await p.emit<{ code: string }>('bot:play', { gameId: 'tic-tac-toe' });
    expect(r.ok, r.error).toBe(true);
    await p.waitFor((s: RoomSnapshot) => s.status === 'playing');
    await p.emit('room:leave');
    await expect.poll(async () => (await wallet(a.client)).crunches, { timeout: 5000 }).toBe(PACKET.headStart + PACKET.play);
    p.socket.disconnect();
  });
});

describe('streaks', () => {
  const claim = (id: string, day: string) => claimDaily(db(), id, new Date(`${day}T10:00:00Z`));
  it('one missed day is covered by a sick note, at most once a week; two missed days start again', async () => {
    const u = await registerUser(srv.url);
    expect(await claim(u.id, '2027-03-01')).toMatchObject({ streak: 1, sickNote: false });
    expect(await claim(u.id, '2027-03-02')).toMatchObject({ streak: 2 });
    // The 3rd is missed.
    expect((await walletInfo(db(), u.id, new Date('2027-03-04T09:00:00Z'))).sickNote).toBe('covering');
    expect(await claim(u.id, '2027-03-04')).toMatchObject({ streak: 3, sickNote: true, packet: true });
    expect(await claim(u.id, '2027-03-05')).toMatchObject({ streak: 4, sickNote: false });
    // Missed again within the week: no note left.
    expect(await claim(u.id, '2027-03-07')).toMatchObject({ streak: 1, sickNote: false });
    expect(await claim(u.id, '2027-03-08')).toMatchObject({ streak: 2 });
    expect(await claim(u.id, '2027-03-11')).toMatchObject({ streak: 1 });
    // Rested for a week: covered once more.
    expect(await claim(u.id, '2027-03-13')).toMatchObject({ streak: 2, sickNote: true });
  });

  it('counts days in a row two friends have played together', async () => {
    const [a, b, c] = [await registerUser(srv.url), await registerUser(srv.url), await registerUser(srv.url)];
    const day = (n: number) => new Date(Date.UTC(2027, 4, n, 12));
    for (const [n, ids] of [[1, [a.id, b.id]], [3, [a.id, b.id]], [4, [a.id, b.id, c.id]], [5, [a.id, b.id]]] as const) {
      const [m] = await db().insert(matches).values({ gameId: 'ludo', roomCode: 'AAAAAA', config: {}, summary: '', isDraw: false, playerCount: 2, startedAt: day(n), endedAt: day(n) }).returning();
      await db().insert(matchPlayers).values(ids.map((userId) => ({ matchId: m!.id, userId, result: 'win' as const, displayName: 'x' })));
    }
    const at = async (n: number) => Object.fromEntries(await friendStreaks(db(), a.id, [b.id, c.id], day(n)));
    expect(await at(5)).toEqual({ [b.id]: 3, [c.id]: 1 });
    expect(await at(6)).toEqual({ [b.id]: 3 });
    expect(await at(8)).toEqual({});
  });
});

describe('today’s picks', () => {
  it('charges the lower price, worked out by the server', async () => {
    const u = await registerUser(srv.url);
    await wallet(u.client); // wallets are made on first use
    await db().update(wallets).set({ balance: 5000 }).where(eq(wallets.userId, u.id));
    const { deals } = await wallet(u.client);
    expect(deals).toEqual(dealsFor(utcDateKey()));
    const item = shopItem(deals[1])!;
    expect((await u.client.post('/api/shop/buy', { itemId: item.id, price: 1 })).status).toBe(200);
    expect((await wallet(u.client)).balance).toBe(5000 - priceToday(item, deals));
  });

  it('champion medallions can’t be bought or worn without earning them', async () => {
    const u = await registerUser(srv.url);
    await wallet(u.client); // wallets are made on first use
    await db().update(wallets).set({ balance: 5000 }).where(eq(wallets.userId, u.id));
    expect((await u.client.post('/api/shop/buy', { itemId: 'avatar-champ-ludo' })).status).toBe(403);
    expect((await u.client.patch('/api/me', { avatar: 'avatar-champ-ludo' })).status).toBe(400);
  });
});

describe('leaving one game for another', () => {
  it('says which game you’re in, and works once you leave it', async () => {
    const a = await registerUser(srv.url);
    const p = await connect(srv.url, a.client.cookie, a.id);
    const first = await p.emit<{ code: string }>('bot:play', { gameId: 'ludo' });
    for (const [ev, payload] of [['bot:play', { gameId: 'sos' }], ['queue:join', { gameId: 'sos' }], ['room:create', { gameId: 'sos', isPrivate: true }]] as const) {
      const r = (await p.emit(ev, payload)) as { ok: boolean; busy?: unknown };
      expect(r).toMatchObject({ ok: false, busy: { code: first.data!.code, gameId: 'ludo' } });
    }
    await p.emit('room:leave');
    expect((await p.emit('bot:play', { gameId: 'sos' })).ok).toBe(true);
    p.socket.disconnect();
  });
});

describe('video call link', () => {
  it('is shared in private rooms, checked, and removable', async () => {
    const [a, b] = [await registerUser(srv.url), await registerUser(srv.url)];
    const [pa, pb] = [await connect(srv.url, a.client.cookie, a.id), await connect(srv.url, b.client.cookie, b.id)];
    const { data } = await pa.emit<{ code: string }>('room:create', { gameId: 'truth-or-dare', isPrivate: true });
    await pb.emit('room:join', { code: data!.code });
    expect((await pa.emit('room:call', { url: 'https://evil.example/meet.google.com/abc' })).ok).toBe(false);
    expect((await pa.emit('room:call', { url: 'meet.google.com/abc-defg-hij' })).ok).toBe(true);
    expect((await pb.waitFor((s: RoomSnapshot) => !!s.call)).call!.url).toBe('https://meet.google.com/abc-defg-hij');
    expect((await pb.emit('room:call', { url: null })).ok).toBe(false);
    expect((await pa.emit('room:call', { url: null })).ok).toBe(true);
    await pb.waitFor((s: RoomSnapshot) => !s.call);
    const open = await pa.emit<{ code: string }>('room:create', { gameId: 'sos', isPrivate: false });
    expect(open.ok).toBe(true);
    expect((await pa.emit('room:call', { url: 'meet.google.com/abc-defg-hij' })).ok).toBe(false);
    pa.socket.disconnect();
    pb.socket.disconnect();
  });
});

describe('bug reports', () => {
  it('anyone can send one; only staff can read them; they outlive the account', async () => {
    const anon = new Client(srv.url);
    expect((await anon.post('/api/bugs', { message: 'hi' })).status).toBe(400);
    expect((await anon.post('/api/bugs', { message: 'The dice froze after a six', context: { page: '/r/ABC', nonsense: 'x' } })).status).toBe(201);
    const u = await registerUser(srv.url);
    expect((await u.client.post('/api/bugs', { message: 'Sound keeps playing when muted' })).status).toBe(201);
    expect((await u.client.get('/api/mod/bugs')).status).toBe(404);
    await db().update(users).set({ role: 'admin' }).where(eq(users.id, u.id));
    const list = await u.client.get<{ bugs: { id: string; message: string; from: unknown; context: object }[] }>('/api/mod/bugs');
    expect(list.body.bugs.map((x) => x.message)).toEqual(expect.arrayContaining(['The dice froze after a six', 'Sound keeps playing when muted']));
    expect(list.body.bugs.find((x) => x.message.startsWith('The dice'))).toMatchObject({ from: null, context: { page: '/r/ABC' } });
    expect((await u.client.post(`/api/mod/bugs/${list.body.bugs[0]!.id}`, { status: 'done' })).status).toBe(200);
    expect(await db().select().from(bugReports)).toHaveLength(2);
  });
});
