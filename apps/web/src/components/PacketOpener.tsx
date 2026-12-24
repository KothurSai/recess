import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { CHAKRI_FINISHES, PACKET, chakriId, getGame, parseChakri, type PacketResult } from '@recess/shared';
import { api } from '@/lib/api';
import { useWallet } from '@/lib/economy';
import { reducedMotion, spring } from '@/lib/motion';
import { play, say } from '@/lib/sound';
import { useMoments } from '@/stores/moments';
import { useUi } from '@/stores/ui';
import { Chakri, PacketArt, RARITY_INK } from './Chakri';
import { Button } from './ui';

const TAPS = 3;

/** Shake, tear, reveal. What's inside is decided by the server the moment the packet tears. */
export function PacketOpener() {
  const open = useMoments((s) => s.packet);
  return createPortal(<AnimatePresence>{open && <Stage key="stage" />}</AnimatePresence>, document.body);
}

function Stage() {
  const { data: w } = useWallet();
  const qc = useQueryClient();
  const toast = useUi((s) => s.toast);
  const close = () => useMoments.getState().setPacket(false);
  const [taps, setTaps] = useState(0);
  const [round, setRound] = useState(0);
  const [got, setGot] = useState<PacketResult | null>(null);
  const busy = useRef(false);

  const tap = async () => {
    if (busy.current || got) return;
    if (taps + 1 < TAPS && !reducedMotion()) {
      play(taps ? 'crunch' : 'shake');
      return setTaps(taps + 1);
    }
    busy.current = true;
    play('rip');
    setTaps(TAPS);
    try {
      const [r] = await Promise.all([api<PacketResult>('/api/packets/open', { body: {} }), new Promise((ok) => setTimeout(ok, 450))]);
      const finish = r.chakri ? CHAKRI_FINISHES[parseChakri(r.chakri)!.n - 1]! : null;
      play(finish?.rarity ?? 'coin');
      if (finish?.rarity === 'legendary') say('ui/legend', { after: 700 });
      else if (finish?.rarity === 'epic' || finish?.rarity === 'rare') say('ui/rare', { after: 600 });
      setGot(r);
      qc.setQueryData(['wallet'], r.wallet);
      const { push } = useMoments.getState();
      for (const a of r.achievements) push({ kind: 'badge', title: a, icon: a === 'Full Set' ? '🧿' : '💿' });
    } catch (e) {
      toast({ title: (e as Error).message, tone: 'bad' });
      close();
    }
    busy.current = false;
  };
  const again = () => { setGot(null); setTaps(0); setRound(round + 1); };
  const c = got?.chakri ? parseChakri(got.chakri)! : null;
  const finish = c && CHAKRI_FINISHES[c.n - 1]!;
  const left = w?.packets ?? 0;

  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Open a packet" className="fixed inset-0 z-[54] grid place-items-center overflow-hidden bg-[#101737] p-4 text-white" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.span aria-hidden className="turn-rays absolute size-[170vmax]" animate={{ opacity: got ? 0.5 : 0.12 }} style={{ background: `repeating-conic-gradient(${finish ? { common: '#5b6fa8', rare: '#2f63e6', epic: '#8f5cff', legendary: '#ffc22e' }[finish.rarity] : '#4a7bf4'} 0 6deg, transparent 6deg 12deg)` }} />
      <button onClick={close} aria-label="Close" className="absolute right-4 top-4 z-10 grid size-11 place-items-center rounded-full bg-white/15 text-xl font-bold hover:bg-white/25">✕</button>
      <div className="relative flex w-full max-w-md flex-col items-center text-center">
        {!got ? (
          <motion.div key={round} initial={{ y: 80, scale: 0.6, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={spring.settle} className="flex flex-col items-center">
            <button onClick={() => void tap()} autoFocus aria-label={taps ? 'Tear it open' : 'Shake the packet'} className="block rounded-3xl outline-offset-8">
              <span key={taps} className={taps ? 'packet-shake block' : 'bob block'}>
                <motion.span className="block" animate={taps >= TAPS ? { scale: 1.25, opacity: 0, transition: { duration: 0.4 } } : { scale: 1 + taps * 0.06, rotate: taps % 2 ? -4 : 3 }}><PacketArt open={taps >= TAPS - 1} className="h-[min(52vh,22rem)] w-auto drop-shadow-2xl" /></motion.span>
              </span>
            </button>
            <p className="poster mt-6 text-4xl">{taps === 0 ? 'Give it a shake' : taps < TAPS ? 'Now tear it!' : 'Opening…'}</p>
            <p className="mt-4 max-w-xs text-sm text-white/75">{CHAKRI_FINISHES.map((f) => `${f.name} ${f.odds}%`).join(', ')}. Never one you already have.</p>
          </motion.div>
        ) : (
          <div className="flex flex-col items-center">
            {got.chakri && finish ? (
              <>
                <motion.div className="w-[min(62vw,17rem)]" initial={{ scale: 0, rotate: -900 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 60, damping: 13 }}><Chakri id={got.chakri} /></motion.div>
                <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }}>
                  <p className="mx-auto mt-5 w-fit rounded-full border-2 border-white/80 px-3 py-0.5 text-sm font-bold capitalize" style={{ background: RARITY_INK[finish.rarity] }}>{finish.rarity}</p>
                  <p className="poster mt-3 text-4xl leading-tight sm:text-5xl">{finish.name} {getGame(c!.game)!.meta.name}</p>
                  <div className="mt-5 flex justify-center gap-2" aria-label="This set">{[1, 2, 3, 4].map((n) => <Chakri key={n} id={chakriId(c!.game, n)} found={got.wallet.owned.includes(chakriId(c!.game, n))} className="w-12" />)}</div>
                  {got.setComplete && <p className="mt-3 font-display text-xl font-extrabold text-[#ffd23f]">Full set! +{PACKET.setBonus} coins</p>}
                </motion.div>
              </>
            ) : (
              <p className="poster text-5xl">+{got.coins} coins</p>
            )}
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              {left > 0 && <Button size="lg" variant="highlight" onClick={again}>Open another ({left})</Button>}
              <Link to="/album?tab=chakris" onClick={close} className="press inline-flex h-14 items-center rounded-xl bg-[#fff6e0] px-7 text-lg font-bold text-[#17204a]">See my collection</Link>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}

/** How close the next packet is, and the button to open the ones you have. */
export function PacketMeter({ compact }: { compact?: boolean }) {
  const { data: w } = useWallet();
  if (!w) return null;
  const found = w.owned.filter((i) => parseChakri(i)).length;
  const need = PACKET.size - w.crunches;
  return (
    <section aria-label="Chakri packets" className="panel relative flex items-center gap-4 overflow-hidden p-4">
      <span className={w.packets ? 'bob shrink-0' : 'shrink-0'}><PacketArt className={compact ? 'h-20' : 'h-28'} /></span>
      <div className="min-w-0 flex-1">
        <h2 className="headline font-display text-2xl font-extrabold leading-tight">{w.packets ? `${w.packets} packet${w.packets > 1 ? 's' : ''} to open!` : 'Next packet'}</h2>
        <div className="mt-2 flex gap-1.5" role="img" aria-label={`${w.crunches} of ${PACKET.size} crunches`}>{Array.from({ length: PACKET.size }, (_, i) => <motion.span key={i} initial={false} animate={{ scale: i < w.crunches ? 1 : 0.94 }} transition={spring.snap} className={`h-4 flex-1 rounded-full border-2 border-[var(--edge)] ${i < w.crunches ? 'bg-hi' : 'bg-paper-3'}`} />)}</div>
        <p className="mt-1.5 text-sm text-ink-2">{w.packets ? '' : `${need} more crunch${need > 1 ? 'es' : ''}: a game is 1, a win is 2. `}<Link to="/album?tab=chakris" className="font-semibold underline">{found} of 128 chakris</Link></p>
        {w.packets > 0 && <Button size="sm" variant="highlight" className="mt-2" onClick={() => useMoments.getState().setPacket(true)}>Tear one open</Button>}
      </div>
    </section>
  );
}
