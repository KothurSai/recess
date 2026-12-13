import { seededRng, type AnyGameModule, type GameContext, type PlayerRef } from '../engine.js';

export const P = (n: number): PlayerRef[] => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `Player ${i + 1}` }));

export function makeCtx(seed = 1, extra: Partial<GameContext> = {}): GameContext & { advance(ms: number): GameContext } {
  const rng = seededRng(seed);
  const ctx = {
    rng,
    now: 1_000_000,
    ...extra,
    advance(ms: number) {
      ctx.now += ms;
      return ctx;
    },
  };
  return ctx;
}

/** Init with config defaults merged with overrides. */
export function start<M extends AnyGameModule>(mod: M, players: PlayerRef[], cfg: Record<string, unknown> = {}, seed = 1, extra: Partial<GameContext> = {}) {
  const ctx = makeCtx(seed, extra);
  const config = mod.parseConfig({ ...mod.defaultConfig, ...cfg });
  return { ctx, state: mod.init(players, config, ctx) as ReturnType<M['init']> };
}
