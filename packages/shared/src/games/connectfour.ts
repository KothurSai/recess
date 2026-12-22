import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { parseWith } from './util.js';
import { later } from './turns.js';

/**
 * Connect 4: drop discs into columns; they fall to the lowest empty cell. Four in a row
 * (across, down or diagonal) wins. A full board is a draw.
 */

export const C4_SIZES = { classic: [7, 6], large: [8, 7], huge: [9, 7] } as const;

const config = z.object({
  size: z.enum(['classic', 'large', 'huge']).default('classic'),
  turnSeconds: z.number().int().min(0).max(60).default(20),
});
export type ConnectFourConfig = z.infer<typeof config>;

const action = z.object({ type: z.literal('drop'), col: z.number().int().min(0).max(8) });
export type ConnectFourAction = z.infer<typeof action>;

export interface ConnectFourState {
  cfg: ConnectFourConfig;
  names: Record<string, string>;
  players: [string, string];
  cols: number;
  rows: number;
  /** Row-major, row 0 at the top. null = empty, 0/1 = player index. */
  board: (0 | 1 | null)[];
  turn: 0 | 1;
  last: { col: number; row: number; player: number; auto?: boolean } | null;
  moves: number;
  winLine: number[] | null;
  winner: string | null;
  finished: boolean;
  deadline: number | null;
}

/** Lowest empty row in a column, or -1 when full. */
export function dropRow(s: Pick<ConnectFourState, 'board' | 'cols' | 'rows'>, col: number): number {
  for (let r = s.rows - 1; r >= 0; r--) if (s.board[r * s.cols + col] === null) return r;
  return -1;
}

/** Winning cells through (row, col), or null. */
export function fourFrom(s: Pick<ConnectFourState, 'board' | 'cols' | 'rows'>, row: number, col: number): number[] | null {
  const me = s.board[row * s.cols + col];
  if (me === null || me === undefined) return null;
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]] as const) {
    const line = [row * s.cols + col];
    for (const sign of [1, -1]) {
      let r = row + dr * sign;
      let c = col + dc * sign;
      while (r >= 0 && r < s.rows && c >= 0 && c < s.cols && s.board[r * s.cols + c] === me) {
        line.push(r * s.cols + c);
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (line.length >= 4) return line.sort((a, b) => a - b);
  }
  return null;
}

export const connectFour: GameModule<ConnectFourState, ConnectFourAction, ConnectFourConfig> = {
  meta: {
    id: 'connect-four',
    name: 'Connect 4',
    tagline: 'Drop, block, connect. Four in a row wins.',
    category: 'board',
    minPlayers: 2,
    maxPlayers: 2,
    difficulty: 'easy',
    avgMinutes: 4,
    accent: 'yellow',
    rules: [
      'Take turns dropping a disc into any column that isn’t full. It falls to the lowest empty space.',
      'Get four of your discs in a row — across, up and down, or diagonally — to win.',
      'If every space fills up without four in a row, it’s a draw.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length === 2, 'Connect 4 needs exactly 2 players');
    const [cols, rows] = C4_SIZES[cfg.size];
    const order = ctx.rng.shuffle(players);
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: [order[0]!.id, order[1]!.id],
      cols,
      rows,
      board: Array(cols * rows).fill(null),
      turn: 0,
      last: null,
      moves: 0,
      winLine: null,
      winner: null,
      finished: false,
      deadline: later(ctx.now, cfg.turnSeconds),
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(!state.finished, 'The game is over');
    assertGame(state.players[state.turn] === playerId, "It's not your turn");
    assertGame(act.col < state.cols, 'That column isn’t on the board');
    assertGame(dropRow(state, act.col) >= 0, 'That column is full');
    return drop(state, act.col, ctx.now, false);
  },

  deadline: (s) => (s.finished ? null : s.deadline),

  tick(state, ctx) {
    if (state.finished || state.deadline === null || ctx.now < state.deadline) return state;
    const open = Array.from({ length: state.cols }, (_, c) => c).filter((c) => dropRow(state, c) >= 0);
    return drop(state, ctx.rng.pick(open), ctx.now, true);
  },

  removePlayer(state, playerId) {
    if (state.finished) return state;
    return { ...state, finished: true, winner: state.players.find((p) => p !== playerId) ?? null, deadline: null };
  },

  view: (s) => s,
  activePlayers: (s) => (s.finished ? [] : [s.players[s.turn]]),

  outcome(s) {
    if (!s.finished) return null;
    const scores = Object.fromEntries(s.players.map((p) => [p, p === s.winner ? 1 : 0]));
    if (!s.winner) return { winners: [], draw: true, scores, summary: 'The board filled up — a draw' };
    return { winners: [s.winner], draw: false, scores, summary: s.winLine ? `${s.names[s.winner]} connected four in ${Math.ceil(s.moves / 2)} moves` : `${s.names[s.winner]} wins` };
  },
};

function drop(state: ConnectFourState, col: number, now: number, auto: boolean): ConnectFourState {
  const s = structuredClone(state);
  const row = dropRow(s, col);
  s.board[row * s.cols + col] = s.turn;
  s.last = { col, row, player: s.turn, ...(auto ? { auto } : {}) };
  s.moves += 1;
  const line = fourFrom(s, row, col);
  if (line) {
    s.winLine = line;
    s.winner = s.players[s.turn];
    s.finished = true;
    s.deadline = null;
    return s;
  }
  if (s.board.every((c) => c !== null)) {
    s.finished = true;
    s.deadline = null;
    return s;
  }
  s.turn = (1 - s.turn) as 0 | 1;
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}
