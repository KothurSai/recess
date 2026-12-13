import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getGame, ROADMAP_GAMES } from '@recess/shared';
import { Avatar, Button, Empty } from '@/components/ui';
import { GameCover } from '@/components/GameCover';
import { useCreateRoom } from '@/components/PlayActions';
import { SETTINGS } from '@/games/registry';
import { api } from '@/lib/api';
import { emit } from '@/lib/socket';
import { useMe } from '@/stores/auth';
import { useRoom } from '@/stores/room';
import { useUi } from '@/stores/ui';

interface Board { entries: { rank: number; user: { username: string; displayName: string; avatar: string }; value: number; played: number }[] }

export default function GameDetail() {
  const { id = '' } = useParams();
  const mod = getGame(id);
  const { data: me } = useMe();
  const navigate = useNavigate();
  const { create, busy } = useCreateRoom();
  const toast = useUi((s) => s.toast);
  const queue = useRoom((s) => s.queue);
  const [searching, setSearching] = useState(false);
  const { data: board } = useQuery({ queryKey: ['leaderboards', 'global', id], queryFn: () => api<Board>(`/api/leaderboards?scope=global&game=${id}`), enabled: !!mod });

  if (!mod) {
    const soon = ROADMAP_GAMES.find((g) => g.id === id);
    return (
      <Empty title={soon ? `${soon.name} is coming soon` : 'Game not found'} action={<Link to="/games" className="font-semibold underline">Browse games</Link>}>
        {soon ? 'It’s on the roadmap and will be playable once it’s finished.' : null}
      </Empty>
    );
  }
  const m = mod.meta;
  const requireUser = () => {
    if (!me) navigate(`/login?next=/games/${id}`);
    return !!me;
  };

  return (
    <div className="grid gap-10 lg:grid-cols-[18rem_1fr]">
      <div className="mx-auto w-56 lg:w-full">
        <GameCover meta={m} tilt={-2} />
      </div>
      <div className="space-y-8">
        <div>
          <h1 className="font-display text-5xl font-extrabold">{m.name}</h1>
          <p className="mt-2 max-w-xl text-xl text-ink-2">{m.tagline}</p>
          <p className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
            <span className="rounded-full bg-paper-3 px-3 py-1">{m.minPlayers === m.maxPlayers ? `${m.minPlayers} players` : `${m.minPlayers}–${m.maxPlayers} players`}</span>
            <span className="rounded-full bg-paper-3 px-3 py-1">About {m.avgMinutes} minutes</span>
            <span className="rounded-full bg-paper-3 px-3 py-1 capitalize">{m.difficulty}</span>
            {m.teams && <span className="rounded-full bg-paper-3 px-3 py-1">Team play</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button size="lg" variant="highlight" loading={busy} onClick={() => requireUser() && void create(m.id)}>Create a room</Button>
          <Button
            size="lg"
            variant="secondary"
            loading={searching}
            disabled={!!queue}
            onClick={async () => {
              if (!requireUser()) return;
              setSearching(true);
              const r = await emit('queue:join', { gameId: m.id });
              setSearching(false);
              if (!r.ok) toast({ title: r.error, tone: 'bad' });
              else toast({ title: `Looking for someone to play ${m.name}…`, body: 'You’ll jump into the game as soon as someone joins.' });
            }}
          >
            {queue?.gameId === m.id ? 'Searching…' : 'Find an opponent'}
          </Button>
          {queue && (
            <Button size="lg" variant="ghost" onClick={() => void emit('queue:leave').then(() => useRoom.getState().setQueue(null))}>
              Stop searching
            </Button>
          )}
        </div>

        <section aria-labelledby="rules-h">
          <h2 id="rules-h" className="mb-3 font-display text-2xl font-bold">How to play</h2>
          <ol className="max-w-2xl list-decimal space-y-2 pl-6 text-lg">{m.rules.map((r) => <li key={r}>{r}</li>)}</ol>
        </section>

        {SETTINGS[m.id]?.length ? (
          <section aria-labelledby="var-h">
            <h2 id="var-h" className="mb-3 font-display text-2xl font-bold">House rules you can set</h2>
            <ul className="flex flex-wrap gap-2">
              {SETTINGS[m.id]!.map((f) => (
                <li key={f.key} className="rounded-full border-2 border-rule px-3 py-1 text-sm font-semibold">{f.label}</li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="top-h">
          <h2 id="top-h" className="mb-3 font-display text-2xl font-bold">Top players</h2>
          {!board?.entries.length ? (
            <p className="text-ink-2">No ranked games yet. Win one and your name goes here.</p>
          ) : (
            <ol className="max-w-md space-y-2">
              {board.entries.slice(0, 5).map((e) => (
                <li key={e.user.username} className="flex items-center gap-3">
                  <span className="w-6 font-hand text-2xl font-bold text-ink-3">{e.rank}</span>
                  <Avatar avatar={e.user.avatar} size={32} />
                  <Link to={`/u/${e.user.username}`} className="flex-1 truncate font-semibold">{e.user.displayName}</Link>
                  <span className="text-sm text-ink-2">{e.value} wins</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
