# Security policy

## Reporting a problem

Please don't open a public issue. Use **Security → Report a vulnerability** on the GitHub repository (turn on private vulnerability reporting in the repository settings first). Say what you did, what happened and what you expected. Test only on your own accounts or a local copy.

Only the latest version is supported.

## If something goes wrong on the live site

1. **An account is taken over**: the owner resets the password, which signs out every device. If they can't, suspend the account from the moderation desk.
2. **A staff account is taken over**: from any computer with the code, run `npm run staff -- <username> player` with `DATABASE_URL` set. Then read the desk's History.
3. **The database address leaked**: reset the password in Neon and paste the new address into Render.
4. **`ENCRYPTION_KEY` leaked**: change it. Everyone with two-step sign-in, staff included, must have it cleared and set up again: `update users set totp_enabled_at = null, totp_secret = null, totp_last_step = 0;`
5. **Sign everyone out**: `delete from sessions;` then restart the server, which closes live connections.
6. **Tell people** whose data was involved, plainly and quickly. Check what the law requires; India's data protection rules expect notice to the people affected and to the Data Protection Board.

## Rules for changes

- The server decides. Never take a winner, score, turn, price or random result from the client.
- Every route and live event validates its input and checks who is asking.
- Never log passwords, cookies, tokens, codes or e-mail addresses.
- A fixed vulnerability gets a test that performs the attack.
- `npm run secrets` and `npm audit --omit=dev` must pass before a push.

The latest review is in [SECURITY_AUDIT.md](SECURITY_AUDIT.md).
