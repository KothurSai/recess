import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { Client, connect, resetDb, startServer, type TestServer } from './helpers.js';

const PW = 'correct horse battery';
let t: TestServer;
beforeAll(async () => {
  await resetDb();
  t = await startServer({ SMTP_URL: 'smtp://unused.example', EMAIL_CODES: 'true' });
});
afterAll(() => t.close());
beforeEach(() => void (t.mail.length = 0));
/** Like Client, but keeps every cookie. */
class Browser {
  jar = new Map<string, string>();
  async post(path: string, body: unknown) {
    const r = await fetch(t.url + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:5173', cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ') }, body: JSON.stringify(body) });
    for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0]!.split('=') as [string, string]; if (v) this.jar.set(k, v); else this.jar.delete(k); }
    return { status: r.status, body: (await r.json()) as Record<string, unknown> & { code?: string; user?: { id: string; username: string } } };
  }
  get signedIn() { return this.jar.has('recess_sid'); }
}
const code = () => /(\d{6})/.exec(t.mail.at(-1)!.subject)![1]!;
const wrong = () => String((Number(code()) + 1) % 1_000_000).padStart(6, '0');
let n = 0;
const details = () => { const u = `mail${Date.now() % 1e6}${n++}`; return { username: u, email: `${u}@example.com`, password: PW, ageConfirmed: true }; };
const count = async (username: string) => ((await t.built.deps.db.execute(sql`select 1 from users where username = ${username}`)) as unknown as { rows: unknown[] }).rows.length;

describe('codes by email', () => {
  it('no account exists until the address is confirmed; signing in needs a new code every time', async () => {
    const d = details(), b = new Browser();
    const r = await b.post('/api/auth/register', d);
    expect(r.body).toEqual({ emailCode: expect.stringMatching(/^m•••@example\.com$/) });
    expect(b.signedIn).toBe(false);
    expect(await count(d.username)).toBe(0);
    expect(t.mail[0]!.to).toBe(d.email);
    expect((await b.post('/api/auth/email-code', { code: wrong() })).status).toBe(401);
    expect((await b.post('/api/auth/email-code', { code: code() })).body.user!.username).toBe(d.username);
    expect(b.signedIn).toBe(true);

    const c = new Browser();
    expect((await c.post('/api/auth/login', { identifier: d.username, password: PW })).body.emailCode).toBeTruthy();
    expect(c.signedIn).toBe(false);
    const good = code();
    // Someone else's browser can't use the code, and it works once.
    expect((await new Browser().post('/api/auth/email-code', { code: good })).body.code).toBe('ticket');
    const both = await Promise.all([c.post('/api/auth/email-code', { code: good }), c.post('/api/auth/email-code', { code: good })]);
    expect(both.map((x) => x.status).sort()).toEqual([200, 401]);
  });

  it('five tries, even across a resend; a wrong password sends nothing', async () => {
    const d = details(), b = new Browser();
    await b.post('/api/auth/register', d);
    await b.post('/api/auth/email-code', { code: code() });
    t.mail.length = 0;
    await new Browser().post('/api/auth/login', { identifier: d.username, password: 'wrong password' });
    expect(t.mail).toHaveLength(0);
    const c = new Browser();
    await c.post('/api/auth/login', { identifier: d.username, password: PW });
    expect((await c.post('/api/auth/email-code/resend', {})).status).toBe(429);
    for (let i = 0; i < 5; i++) expect((await c.post('/api/auth/email-code', { code: wrong() })).body.code).toBe('code');
    expect((await c.post('/api/auth/email-code', { code: code() })).body.code).toBe('ticket');
    expect(c.signedIn).toBe(false);
  });

  it('one address gets at most six an hour', async () => {
    const d = details();
    const rs = [];
    for (let i = 0; i < 7; i++) rs.push((await new Browser().post('/api/auth/register', d)).status);
    expect(rs).toEqual([200, 200, 200, 200, 200, 200, 429]);
    expect(t.mail).toHaveLength(6);
  });

  it('a guest who signs up keeps their id and their room', async () => {
    const b = new Browser();
    const g = await b.post('/api/auth/guest', { displayName: `Guest${Date.now() % 1e5}`, ageConfirmed: true });
    const p = await connect(t.url, `recess_sid=${b.jar.get('recess_sid')}`, g.body.user!.id);
    await p.emit('room:create', { gameId: 'sos', isPrivate: true });
    await b.post('/api/auth/register', details());
    expect((await b.post('/api/auth/email-code', { code: code() })).body.user!.id).toBe(g.body.user!.id);
    expect(t.built.rt.rooms.roomOf(g.body.user!.id)).toBeTruthy();
    p.socket.disconnect();
  });

  it('says so when the mail can’t go out, and lets nobody in', async () => {
    const m = t.built.deps.mailer as { send: (...a: string[]) => Promise<void> }; const was = m.send;
    m.send = async () => { throw new Error('535 Authentication failed'); };
    const b = new Browser();
    const r = await b.post('/api/auth/register', details());
    m.send = was;
    expect(r).toMatchObject({ status: 503, body: { code: 'mail' } });
    expect(b.jar.size).toBe(0);
  });

  it('a password reset proves the mailbox already, so it asks for no second email', async () => {
    const d = details(), b = new Browser();
    await b.post('/api/auth/register', d);
    await b.post('/api/auth/email-code', { code: code() });
    await new Client(t.url).post('/api/auth/forgot', { email: d.email });
    await new Promise((r) => setTimeout(r, 50));
    const c = new Browser();
    expect((await c.post('/api/auth/reset', { token: /token=([\w-]+)/.exec(t.mail.at(-1)!.text)![1], password: 'a new long one' })).body.user).toBeTruthy();
    expect(c.signedIn).toBe(true);
  });
});

it('stays off without a way to send mail, so nobody is locked out', async () => {
  const s = await startServer({ EMAIL_CODES: 'true' });
  expect((await new Client(s.url).get<{ emailCodes: boolean }>('/api/auth/providers')).body.emailCodes).toBe(false);
  expect((await new Client(s.url).post('/api/auth/register', details())).status).toBe(201);
  await s.close();
});
