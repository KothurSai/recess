import { useEffect, useState } from 'react';
import clsx from 'clsx';
import type { HangmanState } from '@recess/shared';
import { Button, Input } from '@/components/ui';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';
import { nameOf } from './kit';

type View = Omit<HangmanState, 'secret'> & { secret: string | null; masked: string };

const PARTS = [
  'M30 190h100', // base
  'M60 190V20', // pole
  'M60 20h70', // beam
  'M130 20v22', // rope
  'circle', // head
  'M130 78v50', // body
  'M130 92l-22 20', // arm
  'M130 92l22 20', // arm
  'M130 128l-18 34', // leg
  'M130 128l18 34', // leg
];

function Gallows({ wrong, lives }: { wrong: number; lives: number }) {
  // Spread the drawing over however many lives there are: gallows first, then the person.
  const shown = Math.round((wrong / lives) * PARTS.length);
  return (
    <svg viewBox="0 0 180 200" className="h-48 w-auto text-ink" role="img" aria-label={`${wrong} of ${lives} wrong guesses`}>
      {/* Faint pencil guide, so an untouched page doesn't look empty. */}
      <g fill="none" stroke="currentColor" strokeWidth={3} strokeDasharray="2 7" strokeLinecap="round" opacity={0.22}>
        {PARTS.map((d, i) => (d === 'circle' ? <circle key={i} cx={130} cy={60} r={18} /> : <path key={i} d={d} />))}
      </g>
      {PARTS.map((d, i) =>
        i < shown ? (
          d === 'circle' ? (
            <circle key={i} cx={130} cy={60} r={18} fill="none" stroke="currentColor" strokeWidth={5} className="draw-in" style={{ ['--len' as string]: 120 }} />
          ) : (
            <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" className="draw-in" style={{ ['--len' as string]: 180 }} />
          )
        ) : null,
      )}
    </svg>
  );
}

