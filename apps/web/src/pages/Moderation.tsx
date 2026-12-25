import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Avatar, Button, Empty, Field, Input, Modal, PageHeader, Segmented, Spinner } from '@/components/ui';
import { ReportCard, type ReportCardData } from '@/components/ReportCard';
import { api, ApiError } from '@/lib/api';
import { timeAgo } from '@/lib/queries';
import { useUi } from '@/stores/ui';

interface Who { id: string; username: string; displayName: string; avatar: string; isGuest: boolean; role: 'player' | 'moderator' | 'admin'; suspendedUntil: string | null; mutedUntil: string | null }
interface Report { id: string; reason: string; details: string; evidence: string[]; roomCode: string | null; status: string; createdAt: string; target: Who; reporter: Who; reporters: number }
interface Entry { id: string; action: string; reason: string; until: string | null; createdAt: string; by: string | null; target?: Who }
interface Flag { id: string; kind: string; detail: string; createdAt: string; status?: string; target?: Who }
interface Appeal { id: string; message: string; createdAt: string; target: Who; suspendReason: string | null }
interface Overview { role: 'moderator' | 'admin'; reports: number; appeals: number; flags: number; bugs: number; live: { online: number; playing: number; rooms: number; waiting: number; joined: number; played: number } }

const REASONS: Record<string, string> = { abuse: 'Abusive chat or behaviour', cheating: 'Cheating', spam: 'Spam', 'inappropriate-name': 'Inappropriate name', other: 'Something else' };
const FLAGS: Record<string, string> = { 'chat-spam': 'Flooding the chat', 'coin-funnel': 'Coins moving one way', 'match-farming': 'Same opponent, over and over', 'ledger-mismatch': 'Wallet doesn’t match the ledger' };
const DONE: Record<string, string> = { warn: 'Warned', mute: 'Muted', unmute: 'Unmuted', suspend: 'Suspended', ban: 'Banned', lift: 'Suspension lifted', rename: 'Name reset', 'clear-bio': 'Bio cleared', role: 'Role changed', 'delete-guest': 'Deleted guests' };
const day = 24;
type Act = { action: string; label: string; button: string; hours?: [number, string][]; admin?: boolean };
const ACTS: Act[] = [
  { action: 'warn', label: 'Send a warning', button: 'Send warning' },
  { action: 'mute', label: 'Mute in chat', button: 'Mute', hours: [[1, '1 hour'], [day, '1 day'], [3 * day, '3 days'], [7 * day, '1 week'], [30 * day, '30 days']] },
  { action: 'rename', label: 'Reset the display name', button: 'Reset name' },
  { action: 'clear-bio', label: 'Clear the bio', button: 'Clear bio' },
  { action: 'suspend', label: 'Suspend', button: 'Suspend', hours: [[day, '1 day'], [3 * day, '3 days'], [7 * day, '1 week'], [30 * day, '30 days']] },
  { action: 'ban', label: 'Ban for good', button: 'Ban for good', admin: true },
];

const TABS = ['reports', 'appeals', 'flags', 'bugs', 'players', 'devices', 'history'] as const;
type Tab = (typeof TABS)[number];
const NAMES: Record<Tab, string> = { reports: 'Reports', appeals: 'Appeals', flags: 'Flags', bugs: 'Bugs', players: 'Players', devices: 'Devices', history: 'History' };

