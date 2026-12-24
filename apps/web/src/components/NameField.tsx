import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { Field, Input } from './ui';

interface Check { available: boolean; reason: 'taken' | 'invalid' | null; suggestions: string[] }

/** A name input that checks, as you type, that nobody else is using the name. */
export function NameField({ label, hint, value, onChange, kind = 'display', current, required, error, placeholder, autoComplete }: {
  label: string;
  hint?: string;
  value: string;
  onChange(v: string): void;
  kind?: 'display' | 'username';
  /** Your existing name, which is always fine to keep. */
  current?: string;
  required?: boolean;
  error?: string | null;
  placeholder?: string;
  autoComplete?: string;
}) {
  const [check, setCheck] = useState<(Check & { for: string }) | null>(null);
  const v = value.trim();
  useEffect(() => {
    if (!v || v === current || (kind === 'username' && v.length < 3)) return setCheck(null);
    const ac = new AbortController();
    const t = setTimeout(() => {
      api<Check>(`/api/names/check?kind=${kind}&name=${encodeURIComponent(v)}`, { signal: ac.signal })
        .then((r) => setCheck({ ...r, for: v }))
        .catch(() => undefined); // the server checks again on submit
    }, 350);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [v, kind, current]);
  const c = check?.for === v ? check : null;
  return (
    <div>
      <Field label={label} hint={hint} error={error}>
        {(id) => (
          <div className="relative">
            <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} maxLength={kind === 'username' ? 20 : 24} required={required} placeholder={placeholder} autoComplete={autoComplete} pattern={kind === 'username' ? '[A-Za-z0-9_]{3,20}' : undefined} invalid={c?.reason === 'taken'} className="pr-24" />
            {c && c.reason !== 'invalid' && (
              <span className={clsx('absolute inset-y-0 right-3.5 grid place-items-center text-sm font-bold', c.available ? 'text-good' : 'text-bad')} role="status">
                {c.available ? 'Free' : 'Taken'}
              </span>
            )}
          </div>
        )}
      </Field>
      {c?.reason === 'taken' && c.suggestions.length > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-ink-2">
          Try
          {c.suggestions.map((s) => (
            <button key={s} type="button" onClick={() => onChange(s)} className="rounded-full border-2 border-rule bg-paper-2 px-2.5 py-0.5 font-semibold hover:border-ink">
              {s}
            </button>
          ))}
        </p>
      )}
    </div>
  );
}
