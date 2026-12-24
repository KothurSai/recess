import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import { CARD_STAT_LABELS, cardFor, getGame, type CardStat, type TrumpView } from '@recess/shared';
import { CardBack, GameCover } from '@/components/GameCover';
import { ease, spring } from '@/lib/motion';
import { play } from '@/lib/sound';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';
import { nameOf } from './kit';

export default function TrumpBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<TrumpView>) {
  const reveal = g.phase !== 'call' ? g.last : null;
  const myTurn = isPlayer && g.phase === 'call' && g.leader === me;
  const mine = g.mine ? getGame(g.mine)?.meta : null;
  const seen = useRef(0);
  useEffect(() => {
    if (g.phase !== 'reveal' || seen.current === g.round) return;
    seen.current = g.round;
    play(g.last?.winner === me ? 'coin' : 'move');
  }, [g.phase, g.round, g.last?.winner, me]);

  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.order} scores={g.counts} extra={(id) => (g.phase === 'call' && g.leader === id ? <span className="text-xs font-bold">leads</span> : null)} />
      {reveal ? (
        <div className="flex flex-wrap items-baseline justify-between gap-3" aria-live="polite">
          <motion.p key={g.round} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0, transition: { delay: 0.75 } }} className="font-display text-xl font-bold sm:text-2xl">
            {reveal.winner ? (
              <><span className={clsx(reveal.winner === me && 'hl')}>{reveal.winner === me ? 'You take' : `${nameOf(g.names, reveal.winner)} takes`} {reveal.took} cards</span></>
            ) : (
              'A tie! The cards stay in the middle.'
            )}
          </motion.p>
          <p className="text-ink-2">{nameOf(g.names, reveal.by)} {reveal.auto ? 'ran out of time, so it was' : 'called'} <strong className="text-ink">{CARD_STAT_LABELS[reveal.stat]}</strong></p>
        </div>
      ) : (
        <TurnBanner snap={snap} me={me} yourTurn="Call your best number" total={g.cfg.turnSeconds}>
          <span className="text-sm text-ink-3">Round {g.round} of {g.cfg.rounds}</span>
        </TurnBanner>
      )}

      <div className="grid min-h-[25rem] place-items-center sm:min-h-[29rem]">
        <AnimatePresence mode="wait" initial={false}>
          {reveal ? (
            <motion.ul key={`r${g.round}`} className="flex w-full flex-wrap items-start justify-center gap-x-3 gap-y-5 sm:gap-5" exit={{ opacity: 0, y: -26, transition: { duration: 0.22, ease } }}>
              {g.order.filter((id) => reveal.cards[id]).map((id, i, all) => {
                const meta = getGame(reveal.cards[id]!)!.meta;
                const won = reveal.winner === id;
                return (
                  <motion.li key={id} className={clsx('text-center', all.length > 3 ? 'w-[30%] max-w-40' : all.length === 3 ? 'w-[30%] max-w-52' : 'w-[46%] max-w-60')} initial={{ rotateY: id === me ? 0 : 180, y: 0 }} animate={{ rotateY: 0, y: won ? -8 : 0, scale: won ? 1.03 : reveal.winner ? 0.95 : 1, transition: { duration: 0.5, delay: id === me ? 0 : 0.12 + i * 0.1, ease, scale: { delay: 0.8, ...spring.heavy }, y: { delay: 0.8, ...spring.heavy } } }} style={{ transformPerspective: 900 }}>
                    <GameCover meta={meta} stats still picked={reveal.stat} won={won} />
                    <p className={clsx('mt-3 font-display text-4xl font-extrabold leading-none sm:text-5xl', won ? 'text-good' : reveal.winner && 'text-ink-3')}>{cardFor(reveal.cards[id]!)!.stats[reveal.stat]}</p>
                    <p className={clsx('mt-1 truncate font-semibold', won && 'text-good')}>{id === me ? 'You' : nameOf(g.names, id)}</p>
                  </motion.li>
                );
              })}
            </motion.ul>
          ) : mine ? (
            <motion.div key={`m${g.round}`} className="relative w-64 sm:w-72" initial={{ y: 60, opacity: 0, rotate: -4 }} animate={{ y: 0, opacity: 1, rotate: 0, transition: spring.settle }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
              {/* The rest of the pile, under the top card */}
              {Array.from({ length: Math.min(3, (g.counts[me] ?? 1) - 1) }, (_, i) => <CardBack key={i} className="absolute inset-0 -z-10" style={{ transform: `translate(${(i + 1) * 5}px, ${(i + 1) * 5}px) rotate(${(i + 1) * 1.6}deg)` }} />)}
              <GameCover meta={mine} stats still pick={myTurn && !pending ? (stat: CardStat) => void act({ type: 'call', stat }) : undefined} />
            </motion.div>
          ) : (
            <motion.div key="wait" className="flex items-end justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              {g.order.filter((id) => g.counts[id]).slice(0, 5).map((id, i, all) => <CardBack key={id} className="-mx-5 w-36" style={{ transform: `rotate(${(i - (all.length - 1) / 2) * 7}deg)` }} />)}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="text-center text-sm text-ink-3">
        {g.pot > 0 ? `${g.pot} cards in the middle for the next winner. ` : ''}
        {isPlayer && g.phase === 'call' && !mine ? 'You’re out of cards. Cheer someone on.' : myTurn ? 'Tap a number on your card. You can’t see anyone else’s.' : ''}
      </p>
    </div>
  );
}
