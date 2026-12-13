import clsx from 'clsx';
import type { ReactElement } from 'react';

/**
 * Hand-drawn style SVG illustrations, one per game, drawn in the current text colour
 * so they sit on any book-cover colour. Strokes are deliberately a little wobbly.
 */
const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 3.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const art: Record<string, ReactElement> = {
  'hand-cricket': (
    <g {...S}>
      <path d="M22 78 60 30c3-4 9-3 11 1l2 3c2 4 0 8-4 10L28 84" />
      <path d="m22 78 6 6" />
      <circle cx="80" cy="74" r="9" />
      <path d="M74 68c4 3 8 9 8 15" strokeWidth="2" />
    </g>
  ),
  'name-place-animal-thing': (
    <g {...S}>
      <rect x="14" y="20" width="72" height="62" rx="4" />
      <path d="M14 36h72M32 20v62M50 20v62M68 20v62" />
      <path d="M19 48c2-4 5-4 7 0M37 49l6-1M55 47c3 2 5 2 7 0M73 50h6" strokeWidth="2.4" />
    </g>
  ),
  'tic-tac-toe': (
    <g {...S}>
      <path d="M38 16c1 22 0 46 1 68M62 15c-1 24 1 46 0 69M16 38c22-1 46 1 68-1M15 62c24 1 46-1 69 0" />
      <path d="m20 20 12 12m0-12L20 32" />
      <circle cx="50" cy="50" r="7" />
      <path d="m68 68 11 11m0-11L68 79" />
    </g>
  ),
  'dots-and-boxes': (
    <g {...S}>
      {[20, 40, 60, 80].flatMap((x) => [20, 40, 60, 80].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.6" fill="currentColor" stroke="none" />))}
      <path d="M20 20h20v20H20zM40 40h20M60 40v20h20M40 60v20" />
      <path d="M25 30h10" strokeWidth="2" />
    </g>
  ),
  sos: (
    <g {...S}>
      <path d="M30 34c-4-6-16-4-14 3 2 6 14 4 14 11s-12 8-15 2" />
      <circle cx="50" cy="42" r="10" />
      <path d="M84 34c-4-6-16-4-14 3 2 6 14 4 14 11s-12 8-15 2" />
      <path d="M14 68c24-4 48-4 72 0" />
    </g>
  ),
  'rock-paper-scissors': (
    <g {...S}>
      <path d="M18 54c0-10 8-16 16-14 6-6 16-4 18 4 4 10-2 22-16 22-12 0-18-4-18-12Z" />
      <rect x="54" y="18" width="30" height="36" rx="3" transform="rotate(8 69 36)" />
      <circle cx="64" cy="76" r="6" />
      <circle cx="80" cy="76" r="6" />
      <path d="m66 70 16-20M78 70 62 50" />
    </g>
  ),
  'dumb-charades': (
    <g {...S}>
      <circle cx="50" cy="30" r="12" />
      <path d="M44 32h12" />
      <path d="M50 42v26M50 52 30 40M50 52l22-16M50 68 36 86M50 68l14 18" />
      <path d="M80 22c4 3 4 8 0 11M86 18c7 6 7 14 0 20" strokeWidth="2.4" />
    </g>
  ),
  'word-chain': (
    <g {...S}>
      <rect x="10" y="38" width="30" height="22" rx="11" />
      <rect x="35" y="38" width="30" height="22" rx="11" />
      <rect x="60" y="38" width="30" height="22" rx="11" />
      <path d="M22 30c6-8 14-10 22-6M58 74c8 4 16 2 22-6" strokeWidth="2.4" />
    </g>
  ),
};

const roadmapArt = (
  <g {...S}>
    <rect x="22" y="22" width="56" height="56" rx="10" strokeDasharray="6 7" />
    <path d="M42 44c0-6 4-10 9-10s9 4 9 9c0 7-9 7-9 14M51 64v1" />
  </g>
);

export function Doodle({ gameId, className }: { gameId: string; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={clsx('size-full', className)} aria-hidden>
      {art[gameId] ?? roadmapArt}
    </svg>
  );
}

export const accentClass: Record<string, string> = {
  red: 'bg-c-red',
  blue: 'bg-c-blue',
  green: 'bg-c-green',
  yellow: 'bg-c-yellow',
  purple: 'bg-c-purple',
  orange: 'bg-c-orange',
};
