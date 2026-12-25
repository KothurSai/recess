import { NameField } from '@/components/NameField';
import { useEffect, useState } from 'react';
import { useLocation, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AVATARS, getGame } from '@recess/shared';
import { GameCover } from '@/components/GameCover';
import { Button, Field, Input, Logo } from '@/components/ui';
import { AgeConfirm, AvatarPicker, GuestForm } from '@/components/GuestForm';
import { API_URL, ApiError, api } from '@/lib/api';
import { useAuthActions, useMe } from '@/stores/auth';

type Mode = 'login' | 'register' | 'forgot' | 'reset';

const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/home');

export default function Auth({ mode }: { mode: Mode }) {
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const navigate = useNavigate();
  const { data: user } = useMe();
  const done = () => navigate(next, { replace: true });
  const needsCode = params.get('step') === 'code';
  useEffect(() => {
    // Signed-in (non-guest) users don't need these pages; guests can still upgrade.
    if (user && !user.isGuest && (mode === 'login' || mode === 'register')) navigate(next, { replace: true });
  }, [user, mode, next, navigate]);

  return (
    <div className="grid min-h-dvh bg-paper lg:grid-cols-[1.1fr_1fr]">
      <div className="relative isolate hidden overflow-hidden border-r-[3px] border-[#17204a] bg-[#2f63e6] p-10 lg:flex lg:flex-col">
        <div aria-hidden className="hero-rays absolute inset-0 -z-10" />
        <Link to="/" aria-label="RECESS home" className="text-[#fff6e0]"><Logo className="text-3xl" /></Link>
        <p className="poster mt-14 max-w-xl text-[clamp(2.6rem,4.6vw,4.6rem)]">
          {mode === 'register' ? 'Save your streaks. Fill your album.' : mode === 'login' ? 'The bell just rang. Your friends are waiting.' : 'Forgot it? Happens to everyone.'}
        </p>
        <div aria-hidden className="mt-auto flex justify-center pt-10">
          {(['guess-the-drawing', 'ludo', 'kho-kho'] as const).map((id, i) => <div key={id} className="-mx-4 -mb-28 w-[clamp(9rem,15vw,14rem)]" style={{ transform: `translateY(${Math.abs(i - 1) * 18}px)`, zIndex: i === 1 ? 2 : 1 }}><GameCover meta={getGame(id)!.meta} tilt={(i - 1) * 9} still /></div>)}
        </div>
      </div>
      <div className="grid items-center px-5 py-10">
        <div className="mx-auto w-full max-w-md">
          <Link to="/" className="mb-8 inline-block lg:hidden" aria-label="RECESS home"><Logo /></Link>
          {params.get('error') === 'oauth' && <p className="mb-4 rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad">Google sign-in didn’t go through. Try again or use your email.</p>}
          {mode === 'login' && (needsCode ? <CodeStep onDone={done} /> : params.get('step') === 'email' ? <EmailStep onDone={done} /> : <Login key={params.get('as')} onDone={done} next={next} guest={params.get('as') === 'guest'} />)}
          {mode === 'register' && <Register onDone={done} next={next} />}
          {mode === 'forgot' && <Forgot />}
          {mode === 'reset' && <Reset token={params.get('token') ?? ''} onDone={() => navigate('/home', { replace: true })} />}
        </div>
      </div>
    </div>
  );
}

function GoogleButton() {
  const { data } = useQuery({ queryKey: ['providers'], queryFn: () => api<{ google: boolean }>('/api/auth/providers'), staleTime: Infinity });
  if (!data?.google) return null;
  return (
    <a href={`${API_URL}/api/auth/google`} className="flex h-11 w-full items-center justify-center gap-3 rounded-xl border-2 border-rule bg-paper font-semibold hover:border-ink">
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
        <path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.5Z" />
        <path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.8H1.8v3A11.5 11.5 0 0 0 12 23.5Z" />
        <path fill="#FBBC05" d="M5.6 14.1a6.9 6.9 0 0 1 0-4.3v-3H1.8a11.5 11.5 0 0 0 0 10.3l3.8-3Z" />
        <path fill="#EA4335" d="M12 4.6c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.8l3.8 3c.9-2.8 3.4-5.2 6.4-5.2Z" />
      </svg>
      Continue with Google
    </a>
  );
}

