# Deploy RECESS for free

One public address, no card, about 30 minutes. You need three free accounts: **GitHub** (code), **Neon** (database) and **Render** (runs the game). All three let you sign in with GitHub.

| Part | Where it runs | Free limit that matters |
| --- | --- | --- |
| Website + API + live multiplayer (Socket.IO) | Render web service, Singapore | Sleeps after 15 min with no traffic, about 1 min to wake; 750 hours/month; 5 GB outgoing data/month |
| Games in progress | Render Key Value (Redis) | One per workspace; memory only |
| Accounts, stats, coins | Neon PostgreSQL | 1 GB; 100 compute-hours/month; sleeps when idle |

Limits were checked on 23 Dec 2026. Providers change them, so look at their pricing pages if something here doesn't match.

**Why not Vercel or Netlify?** The game server keeps every room in memory and holds a live connection to each player. That needs one program that stays running, which their serverless functions don't provide. Serving everything from one address also avoids cross-site cookie problems.

## 1. Put the code on GitHub

1. On github.com choose **New repository**. Name it `recess`, and don't add a README, licence or .gitignore.
2. On Windows, double-click `publish-to-github.bat` (keep `recess-update.zip` beside it) and paste the repository address. Or push from the project folder yourself:

   ```bash
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/recess.git
   git push -u origin main
   ```

   If `origin` already exists, use `git remote set-url origin …` instead.

No secrets are in the repository. Never commit a `.env` file.

## 2. Create the database (Neon)

1. On neon.com create a project. Choose the **Singapore** region (AWS `ap-southeast-1`) so it sits next to the server.
2. Press **Connect** and copy the connection string. It starts with `postgresql://` and ends with `sslmode=require…`. Pooled or direct both work.

Treat that string like a password: it goes into Render and nowhere else. The tables are created automatically on first start.

## 3. Start the game (Render)

1. On render.com choose **New → Blueprint** and connect your `recess` repository.
2. Render reads `render.yaml` and lists `recess` (web service) and `recess-live` (Key Value). Check that both say **Free**.
3. Paste the Neon string when it asks for `DATABASE_URL`, then apply.
4. Wait for the first build, roughly 5–10 minutes. The address is at the top of the `recess` service, like `https://recess-xxxx.onrender.com`.

**To be sure of never paying, don't add a card.** Without one, Render pauses the service when a limit is reached. With one, it bills for the extra.

## 4. Test it before you share it

From the project folder on your computer (Node 22, after `npm install` and `npm run build -w @recess/shared`):

```bash
npm run verify -- https://recess-xxxx.onrender.com
```

It plays real games against the public address and checks 13 things: health, secure WebSockets, the fallback for networks that block them, other websites being refused, creating and joining rooms, turn rules, reconnecting, saved results and real-time movement. It deletes its test guests afterwards. Every line should pass.

Then do the one test a script can't:

1. Open the site on a laptop on Wi-Fi and create a room.
2. Join with the code from a phone **on mobile data, Wi-Fi off**.
3. Play Tic Tac Toe to the end, then a round of Kabaddi.
4. Halfway through a game, switch the phone from mobile data to Wi-Fi. It should reconnect to the same game.

If all of that works, it's deployed.

## Settings

`render.yaml` sets everything required. Optional ones go under **recess → Environment**:

| Variable | When you need it |
| --- | --- |
| `WEB_ORIGIN`, `API_URL` | Only with a custom domain. Set both to `https://your.domain`. Otherwise the Render address is detected automatically |
| `SMTP_URL`, `MAIL_FROM` | Password-reset emails. Free Render blocks ports 25, 465 and 587, so use a provider that offers **port 2525** |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in. Redirect address: `https://YOUR-SITE/api/auth/google/callback` |

Until email is set up, players can't reset a forgotten password.

## Living within the free limits

- **Sleeping.** The first visitor after a quiet spell waits about a minute. Players' connections keep it awake during games. Open the link a minute before friends join.
- **Data (5 GB/month) is the limit you'd hit first.** A first visit uses about 0.3 MB. Six-player Kabaddi uses roughly 7 MB per player per hour, and turn-based games far less. That is around 700 player-hours of the busiest game measured, a little less in practice. Watch it under Render's **Billing → usage**.
- **Database hours.** The health check deliberately doesn't touch the database, so Neon can sleep.
- **Speed.** In a test at Render's free size (0.1 CPU), 24 people in Kabaddi at once ran at full speed (12 updates/s) and 40 dropped to about 10. Render's real shared CPU may do better or worse.
- **Keep one instance.** Rooms live in that server's memory. Don't scale to two.

## Updating

```bash
git push
```

Render rebuilds and switches over by itself. Games in progress move to the new version; players see a short reconnect.

## If something goes wrong

| You see | Do this |
| --- | --- |
| Build failed | Open the deploy's log in Render. The last lines name the problem |
| "DATABASE_URL" error in the log | Paste the full Neon string again, with no quotes or spaces |
| "RECESS is waking up…" for more than 2 minutes | Check Render → Logs, and that the service isn't suspended for the month |
| `/api/health` works but sign-in fails | Open `/api/health/deep`. If it fails, the database is unreachable or over its limit |
| Stuck on "reconnecting" on a custom domain | `WEB_ORIGIN` must match the address bar exactly, including `https://` and no final `/` |
| "One free Key Value per workspace" | Delete the old one, or remove `recess-live` and `REDIS_URL` from `render.yaml`. The game still works, but a restart ends live games |

## When you outgrow it

Upgrading the Render web service to a paid plan stops the sleeping, with no code changes.
