import { SHOT_INTRO_MS, shotVelocity, simulate, type Disc } from '../physics.js';
import { BASELINES, CARROM_TABLE, strikerSpot, type CarromState } from '../games/carrom.js';
import { GOLI_TABLE, RING, type GoliState } from '../games/goli.js';
import { BOX_W, ROW_DEPTH, STAPOO_ROWS, THROW_OFFSET, boxCentre, type StapooState } from '../games/stapoo.js';
import { KABADDI, type KabaddiState } from '../games/kabaddi.js';
import { KHO, SQUARES, type KhoKhoState } from '../games/khokho.js';
import { LAGORI, type LagoriState } from '../games/lagori.js';
import type { Rng } from '../engine.js';
import { chance, noise, think, type BotBrain, type BotPlan } from './types.js';

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** Is the straight path a→b clear of other discs for something of radius r? */
function clear(a: { x: number; y: number }, b: { x: number; y: number }, r: number, discs: Disc[], ignore: string[]) {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
  return discs.every((d) => {
    if (d.out || ignore.includes(d.id)) return true;
    const t = Math.max(0, Math.min(1, ((d.x - a.x) * (b.x - a.x) + (d.y - a.y) * (b.y - a.y)) / l2));
    return Math.hypot(d.x - (a.x + t * (b.x - a.x)), d.y - (a.y + t * (b.y - a.y))) > d.r + r - 2;
  });
}

// ── Carrom: ghost-ball aiming, then the best few shots tried in the simulator ──
const STRIKER_R = 24;
export const carromBot: BotBrain = {
  key: (v: CarromState, id) => (!v.winner && !v.abandoned && v.seats[v.turn]!.player === id ? `s${v.shotNo}` : null),
  plan({ view, skill, rng }) {
    const s = view as CarromState;
    const seat = s.seats[s.turn]!;
    const live = s.discs.filter((d) => !d.out);
    const letter = seat.colour === 'white' ? 'W' : 'B';
    const mine = live.filter((d) => d.id[0] === letter);
    const targets = [...mine, ...(s.queenCoveredBy || s.queenPending !== null ? [] : live.filter((d) => d.id === 'Q'))];
    const spots = Array.from({ length: 13 }, (_, i) => i / 12)
      .map((pos) => ({ pos, x: strikerSpot(s.turn, pos)[0], y: strikerSpot(s.turn, pos)[1] }))
      .filter((p) => live.every((d) => Math.hypot(d.x - p.x, d.y - p.y) > d.r + STRIKER_R + 2));
    const shots: { pos: number; angle: number; power: number; s: number }[] = [];
    for (const t of targets)
      for (const pocket of CARROM_TABLE.pockets) {
        const toPocket = Math.hypot(pocket.x - t.x, pocket.y - t.y);
        const ux = (pocket.x - t.x) / toPocket;
        const uy = (pocket.y - t.y) / toPocket;
        const ghost = { x: t.x - ux * (t.r + STRIKER_R), y: t.y - uy * (t.r + STRIKER_R) };
        const lane = clear(t, pocket, t.r, live, [t.id]);
        for (const p of spots) {
          const run = dist(p, ghost);
          const cut = ((ghost.x - p.x) * ux + (ghost.y - p.y) * uy) / (run || 1);
          if (cut < 0.25) continue;
          const path = clear(p, ghost, STRIKER_R, live, [t.id]);
          const power = Math.min(1, Math.max(0.16, (Math.sqrt(2 * CARROM_TABLE.friction * (run + (toPocket * 1.9) / cut ** 2)) / 2600) * 1.25));
          shots.push({ pos: p.pos, angle: Math.atan2(ghost.y - p.y, ghost.x - p.x), power, s: cut * 3 - (run + toPocket) / 700 + (lane ? 2 : 0) + (path ? 2.5 : 0) + (t.id === 'Q' ? 0.3 : 0) });
        }
      }
    shots.sort((a, b) => b.s - a.s);
    let shot = shots[0];
    const tries = Math.round(skill * 5);
    let top = -Infinity;
    for (const c of shots.filter((_, i) => i % 2 === 0).slice(0, tries)) {
      const [x, y] = strikerSpot(s.turn, c.pos);
      const res = simulate([...live, { id: 'S', x, y, ...shotVelocity(c.angle, c.power, 2600), r: STRIKER_R, m: 2.2 }], CARROM_TABLE, 'S');
      const value = res.pocketed.reduce((n, id) => n + (id === 'S' ? -4 : id === 'Q' ? 2 : id[0] === letter ? 2 : -1.5), 0) + c.s * 0.05;
      if (value > top) {
        top = value;
        shot = c;
      }
    }
    if (!shot) {
      const p = spots[0] ? rng.pick(spots) : { pos: rng.next(), x: 500, y: BASELINES[s.turn]![0][1] };
      const t = targets.length ? rng.pick(targets) : { x: 500, y: 500 };
      shot = { pos: p.pos, angle: Math.atan2(t.y - p.y, t.x - p.x), power: 0.5, s: 0 };
    }
    const err = 0.002 + (1 - skill) * 0.055;
    const wait = s.last ? s.last.durationMs + SHOT_INTRO_MS : 0;
    return { action: { type: 'strike', pos: shot.pos, angle: shot.angle + noise(rng) * err, power: Math.min(1, Math.max(0.08, shot.power * (1 + noise(rng) * (1 - skill) * 0.25))) }, delay: wait + think(rng, 1700) };
  },
};

