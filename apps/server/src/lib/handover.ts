import { randomUUID } from 'node:crypto';
import type { EphemeralStore } from './store.js';

const KEY = 'owner';
const TTL_SECONDS = 15;
const BEAT_MS = 5000;

/**
 * Live rooms belong to exactly one server process. Zero-downtime deploys briefly run the old
 * and new versions side by side; if both ran the same room, timers would fire twice and players
 * would come back to stale state. So the running instance holds an "owner" key in Redis, and a new
 * one restores rooms only once that key is released (clean shutdown) or expires (crash).
 */
export class Handover {
  ready = false;
  private id = randomUUID();
  private timer: NodeJS.Timeout | null = null;
  private waiters: (() => void)[] = [];

  constructor(private store: EphemeralStore, private onAcquire: () => Promise<void>, private log: { info(m: string): void; warn(o: object, m: string): void }) {}

  /** Take over now if nobody owns the rooms; otherwise keep trying in the background. */
  async start() {
    if (await this.tryAcquire()) return;
    this.log.info('Another instance still owns the live rooms - waiting for it to hand over');
    const poll = async () => {
      if (!(await this.tryAcquire())) this.schedule(poll, 1000);
    };
    this.schedule(poll, 1000);
  }

  /** Resolves when ready, or after `ms`. */
  wait(ms: number): Promise<void> {
    if (this.ready) return Promise.resolve();
    return new Promise((resolve) => {
      const t = setTimeout(resolve, ms);
      this.waiters.push(() => (clearTimeout(t), resolve()));
    });
  }

  /** Call after the final snapshots are written. */
  async release() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.ready) await this.store.del(KEY).catch(() => undefined);
  }

  private schedule(fn: () => Promise<void>, ms: number) {
    this.timer = setTimeout(() => void fn().catch((e: Error) => this.log.warn({ err: e.message }, 'room hand-over check failed')), ms);
    this.timer.unref();
  }

  private async tryAcquire(): Promise<boolean> {
    try {
      const owner = await this.store.get(KEY);
      if (owner && owner !== this.id) return false;
      await this.store.set(KEY, this.id, TTL_SECONDS);
      // Two instances could race for a free key: the last writer wins, so confirm it's still ours.
      if (this.store.kind === 'redis') {
        await new Promise((r) => setTimeout(r, 150));
        if ((await this.store.get(KEY)) !== this.id) return false;
      }
    } catch (e) {
      this.log.warn({ err: (e as Error).message }, 'snapshot store unavailable - starting without saved rooms');
    }
    await this.onAcquire();
    this.ready = true;
    for (const w of this.waiters.splice(0)) w();
    const beat = async () => {
      await this.store.set(KEY, this.id, TTL_SECONDS).catch(() => undefined);
      this.schedule(beat, BEAT_MS);
    };
    this.schedule(beat, BEAT_MS);
    return true;
  }
}
