import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Logo } from '@/components/ui';
import { DeleteAccount, ExportData } from '@/components/AccountSecurity';
import { api, type AuthUser } from '@/lib/api';
import { useAuthActions } from '@/stores/auth';

interface Appeal { status: 'open' | 'accepted' | 'rejected'; message: string; response: string | null; createdAt: string }

/** Everything a suspended player can do: read why, appeal, take their data, leave. */
export default function Suspended({ me }: { me: AuthUser }) {
  const qc = useQueryClient();
  const { logout } = useAuthActions();
  const { data } = useQuery({ queryKey: ['appeal'], queryFn: () => api<{ appeal: Appeal | null }>('/api/me/appeal') });
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [del, setDel] = useState(false);
  const s = me.suspension!;
  const appeal = data?.appeal;
  return (
    <div className="ruled min-h-dvh">
      <main className="mx-auto max-w-xl space-y-8 px-5 py-12">
        <Logo />
        <div className="space-y-3">
          <h1 className="font-display text-4xl font-extrabold">{s.permanent ? 'Your account is closed' : 'Your account is suspended'}</h1>
          <p className="text-lg">{s.permanent ? 'This has no end date.' : `You can play again on ${new Date(s.until).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' })}.`}</p>
          <p className="rounded-2xl border-2 border-rule bg-paper-2 p-4"><span className="block text-sm font-semibold text-ink-3">Reason</span>{s.reason}</p>
        </div>
        <section className="space-y-3" aria-labelledby="ap-h">
          <h2 id="ap-h" className="font-display text-2xl font-bold">Think this is wrong?</h2>
          {appeal?.status === 'open' ? (
            <p>We have your appeal from {new Date(appeal.createdAt).toLocaleDateString()}. A moderator will read it and the answer will appear here.</p>
          ) : (
            <>
              {appeal?.status === 'rejected' && <p className="rounded-2xl bg-paper-3 p-4"><span className="block text-sm font-semibold text-ink-3">Answer to your last appeal</span>{appeal.response}</p>}
              <form
                className="space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError(null);
                  try {
                    await api('/api/me/appeal', { body: { message: text } });
                    void qc.invalidateQueries({ queryKey: ['appeal'] });
                  } catch (err) {
                    setError((err as Error).message);
                  }
                }}
              >
                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold text-ink-2">Tell us what happened</span>
                  <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} minLength={10} maxLength={1000} required className="w-full rounded-xl border-2 border-rule bg-paper-2 p-3" />
                </label>
                {error && <p className="text-sm text-bad" role="alert">{error}</p>}
                <Button type="submit">Send appeal</Button>
              </form>
            </>
          )}
        </section>
        <div className="flex flex-wrap items-center gap-3 border-t-2 border-rule pt-6">
          <ExportData />
          <Button variant="secondary" onClick={() => void logout()}>Sign out</Button>
          <Button variant="danger" onClick={() => setDel(true)}>Delete my account</Button>
          <Link to="/legal" className="text-sm font-semibold underline">Rules and privacy</Link>
        </div>
      </main>
      <DeleteAccount open={del} onClose={() => setDel(false)} />
    </div>
  );
}