// ── Goli ─────────────────────────────────────────────────────────────────────
export const goliBot: BotBrain = {
  key: (v: GoliState, id) => (!v.finished && v.players[v.turn] === id ? `s${Object.values(v.shots).reduce((a, b) => a + b, 0)}` : null),
  plan({ view, skill, rng }) {
    const s = view as GoliState;
    const live = s.marbles.filter((m) => !m.out);
    const options: { from: number; angle: number; power: number }[] = [];
    for (let i = 0; i < 14; i++) {
      const t = rng.pick(live);
      // Line up so the marble is pushed towards the nearest edge.
      const out = Math.atan2(t.y - RING.y, t.x - RING.x);
      const from = Math.hypot(t.x - RING.x, t.y - RING.y) < 30 ? rng.next() * Math.PI * 2 : out + Math.PI + noise(rng) * 0.8;
      const a = Math.atan2(Math.sin(from), Math.cos(from));
      const at = s.shooterAt ? { x: s.shooterAt[0], y: s.shooterAt[1] } : { x: RING.x + Math.cos(a) * (RING.r + 15), y: RING.y + Math.sin(a) * (RING.r + 15) };
      if (live.some((m) => dist(m, at) < m.r + 16)) continue;
      options.push({ from: a, angle: Math.atan2(t.y - at.y, t.x - at.x), power: 0.6 + rng.next() * 0.4 });
    }
    let best = options[0] ?? { from: rng.next() * 6 - 3, angle: rng.next() * 6 - 3, power: 0.7 };
    let top = -1;
    for (const o of options.slice(0, 1 + Math.round(skill * 5))) {
      const x = s.shooterAt?.[0] ?? RING.x + Math.cos(o.from) * (RING.r + 15);
      const y = s.shooterAt?.[1] ?? RING.y + Math.sin(o.from) * (RING.r + 15);
      const res = simulate([...live, { id: 'shooter', x, y, ...shotVelocity(o.angle, o.power, 1700), r: 15, m: 1.5 }], GOLI_TABLE, 'shooter');
      const n = res.discs.filter((d) => d.id !== 'shooter' && Math.hypot(d.x - RING.x, d.y - RING.y) > RING.r + d.r).length;
      if (n > top) {
        top = n;
        best = o;
      }
    }
    return { action: { type: 'shoot', from: best.from, angle: best.angle + noise(rng) * (0.004 + (1 - skill) * 0.06), power: best.power }, delay: (s.last ? s.last.durationMs + SHOT_INTRO_MS : 0) + think(rng, 1500) };
  },
};

// ── Stapoo ───────────────────────────────────────────────────────────────────
export const stapooBot: BotBrain = {
  key: (v: StapooState, id) => (v.phase !== 'done' && v.players[v.turn] === id ? `${v.phase}:${v.levels[id]}:${v.turnsTaken[id]}:${v.hopIndex}` : null),
  plan({ view, id, skill, rng }) {
    const s = view as StapooState;
    if (s.phase === 'throw') {
      const [x, y] = boxCentre(s.levels[id]!);
      const wild = (1 - skill) * 0.055;
      const power = (y + THROW_OFFSET) / (STAPOO_ROWS.length * ROW_DEPTH + 40) + noise(rng) * wild;
      return { action: { type: 'throw', power: Math.min(1, Math.max(0, power)), aim: Math.max(-1, Math.min(1, x / BOX_W + noise(rng) * wild * 3)) }, delay: think(rng, 1700) };
    }
    const row = chance(rng, (1 - skill) * 0.03) ? rng.int(0, STAPOO_ROWS.length - 1) : s.path[s.hopIndex]!;
    return { action: { type: 'hop', row }, delay: think(rng, 420 + (1 - skill) * 350) };
  },
};

// ── Real-time games ──────────────────────────────────────────────────────────
/** Reaction time between steering decisions. */
const react = (skill: number, rng: Rng) => Math.round(130 + (1 - skill) * 260 + rng.next() * 60);

