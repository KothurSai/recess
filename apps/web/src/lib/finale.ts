import { useEffect, useRef, useState } from 'react';
import { SHOT_INTRO_MS, type RoomSnapshot } from '@recess/shared';
import { useMoments } from '@/stores/moments';
import { reducedMotion } from './motion';

/** How long the last move of each game needs on screen before the result may cover it. */
const LAST_MOVE_MS: Record<string, number> = {
  'hand-cricket': 2800, 'rock-paper-scissors': 2800, 'snake-and-ladder': 2800, ludo: 2400, 'truth-or-dare': 2600,
  'connect-four': 2200, 'tic-tac-toe': 2000, 'word-chain': 2200, 'type-racer': 2000, stapoo: 2200, 'chinese-whispers': 2200,
};
const DEFAULT_MS = 1800;

/** For physics games: as long as the shot itself takes to line up and roll out. */
export function finaleMs(snap: Pick<RoomSnapshot, 'gameId' | 'game'>): number {
  const shot = (snap.game as { last?: { durationMs?: number } | null } | null)?.last?.durationMs;
  if (typeof shot === 'number') return reducedMotion() ? 1000 : Math.min(11_500, SHOT_INTRO_MS + shot + 1100);
  return LAST_MOVE_MS[snap.gameId] ?? DEFAULT_MS;
}

/** True from the moment a game ends in front of you until its last move has played out. */
export function useFinale(snap: RoomSnapshot): boolean {
  const seated = snap.players.filter((p) => !p.spectator).length;
  const [was, setWas] = useState(snap.status);
  const [holding, setHolding] = useState(false);
  const before = useRef(seated);
  if (snap.status !== was) {
    setWas(snap.status);
    // Someone walking out ends the game too, but then there's no last move to show.
    setHolding(was === 'playing' && snap.status === 'finished' && seated >= before.current);
  }
  useEffect(() => {
    if (snap.status === 'playing') before.current = seated;
  }, [snap.status, seated]);
  useEffect(() => {
    if (!holding) return;
    // Badges and level-ups wait as well.
    useMoments.getState().setHold(true);
    const t = setTimeout(() => setHolding(false), finaleMs(snap));
    return () => {
      clearTimeout(t);
      useMoments.getState().setHold(false);
    };
  }, [holding]); // eslint-disable-line react-hooks/exhaustive-deps
  return holding;
}