export default function Moderation() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS as readonly string[]).includes(params.get('tab') ?? '') ? (params.get('tab') as Tab) : 'reports';
  const { data: o, error } = useQuery({ queryKey: ['mod', 'overview'], queryFn: () => api<Overview>('/api/mod/overview'), refetchInterval: 15_000, retry: false });
  const [player, setPlayer] = useState<{ id: string; reportId?: string } | null>(null);
  if (error instanceof ApiError && error.code === 'two_step_required')
    return <Empty title="Turn on two-step sign-in first" action={<Link to="/settings" className="font-semibold underline">Open Settings</Link>}>Staff accounts can close other people’s accounts, so they need more than a password.</Empty>;
  if (error) return <Empty title={error.message} />;
  if (!o) return <Spinner />;
  const count: Partial<Record<Tab, number>> = { reports: o.reports, appeals: o.appeals, flags: o.flags, bugs: o.bugs };
  return (
    <div>
      <PageHeader title="Moderation desk" />
      <dl className="mb-6 grid grid-cols-3 gap-x-4 gap-y-3 rounded-2xl border-2 border-rule bg-paper-2 p-4 sm:grid-cols-6" aria-label="Right now">
        {([['Online', o.live.online], ['Games on', o.live.playing], ['Open rooms', o.live.rooms], ['Looking for a game', o.live.waiting], ['Games today', o.live.played], ['New accounts today', o.live.joined]] as const).map(([l, n]) => (
          <div key={l} className="flex flex-col-reverse justify-end">
            <dt className="text-sm leading-tight text-ink-2">{l}</dt>
            <dd className="font-display text-4xl font-extrabold leading-none tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      <div className="mb-6 flex gap-1 overflow-x-auto border-b-2 border-rule" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setParams({ tab: t }, { replace: true })} className={clsx('-mb-0.5 shrink-0 border-b-4 px-3 py-2 font-semibold', tab === t ? 'border-hi' : 'border-transparent text-ink-2 hover:text-ink')}>
            {NAMES[t]} {!!count[t] && <span className="ml-1 rounded-full bg-margin px-1.5 text-xs font-bold text-white">{count[t]}</span>}
          </button>
        ))}
      </div>
      {tab === 'reports' && <Reports onOpen={(id, reportId) => setPlayer({ id, reportId })} />}
      {tab === 'appeals' && <Appeals onOpen={(id) => setPlayer({ id })} />}
      {tab === 'flags' && <Flags onOpen={(id) => setPlayer({ id })} />}
      {tab === 'players' && <Players admin={o.role === 'admin'} onOpen={(id) => setPlayer({ id })} />}
      {tab === 'devices' && <Devices />}
      {tab === 'bugs' && <Bugs />}
      {tab === 'history' && <History onOpen={(id) => setPlayer({ id })} />}
      <Modal open={!!player} onClose={() => setPlayer(null)} title="Player" wide>
        {player && <PlayerSheet key={player.id} {...player} role={o.role} onClose={() => setPlayer(null)} />}
      </Modal>
    </div>
  );
}

/** Runs a staff action, says what happened, and refreshes the desk. */
function useAct() {
  const qc = useQueryClient();
  const toast = useUi((s) => s.toast);
  return async (path: string, body: unknown, done: string) => {
    try {
      await api(path, { body });
      toast({ title: done, tone: 'good' });
      return true;
    } catch (e) {
      toast({ title: (e as Error).message, tone: 'bad' });
      return false;
    } finally {
      void qc.invalidateQueries({ queryKey: ['mod'] });
    }
  };
}

const useMod = <T,>(what: string) => useQuery({ queryKey: ['mod', what], queryFn: () => api<T>(`/api/mod/${what}`) });

function State({ who }: { who: Who }) {
  const muted = who.mutedUntil && new Date(who.mutedUntil) > new Date();
  return (
    <>
      {who.role !== 'player' && <Tag>{who.role === 'admin' ? 'Admin' : 'Moderator'}</Tag>}
      {who.isGuest && <Tag>Guest</Tag>}
      {who.suspendedUntil && <Tag bad>{new Date(who.suspendedUntil).getFullYear() > 9000 ? 'Banned' : 'Suspended'}</Tag>}
      {muted && <Tag bad>Muted</Tag>}
    </>
  );
}
const Tag = ({ children, bad }: { children: ReactNode; bad?: boolean }) => <span className={clsx('rounded-md px-1.5 py-0.5 text-xs font-bold', bad ? 'bg-bad/15 text-bad' : 'bg-ink/10')}>{children}</span>;

function Person({ who, onOpen }: { who: Who; onOpen(): void }) {
  return (
    <button onClick={onOpen} className="flex min-w-0 items-center gap-3 text-left">
      <Avatar avatar={who.avatar} size={36} />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-1.5 font-semibold underline decoration-rule decoration-2 underline-offset-4">{who.displayName} <State who={who} /></span>
        <span className="text-sm text-ink-3">@{who.username}</span>
      </span>
    </button>
  );
}
const Card = ({ children }: { children: ReactNode }) => <li className="space-y-3 rounded-2xl border-2 border-rule bg-paper-2 p-4">{children}</li>;

