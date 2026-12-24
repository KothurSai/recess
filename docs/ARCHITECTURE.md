# Architecture

## Overview

```
 Browser (React)                          Node process (Fastify + Socket.IO)                Storage
┌────────────────────┐   REST /api   ┌──────────────────────────────────────┐
│ pages, boards      │ ────────────▶ │ routes: auth, social, stats          │ ───▶ PostgreSQL
│ TanStack Query     │               │                                      │      users, sessions, friends,
│                    │  Socket.IO    │ realtime/socket.ts                   │      matches, stats, leaderboards
│ Zustand room store │ ◀──────────▶  │   cookie auth · zod validation       │
│  (snapshot, clock) │   acks +      │   rate limit · presence · matchmaker │
└────────────────────┘   room:state  │            │                         │
                                     │            ▼                         │
                                     │ rooms/RoomManager (authoritative)    │ ───▶ Redis (or memory)
                                     │   runs @recess/shared game modules   │      debounced room snapshots
                                     └──────────────────────────────────────┘
```

## The game engine contract

Every game is a `GameModule<State, Action, Config>` in `packages/shared`:

| Method | Purpose |
| --- | --- |
| `parseConfig(raw)` / `parseAction(raw)` | Zod validation of untrusted input; failures throw `GameError` |
| `init(players, config, ctx)` | Build initial state (teams, turn order, first letter, toss caller…) |
| `apply(state, playerId, action, ctx)` | Validate and apply one action. **Never mutates** the input; throws `GameError` for anything illegal |
| `deadline(state)` | Absolute time the next timer fires, or `null` |
| `tick(state, ctx)` | Advance timers: auto-moves, pens-down, phase changes |
| `removePlayer(state, id, ctx)` | Forfeit / departure handling |
| `view(state, viewer)` | Per-player redacted view (hidden picks, secret prompts, unsubmitted answers) |
| `activePlayers(state)` | Who the game is waiting on |
| `outcome(state)` | `null` until finished; then winners, draw flag, scores, summary, achievement stats |

`ctx` supplies `rng` (server: `crypto.randomInt`), `now` (server clock), the current `hostId` and services (the Word Chain dictionary). Because randomness and time are injected, every game is deterministic and unit-testable; `registry.test.ts` fuzzes every module with hundreds of garbage actions and asserts that rejected actions leave state byte-for-byte unchanged and that every game can finish on timers alone.

## Game state machines

**Hand Cricket**: `toss-call → toss-throw → toss-choice → play ⇄ (ball resolves) → break (3.5s) → play → done`. Picks for each ball are stored server-side and only revealed once both batter and bowler have thrown. Missing picks at the deadline are filled with server randomness. Bowlers rotate every 6 balls; batters rotate when they use up their lives. Innings end on all-out, overs complete, or target chased.

**Name Place Animal Thing**: per round `answering → review → results (6s)`, then the next letter or `done`. While answering, `view` hides every sheet except the viewer's own. The first full, valid sheet (if STOP! is enabled) clamps everyone's deadline to now + 10s. In review, an answer is struck when more than half of the *other* players challenge it; the host's referee verdict overrides both auto-validation and challenges. Scoring: unique 10, shared 5 (case, accents and leading articles are ignored), invalid 0.

**Dumb Charades**: per turn `ready (15s) → acting → reveal (4.5s)`. The prompt is redacted for everyone except the actor until reveal; guessers see the word-length shape. Teams mode allows only the actor's teammates to guess and awards a quick-solve bonus. Clues may only contain tokens from a fixed emoji/gesture vocabulary, which keeps it "dumb" when players can't see each other.

**Rock Paper Scissors**: 2 players = one best-of-N match; 3–8 players = a knockout bracket where all matches in a round run concurrently. Byes advance automatically; the next round is seeded from winners once every match in the round is decided.

**Tic Tac Toe / Dots and Boxes / SOS**: turn-based with optional move timers that play a random legal move on timeout. Dots and Boxes and SOS grant an extra turn on scoring.

**Word Chain**: turn rotates among living players; a timeout costs a life; the turn timer shrinks by 1s each full rotation to a floor; last player standing wins. Words are checked against a ~275k-word list on the server only.

**Snake and Ladder / Ludo / Memory Cards / Paper Football**: turn-based; dice are rolled by the server. Ludo auto-moves when only one token can move, gives bonus rolls for sixes, cuts and reaching home, and voids the turn on three sixes. Memory Cards hides every face-down symbol in `view`; a miss shows both cards to everyone for 1.4s.

**Hangman / 20 Questions**: the secret is redacted for everyone except the player who set it (`masked` is computed server-side). Idle turns cost a life / a question so a game always ends.

**Tambola**: tickets are generated server-side as valid 3×9 housie tickets; each player's `view` contains only their own tickets and never the order of the remaining bag. Claims are checked against called numbers; three false claims block a player.

