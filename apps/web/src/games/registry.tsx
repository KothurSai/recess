import { lazy, useState, type ComponentType } from 'react';
import { CHARADES_PACKS, DEFAULT_NPAT_CATEGORIES, HANGMAN_CATEGORIES, SUGGESTED_NPAT_CATEGORIES, TRUTH_OR_DARE_PACKS, WYR_PACKS } from '@recess/shared';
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
  'snake-and-ladder': lazy(() => import('./SnakeLadderBoard')),
  'memory-cards': lazy(() => import('./MemoryBoard')),
  hangman: lazy(() => import('./HangmanBoard')),
  'would-you-rather': lazy(() => import('./WyrBoard')),
  'twenty-questions': lazy(() => import('./TwentyQBoard')),
  tambola: lazy(() => import('./TambolaBoard')),
  ludo: lazy(() => import('./LudoBoard')),
  'paper-football': lazy(() => import('./PaperFootballBoard')),
  'chinese-whispers': lazy(() => import('./WhispersBoard')),
  'truth-or-dare': lazy(() => import('./TruthOrDareBoard')),
  antakshari: lazy(() => import('./AntakshariBoard')),
  'guess-the-drawing': lazy(() => import('./DrawingBoard')),
  carrom: lazy(() => import('./CarromBoard')),
  goli: lazy(() => import('./GoliBoard')),
  stapoo: lazy(() => import('./StapooBoard')),
  kabaddi: lazy(() => import('./KabaddiBoard')),
  'kho-kho': lazy(() => import('./KhoKhoBoard')),
  lagori: lazy(() => import('./LagoriBoard')),
  'connect-four': lazy(() => import('./ConnectFourBoard')),
  'type-racer': lazy(() => import('./TypeRacerBoard')),
  'typing-test': lazy(() => import('./TypingTestBoard')),
  'wordle-race': lazy(() => import('./WordleBoard')),
  'sequence-memory': lazy(() => import('./SequenceBoard')),
} as Record<string, ComponentType<BoardProps<never>>>;

type Field =
  | { key: string; label: string; kind: 'choice'; options: { value: string | number; label: string }[] }
  | { key: string; label: string; kind: 'toggle'; hint?: string }
  | { key: string; label: string; kind: 'categories' }
  | { key: string; label: string; kind: 'lines'; hint?: string; max: number; pairs?: boolean };

