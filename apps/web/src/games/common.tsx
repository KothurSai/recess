import clsx from 'clsx';
import { useEffect, useState, type ReactNode } from 'react';
import type { RoomPlayer, RoomSnapshot } from '@recess/shared';
import { Avatar, BotBadge, Countdown, PlayerName } from '@/components/ui';
import { Emblem, gearOf, lookOf } from '@/components/Gear';
import { motion } from 'framer-motion';
import { serverNow } from '@/stores/room';

export interface BoardProps<G = unknown> {
  game: G;
  snap: RoomSnapshot;
  me: string;
  /** Viewer is an active participant (not a spectator). */
  isPlayer: boolean;
  act(action: unknown): Promise<boolean>;
  /** Fire-and-forget for continuous input (movement, pen strokes). */
  send(action: unknown): void;
  pending: boolean;
}

export const playerById = (snap: RoomSnapshot, id: string): RoomPlayer | undefined => snap.players.find((p) => p.id === id);

/** Player chips with optional score; the active player gets a highlighter ring. */
export function PlayerStrip({
  snap,
  ids,
  scores,
  colors,
  me,
  extra,
}: {
  snap: RoomSnapshot;
  ids: string[];
  scores?: Record<string, ReactNode>;
  colors?: Record<string, string>;
  me: string;
  extra?: (id: string) => ReactNode;
}) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Players">
      {ids.map((id) => {
        const p = playerById(snap, id);
        const active = snap.activePlayers.includes(id);
        const plate = lookOf(p?.cosmetics, 'plate');
        return (
          <li
            key={id}
            data-player={id}
            className={clsx(
              'flex max-w-full items-center gap-2 rounded-2xl border-2 py-1.5 pl-1.5 pr-3 transition',
              plate ? `plate plate-${plate}` : active ? 'border-transparent bg-hi text-hi-ink' : 'border-rule bg-paper-2',
              plate && active && 'outline-3 outline-offset-2 outline-hi',
              p && !p.connected && 'opacity-60',
            )}
          >
            <Avatar avatar={p?.avatar ?? 'ghost'} size={30} className="shrink-0" frame={p?.cosmetics?.frame} />
            <span className="name max-w-[14rem] font-semibold">
              <PlayerName name={p?.displayName ?? 'Left'} colour={active || plate ? null : p?.cosmetics?.nameColour} />
              {id === me && <span className="font-normal opacity-70"> (you)</span>}
            </span>
            {p?.isBot && <BotBadge />}
            <Emblem look={gearOf(snap, id)} size={26} />
            {colors?.[id] && <span className={clsx('size-3.5 rounded-full border-2', active && !plate ? 'border-hi-ink' : 'border-transparent', colors[id])} aria-hidden />}
            {scores?.[id] !== undefined && (
              // Scores pop when they change.
              <motion.span key={String(scores[id])} initial={{ scale: 1.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }} className="inline-block shrink-0 whitespace-nowrap font-hand text-2xl font-bold leading-none">
                {scores[id]}
              </motion.span>
            )}
            {extra?.(id)}
            {p && !p.connected && <span className="text-xs font-semibold text-bad">offline</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** One line telling the viewer exactly what's happening, plus the turn clock. */
export function TurnBanner({ snap, me, yourTurn, waitingFor, total, upNext, noClock, children }: { snap: RoomSnapshot; me: string; yourTurn: ReactNode; waitingFor?: ReactNode; total?: number; /** What the pause leads to: counts down “Next question in 4”. */ upNext?: string | false; /** A pause too short to count. */ noClock?: boolean; children?: ReactNode }) {
  const mine = snap.activePlayers.includes(me);
  const names = snap.activePlayers.map((id) => playerById(snap, id)?.displayName ?? 'Player');
  return (
    <div className="flex flex-wrap items-center justify-between gap-3" aria-live="polite">
      <motion.p
        key={mine ? 'mine' : 'theirs'}
        initial={mine ? { x: -12, opacity: 0, rotate: -1.5 } : { opacity: 0 }}
        animate={{ x: 0, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 20 }}
        className="font-display text-xl font-bold sm:text-2xl"
      >
        {mine ? <span className="hl">{yourTurn}</span> : waitingFor ?? (names.length ? `Waiting for ${names.join(' and ')}…` : '')}
      </motion.p>
      <div className="flex items-center gap-3">
        {children}
        {upNext ? <UpNext deadline={snap.deadline}>{upNext}</UpNext> : noClock ? null : <Countdown deadline={snap.deadline} total={total} />}
      </div>
    </div>
  );
}

/** Shown instead of the clock while results are up: there's nothing to hurry for. */
export function UpNext({ children, deadline }: { /** “Next question”, “Final scores”… */ children: ReactNode; deadline: number | null }) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), 200);
    return () => clearInterval(t);
  }, []);
  if (!deadline) return null;
  const secs = Math.max(1, Math.ceil((deadline - now) / 1000));
  return (
    <span className="flex items-baseline gap-1.5 whitespace-nowrap font-semibold text-ink-2">
      {children} in <b key={secs} className="stamp inline-block min-w-[1ch] font-hand text-3xl leading-none text-ink tabular-nums">{secs}</b>
    </span>
  );
}

/** Hand-drawn X mark. */
export function XMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <path d="M22 24 C40 42, 60 60, 78 78" fill="none" stroke="currentColor" strokeWidth="11" strokeLinecap="round" className="draw-in" style={{ ['--len' as string]: 90 }} />
      <path d="M77 22 C58 42, 42 58, 23 79" fill="none" stroke="currentColor" strokeWidth="11" strokeLinecap="round" className="draw-in" style={{ ['--len' as string]: 90, animationDelay: '120ms' }} />
    </svg>
  );
}

/** Hand-drawn O mark (slightly open loop, like a real pen). */
export function OMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <path d="M52 20 C30 18, 18 36, 21 55 C24 76, 46 84, 64 76 C82 67, 84 42, 72 28 C66 21, 58 19, 48 22" fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" className="draw-in" style={{ ['--len' as string]: 220 }} />
    </svg>
  );
}

export { TEAM_NAMES as TEAM_LABEL } from '@recess/shared';
export const SEAT_COLORS = ['bg-c-blue', 'bg-c-red', 'bg-c-green', 'bg-c-orange'];
export const SEAT_TEXT = ['text-c-blue', 'text-c-red', 'text-c-green', 'text-c-orange'];
export const SEAT_STROKE = ['var(--c-blue)', 'var(--c-red)', 'var(--c-green)', 'var(--c-orange)'];
