import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, registerUser, resetDb, startServer, type TestServer } from './helpers.js';

let srv: TestServer;
beforeAll(async () => {
  await resetDb();
  srv = await startServer();
});
afterAll(() => srv.close());

describe('authentication', () => {
  it('registers, rejects duplicates, logs in and out', async () => {
    const c = new Client(srv.url);
    const reg = await c.post<{ user: { username: string; email: string; hasPassword: boolean } }>('/api/auth/register', {
      username: 'Rahul_07',
      email: 'Rahul@Example.com',
      password: 'super secret pw',
      ageConfirmed: true,
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user).toMatchObject({ username: 'Rahul_07', email: 'rahul@example.com', hasPassword: true });
    expect(c.cookie).toMatch(/^recess_sid=/);

    const dupe = await new Client(srv.url).post('/api/auth/register', { username: 'rahul_07', email: 'x@example.com', password: 'super secret pw', ageConfirmed: true });
    expect(dupe.status).toBe(409);
    const dupeEmail = await new Client(srv.url).post('/api/auth/register', { username: 'other', email: 'RAHUL@example.com', password: 'super secret pw', ageConfirmed: true });
    expect(dupeEmail.status).toBe(409);

    expect((await c.get<{ user: { username: string } }>('/api/auth/me')).body.user.username).toBe('Rahul_07');
    await c.post('/api/auth/logout');
    expect((await c.get<{ user: null }>('/api/auth/me')).body.user).toBeNull();

    const bad = await c.post('/api/auth/login', { identifier: 'rahul_07', password: 'wrong password' });
    expect(bad.status).toBe(401);
    const ok = await c.post('/api/auth/login', { identifier: 'RAHUL@example.com', password: 'super secret pw', ageConfirmed: true });
    expect(ok.status).toBe(200);
  });

  it('validates input', async () => {
    const c = new Client(srv.url);
    expect((await c.post('/api/auth/register', { username: 'a', email: 'bad', password: 'x' })).status).toBe(400);
    expect((await c.post('/api/auth/register', { username: 'has space', email: 'a@b.co', password: 'longenough' })).status).toBe(400);
    expect((await c.post('/api/auth/guest', { displayName: '', ageConfirmed: true })).status).toBe(400);
    // Age confirmation is required for both guests and accounts.
    const noAge = await c.post<{ error: string }>('/api/auth/guest', { displayName: 'Kid' });
    expect(noAge.status).toBe(400);
    expect(noAge.body.error).toMatch(/18 or older/);
    expect((await c.post('/api/auth/register', { username: 'kiddo', email: 'k@example.com', password: 'longenough', ageConfirmed: false })).status).toBe(400);
  });

  it('never returns password hashes or other users’ emails', async () => {
    const { client, username } = await registerUser(srv.url);
    const me = await client.get('/api/auth/me');
    expect(JSON.stringify(me.body)).not.toMatch(/scrypt|passwordHash/);
    const pub = await new Client(srv.url).get(`/api/users/${username}`);
    expect(pub.status).toBe(200);
    expect(JSON.stringify(pub.body)).not.toMatch(/@example\.com|scrypt/);
  });

  it('guest mode works and upgrading keeps the same user id', async () => {
    const c = new Client(srv.url);
    const g = await c.post<{ user: { id: string; isGuest: boolean } }>('/api/auth/guest', { displayName: 'Chotu', ageConfirmed: true });
    expect(g.body.user.isGuest).toBe(true);
    // Persistent/social features need an account.
    expect((await c.get('/api/friends')).status).toBe(403);
    expect((await c.get('/api/me/dashboard')).status).toBe(200);
    const up = await c.post<{ user: { id: string; isGuest: boolean; displayName: string } }>('/api/auth/register', {
      username: 'chotu_real',
      email: 'chotu@example.com',
      password: 'longpassword',
      ageConfirmed: true,
    });
    expect(up.status).toBe(200);
    expect(up.body.user).toMatchObject({ id: g.body.user.id, isGuest: false, displayName: 'Chotu' });
    expect((await c.get('/api/friends')).status).toBe(200);
  });

  it('password reset: one-time, expiring token; old sessions revoked', async () => {
    const { client, username } = await registerUser(srv.url);
    const r = await new Client(srv.url).post('/api/auth/forgot', { email: `${username}@example.com` });
    expect(r.status).toBe(200);
    // Unknown emails get the identical response.
    expect((await new Client(srv.url).post('/api/auth/forgot', { email: 'nobody@example.com' })).body).toEqual(r.body);
    const mail = srv.mail.find((m) => m.to === `${username}@example.com`)!;
    const token = /token=([\w-]+)/.exec(mail.text)![1]!;
    const fresh = new Client(srv.url);
    expect((await fresh.post('/api/auth/reset', { token, password: 'brand new password' })).status).toBe(200);
    expect((await fresh.post('/api/auth/reset', { token, password: 'another password' })).status).toBe(400);
    expect((await client.get<{ user: null }>('/api/auth/me')).body.user).toBeNull(); // old session revoked
    expect((await new Client(srv.url).post('/api/auth/login', { identifier: username, password: 'brand new password' })).status).toBe(200);
  });

  it('rejects cross-origin and non-JSON state-changing requests', async () => {
    const res = await fetch(`${srv.url}/api/auth/guest`, { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{"displayName":"x","ageConfirmed":true}' });
    expect(res.status).toBe(403);
    const form = await fetch(`${srv.url}/api/auth/guest`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'displayName=x' });
    expect(form.status).toBe(415);
  });

  it('lets a user permanently delete their account', async () => {
    const { client, username } = await registerUser(srv.url);
    expect((await client.req('DELETE', '/api/me')).status).toBe(401); // an open laptop isn't enough
    expect((await client.req('DELETE', '/api/me', { password: 'correct horse battery' })).status).toBe(200);
    expect((await client.get<{ user: null }>('/api/auth/me')).body.user).toBeNull();
    expect((await new Client(srv.url).get(`/api/users/${username}`)).status).toBe(404);
    expect((await new Client(srv.url).post('/api/auth/login', { identifier: username, password: 'correct horse battery' })).status).toBe(401);
  });

  it('reports Google sign-in as disabled without credentials', async () => {
    expect((await new Client(srv.url).get('/api/auth/providers')).body).toMatchObject({ google: false });
    expect((await new Client(srv.url).get('/api/auth/google')).status).toBe(404);
  });
});
