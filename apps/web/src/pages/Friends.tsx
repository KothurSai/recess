import { Sticker } from '@/components/Sticker';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicUser } from '@recess/shared';
import { Avatar, Button, Empty, Input, PageHeader, Spinner } from '@/components/ui';
import { ChallengeModal } from '@/components/Challenge';
import { api } from '@/lib/api';
import { timeAgo, useFriends } from '@/lib/queries';
import { useMe } from '@/stores/auth';
import { useUi } from '@/stores/ui';

interface Req { id: string; createdAt: string; user: PublicUser }

export default function Friends() {
  const { data: me } = useMe();
  if (me?.isGuest)
    return (
      <Empty title="Friends need an account" action={<Link to="/register" className="font-semibold underline">Create a free account</Link>}>
        Upgrade from guest to add friends, see who’s online and invite them in one tap. You’ll keep your current seat.
      </Empty>
    );
  return <FriendsInner />;
}

function FriendsInner() {
  const qc = useQueryClient();
  const toast = useUi((s) => s.toast);
  const { data: friends, isLoading } = useFriends();
  const { data: reqs } = useQuery({ queryKey: ['friends', 'requests'], queryFn: () => api<{ incoming: Req[]; outgoing: Req[] }>('/api/friends/requests') });
  const { data: recent } = useQuery({ queryKey: ['friends', 'recent'], queryFn: () => api<{ opponents: (PublicUser & { lastPlayed: string; isFriend: boolean })[] }>('/api/me/recent-opponents') });
  const { data: blocked } = useQuery({ queryKey: ['friends', 'blocks'], queryFn: () => api<{ blocked: PublicUser[] }>('/api/blocks') });

  const [rival, setRival] = useState<{ id: string; displayName: string } | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['friends'] });
  const call = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast({ title: ok, tone: 'good' });
      refresh();
    } catch (e) {
      toast({ title: (e as Error).message, tone: 'bad' });
    }
  };
  const addFriend = (username: string) => call(() => api('/api/friends/requests', { body: { username } }), 'Friend request sent');

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
      <ChallengeModal friend={rival} onClose={() => setRival(null)} />
      <div className="space-y-10">
        <PageHeader title="Friends" />
        {!!reqs?.incoming.length && (
          <section aria-labelledby="in-h">
            <h2 id="in-h" className="mb-3 font-display text-xl font-bold">Requests</h2>
            <ul className="space-y-2">
              {reqs.incoming.map((r) => (
                <li key={r.id} className="flex items-center gap-3 rounded-2xl bg-hi/40 p-3 dark:bg-hi/15">
                  <Avatar avatar={r.user.avatar} size={40} />
                  <Link to={`/u/${r.user.username}`} className="flex-1 font-semibold">{r.user.displayName} <span className="font-normal text-ink-3">@{r.user.username}</span></Link>
                  <Button size="sm" onClick={() => void call(() => api(`/api/friends/requests/${r.id}/accept`, { body: {} }), `You and ${r.user.displayName} are now friends`)}>Accept</Button>
                  <Button size="sm" variant="ghost" onClick={() => void call(() => api(`/api/friends/requests/${r.id}/decline`, { body: {} }))}>Decline</Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="fl-h">
          <h2 id="fl-h" className="mb-3 font-display text-xl font-bold">Your friends</h2>
          {isLoading ? (
            <Spinner />
          ) : !friends?.length ? (
            <Empty title="No friends yet">Search for your classmates by username, or add people you’ve played with.</Empty>
          ) : (
            <ul className="divide-y-2 divide-rule rounded-2xl border-2 border-rule bg-paper-2">
              {friends.map((f) => (
                <li key={f.id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar avatar={f.avatar} size={40} online={f.online} />
                  <Link to={`/u/${f.username}`} className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-semibold"><span className="truncate">{f.displayName}</span>{!!f.streak && <span title={`You’ve played together ${f.streak} days in a row`} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#f07b34] pl-0.5 pr-2 text-sm font-bold text-[#17204a]"><Sticker e="🔥" size={20} />{f.streak}</span>}</span>
                    <span className="block text-sm text-ink-3">{f.online ? (f.roomCode ? `In room ${f.roomCode}` : 'Online') : 'Offline'}, level {f.level}</span>
                  </Link>
                  {f.online && !f.roomCode && <Button size="sm" variant="secondary" onClick={() => setRival(f)}>Challenge</Button>}
                  {f.roomCode && <Link to={`/r/${f.roomCode}`} className="rounded-xl bg-hi px-3 py-1.5 text-sm font-bold text-hi-ink">Join</Link>}
                </li>
              ))}
            </ul>
          )}
        </section>

        {!!recent?.opponents.length && (
          <section aria-labelledby="ro-h">
            <h2 id="ro-h" className="mb-3 font-display text-xl font-bold">Recent opponents</h2>
            <ul className="space-y-2">
              {recent.opponents.map((o) => (
                <li key={o.id} className="flex items-center gap-3">
                  <Avatar avatar={o.avatar} size={36} />
                  <Link to={`/u/${o.username}`} className="min-w-0 flex-1 font-semibold"><span className="block truncate">{o.displayName}</span><span className="block truncate text-xs font-normal text-ink-3">@{o.username}</span></Link>
                  <span className="text-sm text-ink-3">{timeAgo(o.lastPlayed)}</span>
                  {!o.isFriend && <Button size="sm" variant="secondary" onClick={() => void addFriend(o.username)}>Add</Button>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <aside className="space-y-8">
        <Search onAdd={(u) => void addFriend(u)} />
        {!!reqs?.outgoing.length && (
          <section>
            <h2 className="mb-2 font-display text-lg font-bold">Sent requests</h2>
            <ul className="space-y-2">
              {reqs.outgoing.map((r) => (
                <li key={r.id} className="flex items-center gap-2 text-sm">
                  <Avatar avatar={r.user.avatar} size={28} />
                  <span className="min-w-0 flex-1 truncate">{r.user.displayName} <span className="text-ink-3">@{r.user.username}</span></span>
                  <button className="font-semibold text-ink-3 underline" onClick={() => void call(() => api(`/api/friends/requests/${r.id}/cancel`, { body: {} }))}>Cancel</button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {!!blocked?.blocked.length && (
          <section>
            <h2 className="mb-2 font-display text-lg font-bold">Blocked</h2>
            <ul className="space-y-2">
              {blocked.blocked.map((b) => (
                <li key={b.id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{b.displayName}{b.username && <span className="text-ink-3"> @{b.username}</span>}</span>
                  <button className="font-semibold underline" onClick={() => void call(() => api(`/api/blocks/${b.id}`, { method: 'DELETE' }), 'Unblocked')}>Unblock</button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}

function Search({ onAdd }: { onAdd(username: string): void }) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data, isFetching } = useQuery({
    queryKey: ['friends', 'search', debounced],
    queryFn: () => api<{ users: PublicUser[] }>(`/api/users/search?q=${encodeURIComponent(debounced)}`),
    enabled: debounced.length >= 2,
  });
  return (
    <section aria-labelledby="add-h" className="rounded-3xl border-2 border-ink/15 bg-paper-2 p-4">
      <h2 id="add-h" className="mb-3 font-display text-lg font-bold">Add a friend</h2>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by username" aria-label="Search players" type="search" />
      <ul className="mt-3 space-y-2">
        {isFetching && <Spinner className="size-4" />}
        {data?.users.map((u) => (
          <li key={u.id} className="flex items-center gap-2">
            <Avatar avatar={u.avatar} size={32} />
            <span className="min-w-0 flex-1 truncate">
              <span className="font-semibold">{u.displayName}</span> <span className="text-sm text-ink-3">@{u.username}</span>
            </span>
            <Button size="sm" onClick={() => onAdd(u.username)}>Add</Button>
          </li>
        ))}
        {debounced.length >= 2 && data && !data.users.length && <li className="text-sm text-ink-3">No players found.</li>}
      </ul>
    </section>
  );
}
