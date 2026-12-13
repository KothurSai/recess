import { lazy, useState, type ComponentType } from 'react';
import { CHARADES_PACKS, DEFAULT_NPAT_CATEGORIES, SUGGESTED_NPAT_CATEGORIES } from '@recess/shared';
import { Segmented, Toggle } from '@/components/ui';
import type { BoardProps } from './common';

/** Boards are lazy so each game's UI is its own chunk, fetched only when that game is played. */
export const BOARDS: Record<string, ComponentType<BoardProps<never>>> = {
  'hand-cricket': lazy(() => import('./HandCricketBoard')),
  'name-place-animal-thing': lazy(() => import('./NpatBoard')),
  'tic-tac-toe': lazy(() => import('./TicTacToeBoard')),
  'dots-and-boxes': lazy(() => import('./DotsBoard')),
  sos: lazy(() => import('./SosBoard')),
  'rock-paper-scissors': lazy(() => import('./RpsBoard')),
  'dumb-charades': lazy(() => import('./CharadesBoard')),
  'word-chain': lazy(() => import('./WordChainBoard')),
} as Record<string, ComponentType<BoardProps<never>>>;

type Field =
  | { key: string; label: string; kind: 'choice'; options: { value: string | number; label: string }[] }
  | { key: string; label: string; kind: 'toggle'; hint?: string }
  | { key: string; label: string; kind: 'categories' };

const n = (...vals: number[]) => vals.map((v) => ({ value: v, label: String(v) }));
const secs = (...vals: number[]) => vals.map((v) => ({ value: v, label: v === 0 ? 'Off' : `${v}s` }));

export const SETTINGS: Record<string, Field[]> = {
  'hand-cricket': [
    { key: 'overs', label: 'Overs per innings', kind: 'choice', options: [...n(1, 2, 3, 5), { value: 0, label: 'Unlimited' }] },
    { key: 'wicketsPerPlayer', label: 'Wickets per batter', kind: 'choice', options: n(1, 2, 3) },
    { key: 'pickSeconds', label: 'Time per throw', kind: 'choice', options: secs(5, 10, 15) },
  ],
  'name-place-animal-thing': [
    { key: 'rounds', label: 'Rounds', kind: 'choice', options: n(1, 3, 5, 7) },
    { key: 'roundSeconds', label: 'Time to write', kind: 'choice', options: secs(45, 60, 90, 120) },
    { key: 'stopEnabled', label: 'Allow STOP!', kind: 'toggle', hint: 'First full sheet gives everyone else 10 seconds' },
    { key: 'includeHardLetters', label: 'Include Q, V, X, Y, Z', kind: 'toggle' },
    { key: 'categories', label: 'Categories', kind: 'categories' },
  ],
  'tic-tac-toe': [
    { key: 'size', label: 'Board size', kind: 'choice', options: [3, 4, 5, 6, 7].map((v) => ({ value: v, label: `${v}×${v}` })) },
    { key: 'winLength', label: 'In a row to win', kind: 'choice', options: n(3, 4, 5) },
    { key: 'turnSeconds', label: 'Move timer', kind: 'choice', options: secs(0, 15, 30, 60) },
  ],
  'dots-and-boxes': [
    { key: 'rows', label: 'Rows', kind: 'choice', options: n(3, 4, 5, 6, 8) },
    { key: 'cols', label: 'Columns', kind: 'choice', options: n(3, 4, 5, 6, 8) },
    { key: 'turnSeconds', label: 'Move timer', kind: 'choice', options: secs(0, 15, 30, 60) },
  ],
  sos: [
    { key: 'size', label: 'Board size', kind: 'choice', options: [4, 5, 6, 8, 10].map((v) => ({ value: v, label: `${v}×${v}` })) },
    { key: 'turnSeconds', label: 'Move timer', kind: 'choice', options: secs(0, 15, 30, 60) },
  ],
  'rock-paper-scissors': [
    { key: 'bestOf', label: 'Match length', kind: 'choice', options: [3, 5, 7].map((v) => ({ value: v, label: `Best of ${v}` })) },
    { key: 'pickSeconds', label: 'Time per throw', kind: 'choice', options: secs(5, 10, 20) },
  ],
  'dumb-charades': [
    { key: 'pack', label: 'Prompts', kind: 'choice', options: [{ value: 'mixed', label: 'Mixed' }, ...Object.entries(CHARADES_PACKS).map(([k, v]) => ({ value: k, label: v.label }))] },
    { key: 'mode', label: 'Mode', kind: 'choice', options: [{ value: 'auto', label: 'Auto' }, { value: 'teams', label: 'Teams (4+)' }, { value: 'solo', label: 'Everyone guesses' }] },
    { key: 'turnSeconds', label: 'Acting time', kind: 'choice', options: secs(45, 75, 120) },
    { key: 'turnsPerPlayer', label: 'Turns each', kind: 'choice', options: n(1, 2, 3) },
    { key: 'skipsPerTurn', label: 'Skips per turn', kind: 'choice', options: n(0, 1, 2, 3) },
  ],
  'word-chain': [
    { key: 'difficulty', label: 'Difficulty', kind: 'choice', options: [{ value: 'easy', label: 'Easy (3+ letters)' }, { value: 'medium', label: 'Medium (4+)' }, { value: 'hard', label: 'Hard (5+)' }] },
    { key: 'lives', label: 'Lives', kind: 'choice', options: n(1, 2, 3) },
  ],
};

