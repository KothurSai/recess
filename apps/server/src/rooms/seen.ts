import { remember, seenBy, type Seen, type SeenList } from '@recess/shared';
import type { EphemeralStore } from '../lib/store.js';

/** Games that hand out questions, words or prompts. */
const GAMES = new Set(['would-you-rather', 'truth-or-dare', 'dumb-charades', 'hangman', 'twenty-questions', 'guess-the-drawing', 'type-racer', 'wordle-race', 'name-place-animal-thing', 'chinese-whispers']);
const TTL = 14 * 86_400;
const MAX_LISTS = 3000;

/**
 * Remembers, per player and game, what they've already been given, so a group gets new questions in every rematch and
 * in their next room too. Kept in memory and saved to the store for two weeks after they last played. Only short codes
 * of the questions are stored, not the text.
 */
export class SeenMemory {
  private lists = new Map<string, SeenList>();
  private loaded = new Set<string>();
  private dirty = new Set<string>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private store: EphemeralStore, private warn?: (err: string) => void) {}

  private key = (gameId: string, userId: string) => `seen:${gameId}:${userId}`;

  /** Fetch what's saved for these players. Harmless to call often. */
  async load(gameId: string, userIds: string[]): Promise<void> {
    if (!GAMES.has(gameId)) return;
    await Promise.all(
      userIds.map(async (id) => {
        const k = this.key(gameId, id);
        if (this.loaded.has(k)) return;
        this.loaded.add(k);
        try {
          const raw = await this.store.get(k);
          // They may have been given something while this was loading: that's the latest.
          if (raw) this.lists.set(k, remember(raw.split(' '), this.lists.get(k) ?? []));
        } catch (e) {
          this.loaded.delete(k);
          this.warn?.((e as Error).message);
        }
      }),
    );
    for (const k of this.lists.keys()) {
      if (this.lists.size <= MAX_LISTS) break;
      if (this.dirty.has(k)) continue;
      this.lists.delete(k);
      this.loaded.delete(k);
    }
  }

  for(gameId: string, userIds: string[]): Seen | undefined {
    if (!GAMES.has(gameId)) return undefined;
    const keys = userIds.map((id) => this.key(gameId, id));
    return seenBy(this.lists, keys, () => {
      for (const k of keys) this.dirty.add(k);
      this.timer ??= setTimeout(() => void this.flush(), 3000);
      this.timer.unref();
    });
  }

  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const keys = [...this.dirty];
    this.dirty.clear();
    await Promise.all(keys.map((k) => this.store.set(k, (this.lists.get(k) ?? []).join(' '), TTL).catch((e: Error) => this.warn?.(e.message))));
  }

  /** The account is gone, and so is this. */
  async forget(userId: string): Promise<void> {
    for (const g of GAMES) {
      const k = this.key(g, userId);
      this.lists.delete(k);
      this.loaded.delete(k);
      this.dirty.delete(k);
      await this.store.del(k).catch(() => undefined);
    }
  }
}
