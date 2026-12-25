import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COINS, PUBLIC_WIN_CAP, dealsFor, priceToday, shopItem, utcDateKey, type MatchReward, type RoomSnapshot, type TicTacToeState, type WalletInfo } from '@recess/shared';
import { eq } from 'drizzle-orm';
import { stakes, wallets } from '../src/db/schema.js';
import { MemoryStore } from '../src/lib/store.js';
import { createDb } from '../src/db/client.js';
import { holdStakes, payMatchCoins, refundOrphanStakes, walletInfo } from '../src/services/economy.js';
import { aid, Client, connect, registerUser, resetDb, startServer, TEST_DB, type Player, type TestServer } from './helpers.js';

let srv: TestServer;
beforeAll(async () => {
  await resetDb();
  srv = await startServer({ COIN_MIN_MATCH_SECONDS: '0' }, new MemoryStore());
});
afterAll(() => srv.close());

const wallet = async (c: Client) => (await c.get<WalletInfo>('/api/wallet')).body;
const close = (...ps: Player[]) => ps.forEach((p) => p.socket.disconnect());

async function guestClient() {
  const c = new Client(srv.url);
  const r = await c.post<{ user: { id: string } }>('/api/auth/guest', { displayName: `Guesty ${Math.random().toString(36).slice(2, 8)}`, ageConfirmed: true });
  return { client: c, id: r.body.user.id };
}

/** Play tic tac toe so that `winner` (a Player) wins. */
async function playTicTacToe(a: Player, b: Player, winnerId: string) {
  const s = await a.waitFor((x) => x.status === 'playing');
  const g = s.game as TicTacToeState;
  const X = g.players[0] === a.id ? a : b;
  const O = X === a ? b : a;
  const [w, l] = X.id === winnerId ? [X, O] : [O, X];
  // X moves first; if the winner is O, X wastes moves on cells O doesn't need.
  const wCells = [0, 1, 2];
  const lCells = [4, 5, 7];
  const moves: [Player, number][] = w === X ? [[w, 0], [l, 4], [w, 1], [l, 5], [w, 2]] : [[l, 4], [w, 0], [l, 5], [w, 1], [l, 7], [w, 2]];
  void wCells; void lCells;
  for (const [p, cell] of moves) {
    const r = await p.emit('game:action', { actionId: aid(), action: { type: 'place', cell } });
    expect(r.ok, r.error).toBe(true);
  }
  return a.waitFor((x) => x.status === 'finished');
}

async function privateRoom(a: Player, b: Player, gameId = 'tic-tac-toe') {
  const res = await a.emit<{ code: string }>('room:create', { gameId, isPrivate: true, config: { turnSeconds: 0 } });
  expect(res.ok).toBe(true);
  await b.emit('room:join', { code: res.data!.code });
  await a.waitFor((s) => s.players.length === 2);
  return res.data!.code;
}

describe('wallet and shop', () => {
  it('starts accounts with coins; guests have no wallet', async () => {
    const u = await registerUser(srv.url);
    const w = await wallet(u.client);
    expect(w.balance).toBe(COINS.startingBalance);
    expect(w.claimableDay).toBe(1);
    const g = await guestClient();
    expect((await g.client.get('/api/wallet')).status).toBe(403);
    expect((await g.client.post('/api/wallet/daily', {})).status).toBe(403);
  });

  it('daily reward can be claimed once per day', async () => {
    const u = await registerUser(srv.url);
    const r = await u.client.post<{ amount: number; balance: number; day: number }>('/api/wallet/daily', {});
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ amount: 20, day: 1, balance: COINS.startingBalance + 20 });
    expect((await u.client.post('/api/wallet/daily', {})).status).toBe(409);
    const w = await wallet(u.client);
    expect(w.claimableDay).toBeNull();
    expect(w.loginStreak).toBe(1);
  });

  it('buying checks the price, records ownership and can be equipped; others see it in the room', async () => {
    const a = await registerUser(srv.url);
    const b = await registerUser(srv.url);
    expect((await a.client.post('/api/shop/buy', { itemId: 'frame-crown' })).body).toMatchObject({ error: expect.stringMatching(/Not enough coins/) });
    expect((await a.client.post('/api/shop/buy', { itemId: 'nope' })).status).toBe(404);
    const bought = await a.client.post<WalletInfo>('/api/shop/buy', { itemId: 'frame-chalk' });
    expect(bought.status).toBe(200);
    expect(bought.body.balance).toBe(COINS.startingBalance - priceToday(shopItem('frame-chalk')!, dealsFor(utcDateKey())));
    expect(bought.body.owned).toContain('frame-chalk');
    expect((await a.client.post('/api/shop/buy', { itemId: 'frame-chalk' })).status).toBe(409);
    expect((await a.client.post('/api/shop/equip', { slot: 'dice', itemId: 'frame-chalk' })).status).toBe(400);
    expect((await a.client.post('/api/shop/equip', { slot: 'frame', itemId: 'frame-gold' })).status).toBe(403);
    const pa = await connect(srv.url, a.client.cookie, a.id);
    const pb = await connect(srv.url, b.client.cookie, b.id);
    await privateRoom(pa, pb);
    const eq = await a.client.post<WalletInfo>('/api/shop/equip', { slot: 'frame', itemId: 'frame-chalk' });
    expect(eq.body.equipped.frame).toBe('frame-chalk');
    const seen = await pb.waitFor((s) => s.players.find((p) => p.id === a.id)?.cosmetics?.frame === 'frame-chalk');
    expect(seen).toBeTruthy();
    // Premium avatars need to be owned.
    expect((await a.client.patch('/api/me', { avatar: 'avatar-dragon' })).status).toBe(400);
    expect((await a.client.patch('/api/me', { avatar: 'owl' })).status).toBe(200);
    close(pa, pb);
  });
});

