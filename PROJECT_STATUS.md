# Project status

_Last updated: 25 Dec 2026_

## Summary

32 games are implemented and playable in real-time multiplayer on the server-authoritative engine: the 26 from the brief plus Connect 4, Type Racer, Typing Test, Wordle Race, Sequence Memory and Trump Cards (Guess the Drawing was upgraded into Skribbl). Registered players earn and spend coins (wallet, daily rewards, Tuck Shop cosmetics, friendly stakes in private rooms). The app has had a production-hardening pass (dependency upgrades, strict CSP, caching, compression, installable manifest). Games added after the MVP are verified by unit tests and browser smoke tests; they have had less long-form play-testing than the original 8, so expect balance tweaks.

Release 0.4.0 (25 Dec 2026) adds new avatars, chakri packets, a rebuilt shop, celebrations for every game, a recorded announcer, friend-written Truth or Dare, call links, bug reports and more; see CHANGELOG.md. The site is not on a public address yet.

Release 0.3.0 (24 Dec 2026) added the new look, the card album, Trump Cards and the school ID card; see CHANGELOG.md.

## Test results

| Suite | Command | Result |
| --- | --- | --- |
| Engine unit + fuzz tests | `npm test -w @recess/shared` | **264 passed** (every bot plays every game to the end) |
| Backend integration, multiplayer, economy, attack and moderation tests | `npm test -w @recess/server` | **94 passed** |
| Web logic (Pick for us) | `npm test -w @recess/web` | **2 passed** |
| Browser E2E (Playwright, Chrome), production build | `npm run test:e2e` | **89 passed** in one run; one test and a small fix came after it, and the 27 tests around them pass |
| Every game played start to finish in Chrome, laptop and phone sizes, then its replay opened | `npm run test:full -w @recess/web` | **32 of 32** games, **24 of 24** replays, no page errors |
| Upgrade of an existing embedded (PGlite) database with data | one-off script | passed |
| Backup, restore into an empty database, row counts compared | `scripts/backup.sh` | passed |
| Same checks as for a public site, against a local production build with Redis and a restricted database role | `npm run verify` | **13 of 13** |
| Every game with a player who never moves (720 simulated matches) | one-off script | all finish |
| Production-mode E2E (HTTPS, 0.1 CPU / 512 MB container), 23 Dec build, not repeated since | `E2E_BASE_URL=… npm run test:e2e` | **34 passed** |
| Public-address check, same container, 23 Dec build | `npm run verify -- https://site` | **13 of 13 passed** |
| Replacing / killing the server mid-game | two containers | game continued and saved both times |
| Dependency audit (production) | `npm audit --omit=dev` | **0 vulnerabilities** |
| Strict TypeScript, all packages | `npm run typecheck` | clean |
| Production builds | `npm run build` | clean |

