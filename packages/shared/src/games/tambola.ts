import { z } from 'zod';
import { assertGame, type GameModule, type Rng } from '../engine.js';
import { parseWith } from './util.js';
import { rankOutcome } from './turns.js';

/**
 * Tambola (Housie / Indian Bingo).
 * Each player gets 3×9 tickets with 15 numbers (5 per row, 1–3 per column, column c holds
 * 10c..10c+9, with 1–9 in the first column and 80–90 in the last). The server calls numbers
 * at a steady pace. Players dab their own tickets and claim prizes; the server checks every
 * claim against the numbers actually called. A bogus claim is a strike — three strikes and
 * that player can no longer claim.
 */

export type Ticket = (number | null)[][]; // 3 rows × 9 columns

export const PRIZES = {
  'early-five': { label: 'Early Five', points: 10 },
  'top-line': { label: 'Top Line', points: 15 },
  'middle-line': { label: 'Middle Line', points: 15 },
  'bottom-line': { label: 'Bottom Line', points: 15 },
  'full-house': { label: 'Full House', points: 40 },
} as const;
export type Prize = keyof typeof PRIZES;
const PRIZE_IDS = Object.keys(PRIZES) as [Prize, ...Prize[]];

const config = z.object({
  callSeconds: z.number().int().min(2).max(15).default(5),
  ticketsPerPlayer: z.number().int().min(1).max(3).default(1),
});
export type TambolaConfig = z.infer<typeof config>;

const action = z.object({ type: z.literal('claim'), prize: z.enum(PRIZE_IDS), ticket: z.number().int().min(0).max(2) });
export type TambolaAction = z.infer<typeof action>;

export interface TambolaClaim { player: string; prize: Prize; ok: boolean; at: number; callIndex: number }

export interface TambolaState {
  cfg: TambolaConfig;
  names: Record<string, string>;
  players: string[];
  tickets: Record<string, Ticket[]>;
  bag: number[];
  called: number[];
  winners: Partial<Record<Prize, string>>;
  claims: TambolaClaim[];
  strikes: Record<string, number>;
  scores: Record<string, number>;
  left: string[];
  finished: boolean;
  deadline: number | null;
}

const colRange = (c: number): [number, number] => (c === 0 ? [1, 9] : c === 8 ? [80, 90] : [c * 10, c * 10 + 9]);

/** Generate one valid standard Tambola ticket. */
export function makeTicket(rng: Rng): Ticket {
  for (let attempt = 0; attempt < 500; attempt++) {
    // 1. How many numbers each column gets: 1 each, then distribute 6 more (max 3 per column).
    const counts = Array(9).fill(1) as number[];
    let extra = 6;
    while (extra > 0) {
      const c = rng.int(0, 8);
      if (counts[c]! < 3) {
        counts[c]!++;
        extra--;
      }
    }
    // 2. Assign column cells to rows so each row has exactly 5. Fill busiest columns first.
    const grid: boolean[][] = [Array(9).fill(false), Array(9).fill(false), Array(9).fill(false)];
    const rowCount = [0, 0, 0];
    const cols = rng.shuffle([...Array(9).keys()]).sort((a, b) => counts[b]! - counts[a]!);
    let ok = true;
    for (const c of cols) {
      const rows = rng.shuffle([0, 1, 2]).sort((a, b) => rowCount[a]! - rowCount[b]!).slice(0, counts[c]!);
      for (const r of rows) {
        if (rowCount[r]! >= 5) ok = false;
        grid[r]![c] = true;
        rowCount[r]!++;
      }
    }
    if (!ok || rowCount.some((n) => n !== 5)) continue;
    // 3. Pick numbers per column, sorted top to bottom.
    const ticket: Ticket = [Array(9).fill(null), Array(9).fill(null), Array(9).fill(null)];
    for (let c = 0; c < 9; c++) {
      const [lo, hi] = colRange(c);
      const nums = rng.shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)).slice(0, counts[c]!).sort((a, b) => a - b);
      let k = 0;
      for (let r = 0; r < 3; r++) if (grid[r]![c]) ticket[r]![c] = nums[k++]!;
    }
    return ticket;
  }
  throw new Error('ticket generation failed');
}

