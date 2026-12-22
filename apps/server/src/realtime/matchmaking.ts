import { getGame, type PublicUser } from '@recess/shared';
import type { RoomManager } from '../rooms/RoomManager.js';

type QueueUser = Omit<PublicUser, 'level'>;

/**
 * Quick Play matchmaking: one FIFO queue per game. As soon as two players are
 * waiting they're placed in a fresh public room and the game starts immediately.
 * A user can wait in only one queue at a time.
 */
export class Matchmaker {
  private queues = new Map<string, QueueUser[]>();
  private userQueue = new Map<string, string>();

  constructor(
    private rooms: RoomManager,
    private notify: {
      status(userId: string, s: { gameId: string; waiting: number; position: number } | null): void;
      matched(userId: string, code: string): void;
    },
    private isBlocked: (a: string, b: string) => Promise<boolean>,
  ) {}

  queuedFor(userId: string) {
    return this.userQueue.get(userId) ?? null;
  }

  async join(user: QueueUser, gameId: string) {
    const mod = getGame(gameId);
    if (!mod) throw new Error('That game isn’t available yet');
    if (mod.meta.privateOnly) throw new Error(`${mod.meta.name} is for friends only — create a private room and share the code`);
    const active = this.rooms.inActiveGame(user.id);
    if (active) throw new Error(`You’re still in a game (room ${active})`);
    this.leave(user.id);
    const q = this.queues.get(gameId) ?? [];
    // Find the first waiting player that hasn't blocked / been blocked by this user.
    let partnerIdx = -1;
    for (let i = 0; i < q.length; i++) {
      if (!(await this.isBlocked(user.id, q[i]!.id))) {
        partnerIdx = i;
        break;
      }
    }
    // Re-validate after the await.
    const current = this.queues.get(gameId) ?? [];
    const partner = partnerIdx >= 0 ? q[partnerIdx] : undefined;
    if (partner && current.includes(partner) && !this.rooms.inActiveGame(partner.id)) {
      current.splice(current.indexOf(partner), 1);
      this.userQueue.delete(partner.id);
      this.broadcast(gameId);
      const code = this.rooms.create(partner, gameId, false);
      await this.rooms.join(user, code);
      this.rooms.forceStart(code);
      this.notify.status(partner.id, null);
      this.notify.status(user.id, null);
      this.notify.matched(partner.id, code);
      this.notify.matched(user.id, code);
      return { matched: code };
    }
    current.push(user);
    this.queues.set(gameId, current);
    this.userQueue.set(user.id, gameId);
    this.broadcast(gameId);
    return { matched: null };
  }

  leave(userId: string) {
    const gameId = this.userQueue.get(userId);
    if (!gameId) return;
    const q = this.queues.get(gameId) ?? [];
    this.queues.set(gameId, q.filter((u) => u.id !== userId));
    this.userQueue.delete(userId);
    this.notify.status(userId, null);
    this.broadcast(gameId);
  }

  waitingCounts(): Record<string, number> {
    return Object.fromEntries([...this.queues].map(([g, q]) => [g, q.length]));
  }

  private broadcast(gameId: string) {
    const q = this.queues.get(gameId) ?? [];
    q.forEach((u, i) => this.notify.status(u.id, { gameId, waiting: q.length, position: i + 1 }));
  }
}
