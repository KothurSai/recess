import { getGame, listGameMeta, type GameMeta } from '@recess/shared';
import { SETTINGS } from '@/games/settings';

export interface Spin { game: GameMeta; config: Record<string, unknown>; rules: { label: string; value: string }[] }

/** Games that suit a group: not the ones that only exist for private rooms with prompts people should choose to play. */
export const gamesFor = (players: number) => listGameMeta().filter((g) => g.minPlayers <= players && g.maxPlayers >= players && !g.privateOnly);

/** A rule only counts if the game keeps it: four in a row, say, means nothing on a 3×3 board. */
function keeps(gameId: string, key: string, value: unknown): boolean {
  try {
    return (getGame(gameId)!.parseConfig({ [key]: value }) as Record<string, unknown>)[key] === value;
  } catch {
    return false; // needs something else set too, like custom words
  }
}

/** A random game with one random house rule, picked only from what the lobby itself offers. */
export function spin(players: number, not?: string, rnd: () => number = Math.random): Spin {
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)]!;
  const all = gamesFor(players);
  const game = pick(all.length > 1 ? all.filter((g) => g.id !== not) : all);
  // Timers and prompt packs aren't much of a surprise; leave those at their usual setting.
  const fields = (SETTINGS[game.id] ?? []).filter((f) => (f.kind === 'choice' && !/Seconds$|^pack$|^category$/.test(f.key)) || (f.kind === 'toggle' && keeps(game.id, f.key, true) && keeps(game.id, f.key, false)));
  const chosen = fields.length ? [pick(fields)] : [];
  const config: Record<string, unknown> = {};
  const rules: Spin['rules'] = [];
  for (const f of chosen) {
    if (f.kind === 'choice') {
      const o = pick(f.options.filter((x) => keeps(game.id, f.key, x.value)));
      config[f.key] = o.value;
      rules.push({ label: f.label, value: o.label });
    } else if (f.kind === 'toggle') {
      config[f.key] = rnd() < 0.5;
      rules.push({ label: f.label, value: config[f.key] ? 'On' : 'Off' });
    }
  }
  return { game, config, rules };
}