What's covered:
- **Engine**: win/draw detection, scoring, extra turns, timeouts, forfeits, hidden information, invalid and out-of-turn actions, team play, knockout brackets, duplicate detection and dispute resolution. Every game is fuzzed with 400 random actions to prove rejected actions never mutate state and every game can finish on timers alone.
- **Backend**: registration/login/logout, duplicate usernames and emails, input validation, guest mode and guest→account upgrade, password reset (single-use, revokes sessions), no password hashes or emails leaked, CSRF origin/content-type checks, unauthenticated sockets, invalid room codes, host-only controls, ready checks, spectators, full games with result + stats + XP + achievements + leaderboard persistence, idempotent duplicate actions, 12 simultaneous conflicting moves, hidden picks never leaked, refresh/reconnect, forfeit after the grace period, **room restore after a server restart**, matchmaking, friends/invites/presence, blocks preventing room joins, reports, every leaderboard scope.
- **Economy (server)**: welcome balance, daily reward once per day, guests refused, buying checks price and ownership, equipping only owned items, cosmetics visible to others in the room, premium avatars require ownership, match coins + first-win bonus once a day + reward breakdown, daily cap, stake escrow and payout to the winner, stakes refused for public rooms / guests / players who can't afford it (taking nothing from anyone), orphaned stakes refunded.
- **Newest games (engine)**: Connect 4 gravity and diagonals; Type Racer order/exact-match checks, server-timed WPM and a bot-speed limit; Typing Test marking and solo mode; Wordle colouring with repeated letters and hidden opponent letters; Sequence Memory show/hide, growth and lives; Skribbl custom words, word choices, rounds, fills, likes and hints.
- **New games (engine)**: Ludo cuts, blocks, bonus rolls and three-sixes; Snake and Ladder exact finish and bounce; Tambola ticket validity and false-claim strikes; hidden information in Hangman, 20 Questions, Memory, Tambola, Whispers, Would You Rather and Guess the Drawing; Paper Football bounces and stuck positions; physics determinism, pocketing and fouls in Carrom; Goli captures; Stapoo throw/hop rules; Kabaddi touches, tackles, revivals and lona; Kho Kho lane and direction rules and Kho hand-over; Lagori scatter, biggest-first rebuild and ball hits.
- **New games (server)**: Truth or Dare rooms are forced private and refused by Quick Play; a real-time Kabaddi raid advances on server ticks with no further input.
- **New games (browser)**: every new game is started between two (Chinese Whispers: three) browser sessions and at least one real move is made through the UI, with checks for crashes and malformed actions; large boards are checked for horizontal overflow on a 390px phone.
- **E2E**: landing demo, invalid codes, two browsers (one mobile) playing Tic Tac Toe to a result with chat and rematch, Hand Cricket toss + bat/bowl + a ball, NPAT scoring with a shared answer, RPS best of 3, no horizontal overflow on phone-sized screens.

Manually reviewed in a browser via screenshots: landing (light, dark, mobile), home, library, lobby (desktop and mobile), Hand Cricket, Dots and Boxes, SOS, Word Chain, Dumb Charades (actor and guesser), results, profile, leaderboards, and every one of the 18 new game boards (plus Ludo, Carrom, Kabaddi, Tambola and Guess the Drawing on a phone).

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
- Snake and Ladder: classic or random board, exact-finish bounce, six rolls again, 2–6 players
- Ludo: 2–4 players, server dice, cuts, safe stars, blocks, bonus rolls, home column, auto-move
- Memory Cards: 8/12/18 pairs, 2–6 players, match-and-go-again, peek on a miss
- Hangman: players take turns setting words or random words by category, solve attempts, lives by difficulty
- Paper Football: configurable pitch, bounce rule, stuck = opponent scores, first to N goals; keyboard controls
- Would You Rather: four packs plus host-written questions, secret votes, predict-the-majority scoring
- 20 Questions: secret by category or random, yes/no/sometimes answers, guesses, rotating answerer
- Tambola: valid 3×9 tickets (1–3 each), automatic calling, Early Five / lines / Full House, false-claim strikes, optional auto-mark and read-aloud
- Chinese Whispers: 3–12 players, parallel chains, timed peek, reveal and vote for the funniest line, profanity filtered
- Truth or Dare: private rooms only, mild and bold packs plus custom prompts (filtered), skips, group vote on whether it was done
- Antakshari: two teams, last-letter rule, the other team judges each line, no repeats
- Guess the Drawing: live canvas with colours, pen sizes, undo and clear; word choice of three; letter hints; close-guess hints; time-based scoring
- Carrom: 2 or 4 players (partners), server physics, queen and cover, striker foul returns a coin, slingshot or slider aiming, board rotates to your side
- Goli: marbles in a ring, shoot from the edge, keep shooting while your shooter stays inside, most marbles wins
- Stapoo (hopscotch): hold-to-swing throw with wobble, then timed hops that must skip the stone's box, boxes 1–8
- Kabaddi: real-time raids, breath timer, touches and tackles, revivals, lona
- Kho Kho: real-time chase with the centre-lane and no-turning-back rules, Kho hand-over, innings swap
- Lagori: throw at the seven-stone pile, then rebuild biggest-first while seekers hit you with the ball