export function SettingsForm({ gameId, config, editable, onChange }: { gameId: string; config: Record<string, unknown>; editable: boolean; onChange(c: Record<string, unknown>): void }) {
  const fields = SETTINGS[gameId] ?? [];
  const set = (k: string, v: unknown) => onChange({ ...config, [k]: v });
  return (
    <div className="space-y-4">
      {fields.map((f) => (
        <div key={f.key}>
          {f.kind === 'choice' && (
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-ink-2">{f.label}</p>
              {editable ? (
                <Segmented label={f.label} value={config[f.key] as string | number} options={f.options} onChange={(v) => set(f.key, v)} />
              ) : (
                <p className="font-semibold">{f.options.find((o) => o.value === config[f.key])?.label ?? String(config[f.key])}</p>
              )}
            </div>
          )}
          {f.kind === 'toggle' &&
            (editable ? (
              <Toggle label={f.label} hint={f.hint} checked={!!config[f.key]} onChange={(v) => set(f.key, v)} />
            ) : (
              <p>
                <span className="text-sm font-semibold text-ink-2">{f.label}: </span>
                <span className="font-semibold">{config[f.key] ? 'On' : 'Off'}</span>
              </p>
            ))}
          {f.kind === 'categories' && <Categories value={(config.categories as string[]) ?? DEFAULT_NPAT_CATEGORIES} editable={editable} onChange={(v) => set('categories', v)} />}
        </div>
      ))}
    </div>
  );
}

function Categories({ value, editable, onChange }: { value: string[]; editable: boolean; onChange(v: string[]): void }) {
  const [draft, setDraft] = useState('');
  const add = (c: string) => {
    const t = c.trim().slice(0, 20);
    if (t && value.length < 8 && !value.some((v) => v.toLowerCase() === t.toLowerCase())) onChange([...value, t]);
    setDraft('');
  };
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-ink-2">Categories ({value.length}/8)</p>
      <div className="flex flex-wrap gap-1.5">
        {value.map((c) => (
          <span key={c} className="inline-flex items-center gap-1 rounded-full border-2 border-ink/70 bg-paper-2 px-3 py-1 text-sm font-semibold">
            {c}
            {editable && value.length > 2 && (
              <button onClick={() => onChange(value.filter((v) => v !== c))} aria-label={`Remove ${c}`} className="-mr-1 px-1 text-ink-3 hover:text-bad">
                ✕
              </button>
            )}
          </span>
        ))}
      </div>
      {editable && value.length < 8 && (
        <>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add(draft);
            }}
          >
            <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={20} placeholder="Add your own category" className="h-9 flex-1 rounded-lg border-2 border-rule bg-paper-2 px-3 text-sm" aria-label="New category" />
            <button className="rounded-lg bg-ink px-3 text-sm font-semibold text-paper">Add</button>
          </form>
          <div className="flex flex-wrap gap-1">
            {SUGGESTED_NPAT_CATEGORIES.filter((s) => !value.includes(s)).map((s) => (
              <button key={s} onClick={() => add(s)} className="rounded-full px-2.5 py-0.5 text-sm text-ink-2 hover:bg-ink/5">
                + {s}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
