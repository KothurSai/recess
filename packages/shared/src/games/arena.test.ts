import { describe, expect, it } from 'vitest';
import { kabaddi, KABADDI, type KabaddiState } from './kabaddi.js';
import { khoKho, KHO, SQUARES, type KhoKhoState } from './khokho.js';
import { lagori, LAGORI, type LagoriState } from './lagori.js';
import { P, start } from './test-helpers.js';
import type { AnyGameModule, GameContext } from '../engine.js';

/** Advance a real-time game by `ms` in 66 ms ticks. */
function run<S>(mod: AnyGameModule, s: S, ctx: GameContext & { advance(ms: number): GameContext }, ms: number, each?: (s: S) => S): S {
  for (let t = 0; t < ms; t += 66) {
    ctx.advance(66);
    s = mod.tick!(s, ctx) as S;
    if (each) s = each(s);
  }
  return s;
}

const two = () => P(2).map((p, i) => ({ ...p, team: i }));

describe('Kabaddi', () => {
  it('a raider who touches a defender and returns scores and puts them out', () => {
    let { state, ctx } = start(kabaddi, two(), { raidsEach: 3, breathSeconds: 20 });
    state = run(kabaddi, state, ctx, 2100) as KabaddiState;
    expect(state.phase).toBe('raid');
    const raider = state.raider!;
    const def = state.teams[(1 - state.attacking) as 0 | 1][0]!;
    const dir = state.attacking === 0 ? 1 : -1;
    // Defender stands still; raider runs at them, touches, then turns back.
    state = kabaddi.apply(state, raider, { type: 'input', dx: dir, dy: Math.sign(state.players[def]!.y - state.players[raider]!.y) * 0.4 }, ctx);
    let touched = false;
    state = run(kabaddi, state, ctx, 3000, (s) => {
      if (!touched && s.touched.length) {
        touched = true;
        return kabaddi.apply(s, raider, { type: 'input', dx: -dir, dy: 0 }, ctx);
      }
      return s;
    }) as KabaddiState;
    expect(touched).toBe(true);
    expect(state.points[state.players[raider]!.team]).toBe(1 + 2); // the touch, plus lona (whole defence out)
    expect(state.phase === 'result' || state.phase === 'ready').toBe(true);
  });

  it('a raider held in the defenders’ half is tackled', () => {
    let { state, ctx } = start(kabaddi, two(), { raidsEach: 3 });
    state = run(kabaddi, state, ctx, 2100) as KabaddiState;
    const raider = state.raider!;
    const def = state.teams[(1 - state.attacking) as 0 | 1][0]!;
    const dir = state.attacking === 0 ? 1 : -1;
    state = kabaddi.apply(state, raider, { type: 'input', dx: dir, dy: 0 }, ctx);
    state = kabaddi.apply(state, def, { type: 'input', dx: -dir, dy: 0 }, ctx);
    // Defender lines up with the raider so they meet head-on and stay in contact.
    state = { ...state, players: { ...state.players, [def]: { ...state.players[def]!, y: state.players[raider]!.y } } };
    state = run(kabaddi, state, ctx, 2500) as KabaddiState;
    expect(state.message).toMatch(/caught/);
    expect(state.points[state.players[def]!.team]).toBeGreaterThanOrEqual(1);
  });

  it('defenders cannot leave their half; an idle raid is empty', () => {
    let { state, ctx } = start(kabaddi, two(), { raidsEach: 2 });
    state = run(kabaddi, state, ctx, 2100) as KabaddiState;
    const def = state.teams[(1 - state.attacking) as 0 | 1][0]!;
    const toward = state.attacking === 0 ? -1 : 1;
    state = kabaddi.apply(state, def, { type: 'input', dx: toward, dy: 0 }, ctx);
    state = run(kabaddi, state, ctx, 3000) as KabaddiState;
    const x = state.players[def]!.x;
    expect(state.attacking === 0 ? x >= KABADDI.mid : x <= KABADDI.mid).toBe(true);
  });
});

