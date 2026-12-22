import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import type { TypingTestState } from '@recess/shared';
import { serverNow } from '@/stores/room';
import { PlayerStrip, type BoardProps } from './common';
import { StartLights } from './TypeRacerBoard';

export default function TypingTestBoard({ game: g, snap, me, isPlayer, send }: BoardProps<TypingTestState>) {
  const t = g.typists[me];
  const [idx, setIdx] = useState(t?.index ?? 0);
  const [localMarks, setLocalMarks] = useState<boolean[]>(t?.marks ?? []);
  const [text, setText] = useState('');
  const [now, setNow] = useState(serverNow());
  const input = useRef<HTMLInputElement>(null);
  const live = g.phase !== 'done' && now >= g.startAt && now < g.endAt;

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      setNow(serverNow());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => {
    if (t && t.index > idx) {
      setIdx(t.index);
      setLocalMarks(t.marks);
    }
  }, [t?.index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (live) input.current?.focus();
  }, [live]);
  // Words the server didn't accept roll back to its count.
  useEffect(() => {
    if (!t || idx <= t.index) return;
    const timer = setTimeout(() => {
      setIdx(t.index);
      setLocalMarks(t.marks);
    }, 1500);
    return () => clearTimeout(timer);
  }, [idx, t?.index]); // eslint-disable-line react-hooks/exhaustive-deps

  // Show the words three lines at a time, scrolling as you go.
  const PER_LINE = 10;
  const line = Math.floor(idx / PER_LINE);
  const visible = useMemo(() => g.words.slice(Math.max(0, line - 1) * PER_LINE, (Math.max(0, line - 1) + 3) * PER_LINE), [g.words, line]);
  const offset = Math.max(0, line - 1) * PER_LINE;
  const word = g.words[idx] ?? '';

  const onChange = (v: string) => {
    if (!live) return;
    if (v.endsWith(' ')) {
      const typed = v.trim();
      if (!typed) return;
      send({ type: 'word', text: typed });
      setLocalMarks((m) => [...m, typed === word]);
      setIdx((i) => i + 1);
      setText('');
      return;
    }
    setText(v);
  };

  const secondsLeft = Math.max(0, Math.ceil((g.endAt - Math.max(now, g.startAt)) / 1000));
  const correctChars = localMarks.reduce((a, ok, i) => a + (ok ? (g.words[i]?.length ?? 0) + 1 : 0), 0);
  const wpm = live ? Math.round(correctChars / 5 / (Math.max(1000, now - g.startAt) / 60000)) : (t?.wpm ?? 0);
  const typedRight = word.startsWith(text);

  return (
    <div className="space-y-5">
      {g.players.length > 1 && <PlayerStrip snap={snap} me={me} ids={g.players} scores={Object.fromEntries(g.players.map((p) => [p, `${g.typists[p]!.wpm}`]))} />}
      {g.phase !== 'done' && now < g.startAt + 800 && <StartLights startAt={g.startAt} />}
      <div className="flex items-end justify-between">
        <motion.span key={secondsLeft} initial={{ scale: secondsLeft <= 5 && live ? 1.3 : 1 }} animate={{ scale: 1 }} className={clsx('font-display text-6xl font-extrabold tabular-nums', secondsLeft <= 5 && live && 'text-bad')}>
          {g.phase === 'done' ? 'Time!' : secondsLeft}
        </motion.span>
        <div className="text-right">
          <p className="font-display text-4xl font-extrabold tabular-nums">{wpm}<span className="ml-1 text-base font-semibold text-ink-3">wpm</span></p>
          <p className="text-sm text-ink-2">{localMarks.length ? Math.round((localMarks.filter(Boolean).length / localMarks.length) * 100) : 100}% accuracy</p>
        </div>
      </div>
      <div
        className="relative rounded-2xl border-2 border-rule bg-paper-2 p-5 text-2xl leading-[2.6rem] sm:text-[1.7rem]"
        onClick={() => input.current?.focus()}
        aria-label="Words to type"
      >
        <div className="flex flex-wrap gap-x-3">
          {visible.map((w, k) => {
            const i = k + offset;
            const done = i < idx;
            const cur = i === idx;
            return (
              <span key={i} className={clsx('relative', done ? (localMarks[i] ? 'text-good' : 'text-bad line-through decoration-2') : cur ? 'text-ink' : 'text-ink-3')}>
                {cur
                  ? [...w].map((ch, j) => (
                      <span key={j} className={clsx(j < text.length && (text[j] === ch ? 'text-good' : 'bg-bad/25 text-bad'))}>
                        {ch}
                      </span>
                    ))
                  : w}
                {cur && <motion.span layoutId="caret" className="absolute -bottom-1 left-0 h-1 rounded bg-c-blue" style={{ width: `${Math.max(8, (text.length / Math.max(1, w.length)) * 100)}%` }} />}
              </span>
            );
          })}
        </div>
        {isPlayer && g.phase !== 'done' && (
          <input
            ref={input}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            onPaste={(e) => e.preventDefault()}
            disabled={!live}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label="Type the highlighted word, then press space"
            className={clsx('mt-4 h-12 w-full rounded-xl border-2 bg-paper px-4 text-xl outline-none', typedRight ? 'border-ink/40 focus:border-c-blue' : 'border-bad')}
            placeholder={live ? '' : now < g.startAt ? 'Get ready…' : ''}
          />
        )}
      </div>
      {g.phase === 'done' && (
        <div className="grid gap-3 sm:grid-cols-3">
          {g.players.map((p) => (
            <div key={p} className={clsx('rounded-2xl border-2 p-4 text-center', p === me ? 'border-ink' : 'border-rule')}>
              <p className="text-sm text-ink-3">{g.names[p]}</p>
              <p className="font-display text-4xl font-extrabold">{g.typists[p]!.wpm} <span className="text-base text-ink-3">wpm</span></p>
              <p className="text-sm text-ink-2">{g.typists[p]!.accuracy}% accuracy · {g.typists[p]!.correct} words</p>
            </div>
          ))}
        </div>
      )}
      <p className="text-center text-sm text-ink-3">Press space after each word. Only correct words count.</p>
    </div>
  );
}
