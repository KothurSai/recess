import type { CSSProperties, ReactNode } from 'react';
import clsx from 'clsx';
import { gearLook, shopItem, type Cosmetics, type GearLook, type RoomSnapshot } from '@recess/shared';
import { Sticker } from './Sticker';

/** The gear a player has equipped for the game being played. */
export const gearOf = (snap: Pick<RoomSnapshot, 'players' | 'gameId'>, id: string | null | undefined): GearLook | null =>
  gearLook(snap.players.find((p) => p.id === id)?.cosmetics?.gear?.[snap.gameId]);

/** The style key of an equipped item, e.g. "arcade" for the table in that slot. */
export const lookOf = (c: Cosmetics | undefined, slot: 'table' | 'effect' | 'plate' | 'sound' | 'celebration'): string | null => shopItem(c?.[slot])?.look ?? null;

/**
 * Emblems for a set of players, leaving out any two that match so pieces can always be told apart.
 */
export function emblems(snap: Pick<RoomSnapshot, 'players' | 'gameId'>, ids: readonly string[]): Record<string, string | undefined> {
  const e = Object.fromEntries(ids.map((id) => [id, gearOf(snap, id)?.emblem]));
  return Object.fromEntries(ids.map((id) => [id, ids.some((o) => o !== id && e[o] === e[id]) ? undefined : e[id]]));
}

export function Emblem({ look, size = 20, className }: { look: GearLook | null; size?: number; className?: string }) {
  return look && <Sticker e={look.emblem} size={size * 1.25} className={className} />;
}

/** Dresses the table around a board in its owner's gear pattern. Purely decorative. */
export function Table({ look, className, children }: { look: GearLook | null; className?: string; children?: ReactNode }) {
  return (
    <div className={clsx(look && `table-dressed pattern-${look.pattern}`, className)} style={look ? ({ ['--accent']: look.accent } as CSSProperties) : undefined}>
      {children}
    </div>
  );
}

/** The banner of your gear across the top of the table. */
export function GearBanner({ look, className }: { look: GearLook | null; className?: string }) {
  if (!look) return null;
  return (
    <Table look={look} className={clsx('relative flex items-center justify-between overflow-hidden border-b-2 border-[var(--edge)] px-3', className)}>
      {Array.from({ length: 7 }, (_, i) => <Sticker key={i} e={look.emblem} size={i === 3 ? 40 : 26} className={clsx(i % 2 ? 'rotate-12' : '-rotate-12', (i === 1 || i === 5) && 'max-sm:hidden')} />)}
    </Table>
  );
}
