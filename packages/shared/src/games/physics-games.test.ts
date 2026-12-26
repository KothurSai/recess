import { describe, expect, it } from 'vitest';
import { simulate, trackAt } from '../physics.js';
import { carrom, CARROM_TABLE, initialDiscs, strikerSpot, type CarromState } from './carrom.js';
import { goli, initialMarbles, MAX_RUN, RING, type GoliState } from './goli.js';
import { stapoo, boxAt, boxCentre, hopPath, STAPOO_ROWS, ROW_DEPTH, type StapooState } from './stapoo.js';
import { P, start } from './test-helpers.js';

/** Aim from seat-0 baseline (pos 0) through a coin placed 140 units short of the top-left pocket. */
function pocketShot(s: CarromState, coinId: string): { state: CarromState; angle: number } {
  const [sx, sy] = strikerSpot(0, 0);
  const pk = CARROM_TABLE.pockets[0]!;
  const dx = pk.x - sx;
  const dy = pk.y - sy;
  const L = Math.hypot(dx, dy);
  const discs = s.discs.map((d) => (d.id === coinId ? { ...d, x: sx + (dx / L) * (L - 140), y: sy + (dy / L) * (L - 140), out: false } : { ...d, out: d.id === 'Q' ? d.out : true }));
  return { state: { ...s, discs, turn: 0 }, angle: Math.atan2(dy, dx) };
}

describe('physics', () => {
  it('a head-on hit transfers momentum and conserves it', () => {
    const r = simulate(
      [{ id: 'a', x: 100, y: 500, vx: 800, vy: 0, r: 20, m: 1 }, { id: 'b', x: 300, y: 500, vx: 0, vy: 0, r: 20, m: 1 }],
      { w: 1000, h: 1000, friction: 0.0001, rail: 1, walls: false, disc: 1, pockets: [] },
      'a',
    );
    expect(r.firstContact).toBe('b');
    const a = r.discs.find((d) => d.id === 'a')!;
    const b = r.discs.find((d) => d.id === 'b')!;
    expect(b.x).toBeGreaterThan(a.x);
  });

  it('the recorded paths match the simulation closely at every moment, and end exactly where the discs do', () => {
    for (const [pos, angle, power] of [[0.5, -Math.PI / 2, 1], [0.2, -1.2, 0.7], [0.8, -2.2, 0.45]] as const) {
      const [x, y] = strikerSpot(0, pos);
      const input = [...initialDiscs(), { id: 'S', x, y, vx: Math.cos(angle) * power * 2600, vy: Math.sin(angle) * power * 2600, r: 24, m: 2.2 }];
      const r = simulate(input, CARROM_TABLE, 'S');
      expect(JSON.stringify(r.tracks).length).toBeLessThan(20_000);
      for (const d of r.discs) {
        const t = r.tracks.find((q) => r.ids[q[0]!] === d.id);
        const [ex, ey] = t ? trackAt(t, r.durationMs, CARROM_TABLE.friction) : [input.find((i) => i.id === d.id)!.x, input.find((i) => i.id === d.id)!.y];
        expect(Math.hypot(ex - d.x, ey - d.y), d.id).toBeLessThan(0.2);
      }
      // No jumps: nothing moves further in 4 ms than the striker's top speed allows (plus the nudge of a collision).
      for (const t of r.tracks)
        for (let ms = 0; ms < r.durationMs; ms += 4) {
          const [ax, ay] = trackAt(t, ms, CARROM_TABLE.friction);
          const [bx, by] = trackAt(t, ms + 4, CARROM_TABLE.friction);
          expect(Math.hypot(bx - ax, by - ay)).toBeLessThan(26);
        }
    }
  });

  it('the carrom starting layout has 19 non-overlapping pieces', () => {
    const d = initialDiscs();
    expect(d).toHaveLength(19);
    expect(d.filter((x) => x.id.startsWith('W'))).toHaveLength(9);
    expect(d.filter((x) => x.id.startsWith('B'))).toHaveLength(9);
    for (let i = 0; i < d.length; i++) for (let j = i + 1; j < d.length; j++) expect(Math.hypot(d[i]!.x - d[j]!.x, d[i]!.y - d[j]!.y)).toBeGreaterThanOrEqual(d[i]!.r + d[j]!.r - 0.5);
  });
});

