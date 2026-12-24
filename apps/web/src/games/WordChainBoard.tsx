import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import type { WordChainState } from '@recess/shared';
import { Button, Input } from '@/components/ui';
import { PlayerStrip, TurnBanner, playerById, type BoardProps } from './common';

type View = WordChainState & { minLength: number };

export default function WordChainBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<View>) {
  const [word, setWord] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const myTurn = isPlayer && g.order[g.turn] === me && !g.finished;
  useEffect(() => {
    if (myTurn) {
      setWord(g.letter.toLowerCase());
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [myTurn, g.words.length, g.letter]);
  useEffect(() => {
    listRef.current?.scrollTo({ left: listRef.current.scrollWidth, behavior: 'smooth' });
  }, [g.words.length]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!word.trim()) return;
    if (await act({ type: 'word', word: word.trim() })) setWord('');
  };
  const lastEvent = g.events[g.events.length - 1];

  return (
    <div className="space-y-6">
      <PlayerStrip
        snap={snap}
        me={me}
        ids={g.order}
        scores={Object.fromEntries(g.order.map((p) => [p, g.points[p] ?? 0]))}
        extra={(id) => (
          <span className="text-sm" aria-label={`${g.lives[id] ?? 0} lives`}>
            {g.lives[id]! > 0 ? '❤️'.repeat(g.lives[id]!) : '💀'}
          </span>
        )}
      />
      <TurnBanner snap={snap} me={me} yourTurn={`Your word — starts with ${g.letter}`} total={g.turnSeconds} />

      <ol ref={listRef} className="scrollbar-none flex items-center gap-1 overflow-x-auto py-2" aria-label="Word chain">
        {g.words.length === 0 && <li className="text-ink-3">The chain starts with the letter {g.letter}.</li>}
        {g.words.map((w, i) => (
          <li key={i} className={clsx('flex shrink-0 items-center gap-1', i === g.words.length - 1 && 'link-in')}>
            {i > 0 && <span className="h-0.5 w-4 bg-ink/30" aria-hidden />}
            <span className="rounded-full border-2 border-rule bg-paper-2 px-3 py-1 font-hand text-2xl font-bold" title={playerById(snap, w.player)?.displayName}>
              {w.word.slice(0, -1)}
              <span className="hl">{w.word.slice(-1)}</span>
            </span>
          </li>
        ))}
      </ol>

      <div className="flex flex-col items-center gap-4">
        <div key={`${g.letter}${g.words.length}`} className="flip-in grid size-28 place-items-center rounded-3xl bg-ink font-display text-7xl font-extrabold text-paper shadow-ink" aria-label={`Current letter ${g.letter}`}>
          {g.letter}
        </div>
        {myTurn ? (
          <form onSubmit={submit} className="flex w-full max-w-md gap-2">
            <Input
              ref={inputRef}
              value={word}
              onChange={(e) => setWord(e.target.value.replace(/[^a-zA-Z]/g, ''))}
              aria-label={`Word starting with ${g.letter}`}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={40}
              className="!h-14 font-hand !text-3xl"
            />
            <Button type="submit" size="lg" loading={pending}>Play</Button>
          </form>
        ) : (
          <p className="text-ink-2">{g.finished ? '' : `${playerById(snap, g.order[g.turn]!)?.displayName ?? 'Someone'} is thinking…`}</p>
        )}
        <p className="text-sm text-ink-3">At least {g.minLength} letters. No repeats. Real English words only.</p>
        {lastEvent && (
          <p key={g.events.length} className={clsx('nudge text-sm font-semibold', lastEvent.kind === 'out' ? 'text-bad' : 'text-ink-2')}>
            {playerById(snap, lastEvent.player)?.displayName ?? 'A player'} {lastEvent.kind === 'out' ? 'is out!' : 'ran out of time and lost a life'}
          </p>
        )}
      </div>
    </div>
  );
}
