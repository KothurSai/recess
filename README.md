# RECESS

**Your childhood. One more round.**

RECESS brings back the games people played on the last page of their notebooks, at home and in the playground. Everything is real-time multiplayer: create a room, share a six-letter code, play.

**32 games, all playable:**
- **Notebook**: Hand Cricket, Name Place Animal Thing, Tic Tac Toe, Dots and Boxes, SOS, Hangman, Paper Football
- **Board**: Snake and Ladder, Ludo, Memory Cards, Tambola, Carrom, Connect 4
- **Word**: Word Chain, Wordle Race, Type Racer, Typing Test (solo or with friends)
- **Party**: Rock Paper Scissors, Dumb Charades, Would You Rather, 20 Questions, Chinese Whispers, Truth or Dare (private rooms only), Antakshari, Skribbl, Sequence Memory, Trump Cards
- **Playground**: Goli (marbles), Stapoo (hopscotch), Kabaddi, Kho Kho, Lagori (real-time, keyboard or on-screen thumbstick)

**Coins** (registered players): earn them by playing (more for wins and longer games, double on the featured game of the day, +50 for your first win each day), from a 7-day login calendar, daily challenges, level-ups and achievements. Spend them in the Tuck Shop on avatars, avatar frames, name colours, dice, card backs and win celebrations that everyone in the room sees. Friends can also play for coins in private rooms: everyone puts in the same stake (10–100) and the winner takes the pot. Coins can't be bought or cashed out, and nothing in the shop changes how a game plays.

- One shared, server-authoritative game engine: turn-based, physics-shot and real-time games all run on the server
- Private rooms with codes and invite links, public rooms, and Quick Play matchmaking that looks for a real opponent first
- Bots for all 32 games: offered when nobody else is free (after 12 seconds by default), or added to a room by the host. Always labelled, always playing by the same rules, and they adjust to each player
- Unique player names, checked as you type
- Guest mode (no sign-up) plus accounts with email/password and optional Google sign-in
- Friends, invites, direct challenges, online presence, blocking and reporting
- Replays of finished turn-based games, with an optional share link
- Chakris: 128 spinning discs, four for each game, from packets you earn by playing. Odds are shown, there are no duplicates, and packets are never sold
- Three celebrations for every game (96 in all) with a recorded announcer, and a “beat me” poster to share a win
- 32 original avatars, plus a champion's medallion for each game
- Tuck Shop with a fitting room: tables, move effects, name plates, sound packs, finishers and gear that show up in real games
- Attendance streak with an automatic sick note, friend streaks, and “Almost there” goals ([the research behind them](docs/ENGAGEMENT.md))
- Video call link for private rooms ([how to add one-tap calls](docs/VIDEO_CALLS.md))
- Bug reports from players, read on the moderation desk
- Card album: every game is an illustrated collectible card; finish a game to get it, keep playing for a bronze, silver and gold edge
- School ID card you can save or share as a picture
- “Pick for us”: a random game and house rule for groups that can’t decide
- Two-step sign-in, a list of signed-in devices, data download, account deletion
- Moderation desk: reports with evidence, mutes, suspensions, appeals, unusual-pattern flags
- XP, levels, 22 achievements, per-game mastery (five tiers), daily challenges, win streaks, match history
- Coin economy: wallet, daily rewards, shop with 31 general items plus three pieces of gear for each game (96), one of them earned by mastering that game, friendly stakes in private rooms, full coin history
- Emoji reactions, win celebrations, a “versus” opening and animated rewards
- Installable on phones (web app manifest), strict Content-Security-Policy, Brotli compression
- Weekly, seasonal, all-time, friends and per-game leaderboards
- Reconnects into a running game after a refresh, network drop or even a server restart
- Light "exercise book" and dark "chalkboard" themes, synthesized sound effects, mobile-first

See [CHANGELOG.md](CHANGELOG.md) for what changed, [ROADMAP.md](ROADMAP.md) for what's next, [SECURITY.md](SECURITY.md) and [SECURITY_AUDIT.md](SECURITY_AUDIT.md), [AUDIT.md](AUDIT.md), [PROJECT_STATUS.md](PROJECT_STATUS.md) for what's done and what's next, and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the engine and multiplayer sync work. [docs/SPEC.md](docs/SPEC.md) is the complete build specification: every screen, rule, number and data list needed to rebuild the app.

