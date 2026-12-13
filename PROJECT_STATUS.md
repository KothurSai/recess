# Project status

_Last updated: 13 Dec 2026_

## Summary

The MVP is complete and verified end to end: all 8 priority games are fully playable in real-time multiplayer on a server-authoritative engine, with accounts, guest mode, rooms, matchmaking, friends, progression and leaderboards. The other 18 games from the brief are on the roadmap and are shown as "Coming soon"; none of them is marked playable.

## Test results

| Suite | Command | Result |
| --- | --- | --- |
| Engine unit + fuzz tests | `npm test -w @recess/shared` | **55 passed** |
| Backend integration + Socket.IO multiplayer | `npm test -w @recess/server` | **20 passed** (on PostgreSQL and on embedded PGlite) |
| Browser E2E (Playwright, Chrome) | `npm run test:e2e` | **7 passed** |
| Strict TypeScript, all packages | `npm run typecheck` | clean |
| Production builds | `npm run build` | clean |

What's covered:
- **Engine**: win/draw detection, scoring, extra turns, timeouts, forfeits, hidden information, invalid and out-of-turn actions, team play, knockout brackets, duplicate detection and dispute resolution. Every game is fuzzed with 400 random actions to prove rejected actions never mutate state and every game can finish on timers alone.
- **Backend**: registration/login/logout, duplicate usernames and emails, input validation, guest mode and guest→account upgrade, password reset (single-use, revokes sessions), no password hashes or emails leaked, CSRF origin/content-type checks, unauthenticated sockets, invalid room codes, host-only controls, ready checks, spectators, full games with result + stats + XP + achievements + leaderboard persistence, idempotent duplicate actions, 12 simultaneous conflicting moves, hidden picks never leaked, refresh/reconnect, forfeit after the grace period, **room restore after a server restart**, matchmaking, friends/invites/presence, blocks preventing room joins, reports, every leaderboard scope.
- **E2E**: landing demo, invalid codes, two browsers (one mobile) playing Tic Tac Toe to a result with chat and rematch, Hand Cricket toss + bat/bowl + a ball, NPAT scoring with a shared answer, RPS best of 3, no horizontal overflow on phone-sized screens.

Manually reviewed in a browser via screenshots: landing (light, dark, mobile), home, library, lobby (desktop and mobile), Hand Cricket, Dots and Boxes, SOS, Word Chain, Dumb Charades (actor and guesser), results, profile, leaderboards.

## Completed

**Games (all with server validation, timers, reconnection and results)**
- Hand Cricket: odd/even toss, bat/bowl choice, runs 0–6, wickets, innings switching, targets, overs, lives per batter, team play up to 3v3, match summaries, configurable rules
- Name Place Animal Thing: random letters without repeats, custom categories (up to 8), countdown, simultaneous hidden submissions, STOP!, duplicate detection, challenges with majority vote, host referee, multi-round totals, refresh-safe drafts
- Tic Tac Toe: 3×3 to 7×7, configurable in-a-row, move history, move timer, rematch
- Dots and Boxes: configurable grid, 2–4 players, box detection, extra turns, double-box moves
- SOS: 3×3 to 10×10, 2–4 players, multiple SOS per move, extra turns
- Rock Paper Scissors: best of 3/5/7, knockout tournament for 3–8 players with byes
- Dumb Charades: 5 prompt packs, teams or everyone-guesses, secret prompt, word-shape hints, typed guesses with lenient matching, emoji/gesture clue board, skips, quick-solve bonus
- Word Chain: three difficulty levels, 275k-word dictionary, lives, shrinking timer, no repeats

**Platform**
- Server-authoritative rooms; 6-character codes; invite links + Web Share; public/private rooms; host controls (settings, game switch, teams, kick, transfer host); ready states; spectators; chat with rate limit and profanity masking; rematch voting; return to lobby
- Quick Play matchmaking per game (respects blocks)
- Disconnect/reconnect with grace period, connection status indicator, Redis-backed room snapshots that survive restarts
- Email/password auth, sessions, password reset (SMTP or dev console), Google OAuth (needs credentials), guest mode with upgrade
- Profiles with avatar, bio, report card, per-game stats, achievements, paginated match history
- Friends, friend requests, online presence (with privacy toggle), invites, recent opponents, block, report
- XP and levels, 12 achievements, 3 daily challenges, win streaks, notifications
- Leaderboards: weekly, seasonal (quarterly), all-time, friends, per game
- Landing page with playable demo board and live (real) activity numbers; dashboard; searchable/filterable library with favourites; game detail pages; settings
- Notebook (light) and chalkboard (dark) themes, synthesized sounds with mute, reduced-motion support, keyboard focus states, mobile-first layout with bottom tabs
- Security: scrypt hashing, hashed session tokens, httpOnly cookies, CORS + origin checks, Helmet headers, REST and socket rate limits, body/payload size limits, Zod validation everywhere, log redaction
- Deployment: Dockerfile (single service), docker-compose, Vercel config for split hosting, `.env.example`, README deploy guide

**Production readiness (added for public launch)**
- `render.yaml` blueprint for a free Render web service + Neon PostgreSQL; public URL picked up automatically from `RENDER_EXTERNAL_URL`
- Production refuses to start without a real `DATABASE_URL` (the embedded PGlite database is for local development only)
- 18+ confirmation required for guests and accounts, enforced on the server; plain-language Terms and privacy page at `/legal`
- Self-serve permanent account deletion in Settings

## In progress

Nothing half-finished is shipped. Items below are not started.

## Pending (next development tasks, in suggested order)

1. **Weekly challenges.** Daily challenges are done; weekly ones need a second rotation and UI panel.
2. **Roadmap games**: Hangman, Paper Football, Antakshari, Truth or Dare (with moderated prompt packs), Chinese Whispers, Ludo, Snake and Ladder, Tambola, Memory Cards, Guess the Drawing, 20 Questions, Would You Rather. All fit the existing `GameModule` contract.
3. **Phaser playground games** (Lagori, Kho Kho, Kabaddi, Goli, Stapoo) and Carrom. These need real-time physics at a fixed server tick rather than the turn/timer model; plan a `RealtimeGameModule` variant with input buffering and client prediction.
4. **Voice/video for Dumb Charades.** Currently players act on their own video call or in the same room, or use the in-app emoji clue board. WebRTC needs a TURN server.
5. **Moderation dashboard** for reports (reports are stored with status but there is no admin UI yet).
6. **Horizontal scaling**: Redis adapter + room ownership (see docs/ARCHITECTURE.md). Run one instance until then.
7. Email verification; sync saved theme/sound settings back onto new devices (they're stored server-side but the client only reads local storage); push notifications for invites.
8. Performance profiling on low-end devices. The main JS chunk is 336 kB (103 kB gzipped); every page and game board is lazy-loaded.

## Known limitations and bugs

- **Single instance only.** Live rooms are in process memory; with two instances behind a load balancer, players in the same room could land on different nodes.
- **Google sign-in and SMTP email are implemented but not exercised against the real providers** (no credentials in this environment). Both stay hidden or fall back gracefully until configured.
- **Name Place Animal Thing doesn't dictionary-check answers.** Only the starting letter is validated automatically; everything else is decided by peer challenges and the host, as on paper.
- Guest games produce match history but no XP, stats or leaderboard entries (by design). Inactive guest accounts are cleaned up after 14 days.
- Profanity masking is a small word list, not a moderation system.
- Playwright tests were run against a system Chrome (`CHROME_PATH`) in this environment; CI should run `npx playwright install chromium` first.
