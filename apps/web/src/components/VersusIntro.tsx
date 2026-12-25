import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import { getGame, type RoomPlayer, type RoomSnapshot } from '@recess/shared';
import { Avatar, BotBadge, PlayerName } from './ui';
import { Emblem, gearOf, lookOf } from './Gear';
import { ease, reducedMotion, spring } from '@/lib/motion';
import { play, say } from '@/lib/sound';

const HOLD_MS = 1500;
/** Games that count players in themselves get the intro without the "Go!". */
const OWN_COUNTDOWN = new Set(['type-racer', 'typing-test', 'sequence-memory']);

/**
 * The opening card. Two torn halves of paper slide in with everyone who's playing, hold for a
 * beat, then part to show the board. It never blocks input: the board under it is already live.
 */
export function VersusIntro({ snap, me }: { snap: RoomSnapshot; me: string }) {
  const prev = useRef(snap.status);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const was = prev.current;
    prev.current = snap.status;
    if (was === 'playing' || snap.status !== 'playing' || reducedMotion()) return;
    setShow(true);
    play('bell');
    if (!OWN_COUNTDOWN.has(snap.gameId)) say('ui/start', { after: 350 });
    const t = setTimeout(() => setShow(false), OWN_COUNTDOWN.has(snap.gameId) ? 1100 : HOLD_MS);
    return () => clearTimeout(t);
  }, [snap.status, snap.gameId]);
  // Arriving from matchmaking: the game is already running, so play it once on arrival too.
  useEffect(() => {
    if (snap.status !== 'playing' || snap.version > 4 || reducedMotion()) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), HOLD_MS);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const players = snap.players.filter((p) => !p.spectator);
  const teams = !!getGame(snap.gameId)?.meta.teams;
  const mine = players.find((p) => p.id === me);
  const left = mine ? players.filter((p) => (teams ? p.team === mine.team : p.id === me)) : players.slice(0, Math.ceil(players.length / 2));
  const right = players.filter((p) => !left.includes(p));
  if (!right.length) return null;
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-3xl" exit={{ opacity: 1 }} aria-hidden>
          <Half side="left" players={left} snap={snap} />
          <Half side="right" players={right} snap={snap} />
          <motion.div
            className="absolute left-1/2 top-[7.3rem] sm:top-[9.4rem] grid size-20 place-items-center rounded-full border-[3px] border-[#17204a] bg-[#e2473f] pb-1 text-4xl sm:size-28 sm:text-5xl"
            initial={{ x: '-50%', y: '-50%', scale: 0, rotate: -30 }}
            animate={{ x: '-50%', y: '-50%', scale: 1, rotate: -6, transition: { ...spring.heavy, delay: 0.28 } }}
            exit={{ scale: 1.5, opacity: 0, transition: { duration: 0.25, ease } }}
          >
            <span className="poster">vs</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const longWord = (p: RoomPlayer) => p.displayName.split(' ').some((w) => w.length > 10);

function Half({ side, players, snap }: { side: 'left' | 'right'; players: RoomPlayer[]; snap: RoomSnapshot }) {
  const from = side === 'left' ? '-104%' : '104%';
  const shown = players.slice(0, 4);
  return (
    <motion.div
      className={clsx('absolute inset-y-0 flex w-[56%] flex-col gap-3 px-4 pt-20 sm:pt-28 sm:px-10', side === 'left' ? 'left-0 items-start bg-ink text-paper' : 'right-0 items-end bg-paper-3 text-ink')}
      style={{ clipPath: side === 'left' ? 'polygon(0 0, 100% 0, 80% 100%, 0 100%)' : 'polygon(20% 0, 100% 0, 100% 100%, 0 100%)' }}
      initial={{ x: from }}
      animate={{ x: 0, transition: { duration: 0.42, ease } }}
      exit={{ x: from, transition: { duration: 0.38, ease: [0.7, 0, 0.84, 0] } }}
    >
      {shown.map((p, i) => (
        <motion.div key={p.id} className={clsx('flex max-w-[82%] gap-1.5 sm:items-center sm:gap-3', shown.length === 1 ? 'flex-col sm:flex-row' : 'items-center', side === 'right' && (shown.length === 1 ? 'items-end text-right sm:flex-row-reverse' : 'flex-row-reverse text-right'))} initial={{ opacity: 0, x: side === 'left' ? -24 : 24 }} animate={{ opacity: 1, x: 0, transition: { ...spring.settle, delay: 0.2 + i * 0.06 } }}>
          <Avatar avatar={p.avatar} size={shown.length > 1 ? 44 : 72} frame={p.cosmetics?.frame} />
          <span className="min-w-0 max-w-full">
            <span className={clsx('name block font-display font-extrabold', lookOf(p.cosmetics, 'plate') && `plate plate-${lookOf(p.cosmetics, 'plate')} rounded-xl border-2 px-3`, shown.length > 1 ? (longWord(p) ? 'text-sm sm:text-base' : 'text-lg') : longWord(p) ? 'text-base sm:text-3xl' : 'text-xl sm:text-4xl')}>
              <PlayerName name={p.displayName} />
            </span>
            <span className={clsx('flex items-center gap-1.5 text-sm opacity-80', side === 'right' && 'justify-end')}>
              {p.isBot && <BotBadge />}
              <Emblem look={gearOf(snap, p.id)} size={shown.length > 1 ? 24 : 40} />
            </span>
          </span>
        </motion.div>
      ))}
      {players.length > shown.length && <p className="text-sm opacity-80">and {players.length - shown.length} more</p>}
    </motion.div>
  );
}
