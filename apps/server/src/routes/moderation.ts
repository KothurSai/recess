import type { FastifyInstance, FastifyRequest } from 'fastify';
import { alias } from 'drizzle-orm/pg-core';
import { and, asc, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Deps } from '../context.js';
import { MOD_ACTIONS, appeals, bugReports, coinLedger, moderationActions, notifications, reports, riskFlags, userProfiles, users, wallets } from '../db/schema.js';
import { HttpError, badRequest, conflict, notFound } from '../lib/errors.js';
import type { Realtime } from '../realtime/socket.js';
import { decide } from '../services/moderation.js';
import { isSuspended, toAuthUser, type UserRow } from '../services/users.js';
import { parse, requireUser } from './helpers.js';

const uuid = z.string().uuid();
const reason = z.string().trim().min(5, 'Give a reason (at least 5 characters)').max(500);

export function moderationRoutes(app: FastifyInstance, deps: Deps, rt: Realtime) {
  const { db, cfg } = deps;
  /** Staff only. Everyone else gets the same answer as for a page that doesn't exist. */
  const requireStaff = (req: FastifyRequest): UserRow => {
    const u = req.user;
    if (!u || u.role === 'player' || isSuspended(u)) throw notFound();
    if (cfg.NODE_ENV === 'production' && !u.totpEnabledAt) throw new HttpError(403, 'Turn on two-step sign-in in Settings to use the moderation desk', 'two_step_required');
    return u;
  };
  const who = (u: UserRow | null) => (u ? { id: u.id, username: u.username, displayName: u.displayName, avatar: u.avatar, isGuest: u.isGuest, role: u.role, suspendedUntil: isSuspended(u) ? u.suspendedUntil : null, mutedUntil: u.mutedUntil } : null);
  const target = alias(users, 'target');
  const actor = alias(users, 'actor');

  app.get('/api/mod/overview', async (req) => {
    const me = requireStaff(req);
    const n = async (t: typeof reports | typeof appeals | typeof riskFlags | typeof bugReports) => (await db.select({ n: count() }).from(t).where(eq(t.status, 'open')))[0]!.n;
    return { role: me.role, reports: await n(reports), appeals: await n(appeals), flags: await n(riskFlags), bugs: await n(bugReports) };
  });

  app.get('/api/mod/reports', async (req) => {
    requireStaff(req);
    const { status } = parse(z.object({ status: z.enum(['open', 'reviewed', 'dismissed']).default('open') }), req.query);
    const rows = await db
      .select({ r: reports, t: target, by: actor })
      .from(reports)
      .innerJoin(target, eq(target.id, reports.reportedId))
      .innerJoin(actor, eq(actor.id, reports.reporterId))
      .where(eq(reports.status, status))
      .orderBy(status === 'open' ? asc(reports.createdAt) : desc(reports.handledAt))
      .limit(100);
    // How often each of these people has been reported, by how many different players.
    const ids = [...new Set(rows.map((x) => x.t.id))];
    const tally = ids.length ? await db.select({ id: reports.reportedId, n: sql<number>`count(distinct ${reports.reporterId})::int` }).from(reports).where(inArray(reports.reportedId, ids)).groupBy(reports.reportedId) : [];
    return { reports: rows.map(({ r, t, by }) => ({ id: r.id, reason: r.reason, details: r.details, evidence: r.evidence, roomCode: r.roomCode, status: r.status, createdAt: r.createdAt, target: who(t), reporter: who(by), reporters: tally.find((x) => x.id === t.id)?.n ?? 1 })) };
  });

  app.get('/api/mod/bugs', async (req) => {
    requireStaff(req);
    const rows = await db.select({ b: bugReports, u: users }).from(bugReports).leftJoin(users, eq(users.id, bugReports.userId)).orderBy(desc(eq(bugReports.status, 'open')), desc(bugReports.createdAt)).limit(100);
    return { bugs: rows.map(({ b, u }) => ({ id: b.id, message: b.message, context: b.context, status: b.status, createdAt: b.createdAt, from: who(u) })) };
  });

  app.post('/api/mod/bugs/:id', async (req) => {
    requireStaff(req);
    const { id } = parse(z.object({ id: uuid }), req.params);
    const { status } = parse(z.object({ status: z.enum(['open', 'done']) }), req.body);
    const done = await db.update(bugReports).set({ status }).where(eq(bugReports.id, id)).returning({ id: bugReports.id });
    if (!done.length) throw notFound();
    return { ok: true };
  });

  /** Close a report, with or without doing something about it. */
  app.post('/api/mod/reports/:id', async (req) => {
    const me = requireStaff(req);
    const { id } = parse(z.object({ id: uuid }), req.params);
    const { status } = parse(z.object({ status: z.enum(['reviewed', 'dismissed']) }), req.body);
    const done = await db.update(reports).set({ status, handledBy: me.id, handledAt: new Date() }).where(and(eq(reports.id, id), eq(reports.status, 'open'))).returning({ id: reports.id });
    if (!done.length) throw conflict('Someone has already handled this report');
    return { ok: true };
  });

  app.get('/api/mod/users', async (req) => {
    requireStaff(req);
    const { q } = parse(z.object({ q: z.string().trim().min(2).max(40) }), req.query);
    const term = `%${q.replace(/[%_\\]/g, '\\$&')}%`;
    const rows = await db.select().from(users).where(or(ilike(users.username, term), ilike(users.displayName, term))).limit(20);
    return { users: rows.map(who) };
  });

  app.get('/api/mod/users/:id', async (req) => {
    requireStaff(req);
    const { id } = parse(z.object({ id: uuid }), req.params);
    const [row] = await db.select({ u: users, bio: userProfiles.bio, played: userProfiles.gamesPlayed, balance: wallets.balance }).from(users).leftJoin(userProfiles, eq(userProfiles.userId, users.id)).leftJoin(wallets, eq(wallets.userId, users.id)).where(eq(users.id, id));
    if (!row) throw notFound('Player not found');
    const history = await db.select({ a: moderationActions, by: actor }).from(moderationActions).leftJoin(actor, eq(actor.id, moderationActions.moderatorId)).where(eq(moderationActions.targetId, id)).orderBy(desc(moderationActions.createdAt)).limit(50);
    const flags = await db.select().from(riskFlags).where(eq(riskFlags.userId, id)).orderBy(desc(riskFlags.createdAt)).limit(20);
    const against = await db.select().from(reports).where(eq(reports.reportedId, id)).orderBy(desc(reports.createdAt)).limit(20);
    const coins = await db.select().from(coinLedger).where(eq(coinLedger.userId, id)).orderBy(desc(coinLedger.createdAt)).limit(20);
    // No e-mail address, session or password data: staff don't need them.
    return {
      user: who(row.u), bio: row.bio ?? '', gamesPlayed: row.played ?? 0, balance: row.balance ?? 0, joinedAt: row.u.createdAt, lastSeenAt: row.u.lastSeenAt, suspendReason: row.u.suspendReason,
      history: history.map(({ a, by }) => ({ id: a.id, action: a.action, reason: a.reason, until: a.until, createdAt: a.createdAt, by: by ? by.username : null })),
      flags: flags.map((f) => ({ id: f.id, kind: f.kind, detail: f.detail, status: f.status, createdAt: f.createdAt })),
      reports: against.map((r) => ({ id: r.id, reason: r.reason, details: r.details, status: r.status, createdAt: r.createdAt })),
      coins: coins.map((c) => ({ id: c.id, delta: c.delta, reason: c.reason, detail: c.detail, at: c.createdAt })),
    };
  });

  app.post('/api/mod/users/:id/actions', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const me = requireStaff(req);
    const { id } = parse(z.object({ id: uuid }), req.params);
    const body = parse(z.object({ action: z.enum(MOD_ACTIONS), reason, hours: z.number().int().min(1).max(24 * 365).optional(), role: z.enum(['player', 'moderator', 'admin']).optional(), reportId: uuid.optional() }), req.body);
    await decide(deps, rt, me, id, body);
    if (body.reportId) await db.update(reports).set({ status: 'reviewed', handledBy: me.id, handledAt: new Date() }).where(and(eq(reports.id, body.reportId), eq(reports.reportedId, id), eq(reports.status, 'open')));
    return { ok: true };
  });

  app.get('/api/mod/history', async (req) => {
    requireStaff(req);
    const rows = await db.select({ a: moderationActions, t: target, by: actor }).from(moderationActions).innerJoin(target, eq(target.id, moderationActions.targetId)).leftJoin(actor, eq(actor.id, moderationActions.moderatorId)).orderBy(desc(moderationActions.createdAt)).limit(100);
    return { actions: rows.map(({ a, t, by }) => ({ id: a.id, action: a.action, reason: a.reason, until: a.until, createdAt: a.createdAt, target: who(t), by: by?.username ?? null })) };
  });

  app.get('/api/mod/flags', async (req) => {
    requireStaff(req);
    const rows = await db.select({ f: riskFlags, u: users }).from(riskFlags).innerJoin(users, eq(users.id, riskFlags.userId)).where(eq(riskFlags.status, 'open')).orderBy(desc(riskFlags.createdAt)).limit(100);
    return { flags: rows.map(({ f, u }) => ({ id: f.id, kind: f.kind, detail: f.detail, createdAt: f.createdAt, target: who(u) })) };
  });
  app.post('/api/mod/flags/:id/close', async (req) => {
    requireStaff(req);
    const { id } = parse(z.object({ id: uuid }), req.params);
    await db.update(riskFlags).set({ status: 'closed' }).where(eq(riskFlags.id, id));
    return { ok: true };
  });

  app.get('/api/mod/appeals', async (req) => {
    requireStaff(req);
    const rows = await db.select({ a: appeals, u: users }).from(appeals).innerJoin(users, eq(users.id, appeals.userId)).where(eq(appeals.status, 'open')).orderBy(asc(appeals.createdAt)).limit(100);
    return { appeals: rows.map(({ a, u }) => ({ id: a.id, message: a.message, createdAt: a.createdAt, target: who(u), suspendReason: u.suspendReason })) };
  });
  app.post('/api/mod/appeals/:id', async (req) => {
    const me = requireStaff(req);
    const { id } = parse(z.object({ id: uuid }), req.params);
    const body = parse(z.object({ accept: z.boolean(), response: reason }), req.body);
    const [a] = await db.select().from(appeals).where(and(eq(appeals.id, id), eq(appeals.status, 'open')));
    if (!a) throw conflict('Someone has already answered this appeal');
    // A second pair of eyes: whoever suspended the account can't turn down its appeal (admins excepted).
    const [last] = await db.select().from(moderationActions).where(and(eq(moderationActions.targetId, a.userId), inArray(moderationActions.action, ['suspend', 'ban']))).orderBy(desc(moderationActions.createdAt)).limit(1);
    if (!body.accept && last?.moderatorId === me.id && me.role !== 'admin') throw new HttpError(403, 'Another moderator has to answer an appeal against your own decision');
    if (body.accept) await decide(deps, rt, me, a.userId, { action: 'lift', reason: body.response });
    await db.update(appeals).set({ status: body.accept ? 'accepted' : 'rejected', response: body.response, handledBy: me.id, handledAt: new Date() }).where(eq(appeals.id, id));
    if (!body.accept) await db.insert(notifications).values({ userId: a.userId, kind: 'moderation', title: 'Your appeal was turned down', body: body.response });
    return { ok: true };
  });

  // ── The player's side ─────────────────────────────────────────────────────
  app.get('/api/me/appeal', async (req) => {
    const me = requireUser(req);
    const [a] = await db.select().from(appeals).where(eq(appeals.userId, me.id)).orderBy(desc(appeals.createdAt)).limit(1);
    return { user: await toAuthUser(db, me), appeal: a ? { status: a.status, message: a.message, response: a.response, createdAt: a.createdAt } : null };
  });
  app.post('/api/me/appeal', { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } }, async (req) => {
    const me = requireUser(req);
    const { message } = parse(z.object({ message: z.string().trim().min(10, 'Tell us a little more').max(1000) }), req.body);
    if (!isSuspended(me)) throw badRequest('Your account isn’t suspended');
    const recent = await db.select({ n: count() }).from(appeals).where(and(eq(appeals.userId, me.id), sql`${appeals.createdAt} > now() - interval '7 days'`));
    if (recent[0]!.n >= 2) throw conflict('You can appeal twice a week. We’ll read what you’ve sent.');
    const ok = await db.insert(appeals).values({ userId: me.id, message }).onConflictDoNothing().returning({ id: appeals.id });
    if (!ok.length) throw conflict('Your appeal is already waiting for an answer');
    return { ok: true };
  });
}
