import { create } from 'zustand';

/** Good news, shown one at a time in the middle of the screen: badges, levels, new gear. */
export interface Moment { id: number; kind: 'badge' | 'level' | 'mastery'; title: string; body?: string; icon: string }
interface S { queue: Moment[]; /** A celebration is on stage: wait. */ hold: boolean; packet: boolean; push(m: Omit<Moment, 'id'>): void; shift(): void; setHold(v: boolean): void; setPacket(v: boolean): void }
let n = 1;
export const useMoments = create<S>((set, get) => ({
  queue: [],
  hold: false,
  packet: false,
  push: (m) => set({ queue: [...get().queue, { ...m, id: n++ }].slice(-8) }),
  shift: () => set({ queue: get().queue.slice(1) }),
  setHold: (hold) => set({ hold }),
  /** The packet opener is on screen. */
  setPacket: (packet) => set({ packet }),
}));
