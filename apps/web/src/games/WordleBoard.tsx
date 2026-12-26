import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import type { Mark, WordleState } from '@recess/shared';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';
import { nameOf } from './kit';

type View = WordleState & { secret: string | null };
const ROWS = 6;
const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const MARK_BG: Record<Mark, string> = { g: 'bg-[#3fae7a] border-[#3fae7a] text-white', y: 'bg-[#e3b93c] border-[#e3b93c] text-white', x: 'bg-[#7d87ab] border-[#7d87ab] text-white' };

export default function WordleBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<View>) {
  const board = g.boards[me];
  const [typed, setTyped] = useState('');
  const [shake, setShake] = useState(0);
  const playing = isPlayer && g.phase === 'play' && !!board && board.solvedAt === null && board.guesses.length < ROWS;
  useEffect(() => setTyped(''), [g.round]);

  const submit = async () => {
    if (typed.length !== 5) {
      setShake((s) => s + 1);
      return;
    }
    if (await act({ type: 'guess', word: typed })) setTyped('');
    else setShake((s) => s + 1);
  };
  const press = (k: string) => {
    if (!playing || pending) return;
    if (k === 'enter') void submit();
    else if (k === 'back') setTyped((t) => t.slice(0, -1));
    else if (/^[a-z]$/.test(k) && typed.length < 5) setTyped((t) => t + k);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.closest?.('input,textarea')) return;
      if (e.key === 'Enter') press('enter');
      else if (e.key === 'Backspace') press('back');
      else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Best known state of each letter for the on-screen keyboard.
  const keyState: Record<string, Mark> = {};
  for (const gs of board?.guesses ?? [])
    [...gs.word].forEach((ch, i) => {
      const m = gs.marks[i]!;
      if (keyState[ch] === 'g' || (keyState[ch] === 'y' && m === 'x')) return;
      keyState[ch] = m;
    });

  const rows = Array.from({ length: ROWS }, (_, r) => board?.guesses[r] ?? (r === (board?.guesses.length ?? 0) && playing ? { word: typed, marks: null } : { word: '', marks: null }));
  const others = g.players.filter((p) => p !== me);

  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={g.scores} extra={(id) => (g.boards[id]?.solvedAt ? <span aria-label="solved">✅</span> : null)} />
      <TurnBanner
        snap={snap}
        me={me}
        yourTurn="Guess the five-letter word"
        waitingFor={g.phase === 'reveal' ? 'Round over!' : board?.solvedAt ? `Solved in ${board.guesses.length}! Waiting for the others…` : board && board.guesses.length >= ROWS ? 'Out of guesses this round' : undefined}
        total={g.cfg.roundSeconds}
        upNext={g.phase === 'reveal' && (g.round + 1 < g.cfg.rounds ? 'Next word coming up…' : 'Final scores coming up…')}
      >
        <span className="text-sm font-semibold text-ink-2">Word {g.round + 1} of {g.cfg.rounds}</span>
      </TurnBanner>

      {g.phase !== 'play' && g.secret && (
        <motion.p initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center font-display text-2xl font-bold">
          The word was <span className="hl uppercase tracking-widest">{g.secret}</span>
          {g.firstSolver && <span className="block text-base font-normal text-ink-2">{nameOf(g.names, g.firstSolver)} cracked it first</span>}
        </motion.p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_16rem]">
        <div className="flex min-w-0 flex-col items-center gap-5">
          <motion.div key={shake} animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : {}} transition={{ duration: 0.35 }} className="grid gap-1.5" role="grid" aria-label="Your guesses">
            {rows.map((row, r) => (
              <div key={r} className="grid grid-cols-5 gap-1.5" role="row">
                {Array.from({ length: 5 }, (_, i) => {
                  const ch = row.word[i] ?? '';
                  const m = row.marks?.[i];
                  return (
                    <motion.span
                      key={`${r}-${i}-${m ?? 'n'}`}
                      role="gridcell"
                      initial={m ? { rotateX: 90 } : ch ? { scale: 1.12 } : false}
                      animate={m ? { rotateX: 0 } : { scale: 1 }}
                      transition={m ? { delay: i * 0.12, duration: 0.25 } : { duration: 0.08 }}
                      className={clsx(
                        'grid size-12 place-items-center rounded-lg border-2 font-display text-2xl font-extrabold uppercase sm:size-14',
                        m ? MARK_BG[m] : ch ? 'border-ink/70 bg-paper-2' : 'border-rule bg-paper-2',
                      )}
                    >
                      {ch}
                    </motion.span>
                  );
                })}
              </div>
            ))}
          </motion.div>
          {isPlayer && (
            <div className="w-full max-w-lg space-y-1.5" aria-label="Keyboard">
              {KEYS.map((row, ri) => (
                <div key={ri} className="flex justify-center gap-1">
                  {ri === 2 && <Key label="Enter" wide onClick={() => press('enter')} disabled={!playing} />}
                  {[...row].map((k) => (
                    <Key key={k} label={k} mark={keyState[k]} onClick={() => press(k)} disabled={!playing} />
                  ))}
                  {ri === 2 && <Key label="⌫" wide onClick={() => press('back')} disabled={!playing} aria="Delete" />}
                </div>
              ))}
            </div>
          )}
        </div>
        {others.length > 0 && (
          <aside className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            {others.map((p) => {
              const b = g.boards[p]!;
              return (
                <div key={p} className="rounded-2xl border-2 border-rule bg-paper-2 p-3">
                  <p className="name mb-2 text-sm font-semibold">{nameOf(g.names, p)} {b.solvedAt ? '✅' : ''}</p>
                  <div className="grid gap-1">
                    {Array.from({ length: ROWS }, (_, r) => (
                      <div key={r} className="grid grid-cols-5 gap-1">
                        {Array.from({ length: 5 }, (_, i) => {
                          const m = b.guesses[r]?.marks[i];
                          return <span key={i} className={clsx('aspect-square rounded-sm border', m ? MARK_BG[m] : 'border-rule')}>{g.phase !== 'play' ? <span className="grid h-full place-items-center text-[10px] font-bold uppercase">{b.guesses[r]?.word[i] ?? ''}</span> : null}</span>;
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </aside>
        )}
      </div>
    </div>
  );
}

function Key({ label, mark, onClick, disabled, wide, aria }: { label: string; mark?: Mark; onClick(): void; disabled: boolean; wide?: boolean; aria?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={aria ?? label}
      className={clsx(
        'h-12 min-w-0 rounded-lg border-2 font-display text-sm font-bold uppercase transition active:scale-95 disabled:opacity-50 sm:h-14 sm:text-base',
        wide ? 'max-w-20 flex-[1.7] max-sm:text-xs' : 'max-w-10 flex-1',
        mark ? MARK_BG[mark] : 'border-rule bg-paper-3 hover:border-ink/40',
      )}
    >
      {label}
    </button>
  );
}
