/** Test helper: plays a whole game between bots on a virtual clock. Not used by the app. */
import { GameError, seededRng, type AnyGameModule, type GameOutcome } from '../engine.js';
import { BOT_BRAINS } from './index.js';
import { consult, fire, newSeat, type BotPast } from './driver.js';
import type { BotWords } from './types.js';

export interface SimResult { outcome: GameOutcome | null; seconds: number; acts: number; refused: string[]; autos: number; state: unknown }

export function simulateGame(mod: AnyGameModule, skills: number[], seed: number, words?: BotWords, cfg: Record<string, unknown> = {}, maxSeconds = 7200, leaveAt: Record<string, number> = {}, past?: BotPast[]): SimResult {
  const rng = seededRng(seed);
  const start = 1_000_000;
  let now = start;
  const seats = skills.map((s, i) => newSeat(`p${i}`, s));
  const ctx = () => ({ rng, now, hostId: 'p0', services: { isWord: words?.isWord ?? (() => true) } });
  let state = mod.init(seats.map((s) => ({ id: s.id, name: s.id, bot: true })), mod.parseConfig({ ...mod.defaultConfig, ...cfg }), ctx());
  const brain = BOT_BRAINS[mod.meta.id]!;
  const refused: string[] = [];
  let acts = 0;
  let autos = 0;
  const all = () => seats.forEach((s, i) => consult(s, brain, mod.view(state, s.id), now, rng, words, past?.[i]));
  all();
  const gone = new Set<string>();
  while (!mod.outcome(state) && now - start < maxSeconds * 1000) {
    for (const [id, at] of Object.entries(leaveAt))
      if (!gone.has(id) && now - start >= at * 1000) {
        gone.add(id);
        seats.splice(seats.findIndex((x) => x.id === id), 1);
        state = mod.removePlayer!(state, id, ctx());
        all();
      }
    if (mod.outcome(state)) break;
    const dl = mod.deadline(state);
    const next = seats.filter((s) => s.due !== null).sort((a, b) => a.due! - b.due!)[0];
    if (dl === null && !next) break;
    if (next && (dl === null || next.due! <= dl)) {
      now = Math.max(now, next.due!);
      const was = next.action;
      fire(next, (a) => {
        try {
          state = mod.apply(state, next.id, mod.parseAction(a), ctx());
          acts++;
          return true;
        } catch (e) {
          if (!(e instanceof GameError)) throw e;
          refused.push(`${JSON.stringify(was).slice(0, 80)} → ${e.message}`);
          return false;
        }
      });
    } else {
      now = Math.max(now, dl!) + 15;
      state = mod.tick!(state, ctx());
      autos++;
    }
    all();
  }
  return { outcome: mod.outcome(state), seconds: (now - start) / 1000, acts, refused, autos, state };
}
