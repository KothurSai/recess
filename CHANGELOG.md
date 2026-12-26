# Changelog

## 0.8.1, not published yet

### Added
- 20 Questions: the people guessing can give up. With several of them it's a vote and everyone has to agree

### Changed
- Between rounds, a countdown says what's next (“Next question in 4”). Results stay up for 4 seconds, or 6 in Name Place Animal Thing

### Fixed
- The word filter joined separate words, so harmless phrases like “who reads” were refused in names, Chinese Whispers, and custom Truth or Dare and drawing prompts. Each word is now checked on its own; words spelled out letter by letter are still caught

## 0.8.0, 26 December 2026

### Added
- Much bigger question sets, all written for RECESS around what research says gets people talking: close choices, small confessions, shared memories. Would You Rather 38 → 360, Truth or Dare 40 → 400, Dumb Charades 148 → 509, Hangman 125 → 368, Skribbl 180 → 732 words, 20 Questions 40 → 100, Type Racer 25 → 45, Chinese Whispers starters 10 → 60
- Nobody gets the same question, word or prompt again until the set runs out, across rematches and rooms, for everyone at the table. Remembered for two weeks as short codes
- Carrom and Goli: other players' shots start with the striker sliding along the line, being drawn back and let go. Bots try a few spots first
- Ludo shows where each token would land

### Changed
- Ludo has a new board, pawns and dice, and the dice sit under the board on phones
- A bot is offered after 5 seconds of searching
- Chinese Whispers is quicker: 5 s to read, 25 s to write, 20 s to vote (more with bigger groups)
- Between rounds the clock is replaced by “Next question coming up…”

### Fixed
- Carrom and Goli stuttered: pieces now move at the screen's full rate, and a shot takes about a tenth of the data
- Tambola let you mark numbers that hadn't been called

## 0.7.1, 25 December 2026

### Added
- **Devices** on the moderation desk: how many players use each device and browser. Totals only
- A player's report card opens inside the moderation desk, for guests as well as accounts

### Changed
- The report card shows games against people and against bots separately, each with games played, wins and win rate, and fits a phone without sideways scrolling. Win rate is now wins out of all games of that kind, so a draw counts as a game not won
- Sign-up on the live site no longer asks for a code by email (`EMAIL_CODES=false`)
- Terms and privacy brought up to date: bot levels, guests on the leaderboards, public rooms, coins, sign-up email and devices

### Fixed
- Wins against bots were missing from the report card's totals
- Guests' winning streaks from before 0.7.0 are counted

## 0.7.0, 25 December 2026

### Added
- **Public lobbies**: “Join a public lobby” on every game page and in Quick play seats you at an open table, or opens one. Coin tables are listed separately with their stake
- **Private or public**, chosen when making a room and changeable by the host between games. Going public takes down the video call link
- **Bot levels**: Easy, Medium or Hard, asked before every bot game and adjustable in a lobby. Bots remember their last answers to you and pick something else when it's as good
- **Rematch pop-up** with Accept and Decline, wherever the other player is on the site
- **Guests on the leaderboards**, marked as guests, including the games they had already played. They earn XP but no coins, badges or mastery; making an account keeps their place
- The moderation desk lists every player, guests included, points out rude names, and lets admins delete guests
- Live numbers on the moderation desk: online, games on, open rooms, looking for a game, games and new accounts today
- Admins can use every shop item without buying it

### Changed
- Leaderboards open on All time, which counts everyone who has played
- “Find an opponent” is always one against one. If nobody turns up it offers a public lobby or a bot. Games for three or more use lobbies
- Coins can be staked in public rooms. Nobody can win more than 500 a day from strangers
- Celebrations are for winners and people watching, not for whoever lost
- Long names wrap instead of being cut off

### Fixed
- Front page warm-up game: tapping quickly no longer places several X's before the pencil answers
- The word filter blocked real names such as Harshit and Kshitij, and missed common Hindi and Telugu words
- Every game now plays its last move before the result appears; Hand Cricket never showed the final ball, and shots in Goli and Carrom were cut short by the next update
- Typing in a pop-up (reports, bug reports) moved the cursor to the ✕ after every letter