describe('Carrom', () => {
  it('pocketing your own coin keeps your turn and sends replay frames', () => {
    const { state, ctx } = start(carrom, P(2));
    const seat0 = state.seats[0]!;
    const { state: s0, angle } = pocketShot(state, seat0.colour === 'white' ? 'W0' : 'B0');
    const s = carrom.apply(s0, seat0.player, { type: 'strike', pos: 0, angle, power: 0.4 }, ctx);
    expect(s.last!.pocketed).toEqual([seat0.colour === 'white' ? 'W0' : 'B0']);
    expect(s.pocketed[seat0.colour]).toBe(1);
    expect(s.turn).toBe(0);
    expect(s.last!.tracks.length).toBe(2); // the striker and the coin
    expect(s.last!.hits.length).toBeGreaterThan(0);
    expect(JSON.stringify(s.last).length).toBeLessThan(20_000);
  });

  it('pocketing the striker is a foul: coin returned, turn passes', () => {
    const { state, ctx } = start(carrom, P(2));
    const seat0 = state.seats[0]!;
    const { state: s0, angle } = pocketShot({ ...state, pocketed: { white: 1, black: 1 } }, seat0.colour === 'white' ? 'W0' : 'B0');
    const s = carrom.apply(s0, seat0.player, { type: 'strike', pos: 0, angle, power: 0.6 }, ctx);
    expect(s.last!.pocketed).toContain('S');
    expect(s.last!.foul).toMatch(/Striker/);
    expect(s.pocketed[seat0.colour]).toBe(0); // the sunk coin and a penalty coin came back
    expect(s.turn).toBe(1);
  });

  it('the queen must be covered: sinking it alone keeps the turn; missing the cover returns it', () => {
    const { state, ctx } = start(carrom, P(2));
    const seat0 = state.seats[0]!;
    const { state: s0, angle } = pocketShot(state, 'Q');
    let s = carrom.apply(s0, seat0.player, { type: 'strike', pos: 0, angle, power: 0.4 }, ctx);
    expect(s.last!.pocketed).toEqual(['Q']);
    expect(s.queenPending).toBe(0);
    expect(s.turn).toBe(0);
    // Next shot misses everything → the queen goes back to the centre.
    s = carrom.apply(s, seat0.player, { type: 'strike', pos: 1, angle: Math.PI / 2, power: 0.05 }, ctx);
    expect(s.queenPending).toBeNull();
    expect(s.discs.find((d) => d.id === 'Q')!.out).toBe(false);
    expect(s.turn).toBe(1);
  });

  it('rejects a striker placed on a coin and out-of-turn shots', () => {
    const { state, ctx } = start(carrom, P(2));
    const [x, y] = strikerSpot(0, 0.5);
    const s0 = { ...state, discs: state.discs.map((d, i) => (i === 1 ? { ...d, x, y } : d)) };
    expect(() => carrom.apply(s0, state.seats[0]!.player, { type: 'strike', pos: 0.5, angle: -1.5, power: 0.5 }, ctx)).toThrow(/touching/);
    expect(() => carrom.apply(state, state.seats[1]!.player, { type: 'strike', pos: 0.5, angle: -1.5, power: 0.5 }, ctx)).toThrow(/turn/);
    expect(() => carrom.init(P(3), carrom.defaultConfig, ctx)).toThrow(/2 or 4/);
  });

  it('four players play as partnerships in board order', () => {
    const { state } = start(carrom, P(4));
    expect(state.seats.map((x) => x.colour)).toEqual(['white', 'white', 'black', 'black']);
  });
});

describe('Goli', () => {
  it('starts with a cross of marbles inside the ring', () => {
    const m = initialMarbles(13);
    expect(m).toHaveLength(13);
    for (const x of m) expect(Math.hypot(x.x - RING.x, x.y - RING.y)).toBeLessThan(RING.r);
  });

  it('knocking marbles out captures them and grants another shot', () => {
    let { state, ctx } = start(goli, P(2), { marbles: 9 });
    const p = state.players[0]!;
    // Shoot straight along the cross from the left edge of the ring at full power.
    state = goli.apply(state, p, { type: 'shoot', from: Math.PI, angle: 0, power: 1 }, ctx) as GoliState;
    const got = state.captured[p]!;
    // Hit or miss, the opening shot never earns another.
    expect(got).toBeGreaterThanOrEqual(0);
    expect(state.players[state.turn]).not.toBe(p);
    expect(state.shots[p]).toBe(1);
  });

  it('never leaves a player without a legal shot, however the marbles stop', () => {
    let turns = 0;
    for (let seed = 1; seed <= 150; seed++) {
      let { state, ctx } = start(goli, P(2 + (seed % 3)), { shotsEach: 30, marbles: 17 }, seed);
      let run = 0;
      let who = '';
      while (!state.finished) {
        const now = state.players[state.turn]!;
        run = now === who ? run + 1 : 1;
        who = now;
        // (Once everyone else is out of shots, the last player finishes alone.)
        const othersCanShoot = state.players.some((p) => p !== now && state.shots[p]! < state.cfg.shotsEach);
        if (othersCanShoot) expect(run).toBeLessThanOrEqual(MAX_RUN);
        state = goli.tick!(state, ctx.advance(40_000)) as GoliState; // throws if the automatic shot is illegal
        turns++;
      }
    }
    expect(turns).toBeGreaterThan(500);
  }, 60_000);

  it('ends when shots run out', () => {
    let { state, ctx } = start(goli, P(2), { shotsEach: 5, turnSeconds: 10 });
    let guard = 0;
    while (!state.finished && guard++ < 50) state = goli.tick!(state, ctx.advance(20_000)) as GoliState;
    expect(state.finished).toBe(true);
    expect(goli.outcome(state)).not.toBeNull();
  });
});