## Technology

| Layer | Choice |
| --- | --- |
| Monorepo | npm workspaces: `packages/shared`, `apps/server`, `apps/web` |
| Shared engine | TypeScript, Zod. Pure deterministic game state machines used by both server and client |
| Backend | Node 20+, Fastify 5, Socket.IO 4 |
| Database | PostgreSQL 16 via Drizzle ORM (SQL migrations in `apps/server/drizzle`) |
| Ephemeral state | Redis (optional, falls back to in-memory) |
| Frontend | React 19, Vite 6, Tailwind CSS 4, Framer Motion, Zustand, TanStack Query, React Router 7 |
| Tests | Vitest (engine + backend integration + Socket.IO multiplayer), Playwright (browser E2E) |

**Why Drizzle instead of Prisma?** The brief preferred Prisma. Drizzle gives the same typed, migration-based Postgres workflow without a native query-engine binary to download, which keeps installs and Docker images simpler and works in locked-down build environments. The schema lives in `apps/server/src/db/schema.ts`.

## Getting started

### Quick start (nothing else to install)

Requirements: Node 20+.

```bash
npm install
npm run dev
```

Open http://localhost:5173. With no `DATABASE_URL` set, the API uses **PGlite**, an embedded Postgres stored in `apps/server/.data/`, and keeps live rooms in memory. It's the same schema and SQL as production, but it's for local development only.

### With real PostgreSQL (and optionally Redis)

```bash
npm install

# 1. Database
createuser -P recess            # password: recess (or use your own and edit DATABASE_URL)
createdb -O recess recess

# 2. Configuration
cp .env.example apps/server/.env   # edit values as needed

# 3. Create tables + reference data (also runs automatically when the server starts)
npm run db:migrate

# 4. Run API (:4000) and web app (:5173) together
npm run dev
```

Open http://localhost:5173. Vite proxies `/api` and `/socket.io` to the API, so cookies are same-origin in development.

To try multiplayer on one machine, open a second browser profile or a private window, play as a guest in each, and share the room code.

### Without installing Postgres/Redis locally

```bash
docker compose up --build
```

This builds the single-service image and starts Postgres and Redis. The app is on http://localhost:4000.

## Environment

All variables are documented in [.env.example](.env.example). The important ones:

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes in prod | Postgres connection string. Unset = embedded PGlite for local dev |
| `WEB_ORIGIN` | yes in prod | Public URL(s) of the web app, comma-separated. Used for CORS and the Socket.IO origin check |
| `API_URL` | yes in prod | Public URL of the API (OAuth callback) |
| `REDIS_URL` | no | Enables restart-safe live rooms. Without it, rooms live in process memory |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | no | Google sign-in button only appears when both are set |
| `SMTP_URL` | no | Password-reset email. In development the link is printed to the server console instead |
| `ENCRYPTION_KEY` | yes in prod | 32+ characters. Protects two-step sign-in secrets; without it that feature and the moderation desk are off |
| `TRUST_PROXY` | behind your own proxy | Number of proxies in front. Not needed on Render |
| `SERVE_WEB_DIST` | no | Path to `apps/web/dist` to serve the SPA from the API |
| `VITE_API_URL` | no | Web build only: set when the web app is hosted separately from the API |

No secrets are committed. Integrations that need credentials (Google, SMTP) are fully implemented but stay off until configured, and the UI says so rather than pretending.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Shared package in watch mode, API with reload, Vite dev server |
| `npm run build` | Build shared, server (`apps/server/dist`) and web (`apps/web/dist`) |
| `npm start` | Run the built API |
| `npm run typecheck` | Strict TypeScript across all packages |
| `npm test` | Engine unit tests + backend integration and multiplayer tests |
| `npm run test:e2e` | Playwright browser tests (starts the dev servers if needed) |
| `npm run test:full -w @recess/web` | Plays all 32 games to the end in Chrome, then opens each replay |
| `npm run staff -- <username> <role>` | Make someone a moderator or admin |
| `npm run secrets` | Check tracked files for secrets |
| `npm run db:migrate` | Apply migrations and upsert games/achievements |
| `npm run db:generate` | Generate a new migration after editing the schema |

