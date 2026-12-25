import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { usernameSchemaRule } from '@recess/shared';
import { randomBytes } from 'node:crypto';
import { googleEnabled, webOrigins } from '../config.js';
import { SESSION_COOKIE, type Deps } from '../context.js';
import { passwordResets, recoveryCodes, sessions, users } from '../db/schema.js';
import { getDummyHash, hashPassword, newToken, sha256, verifyPassword } from '../lib/crypto.js';
import { HttpError, badRequest, conflict, containsProfanity, unauthorized } from '../lib/errors.js';
import {
  createSession,
  createUser,
  deleteSession,
  emailTaken,
  safeAvatar,
  toAuthUser,
  uniqueUsername,
  usernameTaken,
  userForSession,
  type UserRow,
} from '../services/users.js';
import { claimName, cleanName, isNameClash, nameFree, nameTaken, suggestNames, uniqueDisplayName } from '../services/names.js';
import {
  assertNotLocked, base32, checkSecondStep, clearFailures, closeTicket, deviceName, dropResetLinks, endSessions, newRecoveryCodes, openTicket, recordFailure, seal, ticketUser, totpStep, twoStepAvailable, unseal,
} from '../services/security.js';
import { emailCodesOn, maskEmail, openEmailTicket, redeemEmailCode, resendEmailCode, type Pending } from '../services/email-code.js';
import { parse, requireAccount, requireUser } from './helpers.js';

