import { Sticker } from '@/components/Sticker';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { gearFor, gearLook, getGame, ROADMAP_GAMES } from '@recess/shared';
import { Avatar, Button, Empty, Spinner } from '@/components/ui';
import { GameBanner, GameCover } from '@/components/GameCover';
import { foilFor } from '@/lib/album';
import { useCreateRoom } from '@/components/PlayActions';
import { SETTINGS } from '@/games/settings';
import { api } from '@/lib/api';
import { useWallet } from '@/lib/economy';
import { Table } from '@/components/Gear';
import { MasteryTrack } from '@/components/Mastery';
import { useFindOpponent, useJoinLobby } from '@/components/OpponentSearch';
import { CoinIcon } from '@/components/Coins';
import { useLobbies } from '@/lib/queries';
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
  const { join: joinLobby, busy: joining } = useJoinLobby();
  const lobbies = useLobbies(!!mod);
  const coinTables = lobbies.rooms.filter((r) => r.gameId === id && r.stake > 0);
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
    if (!me) navigate(`/login?as=guest&next=/games/${id}`);
    return !!me;
  };

  const points = wallet?.mastery[m.id];
  return (
    <div className="space-y-12">
      <GameBanner meta={m}>
        <h1 className="poster text-[clamp(2.8rem,8vw,6rem)]">{m.name}</h1>
        <p className="mt-4 max-w-md text-lg font-medium text-[var(--on)] sm:text-xl">{m.tagline}</p>
        <ul className="mt-4 flex flex-wrap gap-2 text-sm font-bold text-[#17204a]" aria-label="At a glance">
          {[m.minPlayers === m.maxPlayers ? `${m.minPlayers} players` : `${m.minPlayers}–${m.maxPlayers} players`, `About ${m.avgMinutes} minute${m.avgMinutes > 1 ? 's' : ''}`, ({ easy: 'Easy', medium: 'Medium', hard: 'Hard' })[m.difficulty], ...(m.teams ? ['Team play'] : [])].map((t) => <li key={t} className="rounded-full bg-[#fff6e0] px-3 py-1">{t}</li>)}
        </ul>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button size="lg" variant="highlight" loading={busy} onClick={() => requireUser() && void create(m.id)}>Create a room</Button>
          {m.minPlayers <= 2 && <button
            className="press inline-flex h-14 items-center justify-center gap-2 rounded-xl bg-[#fff6e0] px-7 text-lg font-bold text-[#17204a] disabled:opacity-60"
            disabled={queue?.gameId === m.id || finding === m.id}
            onClick={() => requireUser() && void find(m.id)}
          >
            {finding === m.id && <Spinner className="size-4" />}
            {queue?.gameId === m.id ? 'Searching…' : m.privateOnly ? 'Play with a bot' : 'Find an opponent'}
          </button>}
          {!m.privateOnly && (
            <button
              className="press inline-flex h-14 items-center justify-center gap-2 rounded-xl bg-[#fff6e0] px-7 text-lg font-bold text-[#17204a] disabled:opacity-60"
              disabled={joining === m.id}
              onClick={() => requireUser() && void joinLobby(m.id)}
            >
              {joining === m.id && <Spinner className="size-4" />}
              Join a public lobby{lobbies.count(m.id) ? ` (${lobbies.count(m.id)} waiting)` : ''}
            </button>
          )}
        </div>
      </GameBanner>

      <div className="grid gap-12 lg:grid-cols-[1fr_17rem]">
        <aside className="lg:order-last">
          <div className="mx-auto w-56 lg:sticky lg:top-8 lg:w-full">
            <GameCover meta={m} stats foil={foilFor(points)} />
            <p className="mt-4 text-center text-sm text-ink-2">{points ? 'This card is in your album.' : 'Finish one game to put this card in your album.'} <Link to="/album" className="font-semibold underline">Album</Link></p>
          </div>
        </aside>
        <div className="space-y-11">
        {coinTables.length > 0 && (
          <section aria-labelledby="coin-h">
            <h2 id="coin-h" className="mb-3 font-display text-3xl font-extrabold">Playing for coins</h2>
            <ul className="max-w-2xl space-y-2">
              {coinTables.map((r) => (
                <li key={r.code} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border-2 border-rule bg-paper-2 p-3">
                  <span className="flex items-center gap-2 font-bold"><CoinIcon size={22} /> {r.stake} to play</span>
                  <span className="name flex-1 text-ink-2">{r.host}’s table, {r.players} of {r.maxPlayers}</span>
                  <Button size="sm" variant="secondary" onClick={() => requireUser() && navigate(`/r/${r.code}`)}>Take a seat</Button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-ink-3">Nothing leaves your wallet until you press “I’m ready” and the game starts.</p>
          </section>
        )}
        {me && !me.isGuest && wallet && (
          <section aria-labelledby="mastery-h">
            <h2 id="mastery-h" className="mb-3 font-display text-3xl font-extrabold">Your mastery</h2>
            <MasteryTrack points={wallet.mastery[m.id] ?? 0} gameId={m.id} />
          </section>
        )}

        <section aria-labelledby="gear-h">
          <div className="mb-3 flex items-baseline gap-4">
            <h2 id="gear-h" className="font-display text-3xl font-extrabold">Gear for this game</h2>
            <Link to={`/shop?game=${m.id}`} className="text-sm font-semibold underline decoration-2 underline-offset-4">Open in the shop</Link>
          </div>
          <ul className="grid max-w-2xl gap-3 sm:grid-cols-3">
            {gearFor(m.id).map((i) => {
              const look = gearLook(i.id)!;
              return (
                <li key={i.id}>
                  <Table look={look} className="grid h-20 place-items-center rounded-2xl"><Sticker e={look.emblem} size={60} /></Table>
                  <p className="mt-1.5 font-semibold leading-tight">{i.name}</p>
                  <p className="text-sm text-ink-3">{wallet?.owned.includes(i.id) ? 'Yours' : i.mastery ? 'Earned at Captain' : `${i.price} coins`}</p>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="rules-h">
          <h2 id="rules-h" className="mb-3 font-display text-3xl font-extrabold">How to play</h2>
          <ol className="max-w-2xl space-y-3 text-lg">{m.rules.map((r, i) => <li key={r} className="flex gap-3.5"><span aria-hidden className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border-2 border-[var(--edge)] bg-hi font-display text-sm font-extrabold text-hi-ink">{i + 1}</span><span>{r}</span></li>)}</ol>
        </section>

        {SETTINGS[m.id]?.length ? (
          <section aria-labelledby="var-h">
            <h2 id="var-h" className="mb-3 font-display text-3xl font-extrabold">House rules you can set</h2>
            <ul className="flex flex-wrap gap-2">
              {SETTINGS[m.id]!.map((f) => (
                <li key={f.key} className="rounded-full border-2 border-rule px-3 py-1 text-sm font-semibold">{f.label}</li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="top-h">
          <h2 id="top-h" className="mb-3 font-display text-3xl font-extrabold">Top players</h2>
          {!board?.entries.length ? (
            <p className="text-ink-2">No ranked games yet. Win one and your name goes here.</p>
          ) : (
            <ol className="max-w-md space-y-2">
              {board.entries.slice(0, 5).map((e) => (
                <li key={e.user.username} className="flex items-center gap-3">
                  <span className="w-6 font-hand text-2xl font-bold text-ink-3">{e.rank}</span>
                  <Avatar avatar={e.user.avatar} size={32} />
                  <Link to={`/u/${e.user.username}`} className="name flex-1 font-semibold">{e.user.displayName}</Link>
                  <span className="text-sm text-ink-2">{e.value} wins</span>
                </li>
              ))}
            </ol>
          )}
        </section>
        </div>
      </div>
    </div>
  );
}