## 0.6.0, 25 December 2026

### Added
- **Codes by email** (`EMAIL_CODES=true`, needs `SMTP_URL`). A new account is made only after its 6-digit code comes back. Codes last 10 minutes, allow 5 tries, work once and only in the browser that asked. Guests and signing in are unaffected
- `scripts/load-test.mjs`, for measuring a local copy

### Changed
- Easier to read in the dark: small text and colour dots on yellow name tags, the current word in Type Racer, highlighted rows, unread-chat count and delete buttons
- The chalkboard (dark) theme is now the default for everyone; notebook and system are in Settings and the header button
- Display names can be anything, emoji included, and any number of players can share one. Only the @username is unique. Namesakes in one room are numbered: “Sai”, “Sai (2)”
- Passwords are hashed one at a time: 60 people signing up in the same moment used to freeze a small server for 30 s, now others wait about half a second. More room for people sharing one Wi-Fi (200 guests, 100 sign-ups a minute)
- Mail is refused over unencrypted connections in production, and slow mail servers time out

## 0.5.0, 25 December 2026

### Added
- **Waiting room.** When the free server is asleep, visitors see a countdown and a small game (sneak out of class while the teacher's back is turned) and go in by themselves when it's awake. It lives in `apps/web/public/wake`, on an always-on address and in returning visitors' browsers (`public/sw.js`)
- **Chat bar on phones, tablets and small laptops**, always at the bottom of the room. New messages show on it; it opens over the lower part of the screen so the board stays visible. One-tap messages on every device
- Leave a room from the banner on any page
- Rooms close after 10 minutes without anyone doing anything, with a one-minute “Still there?” notice first (`ROOM_IDLE_MINUTES`)

### Fixed
- Typing “k” or a space in chat during Kho Kho no longer triggers a move
- When a room closes, its page takes you home instead of showing “Joining room…” forever


## 0.4.0, 25 December 2026

### Added
- **Characters.** 20 free avatars and 12 shop ones made from the games' own objects (Lattu, Goli, Tiffin, Googly…), four of them animated. Champions of a game earn its medallion. Old avatars turn into a matching character
- **Chakris.** 128 collectible discs, four finishes for each game. Games fill a packet; you tear it open. The odds are on the packet, you never get one you have, a full set pays 100 coins, and packets are never sold
- **Celebrations.** Three different scenes for each game, with the game's own props and lettering, and an announcer. Badges, level-ups and new ranks get their own moment
- **Recorded announcer** for wins, badges and Tambola numbers, instead of the browser's robot voice
- **Shop:** tables, move effects, name plates and sound packs that work in every game; a fitting room; four picks at 25% off each day; saving for an item. Gear is bigger on the board and hangs over your table
- **Share a win** as a poster with a “beat me” link
- **Truth or Dare:** another player makes up the question, or uses the pack
- **Video call link** in private rooms (Google Meet, Zoom…)
- **Report a bug**, from the footer, a game, the results or About. Reports appear on the moderation desk
- **About page and footer** with the maker's links
- Sick notes (one missed day a week keeps your streak), friend streaks, “Almost there” goals, and a break reminder after 90 minutes
- “You're already in a game” now offers to leave it on the spot; 30 seconds after wandering off, a reminder asks whether to stay or leave
- Four new badges

### Changed
- Bots take a different time over every move, wait for tokens to finish moving, each keep their own pace, and sometimes react
- A bot is offered after 7 to 8 seconds (was 12)
- Snake and Ladder has a new board: curling snakes, wooden ladders, printed squares and real pawns, with six token colours
- Notifications, toasts and badges redesigned. The side menu's highlight stays inside its rail
- “Play now, no sign-up” opens the guest form (it used to open sign-in), and so does starting from a shared game link
- Sounds are played on modelled instruments instead of beeps

### Database
- Migration `0005`: `bug_reports`, and `crunches`, `packets` and `sick_day` on `wallets`. Runs by itself on start. Everyone gets one packet to open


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