const username = z.string().trim().regex(usernameSchemaRule, 'Usernames are 3–20 letters, numbers or underscores');
const displayName = z
  .string()
  .transform(cleanName)
  .pipe(z.string().min(1).max(24).regex(/^[\p{L}\p{N} _.'-]+$/u, 'Use letters, numbers and spaces').regex(/[\p{L}\p{N}]/u, 'Use at least one letter or number'));
const password = z.string().min(8, 'Passwords need at least 8 characters').max(128);
const email = z.string().trim().toLowerCase().email().max(200);
/** Players must confirm they're 18+ (see the legal page: under-18 data needs verifiable parental consent in India). */
const ageConfirmed = z.literal(true, { error: 'Please confirm you’re 18 or older' });

export function setSessionCookie(reply: FastifyReply, deps: Deps, token: string) {
  const { cfg } = deps;
  const secure = cfg.CROSS_SITE_COOKIES || (cfg.COOKIE_SECURE ?? cfg.NODE_ENV === 'production');
  reply.setCookie(SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    secure,
    sameSite: cfg.CROSS_SITE_COOKIES ? 'none' : 'lax',
    maxAge: cfg.SESSION_TTL_DAYS * 86400,
  });
}

const MFA_COOKIE = 'recess_mfa';
const MAIL_COOKIE = 'recess_mail';
export const PASSWORD_WRONG = 'Current password is incorrect';

/** Ask again for proof before something that can't be undone or that weakens the account. */
export async function reauthenticate(deps: Deps, me: UserRow, proof: { password?: string; code?: string; confirm?: string }) {
  if (me.isGuest) return;
  if (me.passwordHash) {
    await assertNotLocked(deps, 'reauth', me.id);
    if (!(await verifyPassword(proof.password ?? '', me.passwordHash))) {
      await recordFailure(deps, 'reauth', me.id);
      throw unauthorized(PASSWORD_WRONG);
    }
  } else if ((proof.confirm ?? '').toLowerCase() !== me.username.toLowerCase()) throw badRequest('Type your username to confirm');
  if (me.totpEnabledAt) {
    await assertNotLocked(deps, 'code', me.id);
    if (!(await checkSecondStep(deps, me, proof.code ?? ''))) {
      await recordFailure(deps, 'code', me.id);
      throw unauthorized('That code isn’t right. Codes change every 30 seconds.');
    }
  }
  await clearFailures(deps, 'reauth', me.id);
}

export function authRoutes(app: FastifyInstance, deps: Deps) {
  const { db, cfg } = deps;
  const authMax = cfg.AUTH_RATE_LIMIT ?? (cfg.NODE_ENV === 'production' ? 10 : cfg.NODE_ENV === 'test' ? 1000 : 200);
  const strict = { config: { rateLimit: { max: authMax, timeWindow: '1 minute' } } };
  // Guests have no password to guess, and a whole classroom may join at once from one Wi-Fi.
  const guestLimit = { config: { rateLimit: { max: Math.max(authMax, 60), timeWindow: '1 minute' } } };

  const signIn = async (req: FastifyRequest, reply: FastifyReply, userId: string) => {
    // Rotate: drop the old session (e.g. guest → account) before issuing a new one.
    await deleteSession(db, req.cookies[SESSION_COOKIE]);
    const token = await createSession(db, userId, cfg.SESSION_TTL_DAYS, req.headers['user-agent']);
    setSessionCookie(reply, deps, token);
    reply.clearCookie(MFA_COOKIE, { path: '/api/auth' });
    reply.clearCookie(MAIL_COOKIE, { path: '/api/auth' });
    if (req.sessionId) deps.drop({ sessions: [req.sessionId] });
  };
  const ticketCookie = (maxAge: number) => ({ path: '/api/auth', httpOnly: true, sameSite: cfg.CROSS_SITE_COOKIES ? 'none' as const : 'lax' as const, secure: cfg.CROSS_SITE_COOKIES || (cfg.COOKIE_SECURE ?? cfg.NODE_ENV === 'production'), maxAge });
  /** Send a code and answer “check your email”. Nothing is signed in or created until it comes back. */
  const askForEmailCode = async (req: FastifyRequest, reply: FastifyReply, pending: Pending) => {
    reply.setCookie(MAIL_COOKIE, await openEmailTicket(deps, pending, (err) => req.log.error({ err }, 'code mail failed')), ticketCookie(600));
    return { emailCode: maskEmail(pending.email) };
  };
  /** Password or Google was right. Sign in, or ask for the second step first. */
  const passFirstStep = async (req: FastifyRequest, reply: FastifyReply, u: UserRow): Promise<boolean> => {
    if (!u.totpEnabledAt) {
      await signIn(req, reply, u.id);
      return true;
    }
    reply.setCookie(MFA_COOKIE, await openTicket(deps, u.id), ticketCookie(300));
    return false;
  };

  app.get('/api/auth/providers', async () => ({ google: googleEnabled(cfg), emailReset: true, twoStep: twoStepAvailable(cfg), emailCodes: emailCodesOn(deps) }));

  app.get('/api/auth/me', async (req) => ({ user: req.user ? await toAuthUser(db, req.user) : null }));

  /** Run a write that sets a display name; a last-instant clash becomes the usual "taken" answer. */
  const naming = async <T>(name: string, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      if (isNameClash(e)) throw await nameTaken(db, name);
      throw e;
    }
  };

  /** Live check while typing. `kind=username` checks the @handle instead of the shown name. */
  app.get('/api/names/check', async (req) => {
    const q = parse(z.object({ name: z.string().max(40), kind: z.enum(['display', 'username']).default('display') }), req.query);
    if (q.kind === 'username') {
      const ok = username.safeParse(q.name);
      if (!ok.success) return { available: false, reason: 'invalid', suggestions: [] };
      const taken = await usernameTaken(db, ok.data, req.user?.id);
      return { available: !taken, reason: taken ? 'taken' : null, suggestions: taken ? [await uniqueUsername(db, ok.data)] : [] };
    }
    const ok = displayName.safeParse(q.name);
    if (!ok.success) return { available: false, reason: 'invalid', suggestions: [] };
    const free = await nameFree(db, ok.data, req.user?.id);
    return { available: free, reason: free ? null : 'taken', suggestions: free ? [] : await suggestNames(db, ok.data) };
  });

  app.post('/api/auth/guest', guestLimit, async (req, reply) => {
    const body = parse(z.object({ displayName, avatar: z.string().optional(), ageConfirmed }), req.body);
    if (containsProfanity(body.displayName)) throw badRequest('Please pick a friendlier name');
    if (req.user) return { user: await toAuthUser(db, req.user) };
    await claimName(db, body.displayName);
    const handle = await uniqueUsername(db, `guest_${body.displayName}`);
    const u = await naming(body.displayName, () => createUser(db, { username: handle, displayName: body.displayName, avatar: body.avatar, isGuest: true }));
    await signIn(req, reply, u.id);
    return { user: await toAuthUser(db, u) };
  });

  /** Create the account a sign-up asked for. Names are checked again: with a code, minutes may have passed. */
  const makeAccount = async (p: Extract<Pending, { kind: 'register' }>): Promise<UserRow> => {
    if (await usernameTaken(db, p.username, p.guestId ?? undefined)) throw conflict('That username is taken');
    if (await emailTaken(db, p.email)) throw conflict('An account with that email already exists');
    // A guest upgrading keeps their id, so their room seat and friends survive.
    const [guest] = p.guestId ? await db.select().from(users).where(and(eq(users.id, p.guestId), eq(users.isGuest, true))) : [];
    await claimName(db, p.displayName, guest?.id);
    if (!guest) return naming(p.displayName, () => createUser(db, { username: p.username, displayName: p.displayName, email: p.email, passwordHash: p.passwordHash, avatar: p.avatar }));
    const [u] = await naming(p.displayName, () => db
      .update(users)
      .set({ username: p.username, email: p.email, passwordHash: p.passwordHash, isGuest: false, displayName: p.displayName, avatar: p.avatar ? safeAvatar(p.avatar) : guest.avatar })
      .where(eq(users.id, guest.id))
      .returning());
    return u!;
  };

  app.post('/api/auth/register', strict, async (req, reply) => {
    const body = parse(
      z.object({ username, email, password, displayName: displayName.optional(), avatar: z.string().optional(), ageConfirmed }),
      req.body,
    );
    if (containsProfanity(body.username) || (body.displayName && containsProfanity(body.displayName))) throw badRequest('Please pick a friendlier name');
    const shown = body.displayName ?? (req.user?.isGuest ? req.user.displayName : body.username);
    await claimName(db, shown, req.user?.isGuest ? req.user.id : undefined);
    if (await usernameTaken(db, body.username, req.user?.isGuest ? req.user.id : undefined)) throw conflict('That username is taken');
    if (await emailTaken(db, body.email)) throw conflict('An account with that email already exists');
    const signUp = {
      kind: 'register' as const, email: body.email, username: body.username, displayName: shown, avatar: body.avatar,
      passwordHash: await hashPassword(body.password), guestId: req.user?.isGuest ? req.user.id : null,
    };
    if (emailCodesOn(deps)) return askForEmailCode(req, reply, signUp);
    const u = await makeAccount(signUp);
    await signIn(req, reply, u.id);
    if (!signUp.guestId) reply.code(201);
    return { user: await toAuthUser(db, u) };
  });

  app.post('/api/auth/login', strict, async (req, reply) => {
    const body = parse(z.object({ identifier: z.string().trim().min(1).max(200), password: z.string().min(1).max(128) }), req.body);
    await assertNotLocked(deps, 'login', body.identifier);
    const [u] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = lower(${body.identifier}) or lower(${users.username}) = lower(${body.identifier})`)
      .limit(1);
    const ok = u?.passwordHash ? await verifyPassword(body.password, u.passwordHash) : (await verifyPassword(body.password, await getDummyHash()), false);
    if (!u || !ok) {
      // Counted for unknown names as well, so a lock says nothing about who exists.
      await recordFailure(deps, 'login', body.identifier);
      throw unauthorized('That username/email and password don’t match');
    }
    await clearFailures(deps, 'login', body.identifier);
    // An authenticator app is the stronger second step, so it replaces the email.
    if (!u.totpEnabledAt && u.email && emailCodesOn(deps)) return askForEmailCode(req, reply, { kind: 'login', userId: u.id, email: u.email });
    if (!(await passFirstStep(req, reply, u))) return { twoStep: true };
    return { user: await toAuthUser(db, u) };
  });

  /** The code from the email: finishes the sign-in or sign-up this browser started. */
  app.post('/api/auth/email-code', strict, async (req, reply) => {
    const { code } = parse(z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digits from the email') }), req.body);
    const p = await redeemEmailCode(deps, req.cookies[MAIL_COOKIE], code);
    const [u] = p.kind === 'login' ? await db.select().from(users).where(eq(users.id, p.userId)) : [await makeAccount(p)];
    // The password was changed or an authenticator added while the code was on its way: start again.
    if (!u || u.email !== p.email || u.totpEnabledAt) throw new HttpError(401, 'Something changed on this account. Sign in again.', 'ticket');
    await signIn(req, reply, u.id);
    return { user: await toAuthUser(db, u) };
  });
  app.post('/api/auth/email-code/resend', strict, async (req) => {
    await resendEmailCode(deps, req.cookies[MAIL_COOKIE], (err) => req.log.error({ err }, 'code mail failed'));
    return { ok: true };
  });

  /** Second step: the authenticator or a recovery code. The ticket cookie proves the first step. */
  app.post('/api/auth/two-step', strict, async (req, reply) => {
    const { code } = parse(z.object({ code: z.string().trim().min(6).max(20) }), req.body);
    const ticket = req.cookies[MFA_COOKIE];
    const id = await ticketUser(deps, ticket);
    const [u] = id ? await db.select().from(users).where(eq(users.id, id)) : [];
    if (!u) throw new HttpError(401, 'That took too long, or too many tries. Sign in again.', 'ticket');
    await assertNotLocked(deps, 'code', u.id);
    if (!(await checkSecondStep(deps, u, code))) {
      await recordFailure(deps, 'code', u.id);
      throw unauthorized('That code isn’t right. Codes change every 30 seconds.');
    }
    await clearFailures(deps, 'code', u.id);
    await closeTicket(deps, ticket!);
    await signIn(req, reply, u.id);
    return { user: await toAuthUser(db, u) };
  });

  // ── Two-step sign-in: set up, turn off, new recovery codes ────────────────
  const code6 = z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digits from your app');
  app.post('/api/auth/two-step/start', strict, async (req) => {
    const me = requireAccount(req);
    const body = parse(z.object({ password: z.string().max(128).optional(), confirm: z.string().max(40).optional() }), req.body);
    if (me.totpEnabledAt) throw conflict('Two-step sign-in is already on');
    await reauthenticate(deps, me, body);
    const secret = base32(randomBytes(20));
    await db.update(users).set({ totpSecret: seal(cfg, secret), totpLastStep: 0 }).where(eq(users.id, me.id));
    return { secret, uri: `otpauth://totp/RECESS:${encodeURIComponent(me.username)}?secret=${secret}&issuer=RECESS` };
  });
  app.post('/api/auth/two-step/enable', strict, async (req) => {
    const me = requireAccount(req);
    const { code } = parse(z.object({ code: code6 }), req.body);
    if (me.totpEnabledAt) throw conflict('Two-step sign-in is already on');
    if (!me.totpSecret) throw badRequest('Start the set-up again');
    const step = totpStep(unseal(cfg, me.totpSecret), code, 0);
    if (step === null) throw badRequest('That code isn’t right. Check that your phone’s clock is set automatically.');
    const codes = await db.transaction(async (tx) => {
      await tx.update(users).set({ totpEnabledAt: new Date(), totpLastStep: step }).where(eq(users.id, me.id));
      return newRecoveryCodes(tx, me.id);
    });
    deps.drop({ sessions: await endSessions(db, me.id, { keep: req.sessionId! }) });
    return { recoveryCodes: codes };
  });
  const proof = z.object({ password: z.string().max(128).optional(), confirm: z.string().max(40).optional(), code: z.string().trim().max(20) });
  app.post('/api/auth/two-step/disable', strict, async (req) => {
    const me = requireAccount(req);
    const body = parse(proof, req.body);
    if (!me.totpEnabledAt) throw badRequest('Two-step sign-in is already off');
    await reauthenticate(deps, me, body);
    await db.transaction(async (tx) => {
      await tx.update(users).set({ totpSecret: null, totpEnabledAt: null, totpLastStep: 0 }).where(eq(users.id, me.id));
      await tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, me.id));
    });
    return { ok: true };
  });
  app.post('/api/auth/two-step/recovery-codes', strict, async (req) => {
    const me = requireAccount(req);
    const body = parse(proof, req.body);
    if (!me.totpEnabledAt) throw badRequest('Turn on two-step sign-in first');
    await reauthenticate(deps, me, body);
    return { recoveryCodes: await newRecoveryCodes(db, me.id) };
  });

  // ── Devices ───────────────────────────────────────────────────────────────
  app.get('/api/auth/sessions', async (req) => {
    const me = requireUser(req);
    const rows = await db.select().from(sessions).where(and(eq(sessions.userId, me.id), gt(sessions.expiresAt, new Date()))).orderBy(desc(sessions.lastSeenAt)).limit(50);
    // The id is a hash of the token: it names the session but can't be used to sign in.
    return { sessions: rows.map((r) => ({ id: r.id.slice(0, 16), device: deviceName(r.userAgent), createdAt: r.createdAt, lastSeenAt: r.lastSeenAt, current: r.id === req.sessionId })) };
  });
  app.delete('/api/auth/sessions/:id', async (req) => {
    const me = requireUser(req);
    const { id } = parse(z.object({ id: z.union([z.literal('others'), z.string().regex(/^[0-9a-f]{16}$/)]) }), req.params);
    if (id === 'others') {
      const ended = await endSessions(db, me.id, { keep: req.sessionId! });
      deps.drop({ sessions: ended });
      return { ended: ended.length };
    }
    const mine = await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, me.id));
    const hit = mine.find((r) => r.id.startsWith(id));
    if (!hit) throw new HttpError(404, 'That device is already signed out');
    deps.drop({ sessions: await endSessions(db, me.id, { only: hit.id }) });
    return { ended: 1 };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    await deleteSession(db, req.cookies[SESSION_COOKIE]);
    if (req.sessionId) deps.drop({ sessions: [req.sessionId] });
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.post('/api/auth/forgot', strict, async (req) => {
    const body = parse(z.object({ email }), req.body);
    const [u] = await db.select().from(users).where(sql`lower(${users.email}) = ${body.email}`).limit(1);
    // At most three mails an hour to one address, whoever asks.
    if (u && (await deps.store.incr(`reset:${sha256(body.email)}`, 3600)) <= 3) {
      const token = newToken();
      await db.insert(passwordResets).values({ tokenHash: sha256(token), userId: u.id, expiresAt: new Date(Date.now() + 3600_000) });
      const link = `${webOrigins(cfg)[0]}/reset-password?token=${token}`;
      // Not awaited: a slower answer would give away that the address is registered.
      void deps.mailer.send(
        u.email!,
        'Reset your RECESS password',
        `Hi ${u.displayName},\n\nUse this link within the next hour to choose a new password:\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
      ).catch((e: Error) => req.log.error({ err: e.message }, 'reset mail failed'));
    }
    // Always the same answer so the endpoint can't be used to discover accounts.
    return { ok: true, delivery: deps.mailer.configured ? 'email' : cfg.NODE_ENV === 'production' ? 'unavailable' : 'console' };
  });

  app.post('/api/auth/reset', strict, async (req, reply) => {
    const body = parse(z.object({ token: z.string().min(10).max(100), password }), req.body);
    const hash = sha256(body.token);
    const [row] = await db
      .select()
      .from(passwordResets)
      .where(and(eq(passwordResets.tokenHash, hash), gt(passwordResets.expiresAt, new Date()), isNull(passwordResets.usedAt)))
      .limit(1);
    if (!row) throw badRequest('This reset link is invalid or has expired');
    const passwordHash = await hashPassword(body.password);
    await db.transaction(async (tx) => {
      // Deleting (not marking) every link means two requests can't both use one, and older mails die too.
      const mine = await tx.delete(passwordResets).where(eq(passwordResets.tokenHash, hash)).returning({ id: passwordResets.userId });
      if (!mine.length) throw badRequest('This reset link is invalid or has expired');
      await dropResetLinks(tx, row.userId);
      await tx.update(users).set({ passwordHash }).where(eq(users.id, row.userId));
      await tx.delete(sessions).where(eq(sessions.userId, row.userId)); // sign out everywhere
    });
    deps.drop({ user: row.userId });
    const [u] = await db.select().from(users).where(eq(users.id, row.userId));
    for (const who of [u!.username, u!.email ?? '']) await clearFailures(deps, 'login', who);
    // A reset proves the mailbox, not the second step.
    if (!(await passFirstStep(req, reply, u!))) return { twoStep: true };
    return { user: await toAuthUser(db, u!) };
  });

  app.post('/api/auth/password', strict, async (req, reply) => {
    const me = requireAccount(req);
    const body = parse(z.object({ current: z.string().max(128).optional(), password }), req.body);
    if (me.passwordHash) {
      await assertNotLocked(deps, 'reauth', me.id);
      if (!(await verifyPassword(body.current ?? '', me.passwordHash))) {
        await recordFailure(deps, 'reauth', me.id);
        throw unauthorized(PASSWORD_WRONG);
      }
    }
    await db.update(users).set({ passwordHash: await hashPassword(body.password) }).where(eq(users.id, me.id));
    await dropResetLinks(db, me.id);
    const ended = await endSessions(db, me.id);
    await signIn(req, reply, me.id); // a fresh session here, none anywhere else
    deps.drop({ sessions: ended });
    return { ok: true, signedOut: Math.max(0, ended.length - 1) };
  });

  // ── Google OAuth (authorization code flow) ────────────────────────────────
  app.get('/api/auth/google', async (req, reply) => {
    if (!googleEnabled(cfg)) return reply.code(404).send({ error: 'Google sign-in is not configured' });
    const state = newToken(16);
    reply.setCookie('recess_oauth', state, { path: '/api/auth/google', httpOnly: true, sameSite: 'lax', secure: cfg.NODE_ENV === 'production', maxAge: 600 });
    const params = new URLSearchParams({
      client_id: cfg.GOOGLE_CLIENT_ID!,
      redirect_uri: `${cfg.API_URL}/api/auth/google/callback`,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });
    return reply.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  });

  app.get('/api/auth/google/callback', async (req, reply) => {
    const web = webOrigins(cfg)[0];
    const q = req.query as { code?: string; state?: string };
    if (!googleEnabled(cfg) || !q.code || !q.state || q.state !== req.cookies.recess_oauth) return reply.redirect(`${web}/login?error=oauth`);
    reply.clearCookie('recess_oauth', { path: '/api/auth/google' });
    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: q.code,
          client_id: cfg.GOOGLE_CLIENT_ID!,
          client_secret: cfg.GOOGLE_CLIENT_SECRET!,
          redirect_uri: `${cfg.API_URL}/api/auth/google/callback`,
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenRes.ok) throw new Error(`token exchange ${tokenRes.status}`);
      const { access_token } = (await tokenRes.json()) as { access_token: string };
      const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${access_token}` } });
      if (!infoRes.ok) throw new Error(`userinfo ${infoRes.status}`);
      const info = (await infoRes.json()) as { sub: string; email?: string; email_verified?: boolean; name?: string };

      let [u] = await db.select().from(users).where(eq(users.googleId, info.sub)).limit(1);
      if (!u && info.email && info.email_verified) {
        [u] = await db.select().from(users).where(sql`lower(${users.email}) = lower(${info.email})`).limit(1);
        if (u) {
          // Staff accounts are never linked by e-mail alone.
          if (u.role !== 'player') return reply.redirect(`${web}/login?error=oauth`);
          // Google has proved who owns this address; whoever typed it at sign-up never did. So everything
          // that person could still use to get in (password, sessions, second step, reset links) goes.
          const owner = u.id;
          [u] = await db.update(users).set({ googleId: info.sub, passwordHash: null, totpSecret: null, totpEnabledAt: null, totpLastStep: 0 }).where(eq(users.id, owner)).returning();
          await db.delete(recoveryCodes).where(eq(recoveryCodes.userId, owner));
          await dropResetLinks(db, owner);
          await endSessions(db, owner);
          deps.drop({ user: owner });
        }
      }
      if (!u) {
        const name = await uniqueDisplayName(db, info.name ?? info.email?.split('@')[0] ?? 'Player');
        u = await createUser(db, {
          username: await uniqueUsername(db, name),
          displayName: name,
          email: info.email_verified ? info.email ?? null : null,
          googleId: info.sub,
        });
      }
      return reply.redirect((await passFirstStep(req, reply, u!)) ? `${web}/home` : `${web}/login?step=code`);
    } catch (e) {
      req.log.warn({ err: (e as Error).message }, 'google oauth failed');
      return reply.redirect(`${web}/login?error=oauth`);
    }
  });

  return { userForSession: (token?: string) => userForSession(db, token) };
}