/** Steer, skipping the message when the direction hasn't really changed. */
function steer(mem: Record<string, unknown>, held: { dx: number; dy: number }, dx: number, dy: number, skill: number, rng: Rng): BotPlan {
  const l = Math.hypot(dx, dy);
  let [x, y] = l > 0.01 ? [dx / l, dy / l] : [0, 0];
  // Weaker players run less precisely.
  if (l > 0.01) {
    const a = Math.atan2(y, x) + noise(rng) * (1 - skill) * 0.6;
    [x, y] = [Math.cos(a), Math.sin(a)];
  }
  const delay = react(skill, rng);
  if (Math.hypot(held.dx - x, held.dy - y) < 0.12) return { action: null, delay };
  return { action: { type: 'input', dx: Math.round(x * 100) / 100, dy: Math.round(y * 100) / 100 }, delay };
}

export const kabaddiBot: BotBrain = {
  key: (v: KabaddiState, id) => (v.phase === 'raid' && !v.players[id]?.out ? `raid${v.raidNo.join('-')}:${v.attacking}` : null),
  plan({ view, id, skill, rng, mem }) {
    const s = view as KabaddiState & { breathLeftMs: number | null };
    const me = s.players[id]!;
    const def = (1 - s.attacking) as 0 | 1;
    const raider = s.players[s.raider!]!;
    const home = s.attacking === 0 ? -1 : 1; // x direction back to the raider's own half
    const foes = s.teams[def].filter((p) => !s.players[p]!.out && !s.left.includes(p)).map((p) => s.players[p]!);
    if (s.raider === id) {
      const depth = Math.abs(me.x - KABADDI.mid);
      const need = (depth / KABADDI.raider) * 1000 + 900 + (1 - skill) * 1500;
      const swarm = foes.filter((f) => dist(f, me) < 75).length;
      const goHome = s.touched.length > 0 || (s.breathLeftMs ?? 0) < need || (foes.length > 1 && swarm >= 2);
      if (goHome && s.crossed) {
        // Slip away from anyone in the path.
        const near = foes.slice().sort((a, b) => dist(a, me) - dist(b, me))[0];
        const dodge = near && dist(near, me) < 110 ? Math.sign(me.y - near.y || 1) * 0.7 : 0;
        return steer(mem, me, home, dodge, skill, rng);
      }
      const target = foes.slice().sort((a, b) => dist(a, me) - dist(b, me))[0] ?? { x: KABADDI.mid - home * 200, y: me.y };
      // Feint: come in at a wobble so it isn't a straight line.
      const wob = Math.sin((s.breathLeftMs ?? 0) / 420) * 0.5;
      return steer(mem, me, target.x - me.x, target.y - me.y + wob * 120, skill, rng);
    }
    if (me.team !== def) return { action: null, delay: 600 };
    const inHalf = def === 0 ? raider.x < KABADDI.mid : raider.x > KABADDI.mid;
    const back = def === 0 ? -1 : 1;
    if (!inHalf) return steer(mem, me, KABADDI.mid + back * 230 - me.x, (raider.y - me.y) * 0.4, skill, rng);
    const d = dist(me, raider);
    const touched = s.touched.includes(id) || s.touched.length > 0;
    const support = foes.filter((f) => f !== me && dist(f, raider) < 130).length;
    const chase = touched || support > 0 || (d < 120 && skill > 0.5 && (s.breathLeftMs ?? 0) < 9000);
    if (chase) {
      // Cut off the way home rather than running at where they were.
      const lead = touched ? home * 55 : 0;
      return steer(mem, me, raider.x + lead - me.x, raider.y - me.y, skill, rng);
    }
    if (d > 210) return steer(mem, me, 0, raider.y - me.y, skill, rng);
    const wallY = me.y < 80 ? 1 : me.y > KABADDI.h - 80 ? -1 : 0;
    return steer(mem, me, me.x - raider.x + back * 40, me.y - raider.y + wallY * 160, skill, rng);
  },
};

