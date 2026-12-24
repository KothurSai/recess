/** Tracks which users have at least one live socket. Single-instance, in-memory. */
export class Presence {
  private sockets = new Map<string, number>();

  connect(userId: string): boolean {
    const n = (this.sockets.get(userId) ?? 0) + 1;
    this.sockets.set(userId, n);
    return n === 1; // first socket → came online
  }

  disconnect(userId: string): boolean {
    const n = (this.sockets.get(userId) ?? 1) - 1;
    if (n <= 0) {
      this.sockets.delete(userId);
      return true; // last socket → went offline
    }
    this.sockets.set(userId, n);
    return false;
  }

  /** How many connections someone has open. */
  connections(userId: string) {
    return this.sockets.get(userId) ?? 0;
  }

  isOnline(userId: string) {
    return this.sockets.has(userId);
  }

  count() {
    return this.sockets.size;
  }
}