function Reports({ onOpen }: { onOpen(id: string, reportId: string): void }) {
  const { data } = useMod<{ reports: Report[] }>('reports');
  const act = useAct();
  if (!data) return <Spinner />;
  if (!data.reports.length) return <Empty title="No open reports">New ones land here, oldest first.</Empty>;
  return (
    <ul className="space-y-3">
      {data.reports.map((r) => (
        <Card key={r.id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <Person who={r.target} onOpen={() => onOpen(r.target.id, r.id)} />
            <p className="text-sm text-ink-3">{timeAgo(r.createdAt)}, by @{r.reporter.username}</p>
          </div>
          <p><strong>{REASONS[r.reason] ?? r.reason}</strong>{r.reporters > 1 && ` (reported by ${r.reporters} different players)`}</p>
          {r.details && <p className="whitespace-pre-wrap break-words text-ink-2">{r.details}</p>}
          {r.evidence.length > 0 && (
            <div className="rounded-xl bg-paper-3 p-3">
              <p className="text-sm font-semibold text-ink-3">What they said in the room just before</p>
              {r.evidence.map((l, i) => <p key={i} className="break-words">{l}</p>)}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onOpen(r.target.id, r.id)}>Decide</Button>
            <Button size="sm" variant="secondary" onClick={() => void act(`/api/mod/reports/${r.id}`, { status: 'dismissed' }, 'Report dismissed')}>Nothing wrong here</Button>
          </div>
        </Card>
      ))}
    </ul>
  );
}

function Appeals({ onOpen }: { onOpen(id: string): void }) {
  const { data } = useMod<{ appeals: Appeal[] }>('appeals');
  if (!data) return <Spinner />;
  if (!data.appeals.length) return <Empty title="No appeals waiting" />;
  return <ul className="space-y-3">{data.appeals.map((a) => <AppealCard key={a.id} a={a} onOpen={() => onOpen(a.target.id)} />)}</ul>;
}
function AppealCard({ a, onOpen }: { a: Appeal; onOpen(): void }) {
  const act = useAct();
  const [text, setText] = useState('');
  const answer = (accept: boolean) => act(`/api/mod/appeals/${a.id}`, { accept, response: text }, accept ? 'Suspension lifted' : 'Appeal turned down');
  return (
    <Card>
      <Person who={a.target} onOpen={onOpen} />
      <p className="text-sm text-ink-2">Suspended for: {a.suspendReason ?? 'no longer suspended'}</p>
      <p className="whitespace-pre-wrap break-words rounded-xl bg-paper-3 p-3">{a.message}</p>
      <Field label="Your answer (they’ll read this)">{(id) => <Input id={id} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} />}</Field>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={text.trim().length < 5} onClick={() => void answer(true)}>Lift the suspension</Button>
        <Button size="sm" variant="secondary" disabled={text.trim().length < 5} onClick={() => void answer(false)}>Turn down</Button>
      </div>
    </Card>
  );
}

function Flags({ onOpen }: { onOpen(id: string): void }) {
  const { data } = useMod<{ flags: Flag[] }>('flags');
  const act = useAct();
  if (!data) return <Spinner />;
  if (!data.flags.length) return <Empty title="Nothing unusual">The system points out odd patterns here. It never punishes anyone for them by itself, apart from a five-minute chat mute for flooding.</Empty>;
  return (
    <ul className="space-y-3">
      {data.flags.map((f) => (
        <Card key={f.id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <Person who={f.target!} onOpen={() => onOpen(f.target!.id)} />
            <span className="text-sm text-ink-3">{timeAgo(f.createdAt)}</span>
          </div>
          <p><strong>{FLAGS[f.kind] ?? f.kind}.</strong> {f.detail}</p>
          <Button size="sm" variant="secondary" onClick={() => void act(`/api/mod/flags/${f.id}/close`, {}, 'Flag closed')}>Close flag</Button>
        </Card>
      ))}
    </ul>
  );
}

interface Listed extends Who { played: number; online: boolean; lastSeenAt: string; rude: boolean }
function Players({ onOpen, admin }: { onOpen(id: string): void; admin: boolean }) {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'all' | 'guests' | 'accounts'>('all');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const act = useAct();
  const { data, isPending } = useQuery({ queryKey: ['mod', 'users', q, kind], queryFn: () => api<{ total: number; users: Listed[] }>(`/api/mod/users?kind=${kind}&q=${encodeURIComponent(q.trim())}`), placeholderData: (old) => old, refetchInterval: 30_000 });
  const list = data?.users ?? [];
  const chosen = list.filter((u) => u.isGuest && picked.has(u.id));
  const rude = list.filter((u) => u.isGuest && u.rude);
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (!n.delete(id)) n.add(id); return n; });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" aria-label="Search players" className="max-w-xs" />
        <Segmented label="Show" value={kind} onChange={setKind} options={[{ value: 'all', label: 'Everyone' }, { value: 'guests', label: 'Guests' }, { value: 'accounts', label: 'Accounts' }]} />
      </div>
      {data && <p className="text-ink-2">{data.total} {data.total === 1 ? 'player' : 'players'}, latest first{data.total > list.length && ` (showing ${list.length})`}</p>}
      {admin && rude.length > 0 && !chosen.length && (
        <p className="flex flex-wrap items-center gap-3 rounded-xl bg-bad/10 p-3">
          <span className="flex-1">{rude.length === 1 ? 'One guest has' : `${rude.length} guests have`} a name the word filter doesn’t like.</span>
          <Button size="sm" variant="secondary" onClick={() => setPicked(new Set(rude.map((u) => u.id)))}>Select {rude.length === 1 ? 'it' : 'them'}</Button>
        </p>
      )}
      {isPending && <Spinner />}
      <ul className="divide-y-2 divide-rule">
        {list.map((u) => (
          <li key={u.id} className="flex items-center gap-3 py-2.5">
            {admin && <input type="checkbox" checked={picked.has(u.id)} disabled={!u.isGuest} onChange={() => toggle(u.id)} aria-label={`Select ${u.displayName}`} className="size-5 shrink-0 accent-[var(--bad)] disabled:invisible" />}
            <div className="min-w-0 flex-1"><Person who={u} onOpen={() => onOpen(u.id)} /></div>
            <p className="shrink-0 text-right text-sm text-ink-2">
              {u.rude && <Tag bad>Check name</Tag>}
              <span className="block">{u.online ? <b className="text-good">Online</b> : timeAgo(u.lastSeenAt)}</span>
              <span className="block text-ink-3">{u.played} {u.played === 1 ? 'game' : 'games'}</span>
            </p>
          </li>
        ))}
      </ul>
      {data && !list.length && <p className="text-ink-2">No player matches that.</p>}
      {chosen.length > 0 && (
        <div className="sticky bottom-24 z-10 flex items-center justify-between gap-3 rounded-2xl border-2 border-[var(--edge)] bg-paper-2 p-3 shadow-[0_4px_0_var(--edge)] lg:bottom-4">
          <button className="font-semibold underline" onClick={() => setPicked(new Set())}>Clear</button>
          <Button variant="danger" onClick={() => setSure(true)}>Delete {chosen.length} {chosen.length === 1 ? 'guest' : 'guests'}</Button>
        </div>
      )}
      <Modal open={sure} onClose={() => setSure(false)} title={chosen.length === 1 ? 'Delete this guest?' : `Delete ${chosen.length} guests?`}>
        <p className="name font-semibold">{chosen.map((u) => u.displayName).join(', ')}</p>
        <p className="mt-2 text-ink-2">They’re signed out, and their scores and place on the leaderboard go for good. This can’t be undone.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setSure(false)}>Keep</Button>
          <Button variant="danger" loading={busy} onClick={async () => { setBusy(true); const ok = await act('/api/mod/guests/delete', { ids: chosen.map((u) => u.id) }, chosen.length === 1 ? 'Guest deleted' : 'Guests deleted'); setBusy(false); setSure(false); if (ok) setPicked(new Set()); }}>Delete for good</Button>
        </div>
      </Modal>
    </div>
  );
}