### Testing notes

- Backend tests use a separate database: `TEST_DATABASE_URL` (default `postgres://recess:recess@localhost:5432/recess_test`). Create it once with `createdb -O recess recess_test`. Tests truncate it.
- E2E tests need a browser. Run `npx playwright install chromium` once, or point at an installed Chrome with `CHROME_PATH=/usr/bin/google-chrome npm run test:e2e`.

## Deployment

### Free: Render + Neon (`render.yaml` included)

Follow **[DEPLOYMENT.md](DEPLOYMENT.md)**: step-by-step setup, how to test the live site, the free limits and troubleshooting. Once it's up, `npm run verify -- https://your-site` plays real games against the public address and checks 13 things.

### Option A — single service on a paid/always-on host

One container serves the API, Socket.IO and the built web app on the same origin, which keeps cookies and WebSockets simple.

1. Provision managed Postgres (Neon, Supabase, RDS, Render…) and, ideally, managed Redis (Upstash, Render, ElastiCache).
2. Deploy the `Dockerfile` to any persistent Node host that supports WebSockets: Render, Railway, Fly.io, a VM, ECS.
3. Set `DATABASE_URL`, `REDIS_URL`, `WEB_ORIGIN=https://your.domain`, `API_URL=https://your.domain`.
4. Health check path: `/api/health`. Migrations run automatically on boot.

Run a **single instance** for now. Live rooms are held in the process (see "Scaling" in the architecture doc).

### Option B — Vercel for the web app, separate API

1. Deploy the API as in option A (without `SERVE_WEB_DIST`).
2. Import the repo into Vercel with root directory `apps/web` (config in `apps/web/vercel.json`). Set `VITE_API_URL=https://api.your.domain`.
3. On the API set `WEB_ORIGIN=https://your.domain`.
4. Put both on the same site (for example `app.example.com` and `api.example.com`) so the session cookie stays `SameSite=Lax`. Only if they're on unrelated domains, set `CROSS_SITE_COOKIES=true` (needs HTTPS, and some browsers block third-party cookies).

### Google sign-in

Create an OAuth client (Web application) in Google Cloud Console, add `${API_URL}/api/auth/google/callback` as an authorised redirect URI, and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

## Project layout

```
packages/shared/      Game engine contract, the 32 game modules, socket protocol, progression rules
apps/server/
  src/rooms/          RoomManager — authoritative rooms, timers, reconnection, persistence
  src/realtime/       Socket.IO auth, validation, rate limiting, presence, matchmaking
  src/routes/         REST: auth, social, stats/leaderboards
  src/services/       Users/sessions, friends/blocks, match recording + progression
  src/db/             Drizzle schema, migrations runner
  test/               Integration + multiplayer tests
apps/web/
  src/pages/          Landing, Auth, Home, Library, GameDetail, Room, Profile, Leaderboards, Friends, Settings
  src/games/          One lazy-loaded board per game + settings forms
  src/components/     Design-system components, layout, realtime bridge
  e2e/                Playwright tests
```

## Adding a game

1. Write a module in `packages/shared/src/games/` implementing `GameModule` (see `engine.ts`): `init`, `apply`, `deadline`, `tick`, `removePlayer`, `view`, `activePlayers`, `outcome`. For shots with physics use `physics.ts` (`simulate` returns compact replay frames); for real-time movement use `arena.ts` and set `meta.realtime`. Set `meta.privateOnly` for games that must never be public or matchmade.
2. Register it in `packages/shared/src/registry.ts`. The fuzz test in `registry.test.ts` covers it automatically.
3. Add a board component in `apps/web/src/games/` and list it in `BOARDS` and `SETTINGS` in `games/registry.tsx`. Shared pieces (dice, shot replay, slingshot aiming, thumbstick, position smoothing) are in `games/kit.tsx`.
4. Add a smoke test to `apps/web/e2e/games.spec.ts`.

The server needs no changes: rooms, timers, validation, persistence and stats work for any registered module.
