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

**Server restarts.** Each room is written to the ephemeral store as JSON (debounced 250ms, flushed on SIGTERM). On boot, rooms are restored with every player marked disconnected and a fresh grace period, and timers are rescheduled. With Redis this survives deploys; the in-memory store only covers the process lifetime.

**Security on the socket.** Handshake requires a valid session cookie. Every event payload is validated with Zod (`clientEvents` in `protocol.ts`), each socket has a token-bucket rate limit (15/s sustained, 30 burst), payloads are capped at 16KB, and room actions check membership, host role and spectator status.

## Persistence and progression

When a game produces an outcome, `recordMatch` runs one transaction:
`matches` + `match_players` rows → `game_statistics` upsert → `user_profiles` counters, streaks, days played → weekly and seasonal `leaderboard_entries` (overall and per game) → daily challenge progress → achievements → XP and level → `notifications`. Rewards are pushed to the players' sockets as toasts. Guests get match-history rows (so opponents' history is complete) but no progression.

Only finished matches are written to Postgres; live game state never is.

## Authentication

Opaque session tokens (32 random bytes) in an `httpOnly`, `SameSite=Lax` cookie (Secure in production). Only the SHA-256 of a token is stored. Passwords use scrypt (N=2¹⁵, r=8, p=1) with per-user salt and constant-time comparison; unknown users still pay the hash cost. Password reset tokens are single-use, expire in an hour, and revoke all sessions. Guests are real user rows flagged `is_guest`, so upgrading keeps the same id, room seat and history. State-changing requests require JSON and an allowed `Origin` (CSRF defence).

## Scaling

The current deployment model is **one Node instance**. Live rooms, presence and the matchmaking queue live in that process; Redis is used for restart recovery, not for sharing state. A single instance comfortably handles thousands of concurrent rooms because every operation is in-memory and small.

To scale horizontally later:
1. Add `@socket.io/redis-adapter` so emits reach sockets on any node.
2. Route each room to an owning node (sticky by room code, e.g. consistent hashing at the load balancer, or a Redis-held lease per room) and forward actions to the owner.
3. Move presence and matchmaking queues into Redis sets/lists.

The RoomManager's `Emit` and `EphemeralStore` abstractions were written so these changes don't touch game code.