**Would You Rather / Chinese Whispers / Truth or Dare / Antakshari**: votes and chain contents are hidden until reveal. Whispers runs every chain in parallel; during the peek phase each player's view holds only the line handed to them. Truth or Dare is `privateOnly`: the RoomManager forces its rooms private and matchmaking refuses it. Antakshari lines are judged by the other team (majority), since singing happens out loud.

**Guess the Drawing**: the drawer sends stroke batches (≤48 points, coordinates 0–1000, palette colours only, ink capped per turn) about every 110 ms; batches with the same stroke id are appended. The word is hidden from guessers until they solve it; correct guesses are blanked for people still guessing; hints reveal letters at evenly spaced times, `i / (hints + 1)` of the clock, so two hints come at one third and two thirds (driven by `deadline`).

### Physics shots (Carrom, Goli, Stapoo)

Shots are turn-based. The client sends only intent (`angle`, `power`, start position); the server runs `physics.ts` — a fixed-step (1/240 s) disc simulation with friction, wall bounces, disc–disc collisions and pockets — and stores the resting positions plus a compact replay (about 25 frames listing only discs that moved). Clients interpolate the replay, so everyone sees the same shot. Stapoo's throw adds server-side Gaussian wobble; hops are timed per hop.

### Real-time arena (Kabaddi, Kho Kho, Lagori)

`meta.realtime` games use held-direction input: clients send `{type:'input', dx, dy}` only when the direction changes (throttled to ≤12/s, snapped to 16 directions). The game's `deadline` is always `lastTick + 66 ms`, so the existing room timer ticks it at ~15 Hz; `tick` integrates movement, resolves touches/tags/catches and phase changes, and the RoomManager broadcasts each tick. Clients ease toward the latest positions every animation frame. Snapshots of real-time rooms are persisted every 2 s instead of every 250 ms. There is no client-side prediction, so on high-latency connections (>150 ms) your own movement visibly lags.

### Bots

`packages/shared/src/bots` holds one brain per game. A brain is a pure function: it gets the **same redacted view a person in that seat would get** (`getView(state, botId)`), never the real state, and returns an action plus a human-like delay. The room feeds that action through the ordinary `apply` path, so a bot can't do anything a person can't.

- **Finding a game.** Quick Play tries an open public room, then the queue. If nobody turns up within `BOT_OFFER_SECONDS`, the client is offered a bot; the search carries on until the player chooses. `bot:play` checks for a waiting person once more before seating a bot. When a person joins a full lobby, a bot gives up its seat.
- **Adaptive skill.** `bot_skills` stores one number (0–1) per player per game, nudged up when they win and down when they lose (`apps/server/src/services/bots.ts`). It is never sent to clients; players are told that bots adapt, not at what level.
- **Rewards.** A match with one person and bots pays half XP and coins, counts for daily challenges and mastery, and never touches wins, losses or leaderboards. Rooms with bots can't have stakes.

### Gear and mastery

`data/gear.ts` has three items per game: two bought, one granted at the Captain tier. A room snapshot carries only the gear for the game being played. If two players bring the same emblem, boards fall back to the usual pieces so nobody gets confused.

### Coin economy

Rules live in `packages/shared/src/economy.ts` (earning amounts, daily calendar, featured game, shop catalog, pot splitting) so the server enforces exactly what the UI shows.

- **Ledger.** Every coin movement goes through `moveCoins` in `apps/server/src/services/economy.ts`: it locks the wallet row (`SELECT … FOR UPDATE`), refuses to go below zero (also a `CHECK` constraint), writes an append-only `coin_ledger` row with the balance after, and updates the wallet. One-off credits carry a `ref` with a unique index on (user, reason, ref), so a retried daily claim, achievement or payout can't pay twice.
- **Match coins** are paid inside the same transaction that records the match, after the per-day cap (`dailyMatchCap`). Matches shorter than `COIN_MIN_MATCH_SECONDS` pay nothing; solo practice runs pay a little and never count as wins. Bonuses (first win, challenges, level-ups, achievements) sit outside the cap.
- **Stakes.** The host of a private room picks a stake. On start, `holdStakes` checks every player is registered and can afford it, then debits all of them into a `stakes` escrow row in one transaction (wallets locked in id order to avoid deadlocks); if anyone can't, nothing is taken. If the room changes while stakes are being collected, they're refunded and the start is cancelled. The match result settles the pot inside the match transaction (winners share it; a draw refunds). A room that closes mid-game refunds immediately, and a sweep on boot and every 10 minutes refunds any held stake whose room no longer exists.
- **Cosmetics** are equipped server-side and travel with each player into rooms (`RoomPlayer.cosmetics`), so frames, name colours, dice, card backs and win celebrations are visible to everyone.

## Multiplayer synchronisation

**Authority.** Clients send intents (`game:action { actionId, action }`); only the server runs `apply`. Winners, scores, turn order, validity and random outcomes are never taken from the client.

