import { lazy, useState, type ComponentType } from 'react';
import { DEFAULT_NPAT_CATEGORIES, SUGGESTED_NPAT_CATEGORIES } from '@recess/shared';
import { SETTINGS, type Field } from './settings';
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
  'trump-cards': lazy(() => import('./TrumpBoard')),
} as Record<string, ComponentType<BoardProps<never>>>;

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
