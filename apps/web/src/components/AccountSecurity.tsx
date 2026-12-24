import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Field, Input, Modal, Spinner } from './ui';
import { api, API_URL, type AuthUser } from '@/lib/api';
import { timeAgo } from '@/lib/queries';
import { disconnectSocket } from '@/lib/socket';
import { useAuthActions, useMe } from '@/stores/auth';
import { useUi } from '@/stores/ui';

interface Proof { password?: string; confirm?: string; code?: string }

/** Asks again who you are: password (or username, for Google-only accounts), plus a code when two-step sign-in is on. */
function ProofForm({ me, action, danger, onSubmit }: { me: AuthUser; action: string; danger?: boolean; onSubmit(p: Proof): Promise<void> }) {
  const [p, setP] = useState<Proof>({});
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
          await onSubmit(p);
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {!me.isGuest &&
        (me.hasPassword ? (
          <Field label="Your password">{(id) => <Input id={id} type="password" autoComplete="current-password" required value={p.password ?? ''} onChange={(e) => setP({ ...p, password: e.target.value })} />}</Field>
        ) : (
          <Field label={`Type your username, ${me.username}, to confirm`}>{(id) => <Input id={id} autoComplete="off" autoCapitalize="none" required value={p.confirm ?? ''} onChange={(e) => setP({ ...p, confirm: e.target.value })} />}</Field>
        ))}
      {me.twoStep && <Field label="Code from your app" hint="Or a recovery code.">{(id) => <Input id={id} autoComplete="one-time-code" required maxLength={20} value={p.code ?? ''} onChange={(e) => setP({ ...p, code: e.target.value })} />}</Field>}
      {error && <p className="text-sm text-bad" role="alert">{error}</p>}
      <div className="flex justify-end">
        <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={busy}>{action}</Button>
      </div>
    </form>
  );
}

const card = 'space-y-3 rounded-2xl border-2 border-rule p-4';

export function TwoStep({ me }: { me: AuthUser }) {
  const { data } = useQuery({ queryKey: ['providers'], queryFn: () => api<{ google: boolean; twoStep: boolean }>('/api/auth/providers'), staleTime: Infinity });
  const qc = useQueryClient();
  const toast = useUi((s) => s.toast);
  const [open, setOpen] = useState<'on' | 'off' | 'codes' | null>(null);
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  if (!data?.twoStep && !me.twoStep) return null;
  const close = () => {
    setOpen(null);
    setSetup(null);
    setCodes(null);
    void qc.invalidateQueries({ queryKey: ['me'] });
  };
  return (
    <div className={card}>
      <p className="font-semibold">Two-step sign-in is {me.twoStep ? 'on' : 'off'}</p>
      <p className="text-sm text-ink-2">{me.twoStep ? 'Signing in takes your password and a code from your authenticator app.' : 'Ask for a code from an authenticator app as well as your password, so a leaked password isn’t enough to get in.'}</p>
      <div className="flex flex-wrap gap-2">
        {me.twoStep ? (
          <>
            <Button size="sm" variant="secondary" onClick={() => setOpen('codes')}>New recovery codes</Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen('off')}>Turn off</Button>
          </>
        ) : (
          <Button size="sm" variant="secondary" onClick={() => setOpen('on')}>Turn on</Button>
        )}
      </div>
      <Modal open={!!open} onClose={close} title={codes ? 'Save your recovery codes' : open === 'off' ? 'Turn off two-step sign-in?' : open === 'codes' ? 'New recovery codes' : 'Turn on two-step sign-in'}>
        {codes ? (
          <RecoveryCodes codes={codes} onDone={close} />
        ) : setup ? (
          <Confirm setup={setup} onCodes={(c) => { setCodes(c); void qc.invalidateQueries({ queryKey: ['sessions'] }); }} />
        ) : open === 'on' ? (
          <ProofForm me={me} action="Continue" onSubmit={async (p) => setSetup(await api('/api/auth/two-step/start', { body: p }))} />
        ) : open === 'off' ? (
          <ProofForm me={me} action="Turn off" danger onSubmit={async (p) => { await api('/api/auth/two-step/disable', { body: p }); toast({ title: 'Two-step sign-in is off' }); close(); }} />
        ) : (
          <>
            <p className="mb-4 text-ink-2">Your old codes stop working as soon as you make new ones.</p>
            <ProofForm me={me} action="Make new codes" onSubmit={async (p) => setCodes((await api<{ recoveryCodes: string[] }>('/api/auth/two-step/recovery-codes', { body: p })).recoveryCodes)} />
          </>
        )}
      </Modal>
    </div>
  );
}