describe('Kho Kho', () => {
  it('the chaser cannot cross the lane mid-court and cannot reverse', () => {
    let { state, ctx } = start(khoKho, two());
    state = run(khoKho, state, ctx, 2100) as KhoKhoState;
    const c = state.chaser.controller;
    state = { ...state, chaser: { ...state.chaser, x: 400, y: KHO.lane - 40, dirX: 1 } };
    state = khoKho.apply(state, c, { type: 'input', dx: 0, dy: 1 }, ctx);
    state = run(khoKho, state, ctx, 1000) as KhoKhoState;
    expect(state.chaser.y).toBeLessThan(KHO.lane);
    state = khoKho.apply(state, c, { type: 'input', dx: -1, dy: 0 }, ctx);
    const x0 = state.chaser.x;
    state = run(khoKho, state, ctx, 500) as KhoKhoState;
    expect(state.chaser.x).toBe(x0);
  });

  it('Kho next to a square switches sides and frees the direction', () => {
    let { state, ctx } = start(khoKho, two());
    state = run(khoKho, state, ctx, 2100) as KhoKhoState;
    const c = state.chaser.controller;
    expect(() => khoKho.apply(state, c, { type: 'kho' }, ctx)).toThrow(/next to/);
    const [sx] = SQUARES[3]!;
    state = { ...state, chaser: { ...state.chaser, x: sx, y: KHO.lane - 30, dirX: 1, dy: 1 } };
    state = khoKho.apply(state, c, { type: 'kho' }, ctx);
    expect(state.chaser.y).toBeGreaterThan(KHO.lane);
    expect(state.chaser.dirX).toBe(0);
    expect(() => khoKho.apply(state, c, { type: 'kho' }, ctx)).toThrow(/Too soon/);
  });

  it('touching a runner tags them and the innings ends when all are out', () => {
    let { state, ctx } = start(khoKho, two(), { inningsEach: 1 });
    state = run(khoKho, state, ctx, 2100) as KhoKhoState;
    const runner = Object.values(state.runners)[0]!;
    state = { ...state, chaser: { ...state.chaser, x: runner.x - 20, y: runner.y } };
    state = run(khoKho, state, ctx, 132) as KhoKhoState;
    expect(state.runners[runner.id]!.out).toBe(true);
    expect(state.tags[state.chasing]).toBe(1);
    expect(state.phase).toBe('result');
  });
});

describe('Lagori', () => {
  it('a hit scatters the pile; stones must be restacked biggest first; the ball puts hitters out', () => {
    let { state, ctx } = start(lagori, two(), { roundsEach: 1 });
    const t = state.movers[state.thrower]!;
    let tries = 0;
    while (state.phase === 'aim' && tries++ < 3) {
      state = lagori.apply(state, state.thrower, { type: 'throw', angle: Math.atan2(LAGORI.cy - t.y, LAGORI.cx - t.x), power: 0.9 }, ctx) as LagoriState;
    }
    expect(state.phase).toBe('scatter');
    expect(state.stones.every((s) => !s.placed)).toBe(true);
    state = run(lagori, state, ctx, 3000) as LagoriState;
    expect(state.phase).toBe('rebuild');
    const hitter = Object.values(state.movers).find((m) => m.team === state.hitting)!;
    // Standing on stone #3 doesn't pick it up — stone #0 is needed first.
    const s3 = state.stones[3]!;
    state = { ...state, movers: { ...state.movers, [hitter.id]: { ...hitter, x: s3.x, y: s3.y } } };
    state = run(lagori, state, ctx, 132) as LagoriState;
    expect(state.movers[hitter.id]!.carrying).toBeNull();
    const s0 = state.stones[0]!;
    state = { ...state, movers: { ...state.movers, [hitter.id]: { ...state.movers[hitter.id]!, x: s0.x, y: s0.y } } };
    state = run(lagori, state, ctx, 132) as LagoriState;
    expect(state.movers[hitter.id]!.carrying).toBe(0);
    // Carry it to the pile.
    state = { ...state, movers: { ...state.movers, [hitter.id]: { ...state.movers[hitter.id]!, x: LAGORI.cx + 10, y: LAGORI.cy } } };
    state = run(lagori, state, ctx, 132) as LagoriState;
    expect(state.stacked).toBe(1);
    // A seeker picks up the ball and throws it at the hitter.
    const seeker = Object.values(state.movers).find((m) => m.team !== state.hitting)!;
    const h = state.movers[hitter.id]!;
    state = { ...state, ball: { ...state.ball, x: h.x + 150, y: h.y, vx: 0, vy: 0, holder: null }, movers: { ...state.movers, [seeker.id]: { ...seeker, x: h.x + 150, y: h.y } } };
    state = run(lagori, state, ctx, 132) as LagoriState;
    expect(state.ball.holder).toBe(seeker.id);
    expect(() => lagori.apply(state, hitter.id, { type: 'throw', angle: 0 }, ctx)).toThrow(/don’t have the ball/);
    state = lagori.apply(state, seeker.id, { type: 'throw', angle: Math.PI }, ctx) as LagoriState;
    state = run(lagori, state, ctx, 600) as LagoriState;
    expect(state.movers[hitter.id]!.out).toBe(true);
    expect(state.phase).toBe('result'); // the only hitter is out
  });

  it('three misses give the seekers 2 points', () => {
    let { state, ctx } = start(lagori, two());
    for (let i = 0; i < 3; i++) state = lagori.apply(state, state.thrower, { type: 'throw', angle: Math.PI, power: 0.5 }, ctx) as LagoriState;
    expect(state.phase).toBe('result');
    expect(state.points[(1 - state.hitting) as 0 | 1]).toBe(2);
  });
});

describe('Kho Kho tie-break', () => {
  it('level on tags goes to the faster chase; equal times stay a draw', () => {
    const { state } = start(khoKho, P(2));
    const level = { ...state, phase: 'done' as const, tags: [1, 1] as [number, number] };
    const o = khoKho.outcome({ ...level, chaseMs: [9000, 6500] })!;
    expect(o.winners).toEqual(state.teams[1]);
    expect(o.summary).toContain('2.5s faster');
    expect(khoKho.outcome({ ...level, chaseMs: [9000, 9000] })!.draw).toBe(true);
  });
});
