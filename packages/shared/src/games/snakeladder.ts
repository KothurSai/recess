import { z } from 'zod';
import { assertGame, type GameModule, type Rng } from '../engine.js';
import { parseWith } from './util.js';
import { later, nextActive } from './turns.js';

/**
 * Snake and Ladder on a 1–100 board. The server rolls the die; players only ask to roll.
 * Classic board or a fresh random board each game. Six = another roll (optional),
 * three sixes in a row forfeits the turn. Exact roll needed to finish (optional).
 */

/** The classic Milton-Bradley-style layout. */
export const CLASSIC_JUMPS: Record<number, number> = {
  // ladders
  1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100,
  // snakes
  16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78,
};

const config = z.object({
  board: z.enum(['classic', 'random']).default('classic'),
  exactFinish: z.boolean().default(true),
  sixRollsAgain: z.boolean().default(true),
  turnSeconds: z.number().int().min(0).max(60).default(15),
});
export type SnakeLadderConfig = z.infer<typeof config>;

const action = z.object({ type: z.literal('roll') });
export type SnakeLadderAction = z.infer<typeof action>;

export interface SnakeLadderMove { player: string; roll: number; from: number; to: number; via: 'snake' | 'ladder' | null; landed: number; bounced: boolean; auto?: boolean }

export interface SnakeLadderState {
  cfg: SnakeLadderConfig;
  names: Record<string, string>;
  order: string[];
  pos: Record<string, number>;
  jumps: Record<number, number>;
  turn: number;
  sixes: number;
  last: SnakeLadderMove | null;
  log: SnakeLadderMove[];
  left: string[];
  winner: string | null;
  deadline: number | null;
}

/** Random board: 8 ladders and 9 snakes, no chains, nothing on 1 or 100's square start. */
export function randomJumps(rng: Rng): Record<number, number> {
  const jumps: Record<number, number> = {};
  const used = new Set<number>([1, 100]);
  const place = (from: number, to: number) => {
    if (used.has(from) || used.has(to) || from === to) return false;
    jumps[from] = to;
    used.add(from).add(to);
    return true;
  };
  let ladders = 0;
  let snakes = 0;
  for (let guard = 0; guard < 2000 && (ladders < 8 || snakes < 9); guard++) {
    if (ladders < 8) {
      const from = rng.int(2, 80);
      if (place(from, Math.min(99, from + rng.int(10, 40)))) ladders++;
    }
    if (snakes < 9) {
      const from = rng.int(20, 99);
      if (place(from, Math.max(2, from - rng.int(10, 45)))) snakes++;
    }
  }
  return jumps;
}

export const snakeAndLadder: GameModule<SnakeLadderState, SnakeLadderAction, SnakeLadderConfig> = {
  meta: {
    id: 'snake-and-ladder',
    name: 'Snake and Ladder',
    tagline: 'So close to 100. Then the snake.',
    category: 'board',
    minPlayers: 2,
    maxPlayers: 6,
    difficulty: 'easy',
    avgMinutes: 8,
    accent: 'green',
    rules: [
      'Take turns rolling the die and move your token forward.',
      'Land at the bottom of a ladder to climb up; land on a snake’s head to slide down.',
      'Rolling a six gives you another roll — but three sixes in a row ends your turn.',
      'First to reach exactly 100 wins (or anything past 100 if exact finish is off).',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 6, 'Snake and Ladder needs 2–6 players');
    const order = ctx.rng.shuffle(players).map((p) => p.id);
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      order,
      pos: Object.fromEntries(order.map((p) => [p, 0])),
      jumps: cfg.board === 'classic' ? { ...CLASSIC_JUMPS } : randomJumps(ctx.rng),
      turn: 0,
      sixes: 0,
      last: null,
      log: [],
      left: [],
      winner: null,
      deadline: later(ctx.now, cfg.turnSeconds),
    };
  },

  apply(state, playerId, _act, ctx) {
    assertGame(!state.winner, 'The game is over');
    assertGame(state.order[state.turn] === playerId, "It's not your turn");
    return roll(structuredClone(state), ctx.rng.int(1, 6), ctx.now, false);
  },

  deadline: (s) => (s.winner ? null : s.deadline),

  tick(state, ctx) {
    if (state.winner || state.deadline === null || ctx.now < state.deadline) return state;
    return roll(structuredClone(state), ctx.rng.int(1, 6), ctx.now, true);
  },

  removePlayer(state, playerId, ctx) {
    if (state.winner || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    const alive = s.order.filter((p) => !s.left.includes(p));
    if (alive.length === 1) {
      s.winner = alive[0]!;
      s.deadline = null;
      return s;
    }
    if (s.order[s.turn] === playerId) {
      s.turn = nextActive(s.order, s.turn, (p) => s.left.includes(p));
      s.sixes = 0;
      s.deadline = later(ctx.now, s.cfg.turnSeconds);
    }
    return s;
  },

  view: (s) => s,
  activePlayers: (s) => (s.winner ? [] : [s.order[s.turn]!]),

  outcome(s) {
    if (!s.winner) return null;
    return {
      winners: [s.winner],
      draw: false,
      scores: { ...s.pos },
      summary: `${s.names[s.winner]} reached 100`,
      stats: Object.fromEntries(s.order.map((p) => [p, { snakes: s.log.filter((m) => m.player === p && m.via === 'snake').length, ladders: s.log.filter((m) => m.player === p && m.via === 'ladder').length }])),
    };
  },
};

function roll(s: SnakeLadderState, die: number, now: number, auto: boolean): SnakeLadderState {
  const player = s.order[s.turn]!;
  const from = s.pos[player]!;
  s.sixes = die === 6 ? s.sixes + 1 : 0;
  let landed = from + die;
  let bounced = false;
  if (landed > 100) {
    if (s.cfg.exactFinish) {
      landed = 100 - (landed - 100); // bounce back off 100
      bounced = true;
    } else landed = 100;
  }
  // Three sixes in a row: turn is cancelled and the token goes back.
  const voided = s.sixes >= 3;
  const jump = voided ? undefined : s.jumps[landed];
  const to = voided ? from : jump ?? landed;
  const move: SnakeLadderMove = { player, roll: die, from, to, via: jump === undefined ? null : jump > landed ? 'ladder' : 'snake', landed, bounced, ...(auto ? { auto } : {}) };
  s.pos[player] = to;
  s.last = move;
  s.log.push(move);
  if (s.log.length > 200) s.log.shift();
  if (to === 100) {
    s.winner = player;
    s.deadline = null;
    return s;
  }
  const again = die === 6 && s.cfg.sixRollsAgain && !voided;
  if (!again) {
    s.turn = nextActive(s.order, s.turn, (p) => s.left.includes(p));
    s.sixes = 0;
  }
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}