export default function HangmanBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<View>) {
  const [word, setWord] = useState('');
  const [hint, setHint] = useState('');
  const [solve, setSolve] = useState('');
  const guessers = g.players.filter((p) => p !== g.setter && !g.left.includes(p));
  const myTurn = isPlayer && snap.activePlayers.includes(me) && g.phase === 'guessing';
  const iAmSetter = g.setter === me;

  useEffect(() => {
    if (!myTurn) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input,textarea')) return;
      const l = e.key.toLowerCase();
      if (/^[a-z]$/.test(l) && !g.guessed.includes(l)) void act({ type: 'letter', letter: l });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [myTurn, g.guessed, act]);

  const lastEvent = g.events.at(-1);

  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={g.scores} extra={(id) => (id === g.setter ? <span className="text-xs font-semibold text-ink-3">setter</span> : null)} />
      <TurnBanner
        snap={snap}
        me={me}
        yourTurn={g.phase === 'setting' ? 'Choose a secret word' : 'Your guess — pick a letter'}
        waitingFor={g.phase === 'setting' ? `${nameOf(g.names, g.setter)} is choosing a word…` : g.phase === 'reveal' ? (g.result === 'solved' ? 'Solved!' : 'Hanged!') : undefined}
        total={g.cfg.turnSeconds || undefined}
        upNext={g.phase === 'reveal' && (g.round + 1 < g.totalRounds ? 'Next word coming up…' : 'Final scores coming up…')}
      >
        <span className="text-sm font-semibold text-ink-2">Round {g.round + 1} of {g.totalRounds}</span>
      </TurnBanner>

      {g.phase === 'setting' && iAmSetter ? (
        <form
          className="mx-auto max-w-md space-y-3 rounded-2xl border-2 border-rule p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act({ type: 'set', word, hint: hint || undefined })) setWord('');
          }}
        >
          <p className="font-display text-lg font-bold">Pick a word for the others to guess</p>
          <Input value={word} onChange={(e) => setWord(e.target.value.replace(/[^a-zA-Z ]/g, ''))} placeholder="Secret word or phrase" maxLength={30} aria-label="Secret word" autoComplete="off" />
          <Input value={hint} onChange={(e) => setHint(e.target.value)} placeholder="Category hint (optional)" maxLength={30} aria-label="Hint" />
          <div className="flex gap-2">
            <Button type="submit" disabled={word.trim().length < 3} loading={pending}>Use this word</Button>
            <Button type="button" variant="secondary" onClick={() => void act({ type: 'random' })}>Give me a random one</Button>
          </div>
        </form>
      ) : g.phase === 'setting' ? null : (
        <div className="grid items-center gap-6 md:grid-cols-[auto_1fr]">
          <div key={g.wrong} className={clsx('flex justify-center', g.wrong > 0 && 'nudge')}>
            <Gallows wrong={g.wrong} lives={g.lives} />
          </div>
          <div className="space-y-4 text-center md:text-left">
            {g.hint && <p className="text-sm font-semibold uppercase text-ink-3">Hint: {g.hint}</p>}
            <p className="break-words font-hand text-5xl font-bold tracking-[0.35em] sm:text-6xl" aria-label={`Word: ${g.masked.replace(/_/g, 'blank ')}`}>
              {[...g.masked].map((c, i) => <span key={`${i}${c}`} className={clsx('inline-block', /[a-z]/i.test(c) && 'stamp')}>{c === ' ' ? '\u00a0' : c}</span>)}
            </p>
            {iAmSetter && g.secret && g.phase === 'guessing' && <p className="text-sm text-ink-2">Your word: <b>{g.secret}</b></p>}
            {(g.phase === 'reveal' || g.phase === 'done') && g.secret && (
              <p className="rise text-lg">
                The word was <b className="hl">{g.secret}</b>
              </p>
            )}
            <p className="text-ink-2">{g.lives - g.wrong} wrong guesses left</p>
            {lastEvent && (
              <p className="text-sm text-ink-3" aria-live="polite">
                {nameOf(g.names, lastEvent.player)}{' '}
                {lastEvent.kind === 'hit' ? `found “${lastEvent.text}”` : lastEvent.kind === 'miss' ? `missed with “${lastEvent.text}”` : lastEvent.kind === 'solved' ? 'solved it!' : lastEvent.kind === 'wrong-solve' ? `guessed “${lastEvent.text}” — wrong` : 'ran out of time'}
              </p>
            )}
          </div>
        </div>
      )}

      {g.phase === 'guessing' && !iAmSetter && (
        <div className="space-y-4">
          <div className="mx-auto flex max-w-2xl flex-wrap justify-center gap-1.5" role="group" aria-label="Letters">
            {'abcdefghijklmnopqrstuvwxyz'.split('').map((l) => {
              const used = g.guessed.includes(l);
              const hit = used && g.masked.includes(l);
              return (
                <button
                  key={l}
                  disabled={!myTurn || used || pending}
                  onClick={() => void act({ type: 'letter', letter: l })}
                  className={clsx(
                    'size-10 rounded-lg border-2 font-display text-lg font-bold uppercase transition sm:size-11',
                    used ? (hit ? 'stamp border-good/50 bg-good/15 text-good' : 'border-rule text-ink-3 line-through') : 'border-ink/70 bg-paper-2 enabled:hover:bg-hi enabled:hover:text-hi-ink',
                    !myTurn && !used && 'opacity-60',
                  )}
                >
                  {l}
                </button>
              );
            })}
          </div>
          {myTurn && (
            <form
              className="mx-auto flex max-w-md gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (solve.trim() && (await act({ type: 'solve', word: solve.trim() }))) setSolve('');
              }}
            >
              <Input value={solve} onChange={(e) => setSolve(e.target.value)} placeholder="Know it? Solve the whole word" aria-label="Solve" maxLength={40} autoComplete="off" />
              <Button type="submit" variant="secondary" disabled={!solve.trim()}>Solve</Button>
            </form>
          )}
          <p className="text-center text-sm text-ink-3">Type a letter on your keyboard, or tap one. A wrong solve costs a life.</p>
        </div>
      )}
      {g.phase === 'guessing' && iAmSetter && <p className="text-center text-ink-2">You set this word — watch them squirm. {guessers.length} guessing.</p>}
    </div>
  );
}