const n = (...vals: number[]) => vals.map((v) => ({ value: v, label: String(v) }));
const opts = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
const packs = (p: Record<string, { label: string }>) => Object.entries(p).map(([value, v]) => ({ value, label: v.label }));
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
  'snake-and-ladder': [
    { key: 'board', label: 'Board', kind: 'choice', options: opts({ classic: 'Classic', random: 'Random snakes & ladders' }) },
    { key: 'exactFinish', label: 'Exact roll to finish', kind: 'toggle', hint: 'Overshoot 100 and you bounce back' },
    { key: 'sixRollsAgain', label: 'Six rolls again', kind: 'toggle' },
    { key: 'turnSeconds', label: 'Roll timer', kind: 'choice', options: secs(0, 10, 15, 30) },
  ],
  'memory-cards': [
    { key: 'pairs', label: 'Pairs', kind: 'choice', options: [8, 12, 18].map((v) => ({ value: v, label: `${v} pairs` })) },
    { key: 'turnSeconds', label: 'Turn timer', kind: 'choice', options: secs(0, 10, 20, 30) },
  ],
  hangman: [
    { key: 'mode', label: 'Who picks the word', kind: 'choice', options: opts({ setter: 'Players take turns', server: 'Random words' }) },
    { key: 'category', label: 'Category', kind: 'choice', options: [{ value: 'mixed', label: 'Mixed' }, ...packs(HANGMAN_CATEGORIES)] },
    { key: 'difficulty', label: 'Lives', kind: 'choice', options: opts({ easy: 'Easy (8)', medium: 'Medium (6)', hard: 'Hard (5)' }) },
    { key: 'rounds', label: 'Rounds (random words)', kind: 'choice', options: n(1, 3, 5) },
    { key: 'turnSeconds', label: 'Turn timer', kind: 'choice', options: secs(0, 15, 20, 30) },
  ],
  'would-you-rather': [
    { key: 'pack', label: 'Questions', kind: 'choice', options: [{ value: 'mixed', label: 'Mixed' }, ...packs(WYR_PACKS), { value: 'custom', label: 'Only mine' }] },
    { key: 'rounds', label: 'Rounds', kind: 'choice', options: n(3, 6, 10, 15) },
    { key: 'voteSeconds', label: 'Vote timer', kind: 'choice', options: secs(15, 25, 45) },
    { key: 'custom', label: 'Your own questions', kind: 'lines', pairs: true, max: 20, hint: 'One per line: option A | option B' },
  ],
  'twenty-questions': [
    { key: 'questions', label: 'Questions allowed', kind: 'choice', options: n(10, 20, 30) },
    { key: 'turnSeconds', label: 'Turn timer', kind: 'choice', options: secs(30, 45, 60, 90) },
  ],
  tambola: [
    { key: 'callSeconds', label: 'Time between numbers', kind: 'choice', options: secs(3, 5, 8, 12) },
    { key: 'ticketsPerPlayer', label: 'Tickets each', kind: 'choice', options: n(1, 2, 3) },
  ],
  ludo: [{ key: 'turnSeconds', label: 'Turn timer', kind: 'choice', options: secs(0, 15, 20, 30) }],
  'paper-football': [
    { key: 'width', label: 'Pitch width', kind: 'choice', options: n(6, 8, 10) },
    { key: 'height', label: 'Pitch length', kind: 'choice', options: n(8, 10, 12) },
    { key: 'goalsToWin', label: 'Goals to win', kind: 'choice', options: n(1, 2, 3) },
    { key: 'turnSeconds', label: 'Move timer', kind: 'choice', options: secs(0, 15, 30, 60) },
  ],
  'chinese-whispers': [
    { key: 'peekSeconds', label: 'Time to memorise', kind: 'choice', options: secs(4, 6, 10) },
    { key: 'writeSeconds', label: 'Time to write', kind: 'choice', options: secs(20, 40, 60) },
    { key: 'voteSeconds', label: 'Time to vote', kind: 'choice', options: secs(20, 40, 60) },
  ],
  'truth-or-dare': [
    { key: 'pack', label: 'Prompts', kind: 'choice', options: packs(TRUTH_OR_DARE_PACKS) },
    { key: 'turnsEach', label: 'Turns each', kind: 'choice', options: n(1, 2, 3, 5) },
    { key: 'skipsEach', label: 'Skips each', kind: 'choice', options: n(0, 1, 2, 3) },
    { key: 'performSeconds', label: 'Time to answer / perform', kind: 'choice', options: secs(60, 90, 120) },
    { key: 'customTruths', label: 'Your own truths', kind: 'lines', max: 30, hint: 'One per line' },
    { key: 'customDares', label: 'Your own dares', kind: 'lines', max: 30, hint: 'One per line' },
  ],
  antakshari: [
    { key: 'turnsPerTeam', label: 'Songs per team', kind: 'choice', options: n(3, 6, 10, 15) },
    { key: 'turnSeconds', label: 'Time to sing', kind: 'choice', options: secs(20, 40, 60) },
  ],
  'guess-the-drawing': [
    { key: 'rounds', label: 'Rounds', kind: 'choice', options: n(1, 2, 3, 4, 5) },
    { key: 'drawSeconds', label: 'Drawing time', kind: 'choice', options: secs(45, 80, 120, 180) },
    { key: 'difficulty', label: 'Words', kind: 'choice', options: opts({ easy: 'Easy', medium: 'Medium', hard: 'Hard', mixed: 'Mixed' }) },
    { key: 'wordChoices', label: 'Word choices', kind: 'choice', options: n(1, 2, 3, 4, 5) },
    { key: 'hints', label: 'Letter hints', kind: 'choice', options: [{ value: 0, label: 'None' }, ...n(1, 2, 3, 4)] },
    { key: 'customWords', label: 'Your own words', kind: 'lines', max: 300, hint: 'One per line (2–30 letters)' },
    { key: 'customOnly', label: 'Only use my words', kind: 'toggle', hint: 'Needs at least 5 custom words' },
  ],
  'connect-four': [
    { key: 'size', label: 'Board', kind: 'choice', options: opts({ classic: '7 × 6', large: '8 × 7', huge: '9 × 7' }) },
    { key: 'turnSeconds', label: 'Move timer', kind: 'choice', options: secs(0, 10, 20, 30) },
  ],
  'type-racer': [
    { key: 'maxSeconds', label: 'Time limit', kind: 'choice', options: secs(60, 150, 300) },
  ],
  'typing-test': [
    { key: 'seconds', label: 'Test length', kind: 'choice', options: secs(15, 30, 60, 120) },
  ],
  'wordle-race': [
    { key: 'rounds', label: 'Words', kind: 'choice', options: n(1, 3, 5, 7) },
    { key: 'roundSeconds', label: 'Time per word', kind: 'choice', options: secs(90, 150, 240) },
  ],
  'sequence-memory': [
    { key: 'grid', label: 'Grid', kind: 'choice', options: [{ value: 3, label: '3 × 3' }, { value: 4, label: '4 × 4' }] },
    { key: 'lives', label: 'Lives', kind: 'choice', options: n(1, 2, 3) },
    { key: 'speed', label: 'Speed', kind: 'choice', options: opts({ relaxed: 'Relaxed', normal: 'Normal', fast: 'Fast' }) },
  ],
  carrom: [{ key: 'turnSeconds', label: 'Shot timer', kind: 'choice', options: secs(15, 30, 45) }],
  goli: [
    { key: 'marbles', label: 'Marbles in the ring', kind: 'choice', options: n(9, 13, 17) },
    { key: 'shotsEach', label: 'Shots each', kind: 'choice', options: n(8, 12, 20) },
    { key: 'turnSeconds', label: 'Shot timer', kind: 'choice', options: secs(15, 25, 40) },
  ],
  stapoo: [
    { key: 'turnsEach', label: 'Turns each', kind: 'choice', options: n(8, 14, 20) },
    { key: 'hopSeconds', label: 'Time per hop', kind: 'choice', options: secs(2, 4, 6) },
    { key: 'wobble', label: 'Throw wobble', kind: 'choice', options: opts({ low: 'Steady hands', normal: 'Normal', high: 'Windy day' }) },
  ],
  kabaddi: [
    { key: 'raidsEach', label: 'Raids per team', kind: 'choice', options: n(2, 3, 5, 8) },
    { key: 'breathSeconds', label: 'Breath (raid time)', kind: 'choice', options: secs(15, 20, 30) },
  ],
  'kho-kho': [
    { key: 'inningsSeconds', label: 'Innings length', kind: 'choice', options: secs(45, 60, 90, 120) },
    { key: 'inningsEach', label: 'Innings per team', kind: 'choice', options: n(1, 2) },
  ],
  lagori: [
    { key: 'roundsEach', label: 'Rounds per team', kind: 'choice', options: n(1, 2, 3) },
    { key: 'rebuildSeconds', label: 'Time to rebuild', kind: 'choice', options: secs(45, 60, 90) },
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
          {f.kind === 'lines' && <Lines field={f} value={(config[f.key] as unknown[]) ?? []} editable={editable} onChange={(v) => set(f.key, v)} />}
          {f.kind === 'categories' && <Categories value={(config.categories as string[]) ?? DEFAULT_NPAT_CATEGORIES} editable={editable} onChange={(v) => set('categories', v)} />}
        </div>
      ))}
    </div>
  );
}

