# Security audit, 24 December 2026

Scope: the server (REST and Socket.IO), the web app, the database schema, dependencies and deployment files. The checklist was OWASP ASVS 5 and the OWASP Top 10. This is a code review with attack tests written by the same author as the code, not an independent penetration test.

Each finding marked **proven** has a test that performed the attack successfully against the old code (`9266abd`) and fails to do so now. The tests are in `apps/server/test/security.test.ts` and `moderation.test.ts` and run on every push.

## Fixed

| # | Severity | What an attacker could do | Fix | Evidence |
| --- | --- | --- | --- | --- |
| SEC-01 | High | Register with someone's e-mail address before them. When the real owner later used “Continue with Google”, their Google login was attached to the attacker's account, password included | Linking by e-mail removes the old password, sessions and reset links, because nobody had proved they own the address | Proven |
| SEC-02 | High | Dodge every per-address limit by sending a different `X-Forwarded-For` with each password guess | The header is ignored unless `TRUST_PROXY` says how many of your own proxies set it | Proven |
| SEC-03 | High | Guess one account's password without limit from many addresses | 15 failures in 15 minutes lock password sign-in for that account; a reset link clears it | Proven |
| SEC-04 | Medium | Keep playing and chatting on an open connection after logout, a password reset or account deletion | Ending a session closes its connections at once | Proven |
| SEC-05 | Medium | Stay signed in after the owner changes the password; use an older reset link; use one link twice at the same moment | Changing or resetting the password ends other sessions and deletes every reset link in one transaction | Proven |
| SEC-06 | Medium | Come straight back after being removed from a room | The room remembers; only a new invite from the host lets them in | Proven |
| SEC-07 | Medium | Multiply the live-event allowance by opening more tabs | One allowance per person, at most 8 connections | Proven |
| SEC-08 | Medium | Fill a friend's notifications with invites | One invite per friend per 30 s, 15 a minute in total | Proven |
| SEC-09 | Low | Put slurs in a profile bio | Bios go through the same filter as chat | Proven |
| SEC-10 | Medium | Delete an account from a laptop left open | Deletion asks for the password (or username for Google-only accounts) and the second step | Regression test |
| SEC-11 | Low | Learn whether an e-mail is registered by timing “Forgot password”, or flood an inbox | The mail is sent after the answer; three an hour per address | Review |
| SEC-12 | Low | Keep the free database awake by calling `/api/health/deep`, which had no limit | It is rate limited like everything else | Review |
| SEC-13 | Low | A form on another site could post to the API: the content-type check never ran | It runs before the body is read. SameSite cookies already blocked the practical attack | Review |
| SEC-14 | Low | Create unlimited rooms, each writing a database row | 20 rooms a minute per person | Review |
| SEC-15 | Low | Anyone with database access through the app's own code could rewrite coin history | Triggers refuse edits to the coin ledger and the moderation log | Regression test |
| SEC-16 | Medium | Read e-mail addresses, password hashes or token hashes in the server log: failed database queries were logged with their values | The logger strips values from database errors | Proven |

## Added protection

- Two-step sign-in (RFC 6238, checked against the published test values). Secrets are encrypted with AES-256-GCM, a code works once even when sent twice at the same moment, a sign-in attempt allows five codes, and a password reset doesn't skip it.
- A list of signed-in devices, with sign-out for one or all others.
- Staff routes answer 404 to everyone else. In production staff must have two-step sign-in. Permanent bans need an admin; nothing automatic goes beyond a five-minute chat mute.
- Hourly checks for coins funnelled one way, endless matches between the same pair, and wallets that disagree with the ledger. They only raise a flag for a person to read.

## Checked, no change needed

- **SQL injection**: all queries go through Drizzle with bound parameters. Search escapes `%` and `_`.
- **XSS**: React escapes all player text, there is no `dangerouslySetInnerHTML`, and the Content-Security-Policy allows no inline or foreign scripts.
- **CSRF and cross-origin**: SameSite=Lax HttpOnly cookies, JSON-only writes, an origin allow-list for CORS and for the live connection.
- **Mass assignment**: every body is parsed by a schema that drops unknown fields. A test tries to set `role` through the profile.
- **Open redirects**: `next` must be a local path.
- **Game integrity**: moves, dice, scores, timers and winners are decided on the server; every payload is validated; duplicates are ignored by action id; spectators and bots get the same redacted view a player in that seat would.
- **Passwords**: scrypt with a random salt, constant-time comparison, and the same work for unknown accounts.
- **Sessions**: 256-bit random tokens stored only as hashes, rotated at sign-in.
- **Logs**: cookies, authorization headers, tokens and passwords are not logged (see SEC-16 for the one gap found).
- **Dependencies**: `npm audit --omit=dev` reports 0 known vulnerabilities in what ships.
- **Secrets**: none in the repository (`npm run secrets`, also in CI).

## Accepted or still open

| Risk | Why, and what would change it |
| --- | --- |
| The sign-up form reveals that an e-mail address is taken | Hiding it needs e-mail verification, which needs a mail provider. Limited per address |
| E-mail addresses aren't verified | Same. SEC-01's fix keeps this from becoming an account takeover |
| No passkeys | See ROADMAP.md |
| The account lock (SEC-03) lets someone annoy a player by failing on purpose | It lasts 15 minutes at most, open sessions keep working, and a reset link clears it |
| Limits and locks live in Redis or memory | Without Redis they reset when the server restarts |
| One database role runs migrations and the app | A second, restricted role is described in DEPLOYMENT.md but isn't set up by default |
| The word filter is a short list | Reports and moderators are the real safeguard. Custom prompts and answers inside a room aren't filtered |
| Known issues in development tools (see AUDIT.md) | They never reach the server or players |
| No independent test | Worth buying before any large launch |
