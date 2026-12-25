import { CARD_STATS, DECK, cardFor } from '../data/cards.js';
import { findLine, type TicTacToeState } from '../games/tictactoe.js';
import { dropRow, fourFrom, type ConnectFourState } from '../games/connectfour.js';
import { sosLinesThrough, type SosState } from '../games/sos.js';
import type { DotsState } from '../games/dotsandboxes.js';
import { absSquare, HOME, LUDO_SAFE, type LudoState } from '../games/ludo.js';
import { legalMoves, type PaperFootballState, type Pt } from '../games/paperfootball.js';
import { PRIZES, prizeMet, type Prize, type Ticket } from '../games/tambola.js';
import { chance, pickBest, think, type BotBrain } from './types.js';

// ── Tic Tac Toe ──────────────────────────────────────────────────────────────
type Cell = 0 | 1 | null;

/** Perfect play for the 3×3 board: +win / −loss, quicker wins first. */
function solve3(b: Cell[], me: 0 | 1, turn: 0 | 1, depth: number): number {
  let best = turn === me ? -99 : 99;
  let moved = false;
  for (let i = 0; i < 9; i++) {
    if (b[i] !== null) continue;
    moved = true;
    b[i] = turn;
    const v = findLine(b, 3, 3, i) ? (turn === me ? 10 - depth : depth - 10) : solve3(b, me, (1 - turn) as 0 | 1, depth + 1);
    b[i] = null;
    best = turn === me ? Math.max(best, v) : Math.min(best, v);
  }
  return moved ? best : 0;
}

/** Bigger boards: value every window through the cell for attack and defence. */
function cellValue(b: Cell[], size: number, win: number, cell: number, me: 0 | 1): number {
  const r0 = Math.floor(cell / size);
  const c0 = cell % size;
  let total = 0;
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]] as const) {
    for (let k = 0; k < win; k++) {
      const sr = r0 - dr * k;
      const sc = c0 - dc * k;
      const er = sr + dr * (win - 1);
      const ec = sc + dc * (win - 1);
      if (sr < 0 || sc < 0 || sr >= size || sc >= size || er < 0 || ec < 0 || er >= size || ec >= size) continue;
      let mine = 0;
      let theirs = 0;
      for (let j = 0; j < win; j++) {
        const v = b[(sr + dr * j) * size + sc + dc * j];
        if (v === me) mine++;
        else if (v !== null) theirs++;
      }
      if (mine && theirs) continue;
      if (theirs === win - 1) total += 4000;
      else if (mine === win - 1) total += 20000;
      else total += mine ? 6 ** mine * 1.1 : theirs ? 6 ** theirs : 1;
    }
  }
  return total;
}

export const ticTacToeBot: BotBrain = {
  key: (v: TicTacToeState, id) => (!v.finished && v.players[v.turn] === id ? `m${v.history.length}` : null),
  position: (v: TicTacToeState, id) => v.board.map((x) => (x === null ? '.' : v.players[x] === id ? 'm' : 't')).join(''),
  plan({ view, id, skill, rng, vary }) {
    const v = view as TicTacToeState;
    const me = v.players.indexOf(id) as 0 | 1;
    const empty = v.board.flatMap((x, i) => (x === null ? [i] : []));
    const b = v.board.slice();
    let cell: number;
    if (v.size === 3 && empty.length === 9) cell = pickBest(rng, empty.map((a) => ({ a, s: a === 4 || a % 2 === 0 ? 1 : 0.92 })), skill, 1.5, vary);
    else if (v.size === 3) {
      const scored = empty.map((a) => {
        b[a] = me;
        const s = findLine(b, 3, 3, a) ? 10 : solve3(b, me, (1 - me) as 0 | 1, 1);
        b[a] = null;
        return { a, s };
      });
      // The strongest bots never slip on nine squares; they only choose between equally good ones.
      cell = pickBest(rng, scored, skill > 0.85 ? 1 : skill, 17, vary);
    } else {
      const scored = empty.map((a) => ({ a, s: Math.log(1 + cellValue(b, v.size, v.winLength, a, me)) }));
      cell = pickBest(rng, scored, skill, 5, vary);
    }
    return { action: { type: 'place', cell }, delay: think(rng, 1000) };
  },
};

