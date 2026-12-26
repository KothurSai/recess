import { Sticker } from '@/components/Sticker';
import { useEffect, useRef, useState } from 'react';
import { gearOf } from '@/components/Gear';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { FLASH_MS, type SequenceState } from '@recess/shared';
import { serverNow } from '@/stores/room';
import { play } from '@/lib/sound';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';

type View = SequenceState & { length: number };
const TILE_COLOURS = ['#ef6461', '#4f7cff', '#3fae7a', '#f5c842', '#8c6cf0', '#f2894a', '#31c4d6', '#e66bb3', '#7d5a3c'];

export default function SequenceBoard({ game: g, snap, me, isPlayer, act }: BoardProps<View>) {
  const tiles = g.cfg.grid * g.cfg.grid;
  const mine = g.seq[me];
  const [lit, setLit] = useState<number | null>(null);
  const [tapped, setTapped] = useState<number | null>(null);
  const [oops, setOops] = useState(0);
  const lastStatus = useRef(mine?.status);
  useEffect(() => {
    if (mine?.status === 'failed' && lastStatus.current === 'playing') {
      setOops((o) => o + 1);
      play('error');
    }
    if (mine?.status === 'done' && lastStatus.current === 'playing') play('win');
    lastStatus.current = mine?.status;
  }, [mine?.status]);

  // Play back the sequence on the server's clock.
  useEffect(() => {
    if (g.phase !== 'show' || !g.sequence.length) return;
    const step = FLASH_MS[g.cfg.speed];
    let raf = 0;
    let lastIdx = -1;
    const loop = () => {
      const t = serverNow() - g.showStart;
      const idx = t < 0 ? -1 : Math.floor(t / step);
      const inFlash = t >= 0 && t % step < step * 0.72;
      const next = idx >= 0 && idx < g.sequence.length && inFlash ? g.sequence[idx]! : null;
      setLit(next);
      if (next !== null && idx !== lastIdx) {
        lastIdx = idx;
        play('tap');
      }
      if (idx < g.sequence.length) raf = requestAnimationFrame(loop);
      else setLit(null);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [g.phase, g.showStart, g.sequence, g.cfg.speed]);

  const spark = gearOf(snap, me)?.emblem;
  const canTap = isPlayer && g.phase === 'input' && mine?.status === 'playing' && !mine.out;
  const tap = (i: number) => {
    if (!canTap) return;
    setTapped(i);
    setTimeout(() => setTapped((t) => (t === i ? null : t)), 180);
    play('move');
    void act({ type: 'tap', tile: i });
  };

  const status = (id: string) => {
    const p = g.seq[id]!;
    if (p.out) return <span className="text-xs font-semibold text-bad">out</span>;
    return (
      <span className="text-xs" aria-label={`${p.lives} lives`}>
        {'❤️'.repeat(p.lives)}
        {g.phase !== 'show' && (p.status === 'done' ? ' ✓' : p.status === 'failed' ? ' ✗' : ` ${p.progress}/${g.length}`)}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={Object.fromEntries(g.players.map((p) => [p, g.seq[p]!.best]))} extra={status} />
      <TurnBanner
        snap={snap}
        me={me}
        yourTurn={`Your turn — repeat all ${g.length}`}
        upNext={g.phase === 'result' && 'Next level coming up…'}
        waitingFor={g.phase === 'show' ? 'Watch closely…' : g.phase === 'result' ? (mine?.status === 'done' ? 'Nailed it!' : mine?.out ? 'You’re out — cheer them on' : 'Next level coming…') : mine?.status === 'done' ? 'Done! Waiting for the others…' : undefined}
      >
        <span className="rounded-full bg-paper-3 px-3 py-1 font-display font-bold">Level {g.level}</span>
      </TurnBanner>
      <div className="flex justify-center">
        <motion.div
          key={oops}
          animate={oops ? { x: [0, -14, 14, -8, 8, 0], boxShadow: ['0 0 0 0 #e04a4f00', '0 0 0 10px #e04a4f55', '0 0 0 0 #e04a4f00'] } : {}}
          transition={{ duration: 0.45 }}
          className="grid w-full max-w-[min(90vw,26rem)] gap-2.5 rounded-3xl sm:gap-3"
          style={{ gridTemplateColumns: `repeat(${g.cfg.grid}, minmax(0, 1fr))` }}
          role="grid"
          aria-label="Memory tiles"
        >
          {Array.from({ length: tiles }, (_, i) => {
            const on = lit === i || tapped === i;
            const colour = TILE_COLOURS[i % TILE_COLOURS.length]!;
            return (
              <motion.button
                key={i}
                onClick={() => tap(i)}
                disabled={!canTap}
                aria-label={`Tile ${i + 1}`}
                animate={on ? { scale: 1.06, backgroundColor: colour, boxShadow: `0 0 28px ${colour}` } : { scale: 1, backgroundColor: `${colour}26`, boxShadow: '0 0 0 transparent' }}
                transition={{ duration: 0.12 }}
                className={clsx('grid aspect-square place-items-center rounded-2xl border-2 border-ink/20 text-4xl', canTap && 'cursor-pointer hover:border-ink/50')}
              >
                {on && spark && <Sticker e={spark} size={52} />}
              </motion.button>
            );
          })}
        </motion.div>
      </div>
      <p className="text-center text-sm text-ink-3">
        {g.phase === 'show' ? `Sequence of ${g.length}. Don’t blink.` : 'Tap the tiles in the same order. A mistake costs a life.'}
      </p>
    </div>
  );
}
