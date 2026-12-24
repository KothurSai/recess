import type { CSSProperties, ReactNode } from 'react';
import clsx from 'clsx';
import { gearLook, type GearLook, type RoomSnapshot } from '@recess/shared';

/** The gear a player has equipped for the game being played. */
export const gearOf = (snap: Pick<RoomSnapshot, 'players' | 'gameId'>, id: string | null | undefined): GearLook | null =>
  gearLook(snap.players.find((p) => p.id === id)?.cosmetics?.gear?.[snap.gameId]);

/**
 * Emblems for a set of players, leaving out any two that match so pieces can always be told apart.
 */
export function emblems(snap: Pick<RoomSnapshot, 'players' | 'gameId'>, ids: readonly string[]): Record<string, string | undefined> {
  const e = Object.fromEntries(ids.map((id) => [id, gearOf(snap, id)?.emblem]));
  return Object.fromEntries(ids.map((id) => [id, ids.some((o) => o !== id && e[o] === e[id]) ? undefined : e[id]]));
}

export function Emblem({ look, size = 20, className }: { look: GearLook | null; size?: number; className?: string }) {
  if (!look) return null;
  return (
    <span className={clsx('inline-grid shrink-0 place-items-center rounded-full', className)} style={{ width: size, height: size, fontSize: size * 0.62, background: `${look.accent}2e`, boxShadow: `inset 0 0 0 1.5px ${look.accent}` }} aria-hidden>
      {look.emblem}
    </span>
  );
}

/** Dresses the table around a board in its owner's gear pattern. Purely decorative. */
export function Table({ look, className, children }: { look: GearLook | null; className?: string; children?: ReactNode }) {
  return (
    <div className={clsx(look && `table-dressed pattern-${look.pattern}`, className)} style={look ? ({ ['--accent']: look.accent } as CSSProperties) : undefined}>
      {children}
    </div>
  );
}
