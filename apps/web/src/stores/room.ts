import { create } from 'zustand';
import type { ChatMessage, MatchReward, QueueStatus, RoomSnapshot } from '@recess/shared';
import { emit, newActionId } from '@/lib/socket';
import { play } from '@/lib/sound';
import { useUi } from './ui';

interface RoomState {
  snap: RoomSnapshot | null;
  chat: ChatMessage[];
  /** serverNow - clientNow, refreshed on every snapshot (for accurate countdowns). */
  clockOffset: number;
  connected: boolean;
  pending: boolean;
  queue: QueueStatus | null;
  /** Coins/XP from the match that just ended (registered players). */
  reward: MatchReward | null;
  /** Emoji reactions currently floating over the board. */
  reactions: { id: string; from: string; emoji: string; x: number }[];
  setReward(r: MatchReward | null): void;
  addReaction(r: { id: string; from: string; emoji: string }): void;
  apply(s: RoomSnapshot): void;
  addChat(m: ChatMessage): void;
  setChat(m: ChatMessage[]): void;
  setConnected(v: boolean): void;
  setQueue(q: RoomState['queue']): void;
  clear(): void;
  /** Send a game action. Returns true when the server accepted it. */
  act(action: unknown): Promise<boolean>;
  /** Fire-and-forget action for high-frequency input (movement, pen strokes): no spinner, no sound. */
  send(action: unknown): void;
}

export const useRoom = create<RoomState>((set, get) => ({
  snap: null,
  chat: [],
  clockOffset: 0,
  connected: false,
  pending: false,
  queue: null,
  reward: null,
  reactions: [],
  setReward(r) {
    set({ reward: r });
  },
  addReaction(r) {
    const item = { ...r, x: 10 + Math.random() * 80 };
    set({ reactions: [...get().reactions, item].slice(-24) });
    setTimeout(() => set({ reactions: get().reactions.filter((x) => x.id !== r.id) }), 2600);
  },
  apply(s) {
    const cur = get().snap;
    // Drop out-of-order updates for the same room.
    if (cur && cur.code === s.code && s.version < cur.version) return;
    // A new game starting clears the last match's reward.
    const newGame = cur && cur.code === s.code && cur.status !== 'playing' && s.status === 'playing';
    set({ snap: s, clockOffset: s.serverNow - Date.now(), ...(cur?.code !== s.code ? { chat: [], reward: null } : {}), ...(newGame ? { reward: null } : {}) });
  },
  addChat(m) {
    set({ chat: [...get().chat.filter((c) => c.id !== m.id), m].slice(-60) });
  },
  setChat(m) {
    set({ chat: m });
  },
  setConnected(v) {
    set({ connected: v });
  },
  setQueue(q) {
    set({ queue: q });
  },
  clear() {
    set({ snap: null, chat: [], reward: null, reactions: [] });
  },
  async act(action) {
    set({ pending: true });
    const res = await emit('game:action', { actionId: newActionId(), action });
    set({ pending: false });
    if (!res.ok) {
      play('error');
      useUi.getState().toast({ title: res.error, tone: 'bad' });
      return false;
    }
    play('move');
    window.dispatchEvent(new Event('recess:moved'));
    return true;
  },
  send(action) {
    void emit('game:action', { actionId: newActionId(), action }).then((res) => {
      if (!res.ok && !/not your|wait|not now|too soon/i.test(res.error ?? '')) useUi.getState().toast({ title: res.error, tone: 'bad' });
    });
  },
}));

/** Server-synchronised "now". */
export const serverNow = () => Date.now() + useRoom.getState().clockOffset;
