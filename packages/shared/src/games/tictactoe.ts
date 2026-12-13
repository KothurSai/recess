import { z } from 'zod';
import { assertGame, GameError, type GameModule } from '../engine.js';
import { parseWith } from './util.js';

const config = z.object({
  size: z.number().int().min(3).max(7).default(3),
  /** In-a-row needed to win. Clamped to board size. */
  winLength: z.number().int().min(3).max(7).default(3),
  /** Seconds per move, 0 = untimed. On timeout the player forfeits the turn to a random legal move. */
  turnSeconds: z.number().int().min(0).max(120).default(30),
});
export type TicTacToeConfig = z.infer<typeof config>;

const action = z.object({ type: z.literal('place'), cell: z.number().int().min(0).max(48) });
export type TicTacToeAction = z.infer<typeof action>;

export interface TicTacToeState {
  size: number;
  winLength: number;
  turnSeconds: number;
  board: (0 | 1 | null)[];
  players: [string, string];
  names: Record<string, string>;
  turn: 0 | 1;
  history: { player: string; cell: number; auto?: boolean }[];
  winLine: number[] | null;
  finished: boolean;
  winner: string | null;
  turnEndsAt: number | null;
}

/** Returns the winning line (cell indexes) for `mark` that includes `last`, or null. */
export function findLine(board: (0 | 1 | null)[], size: number, winLength: number, last: number): number[] | null {
  const mark = board[last];
  if (mark === null || mark === undefined) return null;
  const r0 = Math.floor(last / size);
  const c0 = last % size;
  const dirs: [number, number][] = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (const [dr, dc] of dirs) {
    const line = [last];
    for (const sign of [1, -1]) {
      let r = r0 + dr * sign;
      let c = c0 + dc * sign;
      while (r >= 0 && r < size && c >= 0 && c < size && board[r * size + c] === mark) {
        line.push(r * size + c);
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (line.length >= winLength) return line.sort((a, b) => a - b);
  }
  return null;
}

export const ticTacToe: GameModule<TicTacToeState, TicTacToeAction, TicTacToeConfig> = {
  meta: {
    id: 'tic-tac-toe',
    name: 'Tic Tac Toe',
    tagline: 'The back-of-the-notebook classic. Now on bigger boards.',
    category: 'paper',
    minPlayers: 2,
    maxPlayers: 2,
    difficulty: 'easy',
    avgMinutes: 2,
    accent: 'blue',
    rules: [
      'Players take turns placing X and O.',
      'Get the required number in a row — horizontally, vertically or diagonally — to win.',
      'If the board fills up with no line, it is a draw.',
      'On bigger boards you can choose how many in a row are needed.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => {
    const c = parseWith(config, raw ?? {});
    return { ...c, winLength: Math.min(c.winLength, c.size) };
  },
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length === 2, 'Tic Tac Toe needs exactly 2 players');
    const order = ctx.rng.shuffle(players);
    const a = order[0]!;
    const b = order[1]!;
    return {
      size: cfg.size,
      winLength: Math.min(cfg.winLength, cfg.size),
      turnSeconds: cfg.turnSeconds,
      board: Array(cfg.size * cfg.size).fill(null),
      players: [a.id, b.id],
      names: { [a.id]: a.name, [b.id]: b.name },
      turn: 0,
      history: [],
      winLine: null,
      finished: false,
      winner: null,
      turnEndsAt: cfg.turnSeconds ? ctx.now + cfg.turnSeconds * 1000 : null,
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(!state.finished, 'The game is over');
    assertGame(state.players[state.turn] === playerId, "It's not your turn");
    return place(state, act.cell, ctx.now, false);
  },

  deadline: (s) => (s.finished ? null : s.turnEndsAt),

  tick(state, ctx) {
    if (state.finished || !state.turnEndsAt || ctx.now < state.turnEndsAt) return state;
    const empty = state.board.flatMap((v, i) => (v === null ? [i] : []));
    return place(state, ctx.rng.pick(empty), ctx.now, true);
  },

  removePlayer(state, playerId) {
    if (state.finished) return state;
    const other = state.players.find((p) => p !== playerId) ?? null;
    return { ...state, finished: true, winner: other, turnEndsAt: null };
  },

  view: (s) => s,
  activePlayers: (s) => (s.finished ? [] : [s.players[s.turn]]),

  outcome(s) {
    if (!s.finished) return null;
    const scores = Object.fromEntries(s.players.map((p) => [p, s.winner === p ? 1 : 0]));
    if (!s.winner) return { winners: [], draw: true, scores, summary: 'Draw — the board filled up' };
    return { winners: [s.winner], draw: false, scores, summary: `${s.names[s.winner]} wins` };
  },
};

function place(state: TicTacToeState, cell: number, now: number, auto: boolean): TicTacToeState {
  if (cell < 0 || cell >= state.board.length) throw new GameError('That cell is off the board');
  if (state.board[cell] !== null) throw new GameError('That cell is already taken');
  const board = state.board.slice();
  board[cell] = state.turn;
  const player = state.players[state.turn];
  const history = [...state.history, auto ? { player, cell, auto } : { player, cell }];
  const winLine = findLine(board, state.size, state.winLength, cell);
  const full = board.every((v) => v !== null);
  const finished = !!winLine || full;
  return {
    ...state,
    board,
    history,
    winLine,
    finished,
    winner: winLine ? player : null,
    turn: finished ? state.turn : ((1 - state.turn) as 0 | 1),
    turnEndsAt: finished || !state.turnSeconds ? null : now + state.turnSeconds * 1000,
  };
}
