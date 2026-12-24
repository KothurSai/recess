# Project audit, 24 December 2026

What the code did before this round of work (commit `9266abd`), compared with `docs/SPEC.md`, and what was decided. Security has its own file: [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

## Result

The specification matched the code: all 31 games, rooms, matchmaking, bots, coins, shop, mastery, leaderboards, friends and restart recovery exist and are tested. The engine, the database design and the room manager are sound and were kept as they were. The gaps were in account security, moderation, and a few bugs that only show with real use.

| Area | State before | Decision |
| --- | --- | --- |
| Game engines (31) | Complete, deterministic, fuzz-tested | No changes to rules, scoring or rewards. Only the team names in results |
| Rooms and live sync | Solid: versioned snapshots, action ids, reconnect, hand-over between versions | Small additions: removal list, chat floods, replay recording |
| Accounts | Good basics, serious gaps around linking, limits and open connections | Fixed, plus two-step sign-in and devices |
| Moderation | Reports were stored and nobody could read them | Built |
| Economy | Transactional, one ledger, stakes in escrow, unique keys against double payment | Kept. Ledger made read-only, odd patterns flagged |
| Social | Friends, invites, blocks | Added direct challenges |
| Database | Normalised, sensible constraints | Seven missing indexes added |
| Web app | Consistent identity, light, pages load on demand | Kept. New screens use the same components |
| Tests | 242 engine, 51 server, 34+ browser | Added attack, moderation, replay and browser tests |
| Deployment | Render and Neon prepared; never deployed | Still not deployed. Backup, CI and secret scan added |

## Bugs found and fixed

| # | Bug | Shown by |
| --- | --- | --- |
| BUG-01 | After changing name, avatar or gear outside a room, the next room still showed the old one | Test |
| BUG-02 | Saving only a bio through the API failed with a server error | Test |
| BUG-03 | A guest who created an account lost the live connection until a reload | Browser test |
| BUG-04 | Names longer than about 13 letters stretched Home on phones, so everything shrank and buttons were hard to hit | Browser test |
| BUG-05 | If a player deleted their account mid-game, the opponent's result could be lost | Test (failed on the old code) |
| BUG-06 | Results of Kabaddi, Kho Kho, Lagori and Antakshari used other team names than the board | Read in the code |

## Performance

| What | Before | After |
| --- | --- | --- |
| Deleting 100 players (also the hourly guest clean-up) with 20,000 players and 700,000 related rows | 4,037 ms | 51 ms |

Measured, and left alone because there was no real problem:

- **First download:** the main script is 147 kB compressed. Over a third of it before compression is React itself. Pages and boards already load on demand.
- **Replays:** they add no network traffic during play. Sizes are listed in PROJECT_STATUS.md.
- **More servers, queues, extra caches:** not needed. One small server carries far more players than the site has.

## Dependencies

`npm audit --omit=dev`: 0 vulnerabilities in what ships. The full audit lists 7, all in tools that run only on a developer's computer:

- `tinypool` (2 critical entries, through Vitest 3): an attacker would need to control the test runner's options. Fixed in Vitest 5, a breaking upgrade.
- `esbuild` (5 moderate, through drizzle-kit): concerns esbuild's own development server, which drizzle-kit doesn't start.

## Not done

Everything from the brief that isn't in the app is in [ROADMAP.md](ROADMAP.md), with what it needs. The largest are tournaments, squads, weekly challenges, seasons, the playground and passkeys.