// ── Connect 4 ────────────────────────────────────────────────────────────────
function c4Value(s: Pick<ConnectFourState, 'board' | 'cols' | 'rows'>, me: 0 | 1): number {
  const { board, cols, rows } = s;
  let total = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]] as const) {
        const er = r + dr * 3;
        const ec = c + dc * 3;
        if (er >= rows || ec >= cols || ec < 0) continue;
        let mine = 0;
        let theirs = 0;
        for (let k = 0; k < 4; k++) {
          const x = board[(r + dr * k) * cols + c + dc * k];
          if (x === me) mine++;
          else if (x !== null) theirs++;
        }
        if (mine && theirs) continue;
        total += mine === 3 ? 12 : mine === 2 ? 3 : theirs === 3 ? -13 : theirs === 2 ? -3 : 0;
      }
  const mid = Math.floor(cols / 2);
  for (let r = 0; r < rows; r++) if (board[r * cols + mid] === me) total += 2;
  return total;
}

function c4Search(s: Pick<ConnectFourState, 'board' | 'cols' | 'rows'>, me: 0 | 1, turn: 0 | 1, depth: number, a: number, b: number): number {
  if (depth === 0) return c4Value(s, me) * (turn === me ? 1 : -1);
  const mid = (s.cols - 1) / 2;
  const order = Array.from({ length: s.cols }, (_, c) => c).sort((x, y) => Math.abs(x - mid) - Math.abs(y - mid));
  let best = -Infinity;
  for (const c of order) {
    const r = dropRow(s, c);
    if (r < 0) continue;
    s.board[r * s.cols + c] = turn;
    const v = fourFrom(s, r, c) ? 1000 + depth : -c4Search(s, me, (1 - turn) as 0 | 1, depth - 1, -b, -a);
    s.board[r * s.cols + c] = null;
    if (v > best) best = v;
    if (v > a) a = v;
    if (a >= b) break;
  }
  return best === -Infinity ? 0 : best;
}

export const connectFourBot: BotBrain = {
  key: (v: ConnectFourState, id) => (!v.finished && v.players[v.turn] === id ? `m${v.moves}` : null),
  position: (v: ConnectFourState, id) => v.board.map((x) => (x === null ? '.' : v.players[x] === id ? 'm' : 't')).join(''),
  plan({ view, id, skill, rng, vary }) {
    const v = view as ConnectFourState;
    const me = v.players.indexOf(id) as 0 | 1;
    const s = { board: v.board.slice(), cols: v.cols, rows: v.rows };
    const depth = 1 + Math.round(skill * 4);
    const scored: { a: number; s: number }[] = [];
    for (let c = 0; c < v.cols; c++) {
      const r = dropRow(s, c);
      if (r < 0) continue;
      s.board[r * s.cols + c] = me;
      scored.push({ a: c, s: Math.max(-120, Math.min(120, fourFrom(s, r, c) ? 2000 : -c4Search(s, me, (1 - me) as 0 | 1, depth, -Infinity, Infinity))) });
      s.board[r * s.cols + c] = null;
    }
    return { action: { type: 'drop', col: pickBest(rng, scored, skill, 90, vary) }, delay: think(rng, 1200) };
  },
};

// ── Dots and Boxes ───────────────────────────────────────────────────────────
type Line = ['h' | 'v', number, number];
const sidesOf = (h: number[][], v: number[][], r: number, c: number) => +(h[r]![c]! >= 0) + +(h[r + 1]![c]! >= 0) + +(v[r]![c]! >= 0) + +(v[r]![c + 1]! >= 0);
const boxesOf = (s: DotsState, [o, r, c]: Line): [number, number][] =>
  ((o === 'h' ? [[r - 1, c], [r, c]] : [[r, c - 1], [r, c]]) as [number, number][]).filter(([a, b]) => a >= 0 && b >= 0 && a < s.rows && b < s.cols);

/** How many boxes a greedy opponent takes after we draw `line`. */
function giveaway(s: DotsState, line: Line): number {
  const h = s.h.map((x) => x.slice());
  const v = s.v.map((x) => x.slice());
  (line[0] === 'h' ? h : v)[line[1]]![line[2]] = 9;
  const queue = boxesOf(s, line);
  let n = 0;
  while (queue.length) {
    const [r, c] = queue.pop()!;
    if (sidesOf(h, v, r, c) !== 3) continue;
    n++;
    const open: Line = h[r]![c]! < 0 ? ['h', r, c] : h[r + 1]![c]! < 0 ? ['h', r + 1, c] : v[r]![c]! < 0 ? ['v', r, c] : ['v', r, c + 1];
    (open[0] === 'h' ? h : v)[open[1]]![open[2]] = 9;
    queue.push(...boxesOf(s, open));
  }
  return n;
}