export const khoKhoBot: BotBrain = {
  key: (v: KhoKhoState, id) => (v.phase === 'play' && (v.chaser.controller === id || (v.runners[id] && !v.runners[id]!.out)) ? `i${v.innings}:${v.chaser.controller === id ? 'c' : 'r'}` : null),
  plan({ view, id, skill, rng, mem }) {
    const s = view as KhoKhoState;
    const c = s.chaser;
    if (c.controller === id) {
      const runners = Object.values(s.runners).filter((r) => !r.out);
      const t = runners.sort((a, b) => dist(a, c) - dist(b, c))[0];
      if (!t) return null;
      const side = Math.sign(c.y - KHO.lane) || 1;
      const tSide = Math.sign(t.y - KHO.lane) || 1;
      const behind = c.dirX !== 0 && Math.sign(t.x - c.x) === -c.dirX && Math.abs(t.x - c.x) > 30;
      const nearSquare = SQUARES.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < 36);
      if ((side !== tSide || behind) && nearSquare && s.lastTick - c.lastKho > 800 && chance(rng, 0.35 + skill * 0.6)) {
        // The new chaser rises on the side being pushed towards.
        const want = side !== tSide ? tSide : side;
        if (Math.sign(c.dy) !== want) return { action: { type: 'input', dx: 0, dy: want }, delay: 60 };
        return { action: { type: 'kho' }, delay: 70 + (1 - skill) * 250 };
      }
      if (side !== tSide || behind) {
        const go = c.dirX || Math.sign(t.x - c.x) || 1;
        return steer(mem, c, go, (KHO.lane + side * 26 - c.y) / 60, skill, rng);
      }
      return steer(mem, c, t.x - c.x, t.y - c.y, skill, rng);
    }
    const me = s.runners[id]!;
    // Look a moment ahead in eight directions and run to the safest spot.
    let best = { s: -Infinity, dx: 0, dy: 0 };
    const cSide = Math.sign(c.y - KHO.lane) || 1;
    for (let k = 0; k < 9; k++) {
      const a = (k * Math.PI) / 4;
      const [dx, dy] = k === 8 ? [0, 0] : [Math.cos(a), Math.sin(a)];
      const x = Math.min(KHO.w - 40, Math.max(40, me.x + dx * 110));
      const y = Math.min(KHO.h - 40, Math.max(40, me.y + dy * 110));
      const other = Math.sign(y - KHO.lane) !== cSide;
      const isBehind = c.dirX !== 0 && Math.sign(x - c.x) === -c.dirX;
      const score = Math.min(400, Math.hypot(x - c.x, y - c.y)) + (other ? 90 : 0) + (isBehind ? 70 : 0) - (Math.min(x, KHO.w - x) < 70 ? 50 : 0);
      if (score > best.s) best = { s: score, dx, dy };
    }
    return steer(mem, me, best.dx, best.dy, skill, rng);
  },
};

export const lagoriBot: BotBrain = {
  key(v: LagoriState, id) {
    if (v.phase === 'aim') return v.thrower === id ? `aim${v.round}:${v.attemptsLeft}` : null;
    return v.phase === 'rebuild' && v.movers[id] && !v.movers[id]!.out ? `run${v.round}` : null;
  },
  plan({ view, id, skill, rng, mem }) {
    const s = view as LagoriState;
    const me = s.movers[id]!;
    if (s.phase === 'aim') return { action: { type: 'throw', angle: Math.atan2(LAGORI.cy - me.y, LAGORI.cx - me.x) + noise(rng) * (1 - skill) * 0.13, power: 0.8 }, delay: think(rng, 1900) };
    const foes = Object.values(s.movers).filter((m) => m.team !== me.team && !m.out);
    if (me.team === s.hitting) {
      const need = s.stones[s.stacked];
      const goal = me.carrying !== null ? { x: LAGORI.cx, y: LAGORI.cy } : need && !Object.values(s.movers).some((m) => m.carrying === need.i) ? need : { x: LAGORI.cx - 150, y: LAGORI.cy + 120 };
      let dx = goal.x - me.x;
      let dy = goal.y - me.y;
      const l = Math.hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      const holder = s.ball.holder ? s.movers[s.ball.holder] : undefined;
      if (holder) {
        const d = dist(holder, me);
        const fear = d < 150 ? (150 - d) / 65 : d < 300 ? 0.3 : 0;
        dx += ((me.x - holder.x) / (d || 1)) * fear;
        dy += ((me.y - holder.y) / (d || 1)) * fear;
      }
      return steer(mem, me, dx, dy, skill, rng);
    }
    if (s.ball.holder === id) {
      const t = foes.sort((a, b) => dist(a, me) - dist(b, me))[0];
      if (!t) return null;
      const d = dist(t, me);
      if (d < 330 && chance(rng, 0.2 + skill * 0.5)) {
        const lead = (d / LAGORI.ballSpeed) * skill;
        const angle = Math.atan2(t.y + t.dy * LAGORI.hitter * lead - me.y, t.x + t.dx * LAGORI.hitter * lead - me.x) + noise(rng) * (0.05 + (1 - skill) * 0.35);
        return { action: { type: 'throw', angle }, delay: react(skill, rng) + 150 };
      }
      return steer(mem, me, t.x - me.x, t.y - me.y, skill, rng);
    }
    if (s.ball.holder) {
      const c = { x: LAGORI.cx + 80, y: LAGORI.cy };
      return steer(mem, me, c.x - me.x, c.y - me.y, skill, rng);
    }
    return steer(mem, me, s.ball.x - me.x, s.ball.y - me.y, skill, rng);
  },
};
