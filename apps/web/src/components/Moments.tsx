import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useMoments, type Moment } from '@/stores/moments';
import { spring } from '@/lib/motion';
import { play, say } from '@/lib/sound';
import { Sticker } from './Sticker';

/** A rosette with the badge's picture. Metal by how hard it was to get. */
export function Medal({ icon, xp = 100, size = 96, locked }: { icon: string; xp?: number; size?: number; locked?: boolean }) {
  const [a, b] = locked ? ['var(--paper-3)', 'var(--rule)'] : xp >= 200 ? ['#ffd84d', '#c98a10'] : xp >= 100 ? ['#e8eefb', '#8f9cc4'] : ['#f0b27e', '#b0642c'];
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible" aria-hidden>
        {!locked && <><path d="M32 66L22 104l14 -6 8 12 8 -36z" fill="#e2473f" stroke="#17204a" strokeWidth="3" strokeLinejoin="round" /><path d="M68 66l10 38 -14 -6 -8 12 -8 -36z" fill="#2f63e6" stroke="#17204a" strokeWidth="3" strokeLinejoin="round" /></>}
        <path d={Array.from({ length: 32 }, (_, i) => { const t = (i * Math.PI) / 16; const r = i % 2 ? 42 : 48; return `${i ? 'L' : 'M'}${(50 + r * Math.cos(t)).toFixed(1)} ${(48 + r * Math.sin(t)).toFixed(1)}`; }).join('') + 'Z'} fill={a} stroke={locked ? 'var(--ink-3)' : '#17204a'} strokeWidth="3" strokeLinejoin="round" strokeDasharray={locked ? '4 5' : undefined} />
        <circle cx="50" cy="48" r="33" fill={locked ? 'var(--paper-2)' : '#fff6e0'} stroke={b} strokeWidth="4" />
      </svg>
      <span className="relative" style={{ marginTop: -size * 0.04, ...(locked ? { filter: 'grayscale(1)', opacity: 0.3 } : {}) }}><Sticker e={icon} size={size * 0.5} /></span>
    </span>
  );
}

const SHOW_MS = 3400;

export function Moments() {
  const m = useMoments((s) => (s.hold || s.packet ? undefined : s.queue[0]));
  const shift = useMoments((s) => s.shift);
  useEffect(() => {
    if (!m) return;
    play('badge');
    say(m.kind === 'level' ? 'ui/level' : 'ui/badge', { after: 500 });
    const t = setTimeout(shift, SHOW_MS);
    return () => clearTimeout(t);
  }, [m, shift]);
  return createPortal(<AnimatePresence mode="wait">{m && <Card key={m.id} m={m} onClose={shift} />}</AnimatePresence>, document.body);
}

const HEAD = { badge: 'Badge unlocked', level: 'Level up', mastery: 'New rank' } as const;

function Card({ m, onClose }: { m: Moment; onClose(): void }) {
  return (
    <motion.button onClick={onClose} role="status" aria-label={`${HEAD[m.kind]}: ${m.title}. ${m.body ?? ''}`} className="fixed inset-x-0 top-[max(4.5rem,12vh)] z-[56] mx-auto block w-[min(92vw,23rem)] overflow-hidden rounded-[28px] border-[3px] border-[#17204a] bg-[#2f63e6] px-6 pb-6 pt-5 text-center text-white shadow-[0_7px_0_#17204a,0_30px_60px_-20px_#000a]"
      initial={{ y: -80, scale: 0.4, opacity: 0, rotate: -9 }} animate={{ y: 0, scale: 1, opacity: 1, rotate: 0 }} exit={{ y: -40, scale: 0.8, opacity: 0, transition: { duration: 0.2 } }} transition={{ type: 'spring', stiffness: 320, damping: 17 }}>
      <span aria-hidden className="turn-rays absolute left-1/2 top-[6.2rem] -ml-[24rem] -mt-[24rem] size-[48rem]" style={{ background: 'repeating-conic-gradient(#4a7bf4 0 7.5deg, transparent 7.5deg 15deg)' }} />
      <span className="relative font-bold">{HEAD[m.kind]}</span>
      <motion.span className="relative mx-auto mt-2 block w-fit" initial={{ rotateY: -540, scale: 0.3 }} animate={{ rotateY: 0, scale: 1 }} transition={{ ...spring.heavy, delay: 0.12 }} style={{ transformPerspective: 700 }}><Medal icon={m.icon} xp={m.kind === 'level' ? 300 : 200} size={128} /></motion.span>
      <span className="poster relative mt-6 block text-4xl leading-none">{m.title}</span>
      {m.body && <span className="relative mt-3 block font-semibold">{m.body}</span>}
    </motion.button>
  );
}