function Confirm({ setup, onCodes }: { setup: { secret: string; uri: string }; onCodes(c: string[]): void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  // Drawn in this browser: the secret goes to no one else.
  useEffect(() => {
    void import('qrcode-generator').then(({ default: make }) => {
      const q = make(0, 'M');
      q.addData(setup.uri);
      q.make();
      const n = q.getModuleCount();
      let d = '';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 2} ${r + 2}h1v1h-1z`;
      setQr(`${n + 4}|${d}`);
    });
  }, [setup.uri]);
  const [size, path] = qr?.split('|') ?? [];
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          onCodes((await api<{ recoveryCodes: string[] }>('/api/auth/two-step/enable', { body: { code } })).recoveryCodes);
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <p>Scan this with an authenticator app, such as Google Authenticator, Microsoft Authenticator or 1Password.</p>
      <div className="mx-auto size-52 rounded-xl border-2 border-rule bg-white p-1">
        {path ? <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code for your authenticator app" shapeRendering="crispEdges"><path d={path} fill="#000" /></svg> : <Spinner />}
      </div>
      <p className="text-sm text-ink-2">
        On this phone? <a href={setup.uri} className="font-semibold underline">Open your app</a>. Or type this key in: <span className="select-all break-all font-bold text-ink">{setup.secret.match(/.{1,4}/g)!.join(' ')}</span>
      </p>
      <Field label="Then enter the 6-digit code it shows" error={error}>
        {(id) => <Input id={id} inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} invalid={!!error} />}
      </Field>
      <div className="flex justify-end"><Button type="submit" disabled={code.length !== 6}>Turn on</Button></div>
    </form>
  );
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone(): void }) {
  const toast = useUi((s) => s.toast);
  return (
    <div className="space-y-4">
      <p>If you lose your phone, each of these signs you in once. We can’t show them again.</p>
      <ul className="grid grid-cols-2 gap-2 rounded-xl bg-paper-3 p-4 text-center font-display text-lg font-bold tracking-wider">{codes.map((c) => <li key={c} className="select-all">{c}</li>)}</ul>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => void navigator.clipboard.writeText(codes.join('\n')).then(() => toast({ title: 'Recovery codes copied', tone: 'good' }), () => toast({ title: 'Couldn’t copy. Write them down instead.', tone: 'bad' }))}>Copy</Button>
        <Button onClick={onDone}>I’ve saved them</Button>
      </div>
    </div>
  );
}

interface Device { id: string; device: string; createdAt: string; lastSeenAt: string; current: boolean }

export function Devices() {
  const qc = useQueryClient();
  const toast = useUi((s) => s.toast);
  const { data } = useQuery({ queryKey: ['sessions'], queryFn: () => api<{ sessions: Device[] }>('/api/auth/sessions').then((r) => r.sessions) });
  const end = async (id: string) => {
    try {
      const r = await api<{ ended: number }>(`/api/auth/sessions/${id}`, { method: 'DELETE' });
      toast({ title: `Signed out ${r.ended === 1 ? 'one device' : `${r.ended} devices`}`, tone: 'good' });
    } catch (e) {
      toast({ title: (e as Error).message, tone: 'bad' });
    }
    void qc.invalidateQueries({ queryKey: ['sessions'] });
  };
  if (!data) return null;
  return (
    <div className={card}>
      <p className="font-semibold">Where you’re signed in</p>
      <ul className="divide-y-2 divide-rule">
        {data.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-3 py-2">
            <span>
              <span className="block">{d.device}</span>
              <span className="block text-sm text-ink-3">{d.current ? 'This device' : `Last used ${timeAgo(d.lastSeenAt)}`}</span>
            </span>
            {!d.current && <Button size="sm" variant="ghost" onClick={() => void end(d.id)}>Sign out</Button>}
          </li>
        ))}
      </ul>
      {data.length > 1 && <Button size="sm" variant="secondary" onClick={() => void end('others')}>Sign out all other devices</Button>}
    </div>
  );
}

export function ExportData() {
  return <a href={`${API_URL}/api/me/export`} download className="inline-flex h-11 items-center rounded-xl border-2 border-ink/80 bg-paper-2 px-5 font-semibold hover:bg-paper-3">Download my data</a>;
}

export function DeleteAccount({ open, onClose }: { open: boolean; onClose(): void }) {
  const { data: me } = useMe();
  const { setUser } = useAuthActions();
  const qc = useQueryClient();
  const navigate = useNavigate();
  if (!me) return null;
  return (
    <Modal open={open} onClose={onClose} title="Delete your account?">
      <p className="mb-4 text-ink-2">This permanently removes your profile, friends, statistics, achievements, coins and match history. It can’t be undone.</p>
      <ProofForm
        me={me}
        action="Delete permanently"
        danger
        onSubmit={async (p) => {
          await api('/api/me', { method: 'DELETE', body: p });
          disconnectSocket();
          qc.clear();
          setUser(null);
          navigate('/');
        }}
      />
    </Modal>
  );
}
