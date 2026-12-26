import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { SHOT_INTRO_MS, simulate, shotVelocity, type Disc, type Table } from '../physics.js';
import { parseWith } from './util.js';
import { later } from './turns.js';

/**
 * Carrom. 2 players (white vs black) or 4 players in two partnerships.
 * A turn is one strike: place the striker on your baseline, aim, choose power.
 * The server simulates the shot and decides the outcome:
 *  - Pocket one of your coins → shoot again.
 *  - Pocket the queen → shoot again; you must "cover" it by pocketing your own coin
 *    in the same or the next shot, otherwise it returns to the centre.
 *  - Pocket the striker → foul: your turn ends and one of your pocketed coins returns.
 *  - You can't sink your last coin before the queen is covered (it comes back).
 * First side to pocket all nine of its coins (with the queen covered) wins.
 */

const W = 1000;
const COIN_R = 17;
const STRIKER_R = 24;
const POCKET_R = 38;
const MAX_SPEED = 2600;

export const CARROM_TABLE: Table = {
  w: W,
  h: W,
  friction: 520,
  rail: 0.72,
  walls: true,
  disc: 0.9,
  pockets: [
    { x: 45, y: 45, r: POCKET_R },
    { x: W - 45, y: 45, r: POCKET_R },
    { x: 45, y: W - 45, r: POCKET_R },
    { x: W - 45, y: W - 45, r: POCKET_R },
  ],
};

/** Baselines per seat: [x0,y0] → [x1,y1]. Seat 0 bottom, 1 top, 2 left, 3 right. */
export const BASELINES: [[number, number], [number, number]][] = [
  [[230, 830], [770, 830]],
  [[230, 170], [770, 170]],
  [[170, 230], [170, 770]],
  [[830, 230], [830, 770]],
];

const config = z.object({ turnSeconds: z.number().int().min(10).max(60).default(30) });
export type CarromConfig = z.infer<typeof config>;

const action = z.object({
  type: z.literal('strike'),
  pos: z.number().min(0).max(1),
  angle: z.number().min(-Math.PI * 2).max(Math.PI * 2),
  power: z.number().min(0.05).max(1),
});
export type CarromAction = z.infer<typeof action>;

export type CarromColour = 'white' | 'black';
export interface CarromSeat { player: string; colour: CarromColour }

export interface CarromShot { seat: number; pos: number; angle: number; power: number; tracks: number[][]; hits: [number, number][]; ids: string[]; durationMs: number; pocketed: string[]; foul: string | null; continues: boolean }

export interface CarromState {
  cfg: CarromConfig;
  names: Record<string, string>;
  seats: CarromSeat[];
  discs: Disc[];
  turn: number;
  /** Seat that must cover the queen next shot, or null. */
  queenPending: number | null;
  queenCoveredBy: CarromColour | null;
  pocketed: Record<CarromColour, number>;
  last: CarromShot | null;
  shotNo: number;
  winner: CarromColour | null;
  /** Ended without a winner (abandoned table: three full rounds of auto-shots). */
  abandoned: boolean;
  /** Consecutive timed-out (automatic) shots. */
  idle: number;
  forfeit: boolean;
  deadline: number | null;
}

export function initialDiscs(): Disc[] {
  const c = W / 2;
  const discs: Disc[] = [{ id: 'Q', x: c, y: c, vx: 0, vy: 0, r: COIN_R, m: 1 }];
  const ring = (n: number, rad: number, colours: CarromColour[], offset: number) => {
    for (let i = 0; i < n; i++) {
      const a = offset + (i * 2 * Math.PI) / n;
      const col = colours[i % colours.length]!;
      const k = discs.filter((d) => d.id.startsWith(col[0]!.toUpperCase())).length;
      discs.push({ id: `${col[0]!.toUpperCase()}${k}`, x: c + Math.cos(a) * rad, y: c + Math.sin(a) * rad, vx: 0, vy: 0, r: COIN_R, m: 1 });
    }
  };
  ring(6, COIN_R * 2 + 1, ['white', 'black'], Math.PI / 6);
  ring(12, COIN_R * 4 + 2, ['white', 'white', 'black', 'black'], 0);
  return discs;
}

const colourOf = (id: string): CarromColour | 'queen' | 'striker' => (id === 'Q' ? 'queen' : id === 'S' ? 'striker' : id[0] === 'W' ? 'white' : 'black');

export function strikerSpot(seat: number, pos: number): [number, number] {
  const [[x0, y0], [x1, y1]] = BASELINES[seat]!;
  return [x0 + (x1 - x0) * pos, y0 + (y1 - y0) * pos];
}

