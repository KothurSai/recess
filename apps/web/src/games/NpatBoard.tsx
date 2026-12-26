import { useEffect, useMemo, useState } from 'react';
import { Emblem, gearOf } from '@/components/Gear';
import clsx from 'clsx';
import { autoValid, type NpatRound, type NpatState } from '@recess/shared';
import { Button, Countdown } from '@/components/ui';
import { UpNext, playerById, type BoardProps } from './common';

type RoundView = NpatRound & { locked?: string[] };
type View = Omit<NpatState, 'rounds'> & { rounds: RoundView[] };

export default function NpatBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<View>) {
  const round = g.rounds[g.round]!;
  const cats = g.cfg.categories;
  const name = (id: string) => playerById(snap, id)?.displayName ?? g.names[id] ?? 'Player';
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div key={g.round} className="flip-in grid size-20 place-items-center rounded-2xl bg-ink font-display text-6xl font-extrabold text-paper shadow-ink" aria-label={`Letter ${round.letter}`}>
            {round.letter}
          </div>
          <div>
            <p className="font-display text-xl font-bold">
              Round {g.round + 1} of {g.cfg.rounds}
            </p>
            <p className="text-ink-2">{g.phase === 'answering' ? 'Fill every box with this letter' : g.phase === 'review' ? 'Check everyone’s answers' : 'Round scores'}</p>
          </div>
        </div>
        {g.phase !== 'answering' && g.phase !== 'review' ? <UpNext deadline={snap.deadline}>{g.round + 1 < g.cfg.rounds ? 'Next letter' : 'Final scores'}</UpNext> : <Countdown deadline={snap.deadline} total={g.phase === 'answering' ? g.cfg.roundSeconds : g.phase === 'review' ? g.cfg.reviewSeconds : undefined} />}
      </div>
      {g.stopCalledBy && g.phase === 'answering' && (
        <p className="stamp rounded-xl bg-bad/10 px-4 py-2 text-center font-display text-lg font-bold text-bad" role="alert">
          {g.stopCalledBy === me ? 'You shouted STOP!' : `${name(g.stopCalledBy)} shouted STOP!`} Pens down in seconds.
        </p>
      )}

      {g.phase === 'answering' && <Sheet key={g.round} g={g} round={round} me={me} isPlayer={isPlayer} act={act} pending={pending} name={name} />}
      {(g.phase === 'review' || g.phase === 'results' || g.phase === 'done') && (
        <Review g={g} round={round} me={me} isPlayer={isPlayer} isHost={snap.hostId === me} act={act} name={name} cats={cats} />
      )}

      <section aria-label="Totals" className="flex flex-wrap gap-2">
        {g.players
          .slice()
          .sort((a, b) => (g.totals[b] ?? 0) - (g.totals[a] ?? 0))
          .map((p) => (
            <span key={p} className="rounded-full border-2 border-rule bg-paper-2 px-3 py-1">
              {name(p)} <Emblem look={gearOf(snap, p)} /> <span className="font-hand text-xl font-bold">{g.totals[p] ?? 0}</span>
            </span>
          ))}
      </section>
    </div>
  );
}