- Connect 4: 7×6, 8×7 or 9×7, drop animation, winning line, keyboard 1–9
- Type Racer: same passage for everyone, start lights, cars on a track, server-measured WPM, paste blocked, bot-speed limit
- Typing Test: 15–120 s runs, solo personal bests or racing friends on the same words, live WPM and accuracy
- Wordle Race: same secret word for everyone, 6 guesses, standard colouring, opponents' colour-only boards, multi-round scoring with first-solver bonus
- Sequence Memory: 3×3 or 4×4, three speeds, lives, solo or last-memory-standing
- Skribbl (upgraded Guess the Drawing): up to 12 players, 1–5 rounds, 1–5 word choices, 0–4 hints, host's custom words (or only custom words), fill bucket, likes/dislikes

**Coins and cosmetics**
- Wallet for registered players (100 coins to start); coins for every match (scaled by game length, doubled on the featured game of the day), +50 first win of the day, daily-challenge, level-up and achievement coins; 600-coin daily cap on match coins; no coins for matches under 25 s
- 7-day login calendar with a pop-up on Home; streak resets if you miss a day
- The Tuck Shop: 31 cosmetic items across avatars, frames, name colours, dice, card backs and win celebrations, with rarity, previews, buy confirmation and equip/unequip; coin history
- Friendly stakes in private rooms (10, 25, 50 or 100 each, winner takes the pot, draws refund), with escrow and automatic refunds
- Reward panel after every match with an itemised breakdown; coin balance in the navigation updates live
- 8 new achievements (20 total) and 9 new daily challenges, all paying coins

**Feel and polish**
- Win celebrations everyone in the room sees (sparkles free; confetti, fireworks, emoji rain, chalk dust and crown in the shop)
- "3 · 2 · 1 · Go!" start countdown, animated turn banner, score pop, staggered library, game covers that come alive on hover
- Floating emoji reactions in rooms
- Coin jingle, coin bursts and count-up animations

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

**Production readiness**
- Upgraded vulnerable production dependencies: `zod` 4, `drizzle-orm` 0.45, `@fastify/static` 11, `nodemailer` 11 (`npm audit --omit=dev`: 0 vulnerabilities)
- Strict Content-Security-Policy (no inline or third-party scripts), HSTS on HTTPS, `frame-ancestors 'none'`
- Brotli/gzip compression; fingerprinted assets cached for a year, HTML never cached
- Installable web app (manifest, icons), social share image and tags, robots.txt

- `render.yaml` blueprint for a free Render web service + Neon PostgreSQL; public URL picked up automatically from `RENDER_EXTERNAL_URL`
- Production refuses to start without a real `DATABASE_URL` (the embedded PGlite database is for local development only)
- 18+ confirmation required for guests and accounts, enforced on the server; plain-language Terms and privacy page at `/legal`
- Self-serve permanent account deletion in Settings

**Bots, gear and polish (24 Dec 2026)**
- Bots for all 32 games with hidden, per-player adaptive skill; quick play finds a real person first, then offers a bot; hosts can add bots to a lobby
- Display names unique regardless of case, spacing or punctuation, with live checking and suggestions; the names of guests gone for two days are released
- 93 pieces of game gear and per-game mastery with five tiers
- “Versus” opening, step-by-step tokens, weighted disc drops, drawn winning lines, fists that pump before the reveal
- On phones a running game takes the whole screen; every board is checked at 360 px wide
- Fixed: choosing a game in Home → Quick play did nothing; Kabaddi could hang when a whole team was benched after someone left; two-player Dumb Charades always tied; Quick Play could never start Chinese Whispers; the Wordle Race keyboard and the Tambola ticket ran off phone screens; Goli could freeze when a marble stopped touching another; Rock Paper Scissors gear wasn’t shown on the board
- Fairer rules: Goli allows two shots in a row and one on the break (going first won 85% of simulated games, now 48%); Stapoo allows two boxes a turn and finishes the round; a level Kho Kho match goes to the faster chase