/** Put a disc back on the board at (or near) the centre without overlapping anything. */
function returnToCentre(discs: Disc[], d: Disc) {
  const live = discs.filter((x) => !x.out && x !== d);
  for (let rad = 0; rad < 300; rad += 6) {
    for (let k = 0; k < Math.max(1, Math.round(rad / 4)); k++) {
      const a = (k / Math.max(1, Math.round(rad / 4))) * Math.PI * 2;
      const x = W / 2 + Math.cos(a) * rad;
      const y = W / 2 + Math.sin(a) * rad;
      if (live.every((o) => Math.hypot(o.x - x, o.y - y) >= o.r + d.r + 1)) {
        Object.assign(d, { x, y, vx: 0, vy: 0, out: false });
        return;
      }
    }
  }
  Object.assign(d, { x: W / 2, y: W / 2, vx: 0, vy: 0, out: false });
}

export const carrom: GameModule<CarromState, CarromAction, CarromConfig> = {
  meta: {
    id: 'carrom',
    name: 'Carrom',
    tagline: 'Pocket the queen — and cover it.',
    category: 'board',
    minPlayers: 2,
    maxPlayers: 4,
    difficulty: 'hard',
    avgMinutes: 15,
    accent: 'orange',
    rules: [
      'Slide the striker along your baseline, aim, choose your power and flick.',
      'Pocket your own colour to keep shooting. You play white or black; with 4 players, partners sit opposite.',
      'Pocket the red queen, then “cover” it by sinking one of your coins in the same or next shot.',
      'Sink the striker and it’s a foul: your turn ends and one of your coins comes back.',
      'First side to pocket all nine of its coins — with the queen covered — wins.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length === 2 || players.length === 4, 'Carrom needs 2 or 4 players');
    const order = ctx.rng.shuffle(players);
    // Seats 0/1 face each other (white partnership), seats 2/3 face each other (black).
    const seats: CarromSeat[] =
      order.length === 2
        ? [{ player: order[0]!.id, colour: 'white' }, { player: order[1]!.id, colour: 'black' }]
        : [
            { player: order[0]!.id, colour: 'white' },
            { player: order[1]!.id, colour: 'white' },
            { player: order[2]!.id, colour: 'black' },
            { player: order[3]!.id, colour: 'black' },
          ];
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      seats,
      discs: initialDiscs(),
      turn: 0,
      queenPending: null,
      queenCoveredBy: null,
      pocketed: { white: 0, black: 0 },
      last: null,
      shotNo: 0,
      winner: null,
      abandoned: false,
      idle: 0,
      forfeit: false,
      deadline: later(ctx.now, cfg.turnSeconds),
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(!state.winner && !state.abandoned, 'The game is over');
    assertGame(state.seats[state.turn]!.player === playerId, "It's not your turn");
    const s = strike(structuredClone(state), act.pos, act.angle, act.power, ctx.now);
    s.idle = 0;
    return s;
  },

  deadline: (s) => (s.winner || s.abandoned ? null : s.deadline),

  tick(state, ctx) {
    if (state.winner || state.abandoned || state.deadline === null || ctx.now < state.deadline) return state;
    // Idle: a gentle shot towards the centre from a random spot on the baseline.
    const s = structuredClone(state);
    s.idle += 1;
    if (s.idle > s.seats.length * 3) {
      s.abandoned = true;
      s.deadline = null;
      return s;
    }
    for (let i = 0; i < 20; i++) {
      const pos = ctx.rng.next();
      const [x, y] = strikerSpot(s.turn, pos);
      if (!s.discs.some((d) => !d.out && Math.hypot(d.x - x, d.y - y) < d.r + STRIKER_R + 1)) {
        return strike(s, pos, Math.atan2(W / 2 - y, W / 2 - x), 0.35, ctx.now);
      }
    }
    return passTurn(s, ctx.now);
  },

  removePlayer(state, playerId) {
    if (state.winner) return state;
    const seat = state.seats.find((x) => x.player === playerId);
    if (!seat) return state;
    // Leaving a partnership/duel forfeits that side.
    return { ...state, winner: seat.colour === 'white' ? 'black' : 'white', forfeit: true, deadline: null };
  },

  view: (s) => s,
  activePlayers: (s) => (s.winner || s.abandoned ? [] : [s.seats[s.turn]!.player]),

  outcome(s) {
    if (s.abandoned && !s.winner) {
      const scores = Object.fromEntries(s.seats.map((x) => [x.player, s.pocketed[x.colour]]));
      return { winners: [], draw: true, scores, summary: 'Nobody was taking shots — game abandoned' };
    }
    if (!s.winner) return null;
    const winners = s.seats.filter((x) => x.colour === s.winner).map((x) => x.player);
    const loser: CarromColour = s.winner === 'white' ? 'black' : 'white';
    const points = 9 - s.pocketed[loser] + (s.queenCoveredBy === s.winner ? 3 : 0);
    const scores = Object.fromEntries(s.seats.map((x) => [x.player, x.colour === s.winner ? points : 0]));
    return {
      winners,
      draw: false,
      scores,
      summary: s.forfeit ? `${s.winner === 'white' ? 'White' : 'Black'} wins by forfeit` : `${s.winner === 'white' ? 'White' : 'Black'} clears the board (+${points})`,
    };
  },
};

function passTurn(s: CarromState, now: number): CarromState {
  // Order around the board: bottom → left → top → right for 4; alternate for 2.
  const order = s.seats.length === 4 ? [0, 2, 1, 3] : [0, 1];
  s.turn = order[(order.indexOf(s.turn) + 1) % order.length]!;
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}

function strike(s: CarromState, pos: number, angle: number, power: number, now: number): CarromState {
  const [x, y] = strikerSpot(s.turn, pos);
  assertGame(!s.discs.some((d) => !d.out && Math.hypot(d.x - x, d.y - y) < d.r + STRIKER_R + 1), 'The striker is touching a coin — slide it along the line');
  const seat = s.seats[s.turn]!;
  const mine = seat.colour;
  const theirs: CarromColour = mine === 'white' ? 'black' : 'white';
  const { vx, vy } = shotVelocity(angle, power, MAX_SPEED);
  const striker: Disc = { id: 'S', x, y, vx, vy, r: STRIKER_R, m: 2.2 };
  const res = simulate([...s.discs.filter((d) => !d.out), striker], CARROM_TABLE, 'S');
  // Merge results back (pocketed discs stay in the list with out = true).
  const byId = new Map(res.discs.map((d) => [d.id, d]));
  s.discs = s.discs.map((d) => (d.out ? d : { ...byId.get(d.id)!, vx: 0, vy: 0 }));
  s.shotNo += 1;

  const sunk = res.pocketed;
  const own = sunk.filter((id) => colourOf(id) === mine);
  const opp = sunk.filter((id) => colourOf(id) === theirs);
  const queenIn = sunk.includes('Q');
  const strikerIn = sunk.includes('S');
  s.pocketed[mine] += own.length;
  s.pocketed[theirs] += opp.length;
  let foul: string | null = null;
  let continues = false;
  const returnOne = (colour: CarromColour) => {
    const d = s.discs.find((x) => x.out && colourOf(x.id) === colour);
    if (d) {
      returnToCentre(s.discs, d);
      s.pocketed[colour] -= 1;
    }
  };

  if (strikerIn) {
    foul = 'Striker pocketed';
    // Coins sunk on a foul shot come back, plus a one-coin penalty. The queen returns too.
    for (const id of own) returnOne(mine);
    returnOne(mine);
    if (queenIn) returnToCentre(s.discs, s.discs.find((d) => d.id === 'Q')!);
    if (s.queenPending === s.turn) {
      returnToCentre(s.discs, s.discs.find((d) => d.id === 'Q')!);
      s.queenPending = null;
    }
  } else {
    const pendingBefore = s.queenPending === s.turn;
    if (queenIn) s.queenPending = s.turn;
    if (own.length && (pendingBefore || queenIn)) {
      s.queenCoveredBy = mine;
      s.queenPending = null;
    } else if (pendingBefore && !own.length) {
      // Failed to cover: the queen goes back.
      returnToCentre(s.discs, s.discs.find((d) => d.id === 'Q')!);
      s.queenPending = null;
    }
    continues = own.length > 0 || (queenIn && s.queenPending === s.turn);
  }

  // Last-coin rule: a colour can't be cleared while the queen is uncovered.
  for (const colour of ['white', 'black'] as const) {
    if (s.pocketed[colour] === 9 && !s.queenCoveredBy) {
      returnOne(colour);
      if (colour === mine) {
        foul ??= 'Last coin before the queen was covered';
        continues = false;
      }
    }
  }

  s.last = { seat: s.turn, pos, angle, power, tracks: res.tracks, hits: res.hits, ids: res.ids, durationMs: res.durationMs, pocketed: sunk, foul, continues };
  for (const colour of ['white', 'black'] as const) {
    if (s.pocketed[colour] === 9 && s.queenCoveredBy) {
      s.winner = colour;
      s.deadline = null;
      return s;
    }
  }
  if (continues) {
    // Give the replay time to play before the next shot clock starts.
    s.deadline = later(now + SHOT_INTRO_MS + res.durationMs, s.cfg.turnSeconds);
    return s;
  }
  passTurn(s, now);
  s.deadline = later(now + SHOT_INTRO_MS + res.durationMs, s.cfg.turnSeconds);
  return s;
}
