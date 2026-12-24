import type { Transition } from 'framer-motion';

/**
 * One motion language for the whole app. Three springs and one curve, named by what they're for,
 * so every surface moves like it belongs to the same set of objects.
 */
export const ease = [0.16, 1, 0.3, 1] as const;
export const spring = {
  /** Small things that answer a tap: chips, marks, badges. */
  snap: { type: 'spring', stiffness: 520, damping: 28, mass: 0.7 },
  /** Things that land and stay: cards, tokens, panels. */
  settle: { type: 'spring', stiffness: 260, damping: 26 },
  /** Things with weight: discs, trophies, the versus cards. */
  heavy: { type: 'spring', stiffness: 170, damping: 20, mass: 1.1 },
} satisfies Record<string, Transition>;

export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
