import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { gearFor, gearLook, getGame, ROADMAP_GAMES } from '@recess/shared';
import { Avatar, Button, Empty } from '@/components/ui';
import { GameCover } from '@/components/GameCover';
import { useCreateRoom } from '@/components/PlayActions';
import { SETTINGS } from '@/games/registry';
import { api } from '@/lib/api';
import { useWallet } from '@/lib/economy';
import { Table } from '@/components/Gear';
import { MasteryTrack } from '@/components/Mastery';
import { useFindOpponent } from '@/components/OpponentSearch';
import { useMe } from '@/stores/auth';
import { useRoom } from '@/stores/room';

interface Board { entries: { rank: number; user: { username: string; displayName: string; avatar: string }; value: number; played: number }[] }

export default function GameDetail() {
  const { id = '' } = useParams();
  const mod = getGame(id);
  const { data: me } = useMe();
  const navigate = useNavigate();
  const { create, busy } = useCreateRoom();
  const queue = useRoom((s) => s.queue);
  const { find, busy: finding } = useFindOpponent();
  const { data: wallet } = useWallet();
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
            loading={finding === m.id}
            disabled={queue?.gameId === m.id}
            onClick={() => requireUser() && void find(m.id)}
          >
            {queue?.gameId === m.id ? 'Searching…' : m.privateOnly ? 'Play with a bot' : 'Find an opponent'}
          </Button>
        </div>

        {me && !me.isGuest && wallet && (
          <section aria-labelledby="mastery-h">
            <h2 id="mastery-h" className="mb-3 font-display text-2xl font-bold">Your mastery</h2>
            <MasteryTrack points={wallet.mastery[m.id] ?? 0} gameId={m.id} />
          </section>
        )}

        <section aria-labelledby="gear-h">
          <div className="mb-3 flex items-baseline gap-4">
            <h2 id="gear-h" className="font-display text-2xl font-bold">Gear for this game</h2>
            <Link to={`/shop?game=${m.id}`} className="text-sm font-semibold underline decoration-2 underline-offset-4">Open in the shop</Link>
          </div>
          <ul className="grid max-w-2xl gap-3 sm:grid-cols-3">
            {gearFor(m.id).map((i) => {
              const look = gearLook(i.id)!;
              return (
                <li key={i.id}>
                  <Table look={look} className="grid h-20 place-items-center rounded-2xl text-4xl">{look.emblem}</Table>
                  <p className="mt-1.5 font-semibold leading-tight">{i.name}</p>
                  <p className="text-sm text-ink-3">{wallet?.owned.includes(i.id) ? 'Yours' : i.mastery ? 'Earned at Captain' : `${i.price} coins`}</p>
                </li>
              );
            })}
          </ul>
        </section>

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