export const dotsBot: BotBrain = {
  key: (v: DotsState, id) => (!v.finished && v.players[v.turn] === id ? `m${[...v.h, ...v.v].flat().filter((x) => x >= 0).length}` : null),
  position: (v: DotsState) => JSON.stringify([v.h, v.v], (_, x) => (typeof x === 'number' ? +(x >= 0) : x)),
  plan({ view, skill, rng, vary }) {
    const s = view as DotsState;
    const free: Line[] = [];
    s.h.forEach((row, r) => row.forEach((x, c) => x < 0 && free.push(['h', r, c])));
    s.v.forEach((row, r) => row.forEach((x, c) => x < 0 && free.push(['v', r, c])));
    const scored = free.map((a) => {
      const sides = boxesOf(s, a).map(([r, c]) => sidesOf(s.h, s.v, r, c));
      const closes = sides.filter((n) => n === 3).length;
      return { a, s: closes ? 10 + closes * 2 : sides.some((n) => n === 2) ? -giveaway(s, a) : 1 };
    });
    const [o, r, c] = pickBest(rng, scored, skill, 11, vary);
    return { action: { type: 'line', o, r, c }, delay: think(rng, 800) };
  },
};

// ── SOS ──────────────────────────────────────────────────────────────────────
export const sosBot: BotBrain = {
  key: (v: SosState, id) => (!v.finished && v.players[v.turn] === id ? `m${v.board.filter(Boolean).length}` : null),
  position: (v: SosState) => v.board.map((x) => x ?? '.').join(''),
  plan({ view, skill, rng, vary }) {
    const s = view as SosState;
    const b = s.board.slice();
    const empty = b.flatMap((x, i) => (x === null ? [i] : []));
    const near = (i: number) => empty.filter((j) => Math.abs(Math.floor(i / s.size) - Math.floor(j / s.size)) <= 2 && Math.abs((i % s.size) - (j % s.size)) <= 2 && j !== i);
    const options: { a: { cell: number; letter: 'S' | 'O' }; s: number }[] = [];
    for (const cell of empty)
      for (const letter of ['S', 'O'] as const) {
        b[cell] = letter;
        const made = sosLinesThrough(b, s.size, cell).length;
        // A stronger bot also looks at what it would hand over.
        let risk = 0;
        if (!made && skill > 0.25)
          for (const j of near(cell)) {
            for (const l of ['S', 'O'] as const) {
              b[j] = l;
              risk = Math.max(risk, sosLinesThrough(b, s.size, j).length);
            }
            b[j] = null;
          }
        options.push({ a: { cell, letter }, s: made ? 4 + made * 3 : -risk * 3 });
        b[cell] = null;
      }
    return { action: { type: 'place', ...pickBest(rng, options, skill, 6, vary) }, delay: think(rng, 1100) };
  },
};

// ── Memory Cards ─────────────────────────────────────────────────────────────
interface MemView { cards: (string | null)[]; matchedBy: (string | null)[]; flipped: number[]; phase: string; order: string[]; turn: number }
export const memoryBot: BotBrain = {
  key: (v: MemView, id) => (v.phase === 'pick' && v.order[v.turn] === id ? `f${v.matchedBy.filter(Boolean).length}:${v.flipped.join()}` : null),
  observe({ view, mem, skill, rng }) {
    const v = view as MemView;
    const seen = (mem.seen ??= {}) as Record<string, string>;
    const open = (mem.open ??= []) as number[];
    for (const i of v.flipped) if (!open.includes(i) && v.cards[i] && chance(rng, 0.3 + skill * 0.65)) seen[i] = v.cards[i]!;
    // Every new card nudges an old memory out for forgetful bots.
    if (v.flipped.some((i) => !open.includes(i))) {
      const keys = Object.keys(seen);
      if (keys.length > 3 + skill * 14 && chance(rng, 0.7)) delete seen[rng.pick(keys)];
    }
    mem.open = v.flipped.slice();
    v.matchedBy.forEach((m, i) => m && delete seen[i]);
  },
  plan({ view, mem, rng }) {
    const v = view as MemView;
    const seen = (mem.seen ?? {}) as Record<string, string>;
    const free = v.cards.map((_, i) => i).filter((i) => v.matchedBy[i] === null && !v.flipped.includes(i));
    const known = free.filter((i) => seen[i]);
    let index: number | undefined;
    if (v.flipped.length) index = known.find((i) => seen[i] === v.cards[v.flipped[0]!]);
    else index = known.find((i) => known.some((j) => j !== i && seen[j] === seen[i]));
    const unseen = free.filter((i) => !seen[i]);
    return { action: { type: 'flip', index: index ?? rng.pick(unseen.length ? unseen : free) }, delay: think(rng, 900) };
  },
};