/** What people play on. Totals only: nobody is named here. */
function Devices() {
  const { data } = useMod<{ devices: { device: string; browser: string; players: number }[]; known: number; unknown: number }>('devices');
  if (!data) return <Spinner />;
  if (!data.devices.length) return <Empty title="Nobody is signed in on any device" />;
  return (
    <div className="max-w-xl space-y-3">
      <table className="w-full overflow-hidden rounded-2xl border-2 border-rule bg-paper-2 text-left">
        <caption className="mb-3 text-left text-ink-2">Each player counts once, by the device they used last.</caption>
        <thead>
          <tr className="text-sm text-ink-3">
            <th scope="col" className="px-4 py-2 font-semibold">Device</th>
            <th scope="col" className="px-2 py-2 font-semibold">Browser</th>
            <th scope="col" className="px-4 py-2 text-right font-semibold">Players</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {data.devices.map((d) => (
            <tr key={d.device + d.browser} className="border-t-2 border-rule">
              <th scope="row" className="px-4 py-2.5 font-semibold">{d.device}</th>
              <td className="px-2 py-2.5">{d.browser}</td>
              <td className="px-4 py-2.5 text-right font-bold">{d.players}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-rule font-bold tabular-nums">
            <th scope="row" colSpan={2} className="px-4 py-2.5">Total</th>
            <td className="px-4 py-2.5 text-right">{data.known}</td>
          </tr>
        </tfoot>
      </table>
      {data.unknown > 0 && <p className="text-sm text-ink-2">{data.unknown} more {data.unknown === 1 ? 'player has' : 'players have'} signed out everywhere, so their device isn’t known.</p>}
    </div>
  );
}

function Log({ items, onOpen }: { items: Entry[]; onOpen?(id: string): void }) {
  return (
    <ul className="divide-y-2 divide-rule">
      {items.map((h) => (
        <li key={h.id} className="py-2">
          <p>
            <strong>{DONE[h.action] ?? h.action}</strong>
            {h.target && h.action !== 'delete-guest' && <> <button className="underline" onClick={() => onOpen?.(h.target!.id)}>@{h.target.username}</button></>}
            {h.until && (new Date(h.until).getFullYear() > 9000 ? ' with no end date' : ` until ${new Date(h.until).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`)}
          </p>
          <p className="text-sm text-ink-2">{h.reason}</p>
          <p className="text-sm text-ink-3">{h.by ? `@${h.by}` : 'Automatic'}, {timeAgo(h.createdAt)}</p>
        </li>
      ))}
    </ul>
  );
}
function History({ onOpen }: { onOpen(id: string): void }) {
  const { data } = useMod<{ actions: Entry[] }>('history');
  if (!data) return <Spinner />;
  return data.actions.length ? <Log items={data.actions} onOpen={onOpen} /> : <Empty title="No decisions yet">Everything staff do is written down here and can’t be edited.</Empty>;
}

interface Sheet { user: Who; bio: string; gamesPlayed: number; balance: number; joinedAt: string; lastSeenAt: string; suspendReason: string | null; card: ReportCardData; history: Entry[]; flags: Flag[]; reports: { id: string; reason: string; details: string; status: string; createdAt: string }[]; coins: { id: string; delta: number; reason: string; detail: string | null; at: string }[] }

function PlayerSheet({ id, reportId, role, onClose }: { id: string; reportId?: string; role: 'moderator' | 'admin'; onClose(): void }) {
  const { data: p } = useMod<Sheet>(`users/${id}`);
  const act = useAct();
  const [pick, setPick] = useState<Act | null>(null);
  const [hours, setHours] = useState(24);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  if (!p) return <Spinner />;
  const u = p.user;
  const muted = !!u.mutedUntil && new Date(u.mutedUntil) > new Date();
  const RANK = { player: 0, moderator: 1, admin: 2 };
  const allowed = RANK[u.role] < RANK[role];
  const acts: Act[] = [
    ...(u.suspendedUntil ? [{ action: 'lift', label: 'Lift the suspension', button: 'Lift suspension' }] : []),
    ...(muted ? [{ action: 'unmute', label: 'Unmute', button: 'Unmute' }] : []),
    ...ACTS.filter((a) => (!a.admin || role === 'admin') && (a.action !== 'clear-bio' || p.bio)),
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar avatar={u.avatar} size={56} />
        <div>
          <p className="flex flex-wrap items-center gap-2 text-xl font-bold">{u.displayName} <State who={u} /></p>
          <p className="text-ink-2">{u.isGuest ? `@${u.username}` : <Link to={`/u/${u.username}`} className="underline">@{u.username}</Link>}, joined {new Date(p.joinedAt).toLocaleDateString()}, last seen {timeAgo(p.lastSeenAt)}</p>
          <p className="text-ink-2">{p.gamesPlayed} games, {p.balance} coins</p>
          {p.bio && <p className="font-hand text-xl">{p.bio}</p>}
        </div>
      </div>
      <ReportCard card={p.card} guest={u.isGuest} />
      {!allowed ? (
        <p className="rounded-xl bg-paper-3 p-3">You can’t moderate this account: its role is the same as yours or higher.</p>
      ) : (
        <form
          className="space-y-3 rounded-2xl border-2 border-ink/70 p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!pick) return;
            setBusy(true);
            const ok = await act(`/api/mod/users/${id}/actions`, { action: pick.action, reason, ...(pick.hours ? { hours } : {}), ...(reportId ? { reportId } : {}) }, `${DONE[pick.action]}: ${u.displayName}`);
            setBusy(false);
            if (ok) onClose();
          }}
        >
          <Field label="What to do">
            {(fid) => (
              <select id={fid} required value={pick?.action ?? ''} onChange={(e) => { const a = acts.find((x) => x.action === e.target.value) ?? null; setPick(a); if (a?.hours) setHours(a.hours[0]![0]); }} className="h-11 w-full rounded-xl border-2 border-rule bg-paper-2 px-3">
                <option value="" disabled>Choose…</option>
                {acts.map((a) => <option key={a.action} value={a.action}>{a.label}</option>)}
              </select>
            )}
          </Field>
          {pick?.hours && (
            <Field label="For how long">
              {(fid) => <select id={fid} value={hours} onChange={(e) => setHours(Number(e.target.value))} className="h-11 w-full rounded-xl border-2 border-rule bg-paper-2 px-3">{pick.hours!.map(([h, l]) => <option key={h} value={h}>{l}</option>)}</select>}
            </Field>
          )}
          <Field label="Reason" hint={pick?.action === 'unmute' ? 'Kept in the history.' : 'The player reads this, and it stays in the history.'}>{(fid) => <Input id={fid} required minLength={5} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
          <Button type="submit" variant={pick && ['ban', 'suspend'].includes(pick.action) ? 'danger' : 'primary'} disabled={!pick} loading={busy}>{pick?.button ?? 'Choose what to do'}</Button>
        </form>
      )}
      {p.history.length > 0 && <Part title="History"><Log items={p.history} /></Part>}
      {p.reports.length > 0 && <Part title="Reports about them"><ul className="space-y-1">{p.reports.map((r) => <li key={r.id}>{REASONS[r.reason]}{r.details && `: ${r.details}`} <span className="text-sm text-ink-3">({r.status}, {timeAgo(r.createdAt)})</span></li>)}</ul></Part>}
      {p.flags.length > 0 && <Part title="Flags"><ul className="space-y-1">{p.flags.map((f) => <li key={f.id}>{FLAGS[f.kind] ?? f.kind}. {f.detail} <span className="text-sm text-ink-3">({timeAgo(f.createdAt)})</span></li>)}</ul></Part>}
      {p.coins.length > 0 && <Part title="Latest coins"><ul className="text-sm">{p.coins.map((c) => <li key={c.id} className="flex justify-between gap-3"><span>{c.detail || c.reason}</span><span className="tabular-nums">{c.delta > 0 ? '+' : ''}{c.delta}</span></li>)}</ul></Part>}
    </div>
  );
}
const Part = ({ title, children }: { title: string; children: ReactNode }) => <section><h3 className="mb-1 font-display text-lg font-bold">{title}</h3>{children}</section>;

interface Bug { id: string; message: string; context: Record<string, string>; status: 'open' | 'done'; createdAt: string; from: { displayName: string; username: string } | null }
function Bugs() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['mod', 'bugs'], queryFn: () => api<{ bugs: Bug[] }>('/api/mod/bugs').then((r) => r.bugs) });
  if (!data) return null;
  if (!data.length) return <p className="text-ink-2">No bug reports. Either it’s perfect or nobody has looked yet.</p>;
  return (
    <ul className="space-y-3">
      {data.map((b) => (
        <li key={b.id} className={clsx('rounded-2xl border-2 border-rule bg-paper-2 p-4', b.status === 'done' && 'opacity-60')}>
          <p className="whitespace-pre-wrap font-semibold">{b.message}</p>
          <p className="mt-2 text-sm text-ink-2">{b.from ? `${b.from.displayName} (@${b.from.username})` : 'Someone not signed in'}, {timeAgo(b.createdAt)}</p>
          <p className="mt-1 break-words text-sm text-ink-3">{Object.entries(b.context).map(([k, v]) => `${k}: ${v}`).join(' | ')}</p>
          <button className="mt-2 text-sm font-semibold underline" onClick={() => void api(`/api/mod/bugs/${b.id}`, { body: { status: b.status === 'open' ? 'done' : 'open' } }).then(() => qc.invalidateQueries({ queryKey: ['mod'] }))}>{b.status === 'open' ? 'Mark fixed' : 'Open again'}</button>
        </li>
      ))}
    </ul>
  );
}
