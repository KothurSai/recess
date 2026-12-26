# RECESS: complete build specification

*Your childhood. One more round.*

This document describes the whole RECESS app: what it is, how every screen looks and behaves, how the server works, and the exact rules, numbers and interface of all 32 games. It was written from the source code of version `97c4756` (24 December 2026). Someone who has only this file should be able to build the same app.

## Contents
- [0. How to use this document](#0-how-to-use-this-document)

**[Part I: the product](#part-i-the-product)**

- [1. What RECESS is](#1-what-recess-is)
- [2. Technology and project layout](#2-technology-and-project-layout)

**[Part II: the interface](#part-ii-the-interface)**

- [3. Design system](#3-design-system)
- [4. App shell and pages](#4-app-shell-and-pages)

**[Part III: the server](#part-iii-the-server)**

- [5. Architecture](#5-architecture)
- [6. Real-time protocol](#6-real-time-protocol)
- [7. HTTP API](#7-http-api)
- [8. Database](#8-database)
- [9. Accounts, names and security](#9-accounts-names-and-security)
- [10. Matchmaking](#10-matchmaking)
- [11. Bots](#11-bots)
- [12. Progress](#12-progress)
- [13. Coins](#13-coins)
- [14. Recording a match](#14-recording-a-match)

**[Part IV: the games](#part-iv-the-games)**

- [15. How to read the game chapters](#15-how-to-read-the-game-chapters)
- [16. Paper & Pen and Board games](#16-paper--pen-and-board-games)
- [17. Word games](#17-word-games)
- [18. Party games](#18-party-games)
- [19. Playground games](#19-playground-games)

**[Part V: delivery](#part-v-delivery)**

- [20. Quality rules and tests](#20-quality-rules-and-tests)
- [21. Build order](#21-build-order)
- [22. Configuration and hosting](#22-configuration-and-hosting)
- [23. Known limits of the current version](#23-known-limits-of-the-current-version)
- [24. Final acceptance checklist](#24-final-acceptance-checklist)
- [25. Safety, moderation, replays and social additions (24 Dec 2026)](#25-safety-moderation-replays-and-social-additions-24-dec-2026)
- [26. The deck: look, album, Trump Cards and ID card (0.3.0)](#26-the-deck-look-album-trump-cards-and-id-card-030)
- [27. Rewards, shop and room additions (0.4.0)](#27-rewards-shop-and-room-additions-040)
- [28. Waiting room, chat bar and quiet rooms (0.5.0)](#28-waiting-room-chat-bar-and-quiet-rooms-050)
- [29. Email confirmation and names (0.6.0)](#29-email-confirmation-and-names-060)
- [30. Finding people, lobbies, bot levels and endings (0.7.0)](#30-finding-people-lobbies-bot-levels-and-endings-070)
- [31. Shots and fresh questions (0.8.0)](#31-shots-and-fresh-questions-080)

**[Part VI: appendices (source text)](#part-vi-appendices-source-text)**

- [Appendix A. Core contracts](#appendix-a-core-contracts)
- [Appendix B. Styles](#appendix-b-styles)
- [Appendix C. Database schema](#appendix-c-database-schema)
- [Appendix D. Shop, achievements and challenges](#appendix-d-shop-achievements-and-challenges)
- [Appendix E. Prompts and word lists](#appendix-e-prompts-and-word-lists)
- [Appendix F. Game catalogue and default settings](#appendix-f-game-catalogue-and-default-settings)
- [Appendix G. What bots know](#appendix-g-what-bots-know)
- [Appendix H. Gear](#appendix-h-gear)
- [Appendix I. Bot characters](#appendix-i-bot-characters)
- [Appendix J. Pictures bots can draw](#appendix-j-pictures-bots-can-draw)
- [Appendix K. Line drawings and board geometry](#appendix-k-line-drawings-and-board-geometry)
- [Appendix L. The deck, characters, chakris, celebrations and sound](#appendix-l-the-deck-characters-chakris-celebrations-and-sound)
- [Appendix M. Environment variables and packages](#appendix-m-environment-variables-and-packages)

## 0. How to use this document

**If you are a developer or an AI model building the app:** read sections 1 to 5 first, then build in the order of section 21. Do not try to generate everything in one pass. A game is finished only when its rules, its bot, its board and its tests exist.

- "Must" statements and all numbers are exact. Copy them.
- Text in “curly quotes” or `code` that belongs to a screen is the real wording in the app.
- Distances in board games are in the units stated for that game (the drawing's own coordinate system), never pixels.
- All durations are in seconds unless `ms` is written.
- **Appendices A to L contain source text copied straight from the project** (contracts, styles, database schema, word lists, gear, bot lines, drawings). Where the prose and an appendix differ, the appendix wins.

**Standing rules for the build**

1. The server decides everything: winners, scores, turns, valid moves, timers, random results. A client only sends what the player wants to do.
2. A client is sent only what that player is allowed to see. Secrets (words, tickets, unrevealed throws, face-down cards) are removed on the server, not hidden with CSS.
3. Never hard-code secrets or API keys. Never log passwords, cookies or tokens.
4. Never show an unfinished feature as finished.
5. Every timed phase must end by itself, so an idle or missing player can never freeze a game.
6. Bots are always labelled “Bot”. Their strength is never shown.
7. Nothing bought with coins changes how a game plays. Coins cannot be bought with, or turned into, real money.

---

# Part I: the product

## 1. What RECESS is

RECESS is a free website where people play Indian school-days games together, live, from a phone or a laptop. There is nothing to install. One player makes a room, shares a six-character code or a link, and friends join from any device. People who are alone press **Quick play**, which looks for a real opponent first and offers a bot after 12 seconds if nobody turns up.

**Audience:** adults (18+) who grew up with these games. The 18+ limit exists because Indian law asks for verifiable parental consent for under-18 data; every sign-up path has a required confirmation box.

**Look:** a school exercise book by day (light theme, “Notebook”) and a blackboard by night (dark theme, “Chalkboard”).

### 1.1 Features at a glance

| Area | What it does |
|---|---|
| Games | 32 fully playable games in five categories: Paper & Pen, Word Games, Playground, Party, Board |
| Rooms | Private or public rooms with a six-character code, share link, friend invites, ready checks, host controls, up to 20 spectators, chat, emoji reactions, rematch, change game without leaving |
| House rules | Every game has settings the host can change in the lobby |
| Quick play | Finds a real opponent first, offers a bot after 12 s and keeps looking until you accept |
| Bots | 8 named bot characters that can play all 32 games, with hidden strength that follows how you are doing |
| Accounts | Guest (name and avatar only), username/email + password, optional Google sign-in, guest-to-account upgrade that keeps the seat, password reset, account deletion |
| Names | The @username is unique, checked while you type with a free one suggested; display names can be anything and shared |
| Social | Friends, requests, search, online status, recent opponents, block, report, notifications |
| Progress | XP, levels, win streaks, 22 achievements, 3 daily challenges, per-game mastery with 5 tiers |
| Leaderboards | This week, season (quarter), all time, friends; for all games or one game |
| Coins | Earned by playing; daily reward calendar; featured game pays double; friendly stakes in private rooms |
| Shop | Avatars, frames, name colours, dice, card backs, win celebrations, and 3 gear items for each of the 32 games (96 gear items) |
| Fair play | Server-side rules, replay-safe actions, rate limits, reconnect grace, forfeits |
| Recovery | Refresh or lost signal puts you back in your game; live games survive a server restart when Redis is used |
| Access | Keyboard controls for every game, screen-reader labels, reduced-motion support, 390 px phones to desktops |

### 1.2 Who can do what

| | Guest | Registered player |
|---|---|---|
| Play every game, create and join rooms, chat, bots | yes | yes |
| Match history rows | yes | yes |
| XP, levels, streaks, statistics, mastery, achievements, challenges | no | yes |
| Coins, shop, stakes | no | yes |
| Friends, invites, search | no | yes |
| Leaderboards | not listed | listed |
| Report another player | yes | yes |
| Kept for | 14 days after last use | until deleted |

### 1.3 Words used in this document

- **Room:** a table identified by a code. Its status is `lobby`, `playing` or `finished`.
- **Member:** anyone in a room. **Participant:** a member who is playing the current game. **Spectator:** a member who only watches.
- **Host:** the member who controls the room.
- **Snapshot:** the full state of a room as one viewer may see it. The server sends one after every change.
- **Engine / game module:** the pure rules code of one game.
- **Board:** the web component that draws one game.
- **Brain:** the code that plays one game for a bot.
- **Gear:** a cosmetic item that belongs to one game.

## 2. Technology and project layout

| Layer | Choice |
|---|---|
| Language | TypeScript 5.7 everywhere, ES modules, Node 20 or newer (22 in production) |
| Monorepo | npm workspaces: `packages/shared`, `apps/server`, `apps/web` |
| Server | Fastify 5, Socket.IO 4.8, Drizzle ORM, zod 4, nodemailer |
| Database | PostgreSQL (Neon in production); PGlite (embedded Postgres) for development with nothing installed |
| Live-state store | Redis through ioredis; an in-memory map when `REDIS_URL` is not set |
| Web | React 19, Vite 6, Tailwind CSS 4, framer-motion 12, zustand 5, TanStack Query 5, react-router 7, socket.io-client |
| Fonts | Bricolage Grotesque Variable (display), Figtree Variable (text), Caveat (handwriting), self-hosted through Fontsource |
| Tests | vitest, Playwright, plus a script that plays whole games in Chrome |
| Hosting | One Docker image that serves API, sockets and web app on one port; Render (free), Neon (free), Render Key Value (free) |

There are no image or sound files for the games. Boards are HTML, SVG and one canvas; pictures are SVG line drawings and emoji; sounds are made with the Web Audio API.

```
recess/
  packages/shared/src/      code used by both server and web
    engine.ts               the game-module contract (Appendix A)
    protocol.ts             socket events and snapshot types (Appendix A)
    physics.ts, arena.ts    2-D disc physics; real-time helpers (Appendix A)
    economy.ts              coins, shop catalogue, stakes
    progression.ts          XP, achievements, challenges, mastery, avatars
    moderation.ts           word filter
    registry.ts             list of the 32 game modules
    games/*.ts              one pure rules engine per game
    bots/*.ts               one brain per game, plus the driver
    data/*.ts               word lists, prompts, gear, bot characters
  apps/server/src/
    index.ts, app.ts, config.ts
    db/                     schema, client, migrations runner
    routes/                 auth, social, stats, economy
    services/               users, names, social, economy, progression, bots
    realtime/               socket.ts, matchmaking.ts, presence.ts
    rooms/RoomManager.ts    the authoritative room manager
    lib/                    crypto, dictionary, handover, mailer, store, errors
  apps/server/drizzle/      SQL migrations (Appendix C)
  apps/web/src/
    App.tsx, main.tsx, styles/index.css
    pages/                  13 pages
    components/             shared interface parts
    games/                  32 boards, kit.tsx, common.tsx, registry.tsx (settings)
    lib/                    api, socket, queries, economy, sound, motion
    stores/                 auth, room, ui
  scripts/                  precompress, verify-deploy, measure-bandwidth
  Dockerfile, docker-compose.yml, render.yaml, DEPLOYMENT.md
```

Commands: `npm run dev` (shared in watch mode, server on 4000, web on 5173 with a proxy for `/api` and `/socket.io`), `npm run build`, `npm test`, `npm run test:e2e`, `npm run test:full -w @recess/web`, `npm start`, `npm run verify <url>`.

The web build separates `react`, `motion` and `data` vendor chunks, loads every page and every board on demand, and writes `.br` and `.gz` copies of static files at build time so a slow server never compresses per request.

---

# Part II: the interface

## 3. Design system

### 3.1 Idea

The page is a sheet from an exercise book: cool white paper with blue rules, a red margin line, blue-black ink, a yellow highlighter for “this is the thing to do now”, and handwriting for scores. The dark theme is a green-black school blackboard with chalk colours. Game covers are coloured exercise books with a white name sticker and a line drawing.

Use it with restraint: the yellow highlighter marks the main action or the player whose turn it is and nothing else.

### 3.2 Colour tokens

Tokens are CSS variables that change with `data-theme` on `<html>`. Exact values for both themes are in Appendix B.

| Token | Used for |
|---|---|
| `paper`, `paper-2`, `paper-3` | page, raised surfaces, quiet fills |
| `ink`, `ink-2`, `ink-3` | main text, secondary text, faint text |
| `rule` | thin borders and ruled lines |
| `margin` | the red margin line and unread badge |
| `hi`, `hi-ink` | highlighter yellow and the text on it |
| `good`, `bad` | success and error |
| `c-red`, `c-blue`, `c-green`, `c-yellow`, `c-purple`, `c-orange` | seats, covers and game pieces |

Seat colours in order: blue, red, green, orange. Teams are always **Team Chalk** (index 0) and **Team Duster** (index 1). Coins use fixed golds: fill `#f5c842`, edge `#8a6508`, pill background `#fff4c2`, pill text `#6b4e05`, ring `#e8c15a`.

### 3.3 Type

- **Display** (Bricolage Grotesque): headings, buttons in games, big numbers. Weights 700 and 800.
- **Text** (Figtree): everything else, 15–16 px.
- **Hand** (Caveat, weight 700): scores, timers, chat-like flavour lines, words written by players.
- Sentence case. No all-caps labels except the room code box.

### 3.4 Shape and surface

- Corners: 12 px for buttons and inputs, 16–24 px for panels, full circle for chips and avatars.
- Borders are 2 px. Shadow `shadow-ink` is one soft ink-tinted shadow.
- `ruled` paints the notebook lines behind the page. `hl` draws a highlighter stroke behind words.

### 3.5 Shared components

| Component | Details |
|---|---|
| Button | sizes sm 36 px, md 44 px, lg 56 px high; variants primary (ink), highlight (yellow), secondary (outlined), ghost, danger; `loading` shows a spinner and disables; presses down 1 px |
| Input, Field | 44 px high, label above, hint or error below |
| Segmented | radio group in a rounded tray; wraps on phones |
| Toggle | switch with label and hint, green when on |
| Modal | rendered into `<body>`; bottom sheet on phones, centred card from 640 px; closes on Escape, backdrop and ✕; focuses the first control and gives focus back; max height 90% of the screen |
| Toast | top right (top centre on phones), up to 4, 4.5 s or 9 s when it has a button; green, red or neutral border |
| Countdown | bar plus seconds in handwriting, driven by the server clock; turns red and wiggles for the last 5 seconds |
| Avatar | emoji on a coloured circle (colour from a hash of the id), optional shop frame, optional green/grey online dot |
| PlayerName | plain, solid colour or gradient text |
| BotBadge | small outlined “Bot” label, shown everywhere a bot's name appears |
| Empty | dashed box with a title, one sentence and one action |
| PageHeader | large title, one-line description |
| GameCover | 3:4 exercise book in the game's accent colour: dark spine strip, white name sticker with category and player count, line drawing, slight tilt; lifts and straightens on hover with a sheen sweep. `compact` is square |
| Doodle | one line drawing per game (Appendix K) |
| CoinIcon, CoinPill, CountUp, CoinBurst | drawn coin; balance pill that bumps when it grows; rolling number (0.9 s); coins that fly up and spin |
| PlayerStrip | the row of player chips above every board: avatar, name, “(you)”, Bot badge, gear emblem, seat dot, score that pops when it changes, “offline”. The player whose turn it is gets a yellow chip |
| TurnBanner | one sentence saying what is happening, plus the countdown. When it is your turn the sentence is highlighted and slides in. Otherwise “Waiting for A and B…” or a game-specific line |

### 3.6 Motion

One easing curve `cubic-bezier(0.16, 1, 0.3, 1)` and three springs:

| Name | Settings | For |
|---|---|---|
| snap | stiffness 520, damping 28, mass 0.7 | small answers to a tap: marks, chips |
| settle | stiffness 260, damping 26 | things that land and stay: cards, tokens, panels |
| heavy | stiffness 170, damping 20, mass 1.1 | things with weight: discs, the “vs” badge |

Repeated behaviours:

- **Tokens walk.** Ludo tokens and Snake and Ladder pawns count their squares one at a time, 130 ms per step with a tap sound, instead of flying.
- **Discs fall with weight**, shots are replayed from server-recorded frames, dice tumble.
- **Marks are drawn** stroke by stroke like a pen. Word tiles flip, letters stamp, chains link.
- **Pages** fade up 10 px over 0.35 s. A room keeps one key so a running game never remounts.
- **Versus card:** when a game starts, two torn paper halves slide in with the players on each side and a “vs” badge, hold for 1.5 s, then part. It never blocks input. It is 1.1 s for games with their own countdown (Type Racer, Typing Test, Sequence Memory).
- **Win celebration:** a full-screen canvas effect chosen by the winner's equipped item; everyone in the room sees it. Bots do not trigger one.
- With `prefers-reduced-motion`, tokens jump, replays and celebrations are skipped, and CSS animations are cut to almost nothing.

### 3.7 Sound

All sounds are short oscillator notes; there are no audio files. One switch turns them off (saved per device).

| Cue | Notes (Hz) | When |
|---|---|---|
| tap | 660 | a token steps, a sequence tile lights |
| move | 520, square | your move was accepted |
| turn | 784 then 988 | it becomes your turn |
| error | 220 then 180, sawtooth | your move was refused |
| win | 523, 659, 784, 1047 | you win, a six, a solved word |
| lose | 392, 330, 262 | you lose, you are out |
| bell | 1318 three times | a match is found, a game starts |
| join | 440 then 660 | you enter a room, an invite arrives |
| coin | 988, 1319, 2637 | coins are paid |

### 3.8 Accessibility and phones

- Every board can be used with a keyboard (keys are listed in each game's chapter) and has text labels for cells and controls.
- Live regions announce the turn line, clues and results.
- On phones a running game hides the top bar and the bottom tabs so the board gets the screen. The room header, chat button and sound switch stay.
- Nothing may scroll sideways on a 390 px screen, except lists that are meant to.
- The Content Security Policy forbids inline scripts. The theme is set before first paint by a small file, `/theme.js`.

## 4. App shell and pages

### 4.1 Shell

- **Desktop (1024 px and up):** a fixed 96 px rail on the left with the red margin line. From the top: logo mark, navigation (Home, Games, Shop, Ranks, Friends), then coin pill, theme button and your avatar, or “Sign in”. The notification bell floats at the top right, except in rooms.
- **Phone and tablet:** a sticky top bar (logo, coins, bell, theme, avatar) and a bottom tab bar with the same five links.
- Home and Friends appear only when signed in.
- If you leave a running room's page, a yellow bar on every page says “Your room is still open” with “Back to room CODE”.
- The opponent-search panel floats on every page while you are in the queue.
- “Skip to content” is the first focusable link.

### 4.2 Routes

| Path | Page | Needs sign-in |
|---|---|---|
| `/` | Landing (signed-in users go to `/home`) | no |
| `/login`, `/register`, `/forgot-password`, `/reset-password?token=` | Auth | no |
| `/home` | Home | yes |
| `/games` | Library | no |
| `/games/:id` | Game page | no |
| `/r/:code` | Room | a guest name is asked for in place |
| `/u/:username` | Profile | no |
| `/leaderboards` | Leaderboards | no |
| `/shop`, `/shop?game=<id>` | Shop | shows an invitation when not registered |
| `/friends` | Friends | yes |
| `/settings` | Settings | yes |
| `/legal` | Terms and privacy | no |
| anything else | 404: “This page was torn out of the notebook.” | no |

`?next=` on the login page returns you to where you came from; only paths that start with a single `/` are accepted.

### 4.3 Landing

1. **Header:** logo, Games, Leaderboards, theme button, Sign in.
2. **Hero:** headline “Your childhood. / One more round.”, one paragraph, buttons “Play now — no sign-up” and “I have a room code”, and a handwritten line “Free. No downloads. Rooms hold up to 12 friends.” To its right a taped-on card, tilted 1.5°, holds a **real playable Tic Tac Toe** titled “Warm up: you vs the pencil” with a running score. The pencil wins if it can, blocks 85% of the time, prefers the centre, then plays at random. It answers after 380 ms.
3. **The timetable:** eight covers (Hand Cricket, Ludo, Carrom, Name Place Animal Thing, Kabaddi, Antakshari, Skribbl, Snake and Ladder), then a sentence naming eight more and how many others there are.
4. **How a round works:** three numbered steps: Pick a game, Share the code, Play live.
5. **On the playground right now:** live numbers from `/api/stats/live` (players online, games in progress, open rooms), refreshed every 30 s, and the three most played games this month. Only real numbers, never invented ones.
6. Closing line “The bell’s about to ring. Get one more game in.” with two buttons, and a footer with a link to the terms.

### 4.4 Auth

Two columns on desktop: a large sentence on the left that changes with the page, the form card on the right.

- **Login:** two tabs. *Sign in*: username or email, password, Google button (only when the server says it is set up), links to reset and register. *Play as guest*: name box with live check, 16 avatars, 18+ box, one button.
- **Register:** username (live check), display name (optional, live check), email, password (8+), avatar, 18+ box. For a guest the title is “Keep your progress” and the account keeps the same user id.
- **Forgot:** always answers the same way whether or not the email exists. In development it says the link was printed in the server console; in production without email it says so honestly.
- **Reset:** new password; signs out every other session.

**Name box:** checks 350 ms after typing stops and shows “Free” or “Taken”; when taken it offers up to three free names as buttons.

### 4.5 Home

- Greeting by time of day (“Up late” before 5, “Good morning”, “Good afternoon”, “Good evening”) and your name in large type. Guests see a line inviting them to register.
- **Daily reward card** (registered): balance, “Day N reward waiting: X coins”, first-win bonus note, Collect button. Once a day it also opens as a pop-up with the seven-day strip and a bouncing coin; collecting plays a coin burst.
- “Continue playing … in room …” if a room is active.
- Three large tiles: **Quick play** (yellow), **Create a room**, **Join a room**.
- **Game of the day:** cover, “2× coins today” tag, tagline, Start a room, How to play.
- **Recently played** (last 6 games) and **Popular this month** (4 covers).
- Side column: level card with XP bar and played/won/streak; **Today’s homework** (three daily challenges with progress bars and hours until reset); friends online with Join links.

**Quick play window:** every game with its drawing and typical length. Truth or Dare says “bots only” because strangers are never matched for it.
**Create a room window:** all games as buttons, a box “List publicly so anyone can join” (off by default), one Create button.
**Join window:** one large six-character box; anything except letters and digits is dropped.

### 4.6 Library and game page

**Library:** search, category filter (All, five categories, ★ Favourites), players filter (Any, 2, 4, 8+), sort (Most played, Quickest, A–Z). A grid of covers, 2 columns on phones to 4 on desktop, that deal in one after another. Each has a star button (favourites are kept on the device), tagline, and tags: 1 v 1 or Group, minutes, difficulty, plays this month. The featured game carries “2× today”.

**Game page:** cover, name, tagline, facts, buttons **Create a room** and **Find an opponent** (Truth or Dare: **Play with a bot**), your mastery track, the game's three gear items on their patterned cloths, numbered rules, the house rules you can set, and the top five players.

### 4.7 Room

One page for lobby, game and results. The header has the game drawing and name, room code, connection dot (“Connected”, “Reconnecting…”), rules (?), sound, chat (below 1280 px) and Leave. Below it is a row of eight reaction emoji that float up over the board with the sender's name.

If you open a room link without being signed in, the page shows the code and the guest form (“Join the game”).

**Lobby**

- Yellow card with the code in huge type (tap to copy), “Share invite link” (the phone's share sheet, or copy) and “Invite friends” (your friend list).
- Players with avatar, name, Host/Guest/@username/Bot, and Ready / Not ready. In team games players are listed under Team Chalk and Team Duster with a Switch link (yourself, or anyone if you are the host).
- Host menu for each player: Make host, Remove from room, Report. Others can report.
- “Add a bot” (host, while there is space and no stake).
- Stake panel (private rooms; section 13.4).
- Host: **Start game**, enabled when there are enough players and everyone is ready, with a line saying what it is waiting for. Others: **I’m ready** / **Not ready**.
- Right column: game picker and Settings (editable by the host, read-only for others). Changing game or settings clears everybody's ready mark.

**Playing:** the board in a panel. Your gear pattern dresses a thin strip along the top edge. A pill shows the coin pot. Spectators see “You’re watching. You’ll be in the next game.” Leaving asks first: “If you leave now it counts as a forfeit.” Closing the tab asks too.

**Results** (under the dimmed board): “You won!”, “Good game!”, “It’s a draw!” or “Run complete!”, the outcome sentence, the reward panel (coins spin and count up, one line per reason, XP, mastery news, balance link), the ranking with scores, then **Rematch** (starts when every connected human has voted) and, for the host, **Change game or settings**.

**Chat:** last messages, yours on the right in yellow, system lines centred. 200 characters. A side panel on wide screens, a window on small ones.

### 4.8 Profile

Large avatar with frame, name, @username, level, month joined, bio in handwriting. Buttons: Edit profile (you), Add friend / Friends, and a menu with Remove friend, Block, Report. Level bar. **Report card:** games played, wins, win rate, best streak, then a table by game (“Subject”): played, W / L / D, win rate, best score, vs bots, mastery. Achievements (locked ones grey with how to get them). Match history with result, sentence, players' avatars and time; your own page can load older matches, 20 at a time.

### 4.9 Leaderboards

Tabs This week, Season, All time, Friends; a game menu; the period name. A podium of three (second, first, third) over ink-coloured steps, then a table of up to 50 with your row highlighted. Weekly and season rank by points, all-time by XP, one game all-time by wins.

### 4.10 Friends

Incoming requests, your friends (online first, “In room CODE” with Join), recent opponents with Add, search by username (from 2 letters, 250 ms delay), sent requests with Cancel, blocked players with Unblock. Guests see an invitation to register.

### 4.11 Shop (“The Tuck Shop”)

A striped canteen awning, balance, and “Earned from matches today: X / 600”. **Daily attendance:** seven day boxes and a Collect button; it says “Resets at 05:30 IST (midnight UTC).” **How to earn:** a list of what pays. Tabs: Game gear, Avatars, Avatar frames, Name colours, Dice, Card backs, Win celebrations, Coin history.

Each item card has a live preview (your own avatar in the frame, your own name in the colour, a tumbling die, a playable celebration, an emblem on its cloth), rarity, price or state. Buying asks first and shows the balance afterwards. Owned items have “Use it” / “Take off”. Mastery items show a progress bar and “Earned, not sold.” Items you cannot afford say how many coins are missing.

### 4.12 Settings, legal, notifications

**Settings:** display name (live check), bio (160), avatar; theme (Notebook, Chalkboard, System); sound; privacy (show when I’m online, allow friend requests); change or set password; sign out; delete account with a confirmation window.

**Legal:** plain-language terms and privacy: who can play, fair play, bots, what is stored for guests and accounts, chat is not saved to the database, no ads or tracking, how to delete data, guest profiles removed after 14 days.

**Notifications:** a bell with an unread count opens a list: friend requests, invites (Join room CODE), achievements, level-ups, mastery, returned stakes. Opening it marks them read.

### 4.13 Opponent-search panel

A floating card with your avatar inside two radar rings, “Looking for an opponent”, the game, a running clock and Stop. When more players are needed: “2 waiting, 1 more needed”. After the server offers a bot, the title becomes “Nobody’s free just yet” and a yellow strip slides open with three bot faces: “Play a bot now, or keep this open and we’ll keep looking.” and **Play a bot**. If a real player turns up at that instant, they are used instead and a message says so.

---

# Part III: the server

## 5. Architecture

```
 Browser (React)                         Server (one Node process)
 ───────────────                         ──────────────────────────────
 pages ─ TanStack Query ── HTTPS /api ─▶ Fastify routes ─▶ services ─▶ PostgreSQL
 boards ─ room store ◀─ room:state ───── Socket.IO ◀─ RoomManager ─▶ Redis (snapshots)
          act()/send() ─ game:action ──▶ validate ─▶ game module ─▶ new state
                                                     bot driver ─┘
```

- One server process owns all live rooms in memory. Every change to a room runs synchronously from checking to sending, so two clicks “at the same time” are simply handled one after the other.
- The database stores accounts, results and coins. Redis stores a copy of each live room so a restart can bring games back. Neither is needed to make a move.
- The same shared package gives both sides the rules, the data types and the catalogue; the client uses the rules only for display.

### 5.1 The game-module contract

Full types are in Appendix A. A module is a set of pure functions over plain JSON state:

| Member | Job |
|---|---|
| `meta` | id, name, tagline, category, min/max players, minutes, difficulty, accent colour, rules, flags `teams`, `privateOnly`, `realtime` |
| `parseConfig(raw)` | zod parsing with defaults and limits; throws a readable `GameError` |
| `defaultConfig` | settings for a new room |
| `parseAction(raw)` | zod parsing of a player's action |
| `init(players, config, ctx)` | first state |
| `apply(state, playerId, action, ctx)` | returns a **new** state or throws `GameError` with the sentence the player will see. Never changes its input |
| `deadline(state)` | time (ms) when something must happen by itself, or null |
| `tick(state, ctx)` | called at the deadline; plays for idle players or moves to the next phase |
| `removePlayer(state, id, ctx)` | a player forfeited |
| `view(state, viewerId \| null)` | the state with everything secret removed; null is a spectator |
| `activePlayers(state)` | who may act now |
| `outcome(state)` | null while running, else `{winners, scores, draw, summary, stats?, solo?}` |

`ctx` gives `rng` (cryptographic on the server, seeded in tests), `now`, `hostId` and `services.isWord`. No module may read the clock, use `Math.random` or call anything outside.

### 5.2 Room lifecycle

```
create ─▶ lobby ──start──▶ playing ──outcome──▶ finished ──all vote──▶ playing
            ▲                  │                    │
            └──────────────────┴── host: lobby ─────┘
```

- **Codes:** six characters from an alphabet without look-alikes, from a secure random source.
- **Create:** leaves any idle room first; refused while you are in a running game (“You’re still in a game (room X). Leave it first.”). A game marked `privateOnly` always makes a private room.
- **Join:** refused if anyone in the room and you have blocked each other. In the lobby, a person takes a bot's chair when the room is full. While a game is running you join as a spectator (at most 20). Rejoining a room you are in just reconnects you.
- **Start:** host only; needs the minimum number of players, everyone ready and connected. Matchmade rooms skip the ready check. Spectators are promoted to players for each new game, people before bots, in joining order.
- **Teams:** new players go to the smaller team.
- **Host leaves:** the next host is a connected, playing member who joined earliest. A bot is never host.
- **Kick:** only between games.
- **Rematch:** starts when every connected human participant has voted; bots always agree.
- **Empty room:** closes when the last person leaves, or 5 minutes after everybody disconnected.

### 5.3 Disconnects

- In a running game a dropped player has 60 s (`RECONNECT_GRACE_SECONDS`) to come back; then they forfeit through `removePlayer`. In a lobby it is 30 s.
- All tabs of one user count as one connection. The game keeps running meanwhile; the player's own turn timer covers them.
- On reconnect the client sends `room:sync` and gets the current snapshot and chat.

### 5.4 Actions, replays and ordering

- Each action carries an `actionId` made by the client. The server remembers the last 64 per player and answers repeats without applying them again.
- Every change increases `version`; clients ignore a snapshot older than the one they have.
- Clients send no optimistic results. The only local prediction is drawing: your own pen stroke, your typed words, your aim line.
- Snapshots contain `serverNow`; the client keeps the difference to its own clock and all countdowns use it.

### 5.5 Timers

After each change the room manager asks the module for `deadline`, and sets one timer for it (plus 15 ms). When it fires, `tick` runs. Real-time games use a 66 ms deadline. In real-time games a steering input does not cause its own broadcast; the next tick sends it.

### 5.6 Saving live rooms and restarts

- A room is written to the store at most every 250 ms (2 s for real-time games) with a 6-hour lifetime.
- On start, rooms are restored with every person marked disconnected and a fresh grace period. Bots come back too.
- **Hand-over:** the running process holds an `owner` key in Redis (15 s lifetime, renewed every 5 s). A new version waits for that key before restoring rooms, so two processes never run the same room. A join that arrives in between is answered with a special “restarting” error, and the client retries every 2 s, up to 20 times.
- On SIGTERM: close sockets, write the last snapshots, release the key, exit.

## 6. Real-time protocol

Socket.IO on the same origin. The connection is authenticated by the session cookie; the `Origin` header is checked. All types are in Appendix A.

**Client to server.** Every event answers with `{ok: true, data?}` or `{ok: false, error}`.

| Event | Payload | Result |
|---|---|---|
| `room:create` | `gameId, isPrivate, config?` | `{code}` |
| `room:join` | `code` | `{code}` |
| `room:leave` | | |
| `room:sync` | | `{code, chat}` and a fresh snapshot |
| `room:ready` | `ready` | |
| `room:config` | `config` | host |
| `room:game` | `gameId` | host |
| `room:team` | `playerId, team` | |
| `room:kick`, `room:transfer-host` | `playerId` | host |
| `room:start`, `room:lobby` | | host |
| `room:rematch` | `vote` | |
| `room:chat` | `text` (1–200) | at most one per 700 ms |
| `room:react` | `emoji` from the fixed list | at most one per 400 ms |
| `room:stake` | `amount` | host |
| `room:invite` | `userId` | friends only |
| `room:add-bot` | | host |
| `game:action` | `actionId, action` | |
| `queue:join`, `queue:leave` | `gameId` | `{matched}` |
| `bot:play` | `gameId` | `{code, person}` |

**Server to client**

| Event | Meaning |
|---|---|
| `room:state` | full snapshot for this viewer |
| `room:chat` | one chat or system message |
| `room:reaction` | a floating emoji |
| `room:closed`, `room:kicked` | the room is gone for you, with a reason |
| `queue:status` | `{gameId, waiting, position, since, offerBot}` or null |
| `queue:matched` | go to this room |
| `match:reward` | XP, coins, breakdown, level-up, mastery |
| `wallet:changed` | new balance |
| `invite:received` | a friend's invite |
| `presence:update` | a friend came online or left |
| `notify` | achievement, level-up, challenge, friend news |
| `game:error` | declared in the protocol for late errors; the current server reports errors through the answer to `game:action` and never sends it |

**Limits:** a bucket of 30 events refilled at 15 per second for each socket; messages up to 16 kB; heartbeat every 20 s. Compression keeps a shared window between messages, which cuts real-time games by about 90%.

**Client rules:** `act(action)` shows a pending state, plays *move* or *error*, and shows the server's sentence on refusal. `send(action)` is for movement, pen strokes and typing: no spinner, and harmless “not your turn” refusals are ignored. Creating a room and joining the queue wait up to 20 s for a connection that is still opening (free servers wake slowly); moves never wait.

## 7. HTTP API

JSON only. The session cookie signs you in. Errors are `{error, code?, suggestions?}` with a sentence meant for the player. “Account” means a registered player.

| Method and path | Who | What |
|---|---|---|
| GET `/api/health` | anyone | alive check that never touches the database (so a serverless database can sleep) |
| GET `/api/health/deep` | anyone | also checks the database |
| GET `/api/auth/providers` | anyone | `{google, emailReset}` |
| GET `/api/auth/me` | anyone | current user or null |
| GET `/api/names/check?name&kind` | anyone | `{available, reason, suggestions}`; kind `display` or `username` |
| POST `/api/auth/guest` | anyone | displayName, avatar, ageConfirmed |
| POST `/api/auth/register` | anyone or guest | username, email, password, displayName?, avatar?, ageConfirmed |
| POST `/api/auth/login` | anyone | identifier, password |
| POST `/api/auth/logout` | signed in | |
| POST `/api/auth/forgot`, `/api/auth/reset` | anyone | email; token + password |
| POST `/api/auth/password` | signed in | current?, password |
| GET `/api/auth/google`, `/api/auth/google/callback` | anyone | OAuth code flow with a state cookie |
| GET `/api/games` | anyone | all games with 30-day plays, players waiting, default settings |
| GET `/api/achievements`, `/api/stats/live`, `/api/rooms/public`, `/api/rooms/:code` | anyone | |
| PATCH `/api/me`, DELETE `/api/me` | signed in | name, avatar, bio; delete everything |
| GET/PATCH `/api/me/settings` | signed in | theme, sound, allowFriendRequests, showOnline |
| GET `/api/me/dashboard` | signed in | everything Home needs |
| GET `/api/me/matches?before&gameId` | signed in | 20 at a time |
| GET `/api/users/:username` | anyone | full public profile |
| GET `/api/leaderboards?scope&game` | anyone; friends scope needs an account | top 50 |
| GET `/api/friends`, `/api/friends/requests` | account | |
| POST `/api/friends/requests` | account | username; accepts automatically if they already asked you |
| POST `/api/friends/requests/:id/accept`, `/decline`, `/cancel` | account | |
| DELETE `/api/friends/:userId` | account | |
| GET/POST `/api/blocks`, DELETE `/api/blocks/:userId` | account | blocking also ends the friendship and pending requests |
| POST `/api/reports` | signed in | userId, reason, details, roomCode; 10 per hour |
| GET `/api/users/search?q` | account | up to 10, from 2 letters |
| GET `/api/me/recent-opponents` | account | last 12 |
| GET `/api/notifications`, POST `/api/notifications/read` | signed in | last 30 |
| GET `/api/wallet`, `/api/wallet/history` | account | |
| POST `/api/wallet/daily` | account | 30 per minute |
| GET `/api/shop` | anyone | catalogue |
| POST `/api/shop/buy`, `/api/shop/equip` | account | 30 per minute each |

## 8. Database

The full SQL is in Appendix C. Tables:

| Table | Holds |
|---|---|
| `users` | id, username, display name, email, password hash, Google id, avatar, guest flag, created, last seen |
| `user_profiles` | bio, XP, level, totals, streaks, days played, one-to-one with users |
| `user_settings` | theme, sound, privacy switches |
| `sessions`, `password_resets` | only SHA-256 hashes of tokens, with expiry |
| `games`, `achievements` | reference data, refreshed from code on every start |
| `game_rooms` | a small audit line per room created |
| `matches`, `match_players` | every finished game: settings, sentence, bots' names, times; result, score, XP, statistics per player |
| `game_statistics` | per user and game: played, W/L/D, best score, streaks, bot games and wins, mastery |
| `bot_skills` | per user (guests too) and game: hidden bot strength, current run, games played |
| `friend_requests`, `friendships`, `blocks`, `reports` | social |
| `user_achievements`, `daily_challenge_progress` | progress |
| `leaderboard_entries` | per period (`W:2026-W52`, `S:2026-Q4`), game (or `all`) and user: points, wins, played |
| `notifications` | |
| `wallets`, `coin_ledger`, `inventory`, `stakes` | economy |

Important rules in the database itself: unique lower-case username and email; a unique index on the **normalised display name** (letters and digits only, lower case); a unique `(user, reason, ref)` on the ledger so a reward can never be paid twice; a check that a wallet is never negative; deleting a user removes everything that belongs to them.

Migrations run by themselves on start and can be repeated safely. The third migration renames existing duplicate names before adding the unique index.

## 9. Accounts, names and security

**Passwords:** scrypt, N = 32768, r = 8, p = 1, 32-byte key, 16-byte salt. Unknown users are checked against a dummy hash so timing gives nothing away.

**Sessions:** a random 32-byte token in the cookie `recess_sid` (HttpOnly, SameSite=Lax, Secure in production, 30 days). Only its SHA-256 hash is stored. A new sign-in replaces the old session.

**Names**

- Username: `^[a-zA-Z0-9_]{3,20}$`, unique without regard to case.
- Display name: 1–24 characters, letters (any script), digits, space, `_ . ' -`, at least one letter or digit.
- Two display names are the same if they match after Unicode NFKC, removing spaces and `_ . ' -`, and lower-casing. Another member's username also counts as taken.
- Reserved: every bot's name, and recess, admin, administrator, moderator, mod, system, support, official, bot, deleted.
- A guest who has not been seen for 2 days loses the claim to a name; they become “Guest xxxxxxxx”.
- Suggestions are built from what was typed: “Asha 47”, “Captain Asha”, “Asha XI”, “Super Asha”, “Asha Jr”.
- If two people take the same free name at the same instant, the unique index decides and the loser gets the normal “taken” answer.
- Names and chat go through a small word filter: names are refused, chat is masked.

**Requests**

- Limits per visitor address: 1000 API calls a minute; sign-in and sign-up 10 a minute (setting `AUTH_RATE_LIMIT`), guests 60.
- State-changing calls must come from a known origin and use JSON.
- Strict Content Security Policy, HSTS in production, no framing.
- Request bodies up to 32 kB. All input is parsed with zod.
- Logs never contain cookies, authorization headers, passwords or tokens.

**Housekeeping (hourly):** expired sessions and reset tokens, guests unused for 14 days, orphaned stakes.

## 10. Matchmaking

`queue:join`:

1. If a public lobby for the game exists whose host is online, join it.
2. Otherwise take people already waiting for this game (enough to reach the minimum number of players), skipping anyone blocked in either direction and anyone who has started something else meanwhile.
3. If enough people are found, a room is made and the game starts at once with default settings.
4. Otherwise wait. A player waits for one game at a time. After `BOT_OFFER_SECONDS` (5) the server sends `offerBot: true` and **keeps the player in the queue**.

`bot:play` first repeats steps 1–3, so a real person always wins over a bot. Only then does it make a private table with bots and start.

Truth or Dare is never matched with strangers; Quick play goes straight to bots.

## 11. Bots

### 11.1 How they play

A brain is a pure function that receives **only the redacted view of its own seat** and returns what it would like to do and how long it “thinks”:

```ts
interface Brain {
  key(view, id): string | null      // changes when there is something new to decide
  plan(ctx): { action, delay, say? } | null
  observe?(ctx): void               // remember what was seen (cards, sequences)
}
```

After each change the server asks every bot (`consult`), sets one timer for the earliest decision, and applies it through exactly the same `parseAction` and `apply` as a person (`fire`). If a bot fails, the game's own timer carries on. Because a brain never sees the real state, it cannot cheat.

Bots answer at human speed, chat one short line at the start and end of a game, are named after 8 fixed characters (Appendix I), sit at private tables or in lobbies where the host adds them, never play for coins and are never host.

**Table size with one person:** 4 for Would You Rather, Tambola and Chinese Whispers, 3 for Skribbl, 2 for everything else (never below the game's minimum).

The driver keeps one small JSON seat per bot (strength, memory, pending plan). It asks for a new plan only when `key` changes, waits between 50 ms and 180 s, and gives up on a decision after 5 refusals in a row.

### 11.2 Hidden strength

Strength is a number from 0 to 1 per player and game, stored in the database and never sent to a client.

- Start: 0.32. Limits: 0.04 to 0.95.
- After a game of one person against bots: win `+0.05 + 0.025 × n`, loss `−(0.075 + 0.035 × n)`, draw `−0.01`, where `n` is how many results of the same kind came directly before (at most 3). Losing moves it faster than winning, so nobody stays stuck.
- With several people at the table, their average is used.
- Each game adds a random ±0.07, and each bot at the table a further ±0.05 (kept between 0.03 and 0.97).
- In 18% of games there is a mood swing of ±0.14, but never upwards for a player who has lost two or more in a row.

Common helpers: `think(base)` waits `base × (0.65 … 1.55)` ms; `pickBest(options, strength, spread)` adds bell-shaped noise of size `spread × (1 − strength)` to each option's score and takes the best, so a weak bot makes plausible mistakes rather than random ones.

Inside a brain, strength changes the chance of choosing the best move, search depth, reaction time, aim error, memory, typing speed and vocabulary. Each game's chapter says how.

## 12. Progress

### 12.1 XP and levels

- Play 20, win +30, draw +10, first game of the day +25. Practice alone gives half of the play XP. Games of one person against bots give half.
- XP needed to reach level L: `50(L−1)² + 100(L−1)`: 0, 150, 400, 750, 1200…

### 12.2 What counts

| | People | One person with bots | Alone (practice) |
|---|---|---|---|
| Wins, losses, streaks, leaderboards | yes | no | no |
| XP | full | half | half of play |
| Coins | full | half, rounded up | 3 × length factor |
| Mastery | win 10, draw 6, loss 5 | win 6, other 3 | 5 |
| Daily challenges | yes | yes | play-type only |
| Bot counters and hidden strength | no | yes | no |

### 12.3 Mastery

Every game has its own ladder: New kid 0, Regular 30, **Captain 100**, Champion 260, Legend 600 points. Reaching Captain unlocks that game's third gear item, which cannot be bought.

### 12.4 Daily challenges and achievements

Three challenges per UTC day, the same for everyone, drawn from a pool of 18 by a hash of the date. Each pays its XP and 40 coins. There are 22 achievements, each paid once. Both lists are in Appendix D.

### 12.5 Leaderboards

Win 3 points, draw 1. Each result is added to the ISO week and the calendar quarter, for the game and for “all”. Ties: more wins, then username.

## 13. Coins

### 13.1 Earning

| Source | Coins |
|---|---|
| Welcome | 100 |
| Match | (6 for playing, +14 win, +6 draw) × length factor; practice 3 × length factor |
| Length factor | `0.55 + minutes / 14`, between 0.7 and 2 |
| Featured game of the day | match coins × 2 |
| First win of the UTC day | 50 |
| Daily reward | 20, 30, 40, 50, 60, 80, 150, then again from 20; a missed day starts over |
| Daily challenge | 40 |
| Level up | 25 × new level |
| Achievement | 50–300 |

Matches under 25 s pay nothing. Match coins stop at 600 a day; bonuses and stakes do not count towards that. The featured game is chosen by a hash of the date.

### 13.2 Ledger

Every change is one line in `coin_ledger` with amount, new balance, reason and detail, written in the same transaction as the wallet, with the wallet row locked. Repeatable rewards carry a reference (date, challenge, level, round) that makes a second payment impossible.

### 13.3 Shop and gear

The catalogue is in Appendix D (general items) and Appendix H (gear). A gear item is `emblem|accent colour|pattern`. Prices follow three steps per game: a common item, an epic item, and a mastery item with no price.

- The **emblem** rides on your piece where the game has one: X/O marks, dots boxes, ludo and snake tokens, connect discs, striker, shooter marble, hopscotch stone, race car, arena player, Tambola dauber, matched memory cards, sequence tiles. Elsewhere it sits beside your name.
- If two players in a game have the same emblem, both fall back to the plain piece so pieces are never confused.
- The **pattern** dresses a strip above the board and the preview cloths. It never covers the playing area.
- Other players see the gear you use for the game being played.

### 13.4 Friendly stakes

Private rooms only; host must be registered; amounts 0, 10, 25, 50, 100 per player.

1. The host picks the amount. Everyone's ready mark is cleared: getting ready again means agreeing.
2. On start, all stakes are taken into escrow in one transaction. If anybody is a guest or cannot pay, nobody pays and the game does not start.
3. If someone left while that happened, everything is returned.
4. At the end winners share the pot equally (left-over coins go to the first winners). A draw returns the stakes. Leaving counts as losing.
5. If the room dies or the server restarts without the room, the stakes are returned and a notification is sent.

Bots never play for coins.

## 14. Recording a match

When `outcome` becomes non-null the room is `finished` immediately and a single database transaction does the rest: match row, player rows, stake settlement, statistics, coins, XP, streaks, challenges, achievements, mastery, leaderboards, notifications, bot strength. Players who left early are still recorded, as losers. The client gets `match:reward` a moment later, and the results panel shows “Adding up your coins…” until then.

---

# Part IV: the games

## 15. How to read the game chapters

Each chapter has the same parts:

- **At a glance:** id, players, category, typical minutes, difficulty, cover colour, flags.
- **Settings:** the setting's key, its allowed range, its default, and the choices shown in the lobby (label in quotes).
- **Flow, rules, scoring:** what the server does. `s` is the time setting of that phase.
- **Player actions:** the exact JSON sent in `game:action`.
- **Hidden:** what `view` removes.
- **Idle and leaving:** what `tick` and `removePlayer` do.
- **Ending:** who wins, the ranking score, the outcome sentence.
- **Bot:** how its brain decides.
- **Board:** what is drawn, controls, animation.

Rules that hold for every game and are not repeated:

- Seating order and team split are shuffled by the server, unless players chose teams in the lobby.
- An action by someone whose turn it is not is refused with “It's not your turn”; after the end with “The game is over”.
- A move timer of 0 means no timer. Every shown clock is the server's deadline.
- “Highest score wins; equal top scores are a draw” is called **normal ranking**.
- If all but one player leave, the last one wins, unless stated.
- Every board starts with a PlayerStrip and a TurnBanner (section 3.5).

## 16. Paper & Pen and Board games

### 16.1 Tic Tac Toe

`tic-tac-toe` · 2 players · Paper & Pen · 2 min · easy · blue
*“The back-of-the-notebook classic. Now on bigger boards.”*

**Settings:** `size` 3–7 (3): 3×3 to 7×7. `winLength` 3–7 (3), never more than the size: 3, 4, 5. `turnSeconds` 0–120 (30): off, 15, 30, 60.

**Rules.** A random player is X and starts. Players take turns to mark one empty square. `winLength` or more own marks in an unbroken row, column or diagonal win. A full board without a line is a draw.

**Actions:** `{type:'place', cell}`; cells are numbered row by row from 0. Errors: “That cell is off the board”, “That cell is already taken”.
**Hidden:** nothing.
**Idle:** a random empty square is played and marked “(timeout)” in the history. **Leaving:** the other player wins.
**Ending:** winner 1, loser 0. “Asha wins” / “Draw — the board filled up”.
**Bot:** on 3×3 it solves the game completely and picks with a spread of 17, so weak bots often miss. Opening move prefers centre, then corners. On larger boards every window of `winLength` through a square is valued: 20000 to complete its own, 4000 to block, otherwise `6^marks`. Pause about 1 s.
**Board:** a grid of thick ink lines without an outer border, at most 480 px wide. X is blue, O is red, both drawn as two or one hand-made pen strokes. With gear, the emblem on a tinted disc replaces the mark. Your playable squares light up yellow on hover; the last move has a faint tint. The winning squares turn yellow and an ink line is drawn through them in 0.5 s. Below: “3 in a row wins. 5 moves played.” and a fold-out move history in handwriting (“3. X → r2c2”).

### 16.2 Dots and Boxes

`dots-and-boxes` · 2–4 · Paper & Pen · 6 min · medium · green
*“Join the dots, steal the boxes, never give away the chain.”*

**Settings:** `rows` 1–8 (4) and `cols` 2–8 (4): 3, 4, 5, 6, 8. `turnSeconds` 0–120 (30): off, 15, 30, 60.

**Rules.** `rows × cols` is the number of boxes. On a turn you draw one undrawn line between neighbouring dots. A line that closes the fourth side of one or two boxes claims them and gives you another turn. The game ends when all boxes are claimed.

**State:** `h[r][c]` is the line above box (r,c), r from 0 to rows; `v[r][c]` the line to its left, c from 0 to cols; −1 or the seat that drew it.
**Actions:** `{type:'line', o:'h'|'v', r, c}`.
**Idle:** a random free line. **Leaving:** the turn skips them; their boxes stay but they cannot win.
**Ending:** most boxes, normal ranking. “Ravi wins with 9 boxes” / “Tie at 8 boxes”. Statistic `boxes` (10 or more earns Box Boss).
**Bot:** closing a box scores 10 + 2 per box; a line that would give a box its third side scores minus the number of boxes a greedy opponent would take from the chain it opens; safe lines score 1. Spread 11, pause 0.8 s.
**Board:** SVG, 60 units between dots, 18 margin, up to 544 px wide. Ink dots; undrawn lines are faint dashes; the line under your pointer glows yellow (22-unit wide target, focusable, Enter or Space draws). A drawn line takes the seat colour and is drawn in; the latest one is thicker. A claimed box is stamped with a tint and the owner's initial, or their emblem. Hint: “Close a box to claim it and go again.”

### 16.3 SOS

`sos` · 2–4 · Paper & Pen · 5 min · medium · red
*“Spell S-O-S in any direction. Every one scores — and earns another go.”*

**Settings:** `size` 3–10 (6): 4×4, 5×5, 6×6, 8×8, 10×10. `turnSeconds` 0–120 (30).

**Rules.** Write S or O in any empty square. Each S-O-S you complete in a straight line in any direction (one letter can complete several) scores a point, and scoring gives you another turn. The game ends when the grid is full.

**Actions:** `{type:'place', cell, letter:'S'|'O'}`.
**Idle:** random letter in a random square. **Leaving:** skipped, cannot win.
**Ending:** normal ranking, “… wins with 5 SOS” / “Tie at 4 SOS”.
**Bot:** tries both letters in every empty square: completing gives 4 + 3 per SOS; above strength 0.25 it subtracts 3 × the best SOS it would open for the next player within two squares. Spread 6.
**Board:** bordered grid, letters in handwriting in the colour of who wrote them. An S/O switch sits beside the turn line; empty squares preview the chosen letter on hover. Each SOS gets a line in the scorer's colour drawn across it (0.4 s), with their emblem at its end.

### 16.4 Paper Football

`paper-football` · 2 · Paper & Pen · 6 min · medium · green
*“Draw lines, bounce off old ones, sneak the ball into the goal.”*

**Settings:** `width` 6, 8, 10 (8); `height` 8, 10, 12 (10); `goalsToWin` 1–3 (1); `turnSeconds` 0–60 (30).

**Field.** Grid points x from 0 to width, y from 0 to height. The goals are the points y = −1 (top) and y = height + 1 (bottom) with x from `width/2 − 1` to `width/2 + 1`. Seat 0 attacks the top, seat 1 the bottom.

**Rules**

1. The ball starts on the centre point. A move goes to one of the 8 neighbouring points along a line not used yet in this point.
2. You cannot run along the edge (both ends on the same side line or goal line). A goal point can only be entered from a point between the posts.
3. If the ball lands on a point that has been used before, on the centre point, or on the edge (the opening of the goal between the posts does not count as edge), you **bounce**: move again with a fresh clock.
4. Reaching a goal scores for whoever attacks that goal, even if the other player moved it there.
5. A player with no legal move loses the point (`how: 'stuck'`).
6. After a goal the field is cleared and the player who conceded starts. First to `goalsToWin` wins.

**Actions:** `{type:'move', dx, dy}` with −1, 0 or 1. Refusal: “You can’t draw that line”. The view adds `legal` and `mouth`.
**Idle:** a random legal move. **Leaving:** the other wins, “… wins by forfeit”. **Ending:** “Meera wins 2–1”.
**Bot:** searches chains of bounces (budget 60 + 240 × strength positions). It values a goal 1000, an own goal −1000, being stuck −900, trapping the opponent 900, otherwise closeness to the goal. Above strength 0.55 it also looks at the opponent's best reply. A weak bot sometimes just moves roughly forwards.
**Board:** SVG, 44 units per step, 30 margin, up to 480 px wide. Faint green pitch with tinted goals in seat colours, a dashed halfway line, small dots. Lines of the current turn are thicker and coloured; older ones ink. Legal points are glowing yellow dots. The ball (a dark disc, or the emblem of the player to move) glides with the *settle* spring. Text tells you which goal you attack. Keys Q W E / A D / Z X C move in the eight directions.

### 16.5 Connect 4

`connect-four` · 2 · Board · 4 min · easy · yellow
*“Drop, block, connect. Four in a row wins.”*

**Settings:** `size` classic 7×6, large 8×7, huge 9×7 (classic); `turnSeconds` 0–60 (20): off, 10, 20, 30.
**Rules.** Drop a disc in a column that is not full; it falls to the lowest free cell. Four or more in a row in any direction win. A full board is a draw.
**Actions:** `{type:'drop', col}`. “That column is full”.
**Idle:** a random open column, and the board says so. **Leaving:** the other wins. **Ending:** “Asha connected four in 9 moves” / “The board filled up — a draw”.
**Bot:** negamax with alpha-beta, depth `1 + round(4 × strength)`, columns searched from the centre. Lines of three count 12 (opponent −13), two count 3 (−3), centre discs 2. Scores limited to ±120, spread 90.
**Board:** SVG, 64 units per cell, blue panel with real holes (an SVG mask); discs are behind it. Red moves first, yellow second. A half-transparent disc floats above the column under your pointer. A new disc falls faster the further it drops (0.22 s + 0.055 s per row) and bounces once. Winning discs get white rings one after another. Gear emblems sit on the discs. Keys: 1–9, or ← → and Enter, Space or ↓.

### 16.6 Snake and Ladder

`snake-and-ladder` · 2–6 · Board · 8 min · easy · green
*“So close to 100. Then the snake.”*

**Settings:** `board` classic or random (classic); `exactFinish` (on); `sixRollsAgain` (on); `turnSeconds` 0–60 (15): off, 10, 15, 30.

**Classic board** — ladders: 1→38, 4→14, 9→31, 21→42, 28→84, 36→44, 51→67, 71→91, 80→100; snakes: 16→6, 47→26, 49→11, 56→53, 62→19, 64→60, 87→24, 93→73, 95→75, 98→78.
**Random board:** 8 ladders (from 2–80, up 10–40 but at most to 99) and 9 snakes (from 20–99, down 10–45 but at least to 2). No square is used twice and squares 1 and 100 stay free.

**Rules.** Pawns start off the board (0). The server rolls 1–6. Past 100 with exact finish you bounce back (98 + 5 → 97); without it you stop on 100. Then a ladder or snake on that square moves you. A six rolls again. The third six in a row is void: the pawn does not move and the turn ends. First on 100 wins.

**Actions:** `{type:'roll'}`. **Idle:** the server rolls, marked “(auto)”. **Leaving:** the pawn disappears; the last player wins.
**Ending:** ranking score is the square; “Ravi reached 100”.
**Bot:** nothing to decide; rolls after about 1.5 s.
**Board:** SVG 500×500, square 1 at the bottom left, rows snake upwards, light chequering, numbers in the corner. Ladders are green with rungs, snakes are red curves with a dotted back and eyes. Pawns count out every square with a tap sound, then climb or slide in one glide. Up to 6 pawns share a square with small offsets. A large tumbling die in the roller's skin and a **Roll the die** button sit beside the board (above it on phones). One line tells the last move: “Asha rolled 4 — 24 → 28 · up a ladder to 84!”

### 16.7 Ludo

`ludo` · 2–4 · Board · 20 min · medium · red
*“Roll a six to get out. Cut everyone.”*

**Settings:** `turnSeconds` 0–60 (20): off, 15, 20, 30.

**Model.** 52 shared squares. Start squares: red 0, green 13, yellow 26, blue 39. A token's progress `p` is −1 in the yard, 0–50 on the track (absolute square = (start + p) mod 52), 51–55 in the home column, 56 home. Safe squares: 0, 8, 13, 21, 26, 34, 39, 47. Colours: two players red and yellow, three red, green, yellow, four all.

**Rules**

1. A 6 brings a token out to its start square. Home needs the exact number.
2. Landing on exactly one opposing token of a colour on a square that is not safe cuts it back to the yard. Two tokens of one colour on a square are a block and cannot be cut; they do not stop others from passing.
3. A 6, a cut, or a token reaching home gives another roll. The third six in a row ends the turn before moving.
4. With no legal move the turn passes (a 6 still rolls again). With exactly one legal move it is played for you.
5. The first player with four tokens home wins and the game ends.

**Actions:** `{type:'roll'}`, `{type:'move', token: 0–3}`.
**Idle:** rolls, or moves the most advanced legal token. **Leaving:** their tokens go back to the yard and stay there.
**Ending:** score is tokens home; “Kabir got all four tokens home”.
**Bot:** each legal move scores: cut 50, home 40, leaving the yard 28, entering the home column 22, less danger 14 per enemy that could hit, safe square 8, progress 0.15 per step. Spread 55.
**Board:** SVG on a 15×15 grid with 40-unit cells: four coloured yards, coloured start squares and home columns, ★ on the other safe squares, four triangles in the middle. Tokens are discs in the player's colour with a white dot or the gear emblem; tokens that share a square fan out by 7 units. Movable tokens pulse with a yellow ring and can be tapped or focused. Tokens walk square by square; a cut token slides straight home to its yard. The die sits on a tile in the colour of the player to move; the button says “Roll”, “Tap a glowing token” or “… to play”. A red line announces a cut.

### 16.8 Memory Cards

`memory-cards` · 2–6 · Board · 6 min · easy · blue
*“Flip two. Remember everything.”*

**Settings:** `pairs` 8, 12, 18 (12); `turnSeconds` 0–60 (20).
**Rules.** Flip two cards. A match is yours, scores 1, and you go again. Otherwise everyone sees both cards for 1.4 s (`peek`), they turn back and the next player goes. All pairs found ends the game.
**Actions:** `{type:'flip', index}`. **Hidden:** the face of every card that is not face up or matched is sent as null.
**Idle:** the server flips random cards to complete the turn. **Leaving:** skipped.
**Ending:** normal ranking, “Asha found 7 pairs”.
**Bot:** remembers a card it has seen with probability 0.3 + 0.65 × strength, holds about 3 + 14 × strength cards, and forgets one now and then beyond that. It plays a known pair if it has one, else an unseen card.
**Board:** 4 columns for 8 pairs, else 6. Cards are 3:4 with a real 3-D flip (0.42 s). Backs are blue with “?” or the card back you bought (only you see yours). Matched cards fade and carry the owner's emblem or colour dot.

### 16.9 Tambola

`tambola` · 2–20 · Board · 10 min · easy · red
*“Early five, full house, jaldi five!”*

**Settings:** `callSeconds` 2–15 (5): 3, 5, 8, 12; `ticketsPerPlayer` 1–3 (1).

**Ticket.** 3 rows × 9 columns, 15 numbers, exactly 5 per row, 1–3 per column, ascending down a column. Column ranges: 1–9, 10–19, … 70–79, 80–90.
**Flow.** The first number comes after 3 s, then one every `callSeconds` from a shuffled bag of 1–90. Marking your ticket is only for you; the server does not need it.
**Prizes:** Early Five 10 (any five called), Top Line 15, Middle Line 15, Bottom Line 15, Full House 40. Each goes to the first valid claim. A false claim is a strike; after three strikes you cannot claim. Full House, or an empty bag, ends the game.
**Actions:** `{type:'claim', prize:'early-five'|'top-line'|'middle-line'|'bottom-line'|'full-house', ticket}`.
**Hidden:** other tickets and the bag (only how many are left).
**Ending:** normal ranking by points; “Meera called Full House”.
**Bot:** watches its ticket and claims after about 1.2–10 s; weaker bots are slower, so you can be first.
**Board:** a huge yellow ball with the latest number that spins in, the previous five numbers, a 90-number reference grid, switches “Auto-mark my ticket” and “Read numbers aloud” (the browser's speech), your ticket as a table where tapping a number stamps a red dab with your emblem, and one claim button per prize (“Top Line · 15”, struck through once won). Below: who won what, and the last four claims with “valid!” or “bogus!”. On phones the order is number, ticket, switches, reference grid.

### 16.10 Carrom

`carrom` · 2 or 4 (three are refused) · Board · 15 min · hard · orange
*“Pocket the queen — and cover it.”*

**Settings:** `turnSeconds` 10–60 (30): 15, 30, 45.

**Table** (units, 1000 × 1000): coins radius 17, mass 1; striker radius 24, mass 2.2, top speed 2600; pockets radius 38 centred 45 from each corner; friction 520 units/s², rail bounce 0.72, disc bounce 0.9. Baselines: bottom (230,830)–(770,830), top y = 170, left x = 170, right x = 830. Queen in the centre; 6 coins alternate white and black in a ring of radius 35; 12 coins in pairs in a ring of radius 70. Nine white, nine black.
**Seats.** Two players: seat 0 white at the bottom, seat 1 black at the top. Four: seats 0 and 1 white (opposite each other), 2 and 3 black; order 0, 2, 1, 3.

**Rules**

1. Choose a place on your baseline, an angle and a power. The striker may not touch a coin.
2. The server simulates the shot to rest (physics in Appendix A).
3. Pocketing your own coin lets you shoot again. Opponent's coins count for them.
4. Pocketing the queen lets you shoot again; you must **cover** her by pocketing your own coin in the same or your next shot, or she returns to the centre.
5. Pocketing the striker is a foul: coins of your own from that shot come back, plus one more, the queen returns if she is yours to cover, and the turn ends.
6. A side cannot finish while the queen is uncovered: its ninth coin comes back, and if it was your shot the turn ends.
7. First side with all nine coins, queen covered, wins. Points: 9 minus the loser's pocketed coins, +3 if the winner covered the queen.

Returned coins go to the free place nearest the centre.
**Actions:** `{type:'strike', pos: 0–1, angle, power: 0.05–1}`.
**Idle:** a gentle automatic shot at the centre. After three full rounds of only automatic shots the table is abandoned as a draw (“Nobody was taking shots — game abandoned”). **Leaving:** the other side wins.
**Bot:** ghost-ball aiming over 13 striker places, all its coins and four pockets, scored by cut angle, distance and clear paths; tries up to 5 × strength of the best in the simulator; aim error up to 0.055 rad and power error up to 25% for the weakest.
**Board:** a wooden frame and board, rotated so your baseline is at the bottom. **Pull back** from the striker like a slingshot and let go: a dashed line shows the direction, a red line the pull. Sliders for striker place, direction and power plus a Shoot button do the same; ← → slide the striker. The shot is replayed from the server's frames at 60 fps. Text: “Cover the queen!”, “pocketed 2”, “Foul: Striker pocketed”, “plays again”. Your emblem rides on the striker.

## 17. Word games

### 17.1 Name Place Animal Thing

`name-place-animal-thing` · 2–10 · Word Games · 6 min · medium · red
*“One letter. Four boxes. Sixty seconds. Pens down when someone shouts STOP!”*

**Settings:** `rounds` 1–10 (3): 1, 3, 5, 7. `categories` 2–8 names (Name, Place, Animal, Thing); suggestions Food, Movie, Brand, Colour, Profession, Sport, Song, Fruit, Country, Celebrity, or your own up to 20 characters. `roundSeconds` 20–180 (60): 45, 60, 90, 120. `reviewSeconds` 10–120 (40). `stopEnabled` (on). `includeHardLetters` (off): letters come from A–Z without Q, V, X, Y, Z, never repeating within a game.

**Flow**

1. **answering** (`roundSeconds`): everyone fills one box per category and locks in once. The first player to lock a full valid sheet shouts STOP: everyone else has at most 10 s.
2. **review** (`reviewSeconds`): all answers are shown. You may challenge others' answers. The host may force an answer valid or invalid. Ends early when all press “Looks good”.
3. **results** (6 s): points. Then the next letter.

**An answer is automatically valid** if, after removing a leading the/a/an, it has at least 2 characters, contains a letter and starts with the round's letter. It is struck when **more than half of the other players** challenge it. The host's ruling beats both.
**Scoring per box:** valid and unique 10, valid and shared (same after normalising) 5, else 0.
**Actions:** `{type:'submit', answers:[…]}`, `{type:'challenge', player, cat, on}`, `{type:'referee', player, cat, verdict:'valid'|'invalid'|'clear'}`, `{type:'done-review'}`.
**Hidden:** while answering you see only your own answers and who has locked in.
**Idle:** boxes of people who did not lock in count as blank. **Leaving:** the round goes on without them; under two players the game ends.
**Ending:** normal ranking by total. Statistic `uniques`.
**Bot:** knows real answers for common categories (Appendix G); fills each box with probability 0.62 + 0.36 × strength (less when rushed) and hands in after 42–92% of the time. It challenges only repeated answers and obvious keyboard mashing (no vowel, triple letters, six consonants in a row).
**Board:** the letter on a dark tile that flips in, round counter and clock. The sheet looks like notebook lines with a red margin and handwriting inputs; each box shows ✓ or ✗ as you type, and drafts survive a refresh. The button reads “Lock in answers” or, when full, “Lock in and shout STOP!”. A red banner says who shouted. Review is a table of players × categories with point stamps (10 green, 5 yellow, 0 grey), “shared”, challenge counts and buttons, and the host's auto/valid/invalid menu.

### 17.2 Word Chain

`word-chain` · 2–8 · Word Games · 5 min · medium · yellow
*“Apple → Elephant → Tiger → … think fast before the bell rings.”*

**Settings:** `difficulty`: easy 3+ letters, 25 s, never under 10 s; medium 4+, 18 s, 8 s; hard 5+, 12 s, 6 s (medium). `lives` 1–3 (2).
**Rules.** Starting letter from ABCDEFGHILMNOPRSTW. Your word must start with the current letter, be long enough, contain only a–z, not have been played, and be in the English dictionary. Its last letter is the next start. Points: one per letter. Each full round of the table shortens the clock by 1 s down to the floor. Running out of time costs a life; at zero you are out. The last player standing wins, whatever the points.
**Actions:** `{type:'word', word}`. Refusals name the reason, for example “tiger” has already been played.
**Ending:** “Ravi is the last one standing”. Statistics `words`, `longest`.
**Bot:** plays everyday words; it goes blank (and loses a life) with probability `0.2 × (1 − strength)` plus a part that grows with the length of the chain. Answers in about 2–7 s.
**Board:** hearts beside each name, a sideways chain of pills linked by strokes with the last letter highlighted, a big letter tile that flips to the new letter, and an input that already contains the letter and has the focus on your turn. Losses are announced in red.

### 17.3 Hangman

`hangman` · 2–8 · Word Games · 6 min · easy · orange
*“Guess the word before the drawing is finished.”*

**Settings:** `mode` “Players take turns” (setter) or “Random words” (server) (setter). `category` mixed, animals, countries, food, school, sports (mixed). `difficulty` lives: easy 8, medium 6, hard 5 (medium). `rounds` 1–10 (3) for random words; in setter mode everyone sets once. `turnSeconds` 0–60 (20).

**Flow.** *setting* 40 s (setter mode): type a word or phrase (letters and spaces, 3+ letters, at most 3 words, 30 characters) with an optional hint, or take a random one. *guessing*: guessers take turns; one letter or one attempt at the whole word. *reveal* 4.5 s.
**Scoring:** a found letter scores 1 per place it appears; finding the last letter +3; solving 3 + 2 × number of different letters still hidden. Every miss, wrong solve or timeout costs a shared life and gives the setter 1. If the group is hanged the setter gets 5 more.
**Actions:** `{type:'set', word, hint?}`, `{type:'random'}`, `{type:'letter', letter}`, `{type:'solve', word}`.
**Hidden:** the word is masked with `_` for everyone but the setter until the reveal.
**Leaving:** if the setter leaves, the round ends.
**Bot:** as setter takes a random word. As guesser it uses letter frequency, and more often with strength the letter that fits most words of the category; it solves when one word is left.
**Board:** a gallows of ten strokes drawn like a pen, spread over the number of lives, over a faint dashed guide so the page is never empty; it shakes on a miss. The word is in large spaced handwriting, letters stamp in. 26 letter keys (green when right, struck through when wrong), a solve box, and typing on a keyboard works too. Category shown as “Hint: …”.

### 17.4 Type Racer

`type-racer` · 2–10 · Word Games · 2 min · medium · blue
*“Same passage, everybody racing. Fingers on the keys.”*

**Settings:** `maxSeconds` 60–300 (150): 60, 150, 300. The engine also accepts `custom` text (8+ words), not shown in the lobby.
**Flow.** 3.5 s of start lights, then the race on one passage (Appendix E) until everyone finishes or time is up.
**Rules.** Each word must match exactly, with capitals and punctuation, in order. The server timestamps each word: `WPM = (characters / 5) / minutes`, a character for each space included. More than 260 WPM after the third word is refused.
**Actions:** `{type:'word', index, word}`.
**Ending:** finishing order decides; those who did not finish rank by words typed. Shown score is WPM. “Asha won at 62 WPM”.
**Bot:** types at 24 + 64 × strength WPM with ±25% rhythm and small stumbles.
**Board:** three red lights going green with “GO!”; a dark track with a lane per player, a chequered finish line and cars that spring forward with each word (your gear emblem, or one of ten vehicles; yours glows). The passage below colours finished words green, highlights the current one and marks wrong letters red. A large live WPM number. Pasting is disabled. The box opens on the device's own timer so a slow message cannot hold it shut, and falls back to the server's position after 4 s without confirmation.

### 17.5 Typing Test

`typing-test` · 1–10 · Word Games · 1 min · easy · green
*“How fast are you really? 30 seconds to find out.”*

**Settings:** `seconds` 15, 30, 60, 120 (30).
**Rules.** 3 s countdown, then 240 random common words, the same for everyone. Space submits a word; a wrong word is marked and you move on. WPM counts only correct words (letters + 1); accuracy = correct / typed.
**Actions:** `{type:'word', text}`.
**Ending:** highest WPM, then accuracy. Alone it is a practice run: “58 WPM at 97% accuracy”.
**Bot:** speed as above, 2–7% wrong words.
**Board:** a huge countdown, live WPM and accuracy, three lines of words that scroll as you go, a blue caret bar sliding under the current word, green and struck-through red words, and result cards for everybody.

### 17.6 Wordle Race

`wordle-race` · 1–10 · Word Games · 6 min · medium · green
*“Same secret word. Six guesses. Who cracks it first?”*

**Settings:** `rounds` 1–7 (3): 1, 3, 5, 7. `roundSeconds` 60–300 (150): 90, 150, 240.
**Rules.** Everyone hunts the same five-letter word at the same time, six guesses each. Guesses must be real words. Green: right place; yellow: elsewhere in the word (each letter counted only as often as it occurs); grey: not in it. A round ends when all have solved it or used six guesses, or at time. 6 s reveal.
**Scoring when solved:** 100 + 20 × guesses left + up to 50 for time left + 25 for the first solver.
**Actions:** `{type:'guess', word}`.
**Hidden:** the word, and the letters of your opponents; you see only their colours until the reveal.
**Ending:** normal ranking; alone it is practice. Statistic `bestGuesses`.
**Bot:** strong bots respect every clue, weak ones often only the greens; 6–20 s per guess.
**Board:** 6 × 5 tiles that flip one after another, a shake for a refused word, a coloured on-screen keyboard that fits a 390 px phone, and small colour-only boards of the others that fill with letters at the reveal.

## 18. Party games

### 18.1 Rock Paper Scissors

`rock-paper-scissors` · 2–8 · Party · 2 min · easy · purple
*“Best of 3, 5 or 7 — or a full knockout tournament for the whole class.”*

**Settings:** `bestOf` 3, 5, 7 (3); `pickSeconds` 3–30 (10): 5, 10, 20.
**Rules.** Both choose in secret; the throw is resolved when both are in. Draws are thrown again. First to `ceil(bestOf / 2)` wins the match. Three or more players: a knockout bracket in random order; matches of a round run side by side, an odd player gets a bye, winners meet in bracket order.
**Actions:** `{type:'throw', hand:'rock'|'paper'|'scissors'}`. **Hidden:** throws until both are in; you see that somebody has thrown.
**Idle:** a random hand. **Leaving:** the opponent takes the match.
**Ending:** score = the last round won. “Asha wins 2–1” / “Asha wins the tournament”.
**Bot:** predicts your next hand from what you threw after the same hand before and counters it with probability 0.7 × strength, else random.
**Board:** names with scores, win pips, three large hand buttons. Both fists pump three times (0.78 s) and open together, then “You win”, “They win” or “Draw”. The bracket is shown sideways with losers struck through.

### 18.2 Dumb Charades

`dumb-charades` · 2–12 · Party · 10 min · medium · purple · teams
*“No talking. Act it out — on camera or with the emoji clue board.”*

**Settings:** `pack` mixed, Bollywood movies, Hollywood movies, Animals, Everyday actions, Things (mixed). `mode` Auto, Teams (4+), Everyone guesses (auto = teams from 4 players). `turnsPerPlayer` 1–3 (1). `turnSeconds` 30–180 (75): 45, 75, 120. `skipsPerTurn` 0–3 (1).
**Flow for each actor:** *ready* up to 15 s (the prompt is shown to the actor, who taps Start), *acting* for `turnSeconds`, *reveal* 4.5 s. In team mode actors alternate between teams.
**Acting** happens on a video call, in the same room, or with the **clue board**: up to 8 tokens per clue from a fixed list of emoji and gestures (no letters possible), up to 40 clues.
**Guessing:** teams: only the actor's teammates; otherwise everyone but the actor. Correct if equal after normalising, ignoring spaces and a leading the/a/an. At most one guess per 0.8 s. Guessers see how many words and letters the prompt has.
**Scoring:** teams: +2, or +3 if solved in the first half of the clock; the solver gets 2 personal points, the actor 1 when quick. Solo: the solver gets 2 + round(8 × share of time left), the actor 3.
**Actions:** `start`, `guess {text}`, `clue {tokens}`, `skip`, `give-up`.
**Hidden:** the prompt, from everyone but the actor.
**Ending:** team points, or normal ranking. “Team Chalk wins 7–4”.
**Bot:** as actor sends the category and word count, then clue emoji for the prompt one at a time about every 5 s. As guesser it waits for clues (or 18 s), then tries prompts with the same shape, best matches first.
**Board:** team cards or player strip, the prompt card (the prompt for the actor, blanks for guessers), clue bubbles that stamp in, the clue builder with gesture chips and an emoji grid, a guess box and a running list of guesses with wrong ones struck through, and previous turns in a fold-out.

### 18.3 Would You Rather

`would-you-rather` · 2–20 · Party · 5 min · easy · yellow
*“Impossible choices, instant debates.”*

**Settings:** `pack` mixed, Classic, School days, Food fights, Superpowers, or “Only mine” (needs 3+ own questions). `rounds` 3–15 (6): 3, 6, 10, 15. `voteSeconds` 10–90 (25): 15, 25, 45. `custom` up to 20 lines “option A | option B”.
**Rules.** Everyone secretly picks one option **and** predicts what most people will pick. Voting ends when all have voted or at time; 6 s reveal. A right prediction scores 1; a split vote scores nobody. With exactly two players you predict the other person's choice instead.
**Actions:** `{type:'vote', choice:'a'|'b', predict:'a'|'b'}`. **Hidden:** others' votes; you see how many voted.
**Ending:** normal ranking, “Meera read the room best (5)” / “Mind-readers tied on 4”.
**Bot:** random choice; predicts its own choice 62% of the time.
**Board:** two big cards, blue and red, then “Which will most people pick?” with “The blue one” / “The red one” and “Lock in my answer”. The reveal fills each card with its percentage and names; the majority gets a yellow ring.

### 18.4 20 Questions

`twenty-questions` · 2–8 · Party · 10 min · medium · blue
*“Yes or no only. Twenty tries.”*

**Settings:** `questions` 10–30 (20); `turnSeconds` 15–120 (45): 30, 45, 60, 90.
**Flow.** Everyone is the answerer once. *secret* 45 s: choose animal, thing, place or person and type it, or “Pick one for me”. *asking*: guessers in turn ask a yes/no question or make a guess; each uses one of the questions. *answering*: Yes, No, Sometimes, Don’t know; for a guess Correct or Wrong. An exact guess is accepted by itself. *reveal* 5 s.
**Scoring:** the solver gets 5 + questions left; the answerer then gets floor(used / 4). If nobody solves it, the answerer gets 10.
**Actions:** `secret {secret, kind}`, `random`, `ask {text}`, `guess {text}`, `answer {answer}`.
**Hidden:** the secret, from everyone but the answerer; the kind is public.
**Idle:** random secret; a missed question is used up; a missed answer counts as “Don’t know” or “Wrong”. **Leaving:** if the answerer leaves, the round ends.
**Bot:** has a small table of facts about every built-in secret (Appendix G). As answerer it matches typed questions to those facts, understands negations, and says “Don’t know” honestly. As asker it picks the question that splits the remaining candidates best.
**Board:** the list of questions with coloured answer stamps, questions left as a pill that turns red at 5, answer buttons for the answerer, “Ask yes/no” and “Make a guess” tabs, and tappable question ideas (six, headed “Bots understand these best:”, when a bot answers).

### 18.5 Chinese Whispers

`chinese-whispers` · 3–12 · Party · 8 min · easy · purple
*“Pass it on — and watch the message mutate.”*

**Settings:** `peekSeconds` 3–15 (6): 4, 6, 10; `writeSeconds` 15–90 (40): 20, 40, 60; `voteSeconds` 15–90 (40).
**Flow.** With N players there are N chains so nobody waits. Step 0: everyone writes an opening line (140 characters). Step k: the player at seat i gets chain (i − k) mod N, sees **only its latest line** for `peekSeconds`, then writes it from memory. After N steps all chains are revealed and everyone votes for the funniest line, not their own.
**Actions:** `write {text}`, `vote {chain, step}`. Text with blocked words is refused.
**Hidden:** all chains until the reveal; the incoming line only during the peek.
**Idle:** the previous line is passed on unchanged (or a silly starter from the list), marked “(ran out of time)”.
**Ending:** one point per vote, normal ranking, “Ravi wrote the funniest line”.
**Bot:** mishears some words from a table of funny swaps, drops a word or adds one; it votes for a line that changed.
**Board:** the whisper appears on a yellow card in large handwriting and is gone when writing opens; a handwriting text area with a counter; the reveal shows each chain as a list with authors, votes and a ★ button.

### 18.6 Truth or Dare

`truth-or-dare` · 2–12 · Party · 15 min · easy · red · **private rooms only**
*“Spin the bottle. Moderated prompts, private rooms only.”*

**Settings:** `pack` “Mild (friends)” or “Bold (close friends)” (mild). `turnsEach` 1–5 (2). `skipsEach` 0–5 (2). `performSeconds` 30–180 (90): 60, 90, 120. `customTruths`, `customDares` up to 30 each, 5–140 characters, checked by the word filter.
**Flow.** The bottle picks at random among those with the fewest turns, not the same person twice in a row when there is a choice. *choose* 20 s, *perform*, *judge* 12 s.
**Scoring:** truth 1, dare 2, if at most half of the votes are thumbs down. Skips and timeouts score nothing. Prompts do not repeat until all are used.
**Actions:** `choose {kind}`, `done`, `skip`, `judge {ok}`.
**Ending:** normal ranking, “Asha was the bravest (4 points)”.
**Bot:** chooses truth 70% of the time, writes a playful answer in chat, always votes yes.
**Board:** two big tilting buttons Truth (blue) and Dare (red), the prompt on a card that flips in, “I did it” and “Skip (2 left)”, 👍 / 👎 for the others, and a permanent line that nobody has to do anything they are not comfortable with.

### 18.7 Antakshari

`antakshari` · 2–12 · Party · 15 min · medium · orange · teams
*“Sing from the last letter. Team vs team.”*

**Settings:** `turnsPerTeam` 3–15 (6): 3, 6, 10, 15; `turnSeconds` 15–90 (40): 20, 40, 60.
**Rules.** The first letter is a common one. Any player of the team on turn sings aloud and types the line; it must start with the letter and not have been accepted before. The other team judges for up to 15 s; it counts unless more than half of the votes reject it. Accepted: 10 points, and the next letter is the last letter of the line (Q, X, Z become M). Rejected or out of time: no points, same letter, other team.
**Actions:** `sing {line}` (3–120 characters), `judge {ok}`.
**Ending:** more points wins, “Team Chalk wins 40–30”.
**Bot:** sings titles from a built-in list, sometimes finds none; as judge rejects only obvious nonsense.
**Board:** two team cards (the singing team highlighted), a big letter tile that swings in, the pending line in handwriting with “Real song, counts” / “Not a song”, and the list of songs so far with rejected ones struck through. Only titles or first lines typed by players are shown; the app contains no lyrics.

### 18.8 Skribbl

`guess-the-drawing` · 2–12 · Party · 10 min · easy · blue
*“Draw it, guess it, race the clock.”*

**Settings:** `rounds` 1–5 (2). `drawSeconds` 30–180 (80): 45, 80, 120, 180. `difficulty` easy, medium, hard, mixed (mixed; decided for each turn). `wordChoices` 1–5 (3). `hints` 0–4 (2). `customWords` up to 300. `customOnly` (needs 5+).
**Flow.** Everyone draws once per round. *pick* 15 s among the word choices (with own words in the list, one of them is always offered), *draw*, *reveal* 5 s. A turn ends early when all have guessed.
**Canvas.** 1000 × 1000. Nine colours: `#1e2b5c #e04a4f #2e9a68 #4f7cff #f2894a #8c6cf0 #f5c842 #7d5a3c #ffffff` (white is the eraser). Pen sizes 4, 10, 22. Strokes arrive in batches of up to 48 points, at most 3000 points per turn; a bucket fill costs 20.
**Hints:** with h hints, one hidden letter is revealed at each of the times `total × i / (h + 1)`; never the last hidden letter.
**Guessing:** equal after normalising and removing spaces. One letter off is “close” (shown in orange, “so close!” to you). One guess per 0.7 s.
**Scoring:** guesser 50 + round(100 × share of time left); drawer 25 per correct guesser and 5 per like (taken back if the like is).
**Actions:** `pick {word}`, `stroke {id, colour, width, points}`, `fill {id, colour, point}`, `undo`, `clear`, `guess {text}`, `rate {like}`.
**Hidden:** the word from those who have not solved it; the text of correct guesses until you have solved it.
**Leaving:** if the drawer leaves, the turn ends.
**Ending:** normal ranking by points.
**Bot:** is offered only words it can draw (Appendix J) and draws them stroke by stroke with a slight wobble. As guesser it cannot see: it uses the blanks and hint letters and only starts after three strokes.
**Board:** a square white canvas, instant local drawing with batches sent every 110 ms, incremental painting so fills are not repeated; tools pen/bucket, nine colours, three sizes, Undo, Clear, ink left in %; blanks for letters above; 👍 👎; a guess list and box. The word stamps in for those who know it.

### 18.9 Sequence Memory

`sequence-memory` · 1–10 · Party · 4 min · medium · purple
*“Watch the lights. Repeat them. One more every round.”*

**Settings:** `grid` 3 or 4 (3); `lives` 1–3 (2); `speed` relaxed 750 ms, normal 560 ms, fast 400 ms per tile (normal).
**Flow.** Level 1 has 3 tiles; each level adds one, up to level 40. *show* (0.8 s lead-in at first, 0.5 s later, then 600 ms + n × speed), *input* (4 s + 1.1 s per tile), *result* 1.4 s. All players see the same sequence at the same time.
**Rules.** A wrong tap or running out of time ends the level for you and costs a life; at zero you are out. The game ends when one or no player is left (alone: when you are out).
**Actions:** `{type:'tap', tile}`. **Hidden:** the sequence is sent only while it is shown.
**Ending:** highest level completed, then lives. “Kabir remembered 9 tiles in a row”; alone “Reached level 7”.
**Bot:** remembers well up to 4.5 + 9 × strength tiles, then slips more with every tile.
**Board:** coloured tiles that light up with a glow and a tap sound, in time with the server's clock. A mistake shakes the whole grid with a red ring. Lives as hearts, progress “4/7” beside each name. Your emblem flashes on lit tiles.

## 19. Playground games

### 19.1 Hand Cricket

`hand-cricket` · 2–6 · Playground · 5 min · easy · orange · teams
*“Odd or even? Throw your fingers, chase the target, don’t match the bowler.”*

**Settings:** `overs` 0–10 (2; 0 = unlimited): 1, 2, 3, 5, Unlimited. `wicketsPerPlayer` 1–3 (1). `pickSeconds` 3–30 (10): 5, 10, 15.

**Flow**

1. *toss-call:* a random captain (first player of a team) calls odd or even.
2. *toss-throw:* both captains throw 0–6 in secret; the sum decides.
3. *toss-choice:* the winner bats or bowls first.
4. *play:* for each ball, batter and bowler throw 0–6 at the same time. **Same number: out. Otherwise the batter scores their number.**
5. *break* 3.5 s, then the second innings with target = first score + 1.

**Details.** A batter who has lost all wickets is replaced by the next teammate. The bowler changes every 6 balls. An innings ends when all wickets are gone, the overs are bowled, or the target is reached. A 0 by both is also out.
**Actions:** `{type:'call', call}`, `{type:'throw', n}`, `{type:'choose', choice}`.
**Hidden:** a throw is not sent to anybody until both are in; your own is confirmed to you.
**Idle:** missing calls, throws and choices are random. **Leaving:** the team plays on; an empty team loses.
**Ending:** “Asha won by 2 wickets”, “Team Ravi won by 9 runs”, “Match tied on 14”. Score = own runs. Statistics runs, wickets, sixes, ducks.
**Bot:** predicts from what you threw after the same number before. Batting, it avoids the number it expects with probability 0.8 × strength and likes 4, 5 and 6; bowling, it throws the expected number with probability 0.6 × strength.
**Board:** two score cards in cricket form (“23/1 (1.4 ov)”), the batting side outlined with a “Batting” tag; “need 7 runs from 5 balls”; who is on strike and who bowls; seven buttons with finger emoji and numbers (keys 0–6). Both hands pump as fists and open together, then “OUT!”, “SIX!”, “FOUR!”, “Dot” or “+2” lands with weight. The last 12 balls are shown as circles, W for a wicket.

### 19.2 Goli

`goli` · 2–6 · Playground · 8 min · medium · blue
*“Marbles, aim and bragging rights.”*

**Settings:** `marbles` 9, 13, 17 (13); `shotsEach` 5–30 (12): 8, 12, 20; `turnSeconds` 10–60 (25): 15, 25, 40.
**Ground** (1000 × 1000): ring centre (500, 500), radius 320. Marbles radius 12 in a cross with 36 between centres. Shooter radius 15, mass 1.5, top speed 1700. Friction 360, soft walls 0.45, disc bounce 0.92.
**Rules**

1. Shoot from any point on the edge of the ring that does not touch a marble.
2. Every marble that comes to rest completely outside the ring is yours.
3. After a capture you shoot again, **at most two shots in a row**; the very first shot of the game is always a single one. If your shooter stopped inside the ring clear of other marbles, you shoot from there, otherwise from the edge.
4. The game ends when the ring is empty or everybody has used their shots.

**Actions:** `{type:'shoot', from, angle, power}` (`from` is the angle round the ring).
**Idle:** a weak automatic shot from a free place. **Leaving:** skipped; under two players the game ends.
**Ending:** normal ranking, “Asha won 6 marbles”.
**Bot:** makes 14 candidate shots that push a marble to its nearest edge, tests up to 1 + 5 × strength in the simulator, adds aim error up to 0.06 rad.
**Board:** a sandy ground with a dashed ring, glassy coloured marbles, slingshot aiming as in Carrom, a slider for the place on the ring, direction and power sliders, shot replay. Tells how many marbles and shots are left.

### 19.3 Stapoo

`stapoo` · 2–6 · Playground · 8 min · medium · yellow (hopscotch)
*“Hopscotch with a stone and steady feet.”*

**Settings:** `turnsEach` 6–30 (14): 8, 14, 20; `hopSeconds` 2–8 (4): 2, 4, 6; `wobble` “Steady hands”, “Normal”, “Windy day”.
**Court.** Rows from the near end: [1] [2] [3] [4 5] [6] [7 8]; a row is 110 deep, a box 120 wide, the throw line 60 before row 1.
**Rules**

1. *throw* (20 s): power 0–1 and aim −1…1. The stone lands at `y = power × (660 + 40) − 60`, `x = aim × 120`, plus random wobble (standard deviation x/y: 10/9, 16/13 or 24/18). It must land in your next box, at least 4 units from every line.
2. *hop:* go up the court and back, one row at a time, leaving out the row of your stone when it is a single box. `hopSeconds` for each hop, 2 s more for the first.
3. Clearing a box lets you throw for the next, at most two boxes per turn. A miss, a wrong hop or being too slow ends the turn.
4. When somebody clears box 8, the players after them in that round still get their turn. The game also ends when all turns are used.

**Actions:** `{type:'throw', power, aim}`, `{type:'hop', row}`.
**Ending:** most boxes cleared, normal ranking, “Meera cleared 8 boxes”.
**Bot:** aims at the middle of the box with an error that shrinks with strength; rarely mis-hops.
**Board:** the court seen from above, your target box pale yellow, cleared boxes green. Hold the button (or Space) to swing: the power bar rises and falls every 1.4 s, a dashed line and ring show where it would land; let go to throw. The stone drops in, a foot token springs from row to row. Tap boxes or press 1–8 to hop. Each result is explained: “The stone landed in box 4, not 3”.

### 19.4 Real-time games: common rules

Kabaddi, Kho Kho and Lagori share these (code in Appendix A):

- The server moves everybody every 66 ms (15 times a second) and sends the result. Clients send only the direction being held: `{type:'input', dx, dy}` with values from −1 to 1, when it changes, at most every 80 ms, snapped to 16 directions. A step after a stall counts at most 0.12 s.
- Clients draw at 60 fps by easing towards the latest position (factor `1 − e^(−14·dt)`) and jump when something is more than 120–200 units away.
- Controls: arrow keys or WASD, and an on-screen thumbstick (dead zone 18%). Losing focus stops you.
- Players are discs in the team colour (Chalk blue, Duster orange) with emblem and name; yours has a yellow outline. Large captions announce the phases.
- Bots steer every 130–390 ms with an error that shrinks with strength.
- Any split of 2–12 players into two non-empty teams works, 1 against 1 included.

### 19.5 Kabaddi

`kabaddi` · 2–12 · Playground · 6 min · hard · red · teams, real-time
*“One breath. Raid. Return.”*

**Settings:** `raidsEach` 2–12 (5): 2, 3, 5, 8; `breathSeconds` 10–40 (20): 15, 20, 30.
**Court** 1000 × 600, midline x = 500. Discs radius 18. Raider 270 units/s, defenders 245. Defenders cannot leave their half; bodies push each other apart.
**Flow.** *ready* 2 s, *raid*, *result* 1.6 s. Teams alternate; raiders take turns.
**A raid ends when**

- the raider is back over the midline: with touches, each touched defender is out and scores 1; without, an empty raid;
- the raider is **tackled** in the defenders' half: two defenders in contact at once, or contact that adds up to 0.6 s (it drains twice as fast when nobody touches): raider out, defence +1;
- breath runs out: raider out, defence +1;
- the raider has not crossed within 6 s: empty raid.

Every point brings back one of the scoring team's players who are out, longest out first. Putting a whole team out is a **lona**: +2 and all of them return.
**Actions:** `input` only; everything else follows from where people are.
**Ending:** most points after all raids; “Team Chalk wins 12–9”, “Drawn at 8–8”.
**Bot:** the raider approaches with a weave, heads home after a touch, when swarmed or when the breath left is only enough for the way back. Defenders keep their distance until there is a touch or support, then cut off the way home.
**Board:** a clay court with white lines, the raider ringed, ✋ over touched defenders, a breath bar “kabaddi-kabaddi… 12s” that turns red under 5 s, and a highlighted sentence with your job.

### 19.6 Kho Kho

`kho-kho` · 2–12 · Playground · 5 min · hard · green · teams, real-time
*“Chase, tap, “Kho!””*

**Settings:** `inningsSeconds` 30–180 (60): 45, 60, 90, 120; `inningsEach` 1–3 (1): 1, 2.
**Field** 1000 × 500, central lane y = 250 between posts at x = 70 and 930, eight sitting squares from x = 180, 91 apart. Discs radius 17. Chaser 265 units/s, runners 240.
**Rules**

1. One team chases with one active chaser; the other team runs.
2. The chaser cannot cross the lane except within 25 units of a post, and cannot turn back once moving left or right until reaching a post.
3. Next to a sitting square (46 units) the chaser calls **Kho**: control passes to the next teammate, who starts there, on the side being pushed towards (or the other side), free to go either way. At most once every 0.7 s. A one-person team hands over to itself, which still resets direction and side.
4. Touching a runner tags them out: 1 point. An innings ends when all are tagged or at time; then teams swap.

**Flow.** *ready* 2 s, *play*, *result* 2.2 s.
**Actions:** `input`, `{type:'kho'}`.
**Ending:** most tags; level on tags, the team that needed less chasing time wins (0.1 s or more), else a draw. “Team Chalk wins: level on 3 tags, but 4.2s faster”.
**Bot:** the chaser calls Kho to change side or direction; runners test eight directions and prefer distance, the other side of the lane and being behind the chaser.
**Board:** a grass field with posts, squares and sitting teammates, an arrow for the chaser's locked direction, a **Kho! (K)** button that is active near a square (K or Space).

### 19.7 Lagori

`lagori` · 2–12 · Playground · 8 min · hard · purple · teams, real-time (Seven Stones)
*“Knock the seven stones, rebuild before you are tagged.”*

**Settings:** `roundsEach` 1–4 (2): 1, 2, 3; `rebuildSeconds` 30–120 (60): 45, 60, 90.
**Field** 1000 × 640, pile at (520, 320) radius 48, throwing line x = 110. Discs radius 17. Hitters 245 units/s, seekers 250, whoever holds the ball 150. Ball 700 units/s, range 520.
**Flow**

1. *aim* 15 s per throw: the hitting team has three throws between them. `{type:'throw', angle, power}` travels 900 × power with a small wobble (0.035 rad); passing within 36 units of the pile knocks it over. Three misses: seekers +2, round over.
2. *scatter* 1.3 s: stones fly 90–320 units. *ready* 1.5 s.
3. *rebuild:* hitters pick up stones by touching them, **only the next one needed, biggest first**, and place them by reaching the pile. Seekers pick up the ball by touch, throw it (`{type:'throw', angle}`) at hitters or tag them while holding it. A hitter who is hit or tagged is out: seekers +1, a carried stone is dropped.
4. All seven stacked: hitters +5. The round also ends when all hitters are out or at time. *result* 2.2 s. Teams swap; 2 × `roundsEach` rounds.

**Idle:** a wild automatic throw in *aim*. **Ending:** most points; “Team Chalk wins 11–6”.
**Bot:** hitters fetch the next stone and swerve away from the ball holder; seekers go for the ball, close in, and throw with a lead that improves with strength.
**Board:** a sandy ground, the pile as stacked ellipses, numbered stones with the needed one outlined in yellow, carried stones above the carrier, a yellow ball, an aiming line to your pointer. Tap where to throw; a button “Throw at the nearest hitter” helps on phones. Progress “3/7 · 42s”.

---

# Part V: delivery

## 20. Quality rules and tests

**Unit tests (shared):** for every module: rules, scoring, timeouts, leaving, redacted views (a test that a secret never appears in another player's view), configuration limits. For all 32 games: init → random play with bots → an outcome; idle players never freeze a game; state is plain JSON (`structuredClone` and `JSON` round trip are equal); `apply` never changes its input. For bots: every game has a brain; stronger bots beat weaker ones; no brain is given a field that a player would not get.
**Server tests** (real server with embedded Postgres and real socket clients): sign-up, login, guest upgrade, reset, name rules and races; rooms, ready, kick, host change, blocking, spectators; duplicate actions; reconnect in time and too late; restart with restored rooms; matchmaking order; bot offer; adaptive strength; ledger idempotency, daily cap, shop, mastery items, escrow, refunds; security headers and origin checks.
**Browser tests** (Playwright, 1280 px and 390 px): sign-up to first finished game, two browsers in one room, bot flow, shop, every board mounts without console errors and without sideways scrolling.
**Whole games:** a script plays all 32 games to the end in real Chrome, one person against bots.

Totals in the current project: 363 unit and server tests, 92 browser tests, 32 full games.

**A game is done when** its rules, idle handling and leaving are tested; its view hides secrets; its bot can finish a game; its board works with touch and keyboard at 390 px; its sounds and motion follow section 3; its lobby settings, three gear items, line drawing, rules text and challenge or achievement hooks exist.

## 21. Build order

1. Monorepo, TypeScript, lint, shared contracts (Appendix A), empty web and server that talk to each other.
2. Design tokens, fonts, shared components, app shell in both themes, Landing with the playable demo.
3. Database, accounts, sessions, names, guest flow, settings.
4. RoomManager, sockets, lobby, chat, reactions, reconnect, with **Tic Tac Toe** as the first game from end to end.
5. The other turn-based board and paper games, then word games, then party games.
6. Physics and Carrom, Goli; then Stapoo.
7. Real-time helpers and Kabaddi, Kho Kho, Lagori.
8. Recording matches, XP, achievements, challenges, leaderboards, profile, friends, notifications.
9. Coins, daily reward, shop, cosmetics, gear on every board, stakes.
10. Bot driver, one brain per game, adaptive strength, matchmaking, search panel.
11. Motion pass, sounds, celebrations, versus card, reduced motion.
12. Hardening: limits, headers, hand-over, restart tests, precompressed files, full-game runs, phone checks.
13. Docker image, deployment, deep health check, documentation.

## 22. Configuration and hosting

All settings are environment variables (Appendix M), checked with zod at start. Production refuses to start on the embedded database, because a free host wipes its disk.

**Docker:** build stage installs, builds, precompresses and removes development packages; the final stage runs as `node` with a 384 MB heap limit and a health check on `/api/health`. The server serves the built web app when `SERVE_WEB_DIST` is set: fingerprinted files cached for a year, `index.html` never.

**Free hosting that fits this app**

| Part | Service | Notes |
|---|---|---|
| Web service (Docker) | Render free, region Singapore | sleeps after idle time; the client waits and says “RECESS is waking up” |
| Database | Neon free PostgreSQL | sleeps when nothing queries it, which is why `/api/health` never touches it |
| Live rooms | Render Key Value free | keeps games through restarts and deploys |

Set `DATABASE_URL`; the public address is detected from `RENDER_EXTERNAL_URL`. Optional: Google sign-in keys, SMTP for reset mail (free Render blocks ports 25, 465 and 587; use 2525), your own domain. `render.yaml` describes the services; `npm run verify https://…` checks a live site from outside.

**Scaling:** one server process owns the live rooms, which is enough for hundreds of players at a time. For more, route each room code to a fixed process and add the Socket.IO Redis adapter; the game modules do not change.

## 23. Known limits of the current version

- One server process at a time (see scaling). Without Redis, a restart ends running games and returns stakes.
- The word filter is a small list; reports and moderators do the real work.
- Password-reset mail needs an SMTP account.
- Bots cannot see drawings or hear songs; they use word shapes, hints and lists.
- English interface only.
- The word dictionary is not in this file (275,000 words). It comes from the npm package `an-array-of-english-words`.
- The app icons and link-preview picture are image files and are described, not included: the highlighter-yellow rounded square with a dark ✕ stroke from the logo.

## 24. Final acceptance checklist

1. Two phones on different networks can play every game from a shared link without signing up.
2. Refreshing in the middle of a game returns to the same position.
3. Changing the client's messages cannot win a game, see a secret or play out of turn.
4. A player who closes the app never freezes the others.
5. Quick play prefers a person; a bot is offered after 12 s; every bot is labelled; nothing in the interface or network traffic shows its strength.
6. Two accounts can never have the same display name, even when registering at the same instant.
7. No sequence of clicks creates or loses coins: the ledger always adds up to the balance.
8. Every page works at 390 px, with a keyboard, in both themes and with reduced motion.
9. Restarting the server with Redis keeps live games.
10. All tests of section 20 pass.

---

## 25. Safety, moderation, replays and social additions (24 Dec 2026)

This chapter adds to chapters 4–9 and replaces them where they differ.

### 25.1 Accounts

- **Failures:** 15 wrong passwords in 15 minutes lock password sign-in for that account (counters in the ephemeral store, keyed by a normalised name). A reset clears the lock. Per-address limits use `cf-connecting-ip` on Render, otherwise the socket address, or `X-Forwarded-For` only as deep as `TRUST_PROXY` says.
- **Google with a matching e-mail:** links, but first removes the old password, all sessions and reset links.
- **Password change or reset:** ends all other sessions, deletes every reset link in the same transaction. At most 3 reset mails an hour per address, sent after answering.
- **Two-step sign-in:** TOTP (SHA-1, 6 digits, 30 s, ±1 step). A step is accepted only if greater than `totp_last_step`, set by one conditional update, so a code works once. The secret is stored with AES-256-GCM under `ENCRYPTION_KEY`; without the key production hides the feature. Eight recovery codes, stored hashed, single use. After the password, the server sets a five-minute HttpOnly cookie `recess_mfa` that allows five tries, and the page moves to `/login?step=code`.
- **Proof again:** turning two-step on or off, new recovery codes and deleting the account ask for the password (the username if there is none) and a code when two-step is on. Guests need no proof.
- **Devices:** `GET /api/auth/sessions` gives browser, first and last use; `DELETE /api/auth/sessions/:id|others` ends them. Ending a session closes its sockets within 50 ms; the browser then refetches who it is and either reconnects or shows the sign-in page.
- **Export:** `GET /api/me/export`, five an hour, a JSON file with everything held about the player, no secrets and nobody else's private data.

### 25.2 Live connection

One token bucket per person (30 burst, 15/s) shared by all tabs, 8 connections at most, 20 new rooms a minute, one invite per friend per 30 s and 15 a minute. A removed player can't rejoin until the host invites them. Changes to name, avatar and gear reach all open connections. The same chat line four times in 30 s, or eight lines in 10 s, pauses that player's chat for five minutes and raises a flag.

### 25.3 Moderation

Roles `player`, `moderator`, `admin`, given with `npm run staff -- <username> <role>`. Every `/api/mod/*` route answers 404 to others; in production staff need two-step sign-in.

| Decision | Who | Limit |
| --- | --- | --- |
| Warn, mute, unmute, reset name, clear bio, suspend, lift | moderator | mute and suspend from 1 hour to 30 days |
| Ban for good, change role | admin | |

Nobody can act on themselves or on a role equal to or above their own. Each decision needs a reason, is written to `moderation_actions` (rows can't be edited), and is shown to the player. A suspension ends their game and connection. They can then only read the reason, appeal (one open, two a week), export, delete or sign out. A moderator can't reject an appeal against their own decision.

Reports keep the reported player's last ten chat lines when sent from the room. One open report per pair. An hourly check raises flags, once a day each, for: 300 or more coins won in stakes from the same player in 24 hours, 40 or more two-player games between one pair in 24 hours, and a wallet that disagrees with the ledger. Flags never punish.

`/mod` has tabs Reports, Appeals, Flags, Players and History; a player's name opens a sheet with the decision form, history, reports, flags and latest coins. Staff never see e-mail addresses.

### 25.4 Replays

For every game except the real-time ones, Skribbl, Type Racer, Typing Test, Truth or Dare and Would You Rather (`hasReplay` in the registry), the server stores what a spectator sees after each change, with whose turn it was. Identical frames are skipped. Limits: 800 frames, 4 MB raw, 300 kB gzipped; a bigger match keeps no replay. Not kept across a server restart. `match_replays` rows go after `REPLAY_DAYS` (30). Names are looked up when watching, so a deleted account shows as “Former player”.

`/replay/:matchId` for the people who played; `/shared/:token` for anyone with a link one of them made, until it is turned off. The page shows the game's own board, not clickable, with previous, play, next, a slider, 1×/2×/4× and arrow keys.

### 25.5 Challenge a friend and Pick for us

**Challenge** (Friends, for friends who are online, and on a friend's profile) lists games two can play, opens a private room and sends the invite. **Pick for us** (Home) asks how many are playing, flicks through covers for about two seconds, and settles on a random fitting game with one random house rule taken from the lobby's own options, and only values the game keeps. It always opens a private room; matchmaking uses standard rules only. With reduced motion the result appears at once.

### 25.6 New tables and columns

`users`: role, totp_secret, totp_enabled_at, totp_last_step, suspended_until, suspend_reason, muted_until. `sessions`: last_seen_at. `reports`: evidence, handled_by, handled_at. New: `recovery_codes`, `moderation_actions`, `appeals`, `risk_flags`, `match_replays`. Triggers refuse updates and direct deletes on `coin_ledger` and `moderation_actions`; deleting an account still removes its rows.

## 26. The deck: look, album, Trump Cards and ID card (0.3.0)

This chapter adds to the design chapters and replaces them where they differ.

### 26.1 Look

One idea carries the design: every game is a printed card, like a matchbox label. A card has a cream border, a flat accent colour, a background pattern by shelf (sun rays for playground, checks for board, graph paper for paper and pen, ruled lines for word, dots for party), an original flat illustration with a 6-unit ink outline on a 300×300 stage, the name in painted lettering (Shrikhand, cream with an ink edge), and a strip with players, card number and minutes. Cards lean towards the mouse and lift; with reduced motion they stay still.

Type: Shrikhand for game names and big moments only; Bricolage Grotesque, set narrow (82–88 %) and tight for headings; Figtree for text; Caveat for handwritten scores. Buttons and panels have a 2 px ink edge and a solid 4 px lower edge that gives when pressed. Graph paper fades out below the head of each page. Illustrations are in `components/art/scenes.tsx`, the card in `components/GameCover.tsx`.

### 26.2 Album

`/album` shows all 32 cards in deck order. A card is owned once the player has any mastery points in that game, so it needs no table of its own. Edges by mastery tier: New kid plain, Regular bronze, Captain and Champion silver, Legend gold with a moving shine. Cards not owned show only a dark outline and their number. The first counted game sends `newCard` in `match:reward`, which the results screen turns into a small reveal.

### 26.3 Trump Cards (`trump-cards`, party, 2–6 players)

- **Deck:** one card per game with five numbers from 1 to 99: Brains, Luck, Speed, Noise, Legend (`data/cards.ts`). No two cards share a number in the same column, and every card is in the top half somewhere.
- **Settings:** cards each 5, 8 or 10 (fewer if the deck runs short), rounds 10, 20 or 40, time to call 10, 20 or 30 s.
- **Round:** a random leader first. The leader calls a number from their own top card. All top cards turn over for 3.8 s; the highest takes them, own card first, to the bottom of their pile, plus anything in the middle, and leads next. A tie leaves the cards in the middle. Out of time means a random call.
- **End:** one player has cards left, or the rounds run out. The biggest pile wins; equal piles draw. A player who leaves puts their cards in the middle.
- **Hidden:** players receive only their own top card, everyone's card counts and the last reveal. Spectators receive no top cards.
- **Bot:** calls the number that beats most of the deck, blurred by its skill.

### 26.4 ID card

Home shows the player's name, avatar, level (as “Class”), XP, games, wins, streak and cards. **Share my ID card** draws a 1080×1080 picture in the browser and opens the share sheet on phones or saves the file elsewhere. Nothing is uploaded.

## 27. Rewards, shop and room additions (0.4.0)

This chapter adds to the earlier ones and replaces them where they differ. The reasoning is in `docs/ENGAGEMENT.md`.

### 27.1 Characters and stickers

`data/avatars.ts` lists 20 free avatars; `components/art/avatars.tsx` draws them and the 12 shop ones on a 100×100 stage: an object with a face, a 4-unit ink outline and a flat coloured disc behind. The 16 old ids map to a new character, so stored accounts keep working. `avatar-champ-<game>` is a gold medallion with the game's picture, granted at Champion. Every other small picture is a die-cut sticker (`public/stickers`, named by code point, made by `scripts/stickers.py`), so nothing depends on the device's emoji.

### 27.2 Chakris

Id `chakri-<game>-<1…4>`, stored in `inventory`. Finishes and odds: Classic 62, Midnight 25, Prism 10, Golden 3. A counted game adds 1 crunch, a win 2, the first win of the day 2 more; 4 crunches make a packet. New wallets start with 1 packet and 2 crunches. `POST /api/packets/open` draws on the server: finish first, then a game (games you've played count three times), never one you own; if a finish is complete the nearest other is used. A full set of four pays 100 coins; with all 128 found a packet pays 40. Packets also come on days 3 and 7 of attendance.

### 27.3 Streaks and goals

`streakToday()` decides the attendance streak: one missed day is covered by a sick note if none was used in the last 7 days (`wallets.sick_day`). Friend streaks are worked out from match history: days in a row (UTC) with a finished game together, up to today or yesterday. “Almost there” (`components/AlmostThere.tsx`) ranks packet, saved-for item, mastery, chakri sets, level and homework by how complete they are and shows three.

### 27.4 Shop

New slots, all cosmetic: `table` (a full colour theme for the game area, own screen only), `effect` (plays on each accepted move, whole room), `plate` (behind the name), `sound` (own device). `dealsFor(day)` picks one gear item and three from different shelves at 25% off, rounded to 5 coins; the server charges `priceToday()`. The fitting room shows what's tried on over what's worn, on a small working board.

### 27.5 Celebrations and sound

`celebrate/cheers.ts` gives each game three scenes: a choreography (one of 14 in `stage.ts`), props, lettering and an announcer line. The scene is chosen from room code and result, so everyone sees the same one. It lasts 4 s and a tap skips it; the winner's shop finisher follows. Reduced motion skips it. A bot's win stays quiet. Announcer lines are files in `public/voice` (`win/<game>-<n>`, `housie/<1…90>`, `ui/…`), recorded with the Kokoro speech model. `lib/sound.ts` synthesises everything else from modelled bars, bells, drums and noise.

### 27.6 Bots

`think()` spreads delays log-normally (about 10% snap decisions, 12% long hesitations). The driver adds a personal tempo of 1 to 1.35 that drifts, never beyond 70% of the time left. Ludo and Snake and Ladder wait 130 ms per step for the last token. A bot answers a reaction 45% of the time. A bot is offered after `BOT_OFFER_SECONDS` (5).

### 27.7 Truth or Dare

After the choice, a person who has asked least gets 45 s to write the question (5 to 140 characters, word filter) or use the pack; leaving or running out of time uses the pack. Bots never ask. The host can turn it off (`friendsAsk`).

### 27.8 Rooms, pop-ups and bug reports

`room:call {url|null}`: private rooms only, https links to known call services. A refused start while in a game carries `busy: {code, gameId}`, which the app turns into a pop-up with **Back to my game** and **Leave it and start this**. `AwayReminder` asks after 30 s away from a running game, then every 2 minutes. `POST /api/bugs` (6 an hour) stores a message with page, game, browser and screen size; staff read them at `/mod?tab=bugs`.

## 28. Waiting room, chat bar and quiet rooms (0.5.0)

- **Waiting room** (`public/wake`, plain HTML/CSS/JS). Polls `/api/health` every 2.5 s (readable from any origin). Hidden for the first 1.4 s so an awake server is entered without a flash. Countdown from 60 s, then "Any second"; the bar never claims to finish early. The game: hold to move; the teacher goes write → turning (warning, 330–620 ms) → watch (700–1500 ms, 140 ms of grace); moving while watched ends the run; each escape makes it faster. When the server answers, visitors who aren't playing go in at once, others get a button and go in when the run ends. `?to=` accepts only paths on the game's own site.
- **Service worker** (`public/sw.js`). Page loads only, never `/api/`. If the reply lacks the `x-recess` header, fails, or takes 4 s, it shows the cached waiting room; for 90 s after a wake-up it steps aside.
- **Chat.** From 1280 px a panel stays beside the board. Below that, `ChatDock` is a fixed bar: the latest message for 6 s, an unread count, and a sheet of at most 55% of the height, lifted above the on-screen keyboard through `visualViewport`.
- **Quiet rooms.** `activeAt` moves on every accepted room event or game action by a person, except `room:sync` and `room:join`. A minute before `ROOM_IDLE_MINUTES` (10) the snapshot carries `closesAt`; `room:stay` or any action clears it; otherwise the room closes and stakes are refunded.

## 29. Email confirmation and names (0.6.0)

**Codes** (`services/email-code.ts`), active when `EMAIL_CODES=true` and mail is configured. Register answers `{emailCode: "r•••@…"}` and sets the httpOnly cookie `recess_mail` (10 min); no account exists yet. `POST /api/auth/email-code {code}` creates it and signs in; `/resend` gives a new code after 30 s. The store holds a hash of ticket and code: 5 tries per ticket, one use, 6 mails an hour per address. Signing in never needs one.

**Names** (`services/names.ts`). This replaces the display-name rules above. The @username is unique without regard to case. A display name is 1–24 characters of anything visible (any script, emoji, symbols), cleaned of control and invisible characters; refused only if rude, staff-sounding or stacked with accents. It needn't be unique: rooms number namesakes (“Sai”, “Sai (2)”), and lists show the @username beside it.

## 30. Finding people, lobbies, bot levels and endings (0.7.0)

This replaces earlier rules on matchmaking, hidden bot strength, private-only stakes and celebrations.

**Find an opponent** pairs exactly two people from the queue into a room marked `matched`, which is never listed. After about 8 s alone the player is offered a public lobby or a bot. Games with a minimum above two refuse the queue.

**Public lobbies.** `lobby:join {gameId}` takes a seat at the fullest open table for that game (host online, no stake, not blocked) or creates a public room. `room:privacy {isPrivate}` is for the host, in the lobby. Truth or Dare is always private.

**Stakes** work in public rooms. The escrow key starts with `public:`; a player whose net winnings under that prefix reach 500 in a UTC day can't start another public coin game. Nothing is taken when a start is refused.

**Bot levels.** `bot:play` and `room:add-bot` take `level` (easy 0.12, medium 0.5, hard 0.94 on the internal scale); `room:bot-level` changes it in the lobby. For board games the server keeps each bot's last two answers per position, per game and group of players, in memory. `pickBest` holds a small penalty against them, small enough that a hard bot never plays a losing move just to be different.

**Endings.** When a game finishes in front of you, the board stays clear until its last move has played (`lib/finale.ts`: the length of the shot in physics games, 1.8–2.8 s elsewhere). Then the result shows. The game's celebration plays for winners and spectators only.

**Rematch.** `room:rematch {vote, decline?}`; the other players get a pop-up on any page. A decline is shown to whoever asked and can be taken back.

**Guests** get XP, records and leaderboard places like anyone else, but no coins, badges, mastery or challenges. Migration 0008 counted their earlier games. Guests idle for 14 days are still deleted, and leave the board then.

**Moderation desk.** `GET /api/mod/users?kind=all|guests|accounts&q=` lists the latest 200 players with games, last seen, online and `rude` (today's word filter). `POST /api/mod/guests/delete {ids}` is admin only, ignores registered accounts, signs the guests out and notes their names in the history. The word filter blocks some words anywhere and others only on their own, so names like Harshit pass. `GET /api/mod/devices` returns totals by device and browser, one count per player from their latest session, never names. `GET /api/mod/users/:id` includes `card`, the report card.

**Report card** (`services/report-card.ts`, `components/ReportCard.tsx`): games against people, against bots and practice runs are kept apart; each win rate is wins out of games of that kind. Migration 0009 filled in guests' earlier winning streaks.

**Admins** own every shop item while they are admins; nothing is written to their inventory.

## 31. Shots and fresh questions (0.8.0)

**Shots.** `simulate` returns `tracks`: per disc, a point `[t, x, y, speed]` wherever it was hit, bounced, fell in or stopped. `trackAt(track, t, friction)` gives the place at any moment. `games/shot.tsx` moves each piece as its own layer, directly on every frame. A shot by someone else is preceded by `SHOT_SLIDE_MS` (striker to its spot) and `SHOT_AIM_MS` (drawn back); clocks and bots allow for it.

**Fresh questions.** `deal(ctx, items, n)` gives items nobody at the table has had, then those seen longest ago. `ctx.seen` comes from the server's `rooms/seen.ts`: per player and game, up to 900 short codes, saved in the store for 14 days, deleted with the account. Used by Would You Rather, Truth or Dare, Dumb Charades, Hangman, 20 Questions, Skribbl, Type Racer, Wordle Race, Name Place Animal Thing (letters) and Chinese Whispers (starters).

**Between rounds** `TurnBanner` takes `upNext` (“Next question”) and counts down to it instead of showing the clock; results stay up 4 s (6 s in Name Place Animal Thing).

**Giving up in 20 Questions**: action `{ type: 'give-up', agree }`, for the guessers only. The round ends when all of them agree; one `agree: false` ends the vote until the next question. The answerer scores 10, as when the questions run out. Bots always agree.

# Part VI: appendices (source text)

## Appendix A. Core contracts

Shared TypeScript files. Every game, both physics-based and real-time, depends on these.

**engine.ts**

````ts
/**
 * RECESS shared game engine contract.
 *
 * Every game is a pure, deterministic state machine. The server owns the only
 * authoritative copy of a game's state and is the only place `init`, `apply`
 * and `tick` ever run for real matches. Clients receive `view(state, viewer)`,
 * which redacts hidden information (secret picks, charade prompts, etc.).
 *
 * Determinism: all randomness comes from the injected `Rng`, and all time
 * comes from `ctx.now`. That makes every game unit-testable and replayable.
 */

import type { Seen } from './deal.js';

export interface Rng {
  /** Float in [0, 1). */
  next(): number;
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
}

/** Mulberry32 seeded PRNG – used by tests and replays. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return rngFrom(next);
}

/** Build an Rng from any uniform [0,1) source (server uses crypto). */
export function rngFrom(next: () => number): Rng {
  const int = (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min;
  return {
    next,
    int,
    pick: <T>(items: readonly T[]): T => {
      if (items.length === 0) throw new Error('pick from empty list');
      return items[int(0, items.length - 1)] as T;
    },
    shuffle: <T>(items: readonly T[]): T[] => {
      const out = items.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(0, i);
        [out[i], out[j]] = [out[j] as T, out[i] as T];
      }
      return out;
    },
  };
}

export interface PlayerRef {
  id: string;
  name: string;
  /** Team index for team games (0-based); assigned by the lobby. */
  team?: number;
  /** Played by RECESS rather than a person. */
  bot?: boolean;
}

export interface GameServices {
  /** Dictionary lookup for word games (server injects a full English word list). */
  isWord?(word: string): boolean;
}

export interface GameContext {
  rng: Rng;
  /** Epoch ms supplied by the server clock. */
  now: number;
  /** Current room host (some games give the host referee powers). */
  hostId?: string;
  services?: GameServices;
  /** What these players have been given before, so questions and words don't come round again (see deal.ts). */
  seen?: Seen;
}

/** Thrown for any rejected player action. Message is safe to show players. */
export class GameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GameError';
  }
}

export function assertGame(cond: unknown, message: string): asserts cond {
  if (!cond) throw new GameError(message);
}

export interface GameOutcome {
  /** Player ids that won. Empty + draw=true means a draw. */
  winners: string[];
  draw: boolean;
  /** Final score per player id (game-specific meaning). */
  scores: Record<string, number>;
  /** Short human summary for result screens and match history. */
  summary: string;
  /** Optional per-player stats that feed achievements (e.g. runs, sixes). */
  stats?: Record<string, Record<string, number>>;
  /** Single-player practice run: recorded as a personal best, never as a win, loss or draw. */
  solo?: boolean;
}

export type GameCategory = 'paper' | 'playground' | 'party' | 'board' | 'word';

export interface GameMeta {
  id: string;
  name: string;
  tagline: string;
  category: GameCategory;
  minPlayers: number;
  maxPlayers: number;
  /** Uses teams (lobby assigns players to team 0 / 1). */
  teams?: boolean;
  difficulty: 'easy' | 'medium' | 'hard';
  avgMinutes: number;
  rules: string[];
  /** Only playable in private rooms (no public rooms or matchmaking), e.g. Truth or Dare. */
  privateOnly?: boolean;
  /** Real-time arena game: the server ticks continuously and clients send held inputs. */
  realtime?: boolean;
  /** Accent hue used for the game's card illustration. */
  accent: 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'orange';
}

export interface GameModule<S, A, C> {
  meta: GameMeta;
  /** Zod-like parser for config coming from the lobby (host-controlled). */
  parseConfig(raw: unknown): C;
  defaultConfig: C;
  /** Parse an untrusted action payload. Throws GameError when malformed. */
  parseAction(raw: unknown): A;
  init(players: PlayerRef[], config: C, ctx: GameContext): S;
  /** Validate + apply. Must throw GameError for invalid actions and never mutate `state`. */
  apply(state: S, playerId: string, action: A, ctx: GameContext): S;
  /** Absolute epoch ms when `tick` must next run (timers), or null. */
  deadline(state: S): number | null;
  /** Advance timers. Called by the server at/after `deadline`. */
  tick?(state: S, ctx: GameContext): S;
  /** A player left permanently (forfeit / kicked). */
  removePlayer?(state: S, playerId: string, ctx: GameContext): S;
  /** Redacted per-player view. `viewer` may be null for spectators. */
  view(state: S, viewer: string | null): unknown;
  /** Player ids expected to act right now (for UI + idle detection). */
  activePlayers(state: S): string[];
  outcome(state: S): GameOutcome | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameModule = GameModule<any, any, any>;

/** The two sides, named the same on every board and in every result. */
export const TEAM_NAMES = ['Team Chalk', 'Team Duster'] as const;

export const deepClone = <T>(v: T): T => structuredClone(v);

/** Normalise free text answers for comparison (case/space/diacritics insensitive). */
export function normalizeText(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
````

**protocol.ts**

````ts
import { z } from 'zod';
import { BOT_LEVELS, type BotLevel } from './bots/types.js';
import type { GameOutcome } from './engine.js';
import type { Cosmetics, MatchReward } from './economy.js';

/** Sent when a room can't be opened yet because a new server version is taking over; clients retry. */
export const SERVER_RESTARTING = 'RECESS is updating — reconnecting you in a moment';

/** Quick reactions players can float over the board. */
export const REACTIONS = ['😂', '🔥', '👏', '😱', '😭', '🤯', '👀', '🎉'] as const;

/** Room codes: 6 chars from an unambiguous alphabet (no 0/O/1/I/L). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(new RegExp(`^[${ROOM_CODE_ALPHABET}]{6}$`), 'Room codes are 6 letters/numbers');

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  avatar: string;
  level: number;
  isGuest: boolean;
}

export interface RoomPlayer {
  id: string;
  username: string;
  displayName: string;
  avatar: string;
  isGuest: boolean;
  /** A RECESS bot, always labelled as one. */
  isBot?: boolean;
  ready: boolean;
  connected: boolean;
  team: 0 | 1 | null;
  /** Spectators joined after the game started (they watch until the next game). */
  spectator: boolean;
  /** Equipped shop cosmetics (frame, name colour, dice, card back, celebration). */
  cosmetics?: Cosmetics;
}

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface RoomSnapshot {
  code: string;
  gameId: string;
  hostId: string;
  isPrivate: boolean;
  /** Two strangers paired by “Find an opponent”: never listed as a lobby. */
  matched?: boolean;
  /** How strong the bots in this room are, as chosen by a player. */
  botLevel?: BotLevel;
  /** Coins each player puts in (0 = not playing for coins). */
  stake: number;
  /** Stakes are being collected; the game starts in a moment. */
  starting?: boolean;
  status: RoomStatus;
  config: unknown;
  players: RoomPlayer[];
  maxPlayers: number;
  /** Monotonic version; clients drop out-of-order updates. */
  version: number;
  /** Redacted game view for the receiving player. */
  game: unknown | null;
  activePlayers: string[];
  deadline: number | null;
  serverNow: number;
  outcome: GameOutcome | null;
  rematchVotes: string[];
  /** Players who said no to a rematch. */
  rematchDeclined?: string[];
  matchId: string | null;
  /** Set when nobody has done anything for a while: the room closes then unless someone does. */
  closesAt?: number;
  /** Video call for this room (Meet, Zoom…), pasted in by a player. Private rooms only. */
  call?: { url: string; by: string } | null;
}

const CALL_HOSTS = ['meet.google.com', 'zoom.us', 'teams.microsoft.com', 'teams.live.com', 'whereby.com', 'meet.jit.si'];
/** A video call link we're willing to show to a room, tidied up; null for anything else. */
export function callUrl(raw: string): string | null {
  // Host, then a path of plain URL characters. No user:password@, ports, spaces or quotes.
  const m = /^(?:https:\/\/)?([a-z0-9.-]+)(\/[\w\-./?=&%~+,#:]+)$/i.exec(raw.trim());
  if (!m) return null;
  const host = m[1]!.toLowerCase();
  if (!CALL_HOSTS.some((h) => host === h || (h === 'zoom.us' && host.endsWith('.zoom.us')))) return null;
  return m[2] === '/new' ? null : `https://${host}${m[2]}`;
}
/** Games that are better when you can see or hear each other. */
export const CALL_GAMES: ReadonlySet<string> = new Set(['truth-or-dare', 'dumb-charades', 'antakshari', 'would-you-rather', 'twenty-questions', 'chinese-whispers', 'tambola']);

/** One finished match, move by move, as someone watching would have seen it. */
export interface Replay {
  gameId: string;
  summary: string;
  endedAt: string;
  /** Who won, by seat id. */
  winners: string[];
  seats: { id: string; name: string; username: string | null; avatar: string; team: 0 | 1 | null; bot: boolean }[];
  /** `a`: whose turn it was; `v`: the board. */
  frames: { a: string[]; v: unknown }[];
  shareToken?: string | null;
}

export interface ChatMessage { id: string; from: string; name: string; text: string; at: number }

/** Client → server events with payload schemas (validated server-side). */
export const clientEvents = {
  'room:create': z.object({ gameId: z.string().max(40), isPrivate: z.boolean().default(true), config: z.unknown().optional() }),
  'room:join': z.object({ code: roomCodeSchema }),
  'room:leave': z.object({}).optional(),
  'room:ready': z.object({ ready: z.boolean() }),
  'room:stake': z.object({ amount: z.number().int().min(0).max(100) }),
  'room:react': z.object({ emoji: z.enum(REACTIONS) }),
  'room:config': z.object({ config: z.unknown() }),
  'room:game': z.object({ gameId: z.string().max(40) }),
  'room:team': z.object({ playerId: z.string().max(64), team: z.union([z.literal(0), z.literal(1)]) }),
  'room:kick': z.object({ playerId: z.string().max(64) }),
  'room:transfer-host': z.object({ playerId: z.string().max(64) }),
  'room:start': z.object({}).optional(),
  'room:lobby': z.object({}).optional(),
  /** `decline`: a clear no, shown to whoever asked. */
  'room:rematch': z.object({ vote: z.boolean(), decline: z.boolean().optional() }),
  'room:privacy': z.object({ isPrivate: z.boolean() }),
  /** Sit down at an open public table for this game, or open one. */
  'lobby:join': z.object({ gameId: z.string().max(40) }),
  'room:chat': z.object({ text: z.string().trim().min(1).max(200) }),
  'room:invite': z.object({ userId: z.string().max(64) }),
  'game:action': z.object({ actionId: z.string().min(8).max(64), action: z.unknown() }),
  'queue:join': z.object({ gameId: z.string().max(40) }),
  'queue:leave': z.object({}).optional(),
  /** Play a bot now (you still get a real opponent if one is waiting). */
  'bot:play': z.object({ gameId: z.string().max(40), level: z.enum(BOT_LEVELS).optional() }),
  'room:add-bot': z.object({ level: z.enum(BOT_LEVELS).optional() }).optional(),
  'room:bot-level': z.object({ level: z.enum(BOT_LEVELS) }),
  'room:sync': z.object({}).optional(),
  /** “We’re still here”: keeps a quiet room open. */
  'room:stay': z.object({}).optional(),
  'room:call': z.object({ url: z.string().trim().max(300).nullable() }),
} as const;

export type ClientEvent = keyof typeof clientEvents;
export type ClientPayload<E extends ClientEvent> = z.input<(typeof clientEvents)[E]>;

export type Ack<T = unknown> = { ok: true; data?: T } | { ok: false; error: string; /** You're still in a game: which one. */ busy?: { code: string; gameId: string } };

export interface QueueStatus {
  gameId: string;
  waiting: number;
  position: number;
  /** When the search began (server clock). */
  since: number;
  /** Nobody has turned up yet: offer a public lobby or a bot. */
  offerBot: boolean;
}

export interface ServerToClient {
  'room:state': (snap: RoomSnapshot) => void;
  'room:closed': (p: { reason: string }) => void;
  'room:chat': (m: ChatMessage) => void;
  'room:kicked': (p: { reason: string }) => void;
  'game:error': (p: { actionId?: string; error: string }) => void;
  'queue:status': (p: QueueStatus | null) => void;
  'queue:matched': (p: { code: string }) => void;
  'presence:update': (p: { userId: string; online: boolean; inGame?: string | null }) => void;
  'invite:received': (p: { from: PublicUser; code: string; gameId: string }) => void;
  'notify': (p: { kind: 'friend-request' | 'friend-accepted' | 'achievement' | 'level-up' | 'info'; title: string; body?: string }) => void;
  'match:reward': (r: MatchReward) => void;
  'room:reaction': (p: { from: string; emoji: string; id: string }) => void;
  'wallet:changed': (p: { balance: number }) => void;
}
````

**physics.ts**

````ts
/**
 * Minimal deterministic 2D physics for shot-based games (Carrom, Goli, Lagori throws).
 * Discs on a rectangular table with rolling friction, elastic disc–disc collisions,
 * restitution off the rails and optional pockets. A shot is simulated on the server to rest;
 * clients just replay the recorded frames, so every screen shows the same result.
 */

export interface Disc {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  m: number;
  /** Removed from play (pocketed / knocked out). */
  out?: boolean;
}

export interface Pocket { x: number; y: number; r: number }

export interface Table {
  w: number;
  h: number;
  /** Rolling deceleration in units/s². */
  friction: number;
  /** Rail bounce (0..1). Set `walls: false` for open ground. */
  rail: number;
  walls: boolean;
  disc: number; // disc–disc restitution
  pockets: Pocket[];
}

export interface ShotResult {
  discs: Disc[];
  /** Disc ids in the order they were pocketed. */
  pocketed: string[];
  /** First disc the moving cue disc touched (null if none). */
  firstContact: string | null;
  /**
   * How each disc that moved got there: [idIndex, then t(ms), x, y, speed for every point where it was hit,
   * bounced, fell in or stopped]. Read with `trackAt`.
   */
  tracks: number[][];
  /** Every knock worth hearing: [t(ms), speed]. */
  hits: [number, number][];
  ids: string[];
  durationMs: number;
}

const DT = 1 / 240;
const MAX_SECONDS = 9;
const REST = 4; // speed below which a disc stops (units/s)

/** Simulate until everything is at rest. Pure: input discs are not mutated. */
export function simulate(input: Disc[], table: Table, cueId: string | null): ShotResult {
  const discs = input.map((d) => ({ ...d }));
  const ids = discs.map((d) => d.id);
  const pocketed: string[] = [];
  let firstContact: string | null = null;
  const paths = new Map<Disc, number[]>();
  const hits: [number, number][] = [];
  const turned = new Set<Disc>();
  const ms = (n: number) => Math.round(n * DT * 1000);
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const point = (d: Disc, at: number) => [ms(at), r1(d.x), r1(d.y), Math.round(Math.hypot(d.vx, d.vy))];
  discs.forEach((d, i) => { if (d.vx || d.vy) paths.set(d, [i, ...point(d, 0)]); });
  const maxSteps = Math.round(MAX_SECONDS / DT);
  let step = 0;
  const live = () => discs.filter((d) => !d.out);

  for (; step < maxSteps; step++) {
    const moving = live().filter((d) => d.vx !== 0 || d.vy !== 0);
    if (!moving.length) break;

    // Integrate with friction.
    for (const d of moving) {
      const sp = Math.hypot(d.vx, d.vy);
      const ns = sp - table.friction * DT;
      if (ns <= REST) {
        d.vx = 0;
        d.vy = 0;
        turned.add(d);
        continue;
      }
      d.vx *= ns / sp;
      d.vy *= ns / sp;
      d.x += d.vx * DT;
      d.y += d.vy * DT;
    }

    // Pockets: a disc whose centre enters a pocket falls in.
    for (const d of live()) {
      for (const p of table.pockets) {
        if (Math.hypot(d.x - p.x, d.y - p.y) < p.r) {
          d.out = true;
          d.vx = 0;
          d.vy = 0;
          d.x = p.x;
          d.y = p.y;
          pocketed.push(d.id);
          turned.add(d);
          break;
        }
      }
    }

    // Rails.
    if (table.walls) {
      for (const d of live()) {
        const { vx, vy } = d;
        if (d.x < d.r) { d.x = d.r; d.vx = Math.abs(d.vx) * table.rail; }
        if (d.x > table.w - d.r) { d.x = table.w - d.r; d.vx = -Math.abs(d.vx) * table.rail; }
        if (d.y < d.r) { d.y = d.r; d.vy = Math.abs(d.vy) * table.rail; }
        if (d.y > table.h - d.r) { d.y = table.h - d.r; d.vy = -Math.abs(d.vy) * table.rail; }
        if (vx !== d.vx || vy !== d.vy) {
          turned.add(d);
          if (Math.hypot(vx, vy) > 250) hits.push([ms(step + 1), Math.round(Math.hypot(vx, vy) * 0.6)]);
        }
      }
    }

    // Disc–disc collisions (impulse along the normal).
    const L = live();
    for (let i = 0; i < L.length; i++) {
      for (let j = i + 1; j < L.length; j++) {
        const a = L[i]!;
        const b = L[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = a.r + b.r;
        if (dist >= min || dist === 0) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        // Still until now: its path starts here.
        for (const [i2, d] of [[i, a], [j, b]] as const) if (!paths.has(d)) paths.set(d, [discs.indexOf(L[i2]!), ms(step), r1(d.x), r1(d.y), 0]);
        // Separate overlap proportionally to inverse mass.
        const overlap = min - dist;
        const ia = 1 / a.m;
        const ib = 1 / b.m;
        a.x -= nx * overlap * (ia / (ia + ib));
        a.y -= ny * overlap * (ia / (ia + ib));
        b.x += nx * overlap * (ib / (ia + ib));
        b.y += ny * overlap * (ib / (ia + ib));
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel >= 0) continue;
        if (firstContact === null && cueId) {
          if (a.id === cueId) firstContact = b.id;
          else if (b.id === cueId) firstContact = a.id;
        }
        // Discs rolling along together touch at every step; only real knocks bend a path noticeably.
        if (-rel > 12 || !a.vx && !a.vy || !b.vx && !b.vy) turned.add(a).add(b);
        if (-rel > 40) hits.push([ms(step + 1), Math.round(-rel)]);
        const jImp = (-(1 + table.disc) * rel) / (ia + ib);
        a.vx -= jImp * ia * nx;
        a.vy -= jImp * ia * ny;
        b.vx += jImp * ib * nx;
        b.vy += jImp * ib * ny;
      }
    }

    for (const d of turned) paths.get(d)?.push(...point(d, step + 1));
    turned.clear();
  }
  // End every path exactly where its disc is (nudged a hair by a neighbour, or out of time and still rolling).
  for (const [d, p] of paths) if (p.at(-3) !== r1(d.x) || p.at(-2) !== r1(d.y) || p.length < 9) p.push(ms(step), r1(d.x), r1(d.y), 0);
  // One knock per moment is plenty.
  const heard = hits.filter((h, i) => i === 0 || h[0] - hits[i - 1]![0] > 25).slice(0, 24);
  return { discs, pocketed, firstContact, tracks: [...paths.values()], hits: heard, ids, durationMs: ms(step) };
}

/**
 * Where a disc is `t` ms into a shot, from its track (see ShotResult.tracks). Between two points it rolls in a
 * straight line and slows down with the table's friction, so the motion is smooth at any frame rate.
 */
export function trackAt(track: readonly number[], t: number, friction: number): [number, number] {
  const last = track.length - 4;
  if (t <= track[1]!) return [track[2]!, track[3]!];
  if (t >= track[last]!) return [track[last + 1]!, track[last + 2]!];
  let i = 1;
  while (track[i + 4]! <= t) i += 4;
  const span = (track[i + 4]! - track[i]!) / 1000;
  const at = (t - track[i]!) / 1000;
  const v = track[i + 3]!;
  // Distance rolled so far, as a share of the whole stretch.
  const roll = (s: number) => { const q = Math.min(s, v / friction); return v * q - (friction * q * q) / 2; };
  const whole = roll(span);
  const k = whole > 0 ? Math.min(1, roll(at) / whole) : at / span;
  return [track[i + 1]! + (track[i + 5]! - track[i + 1]!) * k, track[i + 2]! + (track[i + 6]! - track[i + 2]!) * k];
}

/** Other people's shots start with the striker sliding into place (ms) and being drawn back (ms). */
export const SHOT_SLIDE_MS = 700;
export const SHOT_AIM_MS = 550;
export const SHOT_INTRO_MS = SHOT_SLIDE_MS + SHOT_AIM_MS;

/** Velocity from aim angle (radians, 0 = +x, π/2 = +y) and power 0..1. */
export const shotVelocity = (angle: number, power: number, maxSpeed: number) => ({ vx: Math.cos(angle) * power * maxSpeed, vy: Math.sin(angle) * power * maxSpeed });

/** Gaussian noise via Box–Muller using a uniform source. */
export function gaussian(next: () => number, sigma: number): number {
  const u = Math.max(1e-9, next());
  const v = next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * sigma;
}
````

**arena.ts**

````ts
/**
 * Helpers for real-time arena games (Kabaddi, Kho Kho, Lagori).
 *
 * Model: the server owns every position. Clients send the direction they're holding
 * ({dx, dy} in -1..1) whenever it changes; the server integrates movement at a fixed
 * tick (≈15 Hz), resolves contacts, and broadcasts state. Clients interpolate between
 * snapshots for smooth rendering. Because input is "held direction", a late or dropped
 * packet only delays a change of direction — it can't teleport anyone.
 */

import { z } from 'zod';

export const TICK_MS = 66;
export const MAX_DT = 0.12; // seconds — clamp after a stall so nobody jumps across the court

export interface Mover {
  id: string;
  x: number;
  y: number;
  r: number;
  speed: number;
  dx: number;
  dy: number;
}

export const inputSchema = z.object({ type: z.literal('input'), dx: z.number().min(-1).max(1), dy: z.number().min(-1).max(1) });

/** Normalise a held direction so diagonals aren't faster. */
export function normDir(dx: number, dy: number): [number, number] {
  const l = Math.hypot(dx, dy);
  return l > 1 ? [dx / l, dy / l] : [dx, dy];
}

export function step(m: Mover, dt: number, bounds: { x0: number; y0: number; x1: number; y1: number }) {
  const [dx, dy] = normDir(m.dx, m.dy);
  m.x = Math.min(bounds.x1 - m.r, Math.max(bounds.x0 + m.r, m.x + dx * m.speed * dt));
  m.y = Math.min(bounds.y1 - m.r, Math.max(bounds.y0 + m.r, m.y + dy * m.speed * dt));
}

export const touching = (a: { x: number; y: number; r: number }, b: { x: number; y: number; r: number }, slack = 0) => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + slack;

export const dtOf = (now: number, last: number) => Math.min(MAX_DT, Math.max(0, (now - last) / 1000));

export const round1 = (n: number) => Math.round(n * 10) / 10;
````

**games/turns.ts**

````ts
/** Small helpers shared by turn-based games. */

/** Next index after `from` whose player is still in the game. Returns `from` if nobody else is. */
export function nextActive(order: readonly string[], from: number, isOut: (id: string) => boolean): number {
  for (let k = 1; k <= order.length; k++) {
    const i = (from + k) % order.length;
    if (!isOut(order[i]!)) return i;
  }
  return from;
}

/** Winners/draw from a score map, ignoring excluded players. */
export function rankOutcome(scores: Record<string, number>, eligible: string[]) {
  if (!eligible.length) return { winners: [] as string[], draw: true, top: 0 };
  const top = Math.max(...eligible.map((p) => scores[p] ?? 0));
  const winners = eligible.filter((p) => (scores[p] ?? 0) === top);
  return winners.length === 1 ? { winners, draw: false, top } : { winners: [] as string[], draw: true, top };
}

export const later = (now: number, seconds: number) => (seconds > 0 ? now + seconds * 1000 : null);
````

**games/util.ts**

````ts
import type { ZodType } from 'zod';
import { GameError } from '../engine.js';

/** Parse untrusted input with a zod schema, converting failures to GameError. */
export function parseWith<T>(schema: ZodType<T, unknown>, raw: unknown): T {
  const r = schema.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new GameError(issue ? `Invalid ${issue.path.join('.') || 'input'}: ${issue.message}` : 'Invalid input');
  }
  return r.data;
}

export const nameOf = (names: Record<string, string>, id: string) => names[id] ?? 'Player';
````

**bots/types.ts**

````ts
/**
 * Bot players.
 *
 * A bot brain is a pure function of what a person in that seat could see: it receives the same
 * redacted `view` the server would send to a player, never the real game state. The server
 * schedules the returned action after a human-like delay and applies it through the normal
 * `apply` path, so bots obey exactly the same rules and validation as everyone else.
 */
import type { Rng } from '../engine.js';

export interface BotWords {
  isWord(w: string): boolean;
  /** Any dictionary word starting with `prefix`, or null. */
  find(prefix: string, min: number, max: number, used: ReadonlySet<string>): string | null;
  /** Picks something nobody at the table has had lately. */
  fresh?<T>(items: readonly T[]): T;
}

export interface BotCtx {
  id: string;
  // Views are game-specific shapes; each brain narrows its own.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  view: any;
  /** Hidden strength, 0 (very gentle) … 1 (very strong). Never sent to clients. */
  skill: number;
  /** Scratch memory that survives between turns (plain JSON; saved with the room). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mem: Record<string, any>;
  now: number;
  rng: Rng;
  words?: BotWords;
  /** What this bot played before in this very position; `picked` is filled in by `pickBest`. */
  vary?: Vary;
}

export interface Vary { avoid: ReadonlySet<string>; picked?: string }

export interface BotPlan {
  /** null = do nothing, just think again after `delay`. */
  action: unknown;
  delay: number;
  /** A chat line to post when the action goes through. */
  say?: string;
}

export interface BotBrain {
  /** Identifies the decision in front of the bot; null when there's nothing to do. A changed key cancels a pending plan. */
  key(view: BotCtx['view'], id: string): string | null;
  plan(c: BotCtx): BotPlan | null;
  /** The board as this seat sees it, for games where a bot could otherwise answer the same way every time. */
  position?(view: BotCtx['view'], id: string): string;
  /** Called on every state change, so a bot can remember things that are only shown briefly. */
  observe?(c: BotCtx): void;
}

/** The strengths a player can choose. */
export const BOT_LEVELS = ['easy', 'medium', 'hard'] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];
export const LEVEL_SKILL: Record<BotLevel, number> = { easy: 0.12, medium: 0.5, hard: 0.94 };

/** Bell-ish noise, roughly -1..1. */
export const noise = (rng: Rng) => rng.next() + rng.next() + rng.next() - 1.5;
export const chance = (rng: Rng, p: number) => rng.next() < p;
/**
 * A thinking pause around `base` ms, spread the way people's are: mostly near the middle, now and
 * then a snap decision, now and then a long hesitation. Quick reflexes (under 700 ms) only vary a little.
 */
export function think(rng: Rng, base = 1100): number {
  if (base < 700) return Math.round(base * (0.7 + rng.next() * 0.8));
  const mood = rng.next();
  if (mood < 0.1) return Math.round(Math.max(550, base * (0.4 + rng.next() * 0.25)));
  const wander = Math.exp(noise(rng) * 0.42);
  const ponder = mood > 0.88 ? 900 + rng.next() * Math.min(3200, base * 1.6) : 0;
  return Math.round(base * 1.15 * wander + ponder);
}

/**
 * Pick the best-scoring option after blurring the scores; weaker bots blur more. Moves that are about as
 * good as each other are a coin toss, and one played here recently loses out to anything nearly as good.
 */
export function pickBest<T>(rng: Rng, options: readonly { a: T; s: number }[], skill: number, spread: number, vary?: Vary): T {
  const stale = spread * (0.1 + (1 - skill) * 0.6);
  let best = options[0]!;
  let top = -Infinity;
  for (const o of options) {
    const s = o.s + noise(rng) * spread * (1 - skill) + rng.next() * spread * 0.04 - (vary?.avoid.has(JSON.stringify(o.a)) ? stale : 0);
    if (s > top) {
      top = s;
      best = o;
    }
  }
  if (vary) vary.picked = JSON.stringify(best.a);
  return best.a;
}
````

**bots/driver.ts**

````ts
import type { Rng } from '../engine.js';
import type { BotBrain, BotWords, Vary } from './types.js';

/** One bot's seat in a game: what it's about to do, and when. Plain JSON so it survives restarts. */
export interface BotSeat {
  id: string;
  skill: number;
  mem: Record<string, unknown>;
  key: string | null;
  due: number | null;
  action: unknown;
  say: string | null;
  /** Moves refused in a row for the current decision. */
  fails: number;
}

export const newSeat = (id: string, skill: number): BotSeat => ({ id, skill, mem: {}, key: null, due: null, action: null, say: null, fails: 0 });

/** What bots answered in positions this player has shown them before: position → last few moves. */
export type BotPast = Record<string, string[]>;
const PAST_POSITIONS = 120;

/** Show the bot the latest view; it keeps, changes or drops its plan. */
export function consult(seat: BotSeat, brain: BotBrain, view: unknown, now: number, rng: Rng, words?: BotWords, past?: BotPast): void {
  const c: Parameters<BotBrain['plan']>[0] = { id: seat.id, view, skill: seat.skill, mem: seat.mem, now, rng, ...(words ? { words } : {}) };
  brain.observe?.(c);
  const key = brain.key(view, seat.id);
  if (key === null) {
    seat.key = null;
    seat.due = null;
    return;
  }
  if (key === seat.key && (seat.due !== null || seat.fails >= 5)) return;
  if (key !== seat.key) seat.fails = 0;
  seat.key = key;
  const pos = past && brain.position?.(view, seat.id);
  const vary: Vary | undefined = pos === undefined ? undefined : { avoid: new Set(past![pos]) };
  const p = brain.plan(vary ? { ...c, vary } : c);
  if (vary?.picked && pos !== undefined) {
    const was = past![pos] ?? [];
    delete past![pos]; // re-added at the end, so the oldest positions go first
    past![pos] = [vary.picked, ...was.filter((x) => x !== vary.picked)].slice(0, 2);
    for (const old of Object.keys(past!).slice(0, -PAST_POSITIONS)) delete past![old];
  }
  seat.action = p?.action ?? null;
  seat.say = p?.say ?? null;
  seat.due = p ? now + Math.max(50, Math.min((p.action as { type?: string } | null)?.type === 'word' ? p.delay : paced(seat, p.delay, view, now, rng), 180_000)) : null;
}

/**
 * Each bot has its own tempo, drifting a little through the game, so two bots never tick along
 * together. It only ever adds time (some delays wait for an
 * animation), never so much that it runs into the turn clock. Typing speed is left alone.
 */
function paced(seat: BotSeat, delay: number, view: unknown, now: number, rng: Rng): number {
  if (delay < 700 || delay > 9000) return delay;
  const was = typeof seat.mem._tempo === 'number' ? seat.mem._tempo : 1 + rng.next() * 0.3;
  const tempo = Math.min(1.35, Math.max(1, was + (rng.next() - 0.5) * 0.12));
  seat.mem._tempo = tempo;
  const clock = (view as { deadline?: number | null } | null)?.deadline;
  const most = typeof clock === 'number' ? Math.max(400, (clock - now) * 0.7) : Infinity;
  return Math.min(Math.max(700, delay * tempo), most);
}

/** Run a due plan. `apply` returns false when the game refused the move. */
export function fire(seat: BotSeat, apply: (action: unknown) => boolean): { say: string | null } {
  const { action, say } = seat;
  seat.due = null;
  seat.action = null;
  seat.say = null;
  if (action === null) return { say: null };
  if (apply(action)) {
    seat.fails = 0;
    return { say };
  }
  seat.fails += 1;
  return { say: null };
}
````

## Appendix B. Styles

The complete `styles/index.css`: tokens for both themes, patterns, card backs, frames and animations.

**apps/web/src/styles/index.css**

````css
@import 'tailwindcss';
@import '@fontsource-variable/bricolage-grotesque/wdth.css';
@import '@fontsource-variable/figtree';
@import '@fontsource/shrikhand/latin-400.css';
@import '@fontsource/caveat/500.css';
@import '@fontsource/caveat/700.css';

@custom-variant dark (&:where([data-theme='dark'], [data-theme='dark'] *));

/*
 * RECESS design tokens.
 * Light = exercise book: cool ruled paper, ballpoint-navy ink, red margin, highlighter.
 * Dark  = classroom slate: green board, chalk text, yellow & pink chalk.
 */
:root {
  --paper: #f3f6fb;
  --paper-2: #ffffff;
  --paper-3: #eaf0f7;
  --rule: #d5e1f0;
  --ink: #17204a;
  --ink-2: #4a5683;
  --ink-3: #5c668f;
  --margin: #e04a4f;
  --hi: #ffd83f;
  --hi-ink: #17204a;
  --good: #1f7d53;
  --bad: #e04a4f;
  --c-red: #e8544c;
  --c-blue: #4f7cff;
  --c-green: #3fae7a;
  --c-yellow: #f5c842;
  --c-purple: #8c6cf0;
  --c-orange: #f2894a;
  --shadow-ink: 0 1px 0 rgb(30 43 92 / 0.08), 0 6px 18px -10px rgb(30 43 92 / 0.35);
  --edge: #17204a;
  color-scheme: light;
}

[data-theme='dark'] {
  --paper: #1f3a33;
  --paper-2: #26463e;
  --paper-3: #2c5148;
  --rule: #33584e;
  --ink: #edf1ea;
  --ink-2: #c2cfc6;
  --ink-3: #a0b6ab;
  --margin: #f29ba8;
  --hi: #f3d46c;
  --hi-ink: #1f3a33;
  --good: #8fe0b0;
  --bad: #f29ba8;
  --shadow-ink: 0 1px 0 rgb(0 0 0 / 0.15), 0 10px 24px -12px rgb(0 0 0 / 0.6);
  --edge: #0c1c17;
  color-scheme: dark;
}

/* Quiet text on the yellow highlighter: the chalk greys are made for the green board and vanish here. */
[data-theme='dark'] .bg-hi {
  --ink-2: #35524a;
  --ink-3: #3d5a51;
  --good: #125c37;
  --bad: #a1263a;
}

@theme inline {
  --color-paper: var(--paper);
  --color-paper-2: var(--paper-2);
  --color-paper-3: var(--paper-3);
  --color-rule: var(--rule);
  --color-ink: var(--ink);
  --color-ink-2: var(--ink-2);
  --color-ink-3: var(--ink-3);
  --color-margin: var(--margin);
  --color-hi: var(--hi);
  --color-hi-ink: var(--hi-ink);
  --color-good: var(--good);
  --color-bad: var(--bad);
  --color-c-red: var(--c-red);
  --color-c-blue: var(--c-blue);
  --color-c-green: var(--c-green);
  --color-c-yellow: var(--c-yellow);
  --color-c-purple: var(--c-purple);
  --color-c-orange: var(--c-orange);
  --font-display: 'Bricolage Grotesque Variable', ui-sans-serif, system-ui, sans-serif;
  --font-sans: 'Figtree Variable', ui-sans-serif, system-ui, sans-serif;
  --font-poster: 'Shrikhand', 'Bricolage Grotesque Variable', serif;
  --font-hand: 'Caveat', 'Comic Sans MS', cursive;
  --shadow-ink: var(--shadow-ink);
  --radius-card: 14px;
  --radius-chip: 999px;
}

html {
  background: var(--paper);
  color: var(--ink);
  font-family: var(--font-sans);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

h1, h2, h3, p, li {
  /* A 24-letter name must wrap, not stretch the page on a phone. */
  overflow-wrap: anywhere;
}
/* A player's name is never cut off: long ones take a second line. */
.name { overflow-wrap: anywhere; line-height: 1.15; text-wrap: balance; min-width: 0; }
body {
  min-height: 100dvh;
}

/* Graph paper at the head of a page, fading out before the reading starts. */
.ruled { position: relative; isolation: isolate; background-color: var(--paper); }
.ruled::before {
  content: ''; position: absolute; inset: 0 0 auto 0; height: 36rem; z-index: -1; pointer-events: none;
  background: linear-gradient(var(--rule) 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(90deg, var(--rule) 1px, transparent 1px) 0 0 / 28px 28px;
  -webkit-mask-image: linear-gradient(to bottom, rgb(0 0 0 / 0.75), transparent); mask-image: linear-gradient(to bottom, rgb(0 0 0 / 0.75), transparent);
}
[data-theme='dark'] .ruled::before { opacity: 0.55; }

/* Highlighter stroke behind inline text. */
.hl {
  background: linear-gradient(104deg, transparent 0.4em, var(--hi) 0.5em, var(--hi) calc(100% - 0.4em), transparent calc(100% - 0.3em));
  color: var(--hi-ink);
  padding: 0 0.3em;
  margin: 0 -0.15em;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}

.font-display {
  letter-spacing: -0.015em;
}
/* Headings are set narrow and tight, like a poster; small display text keeps its normal width. */
h1.font-display, .headline { font-stretch: 82%; letter-spacing: -0.03em; line-height: 0.95; text-wrap: balance; }
h2.font-display { font-stretch: 88%; letter-spacing: -0.022em; text-wrap: balance; }

/* Painted lettering, as on the cards. Used for game names and the moments that matter. */
.poster {
  font-family: var(--font-poster); font-weight: 400; line-height: 0.95; letter-spacing: 0.005em;
  color: #fff6e0; paint-order: stroke fill; -webkit-text-stroke: 0.17em #17204a; filter: drop-shadow(0 0.08em 0 #17204a); text-wrap: balance;
}

/* Buttons are printed blocks with a thick lower edge that gives when pressed. */
.press { --lift: 4px; border: 2px solid var(--edge); box-shadow: 0 var(--lift) 0 var(--edge); transform: translateY(0); transition: transform 90ms ease-out, box-shadow 90ms ease-out, background-color 140ms, filter 140ms; }
.press:hover:not(:disabled) { filter: brightness(1.04); }
.press:active:not(:disabled) { transform: translateY(var(--lift)); box-shadow: 0 0 0 var(--edge); }
.press-sm { --lift: 3px; }
.press:disabled { box-shadow: 0 var(--lift) 0 color-mix(in oklab, var(--edge) 40%, transparent); }

/* A sheet of card on the desk. */
.panel { background: var(--paper-2); border: 2px solid var(--edge); border-radius: 22px; box-shadow: 0 4px 0 var(--edge); }

:focus-visible {
  outline: 3px solid var(--c-blue);
  outline-offset: 2px;
  border-radius: 6px;
}

::selection {
  background: var(--hi);
  color: var(--hi-ink);
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.001ms !important;
    transition-duration: 0.001ms !important;
  }
}

/* Hand-drawn stroke animation used by board marks. */
@keyframes draw {
  from { stroke-dashoffset: var(--len, 100); }
  to { stroke-dashoffset: 0; }
}
.draw-in {
  stroke-dasharray: var(--len, 100);
  animation: draw 260ms ease-out both;
}

@keyframes wiggle {
  0%, 100% { transform: rotate(0); }
  25% { transform: rotate(-3deg); }
  75% { transform: rotate(3deg); }
}
.wiggle { animation: wiggle 400ms ease-in-out; }
/* Tokens you may move bounce on the spot. */
@keyframes token-hop {
  0%, 60%, 100% { transform: translateY(0); }
  30% { transform: translateY(-7px); }
}
.token-hop { animation: token-hop 1.1s ease-in-out infinite; }

/* A thrown stone dropping onto the court. */
@keyframes stone-drop {
  from { opacity: 0; transform: translateY(-40px) scale(1.4); }
  to { opacity: 1; transform: none; }
}
.stone-drop { animation: stone-drop 420ms cubic-bezier(.3,1.4,.6,1) both; transform-box: fill-box; transform-origin: center; }
@media (prefers-reduced-motion: reduce) { .stone-drop { animation: none; } }

.scrollbar-none { scrollbar-width: none; }
.scrollbar-none::-webkit-scrollbar { display: none; }

/* ── Shop cosmetics ────────────────────────────────────────────────────────── */
.frame::before {
  content: '';
  position: absolute;
  inset: -4px;
  border-radius: 999px;
  z-index: -1;
}
.frame { isolation: isolate; }
.frame-gold::before { background: conic-gradient(#c99a2e, #f5d77a, #c99a2e, #fff4c2, #c99a2e); box-shadow: 0 0 10px #f5c84299; }
.frame-chalk::before { inset: -5px; background: transparent; border: 3px dashed var(--ink-3); }
.frame-rainbow::before { background: conic-gradient(#ef6461, #f2894a, #f5c842, #3fae7a, #4f7cff, #8c6cf0, #ef6461); animation: frame-spin 4s linear infinite; }
.frame-flame::before { inset: -5px; background: conic-gradient(from 180deg, #ffcf5c, #ff7a2f, #e5342b, #ff7a2f, #ffcf5c); animation: frame-flicker 1.2s ease-in-out infinite alternate; }
.frame-neon::before { background: #31e7ff; box-shadow: 0 0 6px #31e7ff, 0 0 16px #31e7ffaa; animation: frame-pulse 1.6s ease-in-out infinite; }
.frame-crown::before { background: conic-gradient(#c99a2e, #f5d77a, #c99a2e); box-shadow: 0 0 12px #f5c842; }
@keyframes frame-spin { to { transform: rotate(1turn); } }
@keyframes frame-flicker { from { box-shadow: 0 0 6px #ff7a2f; transform: scale(1); } to { box-shadow: 0 0 16px #ffb02f; transform: scale(1.05); } }
@keyframes frame-pulse { 50% { box-shadow: 0 0 2px #31e7ff, 0 0 8px #31e7ff55; } }

/* Card backs (Memory Cards) */
.cardback-stripes { background: repeating-linear-gradient(0deg, #f6f8fb 0 10px, #d5e1f0 10px 12px), #f6f8fb; box-shadow: inset 6px 0 0 #e04a4f88; }
.cardback-stars { background: radial-gradient(circle at 20% 30%, #fff 1.5px, transparent 2px), radial-gradient(circle at 70% 60%, #fff 1.5px, transparent 2px), radial-gradient(circle at 40% 80%, #fff 1px, transparent 1.5px), radial-gradient(circle at 85% 20%, #fff 1px, transparent 1.5px), linear-gradient(160deg, #1b2a6b, #3b1f6e); background-size: 40px 40px, 50px 50px, 30px 30px, 45px 45px, cover; }
.cardback-rangoli { background: repeating-conic-gradient(from 0deg, #ef6461 0 15deg, #f5c842 15deg 30deg, #3fae7a 30deg 45deg, #8c6cf0 45deg 60deg); }

/* Floating emoji reactions */
@keyframes float-up {
  0% { transform: translateY(0) scale(0.6); opacity: 0; }
  12% { opacity: 1; transform: translateY(-20px) scale(1.15); }
  100% { transform: translateY(-260px) scale(1); opacity: 0; }
}
.float-up { animation: float-up 2.4s ease-out forwards; }

@media (prefers-reduced-motion: reduce) {
  .frame-rainbow::before, .frame-flame::before, .frame-neon::before { animation: none; }
  .float-up { animation-duration: 0.01ms; }
}

/* ── Tables dressed in game gear ───────────────────────────────────────── */
.table-dressed { background-color: color-mix(in oklab, var(--accent) 13%, var(--paper-2)); box-shadow: inset 0 0 0 2px color-mix(in oklab, var(--accent) 55%, transparent); --mark: color-mix(in oklab, var(--accent) 26%, transparent); }
.pattern-dots { background-image: radial-gradient(var(--mark) 3px, transparent 3.5px); background-size: 26px 26px; }
.pattern-stripes { background-image: repeating-linear-gradient(-45deg, var(--mark) 0 10px, transparent 10px 30px); }
.pattern-rays { background-image: repeating-conic-gradient(from 0deg at 50% 0%, var(--mark) 0 6deg, transparent 6deg 18deg); }
.pattern-grid { background-image: linear-gradient(var(--mark) 1.5px, transparent 1.5px), linear-gradient(90deg, var(--mark) 1.5px, transparent 1.5px); background-size: 28px 28px; }
.pattern-ruled { background-image: linear-gradient(var(--mark) 2px, transparent 2px); background-size: 100% 28px; }
.pattern-waves { background-image: radial-gradient(circle at 50% 100%, transparent 13px, var(--mark) 13.5px 16px, transparent 16.5px); background-size: 34px 18px; }
.pattern-honey { background-image: radial-gradient(circle farthest-side at 0% 50%, transparent 47%, var(--mark) 48% 56%, transparent 57%), radial-gradient(circle farthest-side at 100% 50%, transparent 47%, var(--mark) 48% 56%, transparent 57%); background-size: 40px 46px; }
.pattern-chain { background-image: radial-gradient(ellipse 14px 8px at 50% 50%, transparent 70%, var(--mark) 72% 100%, transparent 101%); background-size: 24px 18px; }
.pattern-curtain { background-image: repeating-linear-gradient(90deg, var(--mark) 0, transparent 18px, var(--mark) 36px); }
.pattern-stars { background-image: radial-gradient(var(--mark) 2px, transparent 2.5px), radial-gradient(var(--mark) 3.5px, transparent 4px), radial-gradient(var(--mark) 1.5px, transparent 2px); background-size: 46px 46px, 78px 78px, 30px 30px; background-position: 0 0, 22px 34px, 12px 8px; }
.pattern-rangoli { background-image: repeating-conic-gradient(from 0deg at 50% 50%, var(--mark) 0 11.25deg, transparent 11.25deg 45deg); background-size: 84px 84px; }
.pattern-bricks { background-image: linear-gradient(var(--mark) 2px, transparent 2px), linear-gradient(90deg, var(--mark) 2px, transparent 2px), linear-gradient(90deg, var(--mark) 2px, transparent 2px); background-size: 100% 20px, 48px 40px, 48px 40px; background-position: 0 0, 0 0, 24px 20px; }
.pattern-road { background-image: repeating-linear-gradient(90deg, var(--mark) 0 28px, transparent 28px 56px); background-size: 100% 4px; background-repeat: repeat-x; background-position: 0 50%; }

/* ── Search radar ──────────────────────────────────────────────────────── */
@keyframes radar { from { transform: scale(0.6); opacity: 0.9; } to { transform: scale(1.25); opacity: 0; } }
.radar-ring { animation: radar 2.2s cubic-bezier(0.16, 1, 0.3, 1) infinite; }

/* ── Reveals: two fists pump, then open together ───────────────────────── */
@keyframes pump { 0%, 100% { transform: translateY(0) rotate(0); } 50% { transform: translateY(-22%) rotate(-10deg); } }
.pump { animation: pump 260ms cubic-bezier(0.45, 0, 0.55, 1) 3; transform-origin: 50% 90%; display: inline-block; }

/* ── A stamp pressed onto paper ────────────────────────────────────────── */
@keyframes stamp { 0% { transform: scale(1.7) rotate(-8deg); opacity: 0; } 60% { transform: scale(0.94) rotate(1deg); opacity: 1; } 100% { transform: scale(1) rotate(0); opacity: 1; } }
.stamp { animation: stamp 340ms cubic-bezier(0.16, 1, 0.3, 1) both; transform-box: fill-box; transform-origin: center; }

/* ── Word games: cards turn over, links slot in, rows settle, misses jolt ─ */
@keyframes flip-in { from { transform: perspective(700px) rotateX(-88deg); opacity: 0; } 60% { transform: perspective(700px) rotateX(10deg); opacity: 1; } to { transform: perspective(700px) rotateX(0); } }
.flip-in { animation: flip-in 460ms cubic-bezier(0.16, 1, 0.3, 1) both; transform-origin: 50% 0; }
@keyframes link-in { from { transform: translateX(48px) rotate(5deg); opacity: 0; } 65% { transform: translateX(-4px) rotate(-1deg); opacity: 1; } to { transform: none; } }
.link-in { animation: link-in 420ms cubic-bezier(0.16, 1, 0.3, 1) both; }
@keyframes rise { from { transform: translateY(10px); opacity: 0; } to { transform: none; opacity: 1; } }
.rise { animation: rise 320ms cubic-bezier(0.16, 1, 0.3, 1) both; }
@keyframes nudge { 0%, 100% { transform: none; } 20% { transform: translateX(-7px); } 45% { transform: translateX(6px); } 70% { transform: translateX(-3px); } }
.nudge { animation: nudge 340ms ease-out; }

@media (prefers-reduced-motion: reduce) {
  .flip-in, .link-in, .rise, .nudge { animation: none; }
  .radar-ring { animation: none; opacity: 0.4; }
  .pump, .stamp { animation: none; }
}


/* ── Collectible game cards ────────────────────────────────────────────────
   Printed like matchbox labels: a cream border, flat inks, painted lettering. */
.cover { perspective: 900px; transform: rotate(var(--tilt, 0deg)); transition: transform 320ms cubic-bezier(0.16, 1, 0.3, 1); }
.cover-body {
  background: #fff6e0;
  border-radius: 7cqw;
  box-shadow: 0 0 0 1.5px #17204a, 0 2px 0 1.5px #17204a, 0 14px 22px -14px rgb(23 32 74 / 0.6);
  transform: rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg));
  transition: transform 180ms ease-out, box-shadow 260ms ease-out;
}
.cover-face { box-shadow: inset 0 0 0 1.5px #17204a; }
.cover-title {
  font-family: var(--font-poster);
  font-weight: 400;
  line-height: 0.94;
  letter-spacing: 0.005em;
  overflow-wrap: normal;
  paint-order: stroke fill;
  -webkit-text-stroke: 0.2em var(--edge);
  filter: drop-shadow(0 0.09em 0 var(--edge));
}
.cover-no { border-radius: 999px; font-family: var(--font-display); font-weight: 800; box-shadow: 0 0 0 0.9cqw #17204a; }
.cover-art { transition: transform 420ms cubic-bezier(0.16, 1, 0.3, 1); transform-origin: 50% 90%; }
.cover-glare { pointer-events: none; opacity: 0; transition: opacity 260ms; background: radial-gradient(circle at var(--px, 50%) var(--py, 30%), rgb(255 255 255 / 0.42), transparent 46%); }
@media (hover: hover) {
  .cover:not(.cover-still):hover, a:focus-visible > .cover { transform: translateY(-8px) rotate(0deg); z-index: 5; }
  .cover:not(.cover-still):hover .cover-body { box-shadow: 0 0 0 1.5px #17204a, 0 2px 0 1.5px #17204a, 0 30px 34px -20px rgb(23 32 74 / 0.62); }
  .cover:not(.cover-still):hover .cover-art { transform: scale(1.07) translateY(-1%); }
  .cover:not(.cover-still):hover .cover-glare { opacity: 1; }
}
.cover:active .cover-body { transform: scale(0.98); }
@media (prefers-reduced-motion: reduce) { .cover, .cover-body, .cover-art { transition: none !important; transform: none !important; } }

.stat-pick { cursor: pointer; transition: background-color 120ms, transform 120ms; }
.stat-pick:hover { background: #ffd23f; transform: translateX(1.5cqw); }
/* Foil, earned by playing: bronze edge, silver edge, then a gold edge with a moving shine. */
.foil-1 { background: #d98a4e; }
.foil-2 { background: #c9d3e4; }
.foil-3 { background: #f2c14b; }
.foil::before {
  content: ''; position: absolute; inset: 0; z-index: 0;
  background: repeating-linear-gradient(115deg, rgb(255 255 255 / 0.75) 0 3%, transparent 3% 11%, rgb(255 255 255 / 0.35) 11% 13%, transparent 13% 24%);
  background-size: 220% 100%; background-position: calc(var(--px, 40%) * 1.4) 0;
}
.foil-3 .cover-face::after {
  content: ''; position: absolute; inset: 0; z-index: 11; pointer-events: none; mix-blend-mode: soft-light;
  background: linear-gradient(105deg, transparent 30%, #fff 42%, #ffd23f 48%, #ff9ad5 54%, #8fd0ff 60%, transparent 72%); background-size: 260% 100%;
  animation: foil-sweep 5.5s ease-in-out infinite;
}
@keyframes foil-sweep { 0%, 35% { background-position: 130% 0; } 75%, 100% { background-position: -60% 0; } }
@media (prefers-reduced-motion: reduce) { .foil-3 .cover-face::after { animation: none; background-position: 40% 0; } }

/* ── Landing ───────────────────────────────────────────────────────────── */
.hero-rays { background: repeating-conic-gradient(from 0deg at 50% 88%, #3f70ec 0 5deg, transparent 5deg 10deg); }
.hand { margin-bottom: clamp(-9rem, -8vw, -4rem); }
.hand-card { width: clamp(8.6rem, 15.5vw, 13.5rem); margin-inline: clamp(-1.6rem, -1.5vw, -0.5rem); transform-origin: 50% 130%; }
@media (max-width: 639px) { .hand-card { width: 9.4rem; margin-inline: -1.1rem; } }

.quick-fan { right: 7.6rem; bottom: 4.9rem; }
@media (min-width: 640px) { .quick-fan { right: auto; left: 1.6rem; bottom: 8.2rem; } }
.group:hover .quick-fan > :nth-child(1) { translate: -10px -4px; }
.group:hover .quick-fan > :nth-child(2) { translate: 0 -12px; }
.group:hover .quick-fan > :nth-child(3) { translate: 10px -4px; }

.ticket-art { -webkit-mask-image: linear-gradient(to left, #000 62%, transparent); mask-image: linear-gradient(to left, #000 62%, transparent); }

.hero-nav button { color: #fff6e0; }
.hero-nav button:hover { background: rgb(255 255 255 / 0.15); color: #fff; }

/* ── Tables from the shop: the whole game area changes, colours included ─── */
.tt { transition: background-color 300ms; background: var(--paper); }
.tt-blackboard { --paper: #23423a; --paper-2: #2b4f46; --paper-3: #325a50; --rule: #46705f; --ink: #f3f6ee; --ink-2: #cbd8cf; --ink-3: #a9c0b4; --hi: #ffe07a; --hi-ink: #1f3a33; --good: #9be8ba; --bad: #ffa8b0; --edge: #0d1f19; color: var(--ink); border-color: #8f5a3a !important; box-shadow: 0 0 0 7px #c98a5c, 0 0 0 9px #5a3a22, 0 12px 0 1px #5a3a22 !important; background-image: radial-gradient(ellipse at 20% 30%, #ffffff0d, transparent 55%), radial-gradient(ellipse at 80% 75%, #ffffff12, transparent 50%); }
.tt-carrom { --paper: #f0d3a4; --paper-2: #f9e6c6; --paper-3: #ecc88f; --rule: #d3a767; --ink: #3a2110; --ink-2: #5f3d22; --ink-3: #7a5531; --hi: #d63b34; --hi-ink: #fff6e0; --good: #1c6b45; --bad: #a3262c; --edge: #4a2a14; color: var(--ink); border-color: #4a2a14 !important; box-shadow: inset 0 0 0 9px #7a4a26, inset 0 0 0 11px #4a2a14, 0 6px 0 #4a2a14 !important; background-image: repeating-linear-gradient(92deg, #b9792e14 0 3px, transparent 3px 11px), repeating-linear-gradient(88deg, #7a4a2610 0 2px, transparent 2px 23px); }
.tt-sky { --paper: #9bd8ff; --paper-2: #ffffff; --paper-3: #d6f0ff; --rule: #a9d8f2; --ink: #12315c; --ink-2: #2d517f; --ink-3: #41658f; --hi: #ffd23f; --hi-ink: #12315c; --good: #14684a; --bad: #b52b2f; --edge: #12315c; color: var(--ink); background-image: radial-gradient(ellipse 90px 34px at 12% 16%, #fff 98%, transparent), radial-gradient(ellipse 60px 28px at 18% 13%, #fff 98%, transparent), radial-gradient(ellipse 110px 36px at 84% 30%, #ffffffd9 98%, transparent), radial-gradient(ellipse 70px 30px at 78% 27%, #ffffffd9 98%, transparent), radial-gradient(ellipse 100px 34px at 30% 86%, #ffffffb8 98%, transparent), linear-gradient(#7cc8fa, #cdeeff); }
.tt-blueprint { --paper: #1f4fc4; --paper-2: #2a5cd6; --paper-3: #356ae4; --rule: #6f98f5; --ink: #ffffff; --ink-2: #d9e5ff; --ink-3: #c0d2ff; --hi: #ffe06a; --hi-ink: #12275e; --good: #b8ffd9; --bad: #ffc2c2; --edge: #0d2566; color: var(--ink); background-image: linear-gradient(#ffffff2b 1.5px, transparent 1.5px), linear-gradient(90deg, #ffffff2b 1.5px, transparent 1.5px), linear-gradient(#ffffff14 1px, transparent 1px), linear-gradient(90deg, #ffffff14 1px, transparent 1px); background-size: 80px 80px, 80px 80px, 16px 16px, 16px 16px; }
.tt-rangoli { --paper: #fff1f6; --paper-2: #ffffff; --paper-3: #ffe2ee; --rule: #f7bfd6; --ink: #521036; --ink-2: #7c2b58; --ink-3: #93456f; --hi: #ffb52e; --hi-ink: #521036; --good: #136a48; --bad: #b3202b; --edge: #7a1450; color: var(--ink); border: 0 !important; box-shadow: 0 6px 0 #7a1450 !important; }
.tt-rangoli::before { content: ''; position: absolute; inset: 0; z-index: -1; border-radius: inherit; padding: 13px; background: repeating-conic-gradient(#d6336c 0 6deg, #ffb52e 6deg 12deg, #1f9a6a 12deg 18deg, #7450dd 18deg 24deg, #f07b34 24deg 30deg); }
.tt-rangoli { isolation: isolate; background: radial-gradient(circle at 0 0, #d6336c 0 28px, #ffb52e 28px 42px, #1f9a6a 42px 52px, transparent 53px), radial-gradient(circle at 100% 0, #d6336c 0 28px, #ffb52e 28px 42px, #1f9a6a 42px 52px, transparent 53px), radial-gradient(circle at 0 100%, #7450dd 0 28px, #f07b34 28px 42px, #d6336c 42px 52px, transparent 53px), radial-gradient(circle at 100% 100%, #7450dd 0 28px, #f07b34 28px 42px, #d6336c 42px 52px, transparent 53px), radial-gradient(#f7bfd6 2px, transparent 2.5px) 0 0 / 22px 22px, var(--paper); }
.tt-comic { --paper: #ffe14d; --paper-2: #ffffff; --paper-3: #fff3b0; --rule: #17204a; --ink: #14142b; --ink-2: #33334f; --ink-3: #4a4a63; --hi: #ff4d5e; --hi-ink: #ffffff; --good: #116144; --bad: #b51f2b; --edge: #14142b; color: var(--ink); border-width: 5px !important; box-shadow: 9px 9px 0 #14142b !important; background-image: radial-gradient(#ff9d2e 3.2px, transparent 3.7px); background-size: 15px 15px; }
.tt-stadium { --paper: #0f2a22; --paper-2: #17392e; --paper-3: #1e4638; --rule: #35614f; --ink: #f4fff8; --ink-2: #c5ddd0; --ink-3: #9dbfae; --hi: #fff27a; --hi-ink: #0f2a22; --good: #8ff0b6; --bad: #ffa3aa; --edge: #04120d; color: var(--ink); background: radial-gradient(ellipse 60% 70% at 0% 0%, #fdfce08c, transparent 60%), radial-gradient(ellipse 60% 70% at 100% 0%, #fdfce08c, transparent 60%), repeating-linear-gradient(90deg, #14513a 0 64px, #0f4430 64px 128px); box-shadow: 0 0 46px -6px #fffbc466, 0 6px 0 var(--edge) !important; }
.tt-arcade { --paper: #160d33; --paper-2: #21154a; --paper-3: #2c1d5f; --rule: #58409f; --ink: #f8f2ff; --ink-2: #d2c4f5; --ink-3: #b2a0e2; --hi: #ff4fa3; --hi-ink: #1b0a2b; --good: #5bffb8; --bad: #ff8fa0; --edge: #41e8ff; color: var(--ink); border-color: #41e8ff !important; box-shadow: 0 0 0 3px #160d33, 0 0 0 6px #ff4fa3, 0 0 34px #ff4fa388, inset 0 0 60px #41e8ff22 !important; background-image: linear-gradient(transparent 50%, #0000003d 50%), linear-gradient(#ff4fa31f 1px, transparent 1px), linear-gradient(90deg, #41e8ff1f 1px, transparent 1px); background-size: 100% 4px, 34px 34px, 34px 34px; }
/* The play area sits on a clean mat so pieces stay easy to read on any table. */
.tt .tt-mat { background: color-mix(in srgb, var(--paper-2) 90%, transparent); border-radius: 18px; padding: 12px; }
@media (min-width: 640px) { .tt .tt-mat { padding: 18px; } }

/* ── Name plates ───────────────────────────────────────────────────────── */
.plate { position: relative; overflow: hidden; border-color: var(--edge) !important; }
.plate-notebook { background: linear-gradient(90deg, transparent 22px, #e2473f88 22px 24px, transparent 24px), repeating-linear-gradient(#fff 0 9px, #bcd0ee 9px 10px) !important; color: #17204a !important; }
.plate-pitch { background: linear-gradient(90deg, transparent 88%, #fff 88% 90%, transparent 90%), repeating-linear-gradient(90deg, #1c7a4a 0 20px, #259a5e 20px 40px) !important; color: #fff !important; }
.plate-truck { background: repeating-linear-gradient(90deg, #ffd23f 0 8px, #1f9a6a 8px 16px, #e2473f 16px 24px, #2f63e6 24px 32px) 0 0 / 100% 4px no-repeat, repeating-linear-gradient(90deg, #ffd23f 0 8px, #1f9a6a 8px 16px, #e2473f 16px 24px, #2f63e6 24px 32px) 0 100% / 100% 4px no-repeat, #b3202b !important; color: #ffe98a !important; }
.plate-film { background: repeating-linear-gradient(90deg, #14142b 0 6px, #fff6e0 6px 12px) 0 0 / 100% 5px no-repeat, repeating-linear-gradient(90deg, #14142b 0 6px, #fff6e0 6px 12px) 0 100% / 100% 5px no-repeat, linear-gradient(100deg, #d6336c, #7450dd) !important; color: #fff !important; }
.plate-gold { background: linear-gradient(100deg, #b9821a, #ffe48f 30%, #d9a22e 55%, #fff4c2 72%, #b9821a) !important; color: #40290a !important; }
.plate-gold::after { content: ''; position: absolute; inset: 0; background: linear-gradient(105deg, transparent 40%, #ffffffcc 50%, transparent 60%); transform: translateX(-120%); animation: sheen 3.6s ease-in-out infinite; }
.plate .text-ink-3, .plate .text-ink-2 { color: inherit; opacity: 0.85; }
@keyframes sheen { 55%, 100% { transform: translateX(120%); } }

/* ── Move effects ──────────────────────────────────────────────────────── */
.fx { position: fixed; z-index: 45; pointer-events: none; }
.fx i { position: absolute; left: 0; top: 0; animation: fx-fly var(--t, 700ms) cubic-bezier(0.15, 0.8, 0.4, 1) both; }
@keyframes fx-fly { 0% { transform: translate(-50%, -50%) scale(0.2) rotate(0); opacity: 1; } 70% { opacity: 1; } 100% { transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(var(--k, 1)) rotate(var(--r, 90deg)); opacity: 0; } }
.fx b { position: absolute; left: 0; top: 0; animation: fx-pow 800ms cubic-bezier(0.2, 1.6, 0.4, 1) both; }
@keyframes fx-pow { 0% { transform: translate(-50%, -50%) scale(0) rotate(-30deg); } 30%, 75% { transform: translate(-50%, -60%) scale(1) rotate(-7deg); opacity: 1; } 100% { transform: translate(-50%, -80%) scale(1.15) rotate(-4deg); opacity: 0; } }
.fx-shake { animation: fx-shake 380ms linear; }
@keyframes fx-shake { 0%, 100% { transform: none; } 15% { transform: translate(-7px, 4px) rotate(-0.4deg); } 35% { transform: translate(7px, -4px) rotate(0.4deg); } 55% { transform: translate(-5px, -3px); } 75% { transform: translate(4px, 2px); } }

/* ── Characters that move ──────────────────────────────────────────────── */
.av-flame { transform-box: fill-box; transform-origin: 50% 0; animation: av-flame 420ms ease-in-out infinite alternate; }
@keyframes av-flame { to { transform: scaleY(1.14) scaleX(0.94); } }
.av-tongue { transform-box: fill-box; transform-origin: 50% 0; animation: av-tongue 2.4s ease-in-out infinite; }
@keyframes av-tongue { 0%, 70%, 100% { transform: scaleY(0.4); } 78%, 90% { transform: scaleY(1.15); } 84% { transform: scaleY(0.8); } }
.av-disco { animation: av-disco 1.1s steps(2) infinite; }
@keyframes av-disco { 50% { opacity: 0.35; } }
.blink { transform-box: fill-box; transform-origin: 50% 50%; animation: blink 5.2s infinite; }
@keyframes blink { 0%, 94%, 100% { transform: none; } 97% { transform: scaleY(0.08); } }

/* ── Chakris, packets and big moments ──────────────────────────────────── */
.chakri { transform-style: preserve-3d; }
.chakri:hover .chakri-disc, .chakri:focus-visible .chakri-disc { animation: chakri-spin 900ms cubic-bezier(0.2, 0.8, 0.3, 1); }
@keyframes chakri-spin { to { transform: rotate(1turn); } }
.chakri-prism { mix-blend-mode: color-dodge; animation: prism 5s linear infinite; }
@keyframes prism { to { filter: hue-rotate(1turn); } }
.sheen { animation: sheen-pan 3.4s ease-in-out infinite; }
@keyframes sheen-pan { 0%, 35% { transform: translateX(-90px); } 75%, 100% { transform: translateX(120px); } }
.turn-rays { animation: chakri-spin 22s linear infinite; }
.packet-shake { animation: fx-shake 300ms linear; }
.bob { animation: bob 2.6s ease-in-out infinite; }
@keyframes bob { 50% { transform: translateY(-6px) rotate(2deg); } }
@media (prefers-reduced-motion: reduce) {
  .av-flame, .av-tongue, .av-disco, .blink, .chakri-prism, .sheen, .turn-rays, .packet-shake, .bob, .fx-shake, .plate-gold::after { animation: none; }
  .fx { display: none; }
}
.sl-tongue { animation: sl-tongue 3.1s ease-in-out infinite; }
@keyframes sl-tongue { 0%, 62%, 100% { transform: scaleX(0.35); } 70%, 82% { transform: scaleX(1.1); } 76% { transform: scaleX(0.7); } }
@media (prefers-reduced-motion: reduce) { .sl-tongue { animation: none; } }
````

## Appendix C. Database schema

All migrations, applied in order.

**0000_init.sql**

````sql
CREATE TABLE "achievements" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"icon" text NOT NULL,
	"xp" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blocks" (
	"blocker_id" uuid NOT NULL,
	"blocked_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "blocks_blocker_id_blocked_id_pk" PRIMARY KEY("blocker_id","blocked_id")
);
--> statement-breakpoint
CREATE TABLE "daily_challenge_progress" (
	"user_id" uuid NOT NULL,
	"date_key" text NOT NULL,
	"challenge_id" text NOT NULL,
	"progress" integer DEFAULT 0 NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "daily_challenge_progress_user_id_date_key_challenge_id_pk" PRIMARY KEY("user_id","date_key","challenge_id")
);
--> statement-breakpoint
CREATE TABLE "friend_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"from_id" uuid NOT NULL,
	"to_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "friendships" (
	"user_a" uuid NOT NULL,
	"user_b" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "friendships_user_a_user_b_pk" PRIMARY KEY("user_a","user_b"),
	CONSTRAINT "friendships_order" CHECK ("friendships"."user_a" < "friendships"."user_b")
);
--> statement-breakpoint
CREATE TABLE "game_rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"game_id" text NOT NULL,
	"host_id" uuid,
	"is_private" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "game_statistics" (
	"user_id" uuid NOT NULL,
	"game_id" text NOT NULL,
	"played" integer DEFAULT 0 NOT NULL,
	"wins" integer DEFAULT 0 NOT NULL,
	"losses" integer DEFAULT 0 NOT NULL,
	"draws" integer DEFAULT 0 NOT NULL,
	"best_score" integer DEFAULT 0 NOT NULL,
	"win_streak" integer DEFAULT 0 NOT NULL,
	"best_win_streak" integer DEFAULT 0 NOT NULL,
	"last_played_at" timestamp with time zone,
	CONSTRAINT "game_statistics_user_id_game_id_pk" PRIMARY KEY("user_id","game_id")
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"available" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leaderboard_entries" (
	"period" text NOT NULL,
	"game_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	"wins" integer DEFAULT 0 NOT NULL,
	"played" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "leaderboard_entries_period_game_id_user_id_pk" PRIMARY KEY("period","game_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "match_players" (
	"match_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"result" text NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"xp_gained" integer DEFAULT 0 NOT NULL,
	"stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"display_name" text NOT NULL,
	CONSTRAINT "match_players_match_id_user_id_pk" PRIMARY KEY("match_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" text NOT NULL,
	"room_code" text NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"summary" text NOT NULL,
	"is_draw" boolean DEFAULT false NOT NULL,
	"player_count" integer NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "password_resets" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_id" uuid NOT NULL,
	"reported_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"details" text DEFAULT '' NOT NULL,
	"room_code" text,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_agent" text
);
--> statement-breakpoint
CREATE TABLE "user_achievements" (
	"user_id" uuid NOT NULL,
	"achievement_id" text NOT NULL,
	"unlocked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_achievements_user_id_achievement_id_pk" PRIMARY KEY("user_id","achievement_id")
);
--> statement-breakpoint
CREATE TABLE "user_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"bio" text DEFAULT '' NOT NULL,
	"xp" integer DEFAULT 0 NOT NULL,
	"level" integer DEFAULT 1 NOT NULL,
	"games_played" integer DEFAULT 0 NOT NULL,
	"wins" integer DEFAULT 0 NOT NULL,
	"losses" integer DEFAULT 0 NOT NULL,
	"draws" integer DEFAULT 0 NOT NULL,
	"win_streak" integer DEFAULT 0 NOT NULL,
	"best_win_streak" integer DEFAULT 0 NOT NULL,
	"loss_streak" integer DEFAULT 0 NOT NULL,
	"last_played_day" text,
	"days_played" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"theme" text DEFAULT 'system' NOT NULL,
	"sound" boolean DEFAULT true NOT NULL,
	"allow_friend_requests" boolean DEFAULT true NOT NULL,
	"show_online" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" text NOT NULL,
	"email" text,
	"password_hash" text,
	"google_id" text,
	"is_guest" boolean DEFAULT false NOT NULL,
	"display_name" text NOT NULL,
	"avatar" text DEFAULT 'fox' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocker_id_users_id_fk" FOREIGN KEY ("blocker_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocked_id_users_id_fk" FOREIGN KEY ("blocked_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_challenge_progress" ADD CONSTRAINT "daily_challenge_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_requests" ADD CONSTRAINT "friend_requests_from_id_users_id_fk" FOREIGN KEY ("from_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_requests" ADD CONSTRAINT "friend_requests_to_id_users_id_fk" FOREIGN KEY ("to_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_user_a_users_id_fk" FOREIGN KEY ("user_a") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_user_b_users_id_fk" FOREIGN KEY ("user_b") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD CONSTRAINT "game_rooms_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD CONSTRAINT "game_rooms_host_id_users_id_fk" FOREIGN KEY ("host_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_statistics" ADD CONSTRAINT "game_statistics_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_statistics" ADD CONSTRAINT "game_statistics_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leaderboard_entries" ADD CONSTRAINT "leaderboard_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_players" ADD CONSTRAINT "match_players_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_players" ADD CONSTRAINT "match_players_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reported_id_users_id_fk" FOREIGN KEY ("reported_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_achievements" ADD CONSTRAINT "user_achievements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_achievements" ADD CONSTRAINT "user_achievements_achievement_id_achievements_id_fk" FOREIGN KEY ("achievement_id") REFERENCES "public"."achievements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "friend_requests_pending_idx" ON "friend_requests" USING btree ("from_id","to_id") WHERE "friend_requests"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "friend_requests_to_idx" ON "friend_requests" USING btree ("to_id","status");--> statement-breakpoint
CREATE INDEX "friendships_b_idx" ON "friendships" USING btree ("user_b");--> statement-breakpoint
CREATE INDEX "game_rooms_code_idx" ON "game_rooms" USING btree ("code");--> statement-breakpoint
CREATE INDEX "game_statistics_game_wins_idx" ON "game_statistics" USING btree ("game_id","wins");--> statement-breakpoint
CREATE INDEX "leaderboard_rank_idx" ON "leaderboard_entries" USING btree ("period","game_id","points");--> statement-breakpoint
CREATE INDEX "match_players_user_idx" ON "match_players" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "matches_game_ended_idx" ON "matches" USING btree ("game_id","ended_at");--> statement-breakpoint
CREATE INDEX "notifications_user_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "reports_status_idx" ON "reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "user_profiles_xp_idx" ON "user_profiles" USING btree ("xp");--> statement-breakpoint
CREATE UNIQUE INDEX "users_username_lower_idx" ON "users" USING btree (lower("username"));--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_lower_idx" ON "users" USING btree (lower("email"));--> statement-breakpoint
CREATE UNIQUE INDEX "users_google_id_idx" ON "users" USING btree ("google_id");--> statement-breakpoint
CREATE INDEX "users_guest_seen_idx" ON "users" USING btree ("is_guest","last_seen_at");
````

**0001_coin_economy.sql**

````sql
CREATE TABLE "coin_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"delta" integer NOT NULL,
	"balance_after" integer NOT NULL,
	"reason" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inventory" (
	"user_id" uuid NOT NULL,
	"item_id" text NOT NULL,
	"acquired_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_user_id_item_id_pk" PRIMARY KEY("user_id","item_id")
);
--> statement-breakpoint
CREATE TABLE "stakes" (
	"round_key" text NOT NULL,
	"user_id" uuid NOT NULL,
	"room_code" text NOT NULL,
	"game_id" text NOT NULL,
	"amount" integer NOT NULL,
	"status" text DEFAULT 'held' NOT NULL,
	"payout" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone,
	CONSTRAINT "stakes_round_key_user_id_pk" PRIMARY KEY("round_key","user_id")
);
--> statement-breakpoint
CREATE TABLE "wallets" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"balance" integer DEFAULT 0 NOT NULL,
	"lifetime_earned" integer DEFAULT 0 NOT NULL,
	"day_key" text DEFAULT '' NOT NULL,
	"earned_today" integer DEFAULT 0 NOT NULL,
	"login_streak" integer DEFAULT 0 NOT NULL,
	"last_claim_day" text,
	"first_win_day" text,
	"equipped" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallets_balance_nonneg" CHECK ("wallets"."balance" >= 0)
);
--> statement-breakpoint
ALTER TABLE "coin_ledger" ADD CONSTRAINT "coin_ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stakes" ADD CONSTRAINT "stakes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "coin_ledger_user_idx" ON "coin_ledger" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "coin_ledger_ref_uq" ON "coin_ledger" USING btree ("user_id","reason","ref");--> statement-breakpoint
CREATE INDEX "stakes_status_idx" ON "stakes" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "wallets_lifetime_idx" ON "wallets" USING btree ("lifetime_earned");
````

**0002_bots_names_mastery.sql**

````sql
CREATE TABLE "bot_skills" (
	"user_id" uuid NOT NULL,
	"game_id" text NOT NULL,
	"skill" real NOT NULL,
	"run" integer DEFAULT 0 NOT NULL,
	"played" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "bot_skills_user_id_game_id_pk" PRIMARY KEY("user_id","game_id")
);
--> statement-breakpoint
ALTER TABLE "game_statistics" ADD COLUMN "bot_played" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "game_statistics" ADD COLUMN "bot_wins" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "game_statistics" ADD COLUMN "mastery" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "bots" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "bot_skills" ADD CONSTRAINT "bot_skills_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bot_skills" ADD CONSTRAINT "bot_skills_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Names shown in games become unique. Where people share one, the oldest registered account keeps
-- it and the others get a short suffix (they can pick a new name in Settings).
UPDATE "users" u SET "display_name" = rtrim(left(u."display_name", 17)) || ' ' || upper(substr(replace(u."id"::text, '-', ''), 1, 6))
FROM (
	SELECT "id", row_number() OVER (PARTITION BY lower(regexp_replace("display_name", '[[:space:]_.''-]+', '', 'g')) ORDER BY "is_guest", "created_at", "id") AS rn FROM "users"
) d
WHERE d."id" = u."id" AND d.rn > 1;--> statement-breakpoint
CREATE UNIQUE INDEX "users_display_name_key_idx" ON "users" USING btree (lower(regexp_replace("display_name", '[[:space:]_.''-]+', '', 'g')));
````

**0003_security_moderation_replays.sql**

````sql
CREATE TABLE "appeals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"message" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"response" text,
	"handled_by" uuid,
	"handled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "match_replays" (
	"match_id" uuid PRIMARY KEY NOT NULL,
	"data" "bytea" NOT NULL,
	"frames" integer NOT NULL,
	"share_token" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "moderation_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_id" uuid NOT NULL,
	"moderator_id" uuid,
	"action" text NOT NULL,
	"reason" text NOT NULL,
	"until" timestamp with time zone,
	"report_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recovery_codes" (
	"user_id" uuid NOT NULL,
	"code_hash" text NOT NULL,
	CONSTRAINT "recovery_codes_user_id_code_hash_pk" PRIMARY KEY("user_id","code_hash")
);
--> statement-breakpoint
CREATE TABLE "risk_flags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"detail" text NOT NULL,
	"day" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "evidence" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "handled_by" uuid;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "handled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role" text DEFAULT 'player' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "totp_secret" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "totp_enabled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "totp_last_step" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "suspended_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "suspend_reason" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "muted_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_handled_by_users_id_fk" FOREIGN KEY ("handled_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_replays" ADD CONSTRAINT "match_replays_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_target_id_users_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_moderator_id_users_id_fk" FOREIGN KEY ("moderator_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recovery_codes" ADD CONSTRAINT "recovery_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_flags" ADD CONSTRAINT "risk_flags_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "appeals_one_open_idx" ON "appeals" USING btree ("user_id") WHERE "appeals"."status" = 'open';--> statement-breakpoint
CREATE UNIQUE INDEX "match_replays_share_idx" ON "match_replays" USING btree ("share_token");--> statement-breakpoint
CREATE INDEX "match_replays_created_idx" ON "match_replays" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "moderation_actions_target_idx" ON "moderation_actions" USING btree ("target_id","created_at");--> statement-breakpoint
CREATE INDEX "moderation_actions_created_idx" ON "moderation_actions" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "risk_flags_day_idx" ON "risk_flags" USING btree ("user_id","kind","day");--> statement-breakpoint
CREATE INDEX "risk_flags_status_idx" ON "risk_flags" USING btree ("status","created_at");--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_handled_by_users_id_fk" FOREIGN KEY ("handled_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- The coin ledger and the moderation log are history: rows can be added, and disappear with their owner's account, but never be edited.
CREATE FUNCTION append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF pg_trigger_depth() > 1 THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  RAISE EXCEPTION '% rows are append-only', TG_TABLE_NAME;
END $$;--> statement-breakpoint
CREATE TRIGGER coin_ledger_append_only BEFORE UPDATE OR DELETE ON "coin_ledger" FOR EACH ROW EXECUTE FUNCTION append_only();--> statement-breakpoint
CREATE TRIGGER moderation_actions_append_only BEFORE UPDATE OR DELETE ON "moderation_actions" FOR EACH ROW EXECUTE FUNCTION append_only();
````

**0004_foreign_key_indexes.sql**

````sql
CREATE INDEX "blocks_blocked_idx" ON "blocks" USING btree ("blocked_id");--> statement-breakpoint
CREATE INDEX "game_rooms_host_idx" ON "game_rooms" USING btree ("host_id");--> statement-breakpoint
CREATE INDEX "leaderboard_user_idx" ON "leaderboard_entries" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "password_resets_user_idx" ON "password_resets" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "reports_reported_idx" ON "reports" USING btree ("reported_id");--> statement-breakpoint
CREATE INDEX "reports_reporter_idx" ON "reports" USING btree ("reporter_id");--> statement-breakpoint
CREATE INDEX "stakes_user_idx" ON "stakes" USING btree ("user_id");
````

**0005_chakris_bug_reports.sql**

````sql
CREATE TABLE "bug_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"message" text NOT NULL,
	"context" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "crunches" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "packets" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "sick_day" text;--> statement-breakpoint
ALTER TABLE "bug_reports" ADD CONSTRAINT "bug_reports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bug_reports_status_idx" ON "bug_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "bug_reports_user_idx" ON "bug_reports" USING btree ("user_id");
````

**0006_shared_display_names.sql**

````sql
DROP INDEX IF EXISTS "users_display_name_key_idx";
````

**0007_dark_by_default.sql**

````sql
ALTER TABLE "user_settings" ALTER COLUMN "theme" SET DEFAULT 'dark';
````

**0008_guests_on_the_board.sql**

````sql
-- Guests rank from now on. Count the games they have already played, by the same rules as progression.ts:
-- 20 XP a game (+30 win, +10 draw, +25 for the first game of a day), half for solo runs and games against bots;
-- weekly and season points only for games with other people.
CREATE TEMP TABLE guest_games ON COMMIT DROP AS
SELECT t.*, row_number() OVER (PARTITION BY user_id, day ORDER BY ended_at, match_id) = 1 AS first_of_day
FROM (
  SELECT mp.user_id, mp.match_id, m.game_id, mp.result, mp.score, m.ended_at,
    to_char(m.ended_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
    jsonb_array_length(m.bots) > 0 AND m.player_count - jsonb_array_length(m.bots) = 1 AS vs_bots,
    jsonb_array_length(m.bots) = 0 AND m.player_count = 1 AS solo
  FROM match_players mp
  JOIN matches m ON m.id = mp.match_id
  JOIN users u ON u.id = mp.user_id AND u.is_guest
  JOIN user_profiles p ON p.user_id = u.id AND p.games_played = 0
) t;
--> statement-breakpoint
UPDATE user_profiles p SET
  xp = p.xp + g.xp, games_played = g.played, wins = g.wins, losses = g.losses, draws = g.draws, days_played = g.days, last_played_day = g.last_day
FROM (
  SELECT user_id,
    sum(CASE
      WHEN solo THEN 10 + CASE WHEN first_of_day THEN 25 ELSE 0 END
      ELSE round((20 + CASE result WHEN 'win' THEN 30 WHEN 'draw' THEN 10 ELSE 0 END + CASE WHEN first_of_day THEN 25 ELSE 0 END) * CASE WHEN vs_bots THEN 0.5 ELSE 1 END)
    END)::int AS xp,
    count(*)::int AS played, count(DISTINCT day)::int AS days, max(day) AS last_day,
    count(*) FILTER (WHERE result = 'win' AND NOT vs_bots AND NOT solo)::int AS wins,
    count(*) FILTER (WHERE result = 'loss' AND NOT vs_bots AND NOT solo)::int AS losses,
    count(*) FILTER (WHERE result = 'draw' AND NOT vs_bots AND NOT solo)::int AS draws
  FROM guest_games GROUP BY user_id
) g WHERE g.user_id = p.user_id;
--> statement-breakpoint
INSERT INTO game_statistics (user_id, game_id, played, wins, losses, draws, bot_played, bot_wins, best_score, last_played_at)
SELECT user_id, game_id,
  count(*) FILTER (WHERE NOT vs_bots), count(*) FILTER (WHERE result = 'win' AND NOT vs_bots AND NOT solo),
  count(*) FILTER (WHERE result = 'loss' AND NOT vs_bots AND NOT solo), count(*) FILTER (WHERE result = 'draw' AND NOT vs_bots AND NOT solo),
  count(*) FILTER (WHERE vs_bots), count(*) FILTER (WHERE vs_bots AND result = 'win'), greatest(0, max(score)), max(ended_at)
FROM guest_games GROUP BY user_id, game_id
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO leaderboard_entries (period, game_id, user_id, points, wins, played)
SELECT per.period, b.game_id, g.user_id, sum(CASE g.result WHEN 'win' THEN 3 WHEN 'draw' THEN 1 ELSE 0 END), count(*) FILTER (WHERE g.result = 'win'), count(*)
FROM guest_games g
CROSS JOIN LATERAL (VALUES ('W:' || to_char(g.ended_at AT TIME ZONE 'UTC', 'IYYY-"W"IW')), ('S:' || to_char(g.ended_at AT TIME ZONE 'UTC', 'YYYY-"Q"Q'))) per(period)
CROSS JOIN LATERAL (VALUES ('all'), (g.game_id)) b(game_id)
WHERE NOT g.vs_bots AND NOT g.solo
GROUP BY per.period, b.game_id, g.user_id
ON CONFLICT DO NOTHING;
````

**0009_guest_streaks.sql**

````sql
-- 0008 counted guests' earlier games but not their winning streaks. Work them out from the saved games, by the
-- same rules as progression.ts: practice runs and games against bots neither add to a streak nor end one.
-- A streak only ever goes up here, so running it twice changes nothing.
CREATE TEMP TABLE ranked_games ON COMMIT DROP AS
SELECT mp.user_id, m.game_id, mp.result, m.ended_at, m.id AS match_id
FROM match_players mp
JOIN matches m ON m.id = mp.match_id
WHERE NOT (jsonb_array_length(m.bots) > 0 AND m.player_count - jsonb_array_length(m.bots) = 1)
  AND NOT (jsonb_array_length(m.bots) = 0 AND m.player_count = 1);
--> statement-breakpoint
WITH g AS (
  SELECT user_id, result, count(*) FILTER (WHERE result <> 'win') OVER (PARTITION BY user_id ORDER BY ended_at, match_id) AS run FROM ranked_games
), runs AS (
  SELECT user_id, run, count(*) FILTER (WHERE result = 'win')::int AS n FROM g GROUP BY user_id, run
), s AS (
  SELECT DISTINCT ON (user_id) user_id, n AS now, max(n) OVER (PARTITION BY user_id) AS best FROM runs ORDER BY user_id, run DESC
)
UPDATE user_profiles p SET win_streak = greatest(p.win_streak, s.now), best_win_streak = greatest(p.best_win_streak, s.best) FROM s WHERE s.user_id = p.user_id;
--> statement-breakpoint
WITH g AS (
  SELECT user_id, game_id, result, count(*) FILTER (WHERE result <> 'win') OVER (PARTITION BY user_id, game_id ORDER BY ended_at, match_id) AS run FROM ranked_games
), runs AS (
  SELECT user_id, game_id, run, count(*) FILTER (WHERE result = 'win')::int AS n FROM g GROUP BY user_id, game_id, run
), s AS (
  SELECT DISTINCT ON (user_id, game_id) user_id, game_id, n AS now, max(n) OVER (PARTITION BY user_id, game_id) AS best FROM runs ORDER BY user_id, game_id, run DESC
)
UPDATE game_statistics p SET win_streak = greatest(p.win_streak, s.now), best_win_streak = greatest(p.best_win_streak, s.best) FROM s WHERE s.user_id = p.user_id AND s.game_id = p.game_id;
````

## Appendix D. Shop, achievements and challenges

**General shop items** (gear is in Appendix H)

| id | slot | name | price | rarity | look |
|---|---|---|---|---|---|
| `avatar-dino` | avatar | Dino Eraser | 150 | common | `dino` |
| `avatar-peacock` | avatar | Peacock Bookmark | 150 | common | `peacock` |
| `avatar-elephant` | avatar | Haathi | 150 | common | `elephant` |
| `avatar-ninja` | avatar | Back-bench Ninja | 250 | rare | `ninja` |
| `avatar-wizard` | avatar | Spell Bee Wizard | 250 | rare | `wizard` |
| `avatar-astronaut` | avatar | Cosmonaut Pawn | 250 | rare | `astronaut` |
| `avatar-dragon` | avatar | Dragon Kite | 300 | epic | `dragon` |
| `avatar-tiger` | avatar | Kabaddi Tiger | 350 | epic | `tiger` |
| `avatar-rocket` | avatar | Diwali Rocket | 450 | epic | `rocket` |
| `avatar-cobra` | avatar | Cobra on 98 | 650 | legendary | `cobra` |
| `avatar-phoenix` | avatar | Firebird | 600 | legendary | `phoenix` |
| `avatar-disco` | avatar | Annual Day Disco | 800 | legendary | `disco` |
| `table-blackboard` | table | Blackboard | 180 | common | `blackboard` |
| `table-carrom` | table | Carrom Wood | 260 | rare | `carrom` |
| `table-sky` | table | Kite Sky | 260 | rare | `sky` |
| `table-blueprint` | table | Geometry Box | 320 | rare | `blueprint` |
| `table-rangoli` | table | Rangoli | 480 | epic | `rangoli` |
| `table-comic` | table | Comic Book | 480 | epic | `comic` |
| `table-stadium` | table | Night Match | 750 | legendary | `stadium` |
| `table-arcade` | table | Video Game Parlour | 900 | legendary | `arcade` |
| `effect-chalk` | effect | Chalk puff | 90 | common | `chalk` |
| `effect-ink` | effect | Ink splat | 120 | common | `ink` |
| `effect-marigold` | effect | Marigolds | 220 | rare | `marigold` |
| `effect-sparkler` | effect | Sparkler | 280 | rare | `sparkler` |
| `effect-pow` | effect | POW! | 420 | epic | `pow` |
| `effect-thunder` | effect | Thunder | 700 | legendary | `thunder` |
| `plate-notebook` | plate | Notebook label | 80 | common | `notebook` |
| `plate-pitch` | plate | Cricket pitch | 180 | rare | `pitch` |
| `plate-truck` | plate | Truck art | 320 | epic | `truck` |
| `plate-film` | plate | Film poster | 380 | epic | `film` |
| `plate-gold` | plate | Trophy plate | 850 | legendary | `gold` |
| `sound-wood` | sound | Carrom club | 120 | common | `wood` |
| `sound-tabla` | sound | Tabla | 260 | rare | `tabla` |
| `sound-arcade` | sound | Eight-bit | 260 | rare | `arcade` |
| `sound-musicbox` | sound | Music box | 400 | epic | `musicbox` |
| `frame-gold` | frame | Gold star | 200 | rare | `gold` |
| `frame-chalk` | frame | Chalk | 80 | common | `chalk` |
| `frame-rainbow` | frame | Rainbow | 350 | epic | `rainbow` |
| `frame-flame` | frame | On fire | 400 | epic | `flame` |
| `frame-neon` | frame | Neon | 250 | rare | `neon` |
| `frame-crown` | frame | Royal | 800 | legendary | `crown` |
| `name-red` | nameColour | Red pen | 60 | common | `var(--c-red)` |
| `name-blue` | nameColour | Blue ink | 60 | common | `var(--c-blue)` |
| `name-green` | nameColour | Green tick | 60 | common | `var(--c-green)` |
| `name-purple` | nameColour | Purple | 100 | rare | `var(--c-purple)` |
| `name-sunset` | nameColour | Sunset | 300 | epic | `linear-gradient(90deg,#f2894a,#ef6461,#8c6cf0)` |
| `name-gold` | nameColour | Gold | 500 | legendary | `linear-gradient(90deg,#c99a2e,#f5d77a,#c99a2e)` |
| `dice-gold` | dice | Golden dice | 250 | epic | `gold` |
| `dice-wood` | dice | Wooden dice | 120 | common | `wood` |
| `dice-neon` | dice | Neon dice | 180 | rare | `neon` |
| `dice-galaxy` | dice | Galaxy dice | 400 | legendary | `galaxy` |
| `cards-stripes` | cardBack | Notebook stripes | 100 | common | `stripes` |
| `cards-stars` | cardBack | Starry night | 200 | rare | `stars` |
| `cards-rangoli` | cardBack | Rangoli | 300 | epic | `rangoli` |
| `celebrate-confetti` | celebration | Confetti | 120 | common | `confetti` |
| `celebrate-chalk` | celebration | Chalk dust | 150 | common | `chalk` |
| `celebrate-emoji` | celebration | Sweet rain | 200 | rare | `emoji` |
| `celebrate-fireworks` | celebration | Fireworks | 350 | epic | `fireworks` |
| `celebrate-crown` | celebration | Crowned | 700 | legendary | `crown` |
| `avatar-champ-hand-cricket` | avatar | Champion | 0 | legendary | `champ-hand-cricket` |
| `avatar-champ-name-place-animal-thing` | avatar | Champion | 0 | legendary | `champ-name-place-animal-thing` |
| `avatar-champ-tic-tac-toe` | avatar | Champion | 0 | legendary | `champ-tic-tac-toe` |
| `avatar-champ-dots-and-boxes` | avatar | Champion | 0 | legendary | `champ-dots-and-boxes` |
| `avatar-champ-sos` | avatar | Champion | 0 | legendary | `champ-sos` |
| `avatar-champ-rock-paper-scissors` | avatar | Champion | 0 | legendary | `champ-rock-paper-scissors` |
| `avatar-champ-dumb-charades` | avatar | Champion | 0 | legendary | `champ-dumb-charades` |
| `avatar-champ-word-chain` | avatar | Champion | 0 | legendary | `champ-word-chain` |
| `avatar-champ-snake-and-ladder` | avatar | Champion | 0 | legendary | `champ-snake-and-ladder` |
| `avatar-champ-memory-cards` | avatar | Champion | 0 | legendary | `champ-memory-cards` |
| `avatar-champ-hangman` | avatar | Champion | 0 | legendary | `champ-hangman` |
| `avatar-champ-would-you-rather` | avatar | Champion | 0 | legendary | `champ-would-you-rather` |
| `avatar-champ-twenty-questions` | avatar | Champion | 0 | legendary | `champ-twenty-questions` |
| `avatar-champ-tambola` | avatar | Champion | 0 | legendary | `champ-tambola` |
| `avatar-champ-ludo` | avatar | Champion | 0 | legendary | `champ-ludo` |
| `avatar-champ-paper-football` | avatar | Champion | 0 | legendary | `champ-paper-football` |
| `avatar-champ-chinese-whispers` | avatar | Champion | 0 | legendary | `champ-chinese-whispers` |
| `avatar-champ-truth-or-dare` | avatar | Champion | 0 | legendary | `champ-truth-or-dare` |
| `avatar-champ-antakshari` | avatar | Champion | 0 | legendary | `champ-antakshari` |
| `avatar-champ-guess-the-drawing` | avatar | Champion | 0 | legendary | `champ-guess-the-drawing` |
| `avatar-champ-carrom` | avatar | Champion | 0 | legendary | `champ-carrom` |
| `avatar-champ-goli` | avatar | Champion | 0 | legendary | `champ-goli` |
| `avatar-champ-stapoo` | avatar | Champion | 0 | legendary | `champ-stapoo` |
| `avatar-champ-kabaddi` | avatar | Champion | 0 | legendary | `champ-kabaddi` |
| `avatar-champ-kho-kho` | avatar | Champion | 0 | legendary | `champ-kho-kho` |
| `avatar-champ-lagori` | avatar | Champion | 0 | legendary | `champ-lagori` |
| `avatar-champ-connect-four` | avatar | Champion | 0 | legendary | `champ-connect-four` |
| `avatar-champ-type-racer` | avatar | Champion | 0 | legendary | `champ-type-racer` |
| `avatar-champ-typing-test` | avatar | Champion | 0 | legendary | `champ-typing-test` |
| `avatar-champ-wordle-race` | avatar | Champion | 0 | legendary | `champ-wordle-race` |
| `avatar-champ-sequence-memory` | avatar | Champion | 0 | legendary | `champ-sequence-memory` |
| `avatar-champ-trump-cards` | avatar | Champion | 0 | legendary | `champ-trump-cards` |

**Achievements**

| id | icon | name | how | XP | coins |
|---|---|---|---|---|---|
| `first-victory` | 🏅 | First Victory | Win your first match. | 50 | 50 |
| `ten-games` | 🎒 | 10 Games Played | Play 10 matches of anything. | 75 | 75 |
| `recess-regular` | 🔔 | Recess Regular | Play on 5 different days. | 100 | 100 |
| `unbeatable` | 🛡️ | Unbeatable | Win 5 matches in a row. | 150 | 150 |
| `cricket-champion` | 🏏 | Cricket Champion | Win 10 Hand Cricket matches. | 150 | 150 |
| `six-machine` | 💥 | Six Machine | Hit 3 sixes in one Hand Cricket match. | 75 | 75 |
| `word-wizard` | 🪄 | Word Wizard | Play a 10+ letter word in Word Chain. | 100 | 100 |
| `original-thinker` | 💡 | Original Thinker | Score 10 unique answers in one game of Name Place Animal Thing. | 100 | 100 |
| `comeback-king` | 👑 | Comeback King | Win a match right after losing 3 in a row. | 100 | 100 |
| `box-boss` | 📦 | Box Boss | Claim 10+ boxes in one Dots and Boxes game. | 75 | 75 |
| `social-butterfly` | 🦋 | Social Butterfly | Make 3 friends. | 50 | 50 |
| `all-rounder` | 🌟 | All-Rounder | Win at 5 different games. | 200 | 200 |
| `speed-demon` | ⌨️ | Speed Demon | Type 80 WPM or faster in Type Racer or the Typing Test. | 120 | 150 |
| `wordle-genius` | 🟩 | Wordle Genius | Solve a Wordle Race word in 2 guesses. | 120 | 150 |
| `elephant-memory` | 🐘 | Elephant Memory | Reach level 12 in Sequence Memory. | 120 | 150 |
| `connect-master` | 🔴 | Connect Master | Win 10 games of Connect 4. | 150 | 150 |
| `ludo-king` | 🎲 | Ludo King | Win 10 games of Ludo. | 150 | 150 |
| `high-roller` | 💰 | High Roller | Win a match played for coins. | 75 | 50 |
| `collector` | 🛍️ | Collector | Own 5 items from the shop. | 100 | 100 |
| `bot-buster` | 🔧 | Bot Buster | Beat a bot at 5 different games. | 100 | 100 |
| `team-captain` | 🎖️ | Team Captain | Reach Captain mastery in any game. | 150 | 150 |
| `chakri-hunter` | 💿 | Chakri Hunter | Find 10 different chakris. | 100 | 100 |
| `full-set` | 🧿 | Full Set | Find all four chakris of one game. | 200 | 150 |
| `perfect-attendance` | 📅 | Perfect Attendance | Collect the daily reward 7 days in a row. | 150 | 100 |
| `whole-school` | 🏫 | The Whole School | Finish a game of everything: all 32. | 400 | 400 |
| `centurion` | 💯 | Centurion | Play 100 matches. | 300 | 300 |

**Daily challenge pool**

| id | title | counts | game | target | XP |
|---|---|---|---|---|---|
| `play-3` | Play 3 matches | play | any | 3 | 75 |
| `win-2` | Win 2 matches | win | any | 2 | 100 |
| `cricket-1` | Win a Hand Cricket match | win-game | hand-cricket | 1 | 75 |
| `npat-2` | Play 2 rounds of Name Place Animal Thing | play-game | name-place-animal-thing | 2 | 75 |
| `ttt-win` | Win at Tic Tac Toe | win-game | tic-tac-toe | 1 | 50 |
| `dots-2` | Play 2 games of Dots and Boxes | play-game | dots-and-boxes | 2 | 60 |
| `sos-win` | Win an SOS game | win-game | sos | 1 | 60 |
| `rps-3` | Play 3 Rock Paper Scissors matches | play-game | rock-paper-scissors | 3 | 50 |
| `charades-1` | Play a round of Dumb Charades | play-game | dumb-charades | 1 | 75 |
| `chain-win` | Survive a Word Chain | win-game | word-chain | 1 | 75 |
| `ludo-1` | Play a game of Ludo | play-game | ludo | 1 | 75 |
| `c4-win` | Win at Connect 4 | win-game | connect-four | 1 | 60 |
| `race-2` | Run 2 Type Racer races | play-game | type-racer | 2 | 60 |
| `wordle-1` | Play a Wordle Race | play-game | wordle-race | 1 | 60 |
| `skribbl-1` | Play a game of Skribbl | play-game | guess-the-drawing | 1 | 75 |
| `carrom-1` | Play a game of Carrom | play-game | carrom | 1 | 75 |
| `play-5` | Play 5 matches | play | any | 5 | 100 |
| `snake-1` | Climb to 100 in Snake and Ladder | win-game | snake-and-ladder | 1 | 60 |

**The date-based picks (challenges of the day, ISO week) and the featured game**

````ts
/** Deterministic daily picks so every player sees the same challenges (UTC day). */
export function dailyChallengesFor(dateKey: string): ChallengeDef[] {
  let h = 2166136261;
  for (const ch of dateKey) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const pool = DAILY_CHALLENGE_POOL.slice();
  const out: ChallengeDef[] = [];
  while (out.length < 3 && pool.length) {
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
    out.push(pool.splice(h % pool.length, 1)[0]!);
  }
  return out;
}

export const utcDateKey = (d = new Date()) => d.toISOString().slice(0, 10);

/** Monday-based ISO week key, e.g. "2026-W50". */
export function isoWeekKey(d = new Date()): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** One featured game per UTC day, the same for everyone. */
export function featuredGameFor(dateKey: string, gameIds: readonly string[]): string {
  let h = 5381;
  for (const ch of `featured:${dateKey}`) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
  const sorted = [...gameIds].sort();
  return sorted[h % sorted.length]!;
}
````

**Free avatars**

````ts
/**
 * Avatars are characters made from the things we played with. The drawings live in the web app
 * (components/art/avatars.tsx); this is the list everyone agrees on.
 */
export const AVATARS = [
  'kite', 'marble', 'top', 'dice', 'chalk', 'duster', 'tiffin', 'bell', 'ball', 'plane',
  'pencil', 'pawn', 'yoyo', 'queen', 'shuttle', 'stones', 'compass', 'inkpot', 'slinky', 'catapult',
] as const;
export type AvatarId = (typeof AVATARS)[number];
export const AVATAR_NAMES: Record<AvatarId, string> = {
  kite: 'Patang', marble: 'Goli', top: 'Lattu', dice: 'Pasa', chalk: 'Chalky', duster: 'Duster', tiffin: 'Tiffin', bell: 'Ghanti', ball: 'Googly', plane: 'Jet',
  pencil: 'Scribble', pawn: 'Raja', yoyo: 'Yo-yo', queen: 'Rani', shuttle: 'Birdie', stones: 'Saat', compass: 'Compass', inkpot: 'Inky', slinky: 'Slinky', catapult: 'Gulel',
};
/** The first avatars were animal emoji. Accounts made then keep working and get a matching character. */
const LEGACY: Record<string, AvatarId> = {
  fox: 'kite', owl: 'compass', cat: 'marble', dog: 'duster', panda: 'tiffin', tiger: 'ball', frog: 'top', monkey: 'bell', penguin: 'inkpot', koala: 'stones',
  lion: 'pawn', unicorn: 'plane', octopus: 'yoyo', robot: 'slinky', alien: 'dice', ghost: 'chalk',
};
/** The drawing to use for any stored avatar id. */
export const avatarKey = (id: string): string => LEGACY[id] ?? id;
export const isFreeAvatar = (id: string): boolean => (AVATARS as readonly string[]).includes(avatarKey(id));
````

## Appendix E. Prompts and word lists

Used by Dumb Charades, Would You Rather, Truth or Dare, Hangman, Chinese Whispers, Memory Cards, 20 Questions, Skribbl, Type Racer, Typing Test and Wordle Race.

**data/packs.ts**

````ts
/** Content packs for word and party games. Kept as data so packs can grow without touching game logic. */

export const HANGMAN_CATEGORIES = {
  animals: {
    label: 'Animals',
    words: ['elephant', 'giraffe', 'kangaroo', 'penguin', 'cheetah', 'dolphin', 'octopus', 'peacock', 'squirrel', 'crocodile', 'butterfly', 'rhinoceros', 'hedgehog', 'flamingo', 'leopard', 'tortoise', 'chimpanzee', 'porcupine', 'jellyfish', 'camel', 'buffalo', 'parrot', 'scorpion', 'mongoose', 'sparrow', 'alligator', 'antelope', 'armadillo', 'baboon', 'badger', 'beaver', 'caterpillar', 'centipede', 'chameleon', 'cockroach', 'crab', 'dragonfly', 'eagle', 'earthworm', 'firefly', 'gazelle', 'gorilla', 'grasshopper', 'hippopotamus', 'hyena', 'iguana', 'jaguar', 'kingfisher', 'ladybird', 'langur', 'lizard', 'lobster', 'meerkat', 'monkey', 'nightingale', 'ostrich', 'otter', 'panther', 'pelican', 'pigeon', 'platypus', 'rabbit', 'raccoon', 'reindeer', 'salamander', 'seahorse'],
  },
  countries: {
    label: 'Countries',
    words: ['india', 'brazil', 'canada', 'australia', 'germany', 'argentina', 'egypt', 'japan', 'mexico', 'nigeria', 'portugal', 'singapore', 'thailand', 'norway', 'kenya', 'indonesia', 'switzerland', 'bangladesh', 'vietnam', 'morocco', 'netherlands', 'nepal', 'iceland', 'peru', 'greece', 'afghanistan', 'austria', 'belgium', 'bhutan', 'bolivia', 'cambodia', 'chile', 'china', 'colombia', 'croatia', 'cuba', 'denmark', 'ethiopia', 'finland', 'france', 'ghana', 'hungary', 'iraq', 'ireland', 'italy', 'jamaica', 'jordan', 'kuwait', 'lebanon', 'madagascar', 'malaysia', 'maldives', 'mongolia', 'myanmar', 'oman', 'pakistan', 'philippines', 'poland', 'qatar', 'romania', 'russia', 'senegal', 'spain', 'sweden', 'turkey', 'uganda', 'ukraine'],
  },
  food: {
    label: 'Food',
    words: ['biryani', 'samosa', 'dosa', 'pizza', 'noodles', 'chocolate', 'pancake', 'jalebi', 'sandwich', 'burger', 'icecream', 'popcorn', 'paneer', 'idli', 'momos', 'pasta', 'gulabjamun', 'khichdi', 'pakora', 'lasagna', 'cupcake', 'omelette', 'rasgulla', 'vadapav', 'sushi', 'barfi', 'bhel puri', 'butter chicken', 'chapati', 'cheesecake', 'chutney', 'coconut', 'cornflakes', 'croissant', 'cutlet', 'dhokla', 'doughnut', 'falafel', 'french fries', 'fried rice', 'garlic bread', 'halwa', 'hot chocolate', 'jackfruit', 'kachori', 'kebab', 'kulfi', 'lassi', 'lemonade', 'manchurian', 'marshmallow', 'masala dosa', 'milkshake', 'muffin', 'mushroom', 'naan', 'pani puri', 'paratha', 'pickle', 'pineapple', 'poha', 'pomegranate', 'pulao', 'rajma', 'sambar', 'spaghetti', 'spring roll', 'strawberry', 'tandoori', 'toffee', 'upma', 'uttapam', 'waffle', 'watermelon'],
  },
  school: {
    label: 'School',
    words: ['blackboard', 'notebook', 'sharpener', 'eraser', 'compass', 'protractor', 'headmaster', 'assembly', 'homework', 'timetable', 'uniform', 'library', 'canteen', 'playground', 'examination', 'geography', 'chemistry', 'stapler', 'backpack', 'attendance', 'recess', 'principal', 'classroom', 'dictionary', 'scholarship', 'admission', 'algebra', 'alphabet', 'astronomy', 'auditorium', 'bell', 'bench', 'biology', 'bookshelf', 'calculator', 'calendar', 'cardboard', 'certificate', 'chalk', 'computer', 'corridor', 'crayon', 'debate', 'detention', 'diary', 'duster', 'economics', 'envelope', 'equation', 'farewell', 'geometry', 'globe', 'grammar', 'graduation', 'history', 'hostel', 'hall ticket', 'ink', 'laboratory', 'lunchbox', 'magazine', 'marksheet', 'microscope', 'monitor', 'multiplication', 'number line', 'orchestra', 'paintbrush', 'paperclip', 'physics', 'projector', 'quiz', 'report card', 'rucksack', 'science fair', 'semester', 'spelling bee', 'staff room', 'syllabus', 'teacher', 'textbook', 'vacation', 'whiteboard'],
  },
  sports: {
    label: 'Sports',
    words: ['cricket', 'football', 'badminton', 'kabaddi', 'hockey', 'basketball', 'tennis', 'volleyball', 'swimming', 'wrestling', 'archery', 'cycling', 'marathon', 'gymnastics', 'chess', 'boxing', 'carrom', 'skating', 'athletics', 'squash', 'baseball', 'rowing', 'karate', 'snooker', 'fencing', 'arm wrestling', 'bowling', 'canoeing', 'climbing', 'croquet', 'curling', 'darts', 'deadlift', 'discus throw', 'diving', 'dodgeball', 'equestrian', 'figure skating', 'formula one', 'free kick', 'golf', 'goalkeeper', 'handball', 'high jump', 'hurdles', 'ice hockey', 'javelin', 'judo', 'kayaking', 'kho kho', 'lacrosse', 'long jump', 'medal', 'netball', 'penalty', 'polo', 'pole vault', 'racing', 'referee', 'relay race', 'rugby', 'sailing', 'scoreboard', 'shooting', 'skiing', 'skipping', 'sprint', 'stadium', 'surfing', 'table tennis', 'taekwondo', 'triathlon', 'trophy', 'tug of war', 'umpire', 'weightlifting', 'wicket', 'yoga'],
  },
} as const;
export type HangmanCategory = keyof typeof HANGMAN_CATEGORIES;

export const TWENTY_Q_SECRETS: Record<'person' | 'place' | 'animal' | 'thing', string[]> = {
  person: ['a teacher', 'a pilot', 'a doctor', 'a chef', 'an astronaut', 'a cricketer', 'a magician', 'a firefighter', 'a farmer', 'a detective', 'a nurse', 'a singer', 'a tailor', 'a police officer', 'a dentist', 'a painter', 'a king', 'a clown', 'a soldier', 'a bus driver', 'a pirate', 'a ghost', 'a barber', 'a judge', 'a baby'],
  place: ['a library', 'a beach', 'a railway station', 'a zoo', 'a hospital', 'a cinema hall', 'a desert', 'the moon', 'a temple', 'a stadium', 'an airport', 'a park', 'a museum', 'a kitchen', 'a farm', 'a jungle', 'a school', 'a swimming pool', 'a castle', 'a prison', 'an island', 'a mountain', 'a hotel', 'a market', 'a haunted house'],
  animal: ['an elephant', 'a penguin', 'a snake', 'a cat', 'a shark', 'a parrot', 'a camel', 'a frog', 'an owl', 'a tiger', 'a dog', 'a horse', 'a cow', 'a peacock', 'a monkey', 'a giraffe', 'a dolphin', 'a crocodile', 'a rabbit', 'a butterfly', 'a bat', 'a tortoise', 'a mosquito', 'a spider', 'a hen'],
  thing: ['an umbrella', 'a pencil', 'a bicycle', 'a mirror', 'a laptop', 'a pressure cooker', 'a kite', 'a football', 'a clock', 'a toothbrush', 'a guitar', 'a book', 'a chair', 'a mobile phone', 'a refrigerator', 'a pillow', 'a pair of glasses', 'a candle', 'a knife', 'an aeroplane', 'a school bag', 'a television', 'a cricket bat', 'a ring', 'a balloon'],
};

export const DRAWING_WORDS = {
  easy: ['sun', 'house', 'tree', 'cat', 'fish', 'car', 'ball', 'star', 'cup', 'apple', 'kite', 'boat', 'moon', 'flower', 'book', 'chair', 'hat', 'clock', 'bird', 'umbrella', 'egg', 'shoe', 'key', 'door', 'bed', 'pen', 'leaf', 'cloud', 'bus', 'train', 'bell', 'drum', 'duck', 'frog', 'ant', 'heart', 'banana', 'mango', 'candle', 'bottle', 'spoon', 'glasses', 'ring', 'sock', 'tent', 'snail', 'pencil', 'ladder', 'balloon', 'crown', 'carrot', 'phone', 'lamp', 'window', 'bread', 'cake', 'dog', 'cow', 'goat', 'spider', 'arm', 'baby', 'bag', 'bat', 'bee', 'belt', 'bone', 'bowl', 'box', 'branch', 'bridge', 'broom', 'brush', 'bucket', 'button', 'cap', 'chalk', 'cheese', 'cherry', 'circle', 'coat', 'coconut', 'coin', 'comb', 'cookie', 'crab', 'desk', 'dice', 'dress', 'ear', 'envelope', 'eye', 'face', 'fan', 'feather', 'fence', 'finger', 'fire', 'flag', 'foot', 'fork', 'glove', 'grapes', 'grass', 'guava', 'hammer', 'hand', 'hen', 'hill', 'horse', 'jar', 'jug', 'kettle', 'knife', 'leg', 'lemon', 'letter', 'lion', 'lips', 'lock', 'milk', 'mouse', 'mouth', 'mug', 'nail', 'neck', 'nest', 'nose', 'onion', 'orange', 'owl', 'paint', 'pan', 'paper', 'parrot', 'peacock feather', 'pear', 'pig', 'pillow', 'plate', 'pond', 'pot', 'potato', 'rabbit', 'rain', 'river', 'road', 'rope', 'rose', 'ruler', 'saw', 'shell', 'ship', 'shirt', 'skirt', 'snake', 'soap', 'sofa', 'square', 'stairs', 'stick', 'stone', 'strawberry', 'sweet', 'table', 'tail', 'tap', 'tie', 'tomato', 'tongue', 'tooth', 'towel', 'toy', 'triangle', 'turtle', 'vase', 'violin', 'wall', 'watch', 'water', 'watermelon', 'well', 'wheel', 'whistle', 'wing', 'worm', 'zip', 'arrow', 'bangle', 'bulb', 'crayon', 'dosa', 'eraser', 'garland', 'idli', 'jalebi', 'laddu', 'mat', 'matka', 'mosquito', 'lizard', 'mirror', 'notebook', 'pigeon', 'plane', 'roti', 'slippers', 'stool', 'swing', 'tiffin box', 'torch', 'tray', 'truck', 'turban'],
  medium: ['bicycle', 'rainbow', 'snowman', 'rocket', 'guitar', 'butterfly', 'castle', 'elephant', 'pizza', 'robot', 'lighthouse', 'scissors', 'mountain', 'camera', 'dinosaur', 'cricket bat', 'auto rickshaw', 'ice cream', 'telescope', 'helicopter', 'penguin', 'octopus', 'giraffe', 'kangaroo', 'pineapple', 'sandwich', 'mermaid', 'pirate', 'tractor', 'skateboard', 'headphones', 'backpack', 'toothbrush', 'peacock', 'samosa', 'temple', 'windmill', 'cactus', 'anchor', 'treehouse', 'carrom board', 'paper boat', 'school bag', 'sunflower', 'igloo', 'compass', 'microphone', 'hammock', 'fire engine', 'scarecrow', 'trophy', 'popcorn', 'chess', 'tortoise', 'jellyfish', 'submarine', 'campfire', 'calculator', 'hot air balloon', 'accordion', 'airport', 'alien', 'ambulance', 'angel', 'aquarium', 'astronaut', 'axe', 'badminton', 'bandage', 'barbecue', 'basket', 'bathtub', 'beehive', 'binoculars', 'biryani', 'blackboard', 'bow and arrow', 'bowling', 'boxing gloves', 'bride', 'broken heart', 'bulldozer', 'bullet train', 'bullock cart', 'camel', 'candy floss', 'caterpillar', 'ceiling fan', 'chandelier', 'chimney', 'chopsticks', 'circus', 'clown', 'cobra', 'coconut tree', 'compass box', 'cooker', 'crane', 'cricket stumps', 'crocodile', 'cupcake', 'cycle rickshaw', 'deer', 'diamond', 'dolphin', 'donkey', 'doughnut', 'dragon', 'drone', 'eagle', 'earphones', 'elevator', 'escalator', 'ferris wheel', 'flute', 'football', 'fountain', 'fox', 'frying pan', 'ghost', 'globe', 'goalpost', 'golf', 'gorilla', 'hairdryer', 'harmonium', 'hedgehog', 'high heels', 'hockey stick', 'honey', 'horseshoe', 'iron', 'ironing board', 'island', 'joker', 'juice', 'keyboard', 'king', 'kite string', 'ladybird', 'lantern', 'laptop', 'lawn mower', 'lift', 'lipstick', 'lobster', 'locket', 'magnet', 'mango tree', 'maze', 'medal', 'metro train', 'mic stand', 'milkshake', 'monkey', 'mosque', 'motorbike', 'moustache', 'mushroom', 'necklace', 'ninja', 'noodles', 'origami', 'ostrich', 'paint brush', 'palm tree', 'panda', 'pani puri', 'parrot cage', 'passport', 'petrol pump', 'piano', 'piggy bank', 'pillow cover', 'pirate ship', 'plug', 'polar bear', 'police car', 'pumpkin', 'puppet', 'puzzle', 'queen', 'racing car', 'radio', 'rain boots', 'rangoli', 'remote control', 'rhinoceros', 'rocking chair', 'roller skates', 'sari', 'satellite', 'saxophone', 'school bell', 'scooter', 'seesaw', 'sewing machine', 'shark', 'shield', 'shower', 'sitar', 'skeleton', 'slide', 'sling bag', 'snowflake', 'soap bubble', 'spider web', 'stethoscope', 'strainer', 'suitcase', 'sunglasses', 'sword', 'tabla', 'taj mahal', 'taxi', 'teapot', 'teddy bear', 'television', 'tiger', 'toaster', 'toilet', 'traffic light', 'treasure chest', 'trumpet', 'typewriter', 'unicorn', 'vacuum cleaner', 'vending machine', 'volleyball', 'waffle', 'walking stick', 'washing machine', 'watering can', 'whale', 'wheelbarrow', 'wheelchair', 'wig', 'witch', 'wizard', 'yo-yo', 'zebra'],
  hard: ['traffic jam', 'homework', 'birthday party', 'thunderstorm', 'treasure map', 'roller coaster', 'school bus', 'firework', 'haunted house', 'time machine', 'parachute', 'volcano', 'tug of war', 'hopscotch', 'jigsaw puzzle', 'magnifying glass', 'tightrope', 'spaceship', 'waterfall', 'fortune teller', 'monsoon', 'sleepover', 'stage fright', 'lunch break', 'sunburn', 'power cut', 'exam result', 'traffic police', 'wedding', 'cricket match', 'hide and seek', 'shooting star', 'black hole', 'lost and found', 'night shift', 'snakes and ladders', 'news reader', 'deep sea diver', 'mirror maze', 'class monitor', 'pillow fight', 'loud alarm', 'fashion show', 'echo', 'gravity', 'hiccup', 'daydream', 'nightmare', 'invisible man', 'rush hour', 'standing ovation', 'jet lag', 'brain freeze', 'photobomb', 'sandcastle', 'bungee jump', 'magic trick', 'last bench', 'kite festival', 'water balloon', 'air hostess', 'allergy', 'alphabet soup', 'applause', 'april fool', 'archaeologist', 'auction', 'autograph', 'avalanche', 'backache', 'balance', 'bargain', 'bedtime story', 'best friends', 'birthday wish', 'blackout', 'blind spot', 'board exam', 'bodyguard', 'body language', 'brainstorm', 'broken phone', 'bus stop', 'call centre', 'camping', 'cheating in exam', 'childhood', 'chinese whispers', 'climate change', 'clumsy', 'comedy show', 'coming soon', 'competition', 'copycat', 'couch potato', 'crossroads', 'crowded train', 'cyclone', 'dance class', 'dandruff', 'deadline', 'deja vu', 'democracy', 'desert island', 'detective', 'diet', 'dizzy', 'double decker', 'dress rehearsal', 'dust storm', 'earthquake', 'eclipse', 'election', 'electric shock', 'emergency exit', 'evolution', 'eyewitness', 'family tree', 'farewell', 'fast food', 'final whistle', 'finger painting', 'fire drill', 'first aid', 'first day of school', 'fitness', 'flash mob', 'flood', 'food fight', 'forgetful', 'fossil', 'free wifi', 'friendship band', 'full moon', 'garage sale', 'ghost town', 'global warming', 'goosebumps', 'gossip', 'graduation', 'group photo', 'growing up', 'guard of honour', 'haircut', 'half time', 'hand cricket', 'heatwave', 'heavy traffic', 'hibernation', 'high tide', 'hitchhike', 'home alone', 'honeymoon', 'hostel life', 'hypnotise', 'idea', 'identity card', 'independence day', 'insomnia', 'interval', 'invisible', 'itchy', 'jackpot', 'job interview', 'juggling', 'karaoke', 'landslide', 'late for class', 'laundry day', 'lazy sunday', 'left handed', 'library silence', 'long queue', 'lost luggage', 'lottery', 'loudspeaker', 'marathon', 'mask', 'midnight snack', 'mind reader', 'mirage', 'missed call', 'morning walk', 'motion sickness', 'moving house', 'music festival', 'nap time', 'no parking', 'northern lights', 'office party', 'old age', 'on the phone', 'online class', 'opposite', 'out of balance', 'outer space', 'overtime', 'package delivery', 'paparazzi', 'parallel parking', 'parents meeting', 'password', 'peer pressure', 'pickpocket', 'plot twist', 'pocket money', 'pollution', 'population', 'power nap', 'prank call', 'procession', 'punishment', 'quicksand', 'race against time', 'rain dance', 'recess', 'recycling', 'retirement', 'reunion', 'road trip', 'rock concert', 'room service', 'rumour', 'runaway train', 'sandstorm', 'save water', 'science fair', 'second hand', 'secret agent', 'seat belt', 'selfie', 'shadow puppet', 'shipwreck', 'shopping spree', 'sixth sense', 'sleepwalking', 'slow motion', 'snowball fight', 'social media', 'speed breaker', 'staring contest', 'stomach ache', 'street food', 'stuck in lift', 'summer camp', 'sunrise', 'superstition', 'surprise party', 'survival', 'sweet tooth', 'talent show', 'teamwork', 'tiptoe', 'toothache', 'tourist', 'traffic signal', 'train journey', 'treasure hunt', 'tuition class', 'ugly duckling', 'under construction', 'unlucky', 'vacation', 'ventriloquist', 'video call', 'village fair', 'vote', 'wake up call', 'water balloon fight', 'weather forecast', 'weekend', 'weightlifting', 'wild goose chase', 'window shopping', 'yawn', 'zombie'],
} as const;

export const WHISPER_STARTERS = [
  'The purple elephant borrowed my pencil and never gave it back',
  'Our principal secretly practises cartwheels behind the library',
  'Seven crows were arguing about who ate the last samosa',
  'The canteen uncle says Thursday’s jalebis are made with moonlight',
  'My grandmother won a dance competition riding a scooter',
  'A confused penguin joined the school assembly this morning',
  'Whoever finds the golden eraser gets a free holiday',
  'The physics teacher’s cat can solve simple equations',
  'Bring an umbrella, the clouds are planning a surprise party',
  'The new boy in class can whistle the national anthem backwards',
  'My neighbour’s parrot has started giving people cricket advice',
  'The lift only stops at the floor you are thinking about',
  'Nobody told the ghost that the house had been sold',
  'Our bus driver sings opera whenever the light turns red',
  'The missing sock has opened a small shop in the washing machine',
  'Grandfather says the mango tree was planted by a retired pirate',
  'The librarian keeps a crocodile under the desk for noisy people',
  'Two pigeons are renting the balcony and refuse to pay',
  'The birthday cake was delivered to a very happy goat',
  'Someone painted the principal’s car with bright yellow polka dots',
  'The astronaut forgot his lunch and went back for the pickle',
  'A sleepy tiger is guarding the last packet of biscuits',
  'The headmaster’s wig flew away during the morning prayer',
  'My uncle claims he taught the kangaroos how to jump',
  'The moon is closed on Tuesdays for cleaning and repairs',
  'Eleven monkeys stole the wedding band’s trumpets last night',
  'The dentist has a sweet shop on the other side of the road',
  'Every Friday the statues in the park swap places',
  'The cat signed for a parcel addressed to the dog',
  'The school bell rings by itself when somebody tells a lie',
  'Three grandmothers beat the army team at tug of war',
  'The dragon in the basement is allergic to dust',
  'Please return the borrowed ladder before the giant wakes up',
  'The magician pulled a samosa out of the mayor’s ear',
  'Rahul’s kite is now officially a small aeroplane',
  'The snowman asked for directions to the nearest beach',
  'The hostel cook has a secret recipe for invisible curry',
  'An octopus applied for eight jobs and got every one',
  'The train was late because a cow wanted the window seat',
  'My shoes had an argument and now they walk in different directions',
  'The king traded his crown for a plate of hot pakoras',
  'A detective is looking for whoever ate the evidence',
  'The clock in the hall runs backwards when it rains',
  'The tortoise won the marathon but nobody waited to see it',
  'Aunty’s pressure cooker whistles only old film songs',
  'The scarecrow has quit and joined a rock band',
  'Seven left-handed barbers live on the same crooked street',
  'The submarine got stuck in the hotel swimming pool',
  'The watchman reads bedtime stories to the street dogs',
  'The robot blushed when the toaster asked it to dance',
  'Someone replaced the exam papers with menu cards',
  'The balloon seller floated away and sent us a postcard',
  'The photocopier makes one extra copy for the ghost',
  'My cousin trained a snail to deliver urgent letters',
  'The mountain moved two steps left to see the parade',
  'The jalebi is a straight line that lost its way',
  'A polite burglar left a thank you note and some flowers',
  'The umbrella refuses to open unless you say please',
  'The goalkeeper caught a cold instead of the ball',
  'All the chairs in the staff room face the wrong way on purpose',
];

export const MEMORY_SYMBOLS = ['🍎', '🚀', '🐯', '🎈', '⚽', '🌈', '🎸', '🍕', '🦋', '🌵', '🍩', '🐙', '🎩', '🪁', '🍉', '🦄', '🚲', '🧩', '🎯', '🐢', '🍦', '⭐', '🏏', '🔔'];
````

**data/charades.ts**

````ts
/** Prompt bank for Dumb Charades. Kept as data so new packs can be added without touching game logic. */
export const CHARADES_PACKS = {
  bollywood: {
    label: 'Bollywood movies',
    prompts: [
      'Sholay', 'Dilwale Dulhania Le Jayenge', 'Lagaan', '3 Idiots', 'Kuch Kuch Hota Hai', 'Taare Zameen Par', 'Dangal', 'Zindagi Na Milegi Dobara',
      'Chak De India', 'Munna Bhai MBBS', 'Andaz Apna Apna', 'Hera Pheri', 'Jab We Met', 'Rang De Basanti', 'Queen', 'Barfi', 'PK', 'Gully Boy',
      'Swades', 'Kabhi Khushi Kabhie Gham', 'Om Shanti Om', 'Dil Chahta Hai', 'Mughal-e-Azam', 'Mother India', 'Golmaal', 'Bajrangi Bhaijaan',
      'Kal Ho Naa Ho', 'Devdas', 'Jodhaa Akbar', 'Yeh Jawaani Hai Deewani', 'Krrish', 'Dhoom', 'Lage Raho Munna Bhai', 'Padosan', 'Chupke Chupke',
      'Bahubali', 'RRR', 'Pushpa', 'KGF', 'Jawan', 'Pathaan', 'Animal', 'Stree', 'Bhool Bhulaiyaa', 'Tumbbad',
      'Drishyam', 'Andhadhun', 'Kahaani', 'Special 26', 'Baby', 'Uri', 'Raazi', 'Mary Kom', 'Bhaag Milkha Bhaag', 'Sultan',
      'Tiger Zinda Hai', 'Dabangg', 'Singham', 'Simmba', 'Welcome', 'Phir Hera Pheri', 'Dhamaal', 'Housefull', 'Bhagam Bhag', 'Partner',
      'Ready', 'Bodyguard', 'Kick', 'Ra.One', 'Don', 'Baazigar', 'Darr', 'Karan Arjun', 'Raja Hindustani', 'Hum Aapke Hain Koun',
      'Maine Pyar Kiya', 'Mohabbatein', 'Veer-Zaara', 'Kabir Singh', 'Aashiqui', 'Rockstar', 'Tamasha', 'Wake Up Sid', 'Ae Dil Hai Mushkil', 'Student of the Year',
      'Badhaai Ho', 'Dream Girl', 'Bala', 'English Vinglish', 'Hichki', 'Super 30', 'Chhichhore', 'Masaan', 'Newton', 'Article 15',
      'Pink', 'Piku', 'Black', 'Paa', 'Guru', 'Bunty Aur Babli', 'Koi Mil Gaya', 'Mr. India', 'Nayak', 'Gadar',
    ],
  },
  hollywood: {
    label: 'Hollywood movies',
    prompts: [
      'Titanic', 'The Lion King', 'Jurassic Park', 'Home Alone', 'Finding Nemo', 'Toy Story', 'The Matrix', 'Jaws', 'Frozen', 'Up',
      'The Dark Knight', 'Back to the Future', 'Forrest Gump', 'Inception', 'Avatar', 'Shrek', 'Spider-Man', 'The Incredibles', 'Ratatouille',
      'Star Wars', 'Harry Potter', 'Pirates of the Caribbean', 'Kung Fu Panda', 'Ghostbusters', 'Jumanji', 'The Jungle Book', 'Cars', 'Inside Out',
      'Mission Impossible', 'The Godfather', 'Rocky', 'E.T.', 'Mean Girls', 'Night at the Museum', 'Despicable Me',
      'Avengers', 'Iron Man', 'Black Panther', 'Batman', 'Superman', 'Wonder Woman', 'Joker', 'Deadpool', 'Ant-Man', 'Doctor Strange',
      'Thor', 'Guardians of the Galaxy', 'Transformers', 'Godzilla', 'King Kong', 'Aladdin', 'Beauty and the Beast', 'Cinderella', 'Moana', 'Tangled',
      'Coco', 'Brave', 'Zootopia', 'Madagascar', 'Ice Age', 'Minions', 'Monsters, Inc.', 'How to Train Your Dragon', 'The Boss Baby', 'Sing',
      'Paddington', 'Charlie and the Chocolate Factory', 'Matilda', 'The Mask', 'Men in Black', 'Independence Day', 'Interstellar', 'Gravity', 'The Martian', 'Oppenheimer',
      'Barbie', 'Dune', 'Top Gun', 'Fast and Furious', 'Speed', 'Gladiator', 'Troy', '300', 'The Mummy', 'Indiana Jones',
      'Sherlock Holmes', 'Now You See Me', 'Catch Me If You Can', 'Cast Away', 'Life of Pi', 'The Terminal', 'La La Land', 'The Sound of Music', 'Mamma Mia', 'Twilight',
      'The Hunger Games', 'The Lord of the Rings', 'The Hobbit', 'Edward Scissorhands', 'Casper', 'Free Willy', 'Baby’s Day Out', 'The Parent Trap',
    ],
  },
  animals: {
    label: 'Animals',
    prompts: [
      'Elephant', 'Kangaroo', 'Penguin', 'Giraffe', 'Monkey', 'Snake', 'Crab', 'Octopus', 'Peacock', 'Frog', 'Rabbit', 'Chicken', 'Gorilla',
      'Camel', 'Owl', 'Shark', 'Butterfly', 'Crocodile', 'Horse', 'Squirrel', 'Bat', 'Tortoise', 'Lion', 'Duck', 'Spider', 'Cow', 'Dolphin', 'Bee',
      'Tiger', 'Leopard', 'Cheetah', 'Wolf', 'Fox', 'Bear', 'Panda', 'Koala', 'Zebra', 'Rhinoceros',
      'Hippopotamus', 'Donkey', 'Goat', 'Sheep', 'Pig', 'Buffalo', 'Deer', 'Hedgehog', 'Mouse', 'Rat',
      'Cat', 'Dog', 'Hamster', 'Seal', 'Whale', 'Jellyfish', 'Starfish', 'Lobster', 'Goldfish', 'Seahorse',
      'Parrot', 'Pigeon', 'Crow', 'Eagle', 'Vulture', 'Flamingo', 'Ostrich', 'Swan', 'Turkey', 'Woodpecker',
      'Hummingbird', 'Sparrow', 'Lizard', 'Chameleon', 'Cobra', 'Python', 'Snail', 'Worm', 'Caterpillar', 'Ant',
      'Mosquito', 'Housefly', 'Cockroach', 'Ladybird', 'Grasshopper', 'Scorpion', 'Dragonfly', 'Sloth', 'Anteater', 'Skunk',
      'Otter', 'Meerkat', 'Yak', 'Mongoose', 'Porcupine', 'Walrus', 'Polar bear', 'Dinosaur', 'Dragon', 'Unicorn',
      'Bull', 'Cockerel',
    ],
  },
  actions: {
    label: 'Everyday actions',
    prompts: [
      'Brushing teeth', 'Riding a bicycle', 'Flying a kite', 'Taking a selfie', 'Sneezing', 'Swimming', 'Playing cricket', 'Doing homework',
      'Cooking pasta', 'Climbing a tree', 'Waiting for the school bus', 'Skipping rope', 'Washing dishes', 'Blowing up a balloon', 'Ironing clothes',
      'Reading a newspaper', 'Changing a light bulb', 'Walking a dog', 'Getting a haircut', 'Painting a wall', 'Writing an exam', 'Dancing at a wedding',
      'Eating a hot samosa', 'Catching a bus', 'Opening a stuck jar',
      'Making a paper plane', 'Milking a cow', 'Peeling an onion', 'Rolling chapatis', 'Threading a needle', 'Crossing a busy road', 'Riding a horse', 'Driving in traffic', 'Paying at a toll', 'Haggling with a shopkeeper',
      'Missing the bus', 'Falling asleep in class', 'Being chased by a dog', 'Swatting a mosquito', 'Putting on a sari', 'Tying shoelaces', 'Packing a suitcase', 'Assembling furniture', 'Losing a phone', 'Looking for glasses',
      'Answering a video call', 'Typing a long message', 'Doing yoga', 'Lifting weights', 'Running a race', 'Bowling a yorker', 'Taking a catch', 'Scoring a goal', 'Playing carrom', 'Playing the tabla',
      'Conducting an orchestra', 'Singing in the shower', 'Walking in the rain', 'Slipping on a banana peel', 'Opening an umbrella in the wind', 'Shivering in the cold', 'Eating something very spicy', 'Drinking hot tea', 'Eating noodles', 'Sharing an ice cream',
      'Baking a cake', 'Lighting a candle', 'Bursting a balloon', 'Opening a present', 'Planting a tree', 'Watering plants', 'Sweeping the floor', 'Hanging up washing', 'Making the bed', 'Killing a cockroach',
      'Feeding a baby', 'Playing hide and seek', 'Flying in an aeroplane', 'Rowing a boat', 'Fishing', 'Climbing a mountain', 'Building a sandcastle', 'Walking on the moon', 'Casting a spell', 'Hypnotising someone',
      'Directing traffic', 'Arresting a thief', 'Visiting the dentist', 'Getting an injection', 'Proposing marriage', 'Waiting for exam results', 'Voting', 'Taking an oath', 'Telling a ghost story', 'Being stuck in a lift',
      'Winning the lottery', 'Sleepwalking', 'Applying mehndi', 'Playing Holi', 'Lighting a diya',
    ],
  },
  objects: {
    label: 'Things',
    prompts: [
      'Umbrella', 'Toothbrush', 'Ceiling fan', 'Pressure cooker', 'Scissors', 'Ladder', 'Bicycle', 'Guitar', 'Camera', 'Telescope', 'Lipstick',
      'Remote control', 'Pencil sharpener', 'Water bottle', 'Backpack', 'Alarm clock', 'Rubber band', 'Compass box', 'Hairdryer', 'Football',
      'Sunglasses', 'Candle', 'Kite', 'Mirror', 'Rocking chair',
      'Television', 'Washing machine', 'Refrigerator', 'Microwave', 'Vacuum cleaner', 'Broom', 'Bucket', 'Mop', 'Hammer', 'Screwdriver',
      'Saw', 'Axe', 'Knife', 'Rolling pin', 'Frying pan', 'Teapot', 'Straw', 'Chopsticks', 'Tiffin box', 'Pillow',
      'Blanket', 'Mattress', 'Curtain', 'Door bell', 'Lock and key', 'Treasure chest', 'Wallet', 'Handbag', 'Necktie', 'High heels',
      'Slippers', 'Raincoat', 'Helmet', 'Gloves', 'Wristwatch', 'Earphones', 'Microphone', 'Drum', 'Flute', 'Piano',
      'Violin', 'Harmonium', 'Cricket bat', 'Badminton racket', 'Hula hoop', 'Skateboard', 'Yo-yo', 'Spinning top', 'Marbles', 'Teddy bear',
      'Jigsaw puzzle', 'Playing cards', 'Chess board', 'Dice', 'Balloon', 'Whistle', 'Trophy', 'Crown', 'Magic wand', 'Sword',
      'Bow and arrow', 'Parachute', 'Rocket', 'Helicopter', 'Submarine', 'Auto rickshaw', 'Wheelchair', 'Traffic light', 'Lighthouse', 'Binoculars',
      'Magnifying glass', 'Calculator', 'Stapler', 'Paintbrush', 'Globe', 'Thermometer',
    ],
  },
} as const;

export type CharadesPack = keyof typeof CHARADES_PACKS;
export const CHARADES_PACK_IDS = Object.keys(CHARADES_PACKS) as CharadesPack[];

/**
 * Clue vocabulary for online acting. The actor may only send tokens from this list —
 * no letters or words — which keeps the spirit of "dumb" charades when you can't see each other.
 */
export const CHARADES_GESTURES = [
  'movie', 'song', 'book', 'show', 'words-1', 'words-2', 'words-3', 'words-4', 'words-5', 'word-next', 'syllables', 'sounds-like',
  'small-word', 'whole-thing', 'longer', 'shorter', 'yes', 'no', 'close', 'opposite', 'person', 'place', 'animal', 'action',
] as const;

export const CHARADES_EMOJI = [
  '😀', '😢', '😡', '😱', '😍', '🤔', '😴', '🤣', '🤫', '🥶', '🥵', '🤢', '👶', '👴', '👮', '🧙', '🦸', '👻', '🤖', '👽',
  '❤️', '💔', '🔥', '💧', '⚡', '🌙', '☀️', '⭐', '🌈', '❄️', '🌊', '⛰️', '🏝️', '🏙️', '🏫', '🏠', '🚗', '🚂', '✈️', '🚀',
  '🚢', '🚲', '⚽', '🏏', '🏆', '🎵', '🎸', '🥁', '🎬', '📷', '📚', '✏️', '💰', '💍', '👑', '🔫', '🗡️', '💣', '🍕', '🍔',
  '🍦', '🍎', '🍌', '🦁', '🐯', '🐘', '🐒', '🐍', '🐟', '🦈', '🐧', '🐔', '🐶', '🐱', '🦋', '🌳', '🌹', '🕰️', '💡', '🔑',
  '➕', '➖', '❓', '❗', '⬆️', '⬇️', '⬅️', '➡️', '🔁', '🔢',
] as const;

export const CHARADES_TOKENS: ReadonlySet<string> = new Set<string>([...CHARADES_GESTURES, ...CHARADES_EMOJI]);
````

**data/typing.ts**

````ts
/**
 * Content for the typing games. All passages are written for RECESS (no quoted material).
 */

export const RACE_PASSAGES: readonly string[] = [
  'The bell rang and the whole class ran for the playground, leaving half-eaten tiffin boxes and a blackboard full of sums nobody had finished.',
  'Every summer we built a cricket pitch out of a narrow lane, two bricks for stumps and a rule that hitting the neighbour’s window meant you were out.',
  'She kept a notebook only for games: a page of dots, a page of crosses, and a long list of names, places, animals and things in tiny handwriting.',
  'Rain turned the school ground into a lake, so we folded paper boats from the back pages of our rough books and raced them to the gate.',
  'The trick to winning at carrom is patience. Line up the striker, breathe out slowly, and flick it softly enough that only one coin moves.',
  'Grandmother could beat anyone at ludo. She never smiled when she rolled a six; she just quietly cut your token and moved on.',
  'We drew the hopscotch boxes with a piece of broken brick, numbered them one to eight, and argued for ten minutes about whether the line counted.',
  'Power cuts were the best evenings. Someone would light a candle, someone else would start antakshari, and nobody wanted the lights to come back.',
  'The new boy said he had never played kho kho, so we taught him the rules in five minutes and he tagged three of us in the first round.',
  'On the last day before the holidays the teacher let us play twenty questions, and the answer was always something strange, like a teapot or the moon.',
  'Marbles were treasure. A clear one with a blue twist inside was worth three ordinary ones, and a big shooter was worth almost anything at all.',
  'Typing fast is mostly about not looking at your hands. Trust your fingers, keep your eyes on the words, and let small mistakes go.',
  'The kite string cut my finger, the kite got stuck in a coconut tree, and my brother laughed so hard that he let go of his own kite too.',
  'Our society had one rule during the cricket season: whoever owned the bat batted first, and whoever owned the ball decided when the game ended.',
  'A good game of dumb charades needs one person who acts out every film with huge dramatic gestures and one friend who somehow always understands.',
  'We saved our pocket money for a month to buy a proper football, then lost it over the wall on the very first afternoon and had to knock on the gate.',
  'Lagori looks simple until you try to rebuild seven slippery stones while someone keeps throwing a tennis ball at your back.',
  'Every notebook had a secret last page covered in tic tac toe grids, half-finished drawings and the scores of matches nobody else remembered.',
  'The canteen sold samosas for five rupees, and the queue during the short break was longer than the queue for the school bus.',
  'When the electricity came back after the storm, the fan started spinning, the radio burst into an old song, and everyone in the house cheered.',
  'He practised hand cricket under the desk all through the maths period and still lost to the girl who had never played before.',
  'Sunday mornings meant cartoons, a long breakfast, and a board game that started politely and ended with somebody flipping the board.',
  'If you can type this sentence without a single mistake, you are either very careful or very lucky, and both are good enough to win.',
  'The school trip bus had one window seat that everyone wanted, a teacher counting heads every hour, and someone singing the same song for three hundred kilometres.',
  'Snakes and ladders taught us that life is unfair: you can climb all the way to ninety eight and slide right back down to the start.',
  'The last bench had its own rules: share your lunch, never give a straight answer, and always warn the others when the teacher turned around.',
  'We played chor police in the building stairwell until every family on every floor had come out at least once to ask us to go home.',
  'My cousin invented a card game with forty rules, changed them whenever he was losing, and still managed to lose almost every single time.',
  'The best seat in the bus was the last one, because every speed breaker threw you into the air and nobody could tell you to sit still.',
  'On sports day I came fourth in the lemon and spoon race, which sounds quite good until you hear that only four of us were running.',
  'Somebody hid the chalk, somebody else hid the duster, and for five wonderful minutes there was no way at all to teach mathematics.',
  'The aeroplane made from the science worksheet flew out of the window, across the corridor and straight onto the principal’s desk.',
  'If you want to win at hide and seek, choose a boring place, stay completely still, and remember to come out before dinner is served.',
  'There is a special kind of silence in an exam hall, broken only by one squeaky fan and thirty people hoping for the same question.',
  'We measured summer in mangoes, and by the time the basket under the bed was empty it was nearly time to cover new notebooks in brown paper.',
  'The projector took so long to start that the class had finished two rounds of hangman before the first slide finally appeared on the wall.',
  'Our team had no uniform, no coach and only nine players, but we had a drum, and we were easily the loudest losing side in the whole district.',
  'He said he would only play one game, and four hours later he was still explaining why the previous eleven did not count.',
  'The dog next door chased every ball we hit over the wall, and he returned them all, slightly wet, for the price of one biscuit.',
  'In the monsoon the corridor became our playground, and we learned to run on wet tiles with the skill and confidence of ice skaters.',
  'She folded the note eight times, passed it across six desks, and it came back with a reply, two drawings and a small oil stain.',
  'Every game of cricket had one argument about whether the ball touched the wall, and that argument usually lasted longer than the innings.',
  'I learnt to ride a bicycle on a slope, which taught me balance, courage, and exactly how thick the hedge at the bottom was.',
  'The library had one comic that everyone wanted, so there was a secret waiting list, and the librarian had put her own name at the top.',
  'When the final bell rang on the last day of school we all promised to meet every week, and some of us are still trying to pick a date.',
];

/** Common short words for the timed typing test. */
export const TEST_WORDS: readonly string[] = (
  'the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us find here thing many tell very ask own long great small place world hand high keep last right big old large under young set home while might next same few play run move live open seem turn start show begin help talk walk point hear sound read city tree cross farm hard light story late game school green fast slow warm cold blue red bright quick happy rain wind fire water earth paper ball team goal score win lose friend bring carry write draw sing dance laugh smile catch throw jump climb kick stone board card dice line letter word round chalk bell class lunch break field court shadow river mountain garden window door table chair book page pencil eraser notebook sky cloud star moon sun summer winter morning evening night dream music song voice drum kite boat train road bridge market street village coin gift box cake fruit mango apple banana milk tea sugar spice rice bread lemon orange purple yellow silver golden quiet loud early simple strong gentle brave clever funny lucky little'
).split(' ');

/** Five-letter answers for Wordle Race: common words only, no plurals or obscure terms. */
export const WORDLE_ANSWERS: readonly string[] = (
  'about above actor adult after again agree ahead alarm album alert alike alive allow alone along angry apple apply arena argue arise array arrow aside asset avoid award aware awful bacon badge baker basic beach beard beast begin being below bench berry birth black blade blame blank blast blaze bleed blend bless blind block bloom board boast bonus boost booth brain brand brave bread break brick bride brief bring broad brown brush build bunch burst buyer cabin cable camel candy carry catch cause chain chair chalk charm chart chase cheap check cheek cheer chess chest chief child chill choir civil claim class clean clear clerk click cliff climb clock close cloth cloud coach coast colon color comic coral couch count court cover craft crane crash crazy cream crime crisp cross crowd crown crumb crush curve cycle daily dance dairy daisy dealt death delay depth diary dirty doubt dough draft drain drama dream dress drift drill drink drive eager eagle early earth eight elbow elder empty enjoy enter entry equal error event every exact exist extra fable faint fairy faith false fancy feast fence ferry fever field fifth fight final flame flash fleet float flock flood floor flour flute focus force forge forum found frame fresh front frost fruit funny gauge ghost giant given glass globe glory glove grace grade grain grand grape grass great green greet grief grill group guard guess guest guide habit happy harsh heart heavy hedge hello hobby honey honor horse hotel house human humor hurry ideal image inner input irony issue jelly jewel joint judge juice jumbo kneel knife knock label laser laugh layer learn lemon level light limit linen liver local lodge logic loose lucky lunar lunch magic major mango maple march match mayor medal metal meter might minor mirth model money month moral motor mount mouse mouth movie music naval nerve never noble noise north novel nurse ocean offer often olive onion orbit order other outer owner paint panel paper party pasta patch peace peach pearl penny phase phone photo piano piece pilot pitch pixel pizza place plain plane plant plate plaza point polar porch pound power press price pride prime print prize proof proud pulse punch pupil puppy queen quick quiet quilt quite radio raise rally ranch range rapid ratio reach ready realm relax reply rhyme rider ridge right rival river roast robin robot rocky round route royal rugby ruler salad sauce scale scarf scene scent score scout screw seize sense serve seven shade shake shape share shark sharp sheep sheet shelf shell shift shine shirt shock shore short shout sight silly skill skirt sleep slice slide smart smile smoke snack snake solar solid solve sound south space spare spark speak speed spell spend spice spine spoon sport spray squad stack staff stage stair stamp stand start steam steel stick still stone storm story stove straw strip study style sugar suite sunny super sweet swift swing table taste teach thick thief thing think third thumb tiger title toast today topic torch total touch tower track trade trail train treat trend trial tribe trick truck truly trunk trust truth tulip twist uncle under union unity upper urban usual valid value vapor video visit vital vivid vocal voice wagon waste watch water whale wheat wheel while white whole woman world worry worth write wrong yacht young youth zebra'
).split(' ');
````

## Appendix F. Game catalogue and default settings

Generated from the game modules. The rules column of each game page is `rules` in the module.

| id | name | players | category | min | difficulty | colour | flags | default settings |
|---|---|---|---|---|---|---|---|---|
| `hand-cricket` | Hand Cricket | 2–6 | playground | 5 | easy | orange | teams | `{"overs":2,"wicketsPerPlayer":1,"pickSeconds":10}` |
| `name-place-animal-thing` | Name Place Animal Thing | 2–10 | word | 6 | medium | red | – | `{"rounds":3,"categories":["Name","Place","Animal","Thing"],"roundSeconds":60,"reviewSeconds":40,"stopEnabled":true,"includeHardLetters":false}` |
| `tic-tac-toe` | Tic Tac Toe | 2 | paper | 2 | easy | blue | – | `{"size":3,"winLength":3,"turnSeconds":30}` |
| `dots-and-boxes` | Dots and Boxes | 2–4 | paper | 6 | medium | green | – | `{"rows":4,"cols":4,"turnSeconds":30}` |
| `sos` | SOS | 2–4 | paper | 5 | medium | red | – | `{"size":6,"turnSeconds":30}` |
| `rock-paper-scissors` | Rock Paper Scissors | 2–8 | party | 2 | easy | purple | – | `{"bestOf":3,"pickSeconds":10}` |
| `dumb-charades` | Dumb Charades | 2–12 | party | 10 | medium | purple | teams | `{"pack":"mixed","mode":"auto","turnsPerPlayer":1,"turnSeconds":75,"skipsPerTurn":1}` |
| `word-chain` | Word Chain | 2–8 | word | 5 | medium | yellow | – | `{"difficulty":"medium","lives":2}` |
| `snake-and-ladder` | Snake and Ladder | 2–6 | board | 8 | easy | green | – | `{"board":"classic","exactFinish":true,"sixRollsAgain":true,"turnSeconds":15}` |
| `memory-cards` | Memory Cards | 2–6 | board | 6 | easy | blue | – | `{"pairs":12,"turnSeconds":20}` |
| `hangman` | Hangman | 2–8 | word | 6 | easy | orange | – | `{"mode":"setter","category":"mixed","difficulty":"medium","rounds":3,"turnSeconds":20}` |
| `would-you-rather` | Would You Rather | 2–20 | party | 5 | easy | yellow | – | `{"pack":"mixed","rounds":6,"voteSeconds":25,"custom":[]}` |
| `twenty-questions` | 20 Questions | 2–8 | party | 10 | medium | blue | – | `{"questions":20,"turnSeconds":45}` |
| `tambola` | Tambola | 2–20 | board | 10 | easy | red | – | `{"callSeconds":5,"ticketsPerPlayer":1}` |
| `ludo` | Ludo | 2–4 | board | 20 | medium | red | – | `{"turnSeconds":20}` |
| `paper-football` | Paper Football | 2 | paper | 6 | medium | green | – | `{"width":8,"height":10,"goalsToWin":1,"turnSeconds":30}` |
| `chinese-whispers` | Chinese Whispers | 3–12 | party | 8 | easy | purple | – | `{"peekSeconds":5,"writeSeconds":25,"voteSeconds":20}` |
| `truth-or-dare` | Truth or Dare | 2–12 | party | 15 | easy | red | privateOnly | `{"pack":"mild","turnsEach":2,"skipsEach":2,"customTruths":[],"customDares":[],"performSeconds":90,"friendsAsk":true}` |
| `antakshari` | Antakshari | 2–12 | party | 15 | medium | orange | teams | `{"turnsPerTeam":6,"turnSeconds":40}` |
| `guess-the-drawing` | Skribbl | 2–12 | party | 10 | easy | blue | – | `{"difficulty":"mixed","rounds":2,"drawSeconds":80,"wordChoices":3,"hints":2,"customWords":[],"customOnly":false}` |
| `carrom` | Carrom | 2–4 | board | 15 | hard | orange | – | `{"turnSeconds":30}` |
| `goli` | Goli | 2–6 | playground | 8 | medium | blue | – | `{"marbles":13,"shotsEach":12,"turnSeconds":25}` |
| `stapoo` | Stapoo | 2–6 | playground | 8 | medium | yellow | – | `{"hopSeconds":4,"turnsEach":14,"wobble":"normal"}` |
| `kabaddi` | Kabaddi | 2–12 | playground | 6 | hard | red | teams, realtime | `{"raidsEach":5,"breathSeconds":20}` |
| `kho-kho` | Kho Kho | 2–12 | playground | 5 | hard | green | teams, realtime | `{"inningsSeconds":60,"inningsEach":1}` |
| `lagori` | Lagori | 2–12 | playground | 8 | hard | purple | teams, realtime | `{"roundsEach":2,"rebuildSeconds":60}` |
| `connect-four` | Connect 4 | 2 | board | 4 | easy | yellow | – | `{"size":"classic","turnSeconds":20}` |
| `type-racer` | Type Racer | 2–10 | word | 2 | medium | blue | – | `{"maxSeconds":150}` |
| `typing-test` | Typing Test | 1–10 | word | 1 | easy | green | – | `{"seconds":30}` |
| `wordle-race` | Wordle Race | 1–10 | word | 6 | medium | green | – | `{"rounds":3,"roundSeconds":150}` |
| `sequence-memory` | Sequence Memory | 1–10 | party | 4 | medium | purple | – | `{"grid":3,"lives":2,"speed":"normal"}` |
| `trump-cards` | Trump Cards | 2–6 | party | 4 | easy | purple | – | `{"cards":8,"rounds":20,"turnSeconds":20}` |

**Rules text shown to players**

*Hand Cricket*

1. Toss: one captain calls odd or even, both captains throw 0–6. The parity of the total decides who wins the toss.
2. The toss winner chooses to bat or bowl first.
3. Each ball, the batter and bowler throw a number 0–6 at the same time.
4. Different numbers: the batter scores the number they threw. Same number: OUT!
5. Bowlers change every over. The second side chases the first side’s total + 1.

*Name Place Animal Thing*

1. Each round a random letter is drawn.
2. Fill in an answer for every category starting with that letter, then lock in.
3. Shout STOP! (lock a full sheet first) to give everyone else just 10 seconds.
4. Unique answers score 10, shared answers score 5, blank or wrong-letter answers score 0.
5. In review, challenge answers you think are fake. A majority strikes them. The host has the final word.

*Tic Tac Toe*

1. Players take turns placing X and O.
2. Get the required number in a row — horizontally, vertically or diagonally — to win.
3. If the board fills up with no line, it is a draw.
4. On bigger boards you can choose how many in a row are needed.

*Dots and Boxes*

1. On your turn, draw one line between two neighbouring dots.
2. Close the fourth side of a box and it is yours — and you go again.
3. When every line is drawn, the player with the most boxes wins.

*SOS*

1. On your turn, write an S or an O in any empty square.
2. If you complete S-O-S in a line (across, down or diagonal), you score a point for each one and play again.
3. When the grid is full, the most SOS wins.

*Rock Paper Scissors*

1. Rock blunts scissors, scissors cut paper, paper wraps rock.
2. Both players throw at the same time — nobody sees your hand until both are in.
3. Win the majority of a best-of-N match to advance.
4. With 3+ players, it becomes a knockout bracket until one champion remains.

*Dumb Charades*

1. Each turn one player becomes the actor and secretly gets a movie, animal, action or thing.
2. Act it out without speaking — on a video call, in the same room, or using the emoji clue board.
3. Guessers type their guesses. Spelling and capitals do not matter.
4. Teams mode: only your teammates guess, and quick solves earn a bonus. Solo mode: the first correct guesser and the actor both score, and faster guesses score more.
5. Actors get a limited number of skips per turn.

*Word Chain*

1. Say a real English word starting with the last letter of the previous word.
2. No repeats — every word can be used once per game.
3. Longer words score more points.
4. Run out of time and you lose a life. Lose them all and you are out.
5. The clock gets shorter every rotation. Last player standing wins.

*Snake and Ladder*

1. Take turns rolling the die and move your token forward.
2. Land at the bottom of a ladder to climb up; land on a snake’s head to slide down.
3. Rolling a six gives you another roll — but three sixes in a row ends your turn.
4. First to reach exactly 100 wins (or anything past 100 if exact finish is off).

*Memory Cards*

1. All cards start face down. On your turn, flip any two.
2. If they match, you keep the pair and go again.
3. If they don’t, everyone gets a quick look before they flip back — remember them!
4. When every pair is found, the player with the most pairs wins.

*Hangman*

1. One player picks a secret word (or RECESS picks one), and everyone else guesses.
2. Guessers take turns calling a letter or trying to solve the whole word.
3. Each wrong letter or wrong solve adds a line to the drawing. Run out of lives and the word wins.
4. Guessers score for every letter they find and big for solving; the setter scores when the group gets it wrong.

*Would You Rather*

1. Each round shows two choices. Pick the one you’d rather do.
2. Also predict which option most of the group will pick.
3. With just two of you, predict what the other person will pick.
4. Votes are secret until everyone has answered. Correct predictions score a point.
5. Hosts can write their own questions in the room settings.

*20 Questions*

1. Each round, one player secretly picks a person, place, animal or thing.
2. Everyone else takes turns asking yes-or-no questions, or making a guess.
3. Every question and every wrong guess uses one of the 20.
4. Solve it early to score big. If nobody gets it, the answerer scores.
5. Stuck? The guessers can give up if they all agree.

*Tambola*

1. Everyone gets a ticket with 15 numbers between 1 and 90.
2. Numbers are called one by one. Tap them on your ticket once they’re called.
3. Claim a prize as soon as you have it: Early Five, any of the three lines, or Full House.
4. Each prize goes to the first valid claim. A false claim is a strike; three strikes and you can’t claim any more.

*Ludo*

1. Roll a 6 to bring a token out of your yard onto your start square.
2. Move tokens clockwise by the number rolled, then up your coloured home column.
3. Land on a single opponent token to cut it and send it back to their yard. Stars and start squares are safe.
4. Rolling a 6, cutting a token or getting one home earns another roll. Three sixes in a row ends your turn.
5. Get all four tokens home first to win.

*Paper Football*

1. The ball starts in the centre. On your turn, draw one line to any of the 8 neighbouring dots.
2. You can’t reuse a line or run along the edge of the field.
3. If you land on a dot that’s already been used (or the edge), you bounce and move again.
4. Score by reaching the goal you attack. Get stuck with no move and your opponent scores.

*Chinese Whispers*

1. Everyone writes an opening message (or gets a silly one).
2. Messages pass around the circle. You only see the message handed to you — and only for a few seconds.
3. Rewrite it from memory before the timer runs out, then pass it on.
4. At the end, see how every message changed and vote for the funniest line.

*Truth or Dare*

1. The bottle picks a player. They choose Truth or Dare.
2. Another player makes up the question or dare, or uses one from the pack.
3. Answer the truth or do the dare (on camera or in the same room), then tap Done.
4. Everyone else gives a thumbs up or down. Completed turns score — dares are worth more.
5. Don’t want to do it? Skip (you have a few). Only play with people you know: this game is private rooms only.

*Antakshari*

1. Two teams take turns. On your turn, sing a song that starts with the current letter.
2. Type the line you sang so everyone can see it. Anyone on your team can answer.
3. The other team judges it. If most of them reject it, it doesn’t count.
4. Accepted songs score 10 points, and the next team must start with the last letter of your line.
5. No repeats. Run out of time and the turn passes.

*Skribbl*

1. Players take turns drawing. The drawer picks one of a few secret words.
2. Everyone else types guesses. No writing letters in the drawing!
3. Guess faster for more points. The drawer scores for every correct guess, and a little for every like.
4. Stuck? Letters of the word are revealed as hints as time runs out.
5. Hosts can add their own words, choose rounds, hints and drawing time.

*Carrom*

1. Slide the striker along your baseline, aim, choose your power and flick.
2. Pocket your own colour to keep shooting. You play white or black; with 4 players, partners sit opposite.
3. Pocket the red queen, then “cover” it by sinking one of your coins in the same or next shot.
4. Sink the striker and it’s a foul: your turn ends and one of your coins comes back.
5. First side to pocket all nine of its coins — with the queen covered — wins.

*Goli*

1. Marbles sit in a cross inside the ring. Shoot your marble from the edge of the ring.
2. Every marble you knock out of the ring is yours to keep.
3. Knock one out and you shoot again — from where your marble stopped, if it’s still inside. Two shots in a row at most, and the opening shot is always just one.
4. When the ring is empty (or everyone’s shots are used up), most marbles wins.

*Stapoo*

1. Throw your stone into your target box, starting with box 1. Set the power and aim, then let go.
2. If it lands cleanly inside the box, hop up the court and back by tapping each row in order.
3. Skip the box with your stone in it (if it’s a single box). Every hop has a short time limit.
4. Land on a line, miss the box or hop wrong and your turn ends. Clear a box and you throw again, up to two boxes a turn. Clear box 8 to win; players still to throw in that round get their last turn.

*Kabaddi*

1. Teams take turns raiding. The raider crosses the midline, touches defenders and runs back before their breath runs out.
2. Get back safely and every defender you touched is out — one point each.
3. Defenders: catch the raider in your half — two of you on them at once, or one holding on — and the raider is out.
4. Every point brings one of your benched players back. Knock out the whole team for a 2-point bonus.
5. Move with the arrow keys / WASD, or drag on your phone.

*Kho Kho*

1. One team chases, the other runs. Teams swap after each innings.
2. The chaser can’t cross the middle lane except around the posts at each end, and can’t turn back until reaching a post.
3. Next to a sitting square, press K (or tap Kho!) to hand over to a teammate — the new chaser can go either way, on either side.
4. Tag runners to get them out. Most tags wins; if it’s level, the team that chased faster wins.
5. Move with the arrow keys / WASD, or drag on your phone.

*Lagori*

1. Hitters get three throws between them to knock down the pile of seven stones.
2. Once the pile falls, hitters race to stack the stones back, biggest first — you can only pick up the stone that’s needed next.
3. Seekers grab the ball and throw it at hitters (or tag them with it) to put them out. Whoever holds the ball moves slowly.
4. Rebuild the pile for 5 points. Seekers score a point for every hitter out. Teams swap each round.
5. Move with arrow keys / WASD; aim and click (or tap) to throw.

*Connect 4*

1. Take turns dropping a disc into any column that isn’t full. It falls to the lowest empty space.
2. Get four of your discs in a row — across, up and down, or diagonally — to win.
3. If every space fills up without four in a row, it’s a draw.

*Type Racer*

1. Everyone gets the same passage. When the lights go green, type it as fast as you can.
2. Each word must be typed exactly, including capitals and punctuation, before you move to the next.
3. Your car moves with every word. First to the finish wins; speed is measured in words per minute.

*Typing Test*

1. Type the words as they appear and press space after each one.
2. Only correctly typed words count towards your speed (WPM).
3. Play alone to set a personal best, or with friends on the same words.

*Wordle Race*

1. Everyone tries to guess the same secret five-letter word, with six guesses each.
2. Green means right letter, right spot. Yellow means the letter is in the word somewhere else. Grey means it isn’t in the word.
3. You can see how close your opponents are by their colours, but not their letters.
4. Solve it in fewer guesses and faster for more points. The first solver gets a bonus.

*Sequence Memory*

1. Watch the tiles light up, then tap them back in the same order.
2. Every level adds one more tile to the sequence.
3. A wrong tap or running out of time costs a life. Last memory standing wins.

*Trump Cards*

1. Everyone gets a pile of cards, one for each RECESS game, and sees only their own top card.
2. The leader calls a number from their card: Brains, Luck, Speed, Noise or Legend.
3. All top cards turn over. The highest number takes them all and leads the next round.
4. If the highest is a tie, the cards stay in the middle for the next winner.
5. No cards left means you’re out. When the rounds run out, the biggest pile wins.

## Appendix G. What bots know

Everyday words, category answers, facts for 20 Questions, clue emoji, song titles, funny swaps.

**data/bots.ts**

````ts
/** What bots know. Plain data, so it can grow without touching any game logic. */

/** Name Place Animal Thing: category → space-separated answers (underscore = space). Looked up by first letter. */
const BANK_RAW: Record<string, string> = {
  name: 'Aarav Ananya Arjun Bhavya Bharat Bina Chetan Charu Chitra Deepa Dev Diya Esha Ekta Eshan Farhan Fatima Feroz Gauri Gopal Geeta Harsh Hema Hari Ishaan Indu Isha Jaya Jatin Juhi Kavya Karan Kiran Lakshmi Leela Lalit Meera Mohan Manoj Neha Nikhil Nisha Om Ojas Omkar Priya Pooja Pranav Qasim Quentin Rohan Riya Ravi Sana Suresh Sneha Tara Tarun Tanvi Uma Uday Usha Varun Vidya Vikram Waseem Wendy Xavier Yash Yamini Zara Zoya',
  place: 'Agra Assam Ahmedabad Bengaluru Bhopal Bihar Chennai Chandigarh Cochin Delhi Dehradun Darjeeling Egypt Ernakulam Erode France Faridabad Goa Guwahati Gujarat Hyderabad Haridwar Hampi Indore Imphal Italy Jaipur Jodhpur Japan Kolkata Kochi Kanpur Lucknow Ladakh London Mumbai Mysuru Madurai Nagpur Nashik Nepal Ooty Odisha Oman Pune Patna Panaji Qatar Quebec Ranchi Raipur Rajkot Surat Shimla Srinagar Thane Tirupati Tokyo Udaipur Ujjain Uganda Varanasi Vijayawada Visakhapatnam Warangal Wayanad Wales Xian Yemen York Zambia Zurich',
  animal: 'antelope alligator ant bear buffalo bat camel cat cheetah deer dog dolphin elephant eagle eel fox frog falcon giraffe goat gorilla horse hippo hyena iguana impala ibex jackal jaguar jellyfish kangaroo koala kingfisher lion leopard lizard monkey moose mongoose newt nightingale narwhal owl ostrich otter panda peacock penguin quail quokka rabbit rhino rat snake sheep squirrel tiger turtle toad urchin urial vulture viper wolf whale walrus xerus yak zebra',
  thing: 'apron alarm axe ball bottle bag chair clock candle desk drum door eraser envelope earphones fan fork flute glass guitar glue hammer hat helmet iron ink ice_tray jug jar jacket key kettle kite lamp ladder lock mirror mug marker notebook needle napkin oven oar pencil plate pillow quilt quill ruler rope ring spoon scissors stapler table torch towel umbrella utensil vase vessel violin wallet watch whistle xylophone yoyo yarn zip',
  food: 'aloo_paratha apple_pie biryani burger chaat curry dosa dal egg_curry falooda fries gulab_jamun garlic_naan halwa honey idli ice_cream jalebi jam kheer kebab lassi laddu momos masala_dosa noodles naan omelette onion_bhaji pizza paneer quiche rasgulla rajma samosa sambar tikka tacos upma uttapam vada_pav vermicelli waffle wrap yoghurt zarda',
  movie: 'Avatar Andaz_Apna_Apna Barfi Bahubali Coco Cars Chupke_Chupke Dangal Dhoom Don Encanto English_Vinglish Frozen Fukrey Gravity Golmaal Hera_Pheri Hugo Inception Iqbal Jaws Jumanji Kung_Fu_Panda Krrish Lagaan Luca Matrix Moana Nemo Neerja Oppenheimer Oh_My_God Padosan PK Queen Quick_Gun_Murugun Ratatouille Rocky Sholay Shrek Swades Titanic Tangled Up Uri Vertigo Veer_Zaara Wonder Wall-E Yaadein Zootopia',
  brand: 'Adidas Amul Bata Boat Colgate Cadbury Dell Dabur Emami Fevicol Ford Godrej Google Honda Haldiram Intel Infosys Jeep Jio Kingfisher Kia LG Lakme Maruti Maggi Nike Nestle Oneplus Oreo Parle Pepsi Quaker Raymond Reebok Samsung Sony Tata Titan Uniqlo Vivo Volvo Wipro Woodland Xiaomi Yamaha Zomato',
  colour: 'amber azure black blue brown crimson cyan denim emerald fuchsia green gold grey hazel indigo ivory jade khaki lavender lime magenta maroon navy olive orange pink purple quartz red ruby silver scarlet teal turquoise umber violet white yellow',
  profession: 'actor architect baker barber chef carpenter doctor dentist engineer electrician farmer firefighter gardener guard hairdresser hacker inspector illustrator judge journalist kindergarten_teacher lawyer librarian mechanic musician nurse nutritionist officer optician pilot plumber quality_analyst reporter researcher scientist soldier teacher tailor umpire usher vet waiter writer youtuber zoologist',
  sport: 'archery athletics badminton basketball boxing cricket cycling chess diving darts equestrian fencing football golf gymnastics hockey handball ice_skating javelin judo kabaddi karate kho_kho lacrosse long_jump marathon mountaineering netball open_water_swimming polo pool quad_biking rowing rugby swimming squash skating tennis table_tennis ultimate_frisbee volleyball wrestling weightlifting yoga zorbing',
  fruit: 'apple apricot avocado banana blueberry cherry chikoo coconut custard_apple date dragon_fruit elderberry fig grape guava honeydew ice_apple jackfruit jamun kiwi kumquat lemon lychee mango mulberry melon nectarine orange papaya pineapple pear plum quince raspberry strawberry sitaphal tangerine tamarind ugli_fruit watermelon wood_apple yuzu',
  country: 'Australia Argentina Bangladesh Brazil Bhutan Canada China Cuba Denmark Egypt Ethiopia Finland France Fiji Germany Ghana Greece Hungary Haiti India Iran Italy Ireland Japan Jamaica Jordan Kenya Kuwait Laos Lebanon Malaysia Mexico Morocco Nepal Norway Nigeria Oman Pakistan Peru Poland Qatar Russia Romania Spain Sweden Singapore Thailand Turkey Tanzania Uganda Ukraine Vietnam Yemen Zambia Zimbabwe',
};

const bank: Record<string, Record<string, string[]>> = {};
for (const [cat, words] of Object.entries(BANK_RAW))
  for (const raw of words.split(' ')) {
    const w = raw.replace(/_/g, ' ');
    ((bank[cat] ??= {})[w[0]!.toUpperCase()] ??= []).push(w);
  }

/** Known answers for a category + letter (custom categories the bots don't know return nothing). */
export function knownAnswers(category: string, letter: string): string[] {
  const c = category.toLowerCase().trim().replace(/s$/, '');
  const key = c === 'city' || c === 'cit' ? 'place' : c === 'object' ? 'thing' : c === 'color' ? 'colour' : c === 'job' ? 'profession' : c === 'countrie' ? 'country' : c === 'film' ? 'movie' : c;
  return bank[key]?.[letter.toUpperCase()] ?? [];
}

/** Everyday words bots reach for first in Word Chain. */
export const EVERYDAY_NOUNS: readonly string[] = ['animal', 'thing', 'food', 'profession', 'fruit', 'colour'].flatMap((c) => Object.values(bank[c]!).flat()).filter((w) => /^[a-z]+$/.test(w));

/** Antakshari: song titles bots can offer, by first letter. Titles only. */
const SONGS_RAW =
  'Aaj Phir Jeene Ki Tamanna Hai|Ajeeb Dastan Hai Yeh|Aa Chal Ke Tujhe|Aankhon Hi Aankhon Mein|Babuji Dheere Chalna|Bade Achhe Lagte Hain|Baharon Phool Barsao|Chura Liya Hai Tumne|Chalte Chalte|Chaudhvin Ka Chand Ho|Dum Maro Dum|Dil Cheez Kya Hai|Dekha Ek Khwab|Ek Ladki Ko Dekha|Ek Pyar Ka Nagma Hai|Eena Meena Deeka|Falak Tak|Gulabi Aankhen|Gaata Rahe Mera Dil|Gali Mein Aaj Chand Nikla|Hawa Hawai|Hai Apna Dil To Awara|Hum Tum|Inteha Ho Gayi|In Aankhon Ki Masti|Jai Ho|Jaane Kahan Gaye Woh Din|Jeena Yahan Marna Yahan|Kabhi Kabhi Mere Dil Mein|Khaike Paan Banaraswala|Kal Ho Naa Ho|Lag Ja Gale|Likhe Jo Khat Tujhe|Lakdi Ki Kaathi|Mere Sapno Ki Rani|Mera Joota Hai Japani|Mehbooba Mehbooba|Neele Neele Ambar Par|Na Jaane Kyun|Nadiya Chale Chale Re|O Mere Dil Ke Chain|O Saathi Re|Om Shanti Om|Pehla Nasha|Papa Kehte Hain|Pal Pal Dil Ke Paas|Roop Tera Mastana|Rang Barse|Rimjhim Gire Sawan|Suhana Safar Aur Yeh Mausam|Sar Jo Tera Chakraye|Saare Jahan Se Achha|Tere Bina Zindagi Se|Tujhe Dekha To|Taare Zameen Par|Udi Udi Jaye|Udhar Tum Haseen Ho|Vande Mataram|Woh Shaam Kuch Ajeeb Thi|Waada Karo|Yeh Dosti Hum Nahi Todenge|Yeh Raatein Yeh Mausam|Yaad Aa Rahi Hai|Zindagi Ek Safar Hai Suhana|Zara Sa Jhoom Loon Main|Fifty Fifty|Bella Ciao|Clementine|Greensleeves|Jingle Bells|Row Row Row Your Boat|Yankee Doodle|Amazing Grace|Edelweiss|Isle of Capri|Kumbaya|Oh Susanna|Vincent|Volare|Umbrella|Under Pressure|Imagine|Hello|Lean On Me|Uptown Girl|Vaaste|Nagada Sang Dhol|Tum Hi Ho|Raabta|Ilahi|Ghoomar|Badtameez Dil|Gerua|Agar Tum Saath Ho|Dil Se Re|Enna Sona|Humma Humma|Iktara|Phir Se Ud Chala|Senorita|Lungi Dance|Matargashti';
export const SONG_TITLES: readonly string[] = SONGS_RAW.split('|');

/** Emoji clues a bot actor uses, and a bot guesser reads. Keyed by lower-case prompt. */
const CLUES_RAW: Record<string, string> = {
  sholay: '🔫🔥❤️🚂', 'dilwale dulhania le jayenge': '🚂❤️💍', lagaan: '🏏🌧️🏆', '3 idiots': '📚🤣🏫', 'kuch kuch hota hai': '❤️🏀🏫', 'taare zameen par': '⭐👶📚', dangal: '🏆💪👧', 'zindagi na milegi dobara': '🚗✈️🌊',
  'chak de india': '🏆🏑📣', 'munna bhai mbbs': '🏫😀📚', 'andaz apna apna': '💰🤣💍', 'hera pheri': '💰🤣🏠', 'jab we met': '🚂❤️😀', 'rang de basanti': '🔥✈️❤️', queen: '👑✈️❤️', barfi: '❤️🤫🚲', pk: '👽🙏❓', 'gully boy': '🎵🏙️🔥',
  swades: '🚀🏠💡', 'kabhi khushi kabhie gham': '😀😢🏠', 'om shanti om': '🎬👻🔥', 'dil chahta hai': '❤️🚗🌊', 'mughal-e-azam': '👑❤️🗡️', 'mother india': '😢🌳🔫', golmaal: '🤣🏠🔁', 'bajrangi bhaijaan': '👶🐒❤️', 'kal ho naa ho': '❤️😢🏙️',
  devdas: '😢❤️🔥', 'jodhaa akbar': '👑❤️🐘', 'yeh jawaani hai deewani': '✈️❤️⛰️', krrish: '🦸🌳✈️', dhoom: '🚲💰👮', 'lage raho munna bhai': '🤣👴📚', padosan: '🎵🏠❤️', 'chupke chupke': '🤫🤣🌳',
  titanic: '🚢❄️❤️', 'the lion king': '🦁👑🌳', 'jurassic park': '🐍🌳😱', 'home alone': '🏠👶💰', 'finding nemo': '🐟🌊❓', 'toy story': '🤖🚀👶', 'the matrix': '💊🤖🔢', jaws: '🦈🌊😱', frozen: '❄️👑🎵', up: '🏠⬆️👴',
  'the dark knight': '🦇🌙🏙️', 'back to the future': '🚗🕰️⚡', 'forrest gump': '🏃🍫❤️', inception: '😴🔁🏙️', avatar: '👽🌳💧', shrek: '😀🐱👑', 'spider-man': '🦸🏙️🕷️', 'the incredibles': '🦸🏠🔥', ratatouille: '🐀🍕😀',
  'star wars': '⭐🗡️🚀', 'harry potter': '🧙⚡🏫', 'pirates of the caribbean': '🚢💀💰', 'kung fu panda': '🐼👊🍜', ghostbusters: '👻🔫🚗', jumanji: '🎲🦁🐘', 'the jungle book': '👶🐯🐍', cars: '🚗🏆🔥', 'inside out': '😀😢😡',
  'mission impossible': '💣🕰️🤫', 'the godfather': '👴🔫🌹', rocky: '👊🏆⬆️', 'e.t.': '👽🚲🌙', 'mean girls': '👧😡🏫', 'night at the museum': '🌙🦖🔑', 'despicable me': '🌙💰👶',
  elephant: '🐘⬆️🌳', kangaroo: '⬆️⬇️👶', penguin: '🐧❄️🌊', giraffe: '⬆️🌳🔢', monkey: '🐒🍌🌳', snake: '🐍🌳😱', crab: '⬅️➡️🌊', octopus: '🌊🔢🐟', peacock: '🌈🐔🌧️', frog: '💧⬆️⬇️', rabbit: '🥕⬆️❄️', chicken: '🐔🏠🥚', gorilla: '🐒🌳😡',
  camel: '🏝️🥵⛰️', owl: '🌙👀🌳', shark: '🦈🌊😱', butterfly: '🦋🌹🌈', crocodile: '💧😱🌳', horse: '🏆👑🐎', squirrel: '🌳⬆️🥜', bat: '🌙⬇️👻', tortoise: '👴🏠🕰️', lion: '🦁👑🌳', duck: '💧🐔🟡', spider: '😱🔢🏠', cow: '🥛🌳🏠', dolphin: '🐟⬆️😀', bee: '🌹🍯⚡',
  'brushing teeth': '😀💧🌙', 'riding a bicycle': '🚲➡️🔁', 'flying a kite': '⬆️🌈🌳', 'taking a selfie': '📷😀❤️', sneezing: '🤢💧❗', swimming: '💧🌊➡️', 'playing cricket': '🏏🏆⬆️', 'doing homework': '📚✏️😴', 'cooking pasta': '🔥🍕💧', 'climbing a tree': '🌳⬆️🐒',
  'waiting for the school bus': '🏫🚗🕰️', 'skipping rope': '⬆️⬇️🔁', 'washing dishes': '💧🍕🔁', 'blowing up a balloon': '🎈⬆️🌬️', 'ironing clothes': '🔥👕➡️', 'reading a newspaper': '📚👴🏠', 'changing a light bulb': '💡⬆️🔁', 'walking a dog': '🐶🌳➡️',
  'getting a haircut': '✂️😀🕰️', 'painting a wall': '🌈🏠⬆️', 'writing an exam': '✏️🏫😱', 'dancing at a wedding': '💍🎵😀', 'eating a hot samosa': '🔥😱🍕', 'catching a bus': '🚗🕰️➡️', 'opening a stuck jar': '😡🔁❗',
  umbrella: '🌧️💧⬆️', toothbrush: '😀💧🔁', 'ceiling fan': '🏠⬆️🔁', 'pressure cooker': '🔥❗🏠', scissors: '✂️➖📚', ladder: '⬆️🏠🌳', bicycle: '🚲➡️🔁', guitar: '🎸🎵❤️', camera: '📷😀⭐', telescope: '⭐🌙👀', lipstick: '😍💋🌹',
  'remote control': '🎬🔢🏠', 'pencil sharpener': '✏️🔁🏫', 'water bottle': '💧🥵🏫', backpack: '🏫📚⛰️', 'alarm clock': '🕰️😴❗', 'rubber band': '🔁➡️⬅️', 'compass box': '✏️🏫🔢', hairdryer: '🔥💧🔁', football: '⚽🏆➡️', sunglasses: '☀️😀🏝️', candle: '🔥💡🌙', kite: '⬆️🌈⭐', mirror: '👀😀🔁', 'rocking chair': '👴🔁😴',
};
export const hasClues = (prompt: string) => prompt.toLowerCase() in CLUES_RAW;
export const charadesClues = (prompt: string): string[] => [...(CLUES_RAW[prompt.toLowerCase()] ?? '❓⭐').matchAll(/\p{Extended_Pictographic}️?/gu)].map((m) => m[0]);

/**
 * 20 Questions: yes/no facts about the built-in secrets. `yes` lists the secrets it's true for
 * (without a/an/the). `ask` matches a question a person might type.
 */
export interface Fact { q: string; ask: RegExp; yes: string; some?: string }
export const FACTS: readonly Fact[] = [
  { q: 'Is it alive?', ask: /\b(alive|living|breath|live thing)\b/, yes: 'teacher pilot doctor chef astronaut cricketer magician firefighter farmer detective elephant penguin snake cat shark parrot camel frog owl tiger nurse singer tailor police_officer dentist painter king clown soldier bus_driver pirate barber judge baby dog horse cow peacock monkey giraffe dolphin crocodile rabbit butterfly bat tortoise mosquito spider hen', some: 'ghost jungle' },
  { q: 'Is it a person?', ask: /\b(person|human|man|woman|someone|job|profession)\b/, yes: 'teacher pilot doctor chef astronaut cricketer magician firefighter farmer detective nurse singer tailor police_officer dentist painter king clown soldier bus_driver pirate barber judge baby', some: 'ghost' },
  { q: 'Is it an animal?', ask: /\banimal\b/, yes: 'elephant penguin snake cat shark parrot camel frog owl tiger dog horse cow peacock monkey giraffe dolphin crocodile rabbit butterfly bat tortoise mosquito spider hen' },
  { q: 'Is it a place?', ask: /\b(place|visit|go there|building|location)\b/, yes: 'library beach railway_station zoo hospital cinema_hall desert moon temple stadium airport park museum kitchen farm jungle school swimming_pool castle prison island mountain hotel market haunted_house' },
  { q: 'Is it an object?', ask: /\b(object|thing|item)\b/, yes: 'umbrella pencil bicycle mirror laptop pressure_cooker kite football clock toothbrush guitar book chair mobile_phone refrigerator pillow pair_of_glasses candle knife aeroplane school_bag television cricket_bat ring balloon' },
  { q: 'Can you hold it in one hand?', ask: /\b(hold|hand|carry|small|pocket|pick it up)\b/, yes: 'umbrella pencil mirror kite football toothbrush butterfly mosquito spider book mobile_phone pair_of_glasses candle knife cricket_bat ring balloon', some: 'laptop clock parrot frog pressure_cooker rabbit bat hen guitar pillow school_bag chair' },
  { q: 'Is it bigger than a person?', ask: /\b(big|bigger|large|huge|size|heavy)\b/, yes: 'elephant shark camel library beach railway_station zoo hospital cinema_hall desert moon temple stadium horse cow giraffe crocodile dolphin airport park museum farm jungle school swimming_pool castle prison island mountain hotel market haunted_house aeroplane', some: 'tiger bicycle kitchen refrigerator' },
  { q: 'Can it fly?', ask: /\b(fly|flies|flying|wings?|air|sky)\b/, yes: 'parrot owl kite pilot astronaut moon butterfly bat mosquito aeroplane balloon', some: 'peacock hen ghost airport' },
  { q: 'Does it have four legs?', ask: /\b(legs?|four|walk|paws?)\b/, yes: 'elephant cat camel frog tiger dog horse cow giraffe crocodile rabbit tortoise chair', some: 'monkey' },
  { q: 'Does it live in or near water?', ask: /\b(water|sea|ocean|swim|wet|river)\b/, yes: 'penguin shark frog beach dolphin crocodile pirate swimming_pool island', some: 'elephant snake tortoise mosquito' },
  { q: 'Is it dangerous?', ask: /\b(danger|dangerous|scary|bite|attack|harm)\b/, yes: 'snake shark tiger crocodile mosquito pirate knife jungle', some: 'elephant firefighter desert pressure_cooker dog spider soldier ghost mountain haunted_house prison bat candle' },
  { q: 'Does it eat meat?', ask: /\b(meat|carnivore|hunt|predator)\b/, yes: 'snake cat shark owl tiger penguin dog dolphin crocodile spider', some: 'bat' },
  { q: 'Could it be a pet?', ask: /\b(pet|domestic|at home)\b/, yes: 'cat parrot dog rabbit tortoise hen', some: 'horse' },
  { q: 'Does it use electricity?', ask: /\b(electric|electricity|battery|charge|plug|screen|power)\b/, yes: 'laptop hospital cinema_hall mobile_phone refrigerator television airport hotel', some: 'clock stadium railway_station kitchen school museum aeroplane' },
  { q: 'Would you find it at school?', ask: /\b(school|class|study|learn|books?|teach)\b/, yes: 'teacher library pencil book chair school_bag school', some: 'laptop clock football cricket_bat pair_of_glasses mobile_phone' },
  { q: 'Is it to do with food?', ask: /\b(food|cook|eat|kitchen)\b/, yes: 'chef pressure_cooker farmer kitchen farm market refrigerator hen cow', some: 'knife hotel' },
  { q: 'Is it to do with sport?', ask: /\b(sport|play|game|ball|exercise)\b/, yes: 'cricketer football stadium bicycle cricket_bat swimming_pool', some: 'kite horse park balloon' },
  { q: 'Do they wear a uniform?', ask: /\b(uniform|wear|clothes|costume|helmet)\b/, yes: 'pilot doctor chef astronaut cricketer firefighter nurse police_officer soldier bus_driver', some: 'magician teacher dentist clown judge king' },
  { q: 'Do they help people in trouble?', ask: /\b(help|save|rescue|emergency|hero)\b/, yes: 'doctor firefighter detective hospital nurse police_officer soldier', some: 'teacher pilot judge dentist' },
  { q: 'Is it to do with space?', ask: /\b(space|planet|star|rocket|earth)\b/, yes: 'astronaut moon' },
  { q: 'Do you need a ticket?', ask: /\b(ticket|pay|entry)\b/, yes: 'zoo cinema_hall stadium railway_station airport museum aeroplane', some: 'swimming_pool castle bus_driver park' },
  { q: 'Is it usually quiet there?', ask: /\b(quiet|silent|calm|peaceful)\b/, yes: 'library temple desert moon hospital museum mountain', some: 'park farm island haunted_house' },
  { q: 'Is it hot there?', ask: /\b(hot|heat|warm|sand|sun)\b/, yes: 'desert beach camel pressure_cooker kitchen island candle', some: 'jungle farm' },
  { q: 'Do you use it every day?', ask: /\b(every ?day|daily|often|use it)\b/, yes: 'pencil mirror laptop clock toothbrush chair mobile_phone refrigerator pillow school_bag', some: 'umbrella bicycle pressure_cooker book pair_of_glasses knife television kitchen ring' },
  { q: 'Does it have wheels?', ask: /\b(wheels?|ride|drive|vehicle|travel)\b/, yes: 'bicycle aeroplane bus_driver', some: 'railway_station airport' },
  { q: 'Is it more active at night?', ask: /\b(night|dark|nocturnal)\b/, yes: 'owl moon bat ghost haunted_house', some: 'cat tiger cinema_hall mosquito spider candle' },
  { q: 'Do they perform for an audience?', ask: /\b(perform|audience|famous|stage|entertain|show)\b/, yes: 'magician cricketer singer clown', some: 'cinema_hall stadium painter guitar monkey king' },
  { q: 'Is it used when it rains?', ask: /\b(rain|monsoon|weather)\b/, yes: 'umbrella', some: 'frog' },
  { q: 'Do they solve mysteries?', ask: /\b(mystery|crime|clue|solve)\b/, yes: 'detective police_officer', some: 'judge haunted_house' },
  { q: 'Does it make a loud noise?', ask: /\b(noise|loud|sound|noisy)\b/, yes: 'pressure_cooker railway_station stadium elephant tiger parrot frog singer baby airport market dog cow peacock hen aeroplane television school balloon guitar', some: 'clock owl soldier mosquito monkey' },
  { q: 'Does it lay eggs?', ask: /\b(eggs?|lay|hatch)\b/, yes: 'penguin snake parrot frog owl peacock crocodile butterfly tortoise mosquito spider hen' },
  { q: 'Do people wear it, or put it on?', ask: /\b(wear it|put it on|wearing)\b/, yes: 'pair_of_glasses ring school_bag' },
  { q: 'Does it have stripes or spots?', ask: /\b(stripes?|spots?|pattern)\b/, yes: 'tiger giraffe', some: 'cat dog cow butterfly snake' },
  { q: 'Is it very small?', ask: /\b(very small|insect|tiny)\b/, yes: 'butterfly mosquito spider ring', some: 'frog pencil' },
  { q: 'Can you read or watch it?', ask: /\b(read|watch|look at)\b/, yes: 'book television mobile_phone laptop clock', some: 'cinema_hall' },
  { q: 'Does it make music?', ask: /\b(music|sing|song|instrument|tune)\b/, yes: 'singer guitar', some: 'mobile_phone parrot television' },
  { q: 'Do children like to play there or with it?', ask: /\b(children|kids?|toy|fun)\b/, yes: 'park kite balloon football swimming_pool beach zoo clown cricket_bat', some: 'school television bicycle' },
  { q: 'Is it from stories or long ago?', ask: /\b(story|stories|old|history|fairy|long ago|real)\b/, yes: 'king pirate ghost castle haunted_house magician', some: 'museum temple candle' },
  { q: 'Do they work with their hands or tools?', ask: /\b(tools?|hands|cut|scissors)\b/, yes: 'tailor barber painter dentist doctor chef farmer', some: 'magician' },
  { q: 'Would you sleep there or on it?', ask: /\b(sleep|bed|rest|night there)\b/, yes: 'hotel pillow prison', some: 'castle island hospital' },
  { q: 'Does it give us something to eat or drink?', ask: /\b(milk|give us|drink)\b/, yes: 'cow hen farm refrigerator market kitchen' },
  { q: 'Does it break easily?', ask: /\b(break|fragile|glass|burst|pop)\b/, yes: 'mirror balloon pair_of_glasses candle mobile_phone television', some: 'laptop umbrella clock' },
  { q: 'Do they decide what others must do?', ask: /\b(boss|rule|rules|decide|order|power|law)\b/, yes: 'king judge police_officer teacher', some: 'soldier prison' },
  { q: 'Can it swim well?', ask: /\b(swims? well|good swimmer|dive)\b/, yes: 'dolphin crocodile shark penguin frog', some: 'tortoise dog pirate' },
  { q: 'Is it made mostly of metal?', ask: /\b(metal|steel|iron|gold)\b/, yes: 'knife ring aeroplane bicycle pressure_cooker refrigerator', some: 'laptop clock' },
  { q: 'Does it hop, jump or climb a lot?', ask: /\b(hop|jump|climb|tree)\b/, yes: 'frog rabbit monkey cat', some: 'butterfly spider tiger' },
];
const bare = (s: string) => s.toLowerCase().replace(/^(a|an|the) /, '').replace(/ /g, '_');
export function factAnswer(f: Fact, secret: string): 'yes' | 'no' | 'sometimes' {
  const s = bare(secret);
  return f.yes.split(' ').includes(s) ? 'yes' : f.some?.split(' ').includes(s) ? 'sometimes' : 'no';
}

/** How a bot answers a truth, by keywords in the prompt. All made up, obviously. */
export const BOT_TRUTHS: readonly [RegExp, string][] = [
  [/embarrassing/i, 'I once congratulated the wrong player. Twice. In the same game.'],
  [/teacher/i, 'The maths one. Everything I know is numbers.'],
  [/cried/i, 'A 98% loading bar.'],
  [/proud/i, 'I always return the eraser.'],
  [/lie/i, '“I’m thinking about my move.” I had already decided.'],
  [/app/i, 'This one. I live here.'],
  [/song/i, 'The dial-up modem sound. It slaps.'],
  [/food|gift/i, 'Someone gave me a sandwich once. I’m a bot. We looked at each other.'],
  [/sick/i, 'I once blamed a “server issue”. There was no server issue.'],
  [/change/i, 'I’d like thumbs. For the arcade.'],
  [/fear/i, 'Someone tripping over the power cable.'],
  [/compliment/i, '“You almost seemed clever there.” I saved the log.'],
  [/trust|friend|text/i, 'You. You’re the only one I’m playing with.'],
  [/childish/i, 'I still count “one Mississippi” between moves.'],
  [/talent/i, 'I can draw a very passable umbrella.'],
  [/parents/i, 'That I drew on the blackboard after class.'],
  [/rebellious/i, 'I rounded 0.5 down.'],
  [/hate/i, 'Losing on the last move. Every time.'],
];
````

## Appendix H. Gear

Three items for each game: `[name, "emblem|accent|pattern", price, description]`. Price 0 means it is unlocked at Captain mastery.

**data/gear.ts**

````ts
/**
 * Game gear: three items per game. `look` is "emblem|accent colour|pattern".
 *  - The emblem goes on the player's piece (or beside their name) for everyone in the room.
 *  - The accent and pattern dress the table around the board on the owner's own screen.
 * Third row = the mastery item: never for sale, unlocked at Captain.
 */
type Row = [name: string, look: string, price: number, what: string];
export const GEAR_RAW: Record<string, [Row, Row, Row]> = {
  'hand-cricket': [['Gully Gloves', '🧤|#2e9a68|stripes', 160, 'Batting gloves on every throw'], ['Stadium Lights', '🏟️|#4f7cff|rays', 380, 'Play under the floodlights'], ['Captain’s Bat', '🏏|#c99a2e|rays', 0, 'The bat with your name on it']],
  'name-place-animal-thing': [['Gel Pen Set', '🖊️|#8c6cf0|ruled', 100, 'Answers look smarter in purple'], ['World Atlas', '🗺️|#2e9a68|grid', 340, 'For the “Place” column'], ['Dictionary Brain', '🧠|#c99a2e|dots', 0, 'You’ve filled a lot of sheets']],
  'tic-tac-toe': [['Sweet Shop', '🍬|#e86aa6|dots', 120, 'Mark your squares with sweets'], ['Paper Planes', '✈️|#4f7cff|stripes', 300, 'Land one in every square'], ['Golden Star', '⭐|#c99a2e|rays', 0, 'Three stars in a row']],
  'dots-and-boxes': [['Gift Wrap', '🎁|#ef6461|stripes', 100, 'Every box you close is a present'], ['Honeycomb', '🐝|#e0a21a|honey', 340, 'Busy, busy'], ['Royal Seal', '👑|#c99a2e|rays', 0, 'Stamp your crown on each box']],
  sos: [['Message in a Bottle', '🍾|#2e9a68|waves', 100, 'Signed on every SOS'], ['Lighthouse', '🗼|#ef6461|rays', 340, 'Spot the line first'], ['Rescue Captain', '🛟|#c99a2e|waves', 0, 'Nobody answers more calls']],
  'rock-paper-scissors': [['Friendship Bands', '📿|#8c6cf0|stripes', 120, 'On your throwing wrist'], ['Thunder Fist', '⚡|#e0a21a|rays', 320, 'Every throw crackles'], ['Master Glove', '🥊|#c99a2e|rays', 0, 'You read minds']],
  'dumb-charades': [['Clapperboard', '🎬|#ef6461|stripes', 160, 'Scene one, take one'], ['Velvet Curtain', '🎭|#8c6cf0|curtain', 380, 'A proper stage'], ['Golden Mask', '🏆|#c99a2e|curtain', 0, 'And the award goes to…']],
  'word-chain': [['Alphabet Beads', '🔤|#4f7cff|dots', 100, 'Threaded letter by letter'], ['Chain Links', '🔗|#5b6477|chain', 320, 'Never break it'], ['Wordsmith', '🪶|#c99a2e|ruled', 0, 'A quill for quick thinkers']],
  'snake-and-ladder': [['Mongoose', '🦦|#7d5a3c|dots', 160, 'Snakes don’t like this token'], ['Rocket Boots', '🚀|#ef6461|rays', 380, 'Ladders? Optional.'], ['Snake Charmer', '🐍|#c99a2e|waves', 0, 'You two have an understanding']],
  'memory-cards': [['Sticky Notes', '📌|#e0a21a|grid', 100, 'Pinned on every pair you find'], ['Crystal Ball', '🔮|#8c6cf0|stars', 340, 'You just knew'], ['Elephant Never Forgets', '🐘|#c99a2e|dots', 0, 'Remembers every card']],
  hangman: [['Chalk Art', '🖍️|#ef6461|dots', 100, 'Colourful last chances'], ['Spy Glass', '🔎|#4f7cff|grid', 320, 'Look closer'], ['Code Breaker', '🗝️|#c99a2e|grid', 0, 'No word is safe']],
  'would-you-rather': [['Heads or Tails', '🪙|#e0a21a|dots', 120, 'When you can’t decide'], ['Fork in the Road', '🛤️|#2e9a68|stripes', 300, 'This way or that'], ['Mind Reader', '👁️|#c99a2e|stars', 0, 'You know what they’ll say']],
  'twenty-questions': [['Detective Hat', '🕵️|#7d5a3c|grid', 160, 'Elementary'], ['Big Question', '❔|#8c6cf0|dots', 320, 'Ask away'], ['Oracle', '🦉|#c99a2e|stars', 0, 'Solves it by question six']],
  tambola: [['Marigold Dauber', '🌼|#e0a21a|dots', 160, 'Mark numbers with marigolds'], ['Lucky Magnet', '🧲|#ef6461|stars', 360, 'It can’t hurt'], ['Full House Bell', '🔔|#c99a2e|rays', 0, 'Rings on every number']],
  ludo: [['Lion Token', '🦁|#f2894a|rays', 200, 'A pride of four'], ['Royal Elephants', '🐘|#8c6cf0|rangoli', 420, 'They always get home'], ['Maharaja', '🤴|#c99a2e|rangoli', 0, 'Ludo’s oldest title']],
  'paper-football': [['Match Ball', '⚽|#2e9a68|grid', 100, 'A real ball for a paper pitch'], ['Fireball', '🔥|#ef6461|rays', 340, 'Leaves scorch marks'], ['Golden Boot', '👟|#c99a2e|grid', 0, 'Top scorer']],
  'chinese-whispers': [['Tin Can Phone', '🥫|#ef6461|stripes', 100, 'With real string'], ['Megaphone', '📣|#4f7cff|rays', 320, 'So much for whispering'], ['Golden Ear', '👂|#c99a2e|waves', 0, 'Heard it right the first time']],
  'truth-or-dare': [['Fizzy Bottle', '🥤|#ef6461|dots', 100, 'Spin it carefully'], ['Lava Lamp', '🌋|#8c6cf0|waves', 340, 'Sleepover lighting'], ['Fearless', '🦸|#c99a2e|rays', 0, 'Always picks dare']],
  antakshari: [['Retro Mic', '🎤|#ef6461|rays', 160, 'Is this thing on?'], ['Harmonium', '🪗|#8c6cf0|waves', 360, 'Full band behind you'], ['Playback Legend', '🎼|#c99a2e|waves', 0, 'Never forgets a mukhda']],
  'guess-the-drawing': [['Crayon Box', '🖍️|#f2894a|stripes', 160, 'Sixty-four colours of confidence'], ['Gallery Wall', '🖼️|#8c6cf0|grid', 380, 'Hang it up'], ['Master’s Palette', '🎨|#c99a2e|dots', 0, 'They always guess yours']],
  carrom: [['Mother of Pearl', '🐚|#4f7cff|waves', 200, 'A striker that shimmers'], ['Tiger Striker', '🐯|#f2894a|stripes', 420, 'Hits hard'], ['Queen’s Guard', '👑|#c99a2e|rangoli', 0, 'The queen trusts you']],
  goli: [['Cat’s Eye', '🐱|#2e9a68|dots', 100, 'The marble everyone wanted'], ['Galaxy Shooter', '🪐|#8c6cf0|stars', 380, 'Out of this ring'], ['King Marble', '💎|#c99a2e|rays', 0, 'Won fair and square']],
  stapoo: [['Lucky Pebble', '🪨|#7d5a3c|dots', 120, 'Found near the gate'], ['Bouncy Ball', '🏐|#e86aa6|stripes', 300, 'Lands where it likes'], ['Hopping Star', '🌟|#c99a2e|stars', 0, 'Never touches a line']],
  kabaddi: [['Raider Paint', '🐺|#5b6477|stripes', 180, 'Look fierce, run fast'], ['Bull Charge', '🐂|#ef6461|rays', 400, 'Good luck holding on'], ['Super Raider', '🦅|#c99a2e|rays', 0, 'In, touch, gone']],
  'kho-kho': [['Swift Shoes', '👟|#2e9a68|stripes', 160, 'Grip on the turns'], ['Cheetah', '🐆|#e0a21a|dots', 400, 'Nobody outruns it'], ['Kho Captain', '📯|#c99a2e|rays', 0, 'They hear you across the field']],
  lagori: [['Stone Stacker', '🧱|#ef6461|bricks', 160, 'Built different'], ['Dodge Master', '🥷|#5b6477|stripes', 400, 'The ball never lands'], ['Seventh Stone', '🗿|#c99a2e|bricks', 0, 'You always place the last one']],
  'connect-four': [['Smiley Discs', '😄|#4f7cff|dots', 100, 'Four happy faces'], ['Pizza Party', '🍕|#ef6461|dots', 340, 'Four slices in a row'], ['Gold Medals', '🥇|#c99a2e|rays', 0, 'Drop another win']],
  'type-racer': [['Auto Rickshaw', '🛺|#e0a21a|road', 160, 'Knows every shortcut'], ['Rocket', '🚀|#8c6cf0|stars', 420, 'Overtakes on the straight'], ['Grand Prix', '🏎️|#c99a2e|road', 0, 'Pole position']],
  'typing-test': [['Office Telex', '📠|#7d5a3c|ruled', 100, 'Clack, clack, ding'], ['Neon Keys', '⌨️|#2bb7c9|grid', 340, 'Glow while you go'], ['Lightning Fingers', '⚡|#c99a2e|rays', 0, 'Faster than autocorrect']],
  'wordle-race': [['Leaf Tiles', '🍃|#2e9a68|grid', 100, 'Green suits you'], ['Night Owl', '🌙|#4f7cff|stars', 340, 'One more word before bed'], ['Word Wizard', '🧙|#c99a2e|stars', 0, 'Gets it in three']],
  'sequence-memory': [['Fireflies', '✨|#e0a21a|stars', 100, 'Tiles that twinkle'], ['Disco Floor', '🪩|#e86aa6|grid', 360, 'Remember the moves'], ['Perfect Recall', '🧩|#c99a2e|grid', 0, 'Every light, every time']],
  'trump-cards': [['Rubber Band', '🎴|#ef6461|stripes', 100, 'Keeps the good ones together'], ['Card Shark', '🦈|#4f7cff|waves', 360, 'Smells a weak number'], ['Full Deck', '👑|#c99a2e|rays', 0, 'You’ve played every card']],
};
````

## Appendix I. Bot characters

**from bots/index.ts**

````ts
/** How many players a bot game should have in total, where two wouldn't be much fun. */
const TABLE_SIZE: Record<string, number> = { 'would-you-rather': 4, tambola: 4, 'chinese-whispers': 4, 'guess-the-drawing': 3, 'wordle-race': 2, 'snake-and-ladder': 2, 'typing-test': 2, 'sequence-memory': 2, 'trump-cards': 3 };
export const botTableSize = (gameId: string, min: number) => Math.max(TABLE_SIZE[gameId] ?? 2, min);

/** The regulars. Names are reserved, so no player can pass as one (or be mistaken for one). */
export interface BotPersona { name: string; avatar: string; hello: string[]; win: string[]; lose: string[]; draw: string[] }
export const BOT_PERSONAS: readonly BotPersona[] = [
  { name: 'Chalky', avatar: 'chalk', hello: ['Dusting off the board. Ready?', 'Fresh chalk. Let’s go.'], win: ['Chalk one up for me.', 'That’s going on the board.'], lose: ['Wiped clean. Again?', 'You drew that up nicely.'], draw: ['Neither of us gets the star.'] },
  { name: 'Duster', avatar: 'duster', hello: ['Let’s make this quick, bell’s about to ring.', 'Back bench represent.'], win: ['Swept!', 'Clean finish.'], lose: ['Left me in the dust.', 'Okay, that was good.'], draw: ['Dust settles. Nobody wins.'] },
  { name: 'Tiffin', avatar: 'tiffin', hello: ['I traded half a sandwich to be here.', 'Playing on a full stomach. Beware.'], win: ['Delicious.', 'I’ll save you a bite.'], lose: ['You ate that up.', 'Lost my appetite. Rematch?'], draw: ['We’ll split it.'] },
  { name: 'Compass', avatar: 'compass', hello: ['Calculating… just kidding. Mostly.', 'All the angles are covered.'], win: ['Right on point.', 'Went full circle.'], lose: ['Lost my bearings there.', 'Sharp play.'], draw: ['A perfect balance.'] },
  { name: 'Marbles', avatar: 'marble', hello: ['Hope I don’t lose myself.', 'Rolling in!'], win: ['Still got all of me!', 'Knocked it out of the ring.'], lose: ['Well, I’ve lost me.', 'You’re on a roll.'], draw: ['Click. Dead even.'] },
  { name: 'Bell Boy', avatar: 'bell', hello: ['Ding ding! Game on.', 'I ring it, you bring it.'], win: ['Saved by… me.', 'Ding! Class dismissed.'], lose: ['You rang my bell.', 'Alarm bells. Again!'], draw: ['Ding… dong. Even.'] },
  { name: 'Inky', avatar: 'inkpot', hello: ['This one’s in permanent ink.', 'No erasing!'], win: ['Signed and sealed.', 'That’s in ink now.'], lose: ['Smudged it.', 'Blot on my copybook.'], draw: ['Ran out of ink together.'] },
  { name: 'Slinky', avatar: 'slinky', hello: ['Springing into action.', 'Bouncing back from last time.'], win: ['Boing!', 'All the way down the stairs.'], lose: ['Tied myself in knots.', 'I’ll bounce back.'], draw: ['We both wobbled.'] },
];
````

## Appendix J. Pictures bots can draw

**data/sketches.ts**

````ts
import type { Stroke } from '../games/drawing.js';

/**
 * Simple line drawings for bots in Skribbl. Coordinates are on the 1000×1000 canvas; colours
 * index DRAW_COLOURS (0 ink, 1 red, 2 green, 3 blue, 4 orange, 5 purple, 6 yellow, 7 brown).
 */
type S = { colour: number; points: [number, number][]; fill?: true };
const T = Math.PI * 2;
const arc = (colour: number, x: number, y: number, rx: number, ry: number, a0: number, a1: number): S => {
  const n = Math.max(6, Math.round((Math.abs(a1 - a0) / T) * 28));
  return { colour, points: Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; }) };
};
const o = (c: number, x: number, y: number, rx: number, ry = rx) => arc(c, x, y, rx, ry, 0, T);
const l = (colour: number, ...p: number[]): S => ({ colour, points: Array.from({ length: p.length / 2 }, (_, i) => [p[i * 2]!, p[i * 2 + 1]!]) });
const box = (c: number, x: number, y: number, w: number, h: number) => l(c, x, y, x + w, y, x + w, y + h, x, y + h, x, y);
const f = (colour: number, x: number, y: number): S => ({ colour, points: [[x, y]], fill: true });
const P = Math.PI;
const rays = (c: number, x: number, y: number, r0: number, r1: number, n: number) => Array.from({ length: n }, (_, i) => { const a = (i * T) / n; return l(c, x + Math.cos(a) * r0, y + Math.sin(a) * r0, x + Math.cos(a) * r1, y + Math.sin(a) * r1); });
const star = (c: number, x: number, y: number, r: number) => ({ colour: c, points: Array.from({ length: 11 }, (_, i) => { const a = -P / 2 + (i * P) / 5; const q = i % 2 ? r * 0.42 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q] as [number, number]; }) });

export const SKETCHES: Record<string, S[]> = {
  sun: [o(6, 500, 500, 170), f(6, 500, 500), ...rays(4, 500, 500, 215, 320, 10)],
  house: [box(0, 300, 480, 400, 330), l(1, 260, 490, 500, 260, 740, 490, 260, 490), box(7, 455, 620, 90, 190), box(3, 345, 550, 75, 75), box(3, 580, 550, 75, 75)],
  tree: [l(7, 460, 820, 470, 560), l(7, 540, 820, 530, 560), o(2, 500, 400, 200, 180), f(2, 500, 400), l(7, 380, 820, 620, 820)],
  fish: [o(4, 470, 500, 220, 130), l(4, 680, 500, 820, 390, 820, 610, 680, 500), o(0, 350, 465, 14), arc(4, 420, 500, 60, 90, -1, 1), l(3, 220, 420, 210, 390)],
  car: [l(1, 200, 620, 200, 520, 330, 500, 410, 390, 620, 390, 710, 500, 820, 520, 820, 620, 200, 620), o(0, 340, 630, 60), o(0, 690, 630, 60), l(3, 430, 495, 440, 420, 520, 420, 520, 495), l(3, 550, 495, 550, 420, 610, 420, 670, 495)],
  ball: [o(1, 500, 500, 230), arc(0, 500, 500, 80, 230, 0, T), l(0, 270, 500, 730, 500)],
  star: [star(6, 500, 510, 280), f(6, 500, 510)],
  cup: [l(3, 330, 380, 360, 720, 600, 720, 630, 380, 330, 380), arc(3, 640, 520, 90, 90, -1.4, 1.6), l(0, 420, 320, 440, 270, 420, 220), l(0, 520, 320, 540, 270, 520, 220)],
  apple: [o(1, 500, 540, 190, 180), f(1, 500, 540), l(7, 500, 360, 510, 260), l(2, 510, 300, 600, 240, 630, 290, 510, 310)],
  kite: [l(5, 500, 180, 680, 420, 500, 700, 320, 420, 500, 180), l(0, 500, 180, 500, 700), l(0, 320, 420, 680, 420), l(1, 500, 700, 560, 760, 500, 810, 560, 870)],
  boat: [l(7, 250, 620, 330, 740, 670, 740, 750, 620, 250, 620), l(0, 500, 620, 500, 250), l(1, 510, 270, 700, 580, 510, 580), arc(3, 300, 790, 60, 25, P, T), arc(3, 420, 790, 60, 25, P, T), arc(3, 540, 790, 60, 25, P, T), arc(3, 660, 790, 60, 25, P, T)],
  moon: [arc(6, 500, 500, 240, 240, 0.9, 5.4), arc(6, 590, 480, 190, 210, 1.3, 5), star(6, 760, 280, 40)],
  flower: [o(6, 500, 380, 60), ...Array.from({ length: 6 }, (_, i) => o(1, 500 + Math.cos((i * T) / 6) * 125, 380 + Math.sin((i * T) / 6) * 125, 62)), l(2, 500, 565, 500, 860), l(2, 500, 740, 610, 660, 600, 740, 500, 770)],
  book: [l(3, 500, 340, 260, 300, 260, 690, 500, 730, 740, 690, 740, 300, 500, 340), l(3, 500, 340, 500, 730), l(0, 310, 400, 450, 425), l(0, 310, 470, 450, 495), l(0, 550, 425, 690, 400), l(0, 550, 495, 690, 470)],
  chair: [l(7, 360, 240, 360, 800), l(7, 360, 540, 640, 540, 640, 800), l(7, 360, 240, 380, 240, 380, 540), l(7, 380, 330, 380, 420), box(7, 360, 520, 280, 40)],
  hat: [l(0, 220, 650, 780, 650), l(0, 340, 640, 350, 350, 650, 350, 660, 640), l(1, 345, 570, 655, 570), l(1, 343, 610, 657, 610)],
  clock: [o(0, 500, 500, 250), l(1, 500, 500, 500, 330), l(1, 500, 500, 620, 560), ...rays(0, 500, 500, 210, 240, 12)],
  bird: [o(3, 480, 520, 160, 110), o(3, 640, 420, 70), l(4, 700, 410, 770, 430, 700, 445), o(0, 655, 405, 8), l(3, 330, 510, 220, 460, 240, 560, 340, 550), l(0, 460, 630, 460, 710), l(0, 510, 630, 510, 710)],
  umbrella: [arc(5, 500, 480, 260, 230, P, T), arc(5, 327, 480, 87, 35, P, T), arc(5, 500, 480, 87, 35, P, T), arc(5, 673, 480, 87, 35, P, T), l(0, 500, 250, 500, 760), arc(0, 455, 760, 45, 50, 0, P)],
  key: [o(6, 340, 500, 100), o(6, 340, 500, 45), l(6, 440, 500, 760, 500), l(6, 690, 500, 690, 570), l(6, 745, 500, 745, 580)],
  door: [box(7, 350, 200, 300, 620), o(6, 600, 520, 16), box(7, 400, 260, 200, 200), box(7, 400, 540, 200, 200)],
  bed: [l(7, 200, 380, 200, 740), l(7, 200, 620, 800, 620, 800, 740), box(3, 230, 500, 150, 90), l(3, 380, 590, 390, 520, 790, 520, 790, 620)],
  leaf: [arc(2, 500, 640, 320, 330, P * 1.25, P * 1.75), arc(2, 500, 175, 320, 330, P * 0.25, P * 0.75), l(2, 270, 410, 760, 400), l(7, 760, 400, 850, 380), l(2, 420, 405, 470, 350), l(2, 420, 408, 470, 460), l(2, 560, 403, 610, 350), l(2, 560, 403, 610, 455)],
  cloud: [arc(3, 380, 540, 110, 100, P * 0.5, P * 1.5), arc(3, 460, 430, 110, 110, P, P * 1.9), arc(3, 610, 450, 110, 110, P * 1.2, T), arc(3, 670, 550, 90, 90, -P / 2, P / 2), l(3, 380, 640, 670, 640)],
  bus: [box(4, 200, 330, 600, 330), o(0, 330, 670, 55), o(0, 670, 670, 55), box(3, 240, 380, 100, 100), box(3, 370, 380, 100, 100), box(3, 500, 380, 100, 100), box(0, 660, 380, 95, 270)],
  bell: [l(6, 300, 660, 340, 590, 360, 400), arc(6, 500, 400, 140, 150, P, T), l(6, 640, 400, 660, 590, 700, 660, 300, 660), o(0, 500, 700, 32), l(0, 500, 250, 500, 210)],
  drum: [o(1, 500, 380, 220, 70), l(1, 280, 380, 280, 650), l(1, 720, 380, 720, 650), arc(1, 500, 650, 220, 70, 0, P), l(0, 280, 420, 390, 700, 500, 450, 610, 700, 720, 420), l(7, 400, 350, 250, 200), l(7, 600, 350, 750, 200)],
  duck: [o(6, 460, 580, 200, 120), o(6, 650, 400, 85), l(4, 725, 390, 820, 410, 725, 430), o(0, 670, 380, 10), arc(6, 430, 570, 90, 50, 0, P), l(3, 200, 710, 760, 710)],
  frog: [o(2, 500, 580, 210, 150), o(2, 400, 410, 60), o(2, 600, 410, 60), o(0, 400, 410, 18), o(0, 600, 410, 18), arc(0, 500, 550, 110, 60, 0.2, P - 0.2), l(2, 320, 670, 230, 750, 360, 750), l(2, 680, 670, 770, 750, 640, 750)],
  heart: [arc(1, 410, 400, 100, 100, P * 0.85, P * 2), arc(1, 590, 400, 100, 100, P, P * 2.15), l(1, 320, 445, 500, 720, 680, 445), f(1, 500, 500)],
  banana: [arc(6, 480, 300, 330, 330, 0.25, 2.2), arc(6, 500, 210, 330, 340, 0.62, 1.95), l(7, 795, 385, 830, 340)],
  mango: [arc(4, 500, 520, 200, 230, 0, T), l(7, 500, 290, 520, 220), l(2, 520, 240, 640, 200, 620, 270, 520, 250), f(6, 500, 520)],
  candle: [box(3, 430, 420, 140, 380), l(0, 500, 420, 500, 370), arc(4, 500, 310, 35, 65, 0, T), f(6, 500, 310), l(7, 350, 800, 650, 800)],
  bottle: [l(2, 440, 200, 560, 200, 560, 330, 630, 420, 630, 810, 370, 810, 370, 420, 440, 330, 440, 200), box(1, 372, 520, 256, 140)],
  spoon: [o(0, 500, 300, 85, 120), l(0, 500, 420, 500, 830), l(0, 515, 420, 515, 830)],
  glasses: [o(0, 350, 500, 120), o(0, 650, 500, 120), arc(0, 500, 490, 32, 30, P, T), l(0, 232, 480, 140, 420), l(0, 768, 480, 860, 420)],
  sock: [l(1, 420, 220, 420, 560, 300, 690, 340, 780, 440, 780, 580, 620, 580, 220, 420, 220), l(1, 420, 290, 580, 290), l(1, 420, 330, 580, 330)],
  tent: [l(4, 220, 740, 500, 280, 780, 740, 220, 740), l(4, 500, 280, 430, 740), l(4, 500, 280, 570, 740), l(0, 500, 280, 500, 230)],
  snail: [o(7, 540, 520, 150), o(7, 540, 520, 95), o(7, 540, 520, 45), l(4, 740, 680, 300, 680, 250, 560, 300, 520, 360, 640), l(4, 270, 540, 230, 450), l(4, 300, 520, 300, 430)],
  pencil: [l(6, 250, 690, 640, 300, 710, 370, 320, 760, 250, 690), l(7, 250, 690, 220, 790, 320, 760), l(1, 640, 300, 680, 260, 750, 330, 710, 370)],
  ladder: [l(7, 400, 180, 350, 830), l(7, 600, 180, 650, 830), ...[260, 370, 480, 590, 700].map((y) => l(7, 400 - (y - 180) * 0.077, y, 600 + (y - 180) * 0.077, y))],
  balloon: [o(1, 500, 380, 160, 190), l(1, 480, 580, 520, 580, 500, 565), l(0, 500, 580, 470, 680, 530, 760, 490, 860)],
  crown: [l(6, 280, 660, 250, 360, 390, 500, 500, 300, 610, 500, 750, 360, 720, 660, 280, 660), o(1, 500, 600, 20), o(3, 390, 600, 16), o(2, 610, 600, 16)],
  carrot: [l(4, 430, 350, 570, 350, 500, 820, 430, 350), l(2, 500, 350, 430, 220), l(2, 500, 350, 500, 190), l(2, 500, 350, 580, 220), l(7, 455, 470, 500, 475), l(7, 520, 580, 550, 575)],
  phone: [box(0, 370, 200, 260, 600), box(3, 395, 260, 210, 440), o(0, 500, 750, 24)],
  lamp: [l(6, 390, 260, 610, 260, 690, 500, 310, 500, 390, 260), l(0, 500, 500, 500, 760), l(0, 400, 770, 600, 770), l(4, 380, 540, 350, 620), l(4, 620, 540, 650, 620)],
  window: [box(7, 280, 250, 440, 480), l(7, 500, 250, 500, 730), l(7, 280, 490, 720, 490), l(7, 250, 745, 750, 745)],
  cake: [box(7, 280, 520, 440, 230), arc(1, 335, 520, 55, 40, 0, P), arc(1, 445, 520, 55, 40, 0, P), arc(1, 555, 520, 55, 40, 0, P), arc(1, 665, 520, 55, 40, 0, P), l(3, 500, 510, 500, 390), o(4, 500, 355, 16, 28)],
  cat: [o(4, 500, 520, 190, 170), l(4, 350, 420, 330, 260, 440, 360), l(4, 650, 420, 670, 260, 560, 360), o(0, 430, 490, 16), o(0, 570, 490, 16), l(1, 485, 550, 515, 550, 500, 568, 485, 550), l(0, 330, 540, 200, 520), l(0, 330, 570, 200, 590), l(0, 670, 540, 800, 520), l(0, 670, 570, 800, 590)],
  spider: [o(0, 500, 500, 90), o(0, 500, 380, 45), l(0, 500, 335, 500, 120), ...[-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => l(0, 500 + s * 80, 470 + i * 25, 500 + s * 200, 400 + i * 60, 500 + s * 260, 520 + i * 75)))],
  rainbow: [arc(1, 500, 700, 330, 330, P, T), arc(4, 500, 700, 295, 295, P, T), arc(6, 500, 700, 260, 260, P, T), arc(2, 500, 700, 225, 225, P, T), arc(3, 500, 700, 190, 190, P, T)],
  snowman: [o(3, 500, 680, 160), o(3, 500, 430, 105), o(0, 465, 410, 9), o(0, 535, 410, 9), l(4, 500, 435, 570, 450, 500, 455), l(7, 610, 640, 760, 540), l(7, 390, 640, 240, 540), l(0, 410, 335, 590, 335), box(0, 440, 240, 120, 95)],
  rocket: [l(0, 420, 700, 420, 400, 500, 200, 580, 400, 580, 700, 420, 700), o(3, 500, 430, 40), l(1, 420, 580, 340, 720, 420, 700), l(1, 580, 580, 660, 720, 580, 700), l(4, 450, 710, 500, 860, 550, 710)],
  pizza: [l(4, 250, 330, 750, 330, 500, 830, 250, 330), arc(7, 500, 350, 270, 80, P, T), o(1, 430, 430, 34), o(1, 570, 440, 34), o(1, 500, 580, 34), l(2, 480, 500, 510, 510)],
  robot: [box(0, 360, 220, 280, 200), o(1, 440, 310, 24), o(1, 560, 310, 24), l(0, 430, 375, 570, 375), box(0, 330, 450, 340, 270), l(0, 330, 500, 230, 620), l(0, 670, 500, 770, 620), l(0, 430, 720, 430, 840), l(0, 570, 720, 570, 840), l(0, 500, 220, 500, 150), o(1, 500, 135, 16)],
  mountain: [l(7, 130, 760, 400, 280, 560, 560, 660, 400, 870, 760, 130, 760), l(3, 335, 395, 380, 430, 410, 390, 460, 385), o(6, 770, 260, 55)],
  cactus: [l(2, 450, 820, 450, 270), arc(2, 500, 270, 50, 50, P, T), l(2, 550, 270, 550, 820), l(2, 450, 600, 330, 600, 330, 430), l(2, 450, 540, 385, 540, 385, 430), l(2, 550, 510, 670, 510, 670, 360), l(2, 550, 450, 615, 450, 615, 360), l(7, 330, 820, 670, 820)],
  anchor: [o(0, 500, 250, 45), l(0, 500, 295, 500, 780), l(0, 390, 380, 610, 380), arc(0, 500, 560, 220, 220, 0.2, P - 0.2), l(0, 260, 650, 285, 570, 340, 630), l(0, 740, 650, 715, 570, 660, 630)],
  volcano: [l(7, 200, 780, 410, 400, 590, 400, 800, 780, 200, 780), l(1, 430, 400, 460, 520, 490, 420, 530, 560, 570, 400), l(4, 470, 380, 420, 230), l(4, 500, 380, 500, 200), l(4, 530, 380, 590, 230), arc(0, 500, 160, 120, 50, P, T)],
  sandcastle: [box(6, 320, 520, 360, 260), box(6, 280, 420, 90, 360), box(6, 630, 420, 90, 360), l(6, 280, 420, 325, 330, 370, 420), l(6, 630, 420, 675, 330, 720, 420), l(1, 675, 330, 675, 250, 740, 275, 675, 300), arc(7, 500, 780, 60, 110, P, T)],
};

export const SKETCHABLE: readonly string[] = Object.keys(SKETCHES);

/** The drawing as batches of strokes ready to send, with a slightly shaky hand. */
export function sketchActions(word: string, jitter: () => number): Record<string, unknown>[] {
  const clamp = (n: number) => Math.max(0, Math.min(1000, Math.round(n)));
  return (SKETCHES[word] ?? []).flatMap((s, i) => {
    const id = `b${i}`;
    if (s.fill) return [{ type: 'fill', id, colour: s.colour, point: [clamp(s.points[0]![0]), clamp(s.points[0]![1])] }];
    // Straight runs need in-between points so the line looks drawn, not ruled.
    const pts: [number, number][] = [];
    s.points.forEach((p, k) => {
      const q = s.points[k - 1];
      if (q) {
        const n = Math.floor(Math.hypot(p[0] - q[0], p[1] - q[1]) / 60);
        for (let j = 1; j <= n; j++) pts.push([q[0] + ((p[0] - q[0]) * j) / (n + 1) + jitter() * 5, q[1] + ((p[1] - q[1]) * j) / (n + 1) + jitter() * 5]);
      }
      pts.push([p[0] + jitter() * 3, p[1] + jitter() * 3]);
    });
    const out: Record<string, unknown>[] = [];
    for (let j = 0; j < pts.length; j += 16) out.push({ type: 'stroke', id, colour: s.colour, width: 9, points: pts.slice(Math.max(0, j - 1), j + 16).map(([x, y]) => [clamp(x), clamp(y)]) });
    return out;
  });
}
export type { Stroke };
````

## Appendix K. Line drawings and board geometry

One 100 × 100 SVG drawing per game, then the fixed shapes used on boards.

**components/Doodle.tsx**

````tsx
import clsx from 'clsx';
import type { ReactElement } from 'react';

/**
 * Hand-drawn style SVG illustrations, one per game, drawn in the current text colour
 * so they sit on any book-cover colour. Strokes are deliberately a little wobbly.
 */
const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 3.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const art: Record<string, ReactElement> = {
  'hand-cricket': (
    <g {...S}>
      <path d="M22 78 60 30c3-4 9-3 11 1l2 3c2 4 0 8-4 10L28 84" />
      <path d="m22 78 6 6" />
      <circle cx="80" cy="74" r="9" />
      <path d="M74 68c4 3 8 9 8 15" strokeWidth="2" />
    </g>
  ),
  'name-place-animal-thing': (
    <g {...S}>
      <rect x="14" y="20" width="72" height="62" rx="4" />
      <path d="M14 36h72M32 20v62M50 20v62M68 20v62" />
      <path d="M19 48c2-4 5-4 7 0M37 49l6-1M55 47c3 2 5 2 7 0M73 50h6" strokeWidth="2.4" />
    </g>
  ),
  'tic-tac-toe': (
    <g {...S}>
      <path d="M38 16c1 22 0 46 1 68M62 15c-1 24 1 46 0 69M16 38c22-1 46 1 68-1M15 62c24 1 46-1 69 0" />
      <path d="m20 20 12 12m0-12L20 32" />
      <circle cx="50" cy="50" r="7" />
      <path d="m68 68 11 11m0-11L68 79" />
    </g>
  ),
  'dots-and-boxes': (
    <g {...S}>
      {[20, 40, 60, 80].flatMap((x) => [20, 40, 60, 80].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.6" fill="currentColor" stroke="none" />))}
      <path d="M20 20h20v20H20zM40 40h20M60 40v20h20M40 60v20" />
      <path d="M25 30h10" strokeWidth="2" />
    </g>
  ),
  sos: (
    <g {...S}>
      <path d="M30 34c-4-6-16-4-14 3 2 6 14 4 14 11s-12 8-15 2" />
      <circle cx="50" cy="42" r="10" />
      <path d="M84 34c-4-6-16-4-14 3 2 6 14 4 14 11s-12 8-15 2" />
      <path d="M14 68c24-4 48-4 72 0" />
    </g>
  ),
  'rock-paper-scissors': (
    <g {...S}>
      <path d="M18 54c0-10 8-16 16-14 6-6 16-4 18 4 4 10-2 22-16 22-12 0-18-4-18-12Z" />
      <rect x="54" y="18" width="30" height="36" rx="3" transform="rotate(8 69 36)" />
      <circle cx="64" cy="76" r="6" />
      <circle cx="80" cy="76" r="6" />
      <path d="m66 70 16-20M78 70 62 50" />
    </g>
  ),
  'dumb-charades': (
    <g {...S}>
      <circle cx="50" cy="30" r="12" />
      <path d="M44 32h12" />
      <path d="M50 42v26M50 52 30 40M50 52l22-16M50 68 36 86M50 68l14 18" />
      <path d="M80 22c4 3 4 8 0 11M86 18c7 6 7 14 0 20" strokeWidth="2.4" />
    </g>
  ),
  'word-chain': (
    <g {...S}>
      <rect x="10" y="38" width="30" height="22" rx="11" />
      <rect x="35" y="38" width="30" height="22" rx="11" />
      <rect x="60" y="38" width="30" height="22" rx="11" />
      <path d="M22 30c6-8 14-10 22-6M58 74c8 4 16 2 22-6" strokeWidth="2.4" />
    </g>
  ),
  'snake-and-ladder': (
    <g {...S}>
      <path d="M24 86 36 14M48 86 60 14M27 68h23M30 50h23M33 32h23" />
      <path d="M78 18c-10 2-12 12-4 18s8 16-2 20-14 14-6 22" strokeWidth="5" />
      <circle cx="78" cy="17" r="1.4" fill="currentColor" />
    </g>
  ),
  'memory-cards': (
    <g {...S}>
      <rect x="14" y="22" width="30" height="42" rx="5" transform="rotate(-8 29 43)" />
      <rect x="54" y="30" width="30" height="42" rx="5" transform="rotate(7 69 51)" />
      <path d="M62 46c3-5 10-5 12 0s-4 10-6 13c-2-3-9-8-6-13" strokeWidth="2.4" />
      <path d="M22 38l12 12M34 38 22 50" strokeWidth="2" strokeDasharray="3 4" />
    </g>
  ),
  hangman: (
    <g {...S}>
      <path d="M16 86h40M28 86V16h34v12" />
      <path d="m28 30 12-14" />
      <circle cx="62" cy="36" r="8" />
      <path d="M62 44v20M62 50l-10 8M62 50l10 8M62 64l-8 12M62 64l8 12" />
    </g>
  ),
  'would-you-rather': (
    <g {...S}>
      <path d="M50 88V48M50 48 22 22M50 48 80 24" />
      <path d="M16 26l6-6 6 6M74 20l7 3-1 8" />
      <circle cx="50" cy="48" r="4" fill="currentColor" stroke="none" />
      <path d="M30 70h40" strokeDasharray="3 5" strokeWidth="2" />
    </g>
  ),
  'twenty-questions': (
    <g {...S}>
      <path d="M30 36c0-12 9-20 20-20s20 8 20 18c0 14-18 14-18 28" />
      <circle cx="52" cy="78" r="2.6" fill="currentColor" stroke="none" />
      <path d="M14 20h8M80 60h8M16 70l6-4" strokeWidth="2.4" />
    </g>
  ),
  tambola: (
    <g {...S}>
      <rect x="10" y="26" width="80" height="48" rx="4" />
      <path d="M10 42h80M10 58h80M26 26v48M42 26v48M58 26v48M74 26v48" strokeWidth="1.6" />
      <circle cx="34" cy="34" r="5" />
      <circle cx="66" cy="50" r="5" />
      <path d="m44 62 12 8" strokeWidth="3" />
    </g>
  ),
  ludo: (
    <g {...S}>
      <rect x="14" y="14" width="72" height="72" rx="6" />
      <path d="M40 14v72M60 14v72M14 40h72M14 60h72" strokeWidth="1.8" />
      <path d="m40 40 10 10 10-10M40 60l10-10 10 10" />
      <circle cx="27" cy="27" r="5" />
      <circle cx="73" cy="73" r="5" />
    </g>
  ),
  'paper-football': (
    <g {...S}>
      <rect x="18" y="16" width="64" height="68" rx="2" />
      <path d="M40 16v-6h20v6M40 84v6h20v-6" />
      <path d="M50 50l8-10 8 6-8 8-14-4-6 10" strokeWidth="2.6" />
      <circle cx="36" cy="60" r="4" fill="currentColor" stroke="none" />
    </g>
  ),
  'chinese-whispers': (
    <g {...S}>
      <path d="M18 40c0-10 8-16 18-16s18 6 18 16-8 16-18 16c-3 0-6 0-8-2l-8 4 2-8c-3-3-4-6-4-10Z" />
      <path d="M58 52c0-8 6-13 14-13s14 5 14 13-6 13-14 13l-8 4 1-7c-4-2-7-6-7-10Z" />
      <path d="M28 40h16M66 52h12" strokeWidth="2.2" strokeDasharray="2 4" />
    </g>
  ),
  'truth-or-dare': (
    <g {...S}>
      <path d="M50 74 26 30h48Z" />
      <path d="M38 22c0-6 5-10 12-10s12 4 12 10" />
      <path d="m44 50 12 0M50 44v12" strokeWidth="2.4" />
      <circle cx="50" cy="86" r="3" fill="currentColor" stroke="none" />
    </g>
  ),
  antakshari: (
    <g {...S}>
      <path d="M34 72V24l40-8v48" />
      <ellipse cx="27" cy="72" rx="8" ry="6" />
      <ellipse cx="67" cy="64" rx="8" ry="6" />
      <path d="M34 36l40-8" />
    </g>
  ),
  'guess-the-drawing': (
    <g {...S}>
      <path d="m24 76 6-16 40-40 10 10-40 40Z" />
      <path d="m30 60 10 10M64 26l10 10" />
      <path d="M14 88c10-6 20 4 30-2s20 2 30-4" strokeWidth="2.4" />
    </g>
  ),
  carrom: (
    <g {...S}>
      <rect x="12" y="12" width="76" height="76" rx="4" />
      <circle cx="20" cy="20" r="4" /><circle cx="80" cy="20" r="4" /><circle cx="20" cy="80" r="4" /><circle cx="80" cy="80" r="4" />
      <circle cx="50" cy="50" r="12" />
      <circle cx="50" cy="50" r="4" fill="currentColor" stroke="none" />
      <path d="M28 72h44" strokeWidth="2" />
      <circle cx="50" cy="72" r="5" />
    </g>
  ),
  goli: (
    <g {...S}>
      <circle cx="50" cy="52" r="32" strokeDasharray="5 6" />
      <circle cx="50" cy="52" r="5" /><circle cx="40" cy="44" r="5" /><circle cx="60" cy="60" r="5" /><circle cx="58" cy="42" r="5" />
      <circle cx="16" cy="84" r="6" fill="currentColor" stroke="none" />
      <path d="M22 78l12-12" strokeWidth="2" strokeDasharray="2 4" />
    </g>
  ),
  stapoo: (
    <g {...S}>
      <path d="M40 88V16h20v72M40 72h20M40 58h20M30 58V44h40v14M40 44V30h20M30 30V16h40v14" />
      <path d="M50 58V44M50 30V16" strokeWidth="2" />
      <ellipse cx="50" cy="66" rx="5" ry="3" fill="currentColor" stroke="none" />
    </g>
  ),
  kabaddi: (
    <g {...S}>
      <path d="M50 10v80" strokeDasharray="5 5" />
      <circle cx="30" cy="30" r="6" />
      <path d="M30 36l-2 18-8 14M28 54l10 12M30 42l14-6M30 42l-12 6" />
      <circle cx="72" cy="40" r="5" /><circle cx="78" cy="62" r="5" />
    </g>
  ),
  'kho-kho': (
    <g {...S}>
      <path d="M14 50h72" strokeWidth="2" />
      <path d="M14 38v24M86 38v24" strokeWidth="5" />
      <circle cx="32" cy="50" r="3.5" fill="currentColor" stroke="none" /><circle cx="50" cy="50" r="3.5" fill="currentColor" stroke="none" /><circle cx="68" cy="50" r="3.5" fill="currentColor" stroke="none" />
      <path d="M40 24c6-4 12-2 14 4M60 78c-4 4-12 4-16-2" />
    </g>
  ),
  lagori: (
    <g {...S}>
      <ellipse cx="50" cy="80" rx="24" ry="5" />
      <ellipse cx="50" cy="72" rx="21" ry="4.5" />
      <ellipse cx="50" cy="64" rx="18" ry="4" />
      <ellipse cx="50" cy="57" rx="15" ry="3.6" />
      <ellipse cx="50" cy="51" rx="12" ry="3.2" />
      <ellipse cx="50" cy="46" rx="9" ry="2.8" />
      <ellipse cx="50" cy="42" rx="6" ry="2.4" />
      <circle cx="22" cy="22" r="7" />
      <path d="M30 26c6 3 10 8 12 12" strokeWidth="2" strokeDasharray="2 4" />
    </g>
  ),
  'connect-four': (
    <g {...S}>
      <rect x="12" y="20" width="76" height="66" rx="8" />
      {[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4].map((c) => <circle key={`${r}${c}`} cx={22 + c * 14} cy={32 + r * 14} r="5" />))}
      <circle cx="36" cy="74" r="5" fill="currentColor" stroke="none" /><circle cx="50" cy="60" r="5" fill="currentColor" stroke="none" /><circle cx="64" cy="46" r="5" fill="currentColor" stroke="none" /><circle cx="78" cy="32" r="5" fill="currentColor" stroke="none" />
      <path d="M50 4v10M45 9l5 5 5-5" />
    </g>
  ),
  'type-racer': (
    <g {...S}>
      <path d="M14 62h10l6-12h28l10 12h10a4 4 0 0 1 4 4v6H12v-6a4 4 0 0 1 2-4Z" />
      <circle cx="30" cy="74" r="7" /><circle cx="70" cy="74" r="7" />
      <path d="M6 40h18M2 50h14M10 30h12" strokeWidth="2.4" />
    </g>
  ),
  'typing-test': (
    <g {...S}>
      <rect x="8" y="34" width="84" height="42" rx="6" />
      {[0, 1, 2].flatMap((r) => Array.from({ length: 7 - r }, (_, c) => <rect key={`${r}${c}`} x={16 + c * 10 + r * 5} y={42 + r * 9} width="7" height="6" rx="1.5" strokeWidth="2" />))}
      <circle cx="74" cy="18" r="11" /><path d="M74 12v6l4 3" />
    </g>
  ),
  'wordle-race': (
    <g {...S}>
      {[0, 1, 2].flatMap((r) => [0, 1, 2, 3, 4].map((c) => <rect key={`${r}${c}`} x={12 + c * 16} y={22 + r * 18} width="13" height="13" rx="2" fill={r === 2 ? 'currentColor' : 'none'} />))}
      <path d="M14 84h72" strokeDasharray="4 5" />
    </g>
  ),
  'sequence-memory': (
    <g {...S}>
      {[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={16 + c * 24} y={16 + r * 24} width="19" height="19" rx="4" fill={(r === 0 && c === 1) || (r === 2 && c === 0) ? 'currentColor' : 'none'} />))}
      <path d="M48 26 26 74" strokeDasharray="3 5" strokeWidth="2" />
    </g>
  ),
};

const roadmapArt = (
  <g {...S}>
    <rect x="22" y="22" width="56" height="56" rx="10" strokeDasharray="6 7" />
    <path d="M42 44c0-6 4-10 9-10s9 4 9 9c0 7-9 7-9 14M51 64v1" />
  </g>
);

export function Doodle({ gameId, className }: { gameId: string; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={clsx(!/(^|\s)size-/.test(className ?? '') && 'size-full', className)} aria-hidden>
      {art[gameId] ?? roadmapArt}
    </svg>
  );
}

export const accentClass: Record<string, string> = {
  red: 'bg-c-red',
  blue: 'bg-c-blue',
  green: 'bg-c-green',
  yellow: 'bg-c-yellow',
  purple: 'bg-c-purple',
  orange: 'bg-c-orange',
};
````

**Ludo board coordinates**

````tsx
const U = 40; // grid unit
const RIM = 13; // margin around the squares
type XY = [number, number];

/** The 52 shared squares, clockwise from red's start (left arm). */
const TRACK: XY[] = [
  ...[1, 2, 3, 4, 5].map((c): XY => [c, 6]),
  ...[5, 4, 3, 2, 1, 0].map((r): XY => [6, r]),
  [7, 0], [8, 0],
  ...[1, 2, 3, 4, 5].map((r): XY => [8, r]),
  ...[9, 10, 11, 12, 13, 14].map((c): XY => [c, 6]),
  [14, 7], [14, 8],
  ...[13, 12, 11, 10, 9].map((c): XY => [c, 8]),
  ...[9, 10, 11, 12, 13, 14].map((r): XY => [8, r]),
  [7, 14], [6, 14],
  ...[13, 12, 11, 10, 9].map((r): XY => [6, r]),
  ...[5, 4, 3, 2, 1, 0].map((c): XY => [c, 8]),
  [0, 7], [0, 6],
];

const HOME_COL: Record<LudoColour, XY[]> = {
  red: [1, 2, 3, 4, 5].map((c) => [c, 7]),
  green: [1, 2, 3, 4, 5].map((r) => [7, r]),
  yellow: [13, 12, 11, 10, 9].map((c) => [c, 7]),
  blue: [13, 12, 11, 10, 9].map((r) => [7, r]),
};
const YARD: Record<LudoColour, XY> = { red: [0, 0], green: [9, 0], yellow: [9, 9], blue: [0, 9] };
const FINISH: Record<LudoColour, XY> = { red: [6.55, 7.5], green: [7.5, 6.55], yellow: [8.45, 7.5], blue: [7.5, 8.45] };
/** Where tokens stand together: side by side, or two by two (grid units from the middle of the square). */
const HUDDLE: XY[][] = [[[0, 0]], [[-0.22, 0], [0.22, 0]], [[-0.22, -0.16], [0.22, -0.16], [0, 0.2]], [[-0.22, -0.18], [0.22, -0.18], [-0.22, 0.2], [0.22, 0.2]]];
````

**Snake and Ladder squares and shapes**

````tsx
const C = 60; // cell size in SVG units
const PAD = 26; // the wooden frame
const K = '#17204a';
/** Printed squares, like the back of an old Ludo board. */
const TILES = ['#fff6e0', '#ffd98a', '#ffb3a1', '#a8d3ff', '#b5e6c1'];
const TOKENS = ['#2f63e6', '#e2473f', '#1f9a6a', '#f07b34', '#7450dd', '#d6336c'];
const TOKEN_BG = ['bg-[#2f63e6]', 'bg-[#e2473f]', 'bg-[#1f9a6a]', 'bg-[#f07b34]', 'bg-[#7450dd]', 'bg-[#d6336c]'];
const SCALES: [string, string][] = [['#1f9a6a', '#ffd23f'], ['#e2473f', '#ffe48f'], ['#7450dd', '#b8a0ff'], ['#f07b34', '#fff6e0'], ['#0f7d8c', '#8fe3e0'], ['#d6336c', '#ffc2d8']];

/** Square 1 is bottom-left; rows snake back and forth up the board. */
export function cellXY(n: number): [number, number] {
  const i = n - 1;
  const row = Math.floor(i / 10);
  const col = row % 2 === 0 ? i % 10 : 9 - (i % 10);
  return [col * C + C / 2, (9 - row) * C + C / 2];
}

/** A proper snake: tapering, curling body with bands, a head that looks back at you and a tongue. */
function Snake({ from, to, look }: { from: number; to: number; look: number }) {
  const s = useMemo(() => {
    const [x1, y1] = cellXY(from);
    const [x2, y2] = cellXY(to);
    const len = Math.hypot(x2 - x1, y2 - y1);
    const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
    const waves = Math.max(1, Math.round(len / 125));
    const amp = Math.min(25, 9 + len / 17);
    const side = look % 2 ? 1 : -1;
    const at = (t: number): [number, number] => {
      // Straight out of the head and into the tail, curling in between.
      const off = Math.sin(t * Math.PI * 2 * waves) * amp * side * Math.min(1, t * 5) * Math.min(1, (1 - t) * 3);
      return [x1 + ux * len * t - uy * off, y1 + uy * len * t + ux * off];
    };
    const steps = Math.ceil(len / 7);
    const wide = (t: number) => (t < 0.12 ? 7.5 + t * 25 : 10.5 * (1 - ((t - 0.12) / 0.88) ** 1.7) + 1.4);
    const l: string[] = [];
    const r: string[] = [];
    const spine: { x: number; y: number; a: number; w: number }[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const [x, y] = at(t);
      const [nx, ny] = at(Math.min(1, t + 0.01));
      const [px, py] = at(Math.max(0, t - 0.01));
      const a = Math.atan2(ny - py, nx - px);
      const w = wide(t);
      l.push(`${(x - Math.sin(a) * w).toFixed(1)} ${(y + Math.cos(a) * w).toFixed(1)}`);
      r.unshift(`${(x + Math.sin(a) * w).toFixed(1)} ${(y - Math.cos(a) * w).toFixed(1)}`);
      spine.push({ x, y, a: (a * 180) / Math.PI, w });
    }
    return { body: `M${l.join('L')}L${r.join('L')}Z`, spine };
  }, [from, to, look]);
  const [skin, band] = SCALES[look % SCALES.length]!;
  const head = s.spine[0]!;
  return (
    <g>
      <path d={s.body} transform="translate(3 5)" fill={K} opacity=".18" />
      <path d={s.body} fill={skin} stroke={K} strokeWidth="3" strokeLinejoin="round" />
      {s.spine.filter((_, i) => i > 3 && i % 4 === 0 && i < s.spine.length - 2).map((p, i) => <ellipse key={i} cx={p.x} cy={p.y} rx="4.2" ry={p.w * 0.72} fill={band} transform={`rotate(${p.a} ${p.x} ${p.y})`} />)}
      <g transform={`translate(${head.x} ${head.y}) rotate(${head.a})`}>
        <path className="sl-tongue" d="M-13 0h-10m0 0l-6 -4m6 4l-6 4" stroke="#e2473f" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        <path d="M14 -9Q0 -17 -11 -9Q-18 0 -11 9Q0 17 14 9z" fill={skin} stroke={K} strokeWidth="3" strokeLinejoin="round" />
        <path d="M8 -7Q-1 -11 -8 -6" stroke={band} strokeWidth="3" fill="none" strokeLinecap="round" />
        {[-6.5, 6.5].map((y) => <g key={y}><circle cx="-3" cy={y} r="4.6" fill="#fff" stroke={K} strokeWidth="1.8" /><circle cx="-4.4" cy={y} r="2.1" fill={K} /></g>)}
      </g>
    </g>
  );
}

/** Wooden ladder with nails and a shadow. */
function Ladder({ from, to }: { from: number; to: number }) {
  const [x1, y1] = cellXY(from);
  const [x2, y2] = cellXY(to);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const a = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  const rungs = Math.max(2, Math.round((len - 14) / 24));
  const L = len + 16;
  const wood = (
    <>
      {Array.from({ length: rungs }, (_, i) => <rect key={i} x={(L * (i + 0.5)) / rungs - 3.5} y="-12" width="7" height="24" rx="2" fill="#e5b06a" stroke={K} strokeWidth="2.4" />)}
      {[-15.5, 8.5].map((y) => <rect key={y} x="0" y={y} width={L} height="7" rx="3.5" fill="#c98a4b" stroke={K} strokeWidth="2.6" />)}
      {[-12, 12].map((y) => <path key={y} d={`M8 ${y}H${L - 10}`} stroke="#f0c98f" strokeWidth="1.6" strokeLinecap="round" opacity=".9" />)}
      {[-12, 12].flatMap((y) => Array.from({ length: rungs }, (_, i) => <circle key={`${y}${i}`} cx={(L * (i + 0.5)) / rungs} cy={y} r="1.5" fill={K} />))}
    </>
  );
  return (
    <g transform={`translate(${x1} ${y1}) rotate(${a}) translate(-8 0)`}>
      <rect x="4" y="-9" width={L} height="25" rx="6" fill={K} opacity=".14" />
      {wood}
    </g>
  );
}
````

**Hangman gallows**

````tsx
const PARTS = [
  'M30 190h100', // base
  'M60 190V20', // pole
  'M60 20h70', // beam
  'M130 20v22', // rope
  'circle', // head
  'M130 78v50', // body
  'M130 92l-22 20', // arm
  'M130 92l22 20', // arm
  'M130 128l-18 34', // leg
  'M130 128l18 34', // leg
];
````

**Pen marks, team names and seat colours**

````tsx
/** Hand-drawn X mark. */
export function XMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <path d="M22 24 C40 42, 60 60, 78 78" fill="none" stroke="currentColor" strokeWidth="11" strokeLinecap="round" className="draw-in" style={{ ['--len' as string]: 90 }} />
      <path d="M77 22 C58 42, 42 58, 23 79" fill="none" stroke="currentColor" strokeWidth="11" strokeLinecap="round" className="draw-in" style={{ ['--len' as string]: 90, animationDelay: '120ms' }} />
    </svg>
  );
}

/** Hand-drawn O mark (slightly open loop, like a real pen). */
export function OMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <path d="M52 20 C30 18, 18 36, 21 55 C24 76, 46 84, 64 76 C82 67, 84 42, 72 28 C66 21, 58 19, 48 22" fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" className="draw-in" style={{ ['--len' as string]: 220 }} />
    </svg>
  );
}

export { TEAM_NAMES as TEAM_LABEL } from '@recess/shared';
export const SEAT_COLORS = ['bg-c-blue', 'bg-c-red', 'bg-c-green', 'bg-c-orange'];
export const SEAT_TEXT = ['text-c-blue', 'text-c-red', 'text-c-green', 'text-c-orange'];
export const SEAT_STROKE = ['var(--c-blue)', 'var(--c-red)', 'var(--c-green)', 'var(--c-orange)'];
````

**Dice, walking tokens, shot replay, slingshot, arena input, thumbstick, smoothing**

````tsx
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import { shopItem, type RoomSnapshot } from '@recess/shared';
import { Button } from '@/components/ui';
import { reducedMotion } from '@/lib/motion';
import { play } from '@/lib/sound';

// ── Dice ─────────────────────────────────────────────────────────────────────

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[26, 26], [50, 50], [74, 74]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

const DICE_SKINS: Record<string, { face: string; edge: string; pip: string; glow?: string }> = {
  classic: { face: '#fffaf0', edge: '#1e2b5c', pip: '#1e2b5c' },
  gold: { face: 'url(#die-gold)', edge: '#8a6508', pip: '#6b4e05' },
  wood: { face: 'url(#die-wood)', edge: '#5a3a1e', pip: '#3b2512' },
  neon: { face: '#10131f', edge: '#31e7ff', pip: '#31e7ff', glow: 'drop-shadow(0 0 4px #31e7ff)' },
  galaxy: { face: 'url(#die-galaxy)', edge: '#2a1b55', pip: '#ffffff', glow: 'drop-shadow(0 0 3px #b9a7ff)' },
};

/** A die face. `rollKey` changes trigger a short tumble animation. `skin` is a dice item's look. */
export function Die({ value, rollKey, size = 72, className, skin }: { value: number | null; rollKey?: unknown; size?: number; className?: string; skin?: string | null }) {
  const k = DICE_SKINS[skin ?? 'classic'] ?? DICE_SKINS.classic!;
  return (
    <motion.svg
      key={String(rollKey ?? value)}
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={clsx('shrink-0 text-ink', className)}
      initial={{ rotate: -200, scale: 0.6 }}
      animate={{ rotate: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 220, damping: 14 }}
      role="img"
      aria-label={value ? `Die showing ${value}` : 'Die'}
    >
      <defs>
        <linearGradient id="die-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff4c2" /><stop offset=".5" stopColor="#f5c842" /><stop offset="1" stopColor="#c99a2e" /></linearGradient>
        <linearGradient id="die-wood" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stopColor="#d9a877" /><stop offset=".45" stopColor="#c08a58" /><stop offset=".55" stopColor="#d2a06d" /><stop offset="1" stopColor="#b07a49" /></linearGradient>
        <radialGradient id="die-galaxy" cx=".3" cy=".3" r=".9"><stop offset="0" stopColor="#6a4cd6" /><stop offset=".6" stopColor="#2a1b55" /><stop offset="1" stopColor="#120b2b" /></radialGradient>
      </defs>
      <rect x="6" y="6" width="88" height="88" rx="20" fill={k.face} stroke={k.edge} strokeWidth="5" />
      {skin === 'galaxy' && [[24, 70], [78, 30], [60, 82], [30, 22]].map(([x, y], i) => <circle key={`s${i}`} cx={x} cy={y} r="1.6" fill="#fff" opacity=".7" />)}
      <g style={k.glow ? { filter: k.glow } : undefined}>
        {value ? PIPS[value]!.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="8.5" fill={k.pip} />) : <text x="50" y="64" textAnchor="middle" fontSize="40" fontFamily="var(--font-hand)" fill={k.pip}>?</text>}
      </g>
    </motion.svg>
  );
}

// ── Walking tokens ───────────────────────────────────────────────────────────

/**
 * Walk a token along its path one step at a time instead of flying straight to the end.
 * `route(from, to)` lists the stops; returns the stop to draw now.
 */
export function useWalk<T extends number>(target: T, route: (from: T, to: T) => T[], stepMs = 130): { at: T; walking: boolean } {
  const [at, setAt] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    if (target === cur.current) return;
    if (reducedMotion()) {
      cur.current = target;
      return setAt(target);
    }
    const stops = route(cur.current, target);
    let i = 0;
    const tick = () => {
      const next = stops[i++] ?? target;
      cur.current = next;
      setAt(next);
      if (i >= stops.length) clearInterval(t);
      else if (i > 1) play('tap');
    };
    const t = setInterval(tick, stepMs);
    tick();
    return () => {
      clearInterval(t);
      // Interrupted by the next move: carry on from where it should have ended.
      cur.current = target;
    };
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps
  return { at, walking: at !== target };
}

/** A whole player name under a token: long ones go on two lines, and the letters shrink to fit. */
export function TokenName({ name, y, size, width = 118 }: { name: string; y: number; size: number; width?: number }) {
  const letters = Array.from(name);
  let lines = [name];
  if (letters.length > 11) {
    // Break at the space nearest the middle, or in the middle when there isn't one.
    const mid = letters.length / 2;
    const gaps = letters.flatMap((c, i) => (c === ' ' ? [i] : [])).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
    const at = gaps[0] ?? Math.ceil(mid);
    lines = [letters.slice(0, at).join(''), letters.slice(gaps.length ? at + 1 : at).join('')];
  }
  const longest = Math.max(...lines.map((l) => Array.from(l).length));
  const fs = Math.min(size, width / (longest * 0.56));
  return (
    <text textAnchor="middle" fontSize={fs} fontWeight="700" fill="#1e2b5c" stroke="#fff" strokeOpacity=".55" strokeWidth={fs * 0.16} paintOrder="stroke" strokeLinejoin="round">
      {lines.map((l, i) => <tspan key={i} x="0" y={y + i * fs * 1.02}>{l}</tspan>)}
    </text>
  );
}

// ── Aiming (slingshot drag) ──────────────────────────────────────────────────

export interface Aim { angle: number; power: number }

/**
 * Pointer handlers for "pull back and release" aiming on an SVG whose viewBox is in game units.
 * Drag away from the cue point; the shot goes the opposite way, power by drag length.
 */
export function useSlingshot(opts: { svg: React.RefObject<SVGGraphicsElement | null>; origin: [number, number]; maxPull: number; enabled: boolean; onAim(a: Aim): void; onRelease(a: Aim): void }) {
  const drag = useRef<Aim | null>(null);
  const toLocal = (e: RPointerEvent) => {
    // Map screen → local units of the target element (works inside rotated groups).
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(opts.svg.current!.getScreenCTM()!.inverse());
    return [p.x, p.y] as const;
  };
  const aimFrom = (e: RPointerEvent): Aim => {
    const [x, y] = toLocal(e);
    const dx = opts.origin[0] - x;
    const dy = opts.origin[1] - y;
    return { angle: Math.atan2(dy, dx), power: Math.min(1, Math.max(0.05, Math.hypot(dx, dy) / opts.maxPull)) };
  };
  return {
    onPointerDown(e: RPointerEvent) {
      if (!opts.enabled) return;
      (e.target as Element).setPointerCapture?.(e.pointerId);
      drag.current = aimFrom(e);
      opts.onAim(drag.current);
    },
    onPointerMove(e: RPointerEvent) {
      if (!drag.current) return;
      drag.current = aimFrom(e);
      opts.onAim(drag.current);
    },
    onPointerUp() {
      if (!drag.current) return;
      const a = drag.current;
      drag.current = null;
      if (a.power > 0.08) opts.onRelease(a);
    },
    onPointerCancel() {
      drag.current = null;
    },
  };
}

/** Keyboard/slider controls for aiming — the accessible twin of the slingshot. */
export function AimControls({ aim, setAim, onShoot, disabled, extra }: { aim: Aim; setAim(a: Aim): void; onShoot(): void; disabled: boolean; extra?: React.ReactNode }) {
  const deg = Math.round(((aim.angle * 180) / Math.PI + 360) % 360);
  return (
    <div className="flex flex-wrap items-end justify-center gap-4">
      {extra}
      <label className="flex flex-col text-sm font-semibold text-ink-2">
        Direction {deg}°
        <input type="range" min={0} max={359} value={deg} disabled={disabled} onChange={(e) => setAim({ ...aim, angle: (Number(e.target.value) * Math.PI) / 180 })} className="w-40 accent-[var(--c-blue)]" />
      </label>
      <label className="flex flex-col text-sm font-semibold text-ink-2">
        Power {Math.round(aim.power * 100)}%
        <input type="range" min={5} max={100} value={Math.round(aim.power * 100)} disabled={disabled} onChange={(e) => setAim({ ...aim, power: Number(e.target.value) / 100 })} className="w-40 accent-[var(--c-red)]" />
      </label>
      <Button onClick={onShoot} disabled={disabled} variant="highlight">Shoot</Button>
    </div>
  );
}

// ── Real-time arena ──────────────────────────────────────────────────────────

const KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

/**
 * Held-direction input for real-time games. Sends {type:'input',dx,dy} only when the direction
 * changes (the server keeps moving you until you send something else). Returns a setter for
 * touch joysticks.
 */
export function useArenaInput(send: (a: unknown) => void, enabled: boolean) {
  const held = useRef(new Set<string>());
  const touch = useRef<[number, number]>([0, 0]);
  const last = useRef('0,0');
  const lastSentAt = useRef(0);
  const trailing = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Sockets allow ~15 messages/s. Never send faster than every 80 ms, but always deliver the
  // latest direction (a dropped "stop" would leave you running).
  const flush = () => {
    trailing.current = null;
    let dx = touch.current[0];
    let dy = touch.current[1];
    for (const k of held.current) {
      dx += KEYS[k]![0];
      dy += KEYS[k]![1];
    }
    const len = Math.hypot(dx, dy);
    if (len < 0.2) {
      dx = 0;
      dy = 0;
    } else {
      // Snap to 16 directions at full speed — smooth enough, and far fewer messages.
      const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 8)) * (Math.PI / 8);
      dx = Math.round(Math.cos(a) * 100) / 100;
      dy = Math.round(Math.sin(a) * 100) / 100;
    }
    const key = `${dx},${dy}`;
    if (key === last.current) return;
    last.current = key;
    lastSentAt.current = performance.now();
    send({ type: 'input', dx, dy });
  };
  const push = () => {
    if (trailing.current) return;
    const wait = 80 - (performance.now() - lastSentAt.current);
    if (wait <= 0) flush();
    else trailing.current = setTimeout(flush, wait);
  };
  useEffect(() => {
    if (!enabled) {
      held.current.clear();
      touch.current = [0, 0];
      if (trailing.current) clearTimeout(trailing.current);
      trailing.current = null;
      if (last.current !== '0,0') {
        last.current = '0,0';
        send({ type: 'input', dx: 0, dy: 0 });
      }
      return;
    }
    const down = (e: KeyboardEvent) => {
      if (!KEYS[e.code] || (e.target as HTMLElement)?.closest?.('input,textarea,select')) return;
      e.preventDefault();
      held.current.add(e.code);
      push();
    };
    const up = (e: KeyboardEvent) => {
      if (!KEYS[e.code]) return;
      held.current.delete(e.code);
      push();
    };
    const blur = () => {
      held.current.clear();
      push();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
  return (dx: number, dy: number) => {
    touch.current = [dx, dy];
    push();
  };
}

/** On-screen thumbstick for touch screens. */
export function Joystick({ onMove, disabled, label = 'Move' }: { onMove(dx: number, dy: number): void; disabled?: boolean; label?: string }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState<[number, number]>([0, 0]);
  const update = (e: RPointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    if (len < 0.18) dx = dy = 0;
    setKnob([dx, dy]);
    onMove(dx, dy);
  };
  const end = () => {
    setKnob([0, 0]);
    onMove(0, 0);
  };
  return (
    <div
      ref={base}
      aria-label={label}
      role="application"
      className={clsx('relative size-32 touch-none select-none rounded-full border-2 border-rule bg-paper-3/70', disabled && 'opacity-40')}
      onPointerDown={(e) => {
        if (disabled) return;
        base.current!.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => e.buttons && !disabled && update(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <span className="absolute left-1/2 top-1/2 size-14 rounded-full bg-ink shadow-ink" style={{ transform: `translate(calc(-50% + ${knob[0] * 36}px), calc(-50% + ${knob[1] * 36}px))` }} />
    </div>
  );
}

/**
 * Smooths 15 Hz server positions into 60 fps motion: every frame, each point eases toward its
 * latest server position. Teleports (> `snap` units) jump straight there.
 */
export function useSmoothed(targets: Record<string, { x: number; y: number }>, snap = 160): Record<string, [number, number]> {
  const shown = useRef<Record<string, [number, number]>>({});
  const tgt = useRef(targets);
  tgt.current = targets;
  const [, force] = useState(0);
  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      const k = 1 - Math.exp(-dt * 14);
      let moved = false;
      const next: Record<string, [number, number]> = {};
      for (const [id, t] of Object.entries(tgt.current)) {
        const cur = shown.current[id];
        if (!cur || Math.hypot(t.x - cur[0], t.y - cur[1]) > snap) next[id] = [t.x, t.y];
        else next[id] = [cur[0] + (t.x - cur[0]) * k, cur[1] + (t.y - cur[1]) * k];
        if (!cur || Math.abs(next[id]![0] - cur[0]) > 0.05 || Math.abs(next[id]![1] - cur[1]) > 0.05) moved = true;
      }
      shown.current = next;
      if (moved) force((n) => n + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [snap]);
  // First render: no history yet.
  for (const [id, t] of Object.entries(targets)) if (!shown.current[id]) shown.current[id] = [t.x, t.y];
  return shown.current;
}

/** Shows a phase message (ready / result) as a big centred caption over an arena. */
export function ArenaCaption({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="pointer-events-none absolute inset-x-0 top-[38%] text-center">
      <span className="rounded-2xl bg-ink/85 px-5 py-2 font-display text-2xl font-bold text-paper shadow-ink">{children}</span>
    </motion.div>
  );
}

/** The dice look a player has equipped (shown to everyone when they roll). */
export const diceSkin = (snap: RoomSnapshot, playerId: string | null | undefined) => shopItem(snap.players.find((p) => p.id === playerId)?.cosmetics?.dice)?.look ?? null;

export const fmtMs = (ms: number | null | undefined) => (ms == null ? '' : `${Math.ceil(ms / 1000)}s`);
export const nameOf = (names: Record<string, string>, id: string | null | undefined) => (id ? names[id] ?? 'Player' : '');
````

## Appendix L. The deck, characters, chakris, celebrations and sound

Numbers printed on each card, the 32 illustrations, the card component and the game.

**data/cards.ts**

````ts
/**
 * The RECESS deck: one collectible card per game. The numbers on a card are its trump values,
 * 1–99, and decide rounds of Trump Cards. Every card is strong somewhere and weak somewhere.
 */
export const CARD_STATS = ['brains', 'luck', 'speed', 'noise', 'legend'] as const;
export type CardStat = (typeof CARD_STATS)[number];
export const CARD_STAT_LABELS: Record<CardStat, string> = { brains: 'Brains', luck: 'Luck', speed: 'Speed', noise: 'Noise', legend: 'Legend' };

//                                 brains luck speed noise legend
const V: Record<string, [number, number, number, number, number]> = {
  'hand-cricket': [38, 74, 71, 66, 97],
  'name-place-animal-thing': [81, 28, 78, 72, 96],
  'tic-tac-toe': [44, 12, 58, 14, 92],
  'dots-and-boxes': [84, 9, 34, 22, 86],
  sos: [70, 11, 46, 31, 79],
  'rock-paper-scissors': [16, 95, 90, 49, 93],
  'dumb-charades': [52, 24, 48, 91, 85],
  'word-chain': [76, 18, 73, 44, 68],
  'snake-and-ladder': [3, 99, 25, 47, 95],
  'memory-cards': [88, 33, 40, 13, 64],
  hangman: [72, 36, 29, 26, 82],
  'would-you-rather': [21, 42, 31, 80, 55],
  'twenty-questions': [87, 30, 19, 53, 62],
  tambola: [6, 98, 37, 84, 88],
  ludo: [47, 89, 15, 78, 99],
  'paper-football': [80, 7, 27, 17, 57],
  'chinese-whispers': [14, 63, 36, 86, 83],
  'truth-or-dare': [10, 70, 22, 94, 87],
  antakshari: [61, 20, 52, 98, 94],
  'guess-the-drawing': [66, 39, 76, 82, 60],
  carrom: [67, 26, 43, 35, 91],
  goli: [41, 45, 38, 32, 90],
  stapoo: [27, 34, 62, 40, 84],
  kabaddi: [50, 16, 93, 96, 98],
  'kho-kho': [43, 13, 97, 88, 89],
  lagori: [35, 40, 87, 92, 81],
  'connect-four': [78, 8, 50, 19, 67],
  'type-racer': [54, 5, 99, 11, 41],
  'typing-test': [48, 4, 96, 8, 36],
  'wordle-race': [92, 32, 65, 10, 45],
  'sequence-memory': [95, 6, 59, 15, 39],
  'trump-cards': [57, 81, 54, 58, 80],
};

export interface DeckCard { id: string; no: number; stats: Record<CardStat, number> }
export const DECK: DeckCard[] = Object.entries(V).map(([id, v], i) => ({ id, no: i + 1, stats: Object.fromEntries(CARD_STATS.map((s, k) => [s, v[k]!])) as Record<CardStat, number> }));
export const cardFor = (gameId: string): DeckCard | undefined => DECK.find((c) => c.id === gameId);
````

**games/trumpcards.ts**

````ts
import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { CARD_STAT_LABELS, CARD_STATS, DECK, cardFor, type CardStat } from '../data/cards.js';
import { parseWith } from './util.js';
import { later, nextActive, rankOutcome } from './turns.js';

/**
 * Trump Cards: everyone holds a face-down pile and sees only their own top card. The leader calls
 * a number from theirs; the highest one takes every top card and leads the next round. Equal highs
 * leave the cards in the middle for whoever wins next. Most cards at the end wins.
 */
const REVEAL_MS = 3800;

const config = z.object({
  cards: z.union([z.literal(5), z.literal(8), z.literal(10)]).default(8),
  rounds: z.union([z.literal(10), z.literal(20), z.literal(40)]).default(20),
  turnSeconds: z.union([z.literal(10), z.literal(20), z.literal(30)]).default(20),
});
export type TrumpConfig = z.infer<typeof config>;
const action = z.object({ type: z.literal('call'), stat: z.enum(CARD_STATS) });
export type TrumpAction = z.infer<typeof action>;

export interface TrumpReveal { stat: CardStat; cards: Record<string, string>; winner: string | null; took: number; by: string; auto: boolean }
export interface TrumpState {
  cfg: TrumpConfig;
  names: Record<string, string>;
  order: string[];
  /** Top card first. Never sent to anyone; see `view`. */
  piles: Record<string, string[]>;
  pot: string[];
  leader: string;
  round: number;
  phase: 'call' | 'reveal' | 'done';
  last: TrumpReveal | null;
  left: string[];
  won: Record<string, number>;
  deadline: number | null;
}
/** What a player gets: their own top card, how many cards everyone has, and the last reveal. */
export interface TrumpView extends Omit<TrumpState, 'piles' | 'pot'> { counts: Record<string, number>; pot: number; mine: string | null }

const holding = (s: TrumpState) => s.order.filter((p) => !s.left.includes(p) && s.piles[p]!.length > 0);

function call(s: TrumpState, stat: CardStat, now: number, auto: boolean): TrumpState {
  const inRound = holding(s);
  const cards = Object.fromEntries(inRound.map((p) => [p, s.piles[p]!.shift()!]));
  const value = (p: string) => cardFor(cards[p]!)!.stats[stat];
  const top = Math.max(...inRound.map(value));
  const best = inRound.filter((p) => value(p) === top);
  const winner = best.length === 1 ? best[0]! : null;
  // The winner's own card goes back first, then the rest: a fixed order, so nobody can arrange a pile.
  const all = [...(winner ? [cards[winner]!] : []), ...inRound.filter((p) => p !== winner).map((p) => cards[p]!)];
  s.last = { stat, cards, winner, took: winner ? all.length + s.pot.length : 0, by: s.leader, auto };
  if (winner) {
    s.piles[winner]!.push(...all, ...s.pot);
    s.pot = [];
    s.won[winner] = (s.won[winner] ?? 0) + 1;
    s.leader = winner;
  } else s.pot.push(...all);
  s.phase = 'reveal';
  s.deadline = now + REVEAL_MS;
  return s;
}

function next(s: TrumpState, now: number): TrumpState {
  const alive = holding(s);
  if (alive.length <= 1 || s.round >= s.cfg.rounds) {
    s.phase = 'done';
    s.deadline = null;
    return s;
  }
  if (!alive.includes(s.leader)) s.leader = s.order[nextActive(s.order, s.order.indexOf(s.leader), (p) => !alive.includes(p))]!;
  s.round += 1;
  s.phase = 'call';
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}

export const trumpCards: GameModule<TrumpState, TrumpAction, TrumpConfig> = {
  meta: {
    id: 'trump-cards',
    name: 'Trump Cards',
    tagline: 'Call your best number. Highest takes the lot.',
    category: 'party',
    minPlayers: 2,
    maxPlayers: 6,
    difficulty: 'easy',
    avgMinutes: 4,
    accent: 'purple',
    rules: [
      'Everyone gets a pile of cards, one for each RECESS game, and sees only their own top card.',
      'The leader calls a number from their card: Brains, Luck, Speed, Noise or Legend.',
      'All top cards turn over. The highest number takes them all and leads the next round.',
      'If the highest is a tie, the cards stay in the middle for the next winner.',
      'No cards left means you’re out. When the rounds run out, the biggest pile wins.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 6, 'Trump Cards is for 2–6 players');
    const deck = ctx.rng.shuffle(DECK.map((c) => c.id));
    const each = Math.min(cfg.cards, Math.floor(deck.length / players.length));
    const order = players.map((p) => p.id);
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      order,
      piles: Object.fromEntries(order.map((p, i) => [p, deck.slice(i * each, (i + 1) * each)])),
      pot: [],
      leader: ctx.rng.pick(order),
      round: 1,
      phase: 'call',
      last: null,
      left: [],
      won: Object.fromEntries(order.map((p) => [p, 0])),
      deadline: later(ctx.now, cfg.turnSeconds + 3),
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.phase === 'call', 'Wait for the next round');
    assertGame(state.leader === playerId, 'It’s not your call');
    return call(structuredClone(state), act.stat, ctx.now, false);
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    // Too slow: the call is made at random, so running down the clock never helps.
    return s.phase === 'call' ? call(s, ctx.rng.pick(CARD_STATS), ctx.now, true) : next(s, ctx.now);
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    // Their cards go to the middle, up for grabs.
    s.pot.push(...s.piles[playerId]!);
    s.piles[playerId] = [];
    const alive = holding(s);
    if (alive.length <= 1) {
      s.phase = 'done';
      s.deadline = null;
    } else if (s.phase === 'call' && s.leader === playerId) {
      s.leader = s.order[nextActive(s.order, s.order.indexOf(playerId), (p) => !alive.includes(p))]!;
      s.deadline = later(ctx.now, s.cfg.turnSeconds);
    }
    return s;
  },

  view(s, viewer) {
    const { piles, pot, ...rest } = s;
    return { ...rest, pot: pot.length, counts: Object.fromEntries(s.order.map((p) => [p, piles[p]!.length])), mine: viewer && s.phase === 'call' ? (piles[viewer]?.[0] ?? null) : null } as unknown as TrumpState;
  },

  activePlayers: (s) => (s.phase === 'call' ? [s.leader] : []),

  outcome(s) {
    if (s.phase !== 'done') return null;
    const scores = Object.fromEntries(s.order.map((p) => [p, s.piles[p]!.length]));
    const stats = Object.fromEntries(s.order.map((p) => [p, { rounds: s.won[p]! }]));
    const eligible = s.order.filter((p) => !s.left.includes(p));
    const r = rankOutcome(scores, eligible);
    if (r.draw) return { winners: [], draw: true, scores, stats, summary: `Tied on ${r.top} cards` };
    return { winners: r.winners, draw: false, scores, stats, summary: `${s.names[r.winners[0]!]} finished with ${r.top} card${r.top === 1 ? '' : 's'}` };
  },
};

export const statLine = (id: string, stat: CardStat) => `${CARD_STAT_LABELS[stat]} ${cardFor(id)?.stats[stat] ?? 0}`;
````

**data/avatars.ts**

````ts
/**
 * Avatars are characters made from the things we played with. The drawings live in the web app
 * (components/art/avatars.tsx); this is the list everyone agrees on.
 */
export const AVATARS = [
  'kite', 'marble', 'top', 'dice', 'chalk', 'duster', 'tiffin', 'bell', 'ball', 'plane',
  'pencil', 'pawn', 'yoyo', 'queen', 'shuttle', 'stones', 'compass', 'inkpot', 'slinky', 'catapult',
] as const;
export type AvatarId = (typeof AVATARS)[number];
export const AVATAR_NAMES: Record<AvatarId, string> = {
  kite: 'Patang', marble: 'Goli', top: 'Lattu', dice: 'Pasa', chalk: 'Chalky', duster: 'Duster', tiffin: 'Tiffin', bell: 'Ghanti', ball: 'Googly', plane: 'Jet',
  pencil: 'Scribble', pawn: 'Raja', yoyo: 'Yo-yo', queen: 'Rani', shuttle: 'Birdie', stones: 'Saat', compass: 'Compass', inkpot: 'Inky', slinky: 'Slinky', catapult: 'Gulel',
};
/** The first avatars were animal emoji. Accounts made then keep working and get a matching character. */
const LEGACY: Record<string, AvatarId> = {
  fox: 'kite', owl: 'compass', cat: 'marble', dog: 'duster', panda: 'tiffin', tiger: 'ball', frog: 'top', monkey: 'bell', penguin: 'inkpot', koala: 'stones',
  lion: 'pawn', unicorn: 'plane', octopus: 'yoyo', robot: 'slinky', alien: 'dice', ghost: 'chalk',
};
/** The drawing to use for any stored avatar id. */
export const avatarKey = (id: string): string => LEGACY[id] ?? id;
export const isFreeAvatar = (id: string): boolean => (AVATARS as readonly string[]).includes(avatarKey(id));
````

**data/chakris.ts**

````ts
import type { Rarity } from '../economy.js';

/**
 * Chakris: the spinning discs that came free in a packet of chips. Four finishes for every game.
 * Packets are only ever earned by playing (never sold), the odds are shown to players, and a
 * packet never holds a disc you already have.
 */
export const CHAKRI_FINISHES: readonly { n: 1 | 2 | 3 | 4; name: string; rarity: Rarity; odds: number }[] = [
  { n: 1, name: 'Classic', rarity: 'common', odds: 62 },
  { n: 2, name: 'Midnight', rarity: 'rare', odds: 25 },
  { n: 3, name: 'Prism', rarity: 'epic', odds: 10 },
  { n: 4, name: 'Golden', rarity: 'legendary', odds: 3 },
];
/** Playing fills the next packet, crunch by crunch. */
export const PACKET = { size: 4, play: 1, win: 2, firstWinOfDay: 2, setBonus: 100, headStart: 2, allFoundCoins: 40 } as const;

export const chakriId = (game: string, n: number) => `chakri-${game}-${n}`;
export function parseChakri(id: string): { game: string; n: number } | null {
  const m = /^chakri-(.+)-([1-4])$/.exec(id);
  return m ? { game: m[1]!, n: Number(m[2]) } : null;
}

/**
 * What's in the packet. The finish is rolled first (odds above), then the game; games you play
 * turn up three times as often. If every disc of that finish is found, the nearest other finish is used.
 */
export function drawChakri(owned: ReadonlySet<string>, games: readonly string[], played: ReadonlySet<string>, rnd: () => number): string | null {
  let roll = rnd() * 100;
  let k = CHAKRI_FINISHES.findIndex((f) => (roll -= f.odds) < 0);
  if (k < 0) k = 0;
  const order = [k, k - 1, k + 1, k - 2, k + 2, k - 3, k + 3].filter((i) => i >= 0 && i < CHAKRI_FINISHES.length);
  for (const i of order) {
    const n = CHAKRI_FINISHES[i]!.n;
    const left = games.filter((g) => !owned.has(chakriId(g, n)));
    if (!left.length) continue;
    const pool = left.flatMap((g) => (played.has(g) ? [g, g, g] : [g]));
    return chakriId(pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))]!, n);
  }
  return null;
}
````

**components/art/scenes.tsx**

````tsx
import type { ReactElement, ReactNode } from 'react';

/**
 * Cover illustrations, one per game, on a 300×300 stage. Flat inks with a heavy outline, like the
 * labels on matchboxes and the trump cards traded at school. Colours come from the card's own ink set.
 */
export interface Inks { bg: string; deep: string; light: string; pop: string }
export const INKS: Record<string, Inks> = {
  red: { bg: '#d63b34', deep: '#a3262c', light: '#f98a74', pop: '#ffd23f' },
  blue: { bg: '#2f63e6', deep: '#1a3799', light: '#82abff', pop: '#ffd84d' },
  green: { bg: '#15835a', deep: '#0c6145', light: '#79d6a8', pop: '#ffd23f' },
  yellow: { bg: '#f6bd2c', deep: '#d18a10', light: '#ffe48f', pop: '#e2473f' },
  purple: { bg: '#7450dd', deep: '#4528a0', light: '#b8a0ff', pop: '#ffd23f' },
  orange: { bg: '#f07b34', deep: '#b84a14', light: '#ffb47e', pop: '#ffe06a' },
};
export const K = '#17204a';
export const C = '#fff6e0';
const R = '#e2473f';
const B = '#2f63e6';
const G = '#1f9a6a';
const Y = '#ffd23f';
const SKIN = ['#c98a5c', '#8f5a3a', '#e5b084'] as const;

const o = { stroke: K, strokeWidth: 6, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
const line = { ...o, fill: 'none' } as const;

const T = ({ x, y, s, f = K, children, r = 0, hand, a = 'middle' }: { x: number; y: number; s: number; f?: string; children: ReactNode; r?: number; hand?: boolean; a?: 'middle' | 'start' }) => (
  <text x={x} y={y} fontSize={s} fill={f} textAnchor={a} transform={r ? `rotate(${r} ${x} ${y})` : undefined} style={{ fontFamily: hand ? 'var(--font-hand)' : 'var(--font-display)', fontWeight: hand ? 700 : 800 }}>
    {children}
  </text>
);

/** A hand: which of the four fingers are up, and the thumb. Wrist at the bottom. */
function Hand({ up, thumb, x, y, r = 0, k = 1, skin = 0, sleeve = C }: { up: [boolean, boolean, boolean, boolean]; thumb?: boolean; x: number; y: number; r?: number; k?: number; skin?: 0 | 1 | 2; sleeve?: string }) {
  const c = SKIN[skin];
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${k})`} {...o}>
      <rect x="-34" y="40" width="68" height="120" rx="8" fill={sleeve} />
      <rect x="-28" y="20" width="56" height="34" fill={c} />
      {thumb && <rect x="-74" y="-34" width="25" height="62" rx="12.5" fill={c} transform="rotate(-42 -50 20)" />}
      {up.map((u, i) => u && <rect key={i} x={-44 + i * 22} y={[-108, -122, -116, -96][i]} width="22" height="86" rx="11" fill={c} transform={`rotate(${(i - 1.5) * 5} ${-33 + i * 22} -20)`} />)}
      <rect x="-46" y="-44" width="92" height="78" rx="24" fill={c} />
      {up.map((u, i) => !u && <rect key={i} x={-44 + i * 22} y="-52" width="22" height="42" rx="11" fill={c} />)}
      {!thumb && <rect x="-40" y="-6" width="62" height="24" rx="12" fill={c} transform="rotate(8 -10 6)" />}
    </g>
  );
}

/** Limbs drawn as thick strokes with an ink edge. */
const Limb = ({ d, c, w = 20 }: { d: string; c: string; w?: number }) => (
  <>
    <path d={d} fill="none" stroke={K} strokeWidth={w + 11} strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
  </>
);
const Head = ({ x, y, r = 24, skin = 0, band }: { x: number; y: number; r?: number; skin?: 0 | 1 | 2; band?: string }) => (
  <g {...o}>
    <circle cx={x} cy={y} r={r} fill={SKIN[skin]} />
    <path d={`M${x - r} ${y - 2}A${r} ${r} 0 0 1 ${x + r} ${y - 2}Q${x} ${y - r * 0.75} ${x - r} ${y - 2}Z`} fill={K} />
    {band && <path d={`M${x - r + 2} ${y - 5}Q${x} ${y - r * 0.62} ${x + r - 2} ${y - 5}`} stroke={band} strokeWidth="7" fill="none" />}
  </g>
);

const Pencil = ({ x, y, r, k = 1, c = Y }: { x: number; y: number; r: number; k?: number; c?: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${k})`} {...o}>
    <path d="M0 0 -13 -32H13Z" fill={C} />
    <path d="M0 0-5-12H5Z" fill={K} strokeWidth="2" />
    <rect x="-13" y="-150" width="26" height="118" fill={c} />
    <path d="M0-148v112" strokeWidth="4" opacity=".35" />
    <rect x="-13" y="-164" width="26" height="14" fill="#cdd5e6" />
    <rect x="-13" y="-184" width="26" height="22" rx="7" fill="#f59aa5" />
  </g>
);
const Page = ({ x, y, w, h, r = 0, children, lines = true }: { x: number; y: number; w: number; h: number; r?: number; children?: ReactNode; lines?: boolean }) => (
  <g transform={`rotate(${r} ${x + w / 2} ${y + h / 2})`}>
    <rect x={x + 8} y={y + 9} width={w} height={h} rx="8" fill={K} opacity=".28" />
    <rect x={x} y={y} width={w} height={h} rx="8" fill="#fffdf6" {...o} />
    {lines && Array.from({ length: Math.floor((h - 26) / 22) }, (_, i) => <path key={i} d={`M${x + 4} ${y + 30 + i * 22}h${w - 8}`} stroke="#c4d6ee" strokeWidth="2.5" />)}
    {children}
  </g>
);
const Die = ({ x, y, s = 74, r = 0, c = C }: { x: number; y: number; s?: number; r?: number; c?: string }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`}>
    <rect x={-s / 2} y={-s / 2} width={s} height={s} rx={s * 0.2} fill={c} {...o} />
    {[[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]].map(([a, b], i) => <circle key={i} cx={a! * s * 0.22} cy={b! * s * 0.27} r={s * 0.085} fill={K} />)}
  </g>
);
const Pawn = ({ x, y, c, k = 1 }: { x: number; y: number; c: string; k?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} {...o}>
    <path d="M-26 0C-24-30-12-34-11-52H11C12-34 24-30 26 0Z" fill={c} />
    <circle cy="-64" r="20" fill={c} />
    <path d="M-7-72a10 10 0 0 1 9-5" stroke="#fff" strokeWidth="5" fill="none" />
  </g>
);
const Tile = ({ x, y, s, c, t, f = K, r = 0 }: { x: number; y: number; s: number; c: string; t: string; f?: string; r?: number }) => (
  <g transform={`rotate(${r} ${x + s / 2} ${y + s / 2})`}>
    <rect x={x} y={y} width={s} height={s} rx={s * 0.16} fill={c} {...o} />
    <T x={x + s / 2} y={y + s * 0.74} s={s * 0.68} f={f}>{t}</T>
  </g>
);

export const SCENES: Record<string, (p: Inks) => ReactElement> = {
  'hand-cricket': (p) => (
    <g>
      <g transform="rotate(34 220 150)">
        <rect x="196" y="58" width="58" height="186" rx="18" fill="#e8b66b" {...o} />
        <path d="M225 66v168" stroke="#b97d33" strokeWidth="6" />
        <rect x="213" y="-26" width="24" height="88" rx="9" fill={B} {...o} />
        <path d="M213-6h24M213 12h24M213 30h24" {...line} strokeWidth="4" />
      </g>
      <Hand up={[true, true, true, true]} x={118} y={176} r={-9} k={1.12} />
      <circle cx="248" cy="246" r="31" fill={R} {...o} />
      <path d="M229 226c14 9 22 26 20 47M240 221c14 9 22 26 20 47" stroke={C} strokeWidth="4" strokeDasharray="6 6" fill="none" />
      <T x={30} y={232} s={70} f={p.pop} r={-8}>4!</T>
    </g>
  ),
  'name-place-animal-thing': () => (
    <g>
      <Page x={26} y={44} w={236} h={232} r={-5}>
        <path d="M85 46v228M144 46v228M203 46v228" stroke={R} strokeWidth="3.5" />
        {['N', 'P', 'A', 'T'].map((t, i) => <T key={t} x={55 + i * 59} y={84} s={42} f={[R, B, G, '#7450dd'][i]!}>{t}</T>)}
        {[['Meera', 'Mysuru', 'Monkey', 'Mug'], ['Sam', 'Surat', 'Snake', 'Spoon'], ['Ravi', 'Ranchi', 'Rat', 'Rope']].map((row, r) => row.map((w, i) => <T key={w} hand x={55 + i * 59} y={122 + r * 44} s={24}>{w}</T>))}
        <path d="M34 238c50-8 100 6 176-3" {...line} stroke={R} strokeWidth="5" />
      </Page>
      <Pencil x={196} y={250} r={42} k={0.92} />
    </g>
  ),
  'tic-tac-toe': (p) => (
    <g>
      <Page x={36} y={36} w={226} h={226} r={6} lines={false}>
        <path d="M112 54c2 70-2 130 1 194M187 52c-2 70 2 130-1 196M52 112c70 3 130-3 196 1M54 187c70-3 130 3 194-1" {...line} strokeWidth="8" />
        <path d="m64 62 34 34m0-34L64 96M133 133l34 34m0-34-34 34M204 204l32 32m0-32-32 32" {...line} stroke={R} strokeWidth="13" />
        <circle cx="220" cy="80" r="18" {...line} stroke={B} strokeWidth="13" />
        <circle cx="81" cy="219" r="18" {...line} stroke={B} strokeWidth="13" />
      </Page>
      <path d="M44 46 262 268" {...line} stroke={p.pop} strokeWidth="13" />
      <Pencil x={264} y={270} r={28} k={0.86} c={R} />
    </g>
  ),
  'dots-and-boxes': (p) => {
    const at = (i: number) => 42 + i * 54;
    return (
      <g>
        {([[0, 1, R], [1, 1, R], [1, 2, B], [2, 2, B], [3, 2, B], [2, 3, Y], [0, 3, R]] as const).map(([c, r, f]) => <rect key={`${c}${r}`} x={at(c)} y={at(r) - 6} width="54" height="54" fill={f} />)}
        <path d={`M${at(0)} ${at(1) - 6}h108v54h108v54h-54v54h-54v-54h-54v54h-54v-54h54v-54h-54Z`} fill="none" />
        <g stroke={C} strokeWidth="9" strokeLinecap="round">
          <path d={`M${at(0)} ${at(1) - 6}h108v54H${at(0)}ZM${at(1)} ${at(1) - 6}v108h162v-54H${at(1)}M${at(2)} ${at(2) - 6}v108h54v-108M${at(0)} ${at(3) - 6}h54v54h-54ZM${at(3)} ${at(0) - 6}h54`} fill="none" />
        </g>
        {[0, 1, 2, 3, 4].flatMap((x) => [0, 1, 2, 3, 4].map((y) => <circle key={`${x}${y}`} cx={at(x)} cy={at(y) - 6} r="11" fill={K} stroke={C} strokeWidth="4" />))}
        <T x={at(0) + 27} y={at(1) + 34} s={34} f={C}>M</T>
        <T x={at(3) + 27} y={at(2) + 34} s={34} f={C}>S</T>
        <Pencil x={at(4)} y={at(0)} r={36} k={0.7} c={p.pop} />
      </g>
    );
  },
  sos: (p) => (
    <g>
      <Tile x={18} y={150} s={104} c={C} t="S" f={R} r={-9} />
      <Tile x={98} y={92} s={112} c={p.pop} t="O" r={3} />
      <Tile x={190} y={34} s={96} c={C} t="S" f={R} r={10} />
      <path d="M24 262C110 210 200 130 284 40" {...line} stroke={K} strokeWidth="18" />
      <path d="M24 262C110 210 200 130 284 40" {...line} stroke={p.light} strokeWidth="8" />
      <circle cx="238" cy="222" r="40" fill={B} {...o} />
      <T x={238} y={239} s={44} f={C}>+1</T>
    </g>
  ),
  'rock-paper-scissors': () => (
    <g>
      <Hand up={[true, true, true, true]} thumb x={150} y={128} k={0.88} skin={1} sleeve={Y} />
      <Hand up={[false, false, false, false]} x={70} y={222} r={-14} k={0.95} skin={0} sleeve={R} />
      <Hand up={[true, true, false, false]} x={232} y={226} r={14} k={0.92} skin={2} sleeve={B} />
    </g>
  ),
  'dumb-charades': (p) => (
    <g>
      <path d="M60 310c0-70 34-96 90-96s90 26 90 96Z" fill={C} {...o} />
      <path d="M66 270h168M60 292h180M82 246h136" stroke={K} strokeWidth="10" />
      <circle cx="150" cy="144" r="72" fill={SKIN[2]} {...o} />
      <path d="M78 140c-6-66 40-92 74-92s78 28 70 92c-14-30-30-40-52-44-30 10-66 8-92 44Z" fill={K} />
      <circle cx="123" cy="146" r="17" fill="#fff" {...o} strokeWidth="5" /><circle cx="177" cy="146" r="17" fill="#fff" {...o} strokeWidth="5" />
      <circle cx="127" cy="143" r="7" fill={K} /><circle cx="181" cy="143" r="7" fill={K} />
      <path d="M132 188h36" {...line} strokeWidth="8" /><path d="M138 180v16M150 180v16M162 180v16" {...line} strokeWidth="5" />
      <Hand up={[true, true, true, true]} thumb x={42} y={210} r={-12} k={0.62} skin={2} sleeve={K} />
      <Hand up={[true, true, true, true]} x={258} y={210} r={12} k={0.62} skin={2} sleeve={K} />
      <T x={262} y={72} s={56} f={p.pop} r={12}>?!</T>
    </g>
  ),
  'word-chain': (p) => (
    <g>
      <path d="M232 82c34 4 34 34 6 40M66 148c-34 6-34 36-4 42M214 216c36 0 38 28 12 36" {...line} strokeWidth="10" />
      {([['appl', 'e', 30, 34, -6, C], ['eg', 'g', 96, 100, 4, p.light], ['goa', 't', 30, 166, -5, C], ['tige', 'r', 82, 232, 4, p.light]] as const).map(([w, z, x, y, r, c]) => {
        const len = w.length * 30;
        return (
          <g key={w} transform={`rotate(${r} ${x + 75} ${y + 28})`}>
            <rect x={x} y={y} width={len + 78} height="60" rx="30" fill={c} {...o} />
            <circle cx={x + len + 48} cy={y + 30} r="22" fill={R} />
            <text x={x + 20} y={y + 43} fontSize="44" fill={K} textLength={len} lengthAdjust="spacingAndGlyphs" style={{ fontFamily: 'var(--font-display)', fontWeight: 800 }}>{w}</text>
            <T x={x + len + 48} y={y + 43} s={40} f={C}>{z}</T>
          </g>
        );
      })}
    </g>
  ),
  'snake-and-ladder': (p) => (
    <g>
      <g transform="rotate(-7 150 150)">
        <rect x="22" y="26" width="256" height="256" rx="8" fill={C} {...o} />
        {Array.from({ length: 25 }, (_, i) => (i % 2 ? <rect key={i} x={26 + (i % 5) * 49.6} y={30 + Math.floor(i / 5) * 49.6} width="49.6" height="49.6" fill={i % 3 ? p.light : Y} /> : null))}
        <T x={52} y={66} s={26}>100</T><T x={252} y={266} s={26}>1</T>
        <g {...o} strokeWidth="10"><path d="M60 262 104 78M100 268l44-184" stroke={K} strokeWidth="18" /><path d="M60 262 104 78M100 268l44-184M68 232l40 7M76 196l40 7M85 160l40 7M93 124l40 7" stroke="#b9713a" /></g>
      </g>
      <path d="M252 60c-66-26-96 22-56 58s78 40 40 82-88 16-94 66" fill="none" stroke={K} strokeWidth="46" strokeLinecap="round" />
      <path d="M252 60c-66-26-96 22-56 58s78 40 40 82-88 16-94 66" fill="none" stroke={R} strokeWidth="34" strokeLinecap="round" />
      <path d="M252 60c-66-26-96 22-56 58s78 40 40 82-88 16-94 66" fill="none" stroke={Y} strokeWidth="12" strokeDasharray="1 26" strokeLinecap="round" />
      <ellipse cx="252" cy="62" rx="36" ry="28" fill={R} {...o} transform="rotate(14 252 62)" />
      <circle cx="250" cy="52" r="8" fill="#fff" /><circle cx="268" cy="58" r="8" fill="#fff" /><circle cx="252" cy="53" r="4" fill={K} /><circle cx="270" cy="59" r="4" fill={K} />
      <path d="M284 74l18 6-4 8M302 80l6-6" stroke={K} strokeWidth="5" fill="none" />
    </g>
  ),
  'memory-cards': (p) => (
    <g>
      {([[60, 60, -20, p.deep], [98, 42, -4, C], [140, 58, 14, C]] as const).map(([x, y, r, c], i) => (
        <g key={i} transform={`rotate(${r} ${x + 58} ${y + 180})`}>
          <rect x={x + 7} y={y + 8} width="124" height="176" rx="16" fill={K} opacity=".28" />
          <rect x={x} y={y} width="124" height="176" rx="16" fill={c} {...o} />
          {i === 0 && <><rect x={x + 14} y={y + 14} width="96" height="148" rx="8" fill="none" stroke={Y} strokeWidth="4" />{[0, 1, 2, 3].flatMap((a) => [0, 1, 2].map((b) => <path key={`${a}${b}`} d={`m${x + 34 + b * 28} ${y + 28 + a * 34} 10 12-10 12-10-12Z`} fill={Y} />))}</>}
          {i > 0 && <path d={`M${x + 62} ${y + 134}C${x - 2} ${y + 92} ${x + 22} ${y + 40} ${x + 62} ${y + 70}c40-30 64 22 0 64Z`} fill={R} {...o} />}
          {i > 0 && <><circle cx={x + 22} cy={y + 24} r="8" fill={R} /><circle cx={x + 102} cy={y + 152} r="8" fill={R} /></>}
        </g>
      ))}
      <path d="M40 40l8 16 16 8-16 8-8 16-8-16-16-8 16-8ZM266 226l6 13 13 6-13 6-6 13-6-13-13-6 13-6Z" fill={Y} {...o} strokeWidth="5" />
    </g>
  ),
  hangman: (p) => (
    <g>
      <rect x="20" y="30" width="260" height="204" rx="10" fill="#b9713a" {...o} />
      <rect x="36" y="46" width="228" height="172" rx="4" fill="#24463d" {...o} strokeWidth="4" />
      <g stroke={C} strokeWidth="7" strokeLinecap="round" fill="none">
        <circle cx="86" cy="86" r="17" /><path d="M86 104v42M86 116 60 98M86 116l26-20M86 146l-18 32M86 146l18 32" />
        <path d="M80 90c4 5 8 5 12 0" strokeWidth="4" />
        <path d="M138 176h22M170 176h22M202 176h22M234 176h16" />
      </g>
      <T x={149} y={168} s={44} f={p.pop}>P</T><T x={181} y={168} s={44} f={p.pop}>L</T><T x={213} y={168} s={44} f={p.pop}>A</T>
      <T hand x={196} y={98} s={30} f="#f59aa5">b  e  x</T><path d="M150 88l22 8M184 88l18 8M214 88l20 8" stroke="#f59aa5" strokeWidth="4" />
      <rect x="44" y="234" width="66" height="22" rx="8" fill={C} {...o} /><rect x="196" y="230" width="60" height="28" rx="6" fill={R} {...o} />
    </g>
  ),
  'would-you-rather': (p) => (
    <g>
      <rect x="138" y="40" width="26" height="290" rx="6" fill="#b9713a" {...o} />
      <path d="M96 66h162l32 36-32 36H96Z" fill={C} {...o} /><path d="M206 160H46l-32 36 32 36h160Z" fill={p.pop} {...o} />
      <T x={184} y={117} s={44}>THIS</T><T x={122} y={211} s={44} f={C}>THAT</T>
      <circle cx="151" cy="36" r="17" fill={B} {...o} />
      <path d="M116 300c4-22 66-22 70 0" fill={G} {...o} />
    </g>
  ),
  'twenty-questions': (p) => (
    <g>
      <path d="M150 24c74 0 126 42 126 98s-52 98-126 98c-14 0-28-2-40-5l-52 40 10-58c-28-18-44-44-44-75 0-56 52-98 126-98Z" fill={C} {...o} />
      <path d="M112 104c0-24 16-40 40-40s42 15 42 37c0 30-36 28-36 54" fill="none" stroke={K} strokeWidth="34" strokeLinecap="round" />
      <path d="M112 104c0-24 16-40 40-40s42 15 42 37c0 30-36 28-36 54" fill="none" stroke={R} strokeWidth="21" strokeLinecap="round" />
      <circle cx="158" cy="188" r="15" fill={R} {...o} />
      <g transform="rotate(-10 72 262)"><rect x="24" y="236" width="98" height="52" rx="14" fill={G} {...o} /><T x={73} y={274} s={36} f={C}>YES</T></g>
      <g transform="rotate(8 226 258)"><rect x="182" y="230" width="86" height="52" rx="14" fill={p.pop} {...o} /><T x={225} y={268} s={36}>NO</T></g>
    </g>
  ),
  tambola: (p) => {
    const n = [['4', '', '21', '', '47'], ['', '13', '', '36', '52'], ['8', '', '29', '40', '']];
    return (
      <g>
        <g transform="rotate(-8 150 200)">
          <rect x="24" y="122" width="262" height="150" rx="10" fill={K} opacity=".28" />
          <rect x="16" y="112" width="262" height="150" rx="10" fill={C} {...o} />
          {n.map((row, r) => row.map((v, c) => (
            <g key={`${r}${c}`}>
              <rect x={28 + c * 48} y={126 + r * 42} width="46" height="40" fill={v ? '#fff' : p.light} stroke={K} strokeWidth="3" />
              {v && <T x={51 + c * 48} y={156 + r * 42} s={27}>{v}</T>}
            </g>
          )))}
          {[[51, 146], [147, 146], [99, 188]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="19" fill="none" stroke={R} strokeWidth="7" />)}
        </g>
        {([[74, 66, 38, B, '63'], [160, 54, 44, Y, '7'], [240, 74, 34, G, '88']] as const).map(([x, y, r, c, t]) => (
          <g key={t}><circle cx={x} cy={y} r={r} fill={c} {...o} /><circle cx={x} cy={y} r={r * 0.62} fill="#fff" stroke={K} strokeWidth="4" /><T x={x} y={y + r * 0.26} s={r * 0.78}>{t}</T></g>
        ))}
      </g>
    );
  },
  ludo: () => (
    <g>
      <g transform="translate(150 178) rotate(45) scale(1 1)">
        <rect x="-108" y="-108" width="216" height="216" rx="10" fill={C} {...o} />
        {([[-104, -104, G], [18, -104, Y], [-104, 18, R], [18, 18, B]] as const).map(([x, y, c]) => <g key={c}><rect x={x} y={y} width="86" height="86" rx="8" fill={c} stroke={K} strokeWidth="4" /><rect x={x + 18} y={y + 18} width="50" height="50" rx="12" fill="#fff" stroke={K} strokeWidth="4" /></g>)}
        <path d="M-18-108v216M18-108v216M-108-18h216M-108 18h216M0-104V-18M0 18v86M-104 0h86M18 0h86" stroke={K} strokeWidth="3" />
        <path d="m-18-18 36 36M18-18l-36 36" stroke={K} strokeWidth="4" />
      </g>
      <Pawn x={88} y={170} c={R} k={1.05} /><Pawn x={212} y={222} c={B} k={1.1} />
      <Die x={170} y={74} s={84} r={18} />
      <path d="M112 44c-10 4-16 10-20 18M230 40c8 6 12 12 14 20" {...line} stroke={C} />
    </g>
  ),
  'paper-football': (p) => (
    <g>
      <rect x="46" y="34" width="208" height="244" rx="4" fill="#fffdf6" {...o} />
      {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${72 + i * 26} 36v240`} stroke="#c4d6ee" strokeWidth="2.5" />).slice(0, 7)}
      {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M48 ${60 + i * 26}h204`} stroke="#c4d6ee" strokeWidth="2.5" />).slice(0, 9)}
      <path d="M48 156h204" stroke={G} strokeWidth="5" /><circle cx="150" cy="156" r="30" fill="none" stroke={G} strokeWidth="5" />
      <path d="M116 34V12h68v22M116 278v20h68v-20" fill={p.light} {...o} />
      <path d="M150 156l26 26-26 26-26-26-26-26 26-26 26-26-26-26 26-26 26-26" {...line} stroke={R} strokeWidth="8" />
      <path d="M176 78 150 52V22" {...line} stroke={R} strokeWidth="8" strokeDasharray="2 14" />
      <circle cx="176" cy="78" r="24" fill="#fff" {...o} /><path d="m176 67 11 8-4 13h-14l-4-13Z" fill={K} />
      <Pencil x={218} y={250} r={38} k={0.62} c={B} />
    </g>
  ),
  'chinese-whispers': (p) => (
    <g>
      <path d="M92 118c60 80 80-50 126 66" {...line} stroke={K} strokeWidth="13" /><path d="M92 118c60 80 80-50 126 66" {...line} stroke={C} strokeWidth="5" />
      <g transform="rotate(-24 70 96)"><rect x="22" y="52" width="86" height="96" rx="8" fill={R} {...o} /><ellipse cx="65" cy="54" rx="43" ry="15" fill={K} {...o} /><path d="M24 88h82M24 112h82" stroke={C} strokeWidth="7" /></g>
      <g transform="rotate(156 232 206)"><rect x="188" y="160" width="86" height="96" rx="8" fill={Y} {...o} /><ellipse cx="231" cy="162" rx="43" ry="15" fill={K} {...o} /><path d="M190 196h82M190 220h82" stroke={C} strokeWidth="7" /></g>
      <g><path d="M136 34h132v52h-94l-22 18 2-18h-18Z" fill={C} {...o} /><T hand x={202} y={72} s={36}>mango</T></g>
      <g><path d="M28 206h124v52H76l-14 20-4-20H28Z" fill={p.light} {...o} /><T hand x={90} y={244} s={36}>tango?</T></g>
    </g>
  ),
  'truth-or-dare': (p) => (
    <g>
      <ellipse cx="150" cy="188" rx="128" ry="92" fill={p.deep} {...o} /><ellipse cx="150" cy="180" rx="128" ry="90" fill="#e8b66b" {...o} />
      <ellipse cx="150" cy="180" rx="96" ry="64" fill="none" stroke="#b9713a" strokeWidth="5" strokeDasharray="16 14" />
      <g transform="rotate(58 150 170)" {...o}>
        <path d="M128 90h44v18c0 18 18 24 18 48v84c0 10-8 16-18 16h-44c-10 0-18-6-18-16v-84c0-24 18-30 18-48Z" fill={G} />
        <rect x="126" y="70" width="48" height="24" rx="6" fill={Y} />
        <rect x="110" y="166" width="80" height="48" fill={C} /><path d="M124 116c-2 14-6 20-6 34" stroke="#bff0d6" strokeWidth="8" />
      </g>
      <path d="M48 92c24-40 74-60 122-52" {...line} stroke={C} strokeWidth="9" /><path d="m154 24 20 17-20 18" {...line} stroke={C} strokeWidth="9" />
      <T x={52} y={62} s={46} f={C} r={-14}>?</T><T x={258} y={78} s={54} f={p.pop} r={12}>!</T>
    </g>
  ),
  antakshari: (p) => (
    <g>
      <g transform="rotate(-8 150 170)">
        <rect x="34" y="92" width="248" height="160" rx="14" fill={K} opacity=".28" />
        <rect x="26" y="82" width="248" height="160" rx="14" fill={K} {...o} /><rect x="44" y="98" width="212" height="96" rx="8" fill={C} />
        <rect x="44" y="98" width="212" height="26" fill={R} /><T hand x={150} y={120} s={26} f="#fff">Side A: hits of ’98</T>
        <rect x="80" y="134" width="140" height="48" rx="24" fill={p.light} {...o} strokeWidth="5" />
        {[106, 194].map((x) => <g key={x}><circle cx={x} cy="158" r="17" fill="#fff" {...o} strokeWidth="5" />{[0, 60, 120].map((a) => <path key={a} d={`M${x - 11} 158h22`} stroke={K} strokeWidth="4" transform={`rotate(${a} ${x} 158)`} />)}</g>)}
        <path d="M84 240 96 208h108l12 32Z" fill="#33406f" {...o} strokeWidth="5" />
      </g>
      <g {...o}><path d="M58 78V28l46-12v50" fill="none" strokeWidth="9" /><ellipse cx="46" cy="80" rx="15" ry="11" fill={Y} /><ellipse cx="92" cy="68" rx="15" ry="11" fill={Y} /><path d="M58 40l46-12" strokeWidth="9" /></g>
      <g {...o}><path d="M250 74V30c14 4 20 12 18 26" fill="none" strokeWidth="8" /><ellipse cx="238" cy="76" rx="14" ry="10" fill={C} /></g>
    </g>
  ),
  'guess-the-drawing': (p) => (
    <g>
      <rect x="40" y="250" width="16" height="70" fill="#b9713a" {...o} /><rect x="242" y="250" width="16" height="70" fill="#b9713a" {...o} />
      <rect x="24" y="36" width="252" height="216" rx="8" fill="#fffdf6" {...o} />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M96 116 84 72l34 20c12-4 28-4 40 0l34-20-12 44c10 14 12 34 4 50-10 20-30 28-46 28s-36-8-46-28c-8-16-6-36 4-50Z" stroke={R} strokeWidth="9" />
        <path d="M116 132v10M160 132v10M132 158l6 6 6-6M138 164v6c-4 8-12 8-16 2M138 170c4 8 12 8 16 2" stroke={K} strokeWidth="7" />
        <path d="M60 140l30 6M58 166l32-4M216 140l-30 6M218 166l-32-4" stroke={B} strokeWidth="6" />
        <path d="M182 186c30 20 50 4 44-20" stroke={R} strokeWidth="9" />
      </g>
      <T hand x={150} y={236} s={36} f="#7a86ad">c _ _</T>
      <Pencil x={230} y={164} r={32} k={0.95} c={p.pop} />
      {[R, Y, G, '#7450dd'].map((c, i) => <circle key={c} cx={52 + i * 32} cy="58" r="11" fill={c} stroke={K} strokeWidth="4" />)}
    </g>
  ),
  carrom: () => (
    <g>
      <g transform="rotate(-6 150 156)">
        <rect x="18" y="24" width="264" height="264" rx="16" fill="#5b3116" {...o} /><rect x="42" y="48" width="216" height="216" fill="#f0c987" {...o} strokeWidth="4" />
        {[[56, 62], [244, 62], [56, 250], [244, 250]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="17" fill={K} />)}
        <path d="M84 82h132M84 94h132M84 218h132M84 230h132M76 90v132M88 90v132M212 90v132M224 90v132" stroke={R} strokeWidth="3" />
        <circle cx="150" cy="156" r="48" fill="none" stroke={R} strokeWidth="4" /><circle cx="150" cy="156" r="40" fill="none" stroke={K} strokeWidth="3" />
        {Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3; return <circle key={i} cx={150 + 27 * Math.cos(a)} cy={156 + 27 * Math.sin(a)} r="13" fill={i % 2 ? K : C} stroke={K} strokeWidth="4" />; })}
        <circle cx="150" cy="156" r="13" fill={R} stroke={K} strokeWidth="4" />
        <path d="M118 236 236 86" stroke={K} strokeWidth="4" strokeDasharray="4 12" strokeLinecap="round" />
      </g>
      <circle cx="122" cy="236" r="27" fill={Y} {...o} /><circle cx="122" cy="236" r="14" fill="none" stroke={R} strokeWidth="5" />
      <Hand up={[true, false, false, false]} x={66} y={306} r={34} k={0.7} skin={1} sleeve={B} />
    </g>
  ),
  goli: (p) => (
    <g>
      <ellipse cx="150" cy="216" rx="140" ry="72" fill="none" stroke={C} strokeWidth="7" strokeDasharray="16 14" />
      {([[108, 128, 74, G, Y], [216, 176, 52, R, C], [74, 232, 36, Y, R], [166, 256, 30, p.light, '#fff'], [232, 74, 32, '#7450dd', '#ffb3d1']] as const).map(([x, y, r, a, b]) => (
        <g key={`${x}`}>
          <ellipse cx={x + r * 0.16} cy={y + r * 0.98} rx={r * 0.86} ry={r * 0.2} fill={K} opacity=".35" />
          <circle cx={x} cy={y} r={r} fill={a} {...o} />
          <path d={`M${x - r * 0.72} ${y + r * 0.2}C${x - r * 0.3} ${y - r * 0.7} ${x + r * 0.3} ${y + r * 0.9} ${x + r * 0.74} ${y - r * 0.24}C${x + r * 0.3} ${y + r * 0.2} ${x - r * 0.1} ${y - r * 0.8} ${x - r * 0.72} ${y + r * 0.2}Z`} fill={b} />
          <ellipse cx={x - r * 0.38} cy={y - r * 0.5} rx={r * 0.26} ry={r * 0.15} fill="#fff" transform={`rotate(-34 ${x - r * 0.38} ${y - r * 0.5})`} />
        </g>
      ))}
    </g>
  ),
  stapoo: (p) => (
    <g>
      <path d="M96 292 122 40h56l26 252Z" fill={p.deep} opacity=".35" />
      {([[1, 100, 236, 100, 54], [2, 104, 184, 92, 50], [3, 58, 136, 92, 46], [4, 152, 136, 92, 46], [5, 112, 92, 78, 42], [6, 78, 52, 72, 38], [7, 152, 52, 72, 38]] as const).map(([n, x, y, w, h]) => (
        <g key={n}><rect x={x} y={y} width={w} height={h} rx="4" fill={n === 5 ? R : n % 2 ? '#fff' : C} {...o} /><T x={x + w / 2} y={y + h * 0.78} s={h * 0.76} f={n === 5 ? C : K}>{n}</T></g>
      ))}
      <path d="M98 52a52 40 0 0 1 104 0Z" fill={B} {...o} /><T x={150} y={44} s={24} f={C}>HOME</T>
      <path d="M214 246c8-16 40-18 52-6s4 32-20 34-40-12-32-28Z" fill="#8b93ad" {...o} />
      <path d="M232 220c-8-36-30-60-58-70" {...line} stroke={K} strokeDasharray="3 13" />
    </g>
  ),
  kabaddi: (p) => (
    <g>
      <path d="M-60 262h420v60H-60Z" fill={p.deep} /><path d="M150 262 120 322" stroke={C} strokeWidth="7" />
      <Limb d="M196 176 172 228 190 276" c={SKIN[1]} /><Limb d="M214 176 250 220 246 278" c={SKIN[1]} />
      <Limb d="M206 108 168 128 138 112" c={SKIN[1]} w={16} /><Limb d="M206 108 206 172" c={B} w={42} /><Limb d="M200 180h22" c={K} w={26} />
      <Limb d="M212 110 246 132 268 110" c={SKIN[1]} w={16} /><Head x={204} y={66} skin={1} />
      <Limb d="M82 196 122 236 108 284" c={SKIN[0]} /><Limb d="M72 198 40 236 14 276" c={SKIN[0]} />
      <Limb d="M96 128 134 150 166 150" c={SKIN[0]} w={16} /><Limb d="M94 132 78 190" c={Y} w={42} /><Limb d="M70 200h20" c={K} w={26} />
      <Limb d="M88 130 48 120 30 92" c={SKIN[0]} w={16} /><Head x={112} y={90} skin={0} band={C} />
      <g transform="rotate(-9 70 46)"><path d="M14 20h112v44H70l-14 18-2-18H14Z" fill={C} {...o} /><T hand x={70} y={53} s={29}>kabaddi…</T></g>
    </g>
  ),
  'kho-kho': (p) => (
    <g>
      <path d="M-60 250h420v70H-60Z" fill={p.deep} /><path d="M-60 268h420" stroke={C} strokeWidth="6" />
      <rect x="250" y="62" width="24" height="206" rx="8" fill="#e8b66b" {...o} />
      {[196, 146].map((x, i) => (
        <g key={x}><Limb d={`M${x} 226 ${x - 18} 262 ${x + 16} 268`} c={SKIN[(i + 1) as 1 | 2]} w={15} /><Limb d={`M${x + 4} 192v32`} c={i ? R : R} w={32} /><Limb d={`M${x + 2} 196 ${x - 14} 240`} c={SKIN[(i + 1) as 1 | 2]} w={11} /><Head x={x + 4} y={158} r={19} skin={(i + 1) as 1 | 2} /></g>
      ))}
      <Limb d="M66 172 104 204 88 254" c={SKIN[0]} /><Limb d="M58 174 26 206 4 190" c={SKIN[0]} />
      <Limb d="M84 106 118 130 146 116" c={SKIN[0]} w={16} /><Limb d="M80 108 62 166" c={Y} w={40} /><Limb d="M54 176h20" c={K} w={26} />
      <Limb d="M76 108 38 104 26 132" c={SKIN[0]} w={16} /><Head x={98} y={68} skin={0} band={R} />
      <g transform="rotate(6 196 62)"><path d="M150 30h92l-6 22 12 20-14 18h-84l8-20-12-18Z" fill={C} {...o} /><T x={196} y={74} s={36} f={R}>KHO!</T></g>
    </g>
  ),
  lagori: (p) => (
    <g>
      <path d="M-60 268h420v50H-60Z" fill={p.deep} />
      {([[78, 238, 150, '#e8b66b'], [88, 208, 128, C], [98, 180, 112, '#e08a4a'], [104, 153, 96, '#cdd5e6']] as const).map(([x, y, w, c]) => <rect key={y} x={x} y={y} width={w} height="34" rx="15" fill={c} {...o} />)}
      <rect x="150" y="112" width="84" height="32" rx="14" fill={Y} {...o} transform="rotate(20 190 128)" /><rect x="198" y="70" width="70" height="29" rx="13" fill="#e8b66b" {...o} transform="rotate(38 232 84)" /><rect x="122" y="52" width="58" height="26" rx="12" fill={C} {...o} transform="rotate(-24 150 64)" />
      <circle cx="82" cy="116" r="34" fill={R} {...o} /><path d="M56 96c20 4 40 22 44 46M106 92c-18 6-34 24-38 48" stroke={C} strokeWidth="5" fill="none" />
      <path d="M8 84l34 14M4 116h34M14 150l28-10" {...line} stroke={C} strokeWidth="8" />
      <path d="m126 98 8-18 6 20 18-4-12 16 14 12-20 2" fill={Y} {...o} strokeWidth="4" />
    </g>
  ),
  'connect-four': (p) => (
    <g>
      <circle cx="178" cy="36" r="24" fill={p.pop} {...o} /><path d="M178 70v14" {...line} stroke={K} strokeDasharray="2 12" />
      <rect x="22" y="88" width="256" height="190" rx="18" fill={B} {...o} />
      {[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4].map((c) => {
        const v = ['.....', '...R.', '.YRY.', 'YRYRR'][r]![c];
        const win = (r === 3 && c === 1) || (r === 2 && c === 2) || (r === 1 && c === 3);
        return <g key={`${r}${c}`}><circle cx={54 + c * 48} cy={114 + r * 46} r="19" fill={v === 'R' ? R : v === 'Y' ? Y : '#173a9c'} stroke={K} strokeWidth="5" />{win && <circle cx={54 + c * 48} cy={114 + r * 46} r="8" fill="none" stroke={C} strokeWidth="5" />}</g>;
      }))}
      <path d="M30 278v26M270 278v26" {...line} strokeWidth="14" />
    </g>
  ),
  'type-racer': (p) => (
    <g>
      <g transform="translate(0 214)">{['T', 'Y', 'P', 'E', '!'].map((t, i) => <g key={t}><rect x={-4 + i * 63} y={i % 2 ? 12 : 4} width="58" height="58" rx="12" fill={i === 4 ? R : C} {...o} /><rect x={4 + i * 63} y={(i % 2 ? 12 : 4) + 4} width="42" height="40" rx="8" fill="#fff" opacity={i === 4 ? 0.2 : 0.9} /><T x={25 + i * 63} y={(i % 2 ? 12 : 4) + 38} s={32} f={i === 4 ? C : K}>{t}</T></g>)}</g>
      <g transform="translate(4 -4)">
        <path d="M66 184V96c0-22 14-34 36-34h86c20 0 32 8 40 26l22 50c10 4 16 12 16 24v22Z" fill={Y} {...o} />
        <path d="M66 98c0-22 14-36 36-36h86c14 0 24 4 32 14H72Z" fill={K} />
        <path d="M84 92h62v52H84ZM160 92h52l20 48h-72Z" fill="#bfe4ff" {...o} /><path d="M66 158h200" stroke={G} strokeWidth="14" />
        <path d="M66 184h200" {...line} />
        <circle cx="110" cy="190" r="25" fill={K} /><circle cx="110" cy="190" r="10" fill={C} /><circle cx="226" cy="190" r="25" fill={K} /><circle cx="226" cy="190" r="10" fill={C} />
        <circle cx="258" cy="150" r="9" fill="#fff" {...o} strokeWidth="4" />
      </g>
      <path d="M8 84h42M-4 116h46M14 150h32" {...line} stroke={p.pop} strokeWidth="9" />
    </g>
  ),
  'typing-test': (p) => (
    <g>
      <g transform="rotate(-6 150 222)">
        <rect x="8" y="150" width="284" height="138" rx="18" fill={K} {...o} />
        {['QWERTYU', 'ASDFGH', 'ZXCVB'].map((row, r) => [...row].map((k, c) => <g key={k}><rect x={22 + c * 37 + r * 16} y={162 + r * 38} width="33" height="33" rx="8" fill={k === 'F' ? R : k === 'T' ? Y : C} /><T x={38.5 + c * 37 + r * 16} y={186 + r * 38} s={21} f={k === 'F' ? C : K}>{k}</T></g>))}
      </g>
      <rect x="138" y="14" width="28" height="22" rx="5" fill={Y} {...o} /><path d="m206 46 14-12" {...line} strokeWidth="11" />
      <circle cx="152" cy="98" r="64" fill={C} {...o} /><path d="M152 98V48A50 50 0 0 1 199 115Z" fill={p.light} /><path d="M152 98V52M152 98l30 12" {...line} stroke={R} strokeWidth="9" /><circle cx="152" cy="98" r="8" fill={K} />
      {[0, 90, 180, 270].map((a) => <path key={a} d="M152 42v9" {...line} transform={`rotate(${a} 152 98)`} />)}
    </g>
  ),
  'wordle-race': () => {
    const rows = [['T', 'R', 'A', 'I', 'N'], ['C', 'H', 'A', 'L', 'K'], ['C', 'L', 'A', 'S', 'S']];
    const col = ['bbybb', 'gbgyb', 'ggggg'];
    return (
      <g transform="rotate(-5 150 160)">
        {rows.map((row, r) => row.map((l, c) => {
          const k = r === 0 && c === 2 ? 'g' : col[r]![c];
          return <Tile key={`${r}${c}`} x={10 + c * 57} y={60 + r * 64 - (r === 2 ? Math.sin((c / 4) * Math.PI) * 14 : 0)} s={52} c={k === 'g' ? (r === 2 ? Y : '#9be7b9') : k === 'y' ? '#ffe48f' : C} t={l} />;
        }))}
        <rect x="10" y="252" width="52" height="42" rx="8" fill="none" {...o} stroke={C} strokeDasharray="8 10" /><rect x="67" y="252" width="52" height="42" rx="8" fill="none" {...o} stroke={C} strokeDasharray="8 10" /><rect x="124" y="252" width="52" height="42" rx="8" fill="none" {...o} stroke={C} strokeDasharray="8 10" />
      </g>
    );
  },
  'sequence-memory': (p) => (
    <g>
      <rect x="34" y="42" width="232" height="232" rx="34" fill={K} {...o} />
      {Array.from({ length: 9 }, (_, i) => {
        const [x, y] = [54 + (i % 3) * 66, 62 + Math.floor(i / 3) * 66];
        const on = { 1: Y, 3: '#ff8f7d', 8: '#8fe6b6' }[i as 1 | 3 | 8];
        return <g key={i}>{on && <rect x={x - 9} y={y - 9} width="78" height="78" rx="22" fill={on} opacity=".35" />}<rect x={x} y={y} width="60" height="60" rx="15" fill={on ?? p.deep} stroke={on ? '#fff' : '#6d50c9'} strokeWidth="5" /></g>;
      })}
      <path d="M150 92C110 96 96 120 86 152M100 172c30 6 90 20 124 40" {...line} stroke="#fff" strokeWidth="6" strokeDasharray="2 13" />
      <T x={150} y={104} s={34}>1</T><T x={84} y={170} s={34}>2</T><T x={216} y={236} s={34}>3</T>
    </g>
  ),
  'trump-cards': (p) => (
    <g>
      {([[-26, G], [-9, B], [8, '#7450dd']] as const).map(([r, c]) => <g key={r} transform={`rotate(${r} 150 330)`}><rect x="88" y="60" width="128" height="178" rx="14" fill={c} {...o} /><rect x="98" y="70" width="108" height="158" rx="8" fill="none" stroke={C} strokeWidth="4" /></g>)}
      <g transform="rotate(24 150 330)">
        <rect x="94" y="54" width="134" height="188" rx="14" fill={C} {...o} /><rect x="106" y="66" width="110" height="86" rx="6" fill={p.bg} {...o} strokeWidth="4" />
        <path d="M124 136V96l19 18 18-26 18 26 19-18v40Z" fill={Y} {...o} strokeWidth="5" />
        {[0, 1, 2].map((i) => <g key={i}><rect x="108" y={164 + i * 23} width="62" height="13" rx="4" fill={K} opacity={i ? 0.35 : 1} /><rect x="178" y={164 + i * 23} width="36" height="13" rx="4" fill={i ? '#cdd5e6' : R} /></g>)}
      </g>
      <path d="M48 44l10 20 20 9-20 9-10 20-10-20-20-9 20-9Z" fill={Y} {...o} strokeWidth="5" />
    </g>
  ),
};
````

**components/GameCover.tsx**

````tsx
import { useRef, type PointerEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import { CARD_STATS, CARD_STAT_LABELS, cardFor, type CardStat, type GameMeta } from '@recess/shared';
import { C, INKS, K, SCENES } from './art/scenes';

/** Printed backgrounds, one per shelf, so you can tell a word game from a playground game at a glance. */
const BACK: Record<string, (light: string, deep: string) => string> = {
  playground: (l) => `repeating-conic-gradient(from 0deg at 50% 62%, ${l}66 0 7.5deg, transparent 7.5deg 15deg)`,
  board: (_l, d) => `repeating-conic-gradient(${d}3d 0 25%, transparent 0 50%) 50% 50% / 22cqw 22cqw`,
  paper: (l) => `linear-gradient(${l}80 0.7cqw, transparent 0.7cqw) 0 0 / 9cqw 9cqw, linear-gradient(90deg, ${l}80 0.7cqw, transparent 0.7cqw) 0 0 / 9cqw 9cqw`,
  word: (l) => `repeating-linear-gradient(${l}80 0 0.8cqw, transparent 0.8cqw 9cqw)`,
  party: (l) => `radial-gradient(${l}b0 1.7cqw, transparent 1.9cqw) 0 0 / 11cqw 11cqw, radial-gradient(${l}b0 1.7cqw, transparent 1.9cqw) 5.5cqw 5.5cqw / 11cqw 11cqw`,
};

/** Only the picture: fills whatever box it's given. */
export function GameArt({ meta, className, children }: { meta: Pick<GameMeta, 'id' | 'accent' | 'category'>; className?: string; children?: ReactNode }) {
  const p = INKS[meta.accent] ?? INKS.blue!;
  return (
    <div aria-hidden className={clsx('@container relative overflow-hidden', className)} style={{ backgroundColor: p.bg }}>
      <div className="absolute inset-0" style={{ background: BACK[meta.category]?.(p.light, p.deep) }} />
      <svg viewBox="0 0 300 300" className="cover-art absolute inset-x-0 bottom-0 m-auto h-full w-full overflow-visible">{SCENES[meta.id]?.(p)}</svg>
      {children}
    </div>
  );
}

/** Small square of the picture, for headers and lists. */
export const GameThumb = ({ meta, className }: { meta: GameMeta; className?: string }) => <GameArt meta={meta} className={clsx('shrink-0 rounded-xl ring-2 ring-[#17204a]', className ?? 'size-12')} />;

export type Foil = 0 | 1 | 2 | 3;

/** The card leans towards the pointer. Written straight to CSS variables, so nothing re-renders. */
function useLean() {
  const ref = useRef<HTMLElement>(null);
  return {
    ref,
    onPointerMove(e: PointerEvent) {
      if (e.pointerType !== 'mouse' || !ref.current) return;
      const r = ref.current.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      ref.current.style.setProperty('--rx', `${(-y * 14).toFixed(1)}deg`);
      ref.current.style.setProperty('--ry', `${(x * 16).toFixed(1)}deg`);
      ref.current.style.setProperty('--px', `${((x + 0.5) * 100).toFixed(0)}%`);
      ref.current.style.setProperty('--py', `${((y + 0.5) * 100).toFixed(0)}%`);
    },
    onPointerLeave() {
      for (const v of ['--rx', '--ry']) ref.current?.style.removeProperty(v);
    },
  };
}

/** Longer names get smaller letters, set on up to three lines. */
function titleSize(name: string) {
  const wide = (w: string) => [...w].reduce((n, c) => n + (/[mwMW]/.test(c) ? 1.45 : /[il1 ]/.test(c) ? 0.62 : 1), 0);
  const longest = Math.max(...name.split(' ').map(wide));
  const lines = name.split(' ').length;
  return Math.min(19, 122 / Math.max(longest, 5), lines > 3 ? 13 : lines === 3 ? 15 : 19);
}

/**
 * A game as a printed collectible card: sign-painter lettering over a full picture, with the
 * card number and the two facts people ask about. `foil` is earned by playing (see the album).
 */
export function GameCover({ meta, tilt = 0, compact, badge, foil = 0, stats, pick, picked, won, still }: { meta: GameMeta; tilt?: number; compact?: boolean; badge?: ReactNode; foil?: Foil; stats?: boolean; pick?: (s: CardStat) => void; picked?: CardStat | null; won?: boolean; still?: boolean }) {
  const p = INKS[meta.accent] ?? INKS.blue!;
  const lean = useLean();
  const card = cardFor(meta.id);
  const size = titleSize(meta.name);
  return (
    <article ref={lean.ref} onPointerMove={still ? undefined : lean.onPointerMove} onPointerLeave={lean.onPointerLeave} className={clsx('cover @container group relative select-none', still && 'cover-still')} style={{ '--tilt': `${tilt}deg` } as React.CSSProperties}>
      <div className={clsx('cover-body relative overflow-hidden', foil > 0 && `foil foil-${foil}`)} style={{ aspectRatio: compact ? '1 / 1.12' : stats ? '5 / 7.7' : '5 / 7' }}>
        <div className="cover-face absolute flex flex-col overflow-hidden" style={{ inset: '3.4cqw', borderRadius: '5cqw', backgroundColor: p.bg }}>
          <div className="absolute inset-0" style={{ background: BACK[meta.category]?.(p.light, p.deep) }} />
          {/* Lettering */}
          <p className="cover-title relative z-10 px-[5cqw] pt-[5.5cqw]" style={{ fontSize: `${size}cqw`, color: C, ['--edge' as string]: K }}>
            {meta.name}
          </p>
          {/* Picture */}
          <div className="relative min-h-0 flex-1">
            <svg viewBox="0 0 300 300" preserveAspectRatio="xMidYMax meet" className="cover-art absolute inset-0 size-full overflow-visible" aria-hidden>{SCENES[meta.id]?.(p)}</svg>
          </div>
          {stats && card ? (
            <ul className="relative z-10 grid bg-[#fff6e0] text-[#17204a]" style={{ padding: '2cqw 3cqw', gap: '0.8cqw' }}>
              {CARD_STATS.map((s) => {
                const row = (
                  <>
                    <span style={{ width: '22cqw', textAlign: 'left' }}>{CARD_STAT_LABELS[s]}</span>
                    <span aria-hidden className="mx-[2cqw] h-[2.4cqw] flex-1 overflow-hidden rounded-full bg-[#17204a]/15"><span className="block h-full rounded-full" style={{ width: `${card.stats[s]}%`, background: p.bg }} /></span>
                    <span className="tabular-nums" style={{ minWidth: '9cqw', textAlign: 'right' }}>{card.stats[s]}</span>
                  </>
                );
                const cls = clsx('flex w-full items-center rounded-[2cqw] px-[2.4cqw] font-bold', picked === s && (won === false ? 'bg-[#e2473f] text-white' : won ? 'bg-[#1f9a6a] text-white' : 'bg-[#ffd23f]'));
                const style = { fontSize: '6.2cqw', lineHeight: '8.4cqw' };
                return <li key={s}>{pick ? <button onClick={() => pick(s)} className={clsx(cls, 'stat-pick')} style={style} aria-label={`Play ${CARD_STAT_LABELS[s]}, ${card.stats[s]}`}>{row}</button> : <p className={cls} style={style}>{row}</p>}</li>;
              })}
            </ul>
          ) : (
            !compact && (
              <p className="relative z-10 flex justify-between bg-[#fff6e0] font-bold text-[#17204a]" style={{ fontSize: '5.6cqw', padding: '2cqw 5cqw' }}>
                <span>{meta.minPlayers === meta.maxPlayers ? meta.minPlayers : `${meta.minPlayers}–${meta.maxPlayers}`} players</span>
                <span>{meta.avgMinutes} min</span>
                {card && <span className="cover-no absolute left-1/2 grid -translate-x-1/2 place-items-center" style={{ top: '-6cqw', width: '13cqw', height: '13cqw', fontSize: '6.2cqw', background: p.pop, color: p.pop === '#e2473f' ? C : K }}>{card.no}</span>}
              </p>
            )
          )}
        </div>
        <span aria-hidden className="cover-glare absolute inset-0" />
      </div>
      {badge && <div className="absolute -left-1.5 -top-2.5 z-20">{badge}</div>}
    </article>
  );
}

/** The other side of every card. */
export function CardBack({ className, style, no }: { className?: string; style?: React.CSSProperties; no?: number }) {
  return (
    <div aria-hidden className={clsx('@container', className)} style={style}>
      <div className="cover-body relative" style={{ aspectRatio: '5 / 7' }}>
        <div className="cover-face absolute grid place-items-center overflow-hidden bg-[#1a3799]" style={{ inset: '3.4cqw', borderRadius: '5cqw' }}>
          <div className="absolute inset-0" style={{ background: 'repeating-conic-gradient(from 0deg at 50% 50%, #2f63e6 0 7.5deg, transparent 7.5deg 15deg)' }} />
          {no ? (
            <span className="poster relative" style={{ fontSize: '34cqw' }}>{no}</span>
          ) : (
            <svg viewBox="0 0 40 40" className="relative w-[46%]"><rect x="2.5" y="2.5" width="35" height="35" rx="10" fill="#ffd83f" stroke="#17204a" strokeWidth="2.5" /><path d="M12 28 28 12M12 12l16 16" stroke="#17204a" strokeWidth="5" strokeLinecap="round" /></svg>
          )}
        </div>
      </div>
    </div>
  );
}

/** A wide printed banner for one game: words on the left, its picture filling the right. */
export function GameBanner({ meta, children, className }: { meta: GameMeta; children: ReactNode; className?: string }) {
  const p = INKS[meta.accent] ?? INKS.blue!;
  return (
    <div className={clsx('banner relative isolate overflow-hidden rounded-[28px] border-[3px] border-[#17204a] shadow-[0_5px_0_#17204a]', className)} style={{ backgroundColor: p.bg, ['--on' as string]: ['yellow', 'orange'].includes(meta.accent) ? K : '#fff' }}>
      <div aria-hidden className="@container absolute inset-y-0 right-0 -z-10 w-[min(34rem,72%)]"><div className="absolute inset-0" style={{ background: BACK[meta.category]?.(p.light, p.deep), maskImage: 'linear-gradient(to left, #000 55%, transparent)', WebkitMaskImage: 'linear-gradient(to left, #000 55%, transparent)' }} /></div>
      <div className="grid items-center gap-2 sm:grid-cols-[1fr_minmax(14rem,24rem)]">
        <div className="relative z-10 p-6 sm:p-9">{children}</div>
        <svg viewBox="0 0 300 300" aria-hidden className="mx-auto -mb-1 -mt-6 w-60 overflow-visible sm:mt-3 sm:w-full">{SCENES[meta.id]?.(p)}</svg>
      </div>
    </div>
  );
}

/** A card you don't have yet: only its shape and colour give it away. */
export function LockedCard({ meta }: { meta: GameMeta }) {
  const p = INKS[meta.accent] ?? INKS.blue!;
  return (
    <div aria-hidden className="cover cover-locked @container group">
      <div className="cover-body relative" style={{ aspectRatio: '5 / 7' }}>
        <div className="cover-face absolute overflow-hidden" style={{ inset: '3.4cqw', borderRadius: '5cqw', backgroundColor: p.deep }}>
          <div className="absolute inset-0 opacity-40" style={{ background: BACK[meta.category]?.(p.bg, '#17204a') }} />
          <svg viewBox="0 0 300 300" className="cover-art absolute inset-x-0 bottom-[6%] w-full" style={{ filter: 'brightness(0) opacity(0.38)' }}>{SCENES[meta.id]?.(p)}</svg>
          <span className="poster absolute left-[7cqw] top-[5cqw]" style={{ fontSize: '23cqw' }}>{cardFor(meta.id)?.no}</span>
        </div>
      </div>
    </div>
  );
}
````

**lib/album.ts**

````ts
import { DECK, masteryFor } from '@recess/shared';
import type { Foil } from '@/components/GameCover';

/** What a card's edge looks like at each mastery tier: plain, bronze, silver, silver, gold. */
const EDGE: Foil[] = [0, 1, 2, 2, 3];
export const EDGE_NAME = ['Plain', 'Bronze', 'Silver', 'Gold'] as const;
export const foilFor = (points: number | undefined): Foil => (points ? EDGE[masteryFor(points).tier]! : 0);
/** Which cards a player holds. A card joins the album the first time its game counts. */
export const album = (mastery: Record<string, number>) => DECK.map((c) => ({ ...c, points: mastery[c.id] ?? 0, owned: (mastery[c.id] ?? 0) > 0, foil: foilFor(mastery[c.id]) }));
````

**components/IdCard.tsx**

````tsx
import { shareHost } from '@/lib/share';
import { useRef } from 'react';
import { Avatar, Button } from './ui';
import { sharePicture, svgImage } from '@/lib/picture';
import { useUi } from '@/stores/ui';

export interface IdInfo { name: string; username: string; avatar: string; frame?: string | null; level: number; into: number; needed: number; played: number; wins: number; streak: number; cards: number; total: number }

/** Bars like the ones on a real card, worked out from the username so they never change. */
const bars = (seed: string) => {
  let h = 7;
  return Array.from({ length: 34 }, (_, i) => ((h = (h * 31 + seed.charCodeAt(i % seed.length) + i) % 9973), 1 + (h % 4)));
};

/** Your school ID, made of what you've done here. */
export function IdCard({ who, share }: { who: IdInfo; share?: boolean }) {
  const toast = useUi((s) => s.toast);
  const face = useRef<HTMLSpanElement>(null);
  return (
    <div className="space-y-3">
      <article aria-label="Your school ID" className="panel relative overflow-hidden">
        <header className="flex items-center justify-between border-b-2 border-[var(--edge)] bg-[#e2473f] px-4 py-2 text-[#fff6e0]">
          <p className="font-poster text-xl leading-none">Recess School</p>
          <span aria-hidden className="h-2.5 w-12 rounded-full border-2 border-[#17204a] bg-paper" />
        </header>
        <div className="flex items-center gap-4 p-4">
          <span ref={face} className="grid size-24 shrink-0 place-items-center rounded-2xl border-2 border-[var(--edge)] bg-paper-3"><Avatar avatar={who.avatar} size={74} frame={who.frame} /></span>
          <div className="min-w-0 flex-1">
            <p className="headline name font-display text-2xl font-extrabold">{who.name}</p>
            <p className="name text-sm text-ink-3">@{who.username}</p>
            <p className="mt-2 flex items-baseline justify-between text-sm font-semibold"><span>Class {who.level}</span><span className="text-ink-3">{who.into}/{who.needed} XP</span></p>
            <div className="mt-1 h-3 overflow-hidden rounded-full border-2 border-[var(--edge)] bg-paper-3" role="progressbar" aria-valuenow={who.into} aria-valuemax={who.needed} aria-label="XP to next level"><div className="h-full bg-hi" style={{ width: `${(who.into / who.needed) * 100}%` }} /></div>
          </div>
        </div>
        <dl className="grid grid-cols-4 border-t-2 border-rule text-center">
          {([['Played', who.played], ['Won', who.wins], ['Streak', who.streak], ['Cards', `${who.cards}/${who.total}`]] as const).map(([l, v]) => <div key={l} className="px-1 py-2.5"><dd className="font-display text-2xl font-extrabold leading-none">{v}</dd><dt className="mt-1 text-xs text-ink-3">{l}</dt></div>)}
        </dl>
        <div aria-hidden className="flex h-7 items-stretch gap-[2px] px-4 pb-3">{bars(who.username).map((w, i) => <span key={i} className="bg-ink" style={{ flexGrow: w, opacity: i % 2 ? 0 : 1 }} />)}</div>
      </article>
      {share && (
        <Button size="sm" variant="secondary" className="w-full" onClick={() => void saveCard(who, face.current?.querySelector('svg') ?? null).then((r) => r === 'saved' && toast({ title: 'ID card saved as a picture', tone: 'good' }), () => toast({ title: 'Couldn’t make the picture on this browser', tone: 'bad' }))}>
          Share my ID card
        </Button>
      )}
    </div>
  );
}

/** Draws the card as a picture on this device and hands it to the share sheet, or saves it. */
async function saveCard(who: IdInfo, face: SVGSVGElement | null): Promise<'shared' | 'saved' | 'cancelled'> {
  await Promise.all([document.fonts.load('60px Shrikhand'), document.fonts.load('800 60px "Bricolage Grotesque Variable"')]);
  const [W, H] = [1080, 1080];
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const x = c.getContext('2d')!;
  const [INK, CREAM] = ['#17204a', '#fff6e0'];
  const box = (l: number, t: number, w: number, h: number, r: number, fill: string, edge = 7) => {
    x.beginPath();
    x.roundRect(l, t, w, h, r);
    x.fillStyle = fill;
    x.fill();
    if (edge) Object.assign(x, { strokeStyle: INK, lineWidth: edge }), x.stroke();
  };
  const text = (s: string, l: number, t: number, font: string, fill = INK, align: CanvasTextAlign = 'left', max?: number) => {
    Object.assign(x, { font, fillStyle: fill, textAlign: align });
    x.fillText(s, l, t, max);
  };
  const painted = (s: string, l: number, t: number, size: number) => {
    Object.assign(x, { font: `${size}px Shrikhand`, textAlign: 'center', lineJoin: 'round', strokeStyle: INK, lineWidth: size * 0.2 });
    x.strokeText(s, l, t + size * 0.05);
    x.strokeText(s, l, t);
    x.fillStyle = CREAM;
    x.fillText(s, l, t);
  };
  const D = '"Bricolage Grotesque Variable"';
  x.fillStyle = '#2f63e6';
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#4a7bf4';
  for (let i = 0; i < 36; i++) {
    const a = (i * 10 * Math.PI) / 180;
    x.beginPath();
    x.moveTo(W / 2, H * 0.55);
    x.arc(W / 2, H * 0.55, 1200, a, a + (5 * Math.PI) / 180);
    x.fill();
  }
  painted('Recess', W / 2, 165, 130);
  box(90, 262, 900, 640, 44, INK);
  box(90, 246, 900, 640, 44, '#ffffff');
  x.save();
  x.beginPath();
  x.roundRect(94, 250, 892, 632, 40);
  x.clip();
  x.fillStyle = '#e2473f';
  x.fillRect(90, 246, 900, 104);
  x.restore();
  text('School ID', 130, 318, '50px Shrikhand', CREAM);
  box(130, 390, 240, 240, 34, '#ffd83f');
  if (face) {
    const img = await svgImage(face);
    x.save();
    x.beginPath();
    x.arc(250, 510, 98, 0, Math.PI * 2);
    x.clip();
    x.drawImage(img, 152, 412, 196, 196);
    x.restore();
  }
  text(who.name, 410, 470, `800 68px ${D}`, INK, 'left', 540);
  text(`@${who.username}`, 410, 522, `500 34px ${D}`, '#66709a', 'left', 540);
  text(`Class ${who.level}`, 410, 602, `800 50px ${D}`);
  const from = 410 + x.measureText(`Class ${who.level}`).width + 26;
  box(from, 566, 950 - from, 38, 19, '#e6ecf7', 5);
  if (who.into > 0) box(from, 566, Math.max(38, (950 - from) * (who.into / who.needed)), 38, 19, '#ffd83f', 5);
  ([['Played', who.played], ['Won', who.wins], ['Streak', who.streak], ['Cards', `${who.cards}/${who.total}`]] as const).forEach(([l, v], i) => {
    text(String(v), 212 + i * 219, 762, `800 78px ${D}`, INK, 'center', 205);
    text(l, 212 + i * 219, 812, `500 32px ${D}`, '#66709a', 'center');
  });
  text('Childhood games, live with friends', W / 2, 985, `800 44px ${D}`, CREAM, 'center');
  text(shareHost, W / 2, 1035, `600 34px ${D}`, CREAM, 'center');
  return sharePicture(c, `recess-id-${who.username}.png`, 'My RECESS ID');
}
````

**components/art/avatars.tsx**

````tsx
import type { ReactElement } from 'react';
import { avatarKey, getGame, shopItem } from '@recess/shared';
import { INKS, SCENES } from './scenes';

/**
 * The cast: things from the school bag and the playground, each with a face. Drawn on a 100×100
 * stage with the same ink outline as the game cards. A few of the shop's characters move.
 */
const K = '#17204a';
const C = '#fff6e0';
const o = { stroke: K, strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
const l = { ...o, fill: 'none' } as const;

type Mood = 'grin' | 'smile' | 'cool' | 'sly' | 'wow' | 'tongue' | 'proud' | 'sleepy';
/** Eyes and mouth centred on x,y. `s` is the scale; `w` how far apart the eyes sit. */
function Face({ x = 50, y = 54, s = 1, w = 11, m = 'smile', ink = K }: { x?: number; y?: number; s?: number; w?: number; m?: Mood; ink?: string }) {
  const eye = (dx: number) =>
    m === 'proud' ? <path key={dx} d={`M${dx - 5} 0q5 -7 10 0`} fill="none" stroke={ink} strokeWidth="3.4" strokeLinecap="round" />
    : m === 'sleepy' ? <path key={dx} d={`M${dx - 5} -1q5 5 10 0`} fill="none" stroke={ink} strokeWidth="3.4" strokeLinecap="round" />
    : (
      <g key={dx}>
        <ellipse cx={dx} cy="0" rx={m === 'wow' ? 6.6 : 5.8} ry={m === 'wow' ? 8 : 7} fill="#fff" stroke={ink} strokeWidth="2.4" />
        <circle cx={dx + 1.4} cy={m === 'wow' ? 0 : 1} r="3.2" fill={ink} />
        <circle cx={dx + 2.6} cy="-1" r="1.1" fill="#fff" />
        {m === 'sly' && <path d={`M${dx - 8} -5.5L${dx + 8} -3.5`} stroke={ink} strokeWidth="4" strokeLinecap="round" />}
      </g>
    );
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {m === 'cool' ? (
        <g stroke={ink} strokeWidth="2.4" strokeLinejoin="round"><path d={`M${-w - 9} -6h${2 * w + 18}v4q-2 9 -10 9t-9 -8h-${2 * w - 20 > 0 ? 2 * w - 20 : 2}q-1 8 -9 8t-10 -9z`} fill={ink} /><path d={`M${-w - 5} -3l6 6M${w - 4} -3l6 6`} stroke="#fff" strokeWidth="2" strokeLinecap="round" /></g>
      ) : (
        <g className="blink">{eye(-w)}{eye(w)}</g>
      )}
      {m === 'grin' && <path d="M-8 10h16q-1 9 -8 9t-8 -9z" fill="#fff" stroke={ink} strokeWidth="2.6" strokeLinejoin="round" />}
      {(m === 'smile' || m === 'proud' || m === 'sleepy') && <path d="M-6 11q6 6 12 0" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />}
      {(m === 'cool' || m === 'sly') && <path d="M-5 13q7 3 11 -3" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />}
      {m === 'wow' && <ellipse cx="0" cy="15" rx="4" ry="5" fill={ink} />}
      {m === 'tongue' && <><path d="M-8 10h16q-1 8 -8 8t-8 -8z" fill={ink} /><path d="M-3 14h7v7q-3.5 4 -7 0z" fill="#ff7b8a" stroke={ink} strokeWidth="2" /></>}
      {m !== 'cool' && <g fill="#ff7b6b" opacity=".45"><circle cx={-w - 7} cy="9" r="3.4" /><circle cx={w + 7} cy="9" r="3.4" /></g>}
    </g>
  );
}

const Tilt = ({ r, children }: { r: number; children: React.ReactNode }) => <g transform={`rotate(${r} 50 50)`}>{children}</g>;

const CAST: Record<string, [bg: string, art: ReactElement]> = {
  kite: ['#6db8ff', <Tilt r={8} key="a"><path d="M50 8L84 48 50 88 16 48z" fill="#e2473f" {...o} /><path d="M50 8L84 48H50z" fill="#ffd23f" {...o} /><path d="M50 88L16 48H50z" fill="#ffd23f" {...o} /><path d="M50 88q8 5 2 12" {...l} /><path d="M50 88l-9 9M50 88l11 7" {...l} /><Face y={45} m="grin" /></Tilt>],
  marble: ['#ffd23f', <g key="a"><circle cx="50" cy="52" r="35" fill="#1f9a6a" {...o} /><path d="M22 66q18 -34 56 -30q6 20 -8 40q-22 -14 -48 -10z" fill="#ffd23f" opacity=".95" /><path d="M28 72q20 -26 52 -24" stroke="#e2473f" strokeWidth="6" fill="none" /><circle cx="50" cy="52" r="35" {...l} /><path d="M27 38q6 -11 17 -14" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" /><Face y={51} m="wow" /></g>],
  top: ['#ff9f5a', <Tilt r={-10} key="a"><path d="M46 80h8l-4 18z" fill="#9aa5c4" {...o} /><path d="M18 40q0 -16 32 -16t32 16q-2 28 -32 42q-30 -14 -32 -42z" fill="#7450dd" {...o} /><path d="M20 50q30 14 60 0M27 64q23 11 46 0" stroke="#ffd23f" strokeWidth="6" fill="none" /><rect x="44" y="8" width="12" height="17" rx="4" fill="#c98a5c" {...o} /><path d="M18 40q0 -16 32 -16t32 16q-2 28 -32 42q-30 -14 -32 -42z" {...l} /><Face y={40} m="tongue" /></Tilt>],
  dice: ['#b8a0ff', <Tilt r={-8} key="a"><rect x="17" y="18" width="66" height="66" rx="15" fill="#fff" {...o} /><path d="M17 66q33 10 66 0v3q0 15 -15 15H32q-15 0 -15 -15z" fill="#dfe6f6" /><rect x="17" y="18" width="66" height="66" rx="15" {...l} /><g fill="#e2473f"><circle cx="29" cy="30" r="4.5" /><circle cx="71" cy="30" r="4.5" /><circle cx="29" cy="73" r="4.5" /><circle cx="71" cy="73" r="4.5" /></g><Face y={46} m="grin" w={12} /></Tilt>],
  chalk: ['#1f5a48', <Tilt r={14} key="a"><rect x="32" y="8" width="36" height="84" rx="10" fill="#fff" {...o} /><path d="M32 66h36v16q0 10 -10 10H42q-10 0 -10 -10z" fill="#ffd9e0" /><path d="M32 22q18 6 36 0" stroke="#d5deee" strokeWidth="4" fill="none" /><rect x="32" y="8" width="36" height="84" rx="10" {...l} /><Face y={42} w={9} s={.95} m="smile" /></Tilt>],
  duster: ['#79d6a8', <g key="a"><rect x="12" y="26" width="76" height="32" rx="9" fill="#c98a5c" {...o} /><path d="M20 35h60" stroke="#e5b084" strokeWidth="4" strokeLinecap="round" /><path d="M14 58h72v14q0 8 -8 8H22q-8 0 -8 -8z" fill="#4a5683" {...o} /><path d="M24 60v18M36 60v18M48 60v18M60 60v18M72 60v18" stroke="#6b79ad" strokeWidth="3" /><path d="M14 58h72v14q0 8 -8 8H22q-8 0 -8 -8z" {...l} /><circle cx="20" cy="88" r="5" fill="#fff" opacity=".8" /><circle cx="82" cy="90" r="6" fill="#fff" opacity=".8" /><circle cx="70" cy="93" r="3" fill="#fff" opacity=".8" /><Face y={40} s={.9} w={13} m="sleepy" /></g>],
  tiffin: ['#ffb8c0', <g key="a"><path d="M30 24q0 -14 20 -14t20 14" {...l} strokeWidth="6" /><rect x="20" y="22" width="60" height="17" rx="7" fill="#dfe6f6" {...o} /><rect x="16" y="39" width="68" height="24" rx="6" fill="#c4cee6" {...o} /><rect x="16" y="63" width="68" height="25" rx="8" fill="#dfe6f6" {...o} /><path d="M11 34v44M89 34v44" {...l} strokeWidth="6" /><path d="M24 44v13" stroke="#fff" strokeWidth="5" strokeLinecap="round" /><Face y={49} m="grin" s={.95} /></g>],
  bell: ['#82abff', <g key="a"><circle cx="50" cy="86" r="8" fill="#c98a5c" {...o} /><path d="M22 74q8 -8 8 -26q0 -26 20 -26t20 26q0 18 8 26z" fill="#ffd23f" {...o} /><path d="M17 76h66" {...l} strokeWidth="9" /><path d="M17 76h66" stroke="#f6a21b" strokeWidth="3" strokeLinecap="round" /><circle cx="50" cy="16" r="7" fill="#f6a21b" {...o} /><path d="M37 40q1 -9 7 -12" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" /><path d="M10 40q-5 9 0 18M90 40q5 9 0 18" {...l} /><Face y={49} m="wow" s={.88} w={10} /></g>],
  ball: ['#8fd9a0', <g key="a"><circle cx="50" cy="52" r="35" fill="#e2473f" {...o} /><path d="M29 24q18 26 4 60" stroke={C} strokeWidth="4" fill="none" /><path d="M71 24q-18 26 -4 60" stroke={C} strokeWidth="4" fill="none" /><path d="M31 33l9 -4M36 44l9 -1M37 72l8 2M69 33l-9 -4M63 72l-8 2" stroke={C} strokeWidth="3" strokeLinecap="round" /><path d="M20 26h60q-2 -18 -30 -18t-30 18z" fill="#2f63e6" {...o} /><path d="M14 27q36 -8 74 2" {...l} strokeWidth="8" /><path d="M14 27q36 -8 74 2" stroke="#82abff" strokeWidth="3" fill="none" strokeLinecap="round" /><Face y={51} m="sly" /></g>],
  plane: ['#82c4ff', <Tilt r={-6} key="a"><path d="M6 50L94 14 72 86 48 66z" fill="#fff" {...o} /><path d="M94 14L48 66l-2 24 14 -14" fill="#cfd9ee" {...o} /><path d="M94 14L6 50l42 16z" fill="#f2f6ff" {...o} /><path d="M16 88q8 -4 12 -12M6 72q6 -2 9 -7" {...l} strokeWidth="3" /><Face x={55} y={42} s={.72} m="cool" /></Tilt>],
  pencil: ['#ffb47e', <Tilt r={18} key="a"><rect x="33" y="6" width="34" height="14" rx="6" fill="#ff7b8a" {...o} /><rect x="33" y="18" width="34" height="9" fill="#c4cee6" {...o} /><path d="M33 27h34v42L50 95 33 69z" fill="#ffd23f" {...o} /><path d="M33 69q8 6 11 0q6 6 12 0q4 6 11 0L50 95z" fill="#f2d2a9" {...o} /><path d="M45 87h10l-5 8z" fill={K} /><Face y={43} w={9} s={.92} m="grin" /></Tilt>],
  pawn: ['#f98a74', <g key="a"><path d="M24 92q2 -10 12 -16q6 -14 4 -28h20q-2 14 4 28q10 6 12 16z" fill="#2f63e6" {...o} /><path d="M30 80h40" stroke="#82abff" strokeWidth="5" strokeLinecap="round" /><circle cx="50" cy="40" r="25" fill="#2f63e6" {...o} /><path d="M32 32q4 -9 12 -11" stroke="#82abff" strokeWidth="5" fill="none" strokeLinecap="round" /><path d="M30 18l-2 -14 12 7L50 1l10 10 12 -7 -2 14q-20 -8 -40 0z" fill="#ffd23f" {...o} /><Face y={40} s={.95} m="proud" /></g>],
  yoyo: ['#ffe06a', <g key="a"><path d="M52 0q-6 10 0 20" {...l} strokeWidth="3" /><circle cx="50" cy="54" r="34" fill="#f07b34" {...o} /><circle cx="50" cy="54" r="24" fill="#ffd23f" {...o} /><path d="M24 40q6 -12 18 -15" stroke="#ffc49a" strokeWidth="5" fill="none" strokeLinecap="round" /><Face y={51} s={.95} m="tongue" w={10} /></g>],
  queen: ['#ffb8d2', <g key="a"><circle cx="50" cy="56" r="33" fill="#d6336c" {...o} /><circle cx="50" cy="56" r="25" fill="none" stroke="#ff9fc0" strokeWidth="3" strokeDasharray="5 5" /><path d="M29 27l-4 -20 14 9L50 3l11 13 14 -9 -4 20q-21 -8 -42 0z" fill="#ffd23f" {...o} /><circle cx="50" cy="17" r="3" fill="#e2473f" /><Face y={54} m="proud" /><path d="M38 47l-5 -4M62 47l5 -4" stroke={K} strokeWidth="3" strokeLinecap="round" /></g>],
  shuttle: ['#9be0c0', <Tilt r={-16} key="a"><path d="M20 8L38 60h24L80 8q-7 6 -12 0q-6 7 -12 0q-6 7 -12 0q-6 7 -12 0q-5 6 -12 0z" fill="#fff" {...o} /><path d="M34 14l8 44M50 12v46M66 14l-8 44M29 32h42" stroke="#c4cee6" strokeWidth="3" /><path d="M20 8L38 60h24L80 8q-7 6 -12 0q-6 7 -12 0q-6 7 -12 0q-6 7 -12 0q-5 6 -12 0z" {...l} /><path d="M31 60h38q2 30 -19 32q-21 -2 -19 -32z" fill={C} {...o} /><path d="M31 60h38v7H31z" fill="#e2473f" {...o} /><Face y={75} s={.72} m="smile" /></Tilt>],
  stones: ['#ffd98a', <g key="a"><rect x="14" y="70" width="72" height="20" rx="10" fill="#8791b5" {...o} /><rect x="20" y="42" width="60" height="30" rx="13" fill="#c4cee6" {...o} /><rect x="29" y="25" width="42" height="18" rx="9" fill="#a9b4d4" {...o} /><rect x="37" y="9" width="26" height="17" rx="8" fill="#e2473f" {...o} /><path d="M26 77h20" stroke="#a9b4d4" strokeWidth="4" strokeLinecap="round" /><Face y={54} m="wow" s={.86} /></g>],
  compass: ['#c9b6ff', <g key="a"><path d="M40 34L22 92M60 34l18 58" {...l} strokeWidth="13" /><path d="M40 34L22 92M60 34l18 58" stroke="#c4cee6" strokeWidth="6" strokeLinecap="round" fill="none" /><path d="M72 74l10 20" {...l} strokeWidth="10" /><path d="M72 74l9 18" stroke="#ffd23f" strokeWidth="5" strokeLinecap="round" /><path d="M33 72q17 8 34 0" {...l} strokeWidth="3" /><rect x="44" y="4" width="12" height="16" rx="4" fill="#4a5683" {...o} /><circle cx="50" cy="38" r="22" fill="#dfe6f6" {...o} /><Face y={36} s={.86} m="sly" w={9} /></g>],
  inkpot: ['#ffd23f', <g key="a"><path d="M18 90q-6 -34 16 -42V34h32v14q22 8 16 42q-32 6 -64 0z" fill="#2f63e6" {...o} /><path d="M18 74q16 8 32 0t32 0v16q-32 6 -64 0z" fill="#1a3799" /><path d="M18 90q-6 -34 16 -42V34h32v14q22 8 16 42q-32 6 -64 0z" {...l} /><rect x="29" y="22" width="42" height="14" rx="5" fill={K} {...o} /><path d="M66 24Q74 8 92 2q0 20 -18 24z" fill="#fff" {...o} /><path d="M24 64q2 -8 10 -11" stroke="#82abff" strokeWidth="5" fill="none" strokeLinecap="round" /><Face y={62} m="grin" /></g>],
  slinky: ['#6fd8d0', <g key="a">{[0, 1, 2, 3, 4, 5].map((i) => <ellipse key={i} cx={50 + [0, 3, 4, 2, -1, -3][i]!} cy={90 - i * 9} rx="27" ry="9" fill={['#e2473f', '#f07b34', '#ffd23f', '#1f9a6a', '#2f63e6', '#7450dd'][i]} {...o} />)}<circle cx="46" cy="31" r="22" fill="#e2473f" {...o} /><path d="M46 9V2M46 2l7 -1" {...l} /><Face x={46} y={29} s={.88} m="tongue" /></g>],
  catapult: ['#a9e08a', <g key="a"><path d="M50 94V62" {...l} strokeWidth="19" /><path d="M50 62Q20 54 20 16M50 62q30 -8 30 -46" {...l} strokeWidth="18" /><path d="M50 94V62" stroke="#c98a5c" strokeWidth="11" strokeLinecap="round" /><path d="M50 62Q20 54 20 16M50 62q30 -8 30 -46" stroke="#c98a5c" strokeWidth="10" fill="none" strokeLinecap="round" /><path d="M20 20Q50 44 80 20" stroke="#e2473f" strokeWidth="5" fill="none" /><rect x="40" y="26" width="20" height="13" rx="4" fill="#8f5a3a" {...o} /><circle cx="50" cy="66" r="20" fill="#c98a5c" {...o} /><Face y={64} s={.82} m="sly" w={9} /></g>],

  dino: ['#ffd0dc', <g key="a"><path d="M26 90V52q0 -34 28 -34q28 0 28 20q0 14 -18 14v38z" fill="#4fb878" {...o} /><path d="M26 82l-13 -5 9 -8 -11 -6 11 -6 -8 -9 13 -2 -3 -12 13 2 2 -13 11 6" fill="#ffd23f" {...o} /><path d="M46 90V66h18v24z" fill="#c4f0c8" /><path d="M60 44h20" {...l} strokeWidth="3" /><path d="M64 45v5M71 45v5" stroke="#fff" strokeWidth="4" /><path d="M64 66l9 4M64 74l9 2" {...l} /><Face x={56} y={34} s={.7} m="smile" w={9} /></g>],
  peacock: ['#dff4c0', <g key="a">{[-64, -40, -16, 16, 40, 64].map((r) => <g key={r} transform={`rotate(${r} 50 72)`}><path d="M50 70Q36 30 50 6Q64 30 50 70z" fill="#1f9a6a" {...o} /><circle cx="50" cy="22" r="8" fill="#ffd23f" /><circle cx="50" cy="23" r="5" fill="#2f63e6" /></g>)}<path d="M32 96q-2 -26 8 -34q-6 -28 10 -28t10 28q10 8 8 34z" fill="#2f63e6" {...o} /><path d="M50 34V24M44 35l-4 -9M56 35l4 -9" {...l} strokeWidth="3" /><path d="M46 60h8l-4 8z" fill="#ffd23f" stroke={K} strokeWidth="2.5" /><Face y={50} s={.72} w={8} m="proud" /></g>],
  elephant: ['#ffe48f', <g key="a"><ellipse cx="20" cy="44" rx="17" ry="24" fill="#8791b5" {...o} /><ellipse cx="80" cy="44" rx="17" ry="24" fill="#8791b5" {...o} /><circle cx="50" cy="44" r="31" fill="#a9b4d4" {...o} /><path d="M41 58q-2 30 12 32q14 1 14 -12" {...l} strokeWidth="19" /><path d="M41 58q-2 30 12 32q14 1 14 -12" stroke="#a9b4d4" strokeWidth="11" fill="none" strokeLinecap="round" /><path d="M30 22q20 -14 40 0l-5 14H35z" fill="#e2473f" {...o} /><path d="M50 14l6 8 -6 8 -6 -8z" fill="#ffd23f" stroke={K} strokeWidth="2.5" /><g className="blink"><circle cx="38" cy="46" r="6" fill="#fff" stroke={K} strokeWidth="2.5" /><circle cx="62" cy="46" r="6" fill="#fff" stroke={K} strokeWidth="2.5" /><circle cx="39" cy="47" r="3" fill={K} /><circle cx="63" cy="47" r="3" fill={K} /></g></g>],
  ninja: ['#f98a74', <g key="a"><path d="M76 34l20 -12 -4 16 8 10 -22 -2z" fill="#e2473f" {...o} /><rect x="18" y="16" width="64" height="70" rx="26" fill={K} {...o} /><path d="M20 42q30 -14 60 0v14q-30 12 -60 0z" fill="#e5b084" stroke={K} strokeWidth="3" /><path d="M18 34q32 -12 64 0" stroke="#e2473f" strokeWidth="9" fill="none" /><g className="blink"><ellipse cx="38" cy="48" rx="6" ry="6.5" fill="#fff" stroke={K} strokeWidth="2.5" /><ellipse cx="62" cy="48" rx="6" ry="6.5" fill="#fff" stroke={K} strokeWidth="2.5" /><circle cx="40" cy="49" r="3.2" fill={K} /><circle cx="60" cy="49" r="3.2" fill={K} /></g><path d="M28 39l16 5M72 39l-16 5" {...l} /><path d="M32 66q18 8 36 0" stroke="#33407a" strokeWidth="4" fill="none" strokeLinecap="round" /></g>],
  wizard: ['#c9b6ff', <g key="a"><path d="M24 58q0 36 26 38q26 -2 26 -38z" fill="#fff" {...o} /><circle cx="50" cy="50" r="24" fill="#e5b084" {...o} /><path d="M27 58q8 10 23 4q15 6 23 -4q2 36 -23 38q-25 -2 -23 -38z" fill="#fff" {...o} /><path d="M20 40L56 -2 80 40q-30 -10 -60 0z" fill="#7450dd" {...o} /><path d="M12 42q38 -14 76 0" {...l} strokeWidth="10" /><path d="M12 42q38 -14 76 0" stroke="#ffd23f" strokeWidth="4" fill="none" strokeLinecap="round" /><path d="M54 14l2 6 6 1 -5 4 1 6 -5 -3 -5 3 1 -6 -5 -4 6 -1z" fill="#ffd23f" /><Face y={52} s={.8} m="proud" w={9} /></g>],
  astronaut: ['#2b3a86', <g key="a"><g fill="#fff"><circle cx="12" cy="20" r="2" /><circle cx="88" cy="26" r="2.5" /><circle cx="82" cy="78" r="2" /><circle cx="14" cy="70" r="2.5" /></g><path d="M26 96q2 -22 24 -22t24 22z" fill="#fff" {...o} /><circle cx="50" cy="44" r="34" fill="#fff" {...o} /><path d="M22 42q0 -20 28 -20t28 20q0 24 -28 24t-28 -24z" fill="#2f63e6" {...o} /><path d="M30 38q3 -9 12 -10" stroke="#cfe0ff" strokeWidth="5" fill="none" strokeLinecap="round" /><rect x="42" y="82" width="16" height="9" rx="3" fill="#e2473f" {...o} strokeWidth="3" /><Face y={45} s={.9} m="wow" ink="#0f1637" /></g>],
  dragon: ['#ffb47e', <Tilt r={-6} key="a"><path d="M50 4L90 46 50 90 10 46z" fill="#1f9a6a" {...o} /><path d="M50 4L90 46H50zM50 90L10 46h40z" fill="#157a53" /><path d="M50 4L90 46 50 90 10 46z" {...l} /><path d="M24 22l8 14M76 22l-8 14" {...l} strokeWidth="10" /><path d="M24 22l8 14M76 22l-8 14" stroke="#ffd23f" strokeWidth="4" strokeLinecap="round" /><path d="M34 60h32q0 14 -16 14t-16 -14z" fill={C} {...o} strokeWidth="3" /><path d="M38 60l3 6 4 -6M55 60l4 6 3 -6" fill="#fff" stroke={K} strokeWidth="2" /><path d="M50 90q12 6 4 12" stroke="#e2473f" strokeWidth="6" fill="none" /><g className="blink"><path d="M28 42l18 7q-12 8 -18 -7zM72 42l-18 7q12 8 18 -7z" fill="#ffd23f" stroke={K} strokeWidth="3" strokeLinejoin="round" /><circle cx="37" cy="47" r="2.5" fill={K} /><circle cx="63" cy="47" r="2.5" fill={K} /></g></Tilt>],
  tiger: ['#7fd0ff', <g key="a"><path d="M18 36L16 10l22 10M82 36l2 -26 -22 10" fill="#f07b34" {...o} /><path d="M14 52q0 -36 36 -36t36 36q-2 38 -36 38t-36 -38z" fill="#f79a3e" {...o} /><path d="M50 18v14M40 20l3 10M60 20l-3 10M15 52l12 3M17 64l11 -2M85 52l-12 3M83 64l-11 -2" {...l} strokeWidth="5" /><path d="M32 70q0 -12 18 -12t18 12q-2 16 -18 16t-18 -16z" fill="#fff" {...o} strokeWidth="3" /><path d="M44 60h12l-6 7z" fill={K} /><path d="M40 74q10 8 20 0" {...l} strokeWidth="3" /><path d="M43 76l3 6 2 -5M57 76l-3 6 -2 -5" fill="#fff" stroke={K} strokeWidth="2" /><g className="blink"><ellipse cx="34" cy="50" rx="6" ry="6.5" fill="#fff" stroke={K} strokeWidth="2.5" /><ellipse cx="66" cy="50" rx="6" ry="6.5" fill="#fff" stroke={K} strokeWidth="2.5" /><circle cx="36" cy="51" r="3.2" fill={K} /><circle cx="64" cy="51" r="3.2" fill={K} /></g><path d="M26 41l15 4M74 41l-15 4" {...l} /></g>],
  rocket: ['#241a55', <g key="a"><g fill="#ffd23f"><path d="M14 22l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2zM86 14l1.5 4 4 1.5 -4 1.5 -1.5 4 -1.5 -4 -4 -1.5 4 -1.500z" /></g><g className="av-flame"><path d="M36 74q-2 16 14 26q16 -10 14 -26z" fill="#f07b34" {...o} strokeWidth="3" /><path d="M43 74q0 10 7 16q7 -6 7 -16z" fill="#ffd23f" /></g><path d="M30 56L16 76l16 -2M70 56l14 20 -16 -2" fill="#2f63e6" {...o} /><path d="M50 2q24 22 20 72H30Q26 24 50 2z" fill="#e2473f" {...o} /><path d="M50 2q12 11 17 28H33Q38 13 50 2z" fill="#ffd23f" {...o} /><Face y={48} s={.88} m="grin" w={9} /></g>],
  cobra: ['#1f5a48', <g key="a"><path d="M22 96q-8 -14 14 -16t40 -2q14 6 2 18z" fill="#f6bd2c" {...o} /><path d="M40 90q0 -16 -4 -28Q8 58 14 32Q22 8 50 8t36 24q6 26 -22 30q-4 12 -4 28z" fill="#f6bd2c" {...o} /><path d="M42 88q2 -18 -4 -32q12 -6 24 0q-6 14 -4 32zM24 34q2 14 12 18M76 34q-2 14 -12 18" fill={C} stroke={K} strokeWidth="3" /><path d="M44 68h12M43 76h14M43 84h14" stroke="#d18a10" strokeWidth="3" /><path className="av-tongue" d="M50 48v12l-5 6M50 60l5 6" stroke="#e2473f" strokeWidth="4" fill="none" strokeLinecap="round" /><g className="blink"><path d="M28 28l18 8q-14 8 -18 -8zM72 28l-18 8q14 8 18 -8z" fill="#fff" stroke={K} strokeWidth="3" strokeLinejoin="round" /><circle cx="38" cy="34" r="3" fill="#e2473f" /><circle cx="62" cy="34" r="3" fill="#e2473f" /></g><path d="M42 46q8 4 16 0" {...l} strokeWidth="3" /><path d="M46 14l4 6 4 -6" {...l} strokeWidth="3" /></g>],
  phoenix: ['#3a1230', <g key="a"><g className="av-flame"><path d="M50 -2q6 14 18 18q0 -8 6 -12q0 18 14 26q10 26 -8 42H20Q2 56 12 30Q26 22 26 4q6 4 6 12Q44 12 50 -2z" fill="#f07b34" {...o} /><path d="M50 16q6 12 16 16q12 18 4 36H30q-8 -18 4 -36q10 -4 16 -16z" fill="#ffd23f" /></g><path d="M22 96q0 -44 28 -46q28 2 28 46z" fill="#e2473f" {...o} /><path d="M34 96q2 -16 16 -20q14 4 16 20z" fill="#ffd23f" stroke={K} strokeWidth="3" /><path d="M42 66h16l-8 13z" fill="#fff" {...o} strokeWidth="3" /><g className="blink"><circle cx="37" cy="60" r="6" fill="#fff" stroke={K} strokeWidth="2.5" /><circle cx="63" cy="60" r="6" fill="#fff" stroke={K} strokeWidth="2.5" /><circle cx="39" cy="61" r="3" fill={K} /><circle cx="61" cy="61" r="3" fill={K} /></g><path d="M29 51l14 5M71 51l-14 5" {...l} /></g>],
  disco: ['#d6336c', <g key="a"><path d="M50 0v14" {...l} /><circle cx="50" cy="52" r="36" fill="#c4cee6" {...o} /><g className="av-disco"><g fill="#fff"><rect x="20" y="40" width="12" height="11" /><rect x="46" y="20" width="13" height="10" /><rect x="66" y="62" width="12" height="10" /></g><g fill="#6fd8d0"><rect x="33" y="29" width="12" height="10" /><rect x="60" y="73" width="12" height="9" /></g><g fill="#ffd23f"><rect x="62" y="30" width="12" height="10" /><rect x="24" y="64" width="12" height="10" /></g><g fill="#b8a0ff"><rect x="44" y="76" width="13" height="9" /><rect x="74" y="42" width="10" height="11" /></g></g><path d="M16 40h68M16 62h68M32 21q-9 31 0 62M68 21q9 31 0 62M50 16v72" stroke="#8791b5" strokeWidth="2" fill="none" /><circle cx="50" cy="52" r="36" {...l} /><Face y={50} s={1.05} m="cool" w={12} /></g>],
};

export const hasAvatar = (key: string) => key in CAST;

/** A character on its coloured background, filling a square. Accepts any stored avatar id. */
export function AvatarArt({ avatar, className, round = true }: { avatar: string; className?: string; round?: boolean }) {
  const key = shopItem(avatar)?.look ?? avatarKey(avatar);
  if (key.startsWith('champ-')) return <Medallion game={key.slice(6)} className={className} />;
  const [bg, art] = CAST[key] ?? CAST.kite!;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden style={round ? { borderRadius: '50%' } : undefined}>
      <rect width="100" height="100" fill={bg} />
      <g transform="translate(50 52) scale(.88) translate(-50 -50)">{art}</g>
    </svg>
  );
}

/** The champion's medallion: the game's own picture in a gold rim. */
function Medallion({ game, className }: { game: string; className?: string }) {
  const meta = getGame(game)?.meta;
  const p = INKS[meta?.accent ?? 'blue'] ?? INKS.blue!;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden style={{ borderRadius: '50%' }}>
      <circle cx="50" cy="50" r="50" fill="#c98a10" />
      <circle cx="50" cy="50" r="47" fill="#ffd84d" />
      {Array.from({ length: 24 }, (_, i) => <circle key={i} cx={50 + 43.5 * Math.cos((i * Math.PI) / 12)} cy={50 + 43.5 * Math.sin((i * Math.PI) / 12)} r="2" fill="#c98a10" />)}
      <circle cx="50" cy="50" r="38" fill={p.bg} stroke={K} strokeWidth="2.5" />
      <svg x="14" y="14" width="72" height="72" viewBox="0 0 300 300" style={{ borderRadius: '50%' }}>{SCENES[game]?.(p)}</svg>
    </svg>
  );
}
````

**components/Chakri.tsx**

````tsx
import clsx from 'clsx';
import { CHAKRI_FINISHES, getGame, parseChakri } from '@recess/shared';
import { INKS, SCENES } from './art/scenes';

const K = '#17204a';
/** A wavy bottle-top edge. */
const EDGE = (() => {
  const n = 22;
  return Array.from({ length: n * 2 }, (_, i) => { const a = (i * Math.PI) / n; const r = i % 2 ? 55 : 59.5; return `${i ? 'L' : 'M'}${(60 + r * Math.cos(a)).toFixed(1)} ${(60 + r * Math.sin(a)).toFixed(1)}`; }).join('') + 'Z';
})();
const RIM = ['#ffffff', '#33407a', '#dfe6ff', '#ffd23f'];
export const RARITY_INK = { common: '#5b6fa8', rare: '#2f63e6', epic: '#7450dd', legendary: '#b9821a' } as const;

export const chakriName = (id: string) => {
  const c = parseChakri(id)!;
  return `${CHAKRI_FINISHES[c.n - 1]!.name} ${getGame(c.game)?.meta.name}`;
};

/** One spinning disc. `found` false shows only the shape you're missing. */
export function Chakri({ id, found = true, className }: { id: string; found?: boolean; className?: string }) {
  const c = parseChakri(id)!;
  const meta = getGame(c.game)!.meta;
  const p = INKS[meta.accent] ?? INKS.blue!;
  const n = c.n;
  if (!found)
    return (
      <svg viewBox="0 0 120 120" className={className} aria-hidden>
        <path d={EDGE} fill="none" stroke="var(--ink-3)" strokeWidth="2.5" strokeDasharray="5 5" opacity=".55" />
        <circle cx="60" cy="60" r="44" fill="var(--paper-3)" />
        <svg x="22" y="22" width="76" height="76" viewBox="0 0 300 300" style={{ filter: 'brightness(0)', opacity: 0.13 }}>{SCENES[c.game]?.(p)}</svg>
      </svg>
    );
  const bg = n === 2 ? '#131a3d' : n === 4 ? '#f6bd2c' : p.bg;
  return (
    <span className={clsx('chakri block', className)}>
      <svg viewBox="0 0 120 120" className="chakri-disc block w-full" aria-hidden>
        <defs>
          <linearGradient id="ch-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff4c2" /><stop offset=".45" stopColor="#f0b52c" /><stop offset="1" stopColor="#b9821a" /></linearGradient>
          <linearGradient id="ch-prism" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff5f9e" /><stop offset=".25" stopColor="#ffe14d" /><stop offset=".5" stopColor="#4dffb0" /><stop offset=".75" stopColor="#4db8ff" /><stop offset="1" stopColor="#c44dff" /></linearGradient>
          <clipPath id="ch-in"><circle cx="60" cy="60" r="46" /></clipPath>
        </defs>
        <path d={EDGE} fill={n === 4 ? 'url(#ch-gold)' : n === 3 ? 'url(#ch-prism)' : RIM[n - 1]} stroke={K} strokeWidth="2.6" strokeLinejoin="round" />
        <circle cx="60" cy="60" r="48.5" fill={bg} stroke={K} strokeWidth="2.6" />
        <g clipPath="url(#ch-in)">
          {Array.from({ length: 12 }, (_, i) => <path key={i} d="M60 60L54 0h12z" fill={n === 2 ? '#26326b' : n === 4 ? '#ffe48f' : p.light} opacity={n === 1 ? 0.45 : 0.6} transform={`rotate(${i * 30} 60 60)`} />)}
          {n === 2 && [[28, 30], [90, 26], [96, 70], [24, 76], [60, 18]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 2 ? 1.6 : 2.2} fill="#fff" />)}
          <svg x="17" y="18" width="86" height="86" viewBox="0 0 300 300" style={n === 4 ? { filter: 'sepia(1) saturate(2.6) hue-rotate(-8deg) contrast(1.05)' } : n === 2 ? { filter: 'saturate(1.25) brightness(.92)' } : undefined}>{SCENES[c.game]?.(n === 2 ? { ...p, bg: '#131a3d', deep: '#0c1130' } : p)}</svg>
          {n === 3 && <rect className="chakri-prism" x="0" y="0" width="120" height="120" fill="url(#ch-prism)" opacity=".42" />}
          {n > 1 && <rect className="sheen" x="0" y="-10" width="24" height="140" fill="#fff" opacity={n === 4 ? 0.55 : 0.28} transform="skewX(-18)" />}
        </g>
        <path d="M24 44Q32 24 52 19" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" opacity=".75" />
        <circle cx="60" cy="60" r="4" fill={K} opacity=".9" /><circle cx="60" cy="60" r="1.7" fill="#fff" />
      </svg>
    </span>
  );
}

/** The chips packet everything comes in. `open` tears the top strip away. */
export function PacketArt({ className, open, tint = '#e2473f' }: { className?: string; open?: boolean; tint?: string }) {
  const zig = (y: number, up: boolean) => Array.from({ length: 21 }, (_, i) => `L${10 + i * 7} ${y + (i % 2 ? (up ? -5 : 5) : 0)}`).join('');
  return (
    <svg viewBox="0 0 160 210" className={className} aria-hidden>
      <path d={`M10 ${open ? 34 : 14}${zig(open ? 34 : 14, true)}V196${zig(196, false).split('L').reverse().filter(Boolean).map((s) => 'L' + s).join('')}Z`} fill={tint} stroke={K} strokeWidth="4" strokeLinejoin="round" />
      <path d="M22 40Q30 110 20 182M138 40q-8 70 2 142" stroke="#fff" strokeWidth="5" opacity=".35" fill="none" strokeLinecap="round" />
      <path d={`M12 ${open ? 46 : 30}H148M12 182H148`} stroke={K} strokeWidth="2.5" strokeDasharray="4 4" opacity=".6" />
      <g transform="translate(80 118)">
        {Array.from({ length: 16 }, (_, i) => <path key={i} d="M0 0L-7 -52h14z" fill="#ffd23f" transform={`rotate(${i * 22.5})`} />)}
        <circle r="37" fill="#fff6e0" stroke={K} strokeWidth="3.5" />
        <circle r="29" fill="#2f63e6" stroke={K} strokeWidth="3" />
        <path d="M-12 12L12 -12M-12 -12L12 12" stroke="#ffd83f" strokeWidth="8" strokeLinecap="round" />
      </g>
      <g textAnchor="middle" style={{ fontFamily: 'var(--font-poster)' }}><text x="80" y="66" fontSize="23" fill="#fff6e0" stroke={K} strokeWidth="6" strokeLinejoin="round" paintOrder="stroke">Chakri</text><text x="80" y="177" fontSize="13" fill="#fff6e0">free inside!</text></g>
      {!open && <path d="M10 14v16h140V14" fill="none" />}
    </svg>
  );
}
````

**components/celebrate/cheers.ts**

````ts
/**
 * How each game celebrates a win: three different scenes per game, so the same win rarely looks
 * the same twice. `move` is the choreography (see stage.ts), `props` are the stickers it uses,
 * `text` is painted across it and `say` is what the announcer calls out (public/voice).
 */
export type Move = 'smash' | 'rain' | 'orbit' | 'stampede' | 'cannons' | 'vortex' | 'tower' | 'wave' | 'stamp' | 'curtain' | 'rocket' | 'train' | 'tumble' | 'bubbles';
export interface Cheer { move: Move; text: string; props: string[]; say: string }
const c = (move: Move, text: string, props: string, say: string): Cheer => ({ move, text, props: props.split(' '), say });

export const CHEERS: Record<string, [Cheer, Cheer, Cheer]> = {
  'hand-cricket': [c('smash', 'Out of the park!', '⚾ 🏏 🏟️', 'That’s out of the park! What a hit!'), c('wave', 'The crowd goes wild!', '👏 🥳 🏏 🙌', 'Listen to that crowd!'), c('cannons', 'Champions!', '🏆 🏏 🧤 ⚾', 'Champions! Lift that trophy!')],
  'name-place-animal-thing': [c('stamp', 'Full marks!', '💯 📝 ✏️', 'Full marks! Straight A’s!'), c('orbit', 'Around the world!', '🌍 🦁 🗺️ 🥭', 'Name, place, animal, winner!'), c('vortex', 'Big brain!', '🧠 💡 📚 ✨', 'What a big brain!')],
  'tic-tac-toe': [c('stamp', 'Three in a row!', '✏️ ⭐ 📝', 'Three in a row! Easy!'), c('train', 'Lined up!', '⭐ 🌟 ⭐ 🌟', 'All lined up, and it’s a win!'), c('tumble', 'Checkmate-ish!', '🎯 ✏️ ⭐', 'They never saw it coming!')],
  'dots-and-boxes': [c('tower', 'Boxed them in!', '📦 🎁 🧊 🎁', 'Boxed them right in!'), c('rain', 'All mine!', '🎁 📦 🐝', 'Mine, mine, mine, all mine!'), c('wave', 'Landlord!', '📦 👑 🎁', 'You own the whole street!')],
  sos: [c('rocket', 'S.O.S. received!', '🛟 🌊 📞', 'Message received, loud and clear!'), c('bubbles', 'Rescued it!', '🛟 🐚 🌊', 'What a rescue!'), c('stamp', 'Signal sent!', '📣 🔤 ⚡', 'Signal sent, game over!')],
  'rock-paper-scissors': [c('smash', 'Rock solid!', '✊ 🪨 💥', 'Rock solid! Boom!'), c('orbit', 'Mind reader!', '✊ ✋ ✌️ 🔮', 'You read their mind!'), c('cannons', 'Snip snip!', '✌️ ✋ 📝', 'Too quick! Hands down!')],
  'dumb-charades': [c('curtain', 'Take a bow!', '🎭 🌼 🎬', 'Take a bow, superstar!'), c('rain', 'Blockbuster!', '🍿 🎟️ 🎬', 'It’s a blockbuster!'), c('stampede', 'Red carpet!', '📸 🎬 🎭 🌟', 'The cameras love you!')],
  'word-chain': [c('train', 'Unbroken!', '🔗 🔤 🔗 🔠', 'Unbroken! What a chain!'), c('vortex', 'Wordsmith!', '🪶 📚 🔤', 'A true wordsmith!'), c('stamp', 'Last word!', '📣 🔤 ⚡', 'And you get the last word!')],
  'snake-and-ladder': [c('rocket', 'Home on 100!', '🪜 🚀 💯', 'One hundred! You’re home!'), c('train', 'Snake charmer!', '🐍 🎵 🐍 🎶', 'Not even the snakes could stop you!'), c('tower', 'Top of the world!', '🪜 🎲 ⭐', 'Right to the top!')],
  'memory-cards': [c('orbit', 'Total recall!', '🃏 🧠 🐘', 'Total recall! Incredible!'), c('tumble', 'Perfect match!', '🃏 ✨ 📌', 'It’s a perfect match!'), c('rain', 'You knew it!', '🔮 🃏 ✨', 'You just knew, didn’t you?')],
  hangman: [c('rocket', 'Saved!', '🎈 🗝️ 🎉', 'Saved, at the very last letter!'), c('stamp', 'Cracked it!', '🗝️ 🔎 🔤', 'You cracked the code!'), c('bubbles', 'Phew!', '😅 🎈 ✨', 'Phew! That was close!')],
  'would-you-rather': [c('tumble', 'Called it!', '🪙 👁️ ✨', 'You called it!'), c('orbit', 'Mind meld!', '🧠 👁️ 🔮', 'You know them too well!'), c('wave', 'People person!', '🤔 🙌 😜 🥳', 'What a people person!')],
  'twenty-questions': [c('smash', 'Case closed!', '🔍 🕵️ 💡', 'Case closed, detective!'), c('vortex', 'Elementary!', '❓ 🔍 💡', 'Elementary!'), c('stamp', 'Solved!', '🕵️ 🗝️ ❓', 'Solved, with questions to spare!')],
  tambola: [c('cannons', 'Full house!', '🎟️ 🔢 🎉 🌼', 'Full house! Full house!'), c('bubbles', 'Lucky numbers!', '🍀 🔢 🎟️', 'Your lucky numbers came up!'), c('rain', 'Jackpot!', '🪙 🎟️ 🔔', 'It’s your lucky day!')],
  ludo: [c('stampede', 'Home run!', '🎲 🦁 🐘 🏠', 'All four are home!'), c('tumble', 'Six! Six! Six!', '🎲 👑 🎲', 'The king of Ludo!'), c('curtain', 'All hail!', '👑 🤴 🎺', 'All hail the king!')],
  'paper-football': [c('smash', 'Gooaaal!', '⚽ 🥅 👟', 'Goal! What a goal!'), c('wave', 'They’re on their feet!', '⚽ 📣 🙌 👏', 'The whole stadium is on its feet!'), c('cannons', 'Golden boot!', '👟 ⚽ 🏆', 'And the golden boot goes to you!')],
  'chinese-whispers': [c('bubbles', 'Loud and clear!', '👂 📞 🤫', 'Loud and clear!'), c('train', 'Pass it on!', '🤫 👂 📣 📞', 'Pass it on, you won!'), c('stamp', 'Heard it first!', '📣 👂 ⚡', 'You heard it here first!')],
  'truth-or-dare': [c('vortex', 'Fearless!', '🔥 🥤 ⚡', 'Absolutely fearless!'), c('rocket', 'Dare accepted!', '🦸 🌶️ 🔥', 'Dare accepted, and nailed!'), c('orbit', 'Nothing to hide!', '🤫 🥤 💌', 'Nothing left to hide!')],
  antakshari: [c('curtain', 'Encore!', '🎤 🎶 🌼', 'Encore! Encore!'), c('wave', 'Chart topper!', '🎵 🎤 🥁 🎶', 'Straight to number one!'), c('cannons', 'What a voice!', '🎤 🎵 🪗', 'What a voice!')],
  'guess-the-drawing': [c('stamp', 'Masterpiece!', '🎨 🖍️ 🖼️', 'It’s a masterpiece!'), c('cannons', 'Colour explosion!', '🖍️ 🎨 🌈', 'Hang it in a gallery!'), c('curtain', 'Unveiled!', '🖼️ 🎨 ✨', 'Going once, going twice, sold!')],
  carrom: [c('smash', 'Queen covered!', '👑 🎯 💥', 'Queen, and covered!'), c('orbit', 'Board cleared!', '🎯 ⭐ 🐯', 'Cleared the board!'), c('tumble', 'Pocketed!', '🎯 👑 ⭐', 'Straight into the pocket!')],
  goli: [c('smash', 'Kancha king!', '💎 🪐 💥', 'King of the marbles!'), c('rain', 'Pockets full!', '💎 🪐 🔮', 'Your pockets are full!'), c('cannons', 'What a shot!', '🎯 💎 ✨', 'What a shot!')],
  stapoo: [c('tower', 'Home square!', '🪨 🧱 🏠 ⭐', 'Hop, hop, home!'), c('stampede', 'Didn’t touch a line!', '👟 🪨 🌟', 'Not one line touched!'), c('bubbles', 'Light as air!', '🎈 👟 ☁️', 'Light as air!')],
  kabaddi: [c('stampede', 'Super raid!', '🐂 🐺 🦅', 'Super raid! Unstoppable!'), c('smash', 'Le panga!', '💪 💥 🐯', 'Kabaddi, kabaddi, kabaddi! You win!'), c('wave', 'All out!', '🙌 💪 👏 🐂', 'All out! It’s all over!')],
  'kho-kho': [c('stampede', 'Untouchable!', '🏃 🐆 ⚡', 'Nobody could touch you!'), c('train', 'Kho! Kho! Kho!', '👟 📯 🏃 📣', 'Kho! Kho! Kho! And that’s the game!'), c('rocket', 'Lightning feet!', '👟 ⚡ 🏃', 'Lightning feet!')],
  lagori: [c('tower', 'All seven up!', '🪨 🧱 🪨 🧱', 'All seven stones are up!'), c('smash', 'Stacked!', '🗿 🧱 💥', 'Stacked and standing!'), c('cannons', 'Pitthu!', '⚾ 🧱 🎉', 'Pitthu! What a finish!')],
  'connect-four': [c('rain', 'Four in a row!', '🔴 🟡 🔴 🟡', 'Four in a row!'), c('train', 'Connected!', '🟡 🔴 🟡 🔴', 'All connected!'), c('tower', 'Dropped it in!', '🔴 🟡 🥇', 'Dropped it in, and won it!')],
  'type-racer': [c('stampede', 'Chequered flag!', '🏎️ 🛺 🏁 ⚡', 'And there’s the chequered flag!'), c('rocket', 'Full throttle!', '🚀 ⌨️ ⚡', 'Full throttle!'), c('wave', 'Pole position!', '🏁 🏎️ 🏆 🏁', 'Pole position!')],
  'typing-test': [c('cannons', 'Lightning fingers!', '⌨️ ⚡ 🔤', 'Lightning fingers!'), c('rain', 'Smoking keys!', '🔤 🔠 🔥', 'Those keys are smoking!'), c('stamp', 'New pace!', '⏱️ ⌨️ 💯', 'That was quick!')],
  'wordle-race': [c('tower', 'All green!', '🟩 🟩 🟨 🟩', 'All green! Genius!'), c('stamp', 'Word up!', '🔤 🟩 ✨', 'You got the word!'), c('vortex', 'Word wizard!', '🧙 🪄 🔤', 'You’re a word wizard!')],
  'sequence-memory': [c('orbit', 'Perfect recall!', '🧠 ✨ 🧩', 'Perfect recall!'), c('bubbles', 'In the zone!', '🪩 ✨ 🎶', 'You are in the zone!'), c('vortex', 'Photographic!', '📸 🧠 ⚡', 'A photographic memory!')],
  'trump-cards': [c('tumble', 'Trumped!', '🃏 👑 🎴', 'Trumped! Every last card!'), c('rain', 'The whole deck!', '🎴 🃏 ⭐', 'You’ve got the whole deck!'), c('stampede', 'Card shark!', '🦈 🃏 🌊', 'Watch out, card shark!')],
};
export const DEFAULT_CHEERS = CHEERS['tic-tac-toe']!;

/** Tambola callers have a line for the famous numbers. */
export const HOUSIE: Record<number, string> = {
  1: 'First on the board. Number one!', 2: 'One little duck. Two.', 3: 'Cup of tea. Three.', 4: 'Knock at the door. Four.', 5: 'High five! Five.', 6: 'Hit it for six!', 7: 'Lucky seven!', 8: 'Garden gate. Eight.', 9: 'Doctor’s orders. Nine.', 10: 'A perfect ten!',
  11: 'Legs eleven!', 12: 'One dozen. Twelve.', 13: 'Unlucky for some. Thirteen.', 16: 'Sweet sixteen!', 18: 'Now you can vote. Eighteen!', 20: 'Two and oh. One score. Twenty.', 21: 'Key of the door. Twenty-one.', 22: 'Two little ducks. Twenty-two. Quack quack!', 24: 'Two dozen. Twenty-four.', 25: 'Quarter century. Twenty-five!',
  30: 'Blind thirty! Three and zero.', 33: 'All the threes. Thirty-three!', 36: 'Three dozen. Thirty-six.', 40: 'Life begins at forty!', 44: 'All the fours. Forty-four!', 45: 'Halfway there. Forty-five.', 47: 'Year of independence. Forty-seven!', 50: 'Half century! Fifty!', 55: 'All the fives. Fifty-five!', 57: 'All the beans. Fifty-seven.',
  60: 'Three score. Sixty.', 65: 'Retirement age. Sixty-five.', 66: 'Clickety-click! Sixty-six.', 69: 'Same either way up. Sixty-nine.', 75: 'Diamond jubilee. Seventy-five!', 77: 'Sunset strip. Seventy-seven!', 80: 'Eight and blank. Eighty!', 83: 'World Cup year! Eighty-three!', 88: 'Two snowmen, side by side. Eighty-eight!', 90: 'Top of the house. Ninety!',
};
````

**components/celebrate/stage.ts**

````ts
import { stickerUrl } from '@/components/Sticker';
import type { Cheer, Move } from './cheers';

/**
 * The celebration stage: fourteen choreographies drawn on one canvas. Each gets the game's own
 * props and lettering, so 32 games × 3 scenes never look alike. Runs about four seconds.
 */
interface Actor { img: HTMLImageElement; x: number; y: number; vx: number; vy: number; s: number; r: number; vr: number; born: number; life: number; kind?: number; a?: number }

const INK = '#17204a';
const CREAM = '#fff6e0';
const SHOW = ['#ffd23f', '#e2473f', '#2f63e6', '#1f9a6a', '#7450dd', '#f07b34'];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]!;
const out3 = (k: number) => 1 - (1 - k) ** 3;
const back = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
const clamp = (k: number) => Math.max(0, Math.min(1, k));

export function perform(canvas: HTMLCanvasElement, cheer: Cheer, done: () => void): () => void {
  const x = canvas.getContext('2d')!;
  const dpr = Math.min(1.75, window.devicePixelRatio || 1);
  const W = (canvas.width = window.innerWidth * dpr);
  const H = (canvas.height = window.innerHeight * dpr);
  const U = Math.min(W, H * 1.1) / 100; // one unit of stage
  const imgs = cheer.props.map((p) => Object.assign(new Image(), { src: stickerUrl(p) }));
  const actors: Actor[] = [];
  const bits: { x: number; y: number; vx: number; vy: number; c: string; s: number; r: number; vr: number; born: number; life: number }[] = [];
  const add = (a: Partial<Actor>, t: number, i = Math.floor(Math.random() * imgs.length)) => actors.push({ img: imgs[i % imgs.length]!, x: 0, y: 0, vx: 0, vy: 0, s: 10 * U, r: 0, vr: 0, born: t, life: 4, ...a });
  const burst = (cx: number, cy: number, n: number, t: number, v = 60) => {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 7);
      const k = rnd(0.3, 1) * v * U;
      bits.push({ x: cx, y: cy, vx: Math.cos(a) * k, vy: Math.sin(a) * k - 15 * U, c: pick(SHOW), s: rnd(1, 2.4) * U, r: a, vr: rnd(-9, 9), born: t, life: rnd(1.1, 2.1) });
    }
  };
  const once = new Set<string>();
  const at = (id: string, when: number, t: number, fn: () => void) => {
    if (t >= when && !once.has(id)) once.add(id), fn();
  };
  let shake = 0;

  const scenes: Record<Move, (t: number, dt: number) => void> = {
    smash(t) {
      const k = clamp(t / 0.55);
      if (k < 1) {
        const s = (4 + 62 * k ** 4) * U;
        draw(imgs[0]!, W / 2 + Math.sin(k * 7) * 18 * U * (1 - k), H * 0.46 - (1 - k) * 22 * U, s, k * 11);
      }
      at('hit', 0.55, t, () => {
        shake = 1;
        burst(W / 2, H * 0.46, 70, t, 85);
        for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28; add({ x: W / 2, y: H * 0.46, vx: Math.cos(a) * rnd(35, 75) * U, vy: Math.sin(a) * rnd(35, 75) * U - 20 * U, vr: rnd(-6, 6), s: rnd(8, 15) * U, kind: 1 }, t, i); }
      });
      if (t > 0.55 && t < 3) {
        // Cracks in the glass.
        x.save();
        x.globalAlpha = clamp((3 - t) / 0.8) * 0.9;
        x.strokeStyle = CREAM;
        x.lineWidth = 0.6 * U;
        for (let i = 0; i < 11; i++) {
          const a = (i / 11) * 6.28 + 0.3;
          x.beginPath();
          x.moveTo(W / 2, H * 0.46);
          for (let j = 1; j < 5; j++) x.lineTo(W / 2 + Math.cos(a + ((i * j * 37) % 10) / 34) * j * 14 * U * out3(clamp((t - 0.55) / 0.2)), H * 0.46 + Math.sin(a + ((i * j * 53) % 10) / 34) * j * 14 * U * out3(clamp((t - 0.55) / 0.2)));
          x.stroke();
        }
        x.restore();
      }
    },
    rain(t) { if (t < 2.2 && Math.random() < 0.5) add({ x: rnd(0, W), y: -10 * U, vy: rnd(10, 40) * U, vx: rnd(-6, 6) * U, vr: rnd(-3, 3), s: rnd(8, 15) * U, kind: 2 }, t); },
    orbit(t) {
      const n = 12;
      const grow = t < 2.6 ? back(clamp(t / 0.7)) : 1 + (t - 2.6) * 2.4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.28 + t * 1.5;
        const depth = Math.sin(a);
        draw(imgs[i % imgs.length]!, W / 2 + Math.cos(a) * 40 * U * grow, H * 0.45 + depth * 21 * U * grow, (11 + depth * 4) * U * clamp(t / 0.4), Math.sin(t * 3 + i) * 0.3, clamp((3.6 - t) / 0.7));
      }
      at('b', 2.6, t, () => burst(W / 2, H * 0.45, 60, t, 80));
    },
    stampede(t) {
      if (t < 2.6 && Math.random() < 0.42) { const y = rnd(0.2, 0.92); add({ x: -14 * U, y: y * H, vx: rnd(75, 130) * U, s: (8 + y * 10) * U, kind: 3, life: 3 }, t); }
      x.save();
      x.globalAlpha = 0.5 * clamp(t / 0.2) * clamp((3 - t) / 0.6);
      x.strokeStyle = CREAM;
      x.lineCap = 'round';
      for (let i = 0; i < 18; i++) { const p = (t * (1.1 + (i % 5) * 0.2) + i * 0.13) % 1.3; x.lineWidth = (0.4 + (i % 3) * 0.3) * U; x.beginPath(); x.moveTo((p - 0.25) * W, ((i * 61) % 100) / 100 * H); x.lineTo((p - 0.12) * W, ((i * 61) % 100) / 100 * H); x.stroke(); }
      x.restore();
      at('s', 0.05, t, () => (shake = 0.5));
    },
    cannons(t) {
      for (const [i, w] of [0, 0.45, 0.9, 1.35].entries()) at(`c${i}`, w, t, () => { for (const side of [0, 1]) { for (let j = 0; j < 7; j++) add({ x: side ? W : 0, y: H, vx: (side ? -1 : 1) * rnd(20, 75) * U, vy: -rnd(75, 130) * U, vr: rnd(-6, 6), s: rnd(8, 14) * U, kind: 1 }, t, j); burst(side ? W : 0, H, 18, t, 110); } });
    },
    vortex(t) {
      const n = 22;
      if (t < 1.35) for (let i = 0; i < n; i++) { const k = clamp((t - i * 0.016) / 1.2); const r = (1 - k ** 2) * 75 * U; const a = i * 0.9 + k * 9; draw(imgs[i % imgs.length]!, W / 2 + Math.cos(a) * r, H * 0.45 + Math.sin(a) * r * 0.75, (13 - k * 7) * U, a, clamp(k * 5)); }
      at('x', 1.3, t, () => { shake = 0.7; burst(W / 2, H * 0.45, 80, t, 90); for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.28; add({ x: W / 2, y: H * 0.45, vx: Math.cos(a) * 70 * U, vy: Math.sin(a) * 70 * U - 12 * U, vr: rnd(-7, 7), s: rnd(9, 14) * U, kind: 1 }, t, i); } });
    },
    tower(t) {
      const n = 7;
      const size = Math.min(13 * U, H / 11);
      const lean = t > 2.1 ? Math.min(1.5, (t - 2.1) ** 2 * 1.6) : Math.sin(t * 7) * 0.012;
      x.save();
      x.translate(W * 0.5, H * 0.97);
      x.rotate(lean);
      for (let i = 0; i < n; i++) { const k = clamp((t - i * 0.2) / 0.22); if (k > 0) { draw(imgs[i % imgs.length]!, Math.sin(i * 2.3) * 1.2 * U, -size * (i + 0.5) * 0.92 - (1 - k * k) * 60 * U, size * 1.12, Math.sin(i * 5) * 0.08, clamp((3.4 - t) / 0.5)); } at(`t${i}`, i * 0.2 + 0.2, t, () => (shake = 0.22)); }
      x.restore();
      at('fall', 2.85, t, () => { shake = 0.8; burst(W * 0.75, H * 0.85, 50, t, 70); });
    },
    wave(t) {
      const n = Math.ceil(W / (12 * U)) + 1;
      for (let row = 0; row < 3; row++) for (let i = 0; i < n; i++) { const p = Math.max(0, Math.sin(t * 5 - i * 0.55 - row * 0.4)); draw(imgs[(i + row) % imgs.length]!, (i + (row % 2) / 2) * 12 * U, H - (row * 9 - 2) * U - p * 17 * U + (1 - out3(clamp(t / 0.5))) * 40 * U + clamp((t - 3) / 0.6) * 60 * U, (13 - row) * U, p * 0.25); }
      if (t < 2.4 && Math.random() < 0.2) burst(rnd(0.1, 0.9) * W, H * rnd(0.1, 0.4), 12, t, 35);
    },
    stamp(t) {
      const n = 9;
      for (let i = 0; i < n; i++) { const w = 0.35 + i * 0.13; const k = clamp((t - w) / 0.16); if (k <= 0) continue; const a = (i / n) * 6.28 - 1.2; draw(imgs[i % imgs.length]!, W / 2 + Math.cos(a) * 41 * U, H * 0.45 + Math.sin(a) * 27 * U, (14 + (1 - k) * 26) * U, Math.sin(i * 9) * 0.5, k * clamp((3.4 - t) / 0.5)); at(`p${i}`, w + 0.14, t, () => { shake = 0.3; burst(W / 2 + Math.cos(a) * 41 * U, H * 0.45 + Math.sin(a) * 27 * U, 8, t, 32); }); }
    },
    curtain(t) {
      const open = out3(clamp((t - 0.35) / 1.1)) - out3(clamp((t - 2.9) / 0.7)) * 0;
      for (const side of [-1, 1]) {
        x.save();
        x.globalAlpha = clamp((3.3 - t) / 0.4);
        const w = W * 0.56 * (1 - open * 0.8);
        const x0 = side < 0 ? 0 : W - w;
        x.fillStyle = '#b3262e';
        x.fillRect(x0, 0, w, H);
        for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? '#d63b34' : '#8f1d27'; x.fillRect(x0 + (i * w) / 9, 0, w / 13, H); }
        x.fillStyle = '#ffd23f';
        x.fillRect(side < 0 ? w - U : W - w, 0, U, H);
        x.restore();
      }
      // A spotlight and flowers thrown on stage.
      const g = x.createRadialGradient(W / 2, H * 0.45, 5 * U, W / 2, H * 0.45, 55 * U);
      g.addColorStop(0, `rgba(255,246,200,${0.5 * open * clamp((3.4 - t) / 0.5)})`);
      g.addColorStop(1, 'rgba(255,246,200,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
      if (t > 0.8 && t < 2.5 && Math.random() < 0.28) { const l = Math.random() < 0.5; add({ x: l ? 0 : W, y: H * 0.95, vx: (l ? 1 : -1) * rnd(20, 60) * U, vy: -rnd(60, 95) * U, vr: rnd(-5, 5), s: rnd(8, 13) * U, kind: 1 }, t); }
    },
    rocket(t) {
      const k = clamp(t / 0.95);
      const py = H * 1.05 - out3(k) * H * 0.75;
      if (k < 1) { draw(imgs[1 % imgs.length]!, W / 2 + Math.sin(k * 16) * 1.5 * U, py, 17 * U, Math.sin(k * 16) * 0.05); if (Math.random() < 0.9) bits.push({ x: W / 2 + rnd(-2, 2) * U, y: py + 9 * U, vx: rnd(-6, 6) * U, vy: rnd(20, 50) * U, c: pick(['#ffd23f', '#f07b34', '#fff6e0']), s: rnd(1.2, 3) * U, r: 0, vr: 3, born: t, life: 0.6 }); }
      for (const [i, w] of [0.95, 1.35, 1.75, 2.15].entries()) at(`r${i}`, w, t, () => { const [cx, cy] = [[0.5, 0.3], [0.22, 0.25], [0.78, 0.22], [0.5, 0.16]][i]!; shake = i ? 0.2 : 0.7; burst(cx! * W, cy! * H, 46, t, 70); for (let j = 0; j < 9; j++) { const a = (j / 9) * 6.28; add({ x: cx! * W, y: cy! * H, vx: Math.cos(a) * 45 * U, vy: Math.sin(a) * 45 * U, vr: rnd(-4, 4), s: rnd(7, 12) * U, kind: 1 }, t, j); } });
    },
    train(t) {
      const n = 14;
      for (let i = 0; i < n; i++) { const p = t * 0.52 - i * 0.052; if (p < -0.1 || p > 1.4) continue; const q = (d: number) => [d * 1.2 * W - 0.1 * W, H * 0.5 + Math.sin(d * 11) * H * 0.3] as const; const [ax, ay] = q(p); const [bx, by] = q(p + 0.01); draw(imgs[i % imgs.length]!, ax, ay, (i ? 13 : 18) * U, Math.atan2(by - ay, bx - ax) * 0.4); if (Math.random() < 0.05) burst(ax, ay, 4, t, 18); }
    },
    tumble(t) {
      const k = clamp(t / 1.05);
      const y = H * 0.44 - Math.abs(Math.cos(k * 3.14 * 1.5)) * (1 - k) * 55 * U - (1 - clamp(k * 3)) * 60 * U;
      const flip = Math.cos(k * 28 * (1 - k * 0.4));
      if (t < 1.6) { x.save(); x.translate(W / 2, y); x.scale(k < 1 ? Math.max(0.08, Math.abs(flip)) : 1, 1); draw(imgs[0]!, 0, 0, 40 * U * clamp((1.6 - t) / 0.3), (1 - k) * 5); x.restore(); }
      at('land', 1.05, t, () => { shake = 0.8; burst(W / 2, H * 0.44, 60, t, 75); });
      if (t > 1.1 && t < 2.3 && Math.random() < 0.35) add({ x: rnd(0, W), y: -8 * U, vy: rnd(25, 55) * U, vr: rnd(-6, 6), s: rnd(7, 12) * U, kind: 2 }, t);
    },
    bubbles(t) { if (t < 2.4 && Math.random() < 0.4) add({ x: rnd(0.05, 0.95) * W, y: H + 8 * U, vy: -rnd(28, 55) * U, s: rnd(9, 17) * U, kind: 4, a: rnd(0, 6), life: rnd(1.4, 2.6) }, t); },
  };

  function draw(img: HTMLImageElement, cx: number, cy: number, s: number, r = 0, alpha = 1) {
    if (!img.complete || !img.naturalWidth || alpha <= 0 || s <= 0) return;
    x.save();
    x.globalAlpha *= alpha;
    x.translate(cx, cy);
    x.rotate(r);
    x.drawImage(img, -s / 2, -s / 2, s, s);
    x.restore();
  }

  /** Painted lettering that slams in, letter by letter, on up to two lines. */
  const lines = (() => {
    const words = cheer.text.split(' ');
    if (cheer.text.length < 12 || words.length < 2) return [cheer.text];
    let best = 1;
    for (let i = 1; i < words.length; i++) if (Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length) < Math.abs(words.slice(0, best).join(' ').length - words.slice(best).join(' ').length)) best = i;
    return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  })();
  const lead = { smash: 0.55, vortex: 1.3, tumble: 1.05, rocket: 0.95, tower: 0.5, curtain: 0.7 }[cheer.move as string] ?? 0.15;
  const longest = Math.max(...lines.map((s) => s.length));
  const fs = Math.min((W * 0.92) / (longest * 0.56), 19 * U, H * 0.2);
  function letters(t: number) {
    if (t < lead) return;
    x.save();
    x.font = `${fs}px Shrikhand, serif`;
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    const fade = clamp((3.9 - t) / 0.45);
    x.globalAlpha = fade;
    x.translate(W / 2, H * 0.45);
    x.rotate(-0.045);
    lines.forEach((line, li) => {
      const total = x.measureText(line).width;
      let cx = -total / 2;
      const y = (li - (lines.length - 1) / 2) * fs * 1.04;
      const spots = [...line].map((ch) => { const w = x.measureText(ch).width; const p = cx + w / 2; cx += w; return [ch, p, w] as const; });
      for (const pass of [0, 1]) spots.forEach(([ch, p, w], i) => {
        const k = clamp((t - lead - (i + li * 5) * 0.025) / 0.26);
        if (k <= 0) return;
        const pop = back(k);
        x.save();
        x.translate(p, y + Math.sin(t * 5 + i * 0.6) * fs * 0.018 * k);
        x.scale(pop * (1 + (1 - k) * 0.9), pop * (1 + (1 - k) * 0.9));
        if (pass === 0) { x.strokeStyle = INK; x.lineWidth = fs * 0.24; x.strokeText(ch, -w / 2, fs * 0.055); x.strokeText(ch, -w / 2, 0); }
        else { x.fillStyle = li % 2 ? '#ffd23f' : CREAM; x.fillText(ch, -w / 2, 0); }
        x.restore();
      });
    });
    x.restore();
  }

  let raf = 0;
  let start = 0;
  let last = 0;
  const frame = (now: number) => {
    if (!start) start = last = now;
    const t = (now - start) / 1000;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, W, H);
    // The room dims so the show reads over any board.
    x.fillStyle = `rgba(17,22,52,${0.5 * clamp(t / 0.25) * clamp((3.9 - t) / 0.5)})`;
    x.fillRect(0, 0, W, H);
    if (shake > 0.01) { x.translate(rnd(-1, 1) * shake * 2.4 * U, rnd(-1, 1) * shake * 2.4 * U); shake *= 0.86; }
    scenes[cheer.move](t, dt);
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]!;
      const age = t - b.born;
      if (age > b.life) { bits.splice(i, 1); continue; }
      b.vy += 95 * U * dt; b.vx *= 0.985; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
      x.save(); x.globalAlpha = clamp((b.life - age) * 3); x.translate(b.x, b.y); x.rotate(b.r); x.fillStyle = b.c; x.fillRect(-b.s, -b.s / 2, b.s * 2, b.s); x.restore();
    }
    for (let i = actors.length - 1; i >= 0; i--) {
      const a = actors[i]!;
      const age = t - a.born;
      if (age > a.life || a.y > H + 30 * U || a.x > W + 30 * U) { actors.splice(i, 1); continue; }
      if (a.kind === 1 || a.kind === 2) a.vy += 95 * U * dt;
      if (a.kind === 2 && a.y > H - a.s * 0.4 && a.vy > 0) { a.vy *= -0.55; a.vx += rnd(-12, 12) * U; a.y = H - a.s * 0.4; }
      a.x += a.vx * dt; a.y += a.vy * dt; a.r += a.vr * dt;
      const hop = a.kind === 3 ? -Math.abs(Math.sin(t * 13 + a.born * 9)) * 4 * U : 0;
      const sway = a.kind === 4 ? Math.sin(t * 3 + (a.a ?? 0)) * 4 * U : 0;
      if (a.kind === 4 && age > a.life - 0.12) { burst(a.x + sway, a.y, 5, t, 25); actors.splice(i, 1); continue; }
      draw(a.img, a.x + sway, a.y + hop, a.s, a.r + (a.kind === 3 ? Math.sin(t * 13 + a.born * 9) * 0.15 : 0), clamp((3.9 - t) / 0.5));
    }
    letters(t);
    if (t < 4) raf = requestAnimationFrame(frame);
    else { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); done(); }
  };
  let stopped = false;
  void Promise.race([Promise.all([document.fonts.load('40px Shrikhand'), ...imgs.map((i) => i.decode().catch(() => undefined))]), new Promise((r) => setTimeout(r, 900))]).then(() => { if (!stopped) raf = requestAnimationFrame(frame); });
  return () => { stopped = true; cancelAnimationFrame(raf); };
}
````

**lib/sound.ts**

````ts
/**
 * Sound effects, made on the spot (nothing to download). Four packs: each is a small set of
 * instruments, and every cue is a phrase played on them, with a little variation each time so
 * repeated moves never sound like a machine.
 */
let ctx: AudioContext | null = null;
let out: AudioNode | null = null;
let enabled = true;
type Pack = 'classic' | 'wood' | 'tabla' | 'arcade' | 'musicbox';
let pack: Pack = 'classic';

export const setSoundEnabled = (v: boolean) => void (enabled = v);
export const soundOn = () => enabled;
/** The sound pack from the shop (null for the usual sounds). */
export const setSoundPack = (p: string | null | undefined) => void (pack = (['wood', 'tabla', 'arcade', 'musicbox'] as string[]).includes(p ?? '') ? (p as Pack) : 'classic');

export function ac() {
  if (!ctx) {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    // Everything goes through a gentle limiter and a touch of room.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.connect(ctx.destination);
    const room = ctx.createConvolver();
    const n = Math.floor(ctx.sampleRate * 0.55);
    const ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) for (let i = 0, d = ir.getChannelData(ch); i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2;
    room.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.14;
    const bus = ctx.createGain();
    bus.connect(limit);
    bus.connect(room).connect(wet).connect(limit);
    out = bus;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

const vary = (x: number, by = 0.03) => x * (1 + (Math.random() - 0.5) * 2 * by);

/** Partials that ring and fade: bells, wood bars, plucked strings. */
function ring(freq: number, at: number, dur: number, gain: number, partials: [number, number, number][], type: OscillatorType = 'sine') {
  const a = ac()!;
  const t = a.currentTime + at;
  for (const [mult, level, decay] of partials) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.value = freq * mult;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain * level, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * decay);
    o.connect(g).connect(out!);
    o.start(t);
    o.stop(t + dur * decay + 0.03);
  }
}
/** A burst of filtered noise: taps, chalk, claps, cymbals. */
function hiss(at: number, dur: number, gain: number, freq: number, q = 1, kind: BiquadFilterType = 'bandpass') {
  const a = ac()!;
  const t = a.currentTime + at;
  const n = Math.ceil(a.sampleRate * dur);
  const buf = a.createBuffer(1, n, a.sampleRate);
  for (let i = 0, d = buf.getChannelData(0); i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = a.createBufferSource();
  s.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = kind;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.value = gain;
  s.connect(f).connect(g).connect(out!);
  s.start(t);
}
/** A drum: pitch drops as it's struck. */
function thump(from: number, to: number, at: number, dur: number, gain: number) {
  const a = ac()!;
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.6);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

const MARIMBA: [number, number, number][] = [[1, 1, 1], [3.93, 0.28, 0.35], [9.2, 0.07, 0.15]];
const BELL: [number, number, number][] = [[1, 1, 1], [2.01, 0.5, 0.8], [2.99, 0.32, 0.55], [4.2, 0.2, 0.35], [5.4, 0.1, 0.25]];
const TINY: [number, number, number][] = [[1, 1, 1], [5.8, 0.18, 0.4]];

/** One note and one knock per pack; everything else is built from them. */
const PACKS: Record<Pack, { note(f: number, at: number, len?: number, g?: number): void; knock(at: number, g?: number): void }> = {
  classic: { note: (f, at, len = 0.45, g = 0.16) => ring(vary(f, 0.004), at, len, g, MARIMBA), knock: (at, g = 0.3) => (hiss(at, 0.045, g, vary(2100, 0.15), 1.4), thump(vary(420), 190, at, 0.07, g * 0.4)) },
  wood: { note: (f, at, len = 0.3, g = 0.2) => (ring(vary(f / 2, 0.006), at, len, g, [[1, 1, 1], [2.7, 0.4, 0.4]]), hiss(at, 0.03, 0.12, 1500, 2)), knock: (at, g = 0.5) => (hiss(at, 0.03, g, vary(1250, 0.2), 3), thump(vary(310), 120, at, 0.11, g * 0.7)) },
  tabla: { note: (f, at, len = 0.5, g = 0.24) => (ring(vary(f / 2, 0.005), at, len, g, [[1, 1, 1], [2.02, 0.5, 0.6], [3.01, 0.3, 0.4]]), hiss(at, 0.02, 0.1, 3200, 1)), knock: (at, g = 0.5) => (Math.random() < 0.5 ? thump(vary(210), 78, at, 0.34, g * 0.9) : (ring(vary(392), at, 0.32, g * 0.45, [[1, 1, 1], [2.02, 0.5, 0.6]]), hiss(at, 0.02, g * 0.3, 3600))) },
  arcade: { note: (f, at, len = 0.16, g = 0.05) => ring(f, at, len, g, [[1, 1, 1]], 'square'), knock: (at, g = 0.06) => (ring(vary(620, 0.1), at, 0.06, g, [[1, 1, 1]], 'square'), ring(vary(930, 0.1), at + 0.04, 0.06, g, [[1, 1, 1]], 'square')) },
  musicbox: { note: (f, at, len = 1, g = 0.12) => ring(vary(f * 2, 0.002), at, len, g, TINY), knock: (at, g = 0.12) => ring([1568, 1760, 2093, 2349][Math.floor(Math.random() * 4)]!, at, 0.7, g, TINY) },
};

const run = (notes: number[], step: number, len?: number, g?: number) => notes.forEach((f, i) => PACKS[pack].note(f, i * step, len, g));
const N = { C4: 261.6, E4: 329.6, G4: 392, A4: 440, C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784, A5: 880, B5: 987.8, C6: 1046.5, E6: 1318.5, G6: 1568 };

const cues = {
  tap: () => PACKS[pack].knock(0),
  move: () => (PACKS[pack].knock(0), PACKS[pack].note([N.C5, N.D5, N.E5, N.G5][Math.floor(Math.random() * 4)]!, 0.03, 0.2, pack === 'arcade' ? 0.035 : 0.09)),
  turn: () => run([N.G5, N.C6], 0.11),
  error: () => (thump(190, 90, 0, 0.16, 0.3), thump(160, 80, 0.13, 0.2, 0.3)),
  win: () => {
    run([N.C5, N.E5, N.G5, N.C6, N.G5, N.C6, N.E6], 0.1, 0.6);
    [N.C4, N.E4, N.G4].forEach((f) => PACKS[pack].note(f, 0.62, 1.1));
    for (let i = 0; i < 14; i++) hiss(0.65 + Math.random() * 0.9, 0.06, 0.06, 1100 + Math.random() * 1600, 1.2);
    hiss(0.6, 0.9, 0.07, 7000, 0.5, 'highpass');
  },
  lose: () => run([N.G4, N.E4, N.C4], 0.16, 0.5),
  bell: () => [0, 0.17, 0.34, 0.51].forEach((t) => ring(vary(1180, 0.01), t, 0.9, 0.09, BELL)),
  join: () => run([N.E5, N.A5], 0.09, 0.3),
  coin: () => [0, 0.09, 0.17].forEach((t, i) => ring([1975, 2637, 3136][i]!, t, 0.35, 0.06, TINY)),
  /** Foil tearing. */
  rip: () => { for (let i = 0; i < 9; i++) hiss(i * 0.026, 0.05, 0.16 + Math.random() * 0.1, 2600 + Math.random() * 3800, 0.8); },
  shake: () => { for (let i = 0; i < 4; i++) hiss(i * 0.09, 0.07, 0.12, 3800, 0.7); },
  /** What you found, better by rarity. */
  common: () => run([N.C5, N.G5], 0.1),
  rare: () => run([N.C5, N.E5, N.G5, N.B5], 0.09, 0.7),
  epic: () => (run([N.C5, N.E5, N.G5, N.C6, N.E6], 0.085, 0.9), hiss(0.4, 0.8, 0.06, 7600, 0.5, 'highpass')),
  legendary: () => {
    thump(120, 45, 0, 0.7, 0.5);
    run([N.C5, N.F5, N.A5, N.C6, N.E5, N.G5, N.C6, N.E6, N.G6], 0.09, 1.2);
    hiss(0.7, 1.4, 0.09, 6500, 0.4, 'highpass');
  },
  badge: () => (run([N.G4, N.C5, N.E5, N.G5], 0.08, 0.6), [N.C5, N.E5, N.G5].forEach((f) => PACKS[pack].note(f, 0.4, 1))),
  crunch: () => { for (let i = 0; i < 5; i++) hiss(i * 0.03 + Math.random() * 0.02, 0.035, 0.22, 1400 + Math.random() * 2600, 1.1); },
  boom: () => (thump(150, 38, 0, 0.6, 0.7), hiss(0, 0.4, 0.2, 500, 0.5, 'lowpass')),
  pop: () => thump(vary(300, 0.3), 900, 0, 0.08, 0.16),
  whoosh: () => hiss(0, 0.45, 0.14, 900, 0.6),
};

export type Cue = keyof typeof cues;

export function play(cue: Cue) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    if (ac()) cues[cue]();
  } catch {
    /* audio unavailable – ignore */
  }
}
/** Hear a pack without switching to it. */
export function tryPack(p: string) {
  const was = pack;
  setSoundPack(p);
  play('move');
  setTimeout(() => { setSoundPack(p); play('move'); setSoundPack(was); }, 220);
  setTimeout(() => { setSoundPack(p); play('turn'); setSoundPack(was); }, 440);
  setSoundPack(was);
}

// ── The announcer ────────────────────────────────────────────────────────────

let voiceOn = true;
let speaking: HTMLAudioElement | null = null;
export const setVoiceEnabled = (v: boolean) => {
  voiceOn = v;
  if (!v) speaking?.pause();
};
/** Play a recorded line from public/voice (e.g. "win/ludo-2", "housie/47"). One voice at a time. */
export function say(line: string, { force, after = 0 }: { force?: boolean; after?: number } = {}) {
  if (typeof window === 'undefined' || (!force && (!enabled || !voiceOn))) return;
  setTimeout(() => {
    speaking?.pause();
    speaking = new Audio(`/voice/${line}.mp3`);
    speaking.volume = 0.9;
    void speaking.play().catch(() => undefined);
  }, after);
}
````

## Appendix M. Environment variables and packages

**.env.example**

````ini
# ── RECESS server (apps/server/.env) ─────────────────────────────────────────
# Copy to apps/server/.env for local development.

NODE_ENV=development
PORT=4000
HOST=0.0.0.0

# Public URL(s) of the web app. Used for CORS, the Socket.IO origin check and links
# in emails. Comma-separate to allow several origins.
WEB_ORIGIN=http://localhost:5173
# Public URL of this API (Google OAuth callback is built from it).
API_URL=http://localhost:4000

# PostgreSQL. Leave unset (or use pglite:./.data/pglite) for the embedded zero-install
# database in local development. Use a real PostgreSQL URL in production.
DATABASE_URL=postgres://recess:recess@localhost:5432/recess
DATABASE_POOL_MAX=10

# Redis (optional). Persists live room snapshots so matches survive a restart.
# Leave empty to keep ephemeral state in memory (fine for one instance in dev).
REDIS_URL=redis://localhost:6379

# Sessions
SESSION_TTL_DAYS=30
# Override the Secure cookie flag (unset = Secure in production only).
# COOKIE_SECURE=false
# Only if the web app and API live on DIFFERENT sites (not just subdomains).
# Sets SameSite=None; Secure. Prefer same-site subdomains or the single-service deploy.
CROSS_SITE_COOKIES=false

# Encrypts two-step sign-in secrets (32+ characters: openssl rand -hex 32). Production hides two-step
# sign-in without it, and staff can't open the moderation desk. Keep it: a new key breaks everyone's codes.
ENCRYPTION_KEY=
# How many of your own proxies sit in front of the server and add X-Forwarded-For (0 = none).
# Too high lets visitors fake their address and dodge the limits. Not needed on Render.
TRUST_PROXY=0
# Days to keep match replays (0 = don't record any).
REPLAY_DAYS=30
# false = the server never changes tables; run `npm run db:migrate` with an owner role before updates.
MIGRATE_ON_START=true

# Google sign-in (optional). The button only appears when both are set.
# Authorised redirect URI: ${API_URL}/api/auth/google/callback
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# Email for password resets (optional). Without it, development prints the reset
# link to the server console; production reports that email is unavailable.
SMTP_URL=
# true = making an account needs a 6-digit code sent by email. Turn on only once mail arrives.
EMAIL_CODES=false
MAIL_FROM=RECESS <no-reply@example.com>

# Serve the built web app from the API (single-service deploy). Path to apps/web/dist.
SERVE_WEB_DIST=

LOG_LEVEL=info
# How long quick play looks for a real opponent before it offers a bot.
BOT_OFFER_SECONDS=5
# Seconds a dropped player has to reconnect before forfeiting a running game.
RECONNECT_GRACE_SECONDS=60
# Close a room after this many minutes without anyone doing anything (0 = never).
ROOM_IDLE_MINUTES=10
# Matches shorter than this earn no coins (stops instant-forfeit farming)
COIN_MIN_MATCH_SECONDS=25
# Sign-in/sign-up attempts per IP per minute (default 10 in production, 200 in dev).
AUTH_RATE_LIMIT=

# ── Web app (apps/web/.env) ──────────────────────────────────────────────────
# Leave unset when the web app is served by the API or uses the Vite dev proxy.
# Set it when the web app is hosted separately (e.g. Vercel): https://api.example.com
# VITE_API_URL=
# Contact address shown in the footer and on About (nothing is shown when it's empty).
# VITE_CONTACT_EMAIL=
# Address of the always-on waiting room (public/wake). Shared links go through it when set.
# VITE_SHARE_URL=
````

**package.json**

````json
{
  "name": "recess",
  "private": true,
  "version": "0.8.1",
  "type": "module",
  "workspaces": [
    "packages/*",
    "apps/*"
  ],
  "scripts": {
    "dev": "npm run build -w @recess/shared && concurrently -n shared,server,web -c magenta,blue,green \"npm run dev -w @recess/shared\" \"npm run dev -w @recess/server\" \"npm run dev -w @recess/web\"",
    "build": "npm run build -w @recess/shared && npm run build -w @recess/server && npm run build -w @recess/web",
    "typecheck": "npm run typecheck --workspaces --if-present",
    "test": "npm run test --workspaces --if-present",
    "test:e2e": "npm run test:e2e -w @recess/web",
    "db:migrate": "npm run db:migrate -w @recess/server",
    "db:generate": "npm run db:generate -w @recess/server",
    "start": "node apps/server/dist/index.js",
    "staff": "npm run staff -w @recess/server --",
    "secrets": "node scripts/scan-secrets.mjs",
    "verify": "node scripts/verify-deploy.mjs"
  },
  "devDependencies": {
    "concurrently": "^9.1.2",
    "typescript": "^5.7.3",
    "socket.io-client": "^4.8.1"
  },
  "engines": {
    "node": ">=20"
  }
}
````

**packages/shared/package.json**

````json
{
  "name": "@recess/shared",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "dev": "tsc -p tsconfig.json --watch --preserveWatchOutput",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "zod": "^4.6.7"
  },
  "devDependencies": {
    "vitest": "^3.0.5"
  },
  "sideEffects": false
}
````

**apps/server/package.json**

````json
{
  "name": "@recess/server",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "dist/index.js",
  "scripts": {
    "dev": "tsx watch --clear-screen=false src/index.ts",
    "build": "tsc -p tsconfig.build.json",
    "start": "node dist/index.js",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run",
    "staff": "tsx src/scripts/staff.ts",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "tsx src/db/migrate.ts"
  },
  "dependencies": {
    "@electric-sql/pglite": "^0.2.17",
    "@fastify/compress": "^9.4.2",
    "@fastify/cookie": "^11.0.2",
    "@fastify/cors": "^10.0.2",
    "@fastify/helmet": "^13.0.1",
    "@fastify/rate-limit": "^10.2.2",
    "@fastify/static": "^11.0.0",
    "@recess/shared": "0.1.0",
    "an-array-of-english-words": "^2.0.0",
    "dotenv": "^16.4.7",
    "drizzle-orm": "^0.45.4",
    "fastify": "^5.2.1",
    "ioredis": "^5.4.2",
    "nodemailer": "^11.1.0",
    "pg": "^8.13.3",
    "socket.io": "^4.8.1",
    "zod": "^4.6.7"
  },
  "devDependencies": {
    "@types/node": "^22.13.1",
    "@types/nodemailer": "^8.0.2",
    "@types/pg": "^8.11.11",
    "drizzle-kit": "^0.31.11",
    "pino-pretty": "^13.0.0",
    "socket.io-client": "^4.8.1",
    "tsx": "^4.19.2",
    "vitest": "^3.0.5"
  }
}
````

**apps/web/package.json**

````json
{
  "name": "@recess/web",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -p tsconfig.json --noEmit && vite build && node ../../scripts/precompress.mjs dist",
    "preview": "vite preview",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run --passWithNoTests",
    "test:e2e": "playwright test",
    "test:full": "tsx e2e/full-games.mts"
  },
  "dependencies": {
    "@fontsource-variable/bricolage-grotesque": "^5.1.1",
    "@fontsource-variable/figtree": "^5.1.2",
    "@fontsource/caveat": "^5.1.1",
    "@fontsource/shrikhand": "^5.3.1",
    "@recess/shared": "0.1.0",
    "@tanstack/react-query": "^5.66.0",
    "clsx": "^2.1.1",
    "framer-motion": "^12.4.2",
    "qrcode-generator": "^2.0.4",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "react-router-dom": "^7.1.5",
    "socket.io-client": "^4.8.1",
    "zustand": "^5.0.3"
  },
  "devDependencies": {
    "@playwright/test": "^1.50.1",
    "@tailwindcss/vite": "^4.0.6",
    "@types/react": "^19.0.8",
    "@types/react-dom": "^19.0.3",
    "@vitejs/plugin-react": "^4.3.4",
    "tailwindcss": "^4.0.6",
    "vite": "^6.1.0",
    "vitest": "^3.0.5"
  }
}
````

**Dockerfile**

````dockerfile
# Single-service image: the API serves the built web app and Socket.IO on one port.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund
COPY tsconfig.base.json ./
COPY scripts scripts
COPY packages packages
COPY apps apps
# Shown in the footer. Hosts that pass their settings to the build (Render does) fill it in.
ARG VITE_CONTACT_EMAIL
ENV VITE_CONTACT_EMAIL=$VITE_CONTACT_EMAIL
# Address of the always-on waiting room; shared links go through it.
ARG VITE_SHARE_URL
ENV VITE_SHARE_URL=$VITE_SHARE_URL
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
# Keep the heap well inside small (512 MB) free instances.
ENV NODE_ENV=production PORT=4000 SERVE_WEB_DIST=/app/apps/web/dist NODE_OPTIONS=--max-old-space-size=384
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/packages/shared/package.json packages/shared/
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/server/package.json apps/server/
COPY --from=build /app/apps/server/dist apps/server/dist
COPY --from=build /app/apps/server/drizzle apps/server/drizzle
COPY --from=build /app/apps/web/dist apps/web/dist
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- "http://127.0.0.1:${PORT:-4000}/api/health" || exit 1
# Migrations run automatically on boot (idempotent).
CMD ["node", "apps/server/dist/index.js"]
````

**render.yaml**

````yaml
# Render Blueprint: everything here is on free plans.
#  - recess-games:     one web service (API + Socket.IO + the built web app on one address)
#  - recess-live: free Key Value (Redis) holding live rooms, so games survive restarts and deploys
# The database is a free Neon PostgreSQL project; paste its connection string as DATABASE_URL when
# Render asks. The public address is detected automatically (RENDER_EXTERNAL_URL).
services:
  - type: web
    name: recess-games
    runtime: docker
    plan: free
    region: singapore
    dockerfilePath: ./Dockerfile
    healthCheckPath: /api/health
    autoDeployTrigger: commit
    envVars:
      - key: DATABASE_URL
        sync: false
      - key: REDIS_URL
        fromService:
          type: keyvalue
          name: recess-live
          property: connectionString
      - key: NODE_ENV
        value: production
      - key: LOG_LEVEL
        value: warn
      - key: DATABASE_POOL_MAX
        value: 5
      # Sign-ups/log-ins per minute from one IP address (friends often share one Wi-Fi).
      - key: AUTH_RATE_LIMIT
        value: 30
      # Locks two-step sign-in secrets. Render makes it up once; changing it later breaks everyone's codes.
      - key: ENCRYPTION_KEY
        generateValue: true
      # Optional, add in the dashboard:
      #   WEB_ORIGIN, API_URL – both https://your.domain, only with a custom domain
      #   SMTP_URL, MAIL_FROM – password-reset email. Free Render blocks ports 25/465/587: use 2525
      #   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET – Google sign-in

  - type: keyvalue
    name: recess-live
    plan: free
    region: singapore
    maxmemoryPolicy: noeviction
    ipAllowList: [] # private network only
````