// ── Ludo, Snake and Ladder ───────────────────────────────────────────────────
/** People watch a token finish its walk before they reach for the die. */
const walked = (steps: number) => Math.max(0, steps) * 130;

export const ludoBot: BotBrain = {
  key: (v: LudoState, id) => (v.phase !== 'done' && v.seats[v.turn]!.player === id ? `${v.phase}:${v.turn}:${v.dice}:${v.sixes}:${JSON.stringify(v.tokens)}` : null),
  plan({ view, skill, rng }) {
    const s = view as LudoState;
    if (s.phase === 'roll') return { action: { type: 'roll' }, delay: walked(s.last ? s.last.to - Math.max(0, s.last.from) : 0) + think(rng, 1000) };
    const me = s.seats[s.turn]!.colour;
    const enemies = s.seats.filter((x) => x.colour !== me && !s.left.includes(x.player));
    const danger = (p: number) => {
      if (p < 0 || p > 50 || LUDO_SAFE.has(absSquare(me, p))) return 0;
      const sq = absSquare(me, p);
      return enemies.reduce((n, e) => n + s.tokens[e.colour].filter((q) => q >= 0 && q <= 50 && [1, 2, 3, 4, 5, 6].some((d) => q + d <= 50 && absSquare(e.colour, q + d) === sq)).length, 0);
    };
    const scored = s.legal.map((t) => {
      const from = s.tokens[me][t]!;
      const to = from === -1 ? 0 : from + s.dice!;
      const sq = to <= 50 ? absSquare(me, to) : -1;
      const cuts = sq >= 0 && !LUDO_SAFE.has(sq) && enemies.some((e) => s.tokens[e.colour].filter((q) => q >= 0 && q <= 50 && absSquare(e.colour, q) === sq).length === 1);
      return { a: t, s: (cuts ? 50 : 0) + (to === HOME ? 40 : 0) + (from === -1 ? 28 : 0) + (to > 50 && from <= 50 ? 22 : 0) + (danger(from) - danger(to)) * 14 + (sq >= 0 && LUDO_SAFE.has(sq) ? 8 : 0) + to * 0.15 };
    });
    return { action: { type: 'move', token: pickBest(rng, scored, skill, 55) }, delay: think(rng, 900) };
  },
};

export const snakeLadderBot: BotBrain = {
  key: (v, id) => (!v.winner && v.order[v.turn] === id ? `r${v.last ? `${v.last.player}${v.last.from}${v.last.to}${v.last.roll}` : 0}:${v.sixes}:${v.log.length}` : null),
  plan: ({ view, rng }) => ({ action: { type: 'roll' }, delay: walked(view.last ? view.last.roll + (view.last.via ? 4 : 0) : 0) + think(rng, 1100) }),
};

// ── Tambola ──────────────────────────────────────────────────────────────────
interface TambolaView { tickets: Record<string, Ticket[]>; called: number[]; winners: Partial<Record<Prize, string>>; finished: boolean }
function claimable(v: TambolaView, id: string): { prize: Prize; ticket: number } | null {
  const called = new Set(v.called);
  for (const prize of ['full-house', 'early-five', 'top-line', 'middle-line', 'bottom-line'] as Prize[]) {
    if (v.winners[prize] || !(prize in PRIZES)) continue;
    const ticket = (v.tickets[id] ?? []).findIndex((t) => prizeMet(t, prize, called));
    if (ticket >= 0) return { prize, ticket };
  }
  return null;
}
export const tambolaBot: BotBrain = {
  key(v: TambolaView, id) {
    const c = v.finished ? null : claimable(v, id);
    return c ? `${c.prize}:${c.ticket}` : null;
  },
  plan({ view, id, skill, rng }) {
    const c = claimable(view as TambolaView, id);
    // Slower bots leave you time to spot your own prize first.
    return c ? { action: { type: 'claim', ...c }, delay: think(rng, 1200 + (1 - skill) * 9000) } : null;
  },
};

