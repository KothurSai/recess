import { z } from 'zod';
import { assertGame, type GameModule, type PlayerRef } from '../engine.js';
import { TICK_MS, dtOf, inputSchema, step, touching, type Mover } from '../arena.js';
import { parseWith } from './util.js';

/**
 * Kabaddi — real-time. Two teams on a court split by a midline.
 * Each raid, one raider crosses into the defenders' half, tries to touch defenders and get
 * back across the midline before their breath (raid timer) runs out.
 *  - Raider returns safely: every defender they touched is out; +1 per touch.
 *  - Defenders hold the raider (2+ in contact at once, or one for 0.6 s in their half): raider is out, defence +1.
 *  - Raider doesn't return in time: raider out, defence +1.
 * Scoring a point revives one of your benched players. Wipe out the whole defence for a
 * "lona" (+2 bonus, they all come back). Teams alternate raids; most points after the raids wins.
 */

export const KABADDI = { w: 1000, h: 600, mid: 500, r: 18, raider: 270, defender: 245 } as const;
const READY_MS = 2000;
const RESULT_MS = 1600;
const CROSS_LIMIT_MS = 6000;
const HOLD_MS = 600;

const config = z.object({
  raidsEach: z.number().int().min(2).max(12).default(5),
  breathSeconds: z.number().int().min(10).max(40).default(20),
});
export type KabaddiConfig = z.infer<typeof config>;

const action = inputSchema;
export type KabaddiAction = z.infer<typeof action>;

export interface KabaddiPlayer extends Mover { team: 0 | 1; out: boolean }

export interface KabaddiState {
  cfg: KabaddiConfig;
  names: Record<string, string>;
  teams: [string[], string[]];
  players: Record<string, KabaddiPlayer>;
  phase: 'ready' | 'raid' | 'result' | 'done';
  attacking: 0 | 1;
  raider: string | null;
  raidNo: [number, number];
  raidStart: number;
  crossed: boolean;
  touched: string[];
  holdMs: number;
  benchOrder: [string[], string[]];
  points: [number, number];
  message: string;
  left: string[];
  lastTick: number;
  deadline: number | null;
  phaseEnds: number;
}

function splitTeams(players: PlayerRef[], shuffle: (p: PlayerRef[]) => PlayerRef[]): [string[], string[]] {
  const t0 = players.filter((p) => p.team === 0).map((p) => p.id);
  const t1 = players.filter((p) => p.team === 1).map((p) => p.id);
  if (t0.length && t1.length && t0.length + t1.length === players.length) return [t0, t1];
  const o = shuffle(players);
  return [o.filter((_, i) => i % 2 === 0).map((p) => p.id), o.filter((_, i) => i % 2 === 1).map((p) => p.id)];
}

/** Lines players up for the next raid: defenders spread in their half, raider at the midline. */
function lineUp(s: KabaddiState) {
  const def = (1 - s.attacking) as 0 | 1;
  const defX = def === 0 ? KABADDI.mid - 160 : KABADDI.mid + 160;
  const atkX = s.attacking === 0 ? 120 : KABADDI.w - 120;
  for (const t of [0, 1] as const) {
    const active = s.teams[t].filter((p) => !s.players[p]!.out && !s.left.includes(p));
    active.forEach((id, i) => {
      const p = s.players[id]!;
      p.dx = 0;
      p.dy = 0;
      p.y = ((i + 1) * KABADDI.h) / (active.length + 1);
      p.x = t === def ? defX : atkX;
    });
  }
  if (s.raider) {
    const r = s.players[s.raider]!;
    r.x = s.attacking === 0 ? KABADDI.mid - 40 : KABADDI.mid + 40;
    r.y = KABADDI.h / 2;
  }
}

function pickRaider(s: KabaddiState): string | null {
  const team = s.teams[s.attacking].filter((p) => !s.players[p]!.out && !s.left.includes(p));
  if (!team.length) return null;
  return team[s.raidNo[s.attacking] % team.length]!;
}

