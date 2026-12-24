import { useSyncExternalStore } from 'react';

/** The shop item a player is saving for. Kept on this device. */
const KEY = 'recess-goal';
const subs = new Set<() => void>();
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const setGoal = (id: string | null) => {
  try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); } catch { /* private mode */ }
  subs.forEach((f) => f());
};
export const useGoal = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), read, () => null);
