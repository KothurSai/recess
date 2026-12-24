import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CHEERS, DEFAULT_CHEERS } from './cheers';
import { perform } from './stage';
import { reducedMotion } from '@/lib/motion';
import { say } from '@/lib/sound';

/** Which of the three scenes to show: worked out from the match, so everyone in the room sees the same one. */
export function cheerIndex(seed: string | number): number {
  let h = 7;
  for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 3;
}

/** The game's own celebration, full screen, once. Tap anywhere to skip it. */
export function GameCheer({ gameId, seed, voice = true, onDone }: { gameId: string; seed: string | number; voice?: boolean; onDone?(): void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [over, setOver] = useState(reducedMotion);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const i = cheerIndex(seed);
    if (voice) say(`win/${gameId}-${i + 1}`, { after: 650 });
    if (reducedMotion()) return void done.current?.();
    setOver(false);
    const finish = () => { setOver(true); done.current?.(); };
    const stop = perform(ref.current!, (CHEERS[gameId] ?? DEFAULT_CHEERS)[i]!, finish);
    const skip = () => { stop(); finish(); };
    const t = setTimeout(() => window.addEventListener('pointerdown', skip, { once: true }), 500);
    return () => { clearTimeout(t); stop(); window.removeEventListener('pointerdown', skip); };
  }, [gameId, seed, voice]);
  return createPortal(<canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[55] size-full" style={{ display: over ? 'none' : undefined }} />, document.body);
}