function Sheet({ g, round, me, isPlayer, act, pending, name }: { g: View; round: RoundView; me: string; isPlayer: boolean; act(a: unknown): Promise<boolean>; pending: boolean; name(id: string): string }) {
  const cats = g.cfg.categories;
  const storageKey = `npat-draft-${round.letter}-${g.round}`;
  const [answers, setAnswers] = useState<string[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(storageKey) ?? '') as string[];
    } catch {
      return cats.map(() => '');
    }
  });
  // Drafts survive an accidental refresh mid-round.
  useEffect(() => {
    sessionStorage.setItem(storageKey, JSON.stringify(answers));
  }, [answers, storageKey]);
  const locked = round.locked?.includes(me) ?? false;
  const filled = answers.filter((a) => autoValid(a, round.letter)).length;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await act({ type: 'submit', answers })) sessionStorage.removeItem(storageKey);
  };
  if (!isPlayer) return <p className="text-ink-2">Players are writing their answers…</p>;
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="overflow-hidden rounded-2xl border-2 border-ink/70 bg-paper-2">
        {cats.map((c, i) => {
          const v = answers[i] ?? '';
          const ok = autoValid(v, round.letter);
          return (
            <label key={c} className="flex items-center gap-3 border-b border-rule px-4 py-2 last:border-b-0">
              <span className="w-24 shrink-0 font-semibold text-ink-2 sm:w-32">{c}</span>
              <span className="h-8 w-0.5 bg-margin/60" aria-hidden />
              <input
                value={v}
                disabled={locked}
                onChange={(e) => setAnswers((a) => a.map((x, k) => (k === i ? e.target.value.slice(0, 40) : x)))}
                placeholder={`${round.letter}…`}
                className="h-11 min-w-0 flex-1 bg-transparent font-hand text-3xl text-ink placeholder:text-ink-3/50 focus:outline-none"
                autoComplete="off"
                autoCapitalize="words"
                aria-label={`${c} starting with ${round.letter}`}
                autoFocus={i === 0}
              />
              {v && <span key={String(ok)} className={clsx('stamp text-lg', ok ? 'text-good' : 'text-bad')} aria-label={ok ? 'starts with the right letter' : 'must start with the letter'}>{ok ? '✓' : '✗'}</span>}
            </label>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-3">
          {round.locked?.length ?? 0} of {g.players.length} locked in
          {round.locked?.length ? `: ${round.locked.map(name).join(', ')}` : ''}
        </p>
        {locked ? (
          <p className="font-semibold text-good">Locked in. Waiting for the others…</p>
        ) : (
          <Button type="submit" size="lg" variant={filled === cats.length && g.cfg.stopEnabled ? 'highlight' : 'primary'} loading={pending}>
            {filled === cats.length && g.cfg.stopEnabled ? 'Lock in and shout STOP!' : 'Lock in answers'}
          </Button>
        )}
      </div>
    </form>
  );
}

function Review({ g, round, me, isPlayer, isHost, act, name, cats }: { g: View; round: RoundView; me: string; isPlayer: boolean; isHost: boolean; act(a: unknown): Promise<boolean>; name(id: string): string; cats: string[] }) {
  const reviewing = g.phase === 'review';
  const done = round.reviewDone.includes(me);
  const others = (p: string) => g.players.filter((x) => x !== p).length;
  const groups = useMemo(() => {
    // Highlight shared answers so players see duplicates at a glance.
    const m = new Map<string, number>();
    for (const p of g.players) round.answers[p]?.forEach((a, c) => {
      const k = `${c}:${a.trim().toLowerCase()}`;
      if (a.trim()) m.set(k, (m.get(k) ?? 0) + 1);
    });
    return m;
  }, [g.players, round.answers]);
  return (
    <div className="space-y-4">
      {reviewing && (
        <p className="text-ink-2">
          Tap <strong>Challenge</strong> on answers that don’t look right. More than half of the other players must agree to strike one.
          {isHost && ' As host you can also force an answer valid or invalid.'}
        </p>
      )}
      <div className="overflow-x-auto rounded-2xl border-2 border-ink/70 bg-paper-2">
        <table className="w-full min-w-[36rem] text-left">
          <thead>
            <tr className="border-b-2 border-ink/30">
              <th className="px-3 py-2 font-semibold text-ink-2">Player</th>
              {cats.map((c) => (
                <th key={c} className="px-3 py-2 font-semibold text-ink-2">{c}</th>
              ))}
              {round.scores && <th className="px-3 py-2 text-right font-semibold text-ink-2">Round</th>}
            </tr>
          </thead>
          <tbody>
            {g.players.map((p) => (
              <tr key={p} className="rise border-b border-rule last:border-b-0 align-top" style={{ animationDelay: `${g.players.indexOf(p) * 90}ms` }}>
                <td className="px-3 py-2 font-semibold">{name(p)}{p === me && <span className="font-normal text-ink-3"> (you)</span>}</td>
                {cats.map((_, c) => {
                  const a = round.answers[p]?.[c] ?? '';
                  const valid = autoValid(a, round.letter);
                  const ch = round.challenges[p]?.[c] ?? [];
                  const forced = round.referee[p]?.[c] ?? null;
                  const pts = round.scores?.[p]?.[c];
                  const iChallenged = ch.includes(me);
                  const struck = forced === 'invalid' || (!forced && ch.length * 2 > others(p)) || !valid;
                  const shared = (groups.get(`${c}:${a.trim().toLowerCase()}`) ?? 0) > 1;
                  return (
                    <td key={c} className="px-3 py-2">
                      <span className={clsx('font-hand text-2xl leading-tight', struck && a && 'text-bad line-through', !a && 'text-ink-3')}>{a || '—'}</span>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs">
                        {pts !== undefined && <span className={clsx('stamp rounded px-1.5 font-bold', pts === 10 ? 'bg-good/20 text-good' : pts === 5 ? 'bg-hi text-hi-ink' : 'bg-ink/10 text-ink-3')}>{pts}</span>}
                        {shared && valid && <span className="text-ink-3">shared</span>}
                        {ch.length > 0 && <span className="text-bad">{ch.length} challenge{ch.length > 1 ? 's' : ''}</span>}
                        {forced && <span className="font-semibold">host: {forced}</span>}
                        {reviewing && isPlayer && p !== me && valid && (
                          <button onClick={() => void act({ type: 'challenge', player: p, cat: c, on: !iChallenged })} className={clsx('rounded px-1.5 py-0.5 font-semibold', iChallenged ? 'bg-bad text-white' : 'text-bad hover:bg-bad/10')}>
                            {iChallenged ? 'Challenged' : 'Challenge'}
                          </button>
                        )}
                        {reviewing && isHost && a && (
                          <select
                            aria-label={`Referee ${name(p)}'s ${cats[c]}`}
                            value={forced ?? 'clear'}
                            onChange={(e) => void act({ type: 'referee', player: p, cat: c, verdict: e.target.value })}
                            className="rounded border border-rule bg-paper px-1 py-0.5"
                          >
                            <option value="clear">auto</option>
                            <option value="valid">valid</option>
                            <option value="invalid">invalid</option>
                          </select>
                        )}
                      </div>
                    </td>
                  );
                })}
                {round.scores && <td className="px-3 py-2 text-right font-hand text-3xl font-bold">{round.scores[p]?.reduce((a, b) => a + b, 0)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {reviewing && isPlayer && (
        <div className="flex items-center justify-end gap-3">
          <span className="text-sm text-ink-3">{round.reviewDone.length} of {g.players.length} done</span>
          <Button onClick={() => void act({ type: 'done-review' })} disabled={done} variant={done ? 'secondary' : 'primary'}>
            {done ? 'Waiting for others' : 'Looks good'}
          </Button>
        </div>
      )}
      {g.phase === 'results' && <p className="text-center text-ink-2">{g.round + 1 < g.cfg.rounds ? 'Next letter coming up…' : 'Final scores coming up…'}</p>}
    </div>
  );
}
