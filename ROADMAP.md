# Roadmap

Nothing on this page exists in the app yet. What does exist is in [CHANGELOG.md](CHANGELOG.md).

## Next, in this order

1. **Go live and watch real people play.** The site has never been public. Balance, bot strength and coin amounts are tuned by simulation only.
2. **E-mail: a mail provider, then address verification.** It closes two open items in SECURITY_AUDIT.md and makes password resets work.
3. **Weekly challenges.** They reuse the daily challenge code: a second rotation, a week key and a panel on Home.
4. **Tournaments.** A knockout for 4, 8 or 16 with a bracket page. Needs a `tournaments` and `tournament_matches` table, a rule for no-shows, and rooms that open by themselves. Prizes would be a badge, never paid entry.
5. **School rivalries.** A school or college on the profile (typed by the player, optional) and a weekly table of average points per active player.

## Worth building after that

| Idea | What it needs |
| --- | --- |
| Ghost challenges | Replays already store the moves. Works for solo scores first: Typing Test and Sequence Memory |
| Squads | Persistent groups with invites, one shared streak and their own leaderboard |
| Spectator predictions | Guess the winner while watching, for a badge. Must stay coin-free, or it becomes betting |
| Seasons and community milestones | A season table and an end-of-season job. Seasonal leaderboards exist already |
| Activity feed among friends | Opt-in per person, because it shows when people play |
| Playground: a shared screen to walk around in between games | The largest item here. Optional by design, and heavy on phones |
| Practice difficulty | You asked for bots whose level changes without saying so. A visible choice would undo that, so it needs your decision |
| Room themes and a nostalgia vault | Artwork and shop items only |
| Passkeys | A WebAuthn library and one table. Two-step sign-in covers most of the risk until then |
| Key moments in replays | Each game would have to say what a turning point is |

## Engineering

- **Client-side prediction for Kabaddi, Kho Kho and Lagori**, so your own runner reacts at once on slow connections.
- **More than one server.** Only when one is full. It needs a Redis adapter and an owner for each room (docs/ARCHITECTURE.md).
- **Vitest 5 and the next drizzle-kit**, which clear the remaining audit warnings in development tools.
- **A restricted database role** for the running app, separate from the one that runs migrations.
- **An outside security test** before a large launch.

## Will not be built

Selling coins, paid advantages, loot boxes, real-money stakes, advertising trackers.
