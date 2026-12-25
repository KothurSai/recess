import { Footer } from '@/components/Footer';
import { useMemo, useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import { findLine, getGame, listGameMeta, type GameMeta } from '@recess/shared';
import { Button, Logo } from '@/components/ui';
import { GameCover } from '@/components/GameCover';
import { JoinRoomModal } from '@/components/PlayActions';
import { ThemeToggle } from '@/components/ThemeToggle';
import { TicTacToeGrid } from '@/games/TicTacToeBoard';
import { api } from '@/lib/api';
import { reducedMotion, spring } from '@/lib/motion';
import { useGames } from '@/lib/queries';
import { play } from '@/lib/sound';
import { useMe } from '@/stores/auth';

/** The hand you're dealt when you arrive: one favourite from every corner of the playground. */
const HAND = ['antakshari', 'ludo', 'hand-cricket', 'kabaddi', 'carrom', 'goli', 'name-place-animal-thing'];

export default function Landing() {
  const [joinOpen, setJoinOpen] = useState(false);
  const navigate = useNavigate();
  const { data: me } = useMe();
  const start = () => navigate(me ? '/home' : '/login?as=guest');
  const all = listGameMeta();
  const hand = HAND.map((id) => getGame(id)?.meta).filter((g): g is GameMeta => !!g);
  return (
    <div className="min-h-dvh bg-paper">
      {/* One big printed label: sun rays, painted lettering, and a hand of cards coming up from the bottom edge. */}
      <div className="hero relative isolate overflow-hidden border-b-[3px] border-[#17204a] bg-[#2f63e6]">
        <div aria-hidden className="hero-rays absolute inset-0 -z-10" />
        <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 text-[#fff6e0]">
          <Logo />
          <nav className="hero-nav flex items-center gap-1 sm:gap-2" aria-label="Main">
            <Link to="/games" className="hidden rounded-lg px-3 py-2 font-bold hover:bg-white/15 sm:block">Games</Link>
            <Link to="/leaderboards" className="hidden rounded-lg px-3 py-2 font-bold hover:bg-white/15 sm:block">Leaderboards</Link>
            <ThemeToggle />
            <Link to={me ? '/home' : '/login'} className="rounded-lg px-3 py-2 font-bold hover:bg-white/15">{me ? 'Home' : 'Sign in'}</Link>
          </nav>
        </header>
        <section className="mx-auto max-w-7xl px-5 pt-8 text-center sm:pt-10">
          <h1 className="poster text-[clamp(3rem,9.4vw,8.2rem)]">
            Your childhood.
            <br />
            One more round.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-lg font-medium leading-relaxed text-white sm:text-xl">
            {all.length} games from the back bench and the playground, live with your friends on any phone or laptop.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Button size="lg" variant="highlight" onClick={start}>{me ? 'Back to the playground' : 'Play now, no sign-up'}</Button>
            <button onClick={() => setJoinOpen(true)} className="press inline-flex h-14 items-center rounded-xl bg-[#fff6e0] px-7 text-lg font-bold text-[#17204a]">I have a room code</button>
          </div>
        </section>
        <Hand cards={hand} />
      </div>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 lg:grid-cols-[1fr_1.05fr]" aria-labelledby="warm-h">
          <DemoBoard />
          <div>
            <h2 id="warm-h" className="font-display text-5xl font-extrabold sm:text-6xl">Warm up while your friends wake up</h2>
            <p className="mt-4 max-w-lg text-lg text-ink-2">Beat the pencil, then bring the class. A round takes three steps:</p>
            <ol className="mt-7 space-y-5">
              {[
                ['Pick a game', 'Set the rules the way your class played them: overs, board size, categories.'],
                ['Share the code', 'Six letters, any device. Nobody has to install or sign up.'],
                ['Play live', 'The server keeps score and keeps everyone honest. Nobody around? The regulars will play you.'],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-4">
                  <span className="press press-sm grid size-11 shrink-0 place-items-center rounded-full bg-hi font-display text-xl font-extrabold text-hi-ink">{i + 1}</span>
                  <div>
                    <h3 className="font-display text-xl font-bold">{t}</h3>
                    <p className="text-ink-2">{d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-y-[3px] border-[#17204a] bg-[#17204a] py-16 text-[#fff6e0]" aria-labelledby="games-h">
          <div className="mx-auto max-w-7xl px-5">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="games-h" className="font-display text-5xl font-extrabold sm:text-6xl">The full deck</h2>
                <p className="mt-2 text-lg opacity-85">Every game is a card. Play it once and it’s yours to keep.</p>
              </div>
              <Link to="/games" className="font-bold underline decoration-2 underline-offset-4">See every game</Link>
            </div>
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 sm:gap-4 lg:grid-cols-8">
              {all.map((g, i) => (
                <li key={g.id} className={clsx(i >= 15 && 'max-sm:hidden')}>
                  <Link to={`/games/${g.id}`} aria-label={g.name} className="block"><GameCover meta={g} tilt={[-1.4, 0.8, -0.5, 1.3][i % 4]} /></Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 lg:grid-cols-[1.1fr_1fr]" aria-labelledby="keep-h">
          <div className="min-w-0">
            <h2 id="keep-h" className="font-display text-5xl font-extrabold sm:text-6xl">Play it. Keep it. Make it gold.</h2>
            <p className="mt-4 max-w-lg text-lg text-ink-2">Fill an album of {all.length} cards. Keep playing a game and its card earns a bronze, silver and then gold edge. Then deal the deck and battle with it in Trump Cards.</p>
            <p className="mt-4 max-w-lg text-lg text-ink-2">Nothing here can be bought with real money.</p>
          </div>
          <div className="flex min-w-0 justify-center">
            {(['sos', 'kabaddi', 'goli'] as const).map((id, i) => <div key={id} className="-mx-3 w-[34%] max-w-48" style={{ zIndex: i }}><GameCover meta={getGame(id)!.meta} tilt={[-8, 0, 8][i]} foil={(i + 1) as 1 | 2 | 3} /></div>)}
          </div>
        </section>

        <LiveNow />

        <section className="mx-auto max-w-6xl px-5 py-20 text-center">
          <p className="headline mx-auto max-w-3xl font-display text-5xl font-extrabold sm:text-7xl">The bell’s about to ring. Get one more game in.</p>
          <div className="mt-8 flex justify-center gap-3">
            <Button size="lg" variant="highlight" onClick={start}>Start playing</Button>
            {!me && <Button size="lg" variant="secondary" onClick={() => navigate('/register')}>Create an account</Button>}
          </div>
        </section>
      </main>

      <div className="mx-auto max-w-6xl px-5 pb-12"><Footer className="!mt-0" /></div>
      <JoinRoomModal open={joinOpen} onClose={() => setJoinOpen(false)} />
    </div>
  );
}

/** Cards dealt into an arc along the bottom edge; the one you point at comes up. */
function Hand({ cards }: { cards: GameMeta[] }) {
  const still = reducedMotion();
  const mid = (cards.length - 1) / 2;
  return (
    <ul className="hand mx-auto mt-10 flex max-w-6xl justify-center px-4 sm:mt-12" aria-label="A few of the games">
      {cards.map((g, i) => {
        const off = i - mid;
        return (
          <motion.li
            key={g.id}
            className={clsx('hand-card relative', Math.abs(off) > 2 && 'max-md:hidden', Math.abs(off) > 1 && 'max-sm:hidden')}
            style={{ zIndex: 10 - Math.abs(off) }}
            initial={still ? false : { y: 420, x: -off * 90, rotate: 0 }}
            animate={{ y: Math.abs(off) ** 1.7 * 11, x: 0, rotate: off * 5.5 }}
            whileHover={still ? undefined : { y: Math.abs(off) ** 1.7 * 11 - 46, rotate: off * 2, zIndex: 20, transition: spring.settle }}
            transition={{ ...spring.heavy, delay: 0.15 + i * 0.07 }}
          >
            <Link to={`/games/${g.id}`} aria-label={g.name} className="block"><GameCover meta={g} /></Link>
          </motion.li>
        );
      })}
    </ul>
  );
}

/** Real-time numbers only; no invented testimonials. */
function LiveNow() {
  const { data: live } = useQuery({ queryKey: ['live'], queryFn: () => api<{ online: number; rooms: number; playing: number }>('/api/stats/live'), refetchInterval: 30_000 });
  const { data } = useGames();
  const popular = (data?.games ?? []).filter((g) => g.plays30d > 0).sort((a, b) => b.plays30d - a.plays30d).slice(0, 3);
  // A row of zeros helps nobody. Say something true and useful instead.
  if (!live?.online && !popular.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-5" aria-labelledby="live-h">
      <div className="panel flex flex-wrap items-center justify-between gap-x-12 gap-y-5 p-7 sm:p-9">
        <h2 id="live-h" className="font-display text-4xl font-extrabold">On the playground now</h2>
        {!!live?.online && (
          <div className="flex gap-9">
            {([['online', live.online], ['games on', live.playing], ['open rooms', live.rooms]] as const).map(([l, n]) => <p key={l}><span className="block font-display text-5xl font-extrabold leading-none">{n}</span><span className="text-ink-2">{l}</span></p>)}
          </div>
        )}
        {popular.length > 0 && <p className="w-full text-lg text-ink-2">Most played this month: {popular.map((g) => g.name).join(', ')}.</p>}
      </div>
    </section>
  );
}

/** Playable single-player Tic Tac Toe against a simple bot, entirely client-side. */
function DemoBoard() {
  const [board, setBoard] = useState<(0 | 1 | null)[]>(Array(9).fill(null));
  const [score, setScore] = useState({ you: 0, pencil: 0 });
  // The pencil is about to move: no more X's until it has.
  const [thinking, setThinking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const busy = useRef(false); // two taps can land before React re-renders
  useEffect(() => () => clearTimeout(timer.current), []);
  const line = useMemo(() => {
    for (let i = 0; i < 9; i++) {
      const l = board[i] !== null ? findLine(board, 3, 3, i) : null;
      if (l) return { l, who: board[i] };
    }
    return null;
  }, [board]);
  const full = board.every((c) => c !== null);
  const over = !!line || full;

  const botMove = (b: (0 | 1 | null)[]) => {
    const empty = b.flatMap((v, i) => (v === null ? [i] : []));
    const tryWin = (mark: 0 | 1) => empty.find((i) => findLine(b.map((v, k) => (k === i ? mark : v)), 3, 3, i));
    // Win, else usually block, else a good square, not always the same one. Beatable on purpose.
    return tryWin(1) ?? (Math.random() < 0.85 ? tryWin(0) : undefined) ?? (b[4] === null && Math.random() < 0.5 ? 4 : empty[Math.floor(Math.random() * empty.length)]);
  };

  const place = (cell: number) => {
    if (over || busy.current || board[cell] !== null) return;
    play('move');
    const b = board.slice();
    b[cell] = 0;
    if (findLine(b, 3, 3, cell)) {
      setBoard(b);
      setScore((s) => ({ ...s, you: s.you + 1 }));
      play('win');
      return;
    }
    if (b.every((c) => c !== null)) return setBoard(b);
    setBoard(b);
    busy.current = true;
    setThinking(true);
    timer.current = setTimeout(() => {
      busy.current = false;
      setThinking(false);
      const m = botMove(b);
      if (m === undefined) return;
      const b2 = b.slice();
      b2[m] = 1;
      setBoard(b2);
      if (findLine(b2, 3, 3, m)) {
        setScore((s) => ({ ...s, pencil: s.pencil + 1 }));
        play('lose');
      }
    }, 380);
  };

  return (
    <motion.div initial={{ rotate: 0, opacity: 0, y: 20 }} animate={{ rotate: -1.5, opacity: 1, y: 0 }} transition={{ type: 'spring', damping: 18, delay: 0.1 }} className="panel relative mx-auto w-[94%] max-w-md p-6 sm:p-8">
      <span aria-hidden className="absolute -top-3 left-10 h-6 w-24 rotate-2 rounded-sm bg-hi/80" />
      <div className="mb-4 flex items-baseline justify-between">
        <p className="font-display text-xl font-bold">Warm up: you vs the pencil</p>
        <p className="font-hand text-2xl font-bold">
          {score.you}–{score.pencil}
        </p>
      </div>
      <div className="flex justify-center">
        <TicTacToeGrid board={board} size={3} winLine={line?.l ?? null} canPlay={!over && !thinking} onPlace={place} />
      </div>
      <div className="mt-4 flex min-h-10 items-center justify-between">
        <p className="font-hand text-2xl">{line ? (line.who === 0 ? 'You got it!' : 'The pencil wins this one.') : full ? 'Draw. Classic.' : 'You’re X. Tap a square.'}</p>
        {over && (
          <Button size="sm" variant="secondary" onClick={() => setBoard(Array(9).fill(null))}>
            Again
          </Button>
        )}
      </div>
    </motion.div>
  );
}