**Security, moderation and replays (24 Dec 2026, version 0.2.0)**
- See [CHANGELOG.md](CHANGELOG.md), [AUDIT.md](AUDIT.md) and [SECURITY_AUDIT.md](SECURITY_AUDIT.md)
- Replay sizes measured over 25 finished games: 2.5 kB on average, Carrom the largest at 20 kB, so a thousand games take roughly 2.5–5 MB for 30 days

## In progress

**Public deployment: prepared, not done.** The configuration and guide (`DEPLOYMENT.md`) are ready and tested in a container with Render's free limits, but the site has not been deployed to Render. `docker build` itself hasn't been run either (Docker Hub was unreachable here); its steps were run by hand. It counts as deployed once `npm run verify` passes against the public address.

Nothing else half-finished is shipped. Items below are not started.

## Pending

See [ROADMAP.md](ROADMAP.md).

## Known limitations and bugs

- **Bot strength is tuned by simulation, not by people.** Strong bots beat weak ones in every game, but how fast they adapt will need adjusting after real play.
- **Bots in talking games are basic.** They answer 20 Questions only for questions they recognise (the board suggests some), and know a fixed set of songs, charades and drawings.
- **Single instance only.** Live rooms are in process memory; with two instances behind a load balancer, players in the same room could land on different nodes.
- **Google sign-in and SMTP email are implemented but not exercised against the real providers** (no credentials in this environment). Both stay hidden or fall back gracefully until configured.
- **Name Place Animal Thing doesn't dictionary-check answers.** Only the starting letter is validated automatically; everything else is decided by peer challenges and the host, as on paper.
- Guest games produce match history but no XP, stats or leaderboard entries (by design). Inactive guest accounts are cleaned up after 14 days.
- Profanity masking is a small word list; reports and moderators do the real work. This also applies to Chinese Whispers lines, Guess the Drawing guesses and custom Truth or Dare prompts.
- **Real-time games have no client-side prediction.** Movement is simulated on the server at ~15 Hz and smoothed on screen; above roughly 150 ms of latency your own player lags behind your input. On Render's free plan (Singapore) this is fine for players in India and nearby, noticeably laggy from far away.
- **Playground games are simplified top-down versions**, not full sports simulations: Kabaddi has no bonus line or super tackle, Kho Kho has one active chaser with sitting squares, Lagori's opening throw is a single aimed throw rather than a free-for-all. Carrom has no "thumbing" and no due-coin penalties beyond returning a coin on a striker foul.
- **Antakshari can't hear you.** Teams sing out loud on their own call (or in the same room) and type the first line; the other team votes on whether it counts.
- **The brief suggested Phaser for the playground games; they are built with SVG and server-side simulation instead**, which keeps every game server-authoritative and avoids a second rendering engine. Phaser could still be added later for richer animation.
- **Coins are a play-only currency.** They can't be bought or cashed out, so friendly stakes aren't gambling with money. If real-money purchases of coins are ever added, stakes must be removed or reviewed by a lawyer first.
- **Coin farming between friends is limited, not impossible.** The 25-second minimum and the daily cap stop the cheap tricks, but two people could still play many short-ish games together to hit the cap each day. The moderation desk flags it.
- Sequence Memory sends the sequence to clients while it's being shown, so a modified client could record it. That's inherent to the game (you're meant to see it); it only matters for leaderboard bragging.
- Arena games are best on a laptop (keyboard). On phones they use an on-screen thumbstick.
- Playwright tests were run against a system Chrome (`CHROME_PATH`) in this environment; CI should run `npx playwright install chromium` first.
- **Replays** aren't kept for a game that was running when the server restarted, and don't show turning points.
- **Moderation needs a person.** Nobody has the role until you grant it (DEPLOYMENT.md), and reports wait until someone reads them.
- **CI is written but hasn't run on GitHub yet**: the code hasn't been pushed from here.
