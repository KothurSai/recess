import type { ReactElement, ReactNode } from 'react';

/**
 * Cover illustrations, one per game, on a 300×300 stage. Flat inks with a heavy outline, like the
 * labels on matchboxes and the trump cards traded at school. Colours come from the card's own ink set.
 */
export interface Inks { bg: string; deep: string; light: string; pop: string }
export const INKS: Record<string, Inks> = {
  red: { bg: '#d63b34', deep: '#a3262c', light: '#f98a74', pop: '#ffd23f' },
  blue: { bg: '#2f63e6', deep: '#1a3799', light: '#82abff', pop: '#ffd84d' },
  green: { bg: '#15835a', deep: '#0c6145', light: '#79d6a8', pop: '#ffd23f' },
  yellow: { bg: '#f6bd2c', deep: '#d18a10', light: '#ffe48f', pop: '#e2473f' },
  purple: { bg: '#7450dd', deep: '#4528a0', light: '#b8a0ff', pop: '#ffd23f' },
  orange: { bg: '#f07b34', deep: '#b84a14', light: '#ffb47e', pop: '#ffe06a' },
};
export const K = '#17204a';
export const C = '#fff6e0';
const R = '#e2473f';
const B = '#2f63e6';
const G = '#1f9a6a';
const Y = '#ffd23f';
const SKIN = ['#c98a5c', '#8f5a3a', '#e5b084'] as const;

