import clsx from 'clsx';
import { CHAKRI_FINISHES, getGame, parseChakri } from '@recess/shared';
import { INKS, SCENES } from './art/scenes';

const K = '#17204a';
/** A wavy bottle-top edge. */
const EDGE = (() => {
  const n = 22;
  return Array.from({ length: n * 2 }, (_, i) => { const a = (i * Math.PI) / n; const r = i % 2 ? 55 : 59.5; return `${i ? 'L' : 'M'}${(60 + r * Math.cos(a)).toFixed(1)} ${(60 + r * Math.sin(a)).toFixed(1)}`; }).join('') + 'Z';
})();
const RIM = ['#ffffff', '#33407a', '#dfe6ff', '#ffd23f'];
export const RARITY_INK = { common: '#5b6fa8', rare: '#2f63e6', epic: '#7450dd', legendary: '#b9821a' } as const;

export const chakriName = (id: string) => {
  const c = parseChakri(id)!;
  return `${CHAKRI_FINISHES[c.n - 1]!.name} ${getGame(c.game)?.meta.name}`;
};

/** One spinning disc. `found` false shows only the shape you're missing. */
export function Chakri({ id, found = true, className }: { id: string; found?: boolean; className?: string }) {
  const c = parseChakri(id)!;
  const meta = getGame(c.game)!.meta;
  const p = INKS[meta.accent] ?? INKS.blue!;
  const n = c.n;
  if (!found)
    return (
      <svg viewBox="0 0 120 120" className={className} aria-hidden>
        <path d={EDGE} fill="none" stroke="var(--ink-3)" strokeWidth="2.5" strokeDasharray="5 5" opacity=".55" />
        <circle cx="60" cy="60" r="44" fill="var(--paper-3)" />
        <svg x="22" y="22" width="76" height="76" viewBox="0 0 300 300" style={{ filter: 'brightness(0)', opacity: 0.13 }}>{SCENES[c.game]?.(p)}</svg>
      </svg>
    );
  const bg = n === 2 ? '#131a3d' : n === 4 ? '#f6bd2c' : p.bg;
  return (
    <span className={clsx('chakri block', className)}>
      <svg viewBox="0 0 120 120" className="chakri-disc block w-full" aria-hidden>
        <defs>
          <linearGradient id="ch-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff4c2" /><stop offset=".45" stopColor="#f0b52c" /><stop offset="1" stopColor="#b9821a" /></linearGradient>
          <linearGradient id="ch-prism" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff5f9e" /><stop offset=".25" stopColor="#ffe14d" /><stop offset=".5" stopColor="#4dffb0" /><stop offset=".75" stopColor="#4db8ff" /><stop offset="1" stopColor="#c44dff" /></linearGradient>
          <clipPath id="ch-in"><circle cx="60" cy="60" r="46" /></clipPath>
        </defs>
        <path d={EDGE} fill={n === 4 ? 'url(#ch-gold)' : n === 3 ? 'url(#ch-prism)' : RIM[n - 1]} stroke={K} strokeWidth="2.6" strokeLinejoin="round" />
        <circle cx="60" cy="60" r="48.5" fill={bg} stroke={K} strokeWidth="2.6" />
        <g clipPath="url(#ch-in)">
          {Array.from({ length: 12 }, (_, i) => <path key={i} d="M60 60L54 0h12z" fill={n === 2 ? '#26326b' : n === 4 ? '#ffe48f' : p.light} opacity={n === 1 ? 0.45 : 0.6} transform={`rotate(${i * 30} 60 60)`} />)}
          {n === 2 && [[28, 30], [90, 26], [96, 70], [24, 76], [60, 18]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 2 ? 1.6 : 2.2} fill="#fff" />)}
          <svg x="17" y="18" width="86" height="86" viewBox="0 0 300 300" style={n === 4 ? { filter: 'sepia(1) saturate(2.6) hue-rotate(-8deg) contrast(1.05)' } : n === 2 ? { filter: 'saturate(1.25) brightness(.92)' } : undefined}>{SCENES[c.game]?.(n === 2 ? { ...p, bg: '#131a3d', deep: '#0c1130' } : p)}</svg>
          {n === 3 && <rect className="chakri-prism" x="0" y="0" width="120" height="120" fill="url(#ch-prism)" opacity=".42" />}
          {n > 1 && <rect className="sheen" x="0" y="-10" width="24" height="140" fill="#fff" opacity={n === 4 ? 0.55 : 0.28} transform="skewX(-18)" />}
        </g>
        <path d="M24 44Q32 24 52 19" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" opacity=".75" />
        <circle cx="60" cy="60" r="4" fill={K} opacity=".9" /><circle cx="60" cy="60" r="1.7" fill="#fff" />
      </svg>
    </span>
  );
}

/** The chips packet everything comes in. `open` tears the top strip away. */
export function PacketArt({ className, open, tint = '#e2473f' }: { className?: string; open?: boolean; tint?: string }) {
  const zig = (y: number, up: boolean) => Array.from({ length: 21 }, (_, i) => `L${10 + i * 7} ${y + (i % 2 ? (up ? -5 : 5) : 0)}`).join('');
  return (
    <svg viewBox="0 0 160 210" className={className} aria-hidden>
      <path d={`M10 ${open ? 34 : 14}${zig(open ? 34 : 14, true)}V196${zig(196, false).split('L').reverse().filter(Boolean).map((s) => 'L' + s).join('')}Z`} fill={tint} stroke={K} strokeWidth="4" strokeLinejoin="round" />
      <path d="M22 40Q30 110 20 182M138 40q-8 70 2 142" stroke="#fff" strokeWidth="5" opacity=".35" fill="none" strokeLinecap="round" />
      <path d={`M12 ${open ? 46 : 30}H148M12 182H148`} stroke={K} strokeWidth="2.5" strokeDasharray="4 4" opacity=".6" />
      <g transform="translate(80 118)">
        {Array.from({ length: 16 }, (_, i) => <path key={i} d="M0 0L-7 -52h14z" fill="#ffd23f" transform={`rotate(${i * 22.5})`} />)}
        <circle r="37" fill="#fff6e0" stroke={K} strokeWidth="3.5" />
        <circle r="29" fill="#2f63e6" stroke={K} strokeWidth="3" />
        <path d="M-12 12L12 -12M-12 -12L12 12" stroke="#ffd83f" strokeWidth="8" strokeLinecap="round" />
      </g>
      <g textAnchor="middle" style={{ fontFamily: 'var(--font-poster)' }}><text x="80" y="66" fontSize="23" fill="#fff6e0" stroke={K} strokeWidth="6" strokeLinejoin="round" paintOrder="stroke">Chakri</text><text x="80" y="177" fontSize="13" fill="#fff6e0">free inside!</text></g>
      {!open && <path d="M10 14v16h140V14" fill="none" />}
    </svg>
  );
}
