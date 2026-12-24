import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { GameMeta } from '@recess/shared';
import { gamesFor, spin, type Spin } from '@/lib/roulette';
import { play } from '@/lib/sound';
import { Doodle, accentClass } from './Doodle';
import { useCreateRoom } from './PlayActions';
import { Button, Modal, Segmented } from './ui';

/** Can't agree on a game? Spin for one, with a house rule thrown in, and open a private room for it. */
export function RouletteModal({ open, onClose }: { open: boolean; onClose(): void }) {
  const { create, busy } = useCreateRoom();
  const [players, setPlayers] = useState(2);
  const [showing, setShowing] = useState<GameMeta | null>(null);
  const [result, setResult] = useState<Spin | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const go = () => {
    const next = spin(players, result?.game.id);
    clearTimeout(timer.current);
    setResult(null);
    const all = gamesFor(players);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let step = still ? 14 : 0;
    // Flicks through the pack, slowing down before it settles.
    const flick = () => {
      if (step++ >= 14) {
        setShowing(next.game);
        setResult(next);
        play('bell');
        return;
      }
      setShowing(all[Math.floor(Math.random() * all.length)]!);
      play('tap');
      timer.current = setTimeout(flick, 50 + step * step * 1.1);
    };
    flick();
  };
  const spinning = !!showing && !result;
  return (
    <Modal open={open} onClose={onClose} title="Pick for us">
      <div className="space-y-5">
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-ink-2">How many of you are playing?</p>
          <Segmented label="Players" value={players} onChange={(n) => { clearTimeout(timer.current); setPlayers(n); setShowing(null); setResult(null); }} options={[2, 3, 4, 5, 6, 8].map((n) => ({ value: n, label: String(n) }))} />
        </div>
        <div className="grid min-h-52 place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-rule p-4 text-center" aria-live="polite" aria-busy={spinning}>
          {showing ? (
            <motion.div key={showing.id + String(!!result)} initial={{ y: result ? 0 : -24, scale: result ? 0.85 : 1, opacity: 0.4 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={result ? { type: 'spring', stiffness: 380, damping: 14 } : { duration: 0.06 }}>
              <div className={`mx-auto size-24 rounded-2xl p-3 ${accentClass[showing.accent]}`}><Doodle gameId={showing.id} className="text-[#1e2b5c]" /></div>
              <p className="mt-3 font-display text-2xl font-extrabold" aria-hidden={spinning}>{showing.name}</p>
              {result && <p className="text-ink-2">{result.rules.length ? result.rules.map((r) => `${r.label}: ${r.value}`).join(', ') : 'Usual rules'}</p>}
            </motion.div>
          ) : (
            <p className="max-w-60 text-ink-2">We’ll choose a game that fits your group and change one house rule.</p>
          )}
        </div>
        {result ? (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" size="lg" onClick={go}>Spin again</Button>
            <Button variant="highlight" size="lg" loading={busy} onClick={() => void create(result.game.id, true, result.config)}>Open a room</Button>
          </div>
        ) : (
          <Button variant="highlight" size="lg" className="w-full" disabled={spinning} onClick={go}>Spin</Button>
        )}
      </div>
    </Modal>
  );
}