const o = { stroke: K, strokeWidth: 6, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
const line = { ...o, fill: 'none' } as const;

const T = ({ x, y, s, f = K, children, r = 0, hand, a = 'middle' }: { x: number; y: number; s: number; f?: string; children: ReactNode; r?: number; hand?: boolean; a?: 'middle' | 'start' }) => (
  <text x={x} y={y} fontSize={s} fill={f} textAnchor={a} transform={r ? `rotate(${r} ${x} ${y})` : undefined} style={{ fontFamily: hand ? 'var(--font-hand)' : 'var(--font-display)', fontWeight: hand ? 700 : 800 }}>
    {children}
  </text>
);

/** A hand: which of the four fingers are up, and the thumb. Wrist at the bottom. */
function Hand({ up, thumb, x, y, r = 0, k = 1, skin = 0, sleeve = C }: { up: [boolean, boolean, boolean, boolean]; thumb?: boolean; x: number; y: number; r?: number; k?: number; skin?: 0 | 1 | 2; sleeve?: string }) {
  const c = SKIN[skin];
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${k})`} {...o}>
      <rect x="-34" y="40" width="68" height="120" rx="8" fill={sleeve} />
      <rect x="-28" y="20" width="56" height="34" fill={c} />
      {thumb && <rect x="-74" y="-34" width="25" height="62" rx="12.5" fill={c} transform="rotate(-42 -50 20)" />}
      {up.map((u, i) => u && <rect key={i} x={-44 + i * 22} y={[-108, -122, -116, -96][i]} width="22" height="86" rx="11" fill={c} transform={`rotate(${(i - 1.5) * 5} ${-33 + i * 22} -20)`} />)}
      <rect x="-46" y="-44" width="92" height="78" rx="24" fill={c} />
      {up.map((u, i) => !u && <rect key={i} x={-44 + i * 22} y="-52" width="22" height="42" rx="11" fill={c} />)}
      {!thumb && <rect x="-40" y="-6" width="62" height="24" rx="12" fill={c} transform="rotate(8 -10 6)" />}
    </g>
  );
}

/** Limbs drawn as thick strokes with an ink edge. */
const Limb = ({ d, c, w = 20 }: { d: string; c: string; w?: number }) => (
  <>
    <path d={d} fill="none" stroke={K} strokeWidth={w + 11} strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
  </>
);
const Head = ({ x, y, r = 24, skin = 0, band }: { x: number; y: number; r?: number; skin?: 0 | 1 | 2; band?: string }) => (
  <g {...o}>
    <circle cx={x} cy={y} r={r} fill={SKIN[skin]} />
    <path d={`M${x - r} ${y - 2}A${r} ${r} 0 0 1 ${x + r} ${y - 2}Q${x} ${y - r * 0.75} ${x - r} ${y - 2}Z`} fill={K} />
    {band && <path d={`M${x - r + 2} ${y - 5}Q${x} ${y - r * 0.62} ${x + r - 2} ${y - 5}`} stroke={band} strokeWidth="7" fill="none" />}
  </g>
);

const Pencil = ({ x, y, r, k = 1, c = Y }: { x: number; y: number; r: number; k?: number; c?: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${k})`} {...o}>
    <path d="M0 0 -13 -32H13Z" fill={C} />
    <path d="M0 0-5-12H5Z" fill={K} strokeWidth="2" />
    <rect x="-13" y="-150" width="26" height="118" fill={c} />
    <path d="M0-148v112" strokeWidth="4" opacity=".35" />
    <rect x="-13" y="-164" width="26" height="14" fill="#cdd5e6" />
    <rect x="-13" y="-184" width="26" height="22" rx="7" fill="#f59aa5" />
  </g>
);
const Page = ({ x, y, w, h, r = 0, children, lines = true }: { x: number; y: number; w: number; h: number; r?: number; children?: ReactNode; lines?: boolean }) => (
  <g transform={`rotate(${r} ${x + w / 2} ${y + h / 2})`}>
    <rect x={x + 8} y={y + 9} width={w} height={h} rx="8" fill={K} opacity=".28" />
    <rect x={x} y={y} width={w} height={h} rx="8" fill="#fffdf6" {...o} />
    {lines && Array.from({ length: Math.floor((h - 26) / 22) }, (_, i) => <path key={i} d={`M${x + 4} ${y + 30 + i * 22}h${w - 8}`} stroke="#c4d6ee" strokeWidth="2.5" />)}
    {children}
  </g>
);
const Die = ({ x, y, s = 74, r = 0, c = C }: { x: number; y: number; s?: number; r?: number; c?: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`}>
    <rect x={-s / 2} y={-s / 2} width={s} height={s} rx={s * 0.2} fill={c} {...o} />
    {[[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]].map(([a, b], i) => <circle key={i} cx={a! * s * 0.22} cy={b! * s * 0.27} r={s * 0.085} fill={K} />)}
  </g>
);
const Pawn = ({ x, y, c, k = 1 }: { x: number; y: number; c: string; k?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} {...o}>
    <path d="M-26 0C-24-30-12-34-11-52H11C12-34 24-30 26 0Z" fill={c} />
    <circle cy="-64" r="20" fill={c} />
    <path d="M-7-72a10 10 0 0 1 9-5" stroke="#fff" strokeWidth="5" fill="none" />
  </g>
);
const Tile = ({ x, y, s, c, t, f = K, r = 0 }: { x: number; y: number; s: number; c: string; t: string; f?: string; r?: number }) => (
  <g transform={`rotate(${r} ${x + s / 2} ${y + s / 2})`}>
    <rect x={x} y={y} width={s} height={s} rx={s * 0.16} fill={c} {...o} />
    <T x={x + s / 2} y={y + s * 0.74} s={s * 0.68} f={f}>{t}</T>
  </g>
);

export const SCENES: Record<string, (p: Inks) => ReactElement> = {
  'hand-cricket': (p) => (
    <g>
      <g transform="rotate(34 220 150)">
        <rect x="196" y="58" width="58" height="186" rx="18" fill="#e8b66b" {...o} />
        <path d="M225 66v168" stroke="#b97d33" strokeWidth="6" />
        <rect x="213" y="-26" width="24" height="88" rx="9" fill={B} {...o} />
        <path d="M213-6h24M213 12h24M213 30h24" {...line} strokeWidth="4" />
      </g>
      <Hand up={[true, true, true, true]} x={118} y={176} r={-9} k={1.12} />
      <circle cx="248" cy="246" r="31" fill={R} {...o} />
      <path d="M229 226c14 9 22 26 20 47M240 221c14 9 22 26 20 47" stroke={C} strokeWidth="4" strokeDasharray="6 6" fill="none" />
      <T x={30} y={232} s={70} f={p.pop} r={-8}>4!</T>
    </g>
  ),
  'name-place-animal-thing': () => (
    <g>
      <Page x={26} y={44} w={236} h={232} r={-5}>
        <path d="M85 46v228M144 46v228M203 46v228" stroke={R} strokeWidth="3.5" />
        {['N', 'P', 'A', 'T'].map((t, i) => <T key={t} x={55 + i * 59} y={84} s={42} f={[R, B, G, '#7450dd'][i]!}>{t}</T>)}
        {[['Meera', 'Mysuru', 'Monkey', 'Mug'], ['Sam', 'Surat', 'Snake', 'Spoon'], ['Ravi', 'Ranchi', 'Rat', 'Rope']].map((row, r) => row.map((w, i) => <T key={w} hand x={55 + i * 59} y={122 + r * 44} s={24}>{w}</T>))}
        <path d="M34 238c50-8 100 6 176-3" {...line} stroke={R} strokeWidth="5" />
      </Page>
      <Pencil x={196} y={250} r={42} k={0.92} />
    </g>
  ),
  'tic-tac-toe': (p) => (
    <g>
      <Page x={36} y={36} w={226} h={226} r={6} lines={false}>
        <path d="M112 54c2 70-2 130 1 194M187 52c-2 70 2 130-1 196M52 112c70 3 130-3 196 1M54 187c70-3 130 3 194-1" {...line} strokeWidth="8" />
        <path d="m64 62 34 34m0-34L64 96M133 133l34 34m0-34-34 34M204 204l32 32m0-32-32 32" {...line} stroke={R} strokeWidth="13" />
        <circle cx="220" cy="80" r="18" {...line} stroke={B} strokeWidth="13" />
        <circle cx="81" cy="219" r="18" {...line} stroke={B} strokeWidth="13" />
      </Page>
      <path d="M44 46 262 268" {...line} stroke={p.pop} strokeWidth="13" />
      <Pencil x={264} y={270} r={28} k={0.86} c={R} />
    </g>
  ),
  'dots-and-boxes': (p) => {
    const at = (i: number) => 42 + i * 54;
    return (
      <g>
        {([[0, 1, R], [1, 1, R], [1, 2, B], [2, 2, B], [3, 2, B], [2, 3, Y], [0, 3, R]] as const).map(([c, r, f]) => <rect key={`${c}${r}`} x={at(c)} y={at(r) - 6} width="54" height="54" fill={f} />)}
        <path d={`M${at(0)} ${at(1) - 6}h108v54h108v54h-54v54h-54v-54h-54v54h-54v-54h54v-54h-54Z`} fill="none" />
        <g stroke={C} strokeWidth="9" strokeLinecap="round">
          <path d={`M${at(0)} ${at(1) - 6}h108v54H${at(0)}ZM${at(1)} ${at(1) - 6}v108h162v-54H${at(1)}M${at(2)} ${at(2) - 6}v108h54v-108M${at(0)} ${at(3) - 6}h54v54h-54ZM${at(3)} ${at(0) - 6}h54`} fill="none" />
        </g>
        {[0, 1, 2, 3, 4].flatMap((x) => [0, 1, 2, 3, 4].map((y) => <circle key={`${x}${y}`} cx={at(x)} cy={at(y) - 6} r="11" fill={K} stroke={C} strokeWidth="4" />))}
        <T x={at(0) + 27} y={at(1) + 34} s={34} f={C}>M</T>
        <T x={at(3) + 27} y={at(2) + 34} s={34} f={C}>S</T>
        <Pencil x={at(4)} y={at(0)} r={36} k={0.7} c={p.pop} />
      </g>
    );
  },
  sos: (p) => (
    <g>
      <Tile x={18} y={150} s={104} c={C} t="S" f={R} r={-9} />
      <Tile x={98} y={92} s={112} c={p.pop} t="O" r={3} />
      <Tile x={190} y={34} s={96} c={C} t="S" f={R} r={10} />
      <path d="M24 262C110 210 200 130 284 40" {...line} stroke={K} strokeWidth="18" />
      <path d="M24 262C110 210 200 130 284 40" {...line} stroke={p.light} strokeWidth="8" />
      <circle cx="238" cy="222" r="40" fill={B} {...o} />
      <T x={238} y={239} s={44} f={C}>+1</T>
    </g>
  ),
  'rock-paper-scissors': () => (
    <g>
      <Hand up={[true, true, true, true]} thumb x={150} y={128} k={0.88} skin={1} sleeve={Y} />
      <Hand up={[false, false, false, false]} x={70} y={222} r={-14} k={0.95} skin={0} sleeve={R} />
      <Hand up={[true, true, false, false]} x={232} y={226} r={14} k={0.92} skin={2} sleeve={B} />
    </g>
  ),
  'dumb-charades': (p) => (
    <g>
      <path d="M60 310c0-70 34-96 90-96s90 26 90 96Z" fill={C} {...o} />
      <path d="M66 270h168M60 292h180M82 246h136" stroke={K} strokeWidth="10" />
      <circle cx="150" cy="144" r="72" fill={SKIN[2]} {...o} />
      <path d="M78 140c-6-66 40-92 74-92s78 28 70 92c-14-30-30-40-52-44-30 10-66 8-92 44Z" fill={K} />
      <circle cx="123" cy="146" r="17" fill="#fff" {...o} strokeWidth="5" /><circle cx="177" cy="146" r="17" fill="#fff" {...o} strokeWidth="5" />
      <circle cx="127" cy="143" r="7" fill={K} /><circle cx="181" cy="143" r="7" fill={K} />
      <path d="M132 188h36" {...line} strokeWidth="8" /><path d="M138 180v16M150 180v16M162 180v16" {...line} strokeWidth="5" />
      <Hand up={[true, true, true, true]} thumb x={42} y={210} r={-12} k={0.62} skin={2} sleeve={K} />
      <Hand up={[true, true, true, true]} x={258} y={210} r={12} k={0.62} skin={2} sleeve={K} />
      <T x={262} y={72} s={56} f={p.pop} r={12}>?!</T>
    </g>
  ),
  'word-chain': (p) => (
    <g>
      <path d="M232 82c34 4 34 34 6 40M66 148c-34 6-34 36-4 42M214 216c36 0 38 28 12 36" {...line} strokeWidth="10" />
      {([['appl', 'e', 30, 34, -6, C], ['eg', 'g', 96, 100, 4, p.light], ['goa', 't', 30, 166, -5, C], ['tige', 'r', 82, 232, 4, p.light]] as const).map(([w, z, x, y, r, c]) => {
        const len = w.length * 30;
        return (
          <g key={w} transform={`rotate(${r} ${x + 75} ${y + 28})`}>
            <rect x={x} y={y} width={len + 78} height="60" rx="30" fill={c} {...o} />
            <circle cx={x + len + 48} cy={y + 30} r="22" fill={R} />
            <text x={x + 20} y={y + 43} fontSize="44" fill={K} textLength={len} lengthAdjust="spacingAndGlyphs" style={{ fontFamily: 'var(--font-display)', fontWeight: 800 }}>{w}</text>
            <T x={x + len + 48} y={y + 43} s={40} f={C}>{z}</T>
          </g>
        );
      })}
    </g>
  ),
  'snake-and-ladder': (p) => (
    <g>
      <g transform="rotate(-7 150 150)">
        <rect x="22" y="26" width="256" height="256" rx="8" fill={C} {...o} />
        {Array.from({ length: 25 }, (_, i) => (i % 2 ? <rect key={i} x={26 + (i % 5) * 49.6} y={30 + Math.floor(i / 5) * 49.6} width="49.6" height="49.6" fill={i % 3 ? p.light : Y} /> : null))}
        <T x={52} y={66} s={26}>100</T><T x={252} y={266} s={26}>1</T>
        <g {...o} strokeWidth="10"><path d="M60 262 104 78M100 268l44-184" stroke={K} strokeWidth="18" /><path d="M60 262 104 78M100 268l44-184M68 232l40 7M76 196l40 7M85 160l40 7M93 124l40 7" stroke="#b9713a" /></g>
      </g>
      <path d="M252 60c-66-26-96 22-56 58s78 40 40 82-88 16-94 66" fill="none" stroke={K} strokeWidth="46" strokeLinecap="round" />
      <path d="M252 60c-66-26-96 22-56 58s78 40 40 82-88 16-94 66" fill="none" stroke={R} strokeWidth="34" strokeLinecap="round" />
      <path d="M252 60c-66-26-96 22-56 58s78 40 40 82-88 16-94 66" fill="none" stroke={Y} strokeWidth="12" strokeDasharray="1 26" strokeLinecap="round" />
      <ellipse cx="252" cy="62" rx="36" ry="28" fill={R} {...o} transform="rotate(14 252 62)" />
      <circle cx="250" cy="52" r="8" fill="#fff" /><circle cx="268" cy="58" r="8" fill="#fff" /><circle cx="252" cy="53" r="4" fill={K} /><circle cx="270" cy="59" r="4" fill={K} />
      <path d="M284 74l18 6-4 8M302 80l6-6" stroke={K} strokeWidth="5" fill="none" />
    </g>
  ),
  'memory-cards': (p) => (
    <g>
      {([[60, 60, -20, p.deep], [98, 42, -4, C], [140, 58, 14, C]] as const).map(([x, y, r, c], i) => (
        <g key={i} transform={`rotate(${r} ${x + 58} ${y + 180})`}>
          <rect x={x + 7} y={y + 8} width="124" height="176" rx="16" fill={K} opacity=".28" />
          <rect x={x} y={y} width="124" height="176" rx="16" fill={c} {...o} />
          {i === 0 && <><rect x={x + 14} y={y + 14} width="96" height="148" rx="8" fill="none" stroke={Y} strokeWidth="4" />{[0, 1, 2, 3].flatMap((a) => [0, 1, 2].map((b) => <path key={`${a}${b}`} d={`m${x + 34 + b * 28} ${y + 28 + a * 34} 10 12-10 12-10-12Z`} fill={Y} />))}</>}
          {i > 0 && <path d={`M${x + 62} ${y + 134}C${x - 2} ${y + 92} ${x + 22} ${y + 40} ${x + 62} ${y + 70}c40-30 64 22 0 64Z`} fill={R} {...o} />}
          {i > 0 && <><circle cx={x + 22} cy={y + 24} r="8" fill={R} /><circle cx={x + 102} cy={y + 152} r="8" fill={R} /></>}
        </g>
      ))}
      <path d="M40 40l8 16 16 8-16 8-8 16-8-16-16-8 16-8ZM266 226l6 13 13 6-13 6-6 13-6-13-13-6 13-6Z" fill={Y} {...o} strokeWidth="5" />
    </g>
  ),
  hangman: (p) => (
    <g>
      <rect x="20" y="30" width="260" height="204" rx="10" fill="#b9713a" {...o} />
      <rect x="36" y="46" width="228" height="172" rx="4" fill="#24463d" {...o} strokeWidth="4" />
      <g stroke={C} strokeWidth="7" strokeLinecap="round" fill="none">
        <circle cx="86" cy="86" r="17" /><path d="M86 104v42M86 116 60 98M86 116l26-20M86 146l-18 32M86 146l18 32" />
        <path d="M80 90c4 5 8 5 12 0" strokeWidth="4" />
        <path d="M138 176h22M170 176h22M202 176h22M234 176h16" />
      </g>
      <T x={149} y={168} s={44} f={p.pop}>P</T><T x={181} y={168} s={44} f={p.pop}>L</T><T x={213} y={168} s={44} f={p.pop}>A</T>
      <T hand x={196} y={98} s={30} f="#f59aa5">b  e  x</T><path d="M150 88l22 8M184 88l18 8M214 88l20 8" stroke="#f59aa5" strokeWidth="4" />
      <rect x="44" y="234" width="66" height="22" rx="8" fill={C} {...o} /><rect x="196" y="230" width="60" height="28" rx="6" fill={R} {...o} />
    </g>
  ),
  'would-you-rather': (p) => (
    <g>
      <rect x="138" y="40" width="26" height="290" rx="6" fill="#b9713a" {...o} />
      <path d="M96 66h162l32 36-32 36H96Z" fill={C} {...o} /><path d="M206 160H46l-32 36 32 36h160Z" fill={p.pop} {...o} />
      <T x={184} y={117} s={44}>THIS</T><T x={122} y={211} s={44} f={C}>THAT</T>
      <circle cx="151" cy="36" r="17" fill={B} {...o} />
      <path d="M116 300c4-22 66-22 70 0" fill={G} {...o} />
    </g>
  ),
  'twenty-questions': (p) => (
    <g>
      <path d="M150 24c74 0 126 42 126 98s-52 98-126 98c-14 0-28-2-40-5l-52 40 10-58c-28-18-44-44-44-75 0-56 52-98 126-98Z" fill={C} {...o} />
      <path d="M112 104c0-24 16-40 40-40s42 15 42 37c0 30-36 28-36 54" fill="none" stroke={K} strokeWidth="34" strokeLinecap="round" />
      <path d="M112 104c0-24 16-40 40-40s42 15 42 37c0 30-36 28-36 54" fill="none" stroke={R} strokeWidth="21" strokeLinecap="round" />
      <circle cx="158" cy="188" r="15" fill={R} {...o} />
      <g transform="rotate(-10 72 262)"><rect x="24" y="236" width="98" height="52" rx="14" fill={G} {...o} /><T x={73} y={274} s={36} f={C}>YES</T></g>
      <g transform="rotate(8 226 258)"><rect x="182" y="230" width="86" height="52" rx="14" fill={p.pop} {...o} /><T x={225} y={268} s={36}>NO</T></g>
    </g>
  ),
  tambola: (p) => {
    const n = [['4', '', '21', '', '47'], ['', '13', '', '36', '52'], ['8', '', '29', '40', '']];
    return (
      <g>
        <g transform="rotate(-8 150 200)">
          <rect x="24" y="122" width="262" height="150" rx="10" fill={K} opacity=".28" />
          <rect x="16" y="112" width="262" height="150" rx="10" fill={C} {...o} />
          {n.map((row, r) => row.map((v, c) => (
            <g key={`${r}${c}`}>
              <rect x={28 + c * 48} y={126 + r * 42} width="46" height="40" fill={v ? '#fff' : p.light} stroke={K} strokeWidth="3" />
              {v && <T x={51 + c * 48} y={156 + r * 42} s={27}>{v}</T>}
            </g>
          )))}
          {[[51, 146], [147, 146], [99, 188]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="19" fill="none" stroke={R} strokeWidth="7" />)}
        </g>
        {([[74, 66, 38, B, '63'], [160, 54, 44, Y, '7'], [240, 74, 34, G, '88']] as const).map(([x, y, r, c, t]) => (
          <g key={t}><circle cx={x} cy={y} r={r} fill={c} {...o} /><circle cx={x} cy={y} r={r * 0.62} fill="#fff" stroke={K} strokeWidth="4" /><T x={x} y={y + r * 0.26} s={r * 0.78}>{t}</T></g>
        ))}
      </g>
    );
  },
  ludo: () => (
    <g>
      <g transform="translate(150 178) rotate(45) scale(1 1)">
        <rect x="-108" y="-108" width="216" height="216" rx="10" fill={C} {...o} />
        {([[-104, -104, G], [18, -104, Y], [-104, 18, R], [18, 18, B]] as const).map(([x, y, c]) => <g key={c}><rect x={x} y={y} width="86" height="86" rx="8" fill={c} stroke={K} strokeWidth="4" /><rect x={x + 18} y={y + 18} width="50" height="50" rx="12" fill="#fff" stroke={K} strokeWidth="4" /></g>)}
        <path d="M-18-108v216M18-108v216M-108-18h216M-108 18h216M0-104V-18M0 18v86M-104 0h86M18 0h86" stroke={K} strokeWidth="3" />
        <path d="m-18-18 36 36M18-18l-36 36" stroke={K} strokeWidth="4" />
      </g>
      <Pawn x={88} y={170} c={R} k={1.05} /><Pawn x={212} y={222} c={B} k={1.1} />
      <Die x={170} y={74} s={84} r={18} />
      <path d="M112 44c-10 4-16 10-20 18M230 40c8 6 12 12 14 20" {...line} stroke={C} />
    </g>
  ),
  'paper-football': (p) => (
    <g>
      <rect x="46" y="34" width="208" height="244" rx="4" fill="#fffdf6" {...o} />
      {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${72 + i * 26} 36v240`} stroke="#c4d6ee" strokeWidth="2.5" />).slice(0, 7)}
      {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M48 ${60 + i * 26}h204`} stroke="#c4d6ee" strokeWidth="2.5" />).slice(0, 9)}
      <path d="M48 156h204" stroke={G} strokeWidth="5" /><circle cx="150" cy="156" r="30" fill="none" stroke={G} strokeWidth="5" />
      <path d="M116 34V12h68v22M116 278v20h68v-20" fill={p.light} {...o} />
      <path d="M150 156l26 26-26 26-26-26-26-26 26-26 26-26-26-26 26-26 26-26" {...line} stroke={R} strokeWidth="8" />
      <path d="M176 78 150 52V22" {...line} stroke={R} strokeWidth="8" strokeDasharray="2 14" />
      <circle cx="176" cy="78" r="24" fill="#fff" {...o} /><path d="m176 67 11 8-4 13h-14l-4-13Z" fill={K} />
      <Pencil x={218} y={250} r={38} k={0.62} c={B} />
    </g>
  ),
  'chinese-whispers': (p) => (
    <g>
      <path d="M92 118c60 80 80-50 126 66" {...line} stroke={K} strokeWidth="13" /><path d="M92 118c60 80 80-50 126 66" {...line} stroke={C} strokeWidth="5" />
      <g transform="rotate(-24 70 96)"><rect x="22" y="52" width="86" height="96" rx="8" fill={R} {...o} /><ellipse cx="65" cy="54" rx="43" ry="15" fill={K} {...o} /><path d="M24 88h82M24 112h82" stroke={C} strokeWidth="7" /></g>
      <g transform="rotate(156 232 206)"><rect x="188" y="160" width="86" height="96" rx="8" fill={Y} {...o} /><ellipse cx="231" cy="162" rx="43" ry="15" fill={K} {...o} /><path d="M190 196h82M190 220h82" stroke={C} strokeWidth="7" /></g>
      <g><path d="M136 34h132v52h-94l-22 18 2-18h-18Z" fill={C} {...o} /><T hand x={202} y={72} s={36}>mango</T></g>
      <g><path d="M28 206h124v52H76l-14 20-4-20H28Z" fill={p.light} {...o} /><T hand x={90} y={244} s={36}>tango?</T></g>
    </g>
  ),
  'truth-or-dare': (p) => (
    <g>
      <ellipse cx="150" cy="188" rx="128" ry="92" fill={p.deep} {...o} /><ellipse cx="150" cy="180" rx="128" ry="90" fill="#e8b66b" {...o} />
      <ellipse cx="150" cy="180" rx="96" ry="64" fill="none" stroke="#b9713a" strokeWidth="5" strokeDasharray="16 14" />
      <g transform="rotate(58 150 170)" {...o}>
        <path d="M128 90h44v18c0 18 18 24 18 48v84c0 10-8 16-18 16h-44c-10 0-18-6-18-16v-84c0-24 18-30 18-48Z" fill={G} />
        <rect x="126" y="70" width="48" height="24" rx="6" fill={Y} />
        <rect x="110" y="166" width="80" height="48" fill={C} /><path d="M124 116c-2 14-6 20-6 34" stroke="#bff0d6" strokeWidth="8" />
      </g>
      <path d="M48 92c24-40 74-60 122-52" {...line} stroke={C} strokeWidth="9" /><path d="m154 24 20 17-20 18" {...line} stroke={C} strokeWidth="9" />
      <T x={52} y={62} s={46} f={C} r={-14}>?</T><T x={258} y={78} s={54} f={p.pop} r={12}>!</T>
    </g>
  ),
  antakshari: (p) => (
    <g>
      <g transform="rotate(-8 150 170)">
        <rect x="34" y="92" width="248" height="160" rx="14" fill={K} opacity=".28" />
        <rect x="26" y="82" width="248" height="160" rx="14" fill={K} {...o} /><rect x="44" y="98" width="212" height="96" rx="8" fill={C} />
        <rect x="44" y="98" width="212" height="26" fill={R} /><T hand x={150} y={120} s={26} f="#fff">Side A: hits of ’98</T>
        <rect x="80" y="134" width="140" height="48" rx="24" fill={p.light} {...o} strokeWidth="5" />
        {[106, 194].map((x) => <g key={x}><circle cx={x} cy="158" r="17" fill="#fff" {...o} strokeWidth="5" />{[0, 60, 120].map((a) => <path key={a} d={`M${x - 11} 158h22`} stroke={K} strokeWidth="4" transform={`rotate(${a} ${x} 158)`} />)}</g>)}
        <path d="M84 240 96 208h108l12 32Z" fill="#33406f" {...o} strokeWidth="5" />
      </g>
      <g {...o}><path d="M58 78V28l46-12v50" fill="none" strokeWidth="9" /><ellipse cx="46" cy="80" rx="15" ry="11" fill={Y} /><ellipse cx="92" cy="68" rx="15" ry="11" fill={Y} /><path d="M58 40l46-12" strokeWidth="9" /></g>
      <g {...o}><path d="M250 74V30c14 4 20 12 18 26" fill="none" strokeWidth="8" /><ellipse cx="238" cy="76" rx="14" ry="10" fill={C} /></g>
    </g>
  ),
  'guess-the-drawing': (p) => (
    <g>
      <rect x="40" y="250" width="16" height="70" fill="#b9713a" {...o} /><rect x="242" y="250" width="16" height="70" fill="#b9713a" {...o} />
      <rect x="24" y="36" width="252" height="216" rx="8" fill="#fffdf6" {...o} />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M96 116 84 72l34 20c12-4 28-4 40 0l34-20-12 44c10 14 12 34 4 50-10 20-30 28-46 28s-36-8-46-28c-8-16-6-36 4-50Z" stroke={R} strokeWidth="9" />
        <path d="M116 132v10M160 132v10M132 158l6 6 6-6M138 164v6c-4 8-12 8-16 2M138 170c4 8 12 8 16 2" stroke={K} strokeWidth="7" />
        <path d="M60 140l30 6M58 166l32-4M216 140l-30 6M218 166l-32-4" stroke={B} strokeWidth="6" />
        <path d="M182 186c30 20 50 4 44-20" stroke={R} strokeWidth="9" />
      </g>
      <T hand x={150} y={236} s={36} f="#7a86ad">c _ _</T>
      <Pencil x={230} y={164} r={32} k={0.95} c={p.pop} />
      {[R, Y, G, '#7450dd'].map((c, i) => <circle key={c} cx={52 + i * 32} cy="58" r="11" fill={c} stroke={K} strokeWidth="4" />)}
    </g>
  ),
  carrom: () => (
    <g>
      <g transform="rotate(-6 150 156)">
        <rect x="18" y="24" width="264" height="264" rx="16" fill="#5b3116" {...o} /><rect x="42" y="48" width="216" height="216" fill="#f0c987" {...o} strokeWidth="4" />
        {[[56, 62], [244, 62], [56, 250], [244, 250]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="17" fill={K} />)}
        <path d="M84 82h132M84 94h132M84 218h132M84 230h132M76 90v132M88 90v132M212 90v132M224 90v132" stroke={R} strokeWidth="3" />
        <circle cx="150" cy="156" r="48" fill="none" stroke={R} strokeWidth="4" /><circle cx="150" cy="156" r="40" fill="none" stroke={K} strokeWidth="3" />
        {Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3; return <circle key={i} cx={150 + 27 * Math.cos(a)} cy={156 + 27 * Math.sin(a)} r="13" fill={i % 2 ? K : C} stroke={K} strokeWidth="4" />; })}
        <circle cx="150" cy="156" r="13" fill={R} stroke={K} strokeWidth="4" />
        <path d="M118 236 236 86" stroke={K} strokeWidth="4" strokeDasharray="4 12" strokeLinecap="round" />
      </g>
      <circle cx="122" cy="236" r="27" fill={Y} {...o} /><circle cx="122" cy="236" r="14" fill="none" stroke={R} strokeWidth="5" />
      <Hand up={[true, false, false, false]} x={66} y={306} r={34} k={0.7} skin={1} sleeve={B} />
    </g>
  ),
  goli: (p) => (
    <g>
      <ellipse cx="150" cy="216" rx="140" ry="72" fill="none" stroke={C} strokeWidth="7" strokeDasharray="16 14" />
      {([[108, 128, 74, G, Y], [216, 176, 52, R, C], [74, 232, 36, Y, R], [166, 256, 30, p.light, '#fff'], [232, 74, 32, '#7450dd', '#ffb3d1']] as const).map(([x, y, r, a, b]) => (
        <g key={`${x}`}>
          <ellipse cx={x + r * 0.16} cy={y + r * 0.98} rx={r * 0.86} ry={r * 0.2} fill={K} opacity=".35" />
          <circle cx={x} cy={y} r={r} fill={a} {...o} />
          <path d={`M${x - r * 0.72} ${y + r * 0.2}C${x - r * 0.3} ${y - r * 0.7} ${x + r * 0.3} ${y + r * 0.9} ${x + r * 0.74} ${y - r * 0.24}C${x + r * 0.3} ${y + r * 0.2} ${x - r * 0.1} ${y - r * 0.8} ${x - r * 0.72} ${y + r * 0.2}Z`} fill={b} />
          <ellipse cx={x - r * 0.38} cy={y - r * 0.5} rx={r * 0.26} ry={r * 0.15} fill="#fff" transform={`rotate(-34 ${x - r * 0.38} ${y - r * 0.5})`} />
        </g>
      ))}
    </g>
  ),
  stapoo: (p) => (
    <g>
      <path d="M96 292 122 40h56l26 252Z" fill={p.deep} opacity=".35" />
      {([[1, 100, 236, 100, 54], [2, 104, 184, 92, 50], [3, 58, 136, 92, 46], [4, 152, 136, 92, 46], [5, 112, 92, 78, 42], [6, 78, 52, 72, 38], [7, 152, 52, 72, 38]] as const).map(([n, x, y, w, h]) => (
        <g key={n}><rect x={x} y={y} width={w} height={h} rx="4" fill={n === 5 ? R : n % 2 ? '#fff' : C} {...o} /><T x={x + w / 2} y={y + h * 0.78} s={h * 0.76} f={n === 5 ? C : K}>{n}</T></g>
      ))}
      <path d="M98 52a52 40 0 0 1 104 0Z" fill={B} {...o} /><T x={150} y={44} s={24} f={C}>HOME</T>
      <path d="M214 246c8-16 40-18 52-6s4 32-20 34-40-12-32-28Z" fill="#8b93ad" {...o} />
      <path d="M232 220c-8-36-30-60-58-70" {...line} stroke={K} strokeDasharray="3 13" />
    </g>
  ),
  kabaddi: (p) => (
    <g>
      <path d="M-60 262h420v60H-60Z" fill={p.deep} /><path d="M150 262 120 322" stroke={C} strokeWidth="7" />
      <Limb d="M196 176 172 228 190 276" c={SKIN[1]} /><Limb d="M214 176 250 220 246 278" c={SKIN[1]} />
      <Limb d="M206 108 168 128 138 112" c={SKIN[1]} w={16} /><Limb d="M206 108 206 172" c={B} w={42} /><Limb d="M200 180h22" c={K} w={26} />
      <Limb d="M212 110 246 132 268 110" c={SKIN[1]} w={16} /><Head x={204} y={66} skin={1} />
      <Limb d="M82 196 122 236 108 284" c={SKIN[0]} /><Limb d="M72 198 40 236 14 276" c={SKIN[0]} />
      <Limb d="M96 128 134 150 166 150" c={SKIN[0]} w={16} /><Limb d="M94 132 78 190" c={Y} w={42} /><Limb d="M70 200h20" c={K} w={26} />
      <Limb d="M88 130 48 120 30 92" c={SKIN[0]} w={16} /><Head x={112} y={90} skin={0} band={C} />
      <g transform="rotate(-9 70 46)"><path d="M14 20h112v44H70l-14 18-2-18H14Z" fill={C} {...o} /><T hand x={70} y={53} s={29}>kabaddi…</T></g>
    </g>
  ),
  'kho-kho': (p) => (
    <g>
      <path d="M-60 250h420v70H-60Z" fill={p.deep} /><path d="M-60 268h420" stroke={C} strokeWidth="6" />
      <rect x="250" y="62" width="24" height="206" rx="8" fill="#e8b66b" {...o} />
      {[196, 146].map((x, i) => (
        <g key={x}><Limb d={`M${x} 226 ${x - 18} 262 ${x + 16} 268`} c={SKIN[(i + 1) as 1 | 2]} w={15} /><Limb d={`M${x + 4} 192v32`} c={i ? R : R} w={32} /><Limb d={`M${x + 2} 196 ${x - 14} 240`} c={SKIN[(i + 1) as 1 | 2]} w={11} /><Head x={x + 4} y={158} r={19} skin={(i + 1) as 1 | 2} /></g>
      ))}
      <Limb d="M66 172 104 204 88 254" c={SKIN[0]} /><Limb d="M58 174 26 206 4 190" c={SKIN[0]} />
      <Limb d="M84 106 118 130 146 116" c={SKIN[0]} w={16} /><Limb d="M80 108 62 166" c={Y} w={40} /><Limb d="M54 176h20" c={K} w={26} />
      <Limb d="M76 108 38 104 26 132" c={SKIN[0]} w={16} /><Head x={98} y={68} skin={0} band={R} />
      <g transform="rotate(6 196 62)"><path d="M150 30h92l-6 22 12 20-14 18h-84l8-20-12-18Z" fill={C} {...o} /><T x={196} y={74} s={36} f={R}>KHO!</T></g>
    </g>
  ),
  lagori: (p) => (
    <g>
      <path d="M-60 268h420v50H-60Z" fill={p.deep} />
      {([[78, 238, 150, '#e8b66b'], [88, 208, 128, C], [98, 180, 112, '#e08a4a'], [104, 153, 96, '#cdd5e6']] as const).map(([x, y, w, c]) => <rect key={y} x={x} y={y} width={w} height="34" rx="15" fill={c} {...o} />)}
      <rect x="150" y="112" width="84" height="32" rx="14" fill={Y} {...o} transform="rotate(20 190 128)" /><rect x="198" y="70" width="70" height="29" rx="13" fill="#e8b66b" {...o} transform="rotate(38 232 84)" /><rect x="122" y="52" width="58" height="26" rx="12" fill={C} {...o} transform="rotate(-24 150 64)" />
      <circle cx="82" cy="116" r="34" fill={R} {...o} /><path d="M56 96c20 4 40 22 44 46M106 92c-18 6-34 24-38 48" stroke={C} strokeWidth="5" fill="none" />
      <path d="M8 84l34 14M4 116h34M14 150l28-10" {...line} stroke={C} strokeWidth="8" />
      <path d="m126 98 8-18 6 20 18-4-12 16 14 12-20 2" fill={Y} {...o} strokeWidth="4" />
    </g>
  ),
  'connect-four': (p) => (
    <g>
      <circle cx="178" cy="36" r="24" fill={p.pop} {...o} /><path d="M178 70v14" {...line} stroke={K} strokeDasharray="2 12" />
      <rect x="22" y="88" width="256" height="190" rx="18" fill={B} {...o} />
      {[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4].map((c) => {
        const v = ['.....', '...R.', '.YRY.', 'YRYRR'][r]![c];
        const win = (r === 3 && c === 1) || (r === 2 && c === 2) || (r === 1 && c === 3);
        return <g key={`${r}${c}`}><circle cx={54 + c * 48} cy={114 + r * 46} r="19" fill={v === 'R' ? R : v === 'Y' ? Y : '#173a9c'} stroke={K} strokeWidth="5" />{win && <circle cx={54 + c * 48} cy={114 + r * 46} r="8" fill="none" stroke={C} strokeWidth="5" />}</g>;
      }))}
      <path d="M30 278v26M270 278v26" {...line} strokeWidth="14" />
    </g>
  ),
  'type-racer': (p) => (
    <g>
      <g transform="translate(0 214)">{['T', 'Y', 'P', 'E', '!'].map((t, i) => <g key={t}><rect x={-4 + i * 63} y={i % 2 ? 12 : 4} width="58" height="58" rx="12" fill={i === 4 ? R : C} {...o} /><rect x={4 + i * 63} y={(i % 2 ? 12 : 4) + 4} width="42" height="40" rx="8" fill="#fff" opacity={i === 4 ? 0.2 : 0.9} /><T x={25 + i * 63} y={(i % 2 ? 12 : 4) + 38} s={32} f={i === 4 ? C : K}>{t}</T></g>)}</g>
      <g transform="translate(4 -4)">
        <path d="M66 184V96c0-22 14-34 36-34h86c20 0 32 8 40 26l22 50c10 4 16 12 16 24v22Z" fill={Y} {...o} />
        <path d="M66 98c0-22 14-36 36-36h86c14 0 24 4 32 14H72Z" fill={K} />
        <path d="M84 92h62v52H84ZM160 92h52l20 48h-72Z" fill="#bfe4ff" {...o} /><path d="M66 158h200" stroke={G} strokeWidth="14" />
        <path d="M66 184h200" {...line} />
        <circle cx="110" cy="190" r="25" fill={K} /><circle cx="110" cy="190" r="10" fill={C} /><circle cx="226" cy="190" r="25" fill={K} /><circle cx="226" cy="190" r="10" fill={C} />
        <circle cx="258" cy="150" r="9" fill="#fff" {...o} strokeWidth="4" />
      </g>
      <path d="M8 84h42M-4 116h46M14 150h32" {...line} stroke={p.pop} strokeWidth="9" />
    </g>
  ),
  'typing-test': (p) => (
    <g>
      <g transform="rotate(-6 150 222)">
        <rect x="8" y="150" width="284" height="138" rx="18" fill={K} {...o} />
        {['QWERTYU', 'ASDFGH', 'ZXCVB'].map((row, r) => [...row].map((k, c) => <g key={k}><rect x={22 + c * 37 + r * 16} y={162 + r * 38} width="33" height="33" rx="8" fill={k === 'F' ? R : k === 'T' ? Y : C} /><T x={38.5 + c * 37 + r * 16} y={186 + r * 38} s={21} f={k === 'F' ? C : K}>{k}</T></g>))}
      </g>
      <rect x="138" y="14" width="28" height="22" rx="5" fill={Y} {...o} /><path d="m206 46 14-12" {...line} strokeWidth="11" />
      <circle cx="152" cy="98" r="64" fill={C} {...o} /><path d="M152 98V48A50 50 0 0 1 199 115Z" fill={p.light} /><path d="M152 98V52M152 98l30 12" {...line} stroke={R} strokeWidth="9" /><circle cx="152" cy="98" r="8" fill={K} />
      {[0, 90, 180, 270].map((a) => <path key={a} d="M152 42v9" {...line} transform={`rotate(${a} 152 98)`} />)}
    </g>
  ),
  'wordle-race': () => {
    const rows = [['T', 'R', 'A', 'I', 'N'], ['C', 'H', 'A', 'L', 'K'], ['C', 'L', 'A', 'S', 'S']];
    const col = ['bbybb', 'gbgyb', 'ggggg'];
    return (
      <g transform="rotate(-5 150 160)">
        {rows.map((row, r) => row.map((l, c) => {
          const k = r === 0 && c === 2 ? 'g' : col[r]![c];
          return <Tile key={`${r}${c}`} x={10 + c * 57} y={60 + r * 64 - (r === 2 ? Math.sin((c / 4) * Math.PI) * 14 : 0)} s={52} c={k === 'g' ? (r === 2 ? Y : '#9be7b9') : k === 'y' ? '#ffe48f' : C} t={l} />;
        }))}
        <rect x="10" y="252" width="52" height="42" rx="8" fill="none" {...o} stroke={C} strokeDasharray="8 10" /><rect x="67" y="252" width="52" height="42" rx="8" fill="none" {...o} stroke={C} strokeDasharray="8 10" /><rect x="124" y="252" width="52" height="42" rx="8" fill="none" {...o} stroke={C} strokeDasharray="8 10" />
      </g>
    );
  },
  'sequence-memory': (p) => (
    <g>
      <rect x="34" y="42" width="232" height="232" rx="34" fill={K} {...o} />
      {Array.from({ length: 9 }, (_, i) => {
        const [x, y] = [54 + (i % 3) * 66, 62 + Math.floor(i / 3) * 66];
        const on = { 1: Y, 3: '#ff8f7d', 8: '#8fe6b6' }[i as 1 | 3 | 8];
        return <g key={i}>{on && <rect x={x - 9} y={y - 9} width="78" height="78" rx="22" fill={on} opacity=".35" />}<rect x={x} y={y} width="60" height="60" rx="15" fill={on ?? p.deep} stroke={on ? '#fff' : '#6d50c9'} strokeWidth="5" /></g>;
      })}
      <path d="M150 92C110 96 96 120 86 152M100 172c30 6 90 20 124 40" {...line} stroke="#fff" strokeWidth="6" strokeDasharray="2 13" />
      <T x={150} y={104} s={34}>1</T><T x={84} y={170} s={34}>2</T><T x={216} y={236} s={34}>3</T>
    </g>
  ),
  'trump-cards': (p) => (
    <g>
      {([[-26, G], [-9, B], [8, '#7450dd']] as const).map(([r, c]) => <g key={r} transform={`rotate(${r} 150 330)`}><rect x="88" y="60" width="128" height="178" rx="14" fill={c} {...o} /><rect x="98" y="70" width="108" height="158" rx="8" fill="none" stroke={C} strokeWidth="4" /></g>)}
      <g transform="rotate(24 150 330)">
        <rect x="94" y="54" width="134" height="188" rx="14" fill={C} {...o} /><rect x="106" y="66" width="110" height="86" rx="6" fill={p.bg} {...o} strokeWidth="4" />
        <path d="M124 136V96l19 18 18-26 18 26 19-18v40Z" fill={Y} {...o} strokeWidth="5" />
        {[0, 1, 2].map((i) => <g key={i}><rect x="108" y={164 + i * 23} width="62" height="13" rx="4" fill={K} opacity={i ? 0.35 : 1} /><rect x="178" y={164 + i * 23} width="36" height="13" rx="4" fill={i ? '#cdd5e6' : R} /></g>)}
      </g>
      <path d="M48 44l10 20 20 9-20 9-10 20-10-20-20-9 20-9Z" fill={Y} {...o} strokeWidth="5" />
    </g>
  ),
};
