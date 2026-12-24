import { getGame, type PublicUser, type QueueStatus } from '@recess/shared';
import type { RoomManager } from '../rooms/RoomManager.js';

type QueueUser = Omit<PublicUser, 'level'>;
interface Waiting { user: QueueUser; since: number; offered: boolean; timer: NodeJS.Timeout }

/**
 * Quick Play. People come first: an open public lobby for the game, then anyone else waiting.
 * If nobody turns up within `offerMs`, the player is offered a bot (and keeps their place in
 * the queue until they take it). A user can wait in only one queue at a time.
 */
export class Matchmaker {
  private queues = new Map<string, Waiting[]>();
  private userQueue = new Map<string, string>();

  constructor(
    private rooms: RoomManager,
    private notify: { status(userId: string, s: QueueStatus | null): void; matched(userId: string, code: string): void },
    private isBlocked: (a: string, b: string) => Promise<boolean>,
    private offerMs = 12_000,
  ) {}

  queuedFor(userId: string) {
    return this.userQueue.get(userId) ?? null;
  }

  private check(user: QueueUser, gameId: string) {
    const mod = getGame(gameId);
    if (!mod) throw new Error('That game isn’t available yet');
    const active = this.rooms.inActiveGame(user.id);
    if (active) throw new Error(`You’re still in a game (room ${active})`);
    return mod;
  }

  async join(user: QueueUser, gameId: string): Promise<{ matched: string | null }> {
    const mod = this.check(user, gameId);
    if (mod.meta.privateOnly) throw new Error(`${mod.meta.name} is for friends only — create a private room and share the code, or play it with a bot`);
    this.leave(user.id);
    const code = await this.findPeople(user, gameId);
    if (code) return { matched: code };
    // The search awaited: the player may have started something else meanwhile.
    this.check(user, gameId);
    this.leave(user.id);
    const q = this.queues.get(gameId) ?? [];
    const w: Waiting = { user, since: Date.now(), offered: false, timer: setTimeout(() => this.offer(user.id), this.offerMs) };
    q.push(w);
    this.queues.set(gameId, q);
    this.userQueue.set(user.id, gameId);
    this.broadcast(gameId);
    return { matched: null };
  }

  /** The player chose a bot. Anyone real who is free right now still comes first. */
  async playBot(user: QueueUser, gameId: string): Promise<{ code: string; person: boolean }> {
    const mod = this.check(user, gameId);
    if (!mod.meta.privateOnly) {
      const code = await this.findPeople(user, gameId);
      if (code) return { code, person: true };
    }
    this.leave(user.id);
    this.check(user, gameId);
    return { code: await this.rooms.createWithBots(user, gameId), person: false };
  }

  /** Try an open lobby, then the queue. Returns the room code when a game with people is on. */
  private async findPeople(user: QueueUser, gameId: string): Promise<string | null> {
    const need = getGame(gameId)!.meta.minPlayers;
    for (const r of this.rooms.listPublic().filter((x) => x.gameId === gameId && x.hostOnline)) {
      try {
        await this.rooms.join(user, r.code);
        this.leave(user.id);
        this.notify.matched(user.id, r.code);
        return r.code;
      } catch {
        // Blocked, filled up or closed in the meantime: try the next one.
      }
    }
    const partners: Waiting[] = [];
    for (const w of [...(this.queues.get(gameId) ?? [])]) {
      if (partners.length >= Math.max(1, need - 1)) break;
      if (w.user.id !== user.id && !(await this.isBlocked(user.id, w.user.id))) partners.push(w);
    }
    // Re-validate after the awaits: everyone must still be waiting and free.
    const still = partners.filter((w) => this.queues.get(gameId)?.includes(w) && !this.rooms.inActiveGame(w.user.id));
    if (still.length < Math.max(1, need - 1) || this.rooms.inActiveGame(user.id)) return null;
    const everyone = [...still.map((w) => w.user), user];
    for (const u of everyone) this.leave(u.id);
    const code = this.rooms.create(everyone[0]!, gameId, false);
    for (const u of everyone.slice(1)) await this.rooms.join(u, code);
    this.rooms.forceStart(code);
    for (const u of everyone) this.notify.matched(u.id, code);
    return code;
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