/** Numbers on a ticket that satisfy a prize, given the called set. */
export function prizeMet(ticket: Ticket, prize: Prize, called: ReadonlySet<number>): boolean {
  const row = (r: number) => ticket[r]!.filter((n): n is number => n !== null);
  const all = [0, 1, 2].flatMap(row);
  switch (prize) {
    case 'early-five':
      return all.filter((n) => called.has(n)).length >= 5;
    case 'top-line':
      return row(0).every((n) => called.has(n));
    case 'middle-line':
      return row(1).every((n) => called.has(n));
    case 'bottom-line':
      return row(2).every((n) => called.has(n));
    case 'full-house':
      return all.every((n) => called.has(n));
  }
}

export const tambola: GameModule<TambolaState, TambolaAction, TambolaConfig> = {
  meta: {
    id: 'tambola',
    name: 'Tambola',
    tagline: 'Early five, full house, jaldi five!',
    category: 'board',
    minPlayers: 2,
    maxPlayers: 20,
    difficulty: 'easy',
    avgMinutes: 10,
    accent: 'red',
    rules: [
      'Everyone gets a ticket with 15 numbers between 1 and 90.',
      'Numbers are called one by one. Tap them on your ticket once they’re called.',
      'Claim a prize as soon as you have it: Early Five, any of the three lines, or Full House.',
      'Each prize goes to the first valid claim. A false claim is a strike; three strikes and you can’t claim any more.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 20, 'Tambola needs 2–20 players');
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: players.map((p) => p.id),
      tickets: Object.fromEntries(players.map((p) => [p.id, Array.from({ length: cfg.ticketsPerPlayer }, () => makeTicket(ctx.rng))])),
      bag: ctx.rng.shuffle(Array.from({ length: 90 }, (_, i) => i + 1)),
      called: [],
      winners: {},
      claims: [],
      strikes: Object.fromEntries(players.map((p) => [p.id, 0])),
      scores: Object.fromEntries(players.map((p) => [p.id, 0])),
      left: [],
      finished: false,
      deadline: ctx.now + 3000,
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(!state.finished, 'The game is over');
    assertGame(!state.left.includes(playerId), 'You left this game');
    assertGame(!state.winners[act.prize], `${PRIZES[act.prize].label} has already been won`);
    assertGame((state.strikes[playerId] ?? 0) < 3, 'Three false claims — you can’t claim any more this game');
    const ticket = state.tickets[playerId]?.[act.ticket];
    assertGame(ticket, 'You don’t have that ticket');
    const s = structuredClone(state);
    const ok = prizeMet(ticket, act.prize, new Set(s.called));
    s.claims.push({ player: playerId, prize: act.prize, ok, at: ctx.now, callIndex: s.called.length });
    if (!ok) {
      s.strikes[playerId] = (s.strikes[playerId] ?? 0) + 1;
      return s;
    }
    s.winners[act.prize] = playerId;
    s.scores[playerId] = (s.scores[playerId] ?? 0) + PRIZES[act.prize].points;
    if (act.prize === 'full-house') {
      s.finished = true;
      s.deadline = null;
    }
    return s;
  },

  deadline: (s) => (s.finished ? null : s.deadline),

  tick(state, ctx) {
    if (state.finished || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    if (s.bag.length === 0) {
      // Everything called and nobody claimed full house (idle table): end the game.
      s.finished = true;
      s.deadline = null;
      return s;
    }
    s.called.push(s.bag.shift()!);
    s.deadline = ctx.now + s.cfg.callSeconds * 1000;
    return s;
  },

  removePlayer(state, playerId) {
    if (state.finished || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    if (s.players.length - s.left.length < 1) {
      s.finished = true;
      s.deadline = null;
    }
    return s;
  },

  view(s, viewer) {
    // Only your own tickets, and never the order of the remaining numbers.
    return { ...s, bag: undefined, remaining: s.bag.length, tickets: viewer && s.tickets[viewer] ? { [viewer]: s.tickets[viewer] } : {} };
  },

  activePlayers: (s) => (s.finished ? [] : s.players.filter((p) => !s.left.includes(p))),

  outcome(s) {
    if (!s.finished) return null;
    const r = rankOutcome(s.scores, s.players.filter((p) => !s.left.includes(p)));
    const fh = s.winners['full-house'];
    return {
      winners: r.winners,
      draw: r.draw,
      scores: s.scores,
      summary: fh ? `${s.names[fh]} called Full House` : r.draw ? `Tie at ${r.top} points` : `${s.names[r.winners[0]!]} wins with ${r.top} points`,
    };
  },
};