// ── Paper Football ───────────────────────────────────────────────────────────
const pkey = (a: Pt, b: Pt) => {
  const [p, q] = a[1] < b[1] || (a[1] === b[1] && a[0] <= b[0]) ? [a, b] : [b, a];
  return `${p[0]},${p[1]}|${q[0]},${q[1]}`;
};
type PfNode = Pick<PaperFootballState, 'cfg' | 'edges' | 'ball'>;

/** What each first step of a turn can lead to: search bounce chains, judging where the turn ends. */
function pfSearch(s: PfNode, seat: 0 | 1, budget: { n: number }, reply: boolean, shuffle?: <T>(a: readonly T[]) => T[]): { value: number; steps: { a: Pt; s: number }[] } {
  const goalY = seat === 0 ? -1 : s.cfg.height + 1;
  const ownY = seat === 0 ? s.cfg.height + 1 : -1;
  const mid = s.cfg.width / 2;
  const visited = new Set(s.edges.flatMap((e) => e.split('|')));
  visited.add(`${mid},${s.cfg.height / 2}`);
  const steps = new Map<string, { a: Pt; s: number }>();
  const walk = (node: PfNode, first: Pt | null, seen: Set<string>) => {
    if (budget.n-- <= 0) return;
    const moves = legalMoves(node);
    for (const d of first || !shuffle ? moves : shuffle(moves)) {
      const to: Pt = [node.ball[0] + d[0], node.ball[1] + d[1]];
      const f = first ?? d;
      const consider = (value: number) => {
        const k = f.join();
        if (value > (steps.get(k)?.s ?? -Infinity)) steps.set(k, { a: f, s: value });
      };
      if (to[1] === goalY) consider(1000);
      else if (to[1] === ownY) consider(-1000);
      else {
        const k = `${to[0]},${to[1]}`;
        const wall = to[0] === 0 || to[0] === s.cfg.width || ((to[1] === 0 || to[1] === s.cfg.height) && Math.abs(to[0] - mid) >= 1);
        const next: PfNode = { cfg: node.cfg, ball: to, edges: [...node.edges, pkey(node.ball, to)] };
        const moves = legalMoves(next).length;
        if (seen.has(k) || wall) {
          if (moves === 0) consider(-900);
          else walk(next, f, seen);
        } else if (moves === 0) consider(900);
        else {
          let value = -Math.abs(to[1] - goalY) * 4 - Math.abs(to[0] - mid);
          if (reply) value -= Math.max(-60, pfSearch(next, (1 - seat) as 0 | 1, { n: 40 }, false).value) * 0.9;
          consider(value);
        }
      }
    }
  };
  walk(s, null, visited);
  return { value: Math.max(-Infinity, ...[...steps.values()].map((x) => x.s)), steps: [...steps.values()] };
}

export const paperFootballBot: BotBrain = {
  key: (v: PaperFootballState, id) => (v.winner === null && v.players[v.turn] === id ? `${v.goals.join('-')}:${v.edges.length}` : null),
  position: (v: PaperFootballState) => `${v.ball}|${[...v.edges].sort().join(';')}`,
  plan({ view, id, skill, rng, vary }) {
    const s = view as PaperFootballState;
    const seat = s.players.indexOf(id) as 0 | 1;
    const legal = legalMoves(s);
    const found = chance(rng, (1 - skill) * 0.4) ? [] : pfSearch(s, seat, { n: 60 + Math.round(skill * 240) }, skill > 0.55, (a) => rng.shuffle(a)).steps;
    let step = found.length ? pickBest(rng, found, Math.max(skill, 0.7), 14, vary) : null;
    if (!step) {
      // A looser move: roughly forwards.
      const fwd = seat === 0 ? -1 : 1;
      step = pickBest(rng, legal.map((d) => ({ a: d, s: d[1] * fwd })), 0.2, 1.6, vary);
    }
    return { action: { type: 'move', dx: step[0], dy: step[1] }, delay: think(rng, 1000) };
  },
};

/** Calls the number that beats most of the deck. It sees only its own top card, like anyone else. */
export const trumpBot: BotBrain = {
  key: (v, id) => (v.phase === 'call' && v.leader === id && v.mine ? `${v.round}` : null),
  plan({ view, skill, rng }) {
    const mine = cardFor(view.mine as string)!;
    const options = CARD_STATS.map((stat) => ({ a: stat, s: DECK.filter((c) => c.stats[stat] < mine.stats[stat]).length / DECK.length }));
    return { action: { type: 'call', stat: pickBest(rng, options, skill, 0.7) }, delay: think(rng, 2200) };
  },
};