export const kabaddi: GameModule<KabaddiState, KabaddiAction, KabaddiConfig> = {
  meta: {
    id: 'kabaddi',
    name: 'Kabaddi',
    tagline: 'One breath. Raid. Return.',
    category: 'playground',
    minPlayers: 2,
    maxPlayers: 12,
    teams: true,
    realtime: true,
    difficulty: 'hard',
    avgMinutes: 6,
    accent: 'red',
    rules: [
      'Teams take turns raiding. The raider crosses the midline, touches defenders and runs back before their breath runs out.',
      'Get back safely and every defender you touched is out — one point each.',
      'Defenders: catch the raider in your half — two of you on them at once, or one holding on — and the raider is out.',
      'Every point brings one of your benched players back. Knock out the whole team for a 2-point bonus.',
      'Move with the arrow keys / WASD, or drag on your phone.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 12, 'Kabaddi needs 2–12 players');
    const teams = splitTeams(players, ctx.rng.shuffle.bind(ctx.rng));
    const all: Record<string, KabaddiPlayer> = {};
    for (const t of [0, 1] as const) for (const id of teams[t]) all[id] = { id, team: t, out: false, x: 0, y: 0, r: KABADDI.r, speed: KABADDI.defender, dx: 0, dy: 0 };
    const s: KabaddiState = {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      teams,
      players: all,
      phase: 'ready',
      attacking: ctx.rng.pick([0, 1] as const),
      raider: null,
      raidNo: [0, 0],
      raidStart: 0,
      crossed: false,
      touched: [],
      holdMs: 0,
      benchOrder: [[], []],
      points: [0, 0],
      message: '',
      left: [],
      lastTick: ctx.now,
      deadline: ctx.now + TICK_MS,
      phaseEnds: ctx.now + READY_MS,
    };
    return startRaid(s, ctx.now);
  },

  apply(state, playerId, act) {
    const p = state.players[playerId];
    assertGame(p && !state.left.includes(playerId), 'You’re not on the court');
    // Only update the held direction; movement happens on the server tick.
    const s = structuredClone(state);
    s.players[playerId]!.dx = act.dx;
    s.players[playerId]!.dy = act.dy;
    return s;
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    const dt = dtOf(ctx.now, s.lastTick);
    s.lastTick = ctx.now;
    s.deadline = ctx.now + TICK_MS;
    if (s.phase === 'ready' || s.phase === 'result') {
      if (ctx.now >= s.phaseEnds) {
        if (s.phase === 'ready') {
          s.phase = 'raid';
          s.raidStart = ctx.now;
          s.message = '';
        } else return startRaid(s, ctx.now);
      }
      return s;
    }
    // ── Raid in progress ──
    const raider = s.players[s.raider!]!;
    const def = (1 - s.attacking) as 0 | 1;
    const inDefHalf = (x: number) => (def === 0 ? x < KABADDI.mid : x > KABADDI.mid);
    const half = (t: 0 | 1) => (t === 0 ? { x0: 0, y0: 0, x1: KABADDI.mid, y1: KABADDI.h } : { x0: KABADDI.mid, y0: 0, x1: KABADDI.w, y1: KABADDI.h });
    raider.speed = KABADDI.raider;
    step(raider, dt, { x0: 0, y0: 0, x1: KABADDI.w, y1: KABADDI.h });
    const defenders = s.teams[def].filter((id) => !s.players[id]!.out && !s.left.includes(id)).map((id) => s.players[id]!);
    for (const d of defenders) step(d, dt, half(def)); // defenders can't leave their half
    // Bodies don't pass through each other: separate the raider from any defender they run into.
    for (const d of defenders) {
      const dx = raider.x - d.x;
      const dy = raider.y - d.y;
      const dist = Math.hypot(dx, dy) || 0.01;
      const overlap = raider.r + d.r - dist;
      if (overlap > 0) {
        const nx = dx / dist;
        const ny = dy / dist;
        raider.x += (nx * overlap) / 2;
        raider.y += (ny * overlap) / 2;
        d.x -= (nx * overlap) / 2;
        d.y -= (ny * overlap) / 2;
        const h = half(def);
        d.x = Math.min(h.x1 - d.r, Math.max(h.x0 + d.r, d.x));
        d.y = Math.min(h.y1 - d.r, Math.max(h.y0 + d.r, d.y));
      }
    }
    if (inDefHalf(raider.x)) s.crossed = true;

    const contacts = defenders.filter((d) => touching(raider, d, 2));
    for (const d of contacts) if (!s.touched.includes(d.id)) s.touched.push(d.id);
    if (inDefHalf(raider.x) && contacts.length) s.holdMs += dt * 1000;
    else s.holdMs = Math.max(0, s.holdMs - dt * 2000);

    const elapsed = ctx.now - s.raidStart;
    if (inDefHalf(raider.x) && (contacts.length >= 2 || s.holdMs >= HOLD_MS)) return resolve(s, 'tackled', ctx.now);
    if (s.crossed && !inDefHalf(raider.x)) return resolve(s, s.touched.length ? 'success' : 'empty', ctx.now);
    if (!s.crossed && elapsed > CROSS_LIMIT_MS) return resolve(s, 'empty', ctx.now);
    if (elapsed > s.cfg.breathSeconds * 1000) return resolve(s, 'breath', ctx.now);
    return s;
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    for (const t of [0, 1] as const) {
      if (s.teams[t].every((p) => s.left.includes(p))) {
        s.phase = 'done';
        s.deadline = null;
        s.message = 'A team left the match';
        return s;
      }
    }
    if (s.raider === playerId && s.phase === 'raid') return resolve(s, 'empty', ctx.now);
    return s;
  },

  view(s) {
    // Round positions to keep snapshots small.
    const players = Object.fromEntries(Object.entries(s.players).map(([k, p]) => [k, { ...p, x: Math.round(p.x), y: Math.round(p.y) }]));
    return { ...s, players, court: KABADDI, breathLeftMs: s.phase === 'raid' ? Math.max(0, s.cfg.breathSeconds * 1000 - (s.lastTick - s.raidStart)) : null };
  },

  activePlayers(s) {
    if (s.phase !== 'raid') return [];
    const def = (1 - s.attacking) as 0 | 1;
    return [s.raider!, ...s.teams[def].filter((p) => !s.players[p]!.out && !s.left.includes(p))];
  },

  outcome(s) {
    if (s.phase !== 'done') return null;
    const [a, b] = s.points;
    const scores = Object.fromEntries([...s.teams[0].map((p) => [p, a]), ...s.teams[1].map((p) => [p, b])]);
    if (s.teams[0].every((p) => s.left.includes(p))) return { winners: s.teams[1], draw: false, scores, summary: 'Opponents left the court' };
    if (s.teams[1].every((p) => s.left.includes(p))) return { winners: s.teams[0], draw: false, scores, summary: 'Opponents left the court' };
    if (a === b) return { winners: [], draw: true, scores, summary: `Drawn at ${a}–${b}` };
    const w = a > b ? 0 : 1;
    return { winners: s.teams[w], draw: false, scores, summary: `${w === 0 ? 'Left' : 'Right'} team wins ${Math.max(a, b)}–${Math.min(a, b)}` };
  },
};

function startRaid(s: KabaddiState, now: number): KabaddiState {
  if (s.raidNo[0] >= s.cfg.raidsEach && s.raidNo[1] >= s.cfg.raidsEach) {
    s.phase = 'done';
    s.deadline = null;
    return s;
  }
  // If people left and everyone still on a team is benched, they all come back: a side can always play.
  for (const t of [0, 1] as const) {
    const here = s.teams[t].filter((p) => !s.left.includes(p));
    if (here.every((p) => s.players[p]!.out)) {
      for (const p of here) s.players[p]!.out = false;
      s.benchOrder[t] = [];
    }
  }
  s.raider = pickRaider(s);
  if (!s.raider) {
    s.attacking = (1 - s.attacking) as 0 | 1;
    s.raider = pickRaider(s);
  }
  s.touched = [];
  s.holdMs = 0;
  s.crossed = false;
  lineUp(s);
  s.phase = 'ready';
  s.phaseEnds = now + READY_MS;
  s.deadline = now + TICK_MS;
  return s;
}

function revive(s: KabaddiState, team: 0 | 1, n: number) {
  s.benchOrder[team] = s.benchOrder[team].filter((p) => !s.left.includes(p));
  for (let i = 0; i < n; i++) {
    const id = s.benchOrder[team].shift();
    if (id) s.players[id]!.out = false;
  }
}

function outPlayer(s: KabaddiState, id: string) {
  const p = s.players[id]!;
  if (p.out) return;
  p.out = true;
  s.benchOrder[p.team].push(id);
}

function resolve(s: KabaddiState, how: 'success' | 'tackled' | 'breath' | 'empty', now: number): KabaddiState {
  const atk = s.attacking;
  const def = (1 - atk) as 0 | 1;
  const raiderName = s.names[s.raider!] ?? 'Raider';
  if (how === 'success') {
    for (const id of s.touched) outPlayer(s, id);
    s.points[atk] += s.touched.length;
    revive(s, atk, s.touched.length);
    s.message = `${raiderName} touched ${s.touched.length} and made it back! +${s.touched.length}`;
    // Lona: entire defence out.
    if (s.teams[def].filter((p) => !s.left.includes(p)).every((p) => s.players[p]!.out)) {
      s.points[atk] += 2;
      for (const p of s.teams[def]) s.players[p]!.out = false;
      s.benchOrder[def] = [];
      s.message += ' Lona! +2';
    }
  } else if (how === 'tackled' || how === 'breath') {
    outPlayer(s, s.raider!);
    s.points[def] += 1;
    revive(s, def, 1);
    s.message = how === 'tackled' ? `${raiderName} was caught! Defence +1` : `${raiderName} ran out of breath! Defence +1`;
    // Lona the other way: the raiding side has nobody left.
    if (s.teams[atk].filter((p) => !s.left.includes(p)).every((p) => s.players[p]!.out)) {
      s.points[def] += 2;
      for (const p of s.teams[atk]) s.players[p]!.out = false;
      s.benchOrder[atk] = [];
      s.message += ' Lona! +2';
    }
  } else {
    s.message = `Empty raid by ${raiderName}`;
  }
  s.raidNo[atk] += 1;
  s.attacking = def;
  s.phase = 'result';
  s.phaseEnds = now + RESULT_MS;
  s.deadline = now + TICK_MS;
  return s;
}
