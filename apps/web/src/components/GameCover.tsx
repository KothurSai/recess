import clsx from 'clsx';
import { CATEGORY_LABELS, type GameMeta } from '@recess/shared';
import { Doodle, accentClass } from './Doodle';

/** An exercise-book cover: solid colour, name label sticker, doodle. */
export function GameCover({ meta, tilt = 0, compact, badge }: { meta: GameMeta; tilt?: number; compact?: boolean; badge?: React.ReactNode }) {
  return (
    <article
      className={clsx(
        'group relative flex flex-col overflow-hidden rounded-[18px] text-[#1e2b5c] shadow-ink transition duration-200 hover:-translate-y-1.5 hover:rotate-0 hover:shadow-[0_14px_28px_-14px_rgb(30_43_92/0.55)]',
        accentClass[meta.accent],
        compact ? 'aspect-square p-3' : 'aspect-[3/4] p-4',
      )}
      style={{ transform: `rotate(${tilt}deg)` }}
    >
      {/* Book spine */}
      <span aria-hidden className="absolute inset-y-0 left-0 w-3 bg-black/10" />
      <div className="relative ml-2 rounded-lg bg-white/90 px-3 py-2 shadow-sm">
        <p className={clsx('font-display font-extrabold leading-tight', compact ? 'text-base' : 'text-lg')}>{meta.name}</p>
        {!compact && <p className="text-xs font-semibold opacity-70">{CATEGORY_LABELS[meta.category]}, {meta.minPlayers === meta.maxPlayers ? meta.minPlayers : `${meta.minPlayers}–${meta.maxPlayers}`} players</p>}
      </div>
      <div className={clsx('relative mx-auto mt-auto transition duration-300 group-hover:-rotate-6 group-hover:scale-110 motion-reduce:transition-none', compact ? 'size-14' : 'size-32')}>
        <Doodle gameId={meta.id} />
      </div>
      {/* A sheen that sweeps across the cover on hover */}
      <span aria-hidden className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/35 to-transparent transition duration-700 group-hover:translate-x-full motion-reduce:hidden" />
      {badge && <div className="absolute right-3 top-3">{badge}</div>}
    </article>
  );
}
