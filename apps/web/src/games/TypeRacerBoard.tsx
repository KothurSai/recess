import { Sticker } from '@/components/Sticker';
import { useEffect, useRef, useState } from 'react';
import { gearOf } from '@/components/Gear';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import type { TypeRacerState } from '@recess/shared';
import { serverNow } from '@/stores/room';
import { PlayerStrip, SEAT_STROKE, type BoardProps } from './common';
import { nameOf } from './kit';

const CARS = ['🚗', '🚕', '🚙', '🏎️', '🚓', '🚌', '🛺', '🚜', '🚒', '🛵'];

/** Red-red-green start lights driven by the server clock. */
export function StartLights({ startAt }: { startAt: number }) {
  const [left, setLeft] = useState(startAt - serverNow());
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const l = startAt - serverNow();
      setLeft(l);
      if (l > -800) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [startAt]);
  if (left < -700) return null;
  const go = left <= 0;
  const lights = [left <= 3000, left <= 2000, left <= 1000];
  return (
    <div className="flex items-center justify-center gap-3" aria-live="assertive" aria-label={go ? 'Go!' : `${Math.ceil(left / 1000)}`}>
      <div className="flex gap-2 rounded-2xl bg-ink px-3 py-2">
        {lights.map((on, i) => (
          <span key={i} className={clsx('size-7 rounded-full transition', go ? 'bg-[#3fe07a] shadow-[0_0_14px_#3fe07a]' : on ? 'bg-[#ff4d4d] shadow-[0_0_14px_#ff4d4d]' : 'bg-white/15')} />
        ))}
      </div>
      <motion.span key={go ? 'go' : Math.ceil(left / 1000)} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="w-16 font-display text-4xl font-extrabold">
        {go ? 'GO!' : Math.max(1, Math.ceil(left / 1000))}
      </motion.span>
    </div>
  );
}

export default function TypeRacerBoard({ game: g, snap, me, isPlayer, send }: BoardProps<TypeRacerState>) {
  const r = g.racers[me];
  const [idx, setIdx] = useState(r?.progress ?? 0);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  // Goes green on this device's own timer, so a late "race started" update can't hold the box shut.
  const [green, setGreen] = useState(serverNow() >= g.startAt);
  useEffect(() => {
    const wait = g.startAt - serverNow();
    setGreen(wait <= 0);
    if (wait <= 0) return;
    const t = setTimeout(() => setGreen(true), wait);
    return () => clearTimeout(t);
  }, [g.startAt]);
  const racing = g.phase !== 'done' && green;
  const finished = !!r?.finishedAt;
  // The server is the authority on progress; never fall behind it.
  useEffect(() => {
    if (r && r.progress > idx) setIdx(r.progress);
  }, [r?.progress]); // eslint-disable-line react-hooks/exhaustive-deps
  // If the server didn't accept a word (e.g. it arrived too fast), fall back to where it says we are.
  useEffect(() => {
    if (!r || idx <= r.progress) return;
    const t = setTimeout(() => {
      setIdx(r.progress);
      setText('');
    }, 4000); // long enough for a slow mobile connection to answer
    return () => clearTimeout(t);
  }, [idx, r?.progress]); // eslint-disable-line react-hooks/exhaustive-deps
  // Focus only once the box is enabled: focusing a disabled input silently does nothing.
  useEffect(() => {
    if (isPlayer && racing && !finished) input.current?.focus();
  }, [isPlayer, racing, finished]);

  const word = g.words[idx] ?? '';
  const last = idx === g.words.length - 1;
  const onChange = (v: string) => {
    if (!racing || finished) return;
    // A word is done on space (or, for the last word, when it matches exactly).
    if ((v.endsWith(' ') && v.trimEnd() === word) || (last && v === word)) {
      send({ type: 'word', index: idx, word });
      setIdx(idx + 1);
      setText('');
      return;
    }
    setText(v);
  };
  const wrong = text.length > 0 && !word.startsWith(text);
  const elapsed = Math.max(1, serverNow() - g.startAt);
  const liveWpm = r ? (finished ? r.wpm : Math.round(((r.chars / 5) / (elapsed / 60000)) || 0)) : 0;

  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={Object.fromEntries(g.players.map((p) => [p, `${g.racers[p]!.wpm} wpm`]))} extra={(id) => (g.racers[id]!.place ? <span className="text-xs font-bold">#{g.racers[id]!.place}</span> : null)} />
      {g.phase !== 'done' && serverNow() < g.startAt + 800 && <StartLights startAt={g.startAt} />}

      {/* The track */}
      <div className="space-y-1.5 rounded-2xl bg-[#3a3f4b] p-3">
        {g.players.map((p, i) => {
          const pr = g.racers[p]!;
          const pct = (pr.progress / g.words.length) * 100;
          return (
            <div key={p} className="border-b-2 border-dashed border-white/25 pb-1 last:border-0">
              <span className="name block text-xs font-semibold text-white/80">{nameOf(g.names, p)}</span>
              <div className="relative h-10">
              <span className="absolute right-0 top-0 h-full w-2 bg-[repeating-linear-gradient(0deg,#fff_0_5px,#111_5px_10px)]" aria-hidden />
              <motion.span
                className="absolute top-1/2 text-3xl"
                style={{ filter: p === me ? 'drop-shadow(0 0 6px #ffe45c)' : undefined }}
                animate={{ left: `calc((100% - 46px) * ${Math.min(pct, 100) / 100})`, y: '-50%' }}
                transition={{ type: 'spring', stiffness: 120, damping: 18 }}
                aria-label={`${nameOf(g.names, p)} ${Math.round(pct)}%`}
              >
                <span className="inline-block -scale-x-100" style={{ color: SEAT_STROKE[i % 4] }}><Sticker e={gearOf(snap, p)?.emblem ?? CARS[i % CARS.length]!} size={38} /></span>
              </motion.span>
              </div>
            </div>
          );
        })}
      </div>

      {/* The passage */}
      <p className="rounded-2xl border-2 border-rule bg-paper-2 p-5 font-sans text-xl leading-relaxed sm:text-2xl" aria-label="Passage">
        {g.words.map((w, i) => (
          <span key={i} className={clsx(i < idx ? 'text-good' : i === idx ? 'rounded bg-hi/60 underline dark:bg-hi/20 decoration-2 underline-offset-4' : 'text-ink-2')}>
            {i === idx && text ? (
              <>
                <span className={wrong ? 'bg-bad/30 text-bad' : 'text-good'}>{w.slice(0, text.length)}</span>
                {w.slice(text.length)}
              </>
            ) : (
              w
            )}{' '}
          </span>
        ))}
      </p>

      {isPlayer && !finished && g.phase !== 'done' && (
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={input}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            onPaste={(e) => e.preventDefault()}
            disabled={!racing}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label="Type here"
            placeholder={racing ? 'Type here…' : 'Wait for green…'}
            className={clsx('h-14 flex-1 rounded-xl border-2 bg-paper-2 px-4 text-xl outline-none', wrong ? 'border-bad' : 'border-ink/60 focus:border-c-blue')}
          />
          <span className="w-28 text-right font-display text-3xl font-extrabold tabular-nums">{liveWpm} <span className="text-base font-semibold text-ink-3">wpm</span></span>
        </div>
      )}
      {finished && <p className="text-center font-display text-2xl font-bold">Finished {r!.place === 1 ? '1st 🏆' : `#${r!.place}`} at {r!.wpm} WPM — waiting for the others…</p>}
      <p className="text-center text-sm text-ink-3">Capitals and punctuation count. Pasting is disabled.</p>
    </div>
  );
}
