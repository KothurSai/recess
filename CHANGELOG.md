# Changelog

## 0.3.0, 24 December 2026

### Added
- **A new look.** Every game is now an illustrated card, printed like the matchbox labels and trump cards of the time: 32 original pictures, painted lettering, and a background pattern for each kind of game. New landing page, Home, library, game pages, sign-in, leaderboard podium and results
- **Card album.** Finish a game and its card joins your album. Mastery turns the edge bronze (Regular), silver (Captain) and gold (Legend). Missing cards show only their outline
- **Trump Cards**, the 32nd game, for 2–6 players and bots, played with the RECESS deck
- **School ID card** on Home, which you can share or save as a picture. It's drawn on your own device
- Best cards on profiles, and a “new card” moment on the results screen

### Changed
- Buttons, panels and headings share one printed style; page lines no longer run behind text
- Red, green and grey text and backgrounds were darkened to keep them readable
- The preview image shown when a link is shared

No database changes. The album is worked out from mastery points that already existed, so games you have played already count.

## 0.2.0, 24 December 2026

### Added
- Two-step sign-in with an authenticator app and recovery codes
- A list of the devices you're signed in on, with sign-out for one or all others
- Download everything RECESS holds about you
- Moderation desk for staff: reports with evidence, warnings, mutes, suspensions, bans, name and bio resets, appeals, unusual-pattern flags and a permanent history
- A page for suspended players with the reason and an appeal form
- Replays of finished games (23 of the 31 games), move by move, with an optional share link
- Challenge an online friend directly
- “Pick for us”: a random game that fits your group, with one house rule changed
- Database backup script that proves the backup restores; secret scan; automatic checks on GitHub

### Changed
- Deleting an account asks for your password
- Changing your password signs out your other devices
- A player removed from a room can only return if the host invites them
- Flooding the chat pauses it for five minutes
- Results name the teams as the board does: Team Chalk and Team Duster
- `DEPLOY.md` is now `DEPLOYMENT.md`

### Fixed
- 16 security problems, listed in SECURITY_AUDIT.md
- 6 bugs, listed in AUDIT.md

### For whoever runs the server
- Migrations `0003_security_moderation_replays` and `0004_foreign_key_indexes` run on first start. They only add. Back up first
- Set `ENCRYPTION_KEY`. New optional settings: `TRUST_PROXY`, `REPLAY_DAYS`, `MIGRATE_ON_START`
- Behind your own proxy (not on Render), set `TRUST_PROXY=1`, or all visitors share one limit

## 0.1.0, December 2026

31 games, rooms, matchmaking, bots, coins and shop, mastery, friends, leaderboards. See PROJECT_STATUS.md.
