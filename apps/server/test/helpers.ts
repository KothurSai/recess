import { io as ioc, type Socket } from 'socket.io-client';
import { sql } from 'drizzle-orm';
import type { AddressInfo } from 'node:net';
import type { RoomSnapshot } from '@recess/shared';
import { buildApp, type BuiltApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db/client.js';
import { MemoryStore } from '../src/lib/store.js';

export const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgres://recess:recess@localhost:5432/recess_test';

export async function resetDb() {
  const { db, close } = await createDb(TEST_DB, 1);
  await db.execute(sql`
    do $$ begin
      if exists (select 1 from information_schema.tables where table_name = 'users') then
        truncate users, matches, game_rooms, leaderboard_entries restart identity cascade;
      end if;
    end $$;`);
  await close();
}

export interface TestServer {
  built: BuiltApp;
  url: string;
  mail: { to: string; subject: string; text: string }[];
  close(): Promise<void>;
}

export async function startServer(env: Record<string, string> = {}, store = new MemoryStore()): Promise<TestServer> {
  const cfg = loadConfig({ NODE_ENV: 'test', DATABASE_URL: TEST_DB, WEB_ORIGIN: 'http://localhost:5173', REDIS_URL: '', ...env } as never);
  const built = await buildApp({ ...cfg, REDIS_URL: undefined }, { store });
  const mail: TestServer['mail'] = [];
  (built.deps.mailer as { send: unknown }).send = async (to: string, subject: string, text: string) => void mail.push({ to, subject, text });
  await built.app.listen({ port: 0, host: '127.0.0.1' });
  const port = (built.app.server.address() as AddressInfo).port;
  return { built, url: `http://127.0.0.1:${port}`, mail, close: () => built.close() };
}

/** Minimal cookie-jar HTTP client. */
export class Client {
  cookie = '';
  constructor(public base: string) {}
  async req<T = Record<string, unknown>>(method: string, path: string, body?: unknown): Promise<{ status: number; body: T }> {
    const res = await fetch(this.base + path, {
      method,
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(this.cookie ? { cookie: this.cookie } : {}), origin: 'http://localhost:5173' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.getSetCookie();
    for (const c of set) {
      const [pair] = c.split(';');
      if (pair!.startsWith('recess_sid=')) this.cookie = pair!.endsWith('=') ? '' : pair!;
    }
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : {}) as T };
  }
  get = <T = Record<string, unknown>>(p: string) => this.req<T>('GET', p);
  post = <T = Record<string, unknown>>(p: string, b: unknown = {}) => this.req<T>('POST', p, b);
  patch = <T = Record<string, unknown>>(p: string, b: unknown = {}) => this.req<T>('PATCH', p, b);
}

let n = 0;
export async function registerUser(base: string, name?: string) {
  const c = new Client(base);
  const username = name ?? `user${Date.now() % 100000}${n++}`;
  const r = await c.post<{ user: { id: string } }>('/api/auth/register', { username, email: `${username}@example.com`, password: 'correct horse battery', ageConfirmed: true });
  if (r.status !== 201) throw new Error(`register failed ${r.status} ${JSON.stringify(r.body)}`);
  return { client: c, id: r.body.user.id, username };
}

export interface Player {
  socket: Socket;
  id: string;
  last: RoomSnapshot | null;
  snaps: RoomSnapshot[];
  emit<T = unknown>(event: string, payload?: unknown): Promise<{ ok: boolean; error?: string; data?: T }>;
  waitFor(pred: (s: RoomSnapshot) => boolean, ms?: number): Promise<RoomSnapshot>;
  waitEvent<T = unknown>(event: string, ms?: number): Promise<T>;
}

export function connect(base: string, cookie: string, id: string): Promise<Player> {
  return new Promise((resolve, reject) => {
    const socket = ioc(base, { extraHeaders: { cookie }, transports: ['websocket'], reconnection: false, forceNew: true });
    const p: Player = {
      socket,
      id,
      last: null,
      snaps: [],
      emit: (event, payload = {}) => new Promise((res) => socket.emit(event, payload, res)),
      waitFor(pred, ms = 4000) {
        if (p.last && pred(p.last)) return Promise.resolve(p.last);
        return new Promise((res, rej) => {
          const t = setTimeout(() => {
            socket.off('room:state', h);
            rej(new Error(`waitFor timed out; last status=${p.last?.status}`));
          }, ms);
          const h = (s: RoomSnapshot) => {
            if (pred(s)) {
              clearTimeout(t);
              socket.off('room:state', h);
              res(s);
            }
          };
          socket.on('room:state', h);
        });
      },
      waitEvent: (event, ms = 4000) =>
        new Promise((res, rej) => {
          const t = setTimeout(() => rej(new Error(`no ${event}`)), ms);
          socket.once(event, (d: unknown) => {
            clearTimeout(t);
            res(d as never);
          });
        }),
    };
    socket.on('room:state', (s: RoomSnapshot) => {
      if (!p.last || s.version >= p.last.version || s.code !== p.last.code) p.last = s;
      p.snaps.push(s);
    });
    socket.on('connect', () => resolve(p));
    socket.on('connect_error', (e) => reject(e));
  });
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const aid = () => `a-${Math.random().toString(36).slice(2)}-${Date.now()}`;
