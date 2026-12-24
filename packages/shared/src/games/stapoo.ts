import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { gaussian } from '../physics.js';
import { parseWith } from './util.js';
import { later, nextActive, rankOutcome } from './turns.js';

/**
 * Stapoo (hopscotch). Court of 8 boxes in rows: [1] [2] [3] [4|5] [6] [7|8].
 * A turn has two parts:
 *  1. Throw: choose power and aim; the server adds a little real-world wobble and works
 *     out where the stone lands. It must land cleanly inside your target box.
 *  2. Hop: hop up the court and back by tapping each row in order, skipping the row with
 *     your stone if it's a single box — each hop has a short time limit.
 * Clear a box to move on to the next. First to clear box 8 wins.
 */

export const STAPOO_ROWS: number[][] = [[1], [2], [3], [4, 5], [6], [7, 8]];
export const ROW_DEPTH = 110;
export const BOX_W = 120;
export const THROW_OFFSET = 60; // distance from the throw line to row 0
const COURT = STAPOO_ROWS.length * ROW_DEPTH;

const config = z.object({
  hopSeconds: z.number().int().min(2).max(8).default(4),
  turnsEach: z.number().int().min(6).max(30).default(14),
  wobble: z.enum(['low', 'normal', 'high']).default('normal'),
});
export type StapooConfig = z.infer<typeof config>;

const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('throw'), power: z.number().min(0).max(1), aim: z.number().min(-1).max(1) }),
  z.object({ type: z.literal('hop'), row: z.number().int().min(0).max(STAPOO_ROWS.length - 1) }),
]);
export type StapooAction = z.infer<typeof action>;

export interface StapooThrow { player: string; target: number; x: number; y: number; box: number | null; ok: boolean }

export interface StapooState {
  cfg: StapooConfig;
  names: Record<string, string>;
  players: string[];
  levels: Record<string, number>; // next box to clear (1..9; 9 = finished)
  turnsTaken: Record<string, number>;
  turn: number;
  /** Boxes cleared in the current turn. */
  run: number;
  phase: 'throw' | 'hop' | 'done';
  stone: StapooThrow | null;
  path: number[];
  hopIndex: number;
  lastResult: { player: string; ok: boolean; reason: string } | null;
  left: string[];
  deadline: number | null;
}

const WOBBLE = { low: [10, 9], normal: [16, 13], high: [24, 18] } as const;

export const rowOfBox = (box: number) => STAPOO_ROWS.findIndex((r) => r.includes(box));

/** Box containing (x, y) — x across (0 = centre), y distance from row 0's near edge — or null if on a line/outside. */
export function boxAt(x: number, y: number): number | null {
  if (y <= 0 || y >= COURT) return null;
  const row = Math.floor(y / ROW_DEPTH);
  const inRow = y - row * ROW_DEPTH;
  if (inRow < 4 || inRow > ROW_DEPTH - 4) return null; // touching a line
  const boxes = STAPOO_ROWS[row]!;
  if (boxes.length === 1) return Math.abs(x) < BOX_W / 2 - 4 ? boxes[0]! : null;
  if (x <= -BOX_W + 4 || x >= BOX_W - 4 || Math.abs(x) < 4) return null;
  return x < 0 ? boxes[0]! : boxes[1]!;
}

/** Where a box's centre is, in court coordinates. */
export function boxCentre(box: number): [number, number] {
  const row = rowOfBox(box);
  const boxes = STAPOO_ROWS[row]!;
  const x = boxes.length === 1 ? 0 : boxes.indexOf(box) === 0 ? -BOX_W / 2 : BOX_W / 2;
  return [x, row * ROW_DEPTH + ROW_DEPTH / 2];
}

/** Rows to hop, in order: up and back, skipping the stone's row when it's a single box. */
export function hopPath(stoneBox: number): number[] {
  const sr = rowOfBox(stoneBox);
  const skip = STAPOO_ROWS[sr]!.length === 1 ? sr : -1;
  const up = STAPOO_ROWS.map((_, i) => i).filter((i) => i !== skip);
  return [...up, ...up.slice(0, -1).reverse()];
}

/** Boxes you can clear in one turn before the court passes on, so everyone gets to play. */
export const MAX_BOXES = 2;