/** `guest`: they pressed a “play” button, so open on the name-and-go form instead of a password. */
function Login({ onDone, next, guest }: { onDone(): void; next: string; guest: boolean }) {
  const { login } = useAuthActions();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'account' | 'guest'>(guest ? 'guest' : 'account');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-5">
      <h1 className="font-display text-5xl font-extrabold">{tab === 'account' ? 'Welcome back' : 'Jump straight in'}</h1>
      <div className="grid grid-cols-2 rounded-xl bg-paper-3 p-1" role="tablist">
        {(['account', 'guest'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-lg py-2 text-sm font-semibold ${tab === t ? 'bg-paper-2 shadow-ink' : 'text-ink-2'}`}>
            {t === 'account' ? 'Sign in' : 'Play as guest'}
          </button>
        ))}
      </div>
      {tab === 'guest' ? (
        <>
          <GuestForm onDone={onDone} />
          <p className="text-sm text-ink-3">Guests can play every game. Stats, friends and leaderboards need a free account — you can upgrade any time without losing your seat.</p>
        </>
      ) : (
        <>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError(null);
              try {
                const r = await login(identifier, password);
                if (!r.need) onDone();
                else navigate(`/login?step=${r.need === 'app' ? 'code' : 'email'}&next=${encodeURIComponent(next)}`, { replace: true, state: r.need === 'email' ? { to: r.to } : null });
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="Username or email">{(id) => <Input id={id} value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" required />}</Field>
            <Field label="Password" error={error}>
              {(id) => <Input id={id} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required invalid={!!error} />}
            </Field>
            <Button type="submit" size="lg" className="w-full" loading={busy}>Sign in</Button>
          </form>
          <GoogleButton />
          <div className="flex justify-between text-sm">
            <Link to="/forgot-password" className="font-semibold underline decoration-2 underline-offset-4">Forgot password?</Link>
            <Link to={`/register?next=${encodeURIComponent(next)}`} className="font-semibold underline decoration-2 underline-offset-4">Create an account</Link>
          </div>
        </>
      )}
    </div>
  );
}

/** The 6-digit code we emailed: confirms a new address, or finishes a password sign-in. */
function EmailStep({ onDone }: { onDone(): void }) {
  const { emailCode } = useAuthActions();
  const { to, signUp } = (useLocation().state ?? {}) as { to?: string; signUp?: boolean };
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(30);
  const [again, setAgain] = useState(false);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  const back = signUp ? '/register' : '/login';
  const fail = (err: unknown) => {
    setError((err as Error).message);
    setExpired(err instanceof ApiError && (err.code === 'ticket' || err.status === 409));
    setCode('');
  };
  const submit = async (c: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await emailCode(c);
      onDone();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };
  if (expired)
    return (
      <div className="space-y-4">
        <h1 className="font-display text-5xl font-extrabold">Start again</h1>
        <p>{error}</p>
        <Link to={back} className="inline-flex h-11 items-center rounded-xl bg-ink px-5 font-semibold text-paper">{signUp ? 'Back to sign-up' : 'Sign in'}</Link>
      </div>
    );
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void submit(code); }}>
      <h1 className="font-display text-5xl font-extrabold">Check your email</h1>
      <p className="text-ink-2">We sent a 6-digit code to {to ? <strong className="text-ink">{to}</strong> : 'your email address'}. If it isn’t there in a minute, look in Spam.</p>
      <Field label="6-digit code" hint="It works for 10 minutes." error={error}>
        {(id) => (
          <Input id={id} value={code} onChange={(e) => { const c = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(c); if (c.length === 6) void submit(c); }} inputMode="numeric" autoComplete="one-time-code" autoFocus required invalid={!!error} className="!h-14 text-center font-display !text-2xl font-bold tracking-[0.2em]" />
        )}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={busy} disabled={code.length < 6}>{signUp ? 'Create my account' : 'Sign in'}</Button>
      <div className="flex justify-between text-sm">
        <button
          type="button"
          disabled={wait > 0}
          className="font-semibold underline decoration-2 underline-offset-4 disabled:text-ink-3 disabled:no-underline"
          onClick={async () => {
            setError(null);
            setWait(30);
            try {
              await api('/api/auth/email-code/resend', { body: {} });
              setAgain(true);
            } catch (err) {
              fail(err);
            }
          }}
        >
          {wait > 0 ? `${again ? 'Sent again. ' : ''}New code in ${wait}s` : 'Send a new code'}
        </button>
        <Link to={back} className="font-semibold underline decoration-2 underline-offset-4">Back</Link>
      </div>
    </form>
  );
}

/** Second step: a code from the player's authenticator app, or one of their recovery codes. */
function CodeStep({ onDone }: { onDone(): void }) {
  const { secondStep } = useAuthActions();
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  if (expired)
    return (
      <div className="space-y-4">
        <h1 className="font-display text-5xl font-extrabold">Start again</h1>
        <p>{error}</p>
        <Link to="/login" className="inline-flex h-11 items-center rounded-xl bg-ink px-5 font-semibold text-paper">Sign in</Link>
      </div>
    );
  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await secondStep(code);
          onDone();
        } catch (err) {
          setError((err as Error).message);
          setExpired(err instanceof ApiError && err.code === 'ticket');
          setCode('');
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1 className="font-display text-5xl font-extrabold">{recovery ? 'Use a recovery code' : 'Enter your code'}</h1>
      <Field label={recovery ? 'Recovery code' : '6-digit code'} hint={recovery ? 'One of the eight codes you saved. Each works once.' : 'Open your authenticator app and find RECESS.'} error={error}>
        {(id) => (
          <Input id={id} key={String(recovery)} value={code} onChange={(e) => setCode(recovery ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode={recovery ? 'text' : 'numeric'} autoComplete="one-time-code" autoFocus required maxLength={20} invalid={!!error} className="!h-14 text-center font-display !text-2xl font-bold tracking-[0.2em]" />
        )}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={busy} disabled={code.length < 6}>Sign in</Button>
      <div className="flex justify-between text-sm">
        <button type="button" className="font-semibold underline decoration-2 underline-offset-4" onClick={() => { setRecovery(!recovery); setCode(''); setError(null); }}>{recovery ? 'Use my app instead' : 'Lost your phone?'}</button>
        <Link to="/login" className="font-semibold underline decoration-2 underline-offset-4">Back</Link>
      </div>
    </form>
  );
}

function Register({ onDone, next }: { onDone(): void; next: string }) {
  const { register } = useAuthActions();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const [f, setF] = useState({ username: '', email: '', password: '', displayName: me?.displayName ?? '' });
  const [avatar, setAvatar] = useState<string>(me?.avatar ?? AVATARS[0]);
  const [adult, setAdult] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="space-y-5">
      <h1 className="font-display text-5xl font-extrabold">{me?.isGuest ? 'Keep your progress' : 'Make it official'}</h1>
      {me?.isGuest && <p className="text-ink-2">You’re playing as a guest. Create an account and you keep this seat, your room and your friends.</p>}
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            const r = await register({ ...f, displayName: f.displayName || undefined, avatar });
            if (r.need) navigate(`/login?step=email&next=${encodeURIComponent(next)}`, { state: { to: r.to, signUp: true } });
            else onDone();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <NameField kind="username" label="Username" hint="3–20 letters, numbers or underscores. This is how friends find you." value={f.username} onChange={(username) => setF({ ...f, username })} required autoComplete="username" />
        <NameField label="Display name" hint="Optional. The name everyone sees in games; no two players share one." value={f.displayName} onChange={(displayName) => setF({ ...f, displayName })} current={me?.displayName} autoComplete="nickname" />
        <Field label="Email" hint="For sign-in codes and password resets. Never shown to other players.">
          {(id) => <Input id={id} type="email" value={f.email} onChange={set('email')} required autoComplete="email" />}
        </Field>
        <Field label="Password" hint="At least 8 characters." error={error}>
          {(id) => <Input id={id} type="password" value={f.password} onChange={set('password')} minLength={8} required autoComplete="new-password" />}
        </Field>
        <AvatarPicker value={avatar} onChange={setAvatar} />
        <AgeConfirm checked={adult} onChange={setAdult} />
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!adult}>Create account</Button>
      </form>
      {!me?.isGuest && <GoogleButton />}
      <p className="text-sm">
        Already have one? <Link to={`/login?next=${encodeURIComponent(next)}`} className="font-semibold underline decoration-2 underline-offset-4">Sign in</Link>
      </p>
    </div>
  );
}

function Forgot() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-5">
      <h1 className="font-display text-5xl font-extrabold">Reset your password</h1>
      {sent ? (
        <div className="space-y-3">
          <p>If an account uses <strong>{email}</strong>, a reset link is on its way. It works for one hour.</p>
          {sent === 'console' && <p className="rounded-xl bg-paper-3 px-3 py-2 text-sm text-ink-2">Development mode: email isn’t configured, so the link was printed in the server console.</p>}
          {sent === 'unavailable' && <p className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad">Email delivery isn’t set up on this server yet. Contact the site admin.</p>}
          <Link to="/login" className="font-semibold underline">Back to sign in</Link>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const r = await api<{ delivery: string }>('/api/auth/forgot', { body: { email } });
              setSent(r.delivery);
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label="Email" error={error}>{(id) => <Input id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />}</Field>
          <Button type="submit" size="lg" className="w-full" loading={busy}>Send reset link</Button>
          <Link to="/login" className="block text-sm font-semibold underline">Back to sign in</Link>
        </form>
      )}
    </div>
  );
}

function Reset({ token, onDone }: { token: string; onDone(): void }) {
  const { setUser } = useAuthActions();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!token) return <p>This reset link is missing its token. <Link to="/forgot-password" className="font-semibold underline">Request a new one</Link>.</p>;
  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const r = await api<{ user: never; twoStep?: true }>('/api/auth/reset', { body: { token, password } });
          if (r.twoStep) return navigate('/login?step=code', { replace: true });
          setUser(r.user);
          onDone();
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1 className="font-display text-5xl font-extrabold">Choose a new password</h1>
      <Field label="New password" hint="At least 8 characters. You’ll be signed out everywhere else." error={error}>
        {(id) => <Input id={id} type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required autoComplete="new-password" />}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={busy}>Save password</Button>
    </form>
  );
}