describe('earning coins', () => {
  it('pays for matches, a first-win bonus once a day, and sends a reward breakdown', async () => {
    const a = await registerUser(srv.url);
    const b = await registerUser(srv.url);
    const pa = await connect(srv.url, a.client.cookie, a.id);
    const pb = await connect(srv.url, b.client.cookie, b.id);
    await privateRoom(pa, pb);
    await pb.emit('room:ready', { ready: true });
    const rewardA = pa.waitEvent<MatchReward>('match:reward', 6000);
    expect((await pa.emit('room:start')).ok).toBe(true);
    await playTicTacToe(pa, pb, a.id);
    const r = await rewardA;
    expect(r.coins).toBeGreaterThan(COINS.firstWinOfDay);
    expect(r.breakdown.map((x) => x.label)).toEqual(expect.arrayContaining(['First win of the day']));
    expect(r.balance).toBe((await wallet(a.client)).balance);
    // Rematch: no second first-win bonus.
    const rewardA2 = pa.waitEvent<MatchReward>('match:reward', 6000);
    await pa.emit('room:rematch', { vote: true });
    await pb.emit('room:rematch', { vote: true });
    await pa.waitFor((s) => s.status === 'playing');
    await playTicTacToe(pa, pb, a.id);
    const r2 = await rewardA2;
    expect(r2.breakdown.map((x) => x.label)).not.toContain('First win of the day');
    const hist = (await a.client.get<{ entries: { reason: string }[] }>('/api/wallet/history')).body.entries;
    expect(hist.map((e) => e.reason)).toEqual(expect.arrayContaining(['match', 'first-win', 'starting']));
    close(pa, pb);
  });

  it('caps match coins per day', async () => {
    const a = await registerUser(srv.url);
    const h = await createDb(TEST_DB, 1);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const first = await h.db.transaction((tx) => payMatchCoins(tx, a.id, COINS.dailyMatchCap - 10, 'test', today));
      expect(first).toEqual({ paid: COINS.dailyMatchCap - 10, capped: false });
      const second = await h.db.transaction((tx) => payMatchCoins(tx, a.id, 50, 'test', today));
      expect(second).toEqual({ paid: 10, capped: true });
      expect((await walletInfo(h.db, a.id)).earnedToday).toBe(COINS.dailyMatchCap);
    } finally {
      await h.close();
    }
  });
});