/** Free-text list (one per line), or "A | B" pairs. Saved when the box loses focus. */
function Lines({ field, value, editable, onChange }: { field: Extract<Field, { kind: 'lines' }>; value: unknown[]; editable: boolean; onChange(v: unknown[]): void }) {
  const toText = (v: unknown[]) => v.map((x) => (Array.isArray(x) ? x.join(' | ') : String(x))).join('\n');
  const [draft, setDraft] = useState(toText(value));
  const parse = (t: string) => {
    const lines = t.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, field.max);
    if (!field.pairs) return lines.map((l) => l.slice(0, 120));
    return lines
      .map((l) => l.split('|').map((x) => x.trim().slice(0, 120)))
      .filter((p) => p.length === 2 && p[0] && p[1]);
  };
  if (!editable) {
    return value.length ? (
      <p className="text-sm"><span className="font-semibold text-ink-2">{field.label}:</span> {value.length} added</p>
    ) : null;
  }
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold text-ink-2">{field.label}</span>
      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => onChange(parse(draft))}
        rows={3}
        placeholder={field.pairs ? 'Fly like a bird | Breathe underwater' : 'One per line'}
        className="w-full rounded-xl border-2 border-rule bg-paper-2 p-3 text-sm"
      />
      {field.hint && <span className="block text-xs text-ink-3">{field.hint} · {parse(draft).length}/{field.max}</span>}
    </label>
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
