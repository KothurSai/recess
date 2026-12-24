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
  'snake-and-ladder': (
    <g {...S}>
      <path d="M24 86 36 14M48 86 60 14M27 68h23M30 50h23M33 32h23" />
      <path d="M78 18c-10 2-12 12-4 18s8 16-2 20-14 14-6 22" strokeWidth="5" />
      <circle cx="78" cy="17" r="1.4" fill="currentColor" />
    </g>
  ),
  'memory-cards': (
    <g {...S}>
      <rect x="14" y="22" width="30" height="42" rx="5" transform="rotate(-8 29 43)" />
      <rect x="54" y="30" width="30" height="42" rx="5" transform="rotate(7 69 51)" />
      <path d="M62 46c3-5 10-5 12 0s-4 10-6 13c-2-3-9-8-6-13" strokeWidth="2.4" />
      <path d="M22 38l12 12M34 38 22 50" strokeWidth="2" strokeDasharray="3 4" />
    </g>
  ),
  hangman: (
    <g {...S}>
      <path d="M16 86h40M28 86V16h34v12" />
      <path d="m28 30 12-14" />
      <circle cx="62" cy="36" r="8" />
      <path d="M62 44v20M62 50l-10 8M62 50l10 8M62 64l-8 12M62 64l8 12" />
    </g>
  ),
  'would-you-rather': (
    <g {...S}>
      <path d="M50 88V48M50 48 22 22M50 48 80 24" />
      <path d="M16 26l6-6 6 6M74 20l7 3-1 8" />
      <circle cx="50" cy="48" r="4" fill="currentColor" stroke="none" />
      <path d="M30 70h40" strokeDasharray="3 5" strokeWidth="2" />
    </g>
  ),
  'twenty-questions': (
    <g {...S}>
      <path d="M30 36c0-12 9-20 20-20s20 8 20 18c0 14-18 14-18 28" />
      <circle cx="52" cy="78" r="2.6" fill="currentColor" stroke="none" />
      <path d="M14 20h8M80 60h8M16 70l6-4" strokeWidth="2.4" />
    </g>
  ),
  tambola: (
    <g {...S}>
      <rect x="10" y="26" width="80" height="48" rx="4" />
      <path d="M10 42h80M10 58h80M26 26v48M42 26v48M58 26v48M74 26v48" strokeWidth="1.6" />
      <circle cx="34" cy="34" r="5" />
      <circle cx="66" cy="50" r="5" />
      <path d="m44 62 12 8" strokeWidth="3" />
    </g>
  ),
  ludo: (
    <g {...S}>
      <rect x="14" y="14" width="72" height="72" rx="6" />
      <path d="M40 14v72M60 14v72M14 40h72M14 60h72" strokeWidth="1.8" />
      <path d="m40 40 10 10 10-10M40 60l10-10 10 10" />
      <circle cx="27" cy="27" r="5" />
      <circle cx="73" cy="73" r="5" />
    </g>
  ),
  'paper-football': (
    <g {...S}>
      <rect x="18" y="16" width="64" height="68" rx="2" />
      <path d="M40 16v-6h20v6M40 84v6h20v-6" />
      <path d="M50 50l8-10 8 6-8 8-14-4-6 10" strokeWidth="2.6" />
      <circle cx="36" cy="60" r="4" fill="currentColor" stroke="none" />
    </g>
  ),
  'chinese-whispers': (
    <g {...S}>
      <path d="M18 40c0-10 8-16 18-16s18 6 18 16-8 16-18 16c-3 0-6 0-8-2l-8 4 2-8c-3-3-4-6-4-10Z" />
      <path d="M58 52c0-8 6-13 14-13s14 5 14 13-6 13-14 13l-8 4 1-7c-4-2-7-6-7-10Z" />
      <path d="M28 40h16M66 52h12" strokeWidth="2.2" strokeDasharray="2 4" />
    </g>
  ),
  'truth-or-dare': (
    <g {...S}>
      <path d="M50 74 26 30h48Z" />
      <path d="M38 22c0-6 5-10 12-10s12 4 12 10" />
      <path d="m44 50 12 0M50 44v12" strokeWidth="2.4" />
      <circle cx="50" cy="86" r="3" fill="currentColor" stroke="none" />
    </g>
  ),
  antakshari: (
    <g {...S}>
      <path d="M34 72V24l40-8v48" />
      <ellipse cx="27" cy="72" rx="8" ry="6" />
      <ellipse cx="67" cy="64" rx="8" ry="6" />
      <path d="M34 36l40-8" />
    </g>
  ),
  'guess-the-drawing': (
    <g {...S}>
      <path d="m24 76 6-16 40-40 10 10-40 40Z" />
      <path d="m30 60 10 10M64 26l10 10" />
      <path d="M14 88c10-6 20 4 30-2s20 2 30-4" strokeWidth="2.4" />
    </g>
  ),
  carrom: (
    <g {...S}>
      <rect x="12" y="12" width="76" height="76" rx="4" />
      <circle cx="20" cy="20" r="4" /><circle cx="80" cy="20" r="4" /><circle cx="20" cy="80" r="4" /><circle cx="80" cy="80" r="4" />
      <circle cx="50" cy="50" r="12" />
      <circle cx="50" cy="50" r="4" fill="currentColor" stroke="none" />
      <path d="M28 72h44" strokeWidth="2" />
      <circle cx="50" cy="72" r="5" />
    </g>
  ),
  goli: (
    <g {...S}>
      <circle cx="50" cy="52" r="32" strokeDasharray="5 6" />
      <circle cx="50" cy="52" r="5" /><circle cx="40" cy="44" r="5" /><circle cx="60" cy="60" r="5" /><circle cx="58" cy="42" r="5" />
      <circle cx="16" cy="84" r="6" fill="currentColor" stroke="none" />
      <path d="M22 78l12-12" strokeWidth="2" strokeDasharray="2 4" />
    </g>
  ),
  stapoo: (
    <g {...S}>
      <path d="M40 88V16h20v72M40 72h20M40 58h20M30 58V44h40v14M40 44V30h20M30 30V16h40v14" />
      <path d="M50 58V44M50 30V16" strokeWidth="2" />
      <ellipse cx="50" cy="66" rx="5" ry="3" fill="currentColor" stroke="none" />
    </g>
  ),
  kabaddi: (
    <g {...S}>
      <path d="M50 10v80" strokeDasharray="5 5" />
      <circle cx="30" cy="30" r="6" />
      <path d="M30 36l-2 18-8 14M28 54l10 12M30 42l14-6M30 42l-12 6" />
      <circle cx="72" cy="40" r="5" /><circle cx="78" cy="62" r="5" />
    </g>
  ),
  'kho-kho': (
    <g {...S}>
      <path d="M14 50h72" strokeWidth="2" />
      <path d="M14 38v24M86 38v24" strokeWidth="5" />
      <circle cx="32" cy="50" r="3.5" fill="currentColor" stroke="none" /><circle cx="50" cy="50" r="3.5" fill="currentColor" stroke="none" /><circle cx="68" cy="50" r="3.5" fill="currentColor" stroke="none" />
      <path d="M40 24c6-4 12-2 14 4M60 78c-4 4-12 4-16-2" />
    </g>
  ),
  lagori: (
    <g {...S}>
      <ellipse cx="50" cy="80" rx="24" ry="5" />
      <ellipse cx="50" cy="72" rx="21" ry="4.5" />
      <ellipse cx="50" cy="64" rx="18" ry="4" />
      <ellipse cx="50" cy="57" rx="15" ry="3.6" />
      <ellipse cx="50" cy="51" rx="12" ry="3.2" />
      <ellipse cx="50" cy="46" rx="9" ry="2.8" />
      <ellipse cx="50" cy="42" rx="6" ry="2.4" />
      <circle cx="22" cy="22" r="7" />
      <path d="M30 26c6 3 10 8 12 12" strokeWidth="2" strokeDasharray="2 4" />
    </g>
  ),
  'connect-four': (
    <g {...S}>
      <rect x="12" y="20" width="76" height="66" rx="8" />
      {[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4].map((c) => <circle key={`${r}${c}`} cx={22 + c * 14} cy={32 + r * 14} r="5" />))}
      <circle cx="36" cy="74" r="5" fill="currentColor" stroke="none" /><circle cx="50" cy="60" r="5" fill="currentColor" stroke="none" /><circle cx="64" cy="46" r="5" fill="currentColor" stroke="none" /><circle cx="78" cy="32" r="5" fill="currentColor" stroke="none" />
      <path d="M50 4v10M45 9l5 5 5-5" />
    </g>
  ),
  'type-racer': (
    <g {...S}>
      <path d="M14 62h10l6-12h28l10 12h10a4 4 0 0 1 4 4v6H12v-6a4 4 0 0 1 2-4Z" />
      <circle cx="30" cy="74" r="7" /><circle cx="70" cy="74" r="7" />
      <path d="M6 40h18M2 50h14M10 30h12" strokeWidth="2.4" />
    </g>
  ),
  'typing-test': (
    <g {...S}>
      <rect x="8" y="34" width="84" height="42" rx="6" />
      {[0, 1, 2].flatMap((r) => Array.from({ length: 7 - r }, (_, c) => <rect key={`${r}${c}`} x={16 + c * 10 + r * 5} y={42 + r * 9} width="7" height="6" rx="1.5" strokeWidth="2" />))}
      <circle cx="74" cy="18" r="11" /><path d="M74 12v6l4 3" />
    </g>
  ),
  'wordle-race': (
    <g {...S}>
      {[0, 1, 2].flatMap((r) => [0, 1, 2, 3, 4].map((c) => <rect key={`${r}${c}`} x={12 + c * 16} y={22 + r * 18} width="13" height="13" rx="2" fill={r === 2 ? 'currentColor' : 'none'} />))}
      <path d="M14 84h72" strokeDasharray="4 5" />
    </g>
  ),
  'sequence-memory': (
    <g {...S}>
      {[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={16 + c * 24} y={16 + r * 24} width="19" height="19" rx="4" fill={(r === 0 && c === 1) || (r === 2 && c === 0) ? 'currentColor' : 'none'} />))}
      <path d="M48 26 26 74" strokeDasharray="3 5" strokeWidth="2" />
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
    <svg viewBox="0 0 100 100" className={clsx(!/(^|\s)size-/.test(className ?? '') && 'size-full', className)} aria-hidden>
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