export const stapoo: GameModule<StapooState, StapooAction, StapooConfig> = {
  meta: {
    id: 'stapoo',
    name: 'Stapoo',
    tagline: 'Hopscotch with a stone and steady feet.',
    category: 'playground',
    minPlayers: 2,
    maxPlayers: 6,
    difficulty: 'medium',
    avgMinutes: 8,
    accent: 'yellow',
    rules: [
      'Throw your stone into your target box, starting with box 1. Set the power and aim, then let go.',
      'If it lands cleanly inside the box, hop up the court and back by tapping each row in order.',
      'Skip the box with your stone in it (if it’s a single box). Every hop has a short time limit.',
      'Land on a line, miss the box or hop wrong and your turn ends. Clear a box and you throw again, up to two boxes a turn. Clear box 8 to win; players still to throw in that round get their last turn.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 6, 'Stapoo needs 2–6 players');
    const order = ctx.rng.shuffle(players).map((p) => p.id);
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: order,
      levels: Object.fromEntries(order.map((p) => [p, 1])),
      turnsTaken: Object.fromEntries(order.map((p) => [p, 0])),
      turn: 0,
      run: 0,
      phase: 'throw',
      stone: null,
      path: [],
      hopIndex: 0,
      lastResult: null,
      left: [],
      deadline: ctx.now + 20_000,
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.phase !== 'done', 'The game is over');
    assertGame(state.players[state.turn] === playerId, "It's not your turn");
    const s = structuredClone(state);
    if (act.type === 'throw') {
      assertGame(s.phase === 'throw', 'Finish your hops first');
      const target = s.levels[playerId]!;
      const [sx, sy] = WOBBLE[s.cfg.wobble];
      // Power 0..1 maps to the full court plus a bit; aim -1..1 maps across two box widths.
      const y = act.power * (COURT + 40) - THROW_OFFSET + gaussian(ctx.rng.next, sy);
      const x = act.aim * BOX_W + gaussian(ctx.rng.next, sx);
      const box = boxAt(x, y);
      const ok = box === target;
      s.stone = { player: playerId, target, x: Math.round(x), y: Math.round(y), box, ok };
      if (!ok) return endTurn(s, false, box === null ? 'The stone landed on a line or outside' : `The stone landed in box ${box}, not ${target}`, ctx.now);
      s.phase = 'hop';
      s.path = hopPath(target);
      s.hopIndex = 0;
      s.deadline = ctx.now + (s.cfg.hopSeconds + 2) * 1000; // a moment to plan the first hop
      return s;
    }
    assertGame(s.phase === 'hop', 'Throw your stone first');
    const expected = s.path[s.hopIndex]!;
    if (act.row !== expected) return endTurn(s, false, `Wrong hop — you needed row ${expected + 1}`, ctx.now);
    s.hopIndex += 1;
    if (s.hopIndex >= s.path.length) {
      s.levels[playerId] = s.levels[playerId]! + 1;
      if (s.levels[playerId]! > 8) {
        s.run = MAX_BOXES; // nothing left to throw for
        return endTurn(s, true, 'Cleared all eight boxes!', ctx.now);
      }
      return endTurn(s, true, `Box ${s.levels[playerId]! - 1} cleared`, ctx.now);
    }
    s.deadline = ctx.now + s.cfg.hopSeconds * 1000;
    return s;
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    return endTurn(s, false, s.phase === 'hop' ? 'Lost balance — too slow on a hop' : 'Ran out of time to throw', ctx.now);
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    if (s.players.length - s.left.length < 2) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    if (s.players[s.turn] === playerId) return endTurn(s, false, 'Left the game', ctx.now);
    return s;
  },

  view: (s) => ({ ...s, rows: STAPOO_ROWS }),

  activePlayers: (s) => (s.phase === 'done' ? [] : [s.players[s.turn]!]),

  outcome(s) {
    if (s.phase !== 'done') return null;
    const scores = Object.fromEntries(s.players.map((p) => [p, s.levels[p]! - 1]));
    const r = rankOutcome(scores, s.players.filter((p) => !s.left.includes(p)));
    return { winners: r.winners, draw: r.draw, scores, summary: r.draw ? `Tied on ${r.top} boxes` : `${s.names[r.winners[0]!]} cleared ${r.top} box${r.top === 1 ? '' : 'es'}` };
  },
};

function endTurn(s: StapooState, ok: boolean, reason: string, now: number): StapooState {
  const player = s.players[s.turn]!;
  s.lastResult = { player, ok, reason };
  s.turnsTaken[player] = (s.turnsTaken[player] ?? 0) + 1;
  s.path = [];
  s.hopIndex = 0;
  // Clearing a box earns another throw at the next box, like the real game.
  s.run = ok ? (s.run ?? 0) + 1 : 0;
  if (ok && s.run < MAX_BOXES && (s.turnsTaken[player] ?? 0) < s.cfg.turnsEach + 8) {
    s.phase = 'throw';
    s.deadline = later(now, 20);
    return s;
  }
  s.run = 0;
  // Someone has cleared the court: whoever still has a turn this round gets it, then it's over.
  if (s.players.some((p) => !s.left.includes(p) && s.levels[p]! > 8)) {
    const next = s.players.findIndex((p, i) => i > s.turn && !s.left.includes(p) && s.turnsTaken[p]! < s.cfg.turnsEach);
    if (next < 0) {
      s.phase = 'done';
      s.deadline = null;
    } else {
      s.turn = next;
      s.phase = 'throw';
      s.deadline = later(now, 20);
    }
    return s;
  }
  const alive = s.players.filter((p) => !s.left.includes(p));
  if (alive.every((p) => (s.turnsTaken[p] ?? 0) >= s.cfg.turnsEach)) {
    s.phase = 'done';
    s.deadline = null;
    return s;
  }
  s.turn = nextActive(s.players, s.turn, (p) => s.left.includes(p) || (s.turnsTaken[p] ?? 0) >= s.cfg.turnsEach);
  s.phase = 'throw';
  s.deadline = later(now, 20);
  return s;
}