describe('friendly stakes', () => {
  it('escrows equal stakes and pays the pot to the winner', async () => {
    const a = await registerUser(srv.url);
    const b = await registerUser(srv.url);
    const pa = await connect(srv.url, a.client.cookie, a.id);
    const pb = await connect(srv.url, b.client.cookie, b.id);
    await privateRoom(pa, pb);
    expect(await pb.emit('room:stake', { amount: 25 })).toMatchObject({ ok: false, error: expect.stringMatching(/host/) });
    expect(await pa.emit('room:stake', { amount: 33 })).toMatchObject({ ok: false });
    expect((await pa.emit('room:stake', { amount: 25 })).ok).toBe(true);
    const lobby = await pb.waitFor((s) => s.stake === 25);
    expect(lobby.players.find((p) => p.id === b.id)?.ready).toBe(false);
    await pb.emit('room:ready', { ready: true });
    expect((await pa.emit('room:start')).ok).toBe(true);
    expect((await wallet(a.client)).balance).toBe(COINS.startingBalance - 25);
    expect((await wallet(b.client)).balance).toBe(COINS.startingBalance - 25);
    const rewardA = pa.waitEvent<MatchReward>('match:reward', 6000);
    const rewardB = pb.waitEvent<MatchReward>('match:reward', 6000);
    await playTicTacToe(pa, pb, a.id);
    const [ra, rb] = await Promise.all([rewardA, rewardB]);
    expect(ra.breakdown).toEqual(expect.arrayContaining([{ label: 'Stake winnings', coins: 25 }]));
    expect(rb.breakdown).toEqual(expect.arrayContaining([{ label: 'Stake lost', coins: -25 }]));
    // Winner: starting − 25 + 50 pot + match coins. Loser: starting − 25 + match coins.
    expect((await wallet(a.client)).balance).toBe(COINS.startingBalance + 25 + ra.coins);
    expect((await wallet(b.client)).balance).toBe(COINS.startingBalance - 25 + rb.coins);
    close(pa, pb);
  });

  it('strangers can play for coins in public rooms, up to a daily limit on winnings', async () => {
    const a = await registerUser(srv.url);
    const b = await registerUser(srv.url);
    const pa = await connect(srv.url, a.client.cookie, a.id);
    const pb = await connect(srv.url, b.client.cookie, b.id);
    const { data } = await pa.emit<{ code: string }>('room:create', { gameId: 'tic-tac-toe', isPrivate: false });
    expect((await pa.emit('room:stake', { amount: 25 })).ok).toBe(true);
    await pb.emit('room:join', { code: data!.code });
    await pb.emit('room:ready', { ready: true });
    expect((await pa.emit('room:start')).ok).toBe(true);
    const reward = pa.waitEvent<MatchReward>('match:reward', 6000);
    await playTicTacToe(pa, pb, a.id);
    expect((await reward).breakdown).toEqual(expect.arrayContaining([{ label: 'Stake winnings', coins: 25 }]));
    // Pretend the day went very well: the next public coin game is refused and nothing is taken.
    await srv.built.deps.db.update(stakes).set({ payout: PUBLIC_WIN_CAP + 25 }).where(eq(stakes.userId, a.id));
    const [wa, wb] = [(await wallet(a.client)).balance, (await wallet(b.client)).balance];
    await pa.emit('room:lobby');
    await pb.emit('room:ready', { ready: true });
    expect(await pa.emit('room:start')).toMatchObject({ ok: false, error: expect.stringMatching(/public rooms today/) });
    expect([(await wallet(a.client)).balance, (await wallet(b.client)).balance]).toEqual([wa, wb]);
    // Friends aren't affected.
    await pa.emit('room:privacy', { isPrivate: true });
    const settled = pb.waitEvent<MatchReward>('match:reward', 6000);
    expect((await pa.emit('room:start')).ok).toBe(true);
    await pa.emit('room:leave');
    await settled;
    close(pa, pb);
  });

  it('refuses guests and players who can’t afford it — taking nothing', async () => {
    const a = await registerUser(srv.url);
    const g = await guestClient();
    const pa = await connect(srv.url, a.client.cookie, a.id);
    const pg = await connect(srv.url, g.client.cookie, g.id);
    await privateRoom(pa, pg);
    expect((await pa.emit('room:stake', { amount: 10 })).ok).toBe(true);
    await pg.emit('room:ready', { ready: true });
    expect(await pa.emit('room:start')).toMatchObject({ ok: false, error: expect.stringMatching(/registered players/) });
    expect((await wallet(a.client)).balance).toBe(COINS.startingBalance);
    const s = await pa.waitFor((x: RoomSnapshot) => !x.starting);
    expect(s.status).toBe('lobby');
    close(pa, pg);

    const rich = await registerUser(srv.url);
    const poor = await registerUser(srv.url);
    await poor.client.post('/api/shop/buy', { itemId: 'avatar-dino' }); // 100 → can't afford it
    // Set directly: shop prices change with the day's picks.
    await wallet(poor.client);
    await srv.built.deps.db.update(wallets).set({ balance: 40 }).where(eq(wallets.userId, poor.id));
    const pr = await connect(srv.url, rich.client.cookie, rich.id);
    const pp = await connect(srv.url, poor.client.cookie, poor.id);
    await privateRoom(pr, pp);
    await pr.emit('room:stake', { amount: 50 });
    await pp.emit('room:ready', { ready: true });
    expect(await pr.emit('room:start')).toMatchObject({ ok: false, error: expect.stringMatching(/doesn’t have 50 coins/) });
    expect((await wallet(rich.client)).balance).toBe(COINS.startingBalance);
    expect((await wallet(poor.client)).balance).toBe(40);
    close(pr, pp);
  });

  it('returns stakes for games that disappeared', async () => {
    const a = await registerUser(srv.url);
    const b = await registerUser(srv.url);
    await wallet(a.client);
    await wallet(b.client);
    const h = await createDb(TEST_DB, 1);
    try {
      await holdStakes(h.db, 'GHOST1:x', 'GHOST1', 'tic-tac-toe', [a.id, b.id], 30, {});
      expect((await walletInfo(h.db, a.id)).balance).toBe(COINS.startingBalance - 30);
      expect(await refundOrphanStakes(h.db, new Set(), 0)).toBe(1);
      expect((await walletInfo(h.db, a.id)).balance).toBe(COINS.startingBalance);
      expect((await walletInfo(h.db, b.id)).balance).toBe(COINS.startingBalance);
      expect(await refundOrphanStakes(h.db, new Set(), 0)).toBe(0);
    } finally {
      await h.close();
    }
  });
});
