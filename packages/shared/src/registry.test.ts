import { describe, expect, it } from 'vitest';
import { GAME_MODULES } from './registry.js';
import { GameError, seededRng } from './engine.js';
import { P, makeCtx } from './games/test-helpers.js';

/** Random (mostly invalid) payloads thrown at every game to prove it fails safe. */
function randomAction(rng: ReturnType<typeof seededRng>): unknown {
  const pool: unknown[] = [
    { type: 'place', cell: rng.int(-2, 60), letter: rng.pick(['S', 'O', 'X']) },
    { type: 'line', o: rng.pick(['h', 'v']), r: rng.int(0, 9), c: rng.int(0, 9) },
    { type: 'throw', n: rng.int(-1, 7), hand: rng.pick(['rock', 'paper', 'scissors', 'gun']) },
    { type: 'call', call: rng.pick(['odd', 'even']) },
    { type: 'choose', choice: rng.pick(['bat', 'bowl']) },
    { type: 'submit', answers: ['Apple', 'Bob'] },
    { type: 'guess', text: 'elephant' },
    { type: 'word', word: rng.pick(['apple', 'zzz', '']) },
    { type: 'start' },
    { type: 'done-review' },
    null,
    'garbage',
    { type: 'place', cell: 1e9 },
    { __proto__: { type: 'place' } },
  ];
  return rng.pick(pool);
}

describe('game registry contract', () => {
  for (const [id, mod] of Object.entries(GAME_MODULES)) {
    it(`${id}: defaults parse, views serialize, fuzzed actions never corrupt state`, () => {
      expect(mod.meta.id).toBe(id);
      const cfg = mod.parseConfig(mod.defaultConfig);
      const players = P(Math.max(mod.meta.minPlayers, Math.min(4, mod.meta.maxPlayers)));
      const ctx = makeCtx(42, { hostId: 'p1', services: { isWord: () => true } });
      let state = mod.init(players, cfg, ctx);
      const rng = seededRng(99);
      for (let i = 0; i < 400; i++) {
        const before = JSON.stringify(state);
        const player = rng.pick(players).id;
        try {
          const action = mod.parseAction(randomAction(rng));
          state = mod.apply(state, player, action, ctx);
        } catch (e) {
          expect(e).toBeInstanceOf(GameError);
          expect(JSON.stringify(state)).toBe(before); // rejected actions never mutate
        }
        if (i % 7 === 0) {
          const dl = mod.deadline(state);
          if (dl !== null && mod.tick) state = mod.tick(state, ctx.advance(Math.max(0, dl - ctx.now) + 1));
        }
        for (const viewer of [null, ...players.map((p) => p.id)]) JSON.stringify(mod.view(state, viewer));
        expect(Array.isArray(mod.activePlayers(state))).toBe(true);
      }
      // Drive to completion purely through timers to prove no game can stall forever.
      let guard = 0;
      while (!mod.outcome(state) && guard++ < 20000) {
        const dl = mod.deadline(state);
        if (dl === null) break;
        state = mod.tick!(state, ctx.advance(Math.max(0, dl - ctx.now) + 1));
      }
      const out = mod.outcome(state);
      expect(out, `${id} should finish via timers`).not.toBeNull();
      expect(out!.draw || out!.winners.length > 0).toBe(true);
    });
  }
});
