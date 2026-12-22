import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import type { AntakshariState } from '@recess/shared';
import { Button, Input } from '@/components/ui';
import { PlayerStrip, TEAM_LABEL, TurnBanner, type BoardProps } from './common';
import { nameOf } from './kit';

export default function AntakshariBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<AntakshariState>) {
  const [line, setLine] = useState('');
  const logRef = useRef<HTMLOListElement>(null);
  const myTeam = g.teams[0].includes(me) ? 0 : g.teams[1].includes(me) ? 1 : -1;
  const canSing = isPlayer && g.phase === 'sing' && myTeam === g.team;
  const canJudge = isPlayer && g.phase === 'judge' && myTeam !== -1 && myTeam !== g.team && !(me in g.judges);
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' });
  }, [g.log.length]);
  useEffect(() => {
    setLine('');
  }, [g.letter]);

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {([0, 1] as const).map((t) => (
          <div key={t} className={clsx('rounded-2xl border-2 p-3', g.team === t && g.phase !== 'done' ? 'border-ink bg-hi/30' : 'border-rule')}>
            <p className="mb-2 flex justify-between font-display text-lg font-bold">
              {TEAM_LABEL[t]} <span>{g.points[t]} pts</span>
            </p>
            <PlayerStrip snap={snap} me={me} ids={g.teams[t]} />
          </div>
        ))}
      </div>
      <TurnBanner snap={snap} me={me} yourTurn={g.phase === 'sing' ? `Your team’s turn — sing a line starting with ${g.letter}` : 'Judge their song'} waitingFor={g.phase === 'sing' ? `${TEAM_LABEL[g.team]} is singing…` : 'The other team is judging…'} total={g.phase === 'sing' ? g.cfg.turnSeconds : undefined} />

      <div className="flex flex-col items-center gap-4">
        <motion.div key={g.letter} initial={{ scale: 0.5, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} className="grid size-28 place-items-center rounded-3xl bg-ink font-display text-7xl font-extrabold text-paper shadow-ink" aria-label={`Letter ${g.letter}`}>
          {g.letter}
        </motion.div>
        {g.pending && g.phase === 'judge' && (
          <div className="max-w-xl rounded-2xl border-2 border-ink/70 bg-paper-2 p-5 text-center">
            <p className="font-hand text-3xl">“{g.pending.line}”</p>
            <p className="mt-1 text-sm text-ink-3">sung by {nameOf(g.names, g.pending.singer)}</p>
            {canJudge && (
              <div className="mt-4 flex justify-center gap-3">
                <Button onClick={() => void act({ type: 'judge', ok: true })}>👍 Real song, counts</Button>
                <Button variant="secondary" onClick={() => void act({ type: 'judge', ok: false })}>👎 Not a song</Button>
              </div>
            )}
          </div>
        )}
        {canSing && (
          <form
            className="flex w-full max-w-xl gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await act({ type: 'sing', line: line.trim() })) setLine('');
            }}
          >
            <Input value={line} onChange={(e) => setLine(e.target.value)} maxLength={120} aria-label={`A song line starting with ${g.letter}`} placeholder={`Type the first line you sing (starts with ${g.letter})`} autoComplete="off" className="font-hand !text-2xl" />
            <Button type="submit" loading={pending} disabled={line.trim().length < 3}>Sing it</Button>
          </form>
        )}
        <p className="text-sm text-ink-3">Sing it out loud on your call, then type the first line. The next team’s letter is the last letter of your line.</p>
      </div>

      <ol ref={logRef} className="mx-auto max-h-60 max-w-2xl space-y-1.5 overflow-y-auto" aria-label="Songs so far">
        {g.log.map((e, i) => (
          <li key={i} className={clsx('flex items-baseline justify-between gap-3 rounded-xl px-3 py-1.5', e.accepted ? 'bg-paper-2' : 'text-ink-3 line-through')}>
            <span className="font-hand text-xl">
              <b>{e.letter}</b> · {e.line}
            </span>
            <span className="shrink-0 text-xs">{TEAM_LABEL[e.team]} · {nameOf(g.names, e.singer)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