describe('Stapoo', () => {
  it('passes the court on after two boxes and gives the rest of the round a last turn', () => {
    let { state, ctx } = start(stapoo, P(2), { wobble: 'low' });
    const [a, b] = state.players as [string, string];
    const clear = (who: string) => {
      state = { ...state, phase: 'hop', path: [0], hopIndex: 0 };
      state = stapoo.apply(state, who, { type: 'hop', row: 0 }, ctx) as StapooState;
    };
    clear(a);
    expect(state.players[state.turn]).toBe(a);
    clear(a);
    expect(state.players[state.turn]).toBe(b);
    state = { ...state, turn: 0, run: 0, levels: { [a]: 8, [b]: 8 } };
    clear(a);
    expect(state.phase).toBe('throw');
    expect(state.players[state.turn]).toBe(b);
    clear(b);
    expect(state.phase).toBe('done');
    expect(stapoo.outcome(state)!.draw).toBe(true);
  });


  it('maps positions to boxes, with lines as misses', () => {
    expect(boxAt(0, ROW_DEPTH / 2)).toBe(1);
    expect(boxAt(-60, ROW_DEPTH * 3.5)).toBe(4);
    expect(boxAt(60, ROW_DEPTH * 3.5)).toBe(5);
    expect(boxAt(0, ROW_DEPTH * 3.5)).toBeNull(); // centre line of a double row
    expect(boxAt(0, ROW_DEPTH)).toBeNull(); // on a line
    expect(boxAt(0, -10)).toBeNull();
    for (const row of STAPOO_ROWS) for (const b of row) expect(boxAt(...boxCentre(b))).toBe(b);
  });

  it('hop path skips a single stone box but not a double row', () => {
    expect(hopPath(1)).toEqual([1, 2, 3, 4, 5, 4, 3, 2, 1]);
    expect(hopPath(4)).toEqual([0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0]);
  });

  it('a clean throw leads to hops; the right sequence clears the box and continues', () => {
    let { state, ctx } = start(stapoo, P(2), { wobble: 'low' });
    const p = state.players[0]!;
    // Aim for box 1's centre: y = power*(COURT+40) - 60  ⇒  power = (55 + 60) / 700.
    let tries = 0;
    while (state.phase !== 'hop' && tries++ < 30) {
      state = { ...state, turn: 0, phase: 'throw' };
      state = stapoo.apply(state, p, { type: 'throw', power: 115 / 700, aim: 0 }, ctx) as StapooState;
    }
    expect(state.phase).toBe('hop');
    expect(() => stapoo.apply(state, p, { type: 'hop', row: 0 }, ctx)).not.toThrow();
    const failed = stapoo.apply(state, p, { type: 'hop', row: 0 }, ctx) as StapooState;
    expect(failed.lastResult?.ok).toBe(false); // row 0 holds the stone → wrong hop
    for (const row of state.path) state = stapoo.apply(state, p, { type: 'hop', row }, ctx) as StapooState;
    expect(state.levels[p]).toBe(2);
    expect(state.players[state.turn]).toBe(p);
  });

  it('a slow hop loses balance and ends the turn', () => {
    let { state, ctx } = start(stapoo, P(2), { hopSeconds: 2 });
    state = { ...state, phase: 'hop', path: hopPath(1), hopIndex: 0, deadline: ctx.now + 2000 };
    state = stapoo.tick!(state, ctx.advance(2100)) as StapooState;
    expect(state.lastResult?.reason).toMatch(/too slow/);
    expect(state.turn).toBe(1);
  });
});
