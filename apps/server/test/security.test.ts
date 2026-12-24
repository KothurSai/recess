/** Every test here is an attack that used to work (or a guard we never want to lose). See SECURITY_AUDIT.md. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { coinLedger, notifications, recoveryCodes, stakes, users, wallets } from '../src/db/schema.js';
import { stepNow, totpAt } from '../src/services/security.js';
import { sweepEconomy } from '../src/services/moderation.js';
import { safeError } from '../src/lib/log-safe.js';
import { MemoryStore } from '../src/lib/store.js';
import { Client, connect, registerUser, resetDb, sleep, startServer, type TestServer } from './helpers.js';

let s: TestServer;
beforeAll(async () => {
  await resetDb();
  s = await startServer({ AUTH_RATE_LIMIT: '8', GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'y' });
});
afterAll(() => s.close());
const from = (addr: string) => ({ 'content-type': 'application/json', origin: 'http://localhost:5173', 'x-forwarded-for': addr });
const login = (identifier: string, password: string, addr: string) =>
  fetch(`${s.url}/api/auth/login`, { method: 'POST', headers: from(addr), body: JSON.stringify({ identifier, password }) });
const gone = async (p: { socket: { connected: boolean } }) => {
  for (let i = 0; i < 20 && p.socket.connected; i++) await sleep(50);
  return !p.socket.connected;
};

describe('SEC-01 account take-over through Google linking', () => {
  it('an attacker who pre-registered the victim’s email keeps no way in', async () => {
    const attacker = await registerUser(s.url, 'preattacker');
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', async (u: string | URL | Request, o?: RequestInit) => {
      const url = String(u);
      if (url.includes('oauth2.googleapis')) return new Response(JSON.stringify({ access_token: 't' }));
      if (url.includes('userinfo')) return new Response(JSON.stringify({ sub: 'g-victim', email: 'preattacker@example.com', email_verified: true, name: 'Victim' }));
      return real(u, o);
    });
    try {
      const r = await real(`${s.url}/api/auth/google/callback?code=c&state=st`, { headers: { cookie: 'recess_oauth=st' }, redirect: 'manual' });
      expect(r.headers.get('location')).toContain('/home');
    } finally {
      vi.unstubAllGlobals();
    }
    expect((await attacker.client.get<{ user: unknown }>('/api/auth/me')).body.user).toBeNull();
    expect((await login('preattacker', 'correct horse battery', '10.9.0.1')).status).toBe(401);
  });
});

describe('SEC-02 / SEC-03 password guessing', () => {
  it('forged X-Forwarded-For headers do not reset the per-address limit', async () => {
    let limited = 0;
    for (let i = 0; i < 12; i++) if ((await login(`nobody${i}`, 'wrong password', `10.1.0.${i}`)).status === 429) limited++;
    expect(limited).toBeGreaterThan(0);
  });
});

describe('SEC-04 live connections follow the session', () => {
  it.each(['logout', 'reset', 'delete'])('%s closes the socket', async (how) => {
    const t = await startServer({ AUTH_RATE_LIMIT: '1000' });
    try {
      const u = await registerUser(t.url);
      const p = await connect(t.url, u.client.cookie, u.id);
      if (how === 'logout') await u.client.post('/api/auth/logout');
      if (how === 'delete') expect((await u.client.req('DELETE', '/api/me', { password: 'correct horse battery' })).status).toBe(200);
      if (how === 'reset') {
        await new Client(t.url).post('/api/auth/forgot', { email: `${u.username}@example.com` });
        await sleep(100);
        const token = /token=([\w-]+)/.exec(t.mail.at(-1)!.text)![1];
        expect((await new Client(t.url).post('/api/auth/reset', { token, password: 'another long one' })).status).toBe(200);
      }
      expect(await gone(p)).toBe(true);
    } finally {
      await t.close();
    }
  });
});

describe('SEC-05 changing the password', () => {
  it('signs out every other device', async () => {
    const t = await startServer({ AUTH_RATE_LIMIT: '1000' });
    try {
      const u = await registerUser(t.url);
      const thief = new Client(t.url);
      await thief.post('/api/auth/login', { identifier: u.username, password: 'correct horse battery' });
      expect((await u.client.post('/api/auth/password', { current: 'correct horse battery', password: 'brand new password' })).status).toBe(200);
      expect((await thief.get<{ user: unknown }>('/api/auth/me')).body.user).toBeNull();
      expect((await u.client.get<{ user: unknown }>('/api/auth/me')).body.user).not.toBeNull();
    } finally {
      await t.close();
    }
  });
  it('an older reset link dies once another has been used', async () => {
    const t = await startServer({ AUTH_RATE_LIMIT: '1000' });
    try {
      const u = await registerUser(t.url);
      for (let i = 0; i < 2; i++) await new Client(t.url).post('/api/auth/forgot', { email: `${u.username}@example.com` });
      await sleep(100);
      const [a, b] = t.mail.map((m) => /token=([\w-]+)/.exec(m.text)![1]);
      expect((await new Client(t.url).post('/api/auth/reset', { token: b, password: 'another long one' })).status).toBe(200);
      expect((await new Client(t.url).post('/api/auth/reset', { token: a, password: 'attacker password' })).status).toBe(400);
    } finally {
      await t.close();
    }
  });
});

describe('rooms and sockets', () => {
  let t: TestServer;
  beforeAll(async () => void (t = await startServer({ AUTH_RATE_LIMIT: '1000' })));
  afterAll(() => t.close());
  it('SEC-06 a kicked player cannot walk straight back in', async () => {
    const [a, b] = [await registerUser(t.url), await registerUser(t.url)];
    const [pa, pb] = [await connect(t.url, a.client.cookie, a.id), await connect(t.url, b.client.cookie, b.id)];
    const { data } = await pa.emit<{ code: string }>('room:create', { gameId: 'sos', isPrivate: true });
    await pb.emit('room:join', { code: data!.code });
    await pa.emit('room:kick', { playerId: b.id });
    expect((await pb.emit('room:join', { code: data!.code })).ok).toBe(false);
    pa.socket.close(); pb.socket.close();
  });
  it('SEC-07 opening more tabs does not multiply the event allowance', async () => {
    const u = await registerUser(t.url);
    const tabs = await Promise.all([1, 2, 3, 4].map(() => connect(t.url, u.client.cookie, u.id)));
    const rs = await Promise.all(tabs.flatMap((p) => Array.from({ length: 28 }, () => p.emit('room:sync'))));
    expect(rs.filter((r) => !r.ok).length).toBeGreaterThan(40);
    tabs.forEach((p) => p.socket.close());
  });
  it('SEC-08 invites cannot be used to flood a friend', async () => {
    const [a, b] = [await registerUser(t.url), await registerUser(t.url)];
    await a.client.post('/api/friends/requests', { username: b.username });
    await b.client.post('/api/friends/requests', { username: a.username });
    const pa = await connect(t.url, a.client.cookie, a.id);
    await pa.emit('room:create', { gameId: 'sos', isPrivate: true });
    for (let i = 0; i < 10; i++) await pa.emit('room:invite', { userId: b.id });
    const rows = await t.built.deps.db.select().from(notifications).where(eq(notifications.userId, b.id));
    expect(rows.filter((r) => r.kind === 'invite').length).toBeLessThanOrEqual(1);
    pa.socket.close();
  });
  it('BUG-01 a new avatar or name shows up in the next room without reconnecting', async () => {
    const u = await registerUser(t.url);
    const p = await connect(t.url, u.client.cookie, u.id);
    await u.client.patch('/api/me', { displayName: `Renamed ${u.username.slice(-5)}` });
    await p.emit('room:create', { gameId: 'sos', isPrivate: true });
    const snap = await p.waitFor((x) => x.players.length === 1);
    expect(snap.players[0]!.displayName).toContain('Renamed');
    p.socket.close();
  });
  it('SEC-09 bios go through the word filter', async () => {
    const u = await registerUser(t.url);
    expect((await u.client.patch('/api/me', { bio: 'you bitch' })).status).toBe(200); // BUG-02: a bio on its own used to fail
    expect((await u.client.get<{ bio: string }>(`/api/users/${u.username}`)).body.bio).not.toContain('bitch');
  });
});

const PW = 'correct horse battery';
describe('two-step sign-in', () => {
  let t: TestServer;
  beforeAll(async () => void (t = await startServer({ AUTH_RATE_LIMIT: '1000' })));
  afterAll(() => t.close());
  async function enrolled() {
    const u = await registerUser(t.url);
    const { body } = await u.client.post<{ secret: string }>('/api/auth/two-step/start', { password: PW });
    // Yesterday's step for enrolling leaves the current one free for signing in.
    const r = await u.client.post<{ recoveryCodes: string[] }>('/api/auth/two-step/enable', { code: totpAt(body.secret, stepNow() - 1) });
    expect(r.status).toBe(200);
    return { ...u, secret: body.secret, recovery: r.body.recoveryCodes };
  }
  /** The login client that also keeps the ticket cookie. */
  async function firstStep(username: string) {
    const res = await fetch(`${t.url}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: username, password: PW }) });
    const cookies = res.headers.getSetCookie();
    const ticket = cookies.find((c) => c.startsWith('recess_mfa='))!.split(';')[0]!;
    const second = (code: string) => fetch(`${t.url}/api/auth/two-step`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: ticket }, body: JSON.stringify({ code }) });
    return { body: (await res.json()) as Record<string, unknown>, signedIn: cookies.some((c) => c.startsWith('recess_sid=') && !c.startsWith('recess_sid=;')), second };
  }

  it('matches the published RFC 6238 test values', () => {
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    expect(totpAt(secret, Math.floor(59 / 30))).toBe('287082');
    expect(totpAt(secret, Math.floor(1111111109 / 30))).toBe('081804');
    expect(totpAt(secret, Math.floor(20000000000 / 30))).toBe('353130');
  });
  it('the password alone gives no session; a code works exactly once, even twice at the same moment', async () => {
    const u = await enrolled();
    const a = await firstStep(u.username);
    expect(a).toMatchObject({ body: { twoStep: true }, signedIn: false });
    const b = await firstStep(u.username);
    const code = totpAt(u.secret, stepNow());
    const rs = await Promise.all([a.second(code), b.second(code)]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 401]);
  });
  it('recovery codes work once, and a ticket allows five tries', async () => {
    const u = await enrolled();
    expect((await (await firstStep(u.username)).second(u.recovery[0]!)).status).toBe(200);
    expect((await (await firstStep(u.username)).second(u.recovery[0]!)).status).toBe(401);
    const s2 = await firstStep(u.username);
    for (let i = 0; i < 5; i++) await s2.second('000000');
    expect(((await (await s2.second(u.recovery[1]!)).json()) as { code: string }).code).toBe('ticket');
  });
  it('a password reset does not skip the second step', async () => {
    const u = await enrolled();
    await new Client(t.url).post('/api/auth/forgot', { email: `${u.username}@example.com` });
    await sleep(100);
    const c = new Client(t.url);
    const r = await c.post('/api/auth/reset', { token: /token=([\w-]+)/.exec(t.mail.at(-1)!.text)![1], password: 'another long one' });
    expect(r.body).toEqual({ twoStep: true });
    expect(c.cookie).toBe('');
  });
  it('secrets are encrypted at rest and need the password and a code to remove', async () => {
    const u = await enrolled();
    const [row] = await t.built.deps.db.select().from(users).where(eq(users.id, u.id));
    expect(row!.totpSecret).not.toContain(u.secret);
    expect(JSON.stringify(await t.built.deps.db.select().from(recoveryCodes))).not.toContain(u.recovery[0]!.replace('-', ''));
    expect((await u.client.post('/api/auth/two-step/disable', { password: PW, code: '000000' })).status).toBe(401);
    expect((await u.client.post('/api/auth/two-step/disable', { password: 'nope', code: totpAt(u.secret, stepNow()) })).status).toBe(401);
    expect((await u.client.post('/api/auth/two-step/disable', { password: PW, code: totpAt(u.secret, stepNow()) })).status).toBe(200);
  });
  it('SEC-03 locks an account after many wrong passwords, whatever the address', async () => {
    const u = await registerUser(t.url);
    let last = 0;
    for (let i = 0; i < 16; i++) last = (await new Client(t.url).post('/api/auth/login', { identifier: u.username.toUpperCase(), password: 'wrong' })).status;
    expect(last).toBe(429);
    expect((await new Client(t.url).post('/api/auth/login', { identifier: u.username, password: PW })).status).toBe(429);
  });
});

describe('devices', () => {
  let t: TestServer;
  beforeAll(async () => void (t = await startServer({ AUTH_RATE_LIMIT: '1000' })));
  afterAll(() => t.close());
  it('one player can end their own sessions, never someone else’s', async () => {
    const [a, b] = [await registerUser(t.url), await registerUser(t.url)];
    const phone = new Client(t.url);
    await phone.post('/api/auth/login', { identifier: a.username, password: PW });
    type S = { sessions: { id: string; current: boolean }[] };
    const mine = (await a.client.get<S>('/api/auth/sessions')).body.sessions;
    expect(mine).toHaveLength(2);
    const other = mine.find((x) => !x.current)!;
    expect((await b.client.req('DELETE', `/api/auth/sessions/${other.id}`)).status).toBe(404);
    const p = await connect(t.url, phone.cookie, a.id);
    expect((await a.client.req('DELETE', `/api/auth/sessions/${other.id}`)).status).toBe(200);
    expect(await gone(p)).toBe(true);
    expect((await phone.get<{ user: unknown }>('/api/auth/me')).body.user).toBeNull();
  });
  it('the export holds your data and no secrets; deletion needs the password', async () => {
    const u = await registerUser(t.url);
    const text = JSON.stringify((await u.client.get('/api/me/export')).body);
    expect(text).toContain(`${u.username}@example.com`);
    expect(text).not.toMatch(/scrypt|passwordHash|totpSecret/);
    expect(text).not.toContain(u.client.cookie.split('=')[1]!);
    expect((await u.client.req('DELETE', '/api/me', {})).status).toBe(401);
    expect((await u.client.req('DELETE', '/api/me', { password: PW })).status).toBe(200);
    expect((await u.client.get<{ user: unknown }>('/api/auth/me')).body.user).toBeNull();
  });
});

describe('coins', () => {
  let t: TestServer;
  beforeAll(async () => void (t = await startServer({ AUTH_RATE_LIMIT: '1000' }, new MemoryStore())));
  afterAll(() => t.close());
  it('ledger rows can’t be edited or deleted, but still go when the account goes', async () => {
    const u = await registerUser(t.url);
    await u.client.get('/api/wallet');
    const { db } = t.built.deps;
    await expect(db.update(coinLedger).set({ delta: 9999 }).where(eq(coinLedger.userId, u.id))).rejects.toThrow();
    await expect(db.delete(coinLedger).where(eq(coinLedger.userId, u.id))).rejects.toThrow();
    expect((await u.client.req('DELETE', '/api/me', { password: PW })).status).toBe(200);
    expect(await db.select().from(coinLedger).where(eq(coinLedger.userId, u.id))).toHaveLength(0);
  });
  it('flags coin funnelling and tampered wallets for a person to review, once a day', async () => {
    const { db } = t.built.deps;
    const [a, b] = [await registerUser(t.url), await registerUser(t.url)];
    for (const x of [a, b]) await x.client.get('/api/wallet');
    for (let i = 0; i < 4; i++)
      for (const x of [a, b]) await db.insert(stakes).values({ roundKey: `r${i}${a.id}`, userId: x.id, roomCode: 'ABCDEF', gameId: 'sos', amount: 100, status: 'paid', payout: x === a ? 200 : 0, settledAt: new Date() });
    await db.execute(sql`update wallets set balance = 5000 where user_id = ${b.id}`);
    expect(await sweepEconomy(db)).toBe(2);
    expect(await sweepEconomy(db)).toBe(0);
    const [w] = await db.select().from(wallets).where(eq(wallets.userId, a.id));
    expect(w!.balance).toBe(100); // nothing was taken
  });
});

describe('deleting an account in the middle of things', () => {
  let t: TestServer;
  beforeAll(async () => void (t = await startServer({ AUTH_RATE_LIMIT: '1000' })));
  afterAll(() => t.close());
  it('BUG-05 the other player still gets their result', async () => {
    for (let i = 0; i < 8; i++) {
      const [a, b] = [await registerUser(t.url), await registerUser(t.url)];
      const [pa, pb] = [await connect(t.url, a.client.cookie, a.id), await connect(t.url, b.client.cookie, b.id)];
      const { data } = await pa.emit<{ code: string }>('room:create', { gameId: 'tic-tac-toe', isPrivate: true });
      await pb.emit('room:join', { code: data!.code });
      await pb.emit('room:ready', { ready: true });
      expect((await pa.emit('room:start')).ok).toBe(true);
      expect((await a.client.req('DELETE', '/api/me', { password: PW })).status).toBe(200);
      const snap = await pb.waitFor((x) => !!x.matchId);
      expect(snap.outcome!.winners).toEqual([b.id]);
      pa.socket.close(); pb.socket.close();
    }
  });
  it('SEC-16 failed queries are logged without their values', async () => {
    const u = await registerUser(t.url);
    const e = await t.built.deps.db.insert(users).values({ username: u.username, displayName: 'x', email: 'private@example.com', passwordHash: 'scrypt-secret', avatar: 'fox', isGuest: false }).then(() => null, (x: Error) => x);
    expect(e!.message).toContain('scrypt-secret'); // what used to be written to the log
    const logged = JSON.stringify([safeError(e), safeError(e!.message)]);
    expect(logged).toContain('insert into');
    expect(logged).not.toMatch(/scrypt-secret|private@example/);
    expect(logged).toContain('23505');
  });
});
