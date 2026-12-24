import { useRef, type PointerEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import { CARD_STATS, CARD_STAT_LABELS, cardFor, type CardStat, type GameMeta } from '@recess/shared';
import { C, INKS, K, SCENES } from './art/scenes';

/** Printed backgrounds, one per shelf, so you can tell a word game from a playground game at a glance. */
const BACK: Record<string, (light: string, deep: string) => string> = {
  playground: (l) => `repeating-conic-gradient(from 0deg at 50% 62%, ${l}66 0 7.5deg, transparent 7.5deg 15deg)`,
  board: (_l, d) => `repeating-conic-gradient(${d}3d 0 25%, transparent 0 50%) 50% 50% / 22cqw 22cqw`,
  paper: (l) => `linear-gradient(${l}80 0.7cqw, transparent 0.7cqw) 0 0 / 9cqw 9cqw, linear-gradient(90deg, ${l}80 0.7cqw, transparent 0.7cqw) 0 0 / 9cqw 9cqw`,
  word: (l) => `repeating-linear-gradient(${l}80 0 0.8cqw, transparent 0.8cqw 9cqw)`,
  party: (l) => `radial-gradient(${l}b0 1.7cqw, transparent 1.9cqw) 0 0 / 11cqw 11cqw, radial-gradient(${l}b0 1.7cqw, transparent 1.9cqw) 5.5cqw 5.5cqw / 11cqw 11cqw`,
};

/** Only the picture: fills whatever box it's given. */
export function GameArt({ meta, className, children }: { meta: Pick<GameMeta, 'id' | 'accent' | 'category'>; className?: string; children?: ReactNode }) {
  const p = INKS[meta.accent] ?? INKS.blue!;
  return (
    <div aria-hidden className={clsx('@container relative overflow-hidden', className)} style={{ backgroundColor: p.bg }}>
      <div className="absolute inset-0" style={{ background: BACK[meta.category]?.(p.light, p.deep) }} />
      <svg viewBox="0 0 300 300" className="cover-art absolute inset-x-0 bottom-0 m-auto h-full w-full overflow-visible">{SCENES[meta.id]?.(p)}</svg>
      {children}
    </div>
  );
}

/** Small square of the picture, for headers and lists. */
export const GameThumb = ({ meta, className }: { meta: GameMeta; className?: string }) => <GameArt meta={meta} className={clsx('shrink-0 rounded-xl ring-2 ring-[#17204a]', className ?? 'size-12')} />;

export type Foil = 0 | 1 | 2 | 3;

/** The card leans towards the pointer. Written straight to CSS variables, so nothing re-renders. */
function useLean() {
  const ref = useRef<HTMLElement>(null);
  return {
    ref,
    onPointerMove(e: PointerEvent) {
      if (e.pointerType !== 'mouse' || !ref.current) return;
      const r = ref.current.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      ref.current.style.setProperty('--rx', `${(-y * 14).toFixed(1)}deg`);
      ref.current.style.setProperty('--ry', `${(x * 16).toFixed(1)}deg`);
      ref.current.style.setProperty('--px', `${((x + 0.5) * 100).toFixed(0)}%`);
      ref.current.style.setProperty('--py', `${((y + 0.5) * 100).toFixed(0)}%`);
    },
    onPointerLeave() {
      for (const v of ['--rx', '--ry']) ref.current?.style.removeProperty(v);
    },
  };
}

/** Longer names get smaller letters, set on up to three lines. */
function titleSize(name: string) {
  const wide = (w: string) => [...w].reduce((n, c) => n + (/[mwMW]/.test(c) ? 1.45 : /[il1 ]/.test(c) ? 0.62 : 1), 0);
  const longest = Math.max(...name.split(' ').map(wide));
  const lines = name.split(' ').length;
  return Math.min(19, 122 / Math.max(longest, 5), lines > 3 ? 13 : lines === 3 ? 15 : 19);
}

/**
 * A game as a printed collectible card: sign-painter lettering over a full picture, with the
 * card number and the two facts people ask about. `foil` is earned by playing (see the album).
 */
export function GameCover({ meta, tilt = 0, compact, badge, foil = 0, stats, pick, picked, won, still }: { meta: GameMeta; tilt?: number; compact?: boolean; badge?: ReactNode; foil?: Foil; stats?: boolean; pick?: (s: CardStat) => void; picked?: CardStat | null; won?: boolean; still?: boolean }) {
  const p = INKS[meta.accent] ?? INKS.blue!;
  const lean = useLean();
  const card = cardFor(meta.id);
  const size = titleSize(meta.name);
  return (
    <article ref={lean.ref} onPointerMove={still ? undefined : lean.onPointerMove} onPointerLeave={lean.onPointerLeave} className={clsx('cover @container group relative select-none', still && 'cover-still')} style={{ '--tilt': `${tilt}deg` } as React.CSSProperties}>
      <div className={clsx('cover-body relative overflow-hidden', foil > 0 && `foil foil-${foil}`)} style={{ aspectRatio: compact ? '1 / 1.12' : stats ? '5 / 7.7' : '5 / 7' }}>
        <div className="cover-face absolute flex flex-col overflow-hidden" style={{ inset: '3.4cqw', borderRadius: '5cqw', backgroundColor: p.bg }}>
          <div className="absolute inset-0" style={{ background: BACK[meta.category]?.(p.light, p.deep) }} />
          {/* Lettering */}
          <p className="cover-title relative z-10 px-[5cqw] pt-[5.5cqw]" style={{ fontSize: `${size}cqw`, color: C, ['--edge' as string]: K }}>
            {meta.name}
          </p>
          {/* Picture */}
          <div className="relative min-h-0 flex-1">
            <svg viewBox="0 0 300 300" preserveAspectRatio="xMidYMax meet" className="cover-art absolute inset-0 size-full overflow-visible" aria-hidden>{SCENES[meta.id]?.(p)}</svg>
          </div>
          {stats && card ? (
            <ul className="relative z-10 grid bg-[#fff6e0] text-[#17204a]" style={{ padding: '2cqw 3cqw', gap: '0.8cqw' }}>
              {CARD_STATS.map((s) => {
                const row = (
                  <>
                    <span style={{ width: '22cqw', textAlign: 'left' }}>{CARD_STAT_LABELS[s]}</span>
                    <span aria-hidden className="mx-[2cqw] h-[2.4cqw] flex-1 overflow-hidden rounded-full bg-[#17204a]/15"><span className="block h-full rounded-full" style={{ width: `${card.stats[s]}%`, background: p.bg }} /></span>
                    <span className="tabular-nums" style={{ minWidth: '9cqw', textAlign: 'right' }}>{card.stats[s]}</span>
                  </>
                );
                const cls = clsx('flex w-full items-center rounded-[2cqw] px-[2.4cqw] font-bold', picked === s && (won === false ? 'bg-[#e2473f] text-white' : won ? 'bg-[#1f9a6a] text-white' : 'bg-[#ffd23f]'));
                const style = { fontSize: '6.2cqw', lineHeight: '8.4cqw' };
                return <li key={s}>{pick ? <button onClick={() => pick(s)} className={clsx(cls, 'stat-pick')} style={style} aria-label={`Play ${CARD_STAT_LABELS[s]}, ${card.stats[s]}`}>{row}</button> : <p className={cls} style={style}>{row}</p>}</li>;
              })}
            </ul>
          ) : (
            !compact && (
              <p className="relative z-10 flex justify-between bg-[#fff6e0] font-bold text-[#17204a]" style={{ fontSize: '5.6cqw', padding: '2cqw 5cqw' }}>
                <span>{meta.minPlayers === meta.maxPlayers ? meta.minPlayers : `${meta.minPlayers}–${meta.maxPlayers}`} players</span>
                <span>{meta.avgMinutes} min</span>
                {card && <span className="cover-no absolute left-1/2 grid -translate-x-1/2 place-items-center" style={{ top: '-6cqw', width: '13cqw', height: '13cqw', fontSize: '6.2cqw', background: p.pop, color: p.pop === '#e2473f' ? C : K }}>{card.no}</span>}
              </p>
            )
          )}
        </div>
        <span aria-hidden className="cover-glare absolute inset-0" />
      </div>
      {badge && <div className="absolute -left-1.5 -top-2.5 z-20">{badge}</div>}
    </article>
  );
}

/** The other side of every card. */
export function CardBack({ className, style, no }: { className?: string; style?: React.CSSProperties; no?: number }) {
  return (
    <div aria-hidden className={clsx('@container', className)} style={style}>
      <div className="cover-body relative" style={{ aspectRatio: '5 / 7' }}>
        <div className="cover-face absolute grid place-items-center overflow-hidden bg-[#1a3799]" style={{ inset: '3.4cqw', borderRadius: '5cqw' }}>
          <div className="absolute inset-0" style={{ background: 'repeating-conic-gradient(from 0deg at 50% 50%, #2f63e6 0 7.5deg, transparent 7.5deg 15deg)' }} />
          {no ? (
            <span className="poster relative" style={{ fontSize: '34cqw' }}>{no}</span>
          ) : (
            <svg viewBox="0 0 40 40" className="relative w-[46%]"><rect x="2.5" y="2.5" width="35" height="35" rx="10" fill="#ffd83f" stroke="#17204a" strokeWidth="2.5" /><path d="M12 28 28 12M12 12l16 16" stroke="#17204a" strokeWidth="5" strokeLinecap="round" /></svg>
          )}
        </div>
      </div>
    </div>
  );
}

/** A wide printed banner for one game: words on the left, its picture filling the right. */
export function GameBanner({ meta, children, className }: { meta: GameMeta; children: ReactNode; className?: string }) {
  const p = INKS[meta.accent] ?? INKS.blue!;
  return (
    <div className={clsx('banner relative isolate overflow-hidden rounded-[28px] border-[3px] border-[#17204a] shadow-[0_5px_0_#17204a]', className)} style={{ backgroundColor: p.bg, ['--on' as string]: ['yellow', 'orange'].includes(meta.accent) ? K : '#fff' }}>
      <div aria-hidden className="@container absolute inset-y-0 right-0 -z-10 w-[min(34rem,72%)]"><div className="absolute inset-0" style={{ background: BACK[meta.category]?.(p.light, p.deep), maskImage: 'linear-gradient(to left, #000 55%, transparent)', WebkitMaskImage: 'linear-gradient(to left, #000 55%, transparent)' }} /></div>
      <div className="grid items-center gap-2 sm:grid-cols-[1fr_minmax(14rem,24rem)]">
        <div className="relative z-10 p-6 sm:p-9">{children}</div>
        <svg viewBox="0 0 300 300" aria-hidden className="mx-auto -mb-1 -mt-6 w-60 overflow-visible sm:mt-3 sm:w-full">{SCENES[meta.id]?.(p)}</svg>
      </div>
    </div>
  );
}

/** A card you don't have yet: only its shape and colour give it away. */
export function LockedCard({ meta }: { meta: GameMeta }) {
  const p = INKS[meta.accent] ?? INKS.blue!;
  return (
    <div aria-hidden className="cover cover-locked @container group">
      <div className="cover-body relative" style={{ aspectRatio: '5 / 7' }}>
        <div className="cover-face absolute overflow-hidden" style={{ inset: '3.4cqw', borderRadius: '5cqw', backgroundColor: p.deep }}>
          <div className="absolute inset-0 opacity-40" style={{ background: BACK[meta.category]?.(p.bg, '#17204a') }} />
          <svg viewBox="0 0 300 300" className="cover-art absolute inset-x-0 bottom-[6%] w-full" style={{ filter: 'brightness(0) opacity(0.38)' }}>{SCENES[meta.id]?.(p)}</svg>
          <span className="poster absolute left-[7cqw] top-[5cqw]" style={{ fontSize: '23cqw' }}>{cardFor(meta.id)?.no}</span>
        </div>
      </div>
    </div>
  );
}
