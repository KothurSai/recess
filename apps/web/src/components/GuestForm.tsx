import { useState } from 'react';
import clsx from 'clsx';
import { AVATARS } from '@recess/shared';
import { useAuthActions } from '@/stores/auth';
import { Avatar, Button, Field, Input } from './ui';

export function AvatarPicker({ value, onChange }: { value: string; onChange(v: string): void }) {
  return (
    <div role="radiogroup" aria-label="Avatar" className="grid grid-cols-8 gap-2">
      {AVATARS.map((a) => (
        <button key={a} type="button" role="radio" aria-checked={value === a} aria-label={a} onClick={() => onChange(a)} className={clsx('rounded-full transition', value === a ? 'scale-110' : 'opacity-70 hover:opacity-100')}>
          <Avatar avatar={a} size={38} ring={value === a} />
        </button>
      ))}
    </div>
  );
}

/** Quick no-account entry: pick a name and avatar, play immediately. */
export function GuestForm({ cta = 'Play as guest', onDone }: { cta?: string; onDone?(): void }) {
  const { guest } = useAuthActions();
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<string>(AVATARS[Math.floor(Math.random() * AVATARS.length)]!);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await guest(name.trim(), avatar);
          onDone?.();
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field label="What should we call you?" error={error}>
        {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={24} required placeholder="Your name" autoComplete="nickname" />}
      </Field>
      <AvatarPicker value={avatar} onChange={setAvatar} />
      <Button type="submit" size="lg" variant="highlight" className="w-full" loading={busy} disabled={!name.trim()}>
        {cta}
      </Button>
    </form>
  );
}
