import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { RoomSnapshot } from '@recess/shared';
import { lookOf } from './Gear';
import { stickerUrl } from './Sticker';
import { reducedMotion } from '@/lib/motion';
import { play } from '@/lib/sound';

interface Fx { id: number; look: string; x: number; y: number }
const WORDS = ['POW!', 'BAM!', 'ZAP!', 'WHAM!', 'BOOM!', 'DHISHOOM!'];
let n = 0;
/** Where the player last touched the screen: that's where their move landed. */
let touch = { x: 0, y: 0, at: 0 };
if (typeof window !== 'undefined') window.addEventListener('pointerdown', (e) => void (touch = { x: e.clientX, y: e.clientY, at: Date.now() }), { passive: true, capture: true });

/** Plays each player's move effect from the shop: yours where you tapped, theirs at their name. */
export function MoveEffects({ snap, me, table }: { snap: RoomSnapshot; me: string; table: RefObject<HTMLElement | null> }) {
  const [list, setList] = useState<Fx[]>([]);
  const prev = useRef(snap);
  const fire = (look: string, x: number, y: number) => {
    if (reducedMotion()) return;
    const fx = { id: ++n, look, x, y };
    setList((l) => [...l.slice(-5), fx]);
    setTimeout(() => setList((l) => l.filter((f) => f.id !== fx.id)), 1000);
    if (look === 'pow' || look === 'thunder') {
      const t = table.current;
      t?.classList.remove('fx-shake');
      void t?.offsetWidth;
      t?.classList.add('fx-shake');
      setTimeout(() => t?.classList.remove('fx-shake'), 400);
      if (look === 'thunder') play('boom');
    }
  };
  const mine = lookOf(snap.players.find((p) => p.id === me)?.cosmetics, 'effect');
  useEffect(() => {
    if (!mine) return;
    const h = () => {
      const r = table.current?.getBoundingClientRect();
      if (Date.now() - touch.at < 1500) fire(mine, touch.x, touch.y);
      else if (r) fire(mine, r.left + r.width / 2, Math.min(r.top + r.height / 2, innerHeight / 2));
    };
    window.addEventListener('recess:moved', h);
    return () => window.removeEventListener('recess:moved', h);
  }, [mine]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const was = prev.current;
    prev.current = snap;
    if (was.status !== 'playing' || was.version === snap.version || was.activePlayers.length !== 1) return;
    const who = was.activePlayers[0]!;
    if (who === me || (snap.activePlayers.length === 1 && snap.activePlayers[0] === who && was.deadline === snap.deadline)) return;
    const look = lookOf(snap.players.find((p) => p.id === who)?.cosmetics, 'effect');
    const r = look && table.current?.querySelector(`[data-player="${CSS.escape(who)}"]`)?.getBoundingClientRect();
    if (look && r) fire(look, r.left + 20, r.top + r.height / 2);
  }, [snap]); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(list.map((f) => <Burst key={f.id} {...f} />), document.body);
}

const spread = (i: number, of: number, far: number): CSSProperties => {
  const a = (i / of) * Math.PI * 2 + (i % 3) * 0.3;
  const d = far * (0.55 + ((i * 37) % 10) / 18);
  return { ['--dx' as string]: `${Math.cos(a) * d}px`, ['--dy' as string]: `${Math.sin(a) * d}px` };
};

/** One effect at a point. Also used for the shop's try-it buttons. */
export function Burst({ look, x, y }: { look: string; x: number; y: number }) {
  const bits = (count: number, far: number, make: (i: number) => CSSProperties, t = 700) => Array.from({ length: count }, (_, i) => <i key={i} style={{ ...spread(i, count, far), ['--t' as string]: `${t + (i % 4) * 90}ms`, ...make(i) }} />);
  const sticker = (e: string, s: number): CSSProperties => ({ width: s, height: s, background: `url(${stickerUrl(e)}) center / contain no-repeat` });
  const word = WORDS[Math.abs(Math.round(x + y)) % WORDS.length]!;
  return (
    <span className="fx" style={{ left: x, top: y }} aria-hidden>
      {look === 'chalk' && bits(14, 70, (i) => ({ width: 14 + (i % 4) * 9, height: 14 + (i % 4) * 9, borderRadius: '50%', background: '#fff', boxShadow: '0 0 0 1.5px #17204a22', ['--k' as string]: 1.5 }))}
      {look === 'ink' && <>{bits(13, 62, (i) => ({ width: 7 + (i % 5) * 4, height: 7 + (i % 5) * 4, borderRadius: '50% 45% 55% 50%', background: ['#2f63e6', '#1a3799'][i % 2] }))}<b><svg width="86" height="86" viewBox="0 0 100 100"><path d="M50 14q9 14 24 8q-4 16 12 24q-14 8 -7 25q-17 -2 -24 13q-10 -13 -26 -6q3 -16 -14 -24q14 -9 7 -25q18 4 28 -15z" fill="#2f63e6" /><ellipse cx="42" cy="40" rx="9" ry="6" fill="#82abff" /></svg></b></>}
      {look === 'marigold' && bits(13, 86, (i) => ({ ...sticker('🌼', 18 + (i % 3) * 8), ['--r' as string]: `${i % 2 ? 260 : -220}deg` }), 850)}
      {look === 'sparkler' && <>{bits(20, 96, (i) => ({ width: 5, height: 5 + (i % 3) * 7, borderRadius: 9, background: ['#ffd23f', '#fff6e0', '#f07b34'][i % 3], boxShadow: '0 0 10px #ffc22e' }), 520)}{bits(6, 60, () => sticker('✨', 26))}</>}
      {look === 'pow' && <><b><svg width="170" height="130" viewBox="0 0 170 130"><path d="M85 4l14 24 26 -18 -2 28 40 -6 -26 25 28 17 -34 6 10 30 -31 -14 -8 28 -20 -22 -20 24 -6 -28 -34 12 14 -28 -36 -8 32 -15 -24 -28 37 7 -3 -30 27 20z" fill="#ffd23f" stroke="#17204a" strokeWidth="5" strokeLinejoin="round" /><text x="85" y="78" textAnchor="middle" fontSize={word.length > 6 ? 21 : 34} fontFamily="Shrikhand" fill="#e2473f" stroke="#17204a" strokeWidth="6" paintOrder="stroke" strokeLinejoin="round">{word}</text></svg></b>{bits(8, 90, (i) => sticker('💥', 16 + (i % 3) * 6))}</>}
      {look === 'thunder' && <><b><svg width="120" height="190" viewBox="0 0 120 190" style={{ filter: 'drop-shadow(0 0 14px #ffe14d)' }}><path d="M72 4L18 104h34L38 186 104 74H66z" fill="#ffe14d" stroke="#17204a" strokeWidth="6" strokeLinejoin="round" /></svg></b>{bits(12, 110, (i) => (i % 2 ? sticker('⚡', 26) : { width: 6, height: 18, background: '#ffe14d', borderRadius: 4 }), 600)}</>}
    </span>
  );
}
