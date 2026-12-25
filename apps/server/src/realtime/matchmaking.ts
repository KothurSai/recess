import { getGame, type BotLevel, type PublicUser, type QueueStatus } from '@recess/shared';
import type { RoomManager } from '../rooms/RoomManager.js';

type QueueUser = Omit<PublicUser, 'level'>;
interface Waiting { user: QueueUser; since: number; offered: boolean; timer: NodeJS.Timeout }

/**
 * “Find an opponent”: always one against one, with whoever else is looking for the same game.
 * If nobody turns up within `offerMs` (plus up to a second), the player is offered a public lobby or a
 * bot (and keeps their place in the queue until they pick one). A user can wait in only one queue at a time.
 */
export class Matchmaker {
  private queues = new Map<string, Waiting[]>();
  private userQueue = new Map<string, string>();

  constructor(
    private rooms: RoomManager,
    private notify: { status(userId: string, s: QueueStatus | null): void; matched(userId: string, code: string): void },
    private isBlocked: (a: string, b: string) => Promise<boolean>,
    private offerMs = 7_000,
  ) {}

  queuedFor(userId: string) {
    return this.userQueue.get(userId) ?? null;
  }

  private check(user: QueueUser, gameId: string) {
    const mod = getGame(gameId);
    if (!mod) throw new Error('That game isn’t available yet');
    this.rooms.assertNotPlaying(user.id);
    return mod;
  }

  async join(user: QueueUser, gameId: string): Promise<{ matched: string | null }> {
    const mod = this.check(user, gameId);
    if (mod.meta.privateOnly) throw new Error(`${mod.meta.name} is for friends only — create a private room and share the code, or play it with a bot`);
    if (mod.meta.minPlayers > 2) throw new Error(`${mod.meta.name} needs at least ${mod.meta.minPlayers} players. Join a public lobby instead.`);
    this.leave(user.id);
    const code = await this.findPeople(user, gameId);
    if (code) return { matched: code };
    // The search awaited: the player may have started something else meanwhile.
    this.check(user, gameId);
    this.leave(user.id);
    const q = this.queues.get(gameId) ?? [];
    const w: Waiting = { user, since: Date.now(), offered: false, timer: setTimeout(() => this.offer(user.id), this.offerMs + Math.min(1000, this.offerMs / 7) * Math.random()) };
    q.push(w);
    this.queues.set(gameId, q);
    this.userQueue.set(user.id, gameId);
    this.broadcast(gameId);
    return { matched: null };
  }

  /** The player chose a bot. Anyone real who is free right now still comes first. */
  async playBot(user: QueueUser, gameId: string, level?: BotLevel): Promise<{ code: string; person: boolean }> {
    const mod = this.check(user, gameId);
    if (!mod.meta.privateOnly) {
      const code = await this.findPeople(user, gameId);
      if (code) return { code, person: true };
    }
    this.leave(user.id);
    this.check(user, gameId);
    return { code: await this.rooms.createWithBots(user, gameId, level), person: false };
  }

  /** Pair up with someone in the queue. Returns the room code when a game is on. */
  private async findPeople(user: QueueUser, gameId: string): Promise<string | null> {
    if (getGame(gameId)!.meta.minPlayers > 2) return null;
    for (const w of [...(this.queues.get(gameId) ?? [])]) {
      if (w.user.id === user.id || (await this.isBlocked(user.id, w.user.id))) continue;
      if (this.rooms.inActiveGame(user.id)) return null;
      // Re-check after the await: they must still be waiting and free.
      if (!this.queues.get(gameId)?.includes(w) || this.rooms.inActiveGame(w.user.id)) continue;
      const pair = [w.user, user];
      for (const u of pair) this.leave(u.id);
      const code = await this.rooms.createMatched(pair, gameId);
      for (const u of pair) this.notify.matched(u.id, code);
      return code;
    }
    return null;
  }

  private offer(userId: string) {
    const gameId = this.userQueue.get(userId);
    const w = gameId ? this.queues.get(gameId)?.find((x) => x.user.id === userId) : undefined;
    if (!w) return;
    w.offered = true;
    this.broadcast(gameId!);
  }

  leave(userId: string) {
    const gameId = this.userQueue.get(userId);
    if (!gameId) return;
    const q = this.queues.get(gameId) ?? [];
    clearTimeout(q.find((w) => w.user.id === userId)?.timer);
    this.queues.set(gameId, q.filter((w) => w.user.id !== userId));
    this.userQueue.delete(userId);
    this.notify.status(userId, null);
    this.broadcast(gameId);
  }

  waitingCounts(): Record<string, number> {
    return Object.fromEntries([...this.queues].map(([g, q]) => [g, q.length]));
  }

  shutdown() {
    for (const q of this.queues.values()) for (const w of q) clearTimeout(w.timer);
  }

  private broadcast(gameId: string) {
    const q = this.queues.get(gameId) ?? [];
    q.forEach((w, i) => this.notify.status(w.user.id, { gameId, waiting: q.length, position: i + 1, since: w.since, offerBot: w.offered }));
  }
}
