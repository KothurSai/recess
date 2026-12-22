/** Small helpers shared by turn-based games. */

/** Next index after `from` whose player is still in the game. Returns `from` if nobody else is. */
export function nextActive(order: readonly string[], from: number, isOut: (id: string) => boolean): number {
  for (let k = 1; k <= order.length; k++) {
    const i = (from + k) % order.length;
    if (!isOut(order[i]!)) return i;
  }
  return from;
}

/** Winners/draw from a score map, ignoring excluded players. */
export function rankOutcome(scores: Record<string, number>, eligible: string[]) {
  if (!eligible.length) return { winners: [] as string[], draw: true, top: 0 };
  const top = Math.max(...eligible.map((p) => scores[p] ?? 0));
  const winners = eligible.filter((p) => (scores[p] ?? 0) === top);
  return winners.length === 1 ? { winners, draw: false, top } : { winners: [] as string[], draw: true, top };
}

export const later = (now: number, seconds: number) => (seconds > 0 ? now + seconds * 1000 : null);