**Atomicity and races.** Every room mutation runs synchronously from validation to broadcast inside one event-loop turn, so concurrent actions are strictly serialised: two players clicking at once are processed one after the other, and the second is validated against the result of the first ("already taken", "not your turn"). The multiplayer test fires 12 conflicting moves simultaneously and checks that exactly the legal ones land.

**Idempotency and replay.** Each action carries a client-generated `actionId`. The server remembers the last 64 per player; a repeat is acknowledged as `duplicate` without re-applying. Replays of stale moves also fail game validation.

**Broadcast.** After any change the room's `version` increments and each member receives their own redacted `room:state` snapshot (players, config, view, active players, deadline, `serverNow`, outcome). Clients drop snapshots with a lower version than the one they hold. Snapshots are small (a few KB at most), so full state is sent rather than diffs; this keeps reconnection trivial.

**Clocks.** Every snapshot includes `serverNow`; the client stores `serverNow − Date.now()` and renders countdowns against server time, so timers agree across devices with skewed clocks.

**Timers.** The RoomManager schedules one `setTimeout` per room at `deadline(state)`; on fire it calls `tick` and rebroadcasts.

**Disconnection and reconnection.**
- Socket.IO connection-state recovery replays missed packets for blips under 30s.
- When a user's last socket closes they're marked offline (everyone sees it) and a grace timer starts: `RECONNECT_GRACE_SECONDS` (default 60s) in a running game, 30s in a lobby.
- Reconnecting within the grace period (a new tab, a refresh, a new network) authenticates by cookie, re-attaches via `room:sync`, and receives the full current snapshot.
- After the grace period they're removed: in a running game `removePlayer` forfeits them (2-player games end; group games continue without them).

**Server restarts.** Each room is written to the ephemeral store as JSON (debounced 250ms, flushed on SIGTERM). On boot, rooms are restored with every player marked disconnected and a fresh grace period, and timers are rescheduled. With Redis this survives deploys and crashes; the in-memory store only covers the process lifetime.

**Overlapping deploys.** Hosts like Render start the new version before stopping the old one. A Redis key (`lib/handover.ts`, 15s expiry, renewed every 5s) says which process owns the rooms. The new one restores them only once the old one releases the key on SIGTERM, or it expires after a crash. A player who reconnects early gets `SERVER_RESTARTING` and the room page retries.

**Bandwidth.** Socket messages over 256 bytes are compressed with a shared per-connection window, which cuts six-player Kabaddi from about 121 to 2 KB/s per player (`scripts/measure-bandwidth.mjs`). Static files are precompressed at build time.

**First click.** `room:create` and `queue:join` wait up to 20s for the live connection, because they're often clicked before it's up. In-game actions never wait.

**Security on the socket.** Handshake requires a valid session cookie and, from browsers, an allowed `Origin`. Every event payload is validated with Zod (`clientEvents` in `protocol.ts`), each person has one token-bucket rate limit across all their tabs (15/s sustained, 30 burst), payloads are capped at 16KB, and room actions check membership, host role and spectator status.

## Persistence and progression

When a game produces an outcome, `recordMatch` runs one transaction:
`matches` + `match_players` rows → `game_statistics` upsert → `user_profiles` counters, streaks, days played → weekly and seasonal `leaderboard_entries` (overall and per game) → daily challenge progress → achievements → XP and level → `notifications`. Rewards are pushed to the players' sockets as toasts. Guests get match-history rows (so opponents' history is complete) but no progression.

Only finished matches are written to Postgres; live game state never is.

## Authentication

Opaque session tokens (32 random bytes) in an `httpOnly`, `SameSite=Lax` cookie (Secure in production). Only the SHA-256 of a token is stored. Passwords use scrypt (N=2¹⁵, r=8, p=1) with per-user salt and constant-time comparison; unknown users still pay the hash cost. Password reset tokens are single-use, expire in an hour, and revoke all sessions. Guests are real user rows flagged `is_guest`, so upgrading keeps the same id, room seat and history. Two-step sign-in (`services/security.ts`) adds an encrypted TOTP secret and single-use recovery codes. Ending a session calls `deps.drop`, which closes its live connections. Moderation lives in `services/moderation.ts`: every staff decision goes through `decide()`, which checks rank, changes the account and writes the history row in one transaction. State-changing requests require JSON and an allowed `Origin` (CSRF defence).

## Scaling

The current deployment model is **one Node instance**. Live rooms, presence and the matchmaking queue live in that process; Redis is used for restart recovery, not for sharing state. Turn-based rooms are cheap. Real-time rooms are the limit: at 0.1 CPU (Render's free size), 6 four-player Kabaddi rooms held 12 updates/s and 10 rooms dropped to about 10.

To scale horizontally later:
1. Add `@socket.io/redis-adapter` so emits reach sockets on any node.
2. Route each room to an owning node (sticky by room code, e.g. consistent hashing at the load balancer, or a Redis-held lease per room) and forward actions to the owner.
3. Move presence and matchmaking queues into Redis sets/lists.

The RoomManager's `Emit` and `EphemeralStore` abstractions were written so these changes don't touch game code.
