import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import type { WyrState } from '@recess/shared';
import { Button } from '@/components/ui';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';

type View = WyrState & { rounds: (WyrState['rounds'][number] & { voted?: string[] })[] };

export default function WyrBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<View>) {
  const r = g.rounds[Math.min(g.round, g.rounds.length - 1)]!;
  const mine = r.votes[me];
  const [choice, setChoice] = useState<'a' | 'b' | null>(null);
  const [predict, setPredict] = useState<'a' | 'b' | null>(null);
  useEffect(() => {
    setChoice(null);
    setPredict(null);
  }, [g.round]);
  const voting = g.phase === 'voting';
  const canVote = isPlayer && voting && !mine && !g.left.includes(me);
  const all = Object.values(r.votes);
  const countA = all.filter((v) => v.choice === 'a').length;
  const total = Math.max(1, all.length);
  const votedCount = r.voted?.length ?? all.length;
  const option = (k: 'a' | 'b') => {
    const text = k === 'a' ? r.a : r.b;
    const pct = Math.round(((k === 'a' ? countA : all.length - countA) / total) * 100);
    const winner = !voting && r.majority === k;
    const names = !voting ? Object.entries(r.votes).filter(([, v]) => v.choice === k).map(([p]) => g.names[p]) : [];
    return (
      <button
        disabled={!canVote}
        onClick={() => setChoice(k)}
        aria-pressed={choice === k || mine?.choice === k}
        className={clsx(
          'relative flex min-h-40 flex-col justify-between overflow-hidden rounded-3xl border-2 p-5 text-left transition',
          k === 'a' ? 'border-c-blue' : 'border-c-red',
          (choice === k || mine?.choice === k) && (k === 'a' ? 'bg-c-blue/15' : 'bg-c-red/15'),
          canVote && 'hover:-translate-y-0.5',
          winner && 'ring-4 ring-hi',
        )}
      >
        {!voting && <motion.span className={clsx('absolute inset-y-0 left-0 opacity-20', k === 'a' ? 'bg-c-blue' : 'bg-c-red')} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8 }} aria-hidden />}
        <span className="relative font-display text-2xl font-bold leading-tight">{text}</span>
        {!voting && (
          <span className="relative mt-3 text-sm">
            <b className="text-xl">{pct}%</b> {names.length > 0 && <span className="text-ink-2">— {names.join(', ')}</span>}
          </span>
        )}
      </button>
    );
  };
  const pair = g.players.length - g.left.length === 2;
  const theirs = pair ? Object.entries(r.votes).find(([p]) => p !== me)?.[1].choice : undefined;
  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={g.scores} />
      <TurnBanner snap={snap} me={me} yourTurn={pair ? 'Pick one, then guess theirs' : 'Pick one, then guess the room'} waitingFor={voting ? `${votedCount} of ${g.players.length - g.left.length} voted` : r.majority === 'tie' ? 'A perfect split!' : 'The room has spoken'} total={g.cfg.voteSeconds} upNext={!voting && (g.round + 1 < g.rounds.length ? 'Next question coming up…' : 'Final scores coming up…')}>
        <span className="text-sm font-semibold text-ink-2">Question {Math.min(g.round + 1, g.rounds.length)} of {g.rounds.length}</span>
      </TurnBanner>
      <p className="text-center font-hand text-3xl">Would you rather…</p>
      <div className="grid gap-4 md:grid-cols-2">
        {option('a')}
        {option('b')}
      </div>
      {canVote && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-rule p-4">
          <p className="font-semibold">{pair ? 'Which will the other player pick?' : 'Which will most people pick?'} <span className="font-normal text-ink-2">(a right guess scores a point)</span></p>
          <div className="flex gap-2">
            {(['a', 'b'] as const).map((k) => (
              <Button key={k} variant={predict === k ? 'primary' : 'secondary'} onClick={() => setPredict(k)} aria-pressed={predict === k}>
                {k === 'a' ? 'The blue one' : 'The red one'}
              </Button>
            ))}
          </div>
          <Button variant="highlight" disabled={!choice || !predict} loading={pending} onClick={() => void act({ type: 'vote', choice, predict })}>
            Lock in my answer
          </Button>
        </div>
      )}
      {mine && voting && <p className="text-center text-ink-2">Locked in. Waiting for everyone else…</p>}
      {!voting && mine && (theirs || r.majority !== 'tie') && <p className="text-center font-semibold">{mine.predict === (theirs ?? r.majority) ? (pair ? 'You read their mind: +1' : 'You read the room: +1') : pair ? 'They surprised you this time.' : 'You guessed the room wrong this time.'}</p>}
    </div>
  );
}
