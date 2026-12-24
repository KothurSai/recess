import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { usernameSchemaRule } from '@recess/shared';
import { googleEnabled, webOrigins } from '../config.js';
import { SESSION_COOKIE, type Deps } from '../context.js';
import { passwordResets, sessions, users } from '../db/schema.js';
import { getDummyHash, hashPassword, newToken, sha256, verifyPassword } from '../lib/crypto.js';
import { badRequest, conflict, containsProfanity, unauthorized } from '../lib/errors.js';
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
} from '../services/users.js';
import { claimName, cleanName, isNameClash, nameFree, nameTaken, suggestNames, uniqueDisplayName } from '../services/names.js';
import { parse, requireUser } from './helpers.js';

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
  };

  app.get('/api/auth/providers', async () => ({ google: googleEnabled(cfg), emailReset: true }));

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

  app.post('/api/auth/register', strict, async (req, reply) => {
    const body = parse(
      z.object({ username, email, password, displayName: displayName.optional(), avatar: z.string().optional(), ageConfirmed }),
      req.body,
    );
    if (containsProfanity(body.username) || (body.displayName && containsProfanity(body.displayName))) throw badRequest('Please pick a friendlier name');
    const shown = body.displayName ?? (req.user?.isGuest ? req.user.displayName : body.username);
    await claimName(db, shown, req.user?.isGuest ? req.user.id : undefined);
    const passwordHash = await hashPassword(body.password);
    // A guest upgrading keeps their id, so their room seat and friends survive.
    if (req.user?.isGuest) {
      if (await usernameTaken(db, body.username, req.user.id)) throw conflict('That username is taken');
      if (await emailTaken(db, body.email)) throw conflict('An account with that email already exists');
      const guest = req.user;
      const [u] = await naming(shown, () => db
        .update(users)
        .set({
          username: body.username,
          email: body.email,
          passwordHash,
          isGuest: false,
          displayName: shown,
          avatar: body.avatar ? safeAvatar(body.avatar) : guest.avatar,
        })
        .where(eq(users.id, guest.id))
        .returning());
      await signIn(req, reply, u!.id);
      return { user: await toAuthUser(db, u!) };
    }
    const u = await naming(shown, () => createUser(db, { username: body.username, displayName: shown, email: body.email, passwordHash, avatar: body.avatar }));
    await signIn(req, reply, u.id);
    reply.code(201);
    return { user: await toAuthUser(db, u) };
  });

  app.post('/api/auth/login', strict, async (req, reply) => {
    const body = parse(z.object({ identifier: z.string().trim().min(1).max(200), password: z.string().min(1).max(128) }), req.body);
    const [u] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = lower(${body.identifier}) or lower(${users.username}) = lower(${body.identifier})`)
      .limit(1);
    const ok = u?.passwordHash ? await verifyPassword(body.password, u.passwordHash) : (await verifyPassword(body.password, await getDummyHash()), false);
    if (!u || !ok) throw unauthorized('That username/email and password don’t match');
    await signIn(req, reply, u.id);
    return { user: await toAuthUser(db, u) };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    await deleteSession(db, req.cookies[SESSION_COOKIE]);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.post('/api/auth/forgot', strict, async (req) => {
    const body = parse(z.object({ email }), req.body);
    const [u] = await db.select().from(users).where(sql`lower(${users.email}) = ${body.email}`).limit(1);
    if (u) {
      const token = newToken();
      await db.insert(passwordResets).values({ tokenHash: sha256(token), userId: u.id, expiresAt: new Date(Date.now() + 3600_000) });
      const link = `${webOrigins(cfg)[0]}/reset-password?token=${token}`;
      await deps.mailer.send(
        u.email!,
        'Reset your RECESS password',
        `Hi ${u.displayName},\n\nUse this link within the next hour to choose a new password:\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
      );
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
    await db.transaction(async (tx) => {
      await tx.update(passwordResets).set({ usedAt: new Date() }).where(eq(passwordResets.tokenHash, hash));
      await tx.update(users).set({ passwordHash: await hashPassword(body.password) }).where(eq(users.id, row.userId));
      await tx.delete(sessions).where(eq(sessions.userId, row.userId)); // sign out everywhere
    });
    await signIn(req, reply, row.userId);
    const [u] = await db.select().from(users).where(eq(users.id, row.userId));
    return { user: await toAuthUser(db, u!) };
  });

  app.post('/api/auth/password', strict, async (req) => {
    const me = requireUser(req);
    const body = parse(z.object({ current: z.string().max(128).optional(), password }), req.body);
    if (me.passwordHash && !(await verifyPassword(body.current ?? '', me.passwordHash))) throw unauthorized('Current password is incorrect');
    await db.update(users).set({ passwordHash: await hashPassword(body.password) }).where(eq(users.id, me.id));
    return { ok: true };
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
        if (u) [u] = await db.update(users).set({ googleId: info.sub }).where(eq(users.id, u.id)).returning();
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
      await signIn(req, reply, u!.id);
      return reply.redirect(`${web}/home`);
    } catch (e) {
      req.log.warn({ err: (e as Error).message }, 'google oauth failed');
      return reply.redirect(`${web}/login?error=oauth`);
    }
  });

  return { userForSession: (token?: string) => userForSession(db, token) };
}
