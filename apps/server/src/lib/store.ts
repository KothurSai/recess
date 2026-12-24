import { Redis } from 'ioredis';

/**
 * Tiny key/value abstraction for ephemeral state (live room snapshots, presence).
 * Uses Redis when REDIS_URL is configured; otherwise an in-process map so local
 * development needs nothing beyond Postgres. Values are JSON strings.
 */
export interface EphemeralStore {
  readonly kind: 'redis' | 'memory';
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  /** Add one and return the new count; the count disappears `ttlSeconds` after the first. */
  incr(key: string, ttlSeconds: number): Promise<number>;
  keys(prefix: string): Promise<string[]>;
  close(): Promise<void>;
}

export class MemoryStore implements EphemeralStore {
  readonly kind = 'memory' as const;
  private data = new Map<string, { v: string; exp: number | null }>();
  async get(key: string) {
    const e = this.data.get(key);
    if (!e) return null;
    if (e.exp !== null && e.exp < Date.now()) {
      this.data.delete(key);
      return null;
    }
    return e.v;
  }
  async set(key: string, value: string, ttl?: number) {
    this.data.set(key, { v: value, exp: ttl ? Date.now() + ttl * 1000 : null });
  }
  async del(key: string) {
    this.data.delete(key);
  }
  async incr(key: string, ttl: number) {
    const n = Number((await this.get(key)) ?? 0) + 1;
    this.data.set(key, { v: String(n), exp: n === 1 ? Date.now() + ttl * 1000 : this.data.get(key)!.exp });
    if (this.data.size > 20_000) for (const [k, e] of this.data) if (e.exp !== null && e.exp < Date.now()) this.data.delete(k);
    return n;
  }
  async keys(prefix: string) {
    return [...this.data.keys()].filter((k) => k.startsWith(prefix));
  }
  async close() {
    // Nothing to release; keeping data lets tests simulate a restart with the same store.
  }
}

export class RedisStore implements EphemeralStore {
  readonly kind = 'redis' as const;
  constructor(private redis: Redis, private ns = 'recess:') {}
  async get(key: string) {
    return this.redis.get(this.ns + key);
  }
  async set(key: string, value: string, ttl?: number) {
    if (ttl) await this.redis.set(this.ns + key, value, 'EX', ttl);
    else await this.redis.set(this.ns + key, value);
  }
  async del(key: string) {
    await this.redis.del(this.ns + key);
  }
  async incr(key: string, ttl: number) {
    const n = await this.redis.incr(this.ns + key);
    if (n === 1) await this.redis.expire(this.ns + key, ttl);
    return n;
  }
  async keys(prefix: string) {
    const out: string[] = [];
    let cursor = '0';
    do {
      const [next, batch] = await this.redis.scan(cursor, 'MATCH', `${this.ns}${prefix}*`, 'COUNT', 200);
      cursor = next;
      out.push(...batch.map((k) => k.slice(this.ns.length)));
    } while (cursor !== '0');
    return out;
  }
  async close() {
    await this.redis.quit();
  }
}

export async function createStore(url: string | undefined, log: { warn(msg: string): void; info(msg: string): void }): Promise<EphemeralStore> {
  if (!url) {
    log.info('REDIS_URL not set – using in-memory ephemeral store (single instance only)');
    return new MemoryStore();
  }
  const redis = new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: true });
  redis.on('error', (e) => log.warn(`Redis: ${e.message}`)); // it reconnects by itself
  try {
    await redis.connect();
    await redis.ping();
    log.info('Connected to Redis');
    return new RedisStore(redis);
  } catch (e) {
    log.warn(`Redis unavailable (${(e as Error).message}) – falling back to in-memory store`);
    redis.disconnect();
    return new MemoryStore();
  }
}
