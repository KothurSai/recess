import type { FastifyInstance } from 'fastify';
import { and, desc, eq, ilike, inArray, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Deps } from '../context.js';
import { bugReports, blocks, friendRequests, matchPlayers, matches, notifications, reports, userProfiles, userSettings, users } from '../db/schema.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import type { Realtime } from '../realtime/socket.js';
import { addFriendship, areFriends, friendStreaks, friendsWithProfiles, isBlockedBetween, removeFriendship } from '../services/social.js';
import { checkSocialAchievements } from '../services/progression.js';
import { getProfileXp, toPublic } from '../services/users.js';
import { parse, requireAccount, requireUser } from './helpers.js';

export function socialRoutes(app: FastifyInstance, deps: Deps, rt: Realtime) {
  const { db } = deps;
  const notify = (userId: string, kind: 'friend-request' | 'friend-accepted' | 'achievement', title: string, body?: string) =>
    rt.io.to(`user:${userId}`).emit('notify', { kind, title, ...(body ? { body } : {}) });

  const visibleOnline = async (ids: string[]) => {
    if (!ids.length) return new Set<string>();
    const rows = await db.select({ id: userSettings.userId, show: userSettings.showOnline }).from(userSettings).where(inArray(userSettings.userId, ids));
    return new Set(rows.filter((r) => r.show && rt.presence.isOnline(r.id)).map((r) => r.id));
  };

  app.get('/api/friends', async (req) => {
    const me = requireAccount(req);
    const friends = await friendsWithProfiles(db, me.id);
    const online = await visibleOnline(friends.map((f) => f.id));
    const together = await friendStreaks(db, me.id, friends.map((f) => f.id));
    return {
      friends: friends
        .map((f) => ({ ...f, streak: together.get(f.id) ?? 0, online: online.has(f.id), roomCode: online.has(f.id) ? rt.rooms.roomOf(f.id) : null }))
        .sort((a, b) => Number(b.online) - Number(a.online) || a.displayName.localeCompare(b.displayName)),
    };
  });

  app.get('/api/friends/requests', async (req) => {
    const me = requireAccount(req);
    const incoming = await db
      .select({ id: friendRequests.id, createdAt: friendRequests.createdAt, u: users })
      .from(friendRequests)
      .innerJoin(users, eq(users.id, friendRequests.fromId))
      .where(and(eq(friendRequests.toId, me.id), eq(friendRequests.status, 'pending')))
      .orderBy(desc(friendRequests.createdAt));
    const outgoing = await db
      .select({ id: friendRequests.id, createdAt: friendRequests.createdAt, u: users })
      .from(friendRequests)
      .innerJoin(users, eq(users.id, friendRequests.toId))
      .where(and(eq(friendRequests.fromId, me.id), eq(friendRequests.status, 'pending')))
      .orderBy(desc(friendRequests.createdAt));
    return {
      incoming: incoming.map((r) => ({ id: r.id, createdAt: r.createdAt, user: toPublic(r.u) })),
      outgoing: outgoing.map((r) => ({ id: r.id, createdAt: r.createdAt, user: toPublic(r.u) })),
    };
  });

  app.post('/api/friends/requests', async (req, reply) => {
    const me = requireAccount(req);
    const { username } = parse(z.object({ username: z.string().trim().min(3).max(20) }), req.body);
    const [target] = await db.select().from(users).where(sql`lower(${users.username}) = lower(${username})`).limit(1);
    if (!target || target.isGuest) throw notFound('No player with that username');
    if (target.id === me.id) throw badRequest('That’s you!');
    if (await isBlockedBetween(db, me.id, [target.id])) throw forbidden('You can’t add this player');
    if (await areFriends(db, me.id, target.id)) throw conflict('You’re already friends');
    const [settings] = await db.select().from(userSettings).where(eq(userSettings.userId, target.id));
    if (settings && !settings.allowFriendRequests) throw forbidden('This player isn’t accepting friend requests');
    // If they already asked us, accept instead of creating a mirror request.
    const [reverse] = await db
      .select()
      .from(friendRequests)
      .where(and(eq(friendRequests.fromId, target.id), eq(friendRequests.toId, me.id), eq(friendRequests.status, 'pending')));
    if (reverse) {
      await db.update(friendRequests).set({ status: 'accepted' }).where(eq(friendRequests.id, reverse.id));
      await addFriendship(db, me.id, target.id);
      notify(target.id, 'friend-accepted', `${me.displayName} is now your friend`);
      await awardSocial(me.id);
      await awardSocial(target.id);
      return { status: 'friends' };
    }
    const inserted = await db.insert(friendRequests).values({ fromId: me.id, toId: target.id }).onConflictDoNothing().returning();
    if (!inserted.length) throw conflict('Request already sent');
    await db.insert(notifications).values({ userId: target.id, kind: 'friend-request', title: `${me.displayName} sent you a friend request` });
    notify(target.id, 'friend-request', `${me.displayName} wants to be friends`);
    reply.code(201);
    return { status: 'sent' };
  });

  async function awardSocial(userId: string) {
    for (const a of await checkSocialAchievements(db, userId)) notify(userId, 'achievement', `${a.icon} ${a.name}`, 'Achievement unlocked!');
  }

  app.post('/api/friends/requests/:id/:action', async (req) => {
    const me = requireAccount(req);
    const { id, action } = parse(z.object({ id: z.string().uuid(), action: z.enum(['accept', 'decline', 'cancel']) }), req.params);
    const [r] = await db.select().from(friendRequests).where(and(eq(friendRequests.id, id), eq(friendRequests.status, 'pending')));
    if (!r) throw notFound('Request not found');
    if (action === 'cancel') {
      if (r.fromId !== me.id) throw forbidden();
      await db.delete(friendRequests).where(eq(friendRequests.id, id));
      return { ok: true };
    }
    if (r.toId !== me.id) throw forbidden();
    await db.update(friendRequests).set({ status: action === 'accept' ? 'accepted' : 'declined' }).where(eq(friendRequests.id, id));
    if (action === 'accept') {
      await addFriendship(db, r.fromId, r.toId);
      notify(r.fromId, 'friend-accepted', `${me.displayName} accepted your friend request`);
      await awardSocial(r.fromId);
      await awardSocial(r.toId);
    }
    return { ok: true };
  });

  app.delete('/api/friends/:userId', async (req) => {
    const me = requireAccount(req);
    const { userId } = parse(z.object({ userId: z.string().uuid() }), req.params);
    await removeFriendship(db, me.id, userId);
    return { ok: true };
  });

  app.get('/api/blocks', async (req) => {
    const me = requireAccount(req);
    const rows = await db.select({ u: users }).from(blocks).innerJoin(users, eq(users.id, blocks.blockedId)).where(eq(blocks.blockerId, me.id));
    return { blocked: rows.map((r) => toPublic(r.u)) };
  });

  app.post('/api/blocks', async (req) => {
    const me = requireAccount(req);
    const { userId } = parse(z.object({ userId: z.string().uuid() }), req.body);
    if (userId === me.id) throw badRequest('You can’t block yourself');
    await db.insert(blocks).values({ blockerId: me.id, blockedId: userId }).onConflictDoNothing();
    await removeFriendship(db, me.id, userId);
    await db
      .update(friendRequests)
      .set({ status: 'declined' })
      .where(
        and(
          eq(friendRequests.status, 'pending'),
          or(and(eq(friendRequests.fromId, me.id), eq(friendRequests.toId, userId)), and(eq(friendRequests.fromId, userId), eq(friendRequests.toId, me.id))),
        ),
      );
    return { ok: true };
  });

  app.delete('/api/blocks/:userId', async (req) => {
    const me = requireAccount(req);
    const { userId } = parse(z.object({ userId: z.string().uuid() }), req.params);
    await db.delete(blocks).where(and(eq(blocks.blockerId, me.id), eq(blocks.blockedId, userId)));
    return { ok: true };
  });

  app.post('/api/reports', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (req, reply) => {
    const me = requireUser(req);
    const body = parse(
      z.object({
        userId: z.string().uuid(),
        reason: z.enum(['cheating', 'abuse', 'spam', 'inappropriate-name', 'other']),
        details: z.string().trim().max(1000).default(''),
        roomCode: z.string().max(10).optional(),
      }),
      req.body,
    );
    if (body.userId === me.id) throw badRequest('You can’t report yourself');
    const [target] = await db.select({ id: users.id }).from(users).where(eq(users.id, body.userId));
    if (!target) throw notFound('Player not found');
    const [open] = await db.select({ id: reports.id }).from(reports).where(and(eq(reports.reporterId, me.id), eq(reports.reportedId, body.userId), eq(reports.status, 'open'))).limit(1);
    if (open) throw conflict('You’ve already reported this player. We’re on it.');
    // Chat isn't stored, so keep the lines a moderator needs, and only if the reporter could see them.
    const evidence = body.roomCode && rt.rooms.roomOf(me.id) === body.roomCode ? rt.rooms.saidBy(body.roomCode, body.userId) : [];
    await db.insert(reports).values({ reporterId: me.id, reportedId: body.userId, reason: body.reason, details: body.details, roomCode: body.roomCode ?? null, evidence });
    reply.code(201);
    return { ok: true };
  });

  /** Something's broken? Anyone can say so, signed in or not. */
  app.post('/api/bugs', { config: { rateLimit: { max: 6, timeWindow: '1 hour' } } }, async (req, reply) => {
    const body = parse(
      z.object({
        message: z.string().trim().min(5, 'Tell us a little more (at least 5 characters)').max(2000),
        context: z.object({ page: z.string().max(120), game: z.string().max(40), browser: z.string().max(300), screen: z.string().max(20) }).partial().default({}),
      }),
      req.body,
    );
    await db.insert(bugReports).values({ userId: req.user?.id ?? null, message: body.message, context: body.context as Record<string, string> });
    reply.code(201);
    return { ok: true };
  });

  app.get('/api/users/search', async (req) => {
    const me = requireAccount(req);
    const { q } = parse(z.object({ q: z.string().trim().min(2).max(20) }), req.query);
    const term = `${q.replace(/[%_\\]/g, '')}%`;
    const rows = await db
      .select({ u: users, xp: userProfiles.xp })
      .from(users)
      .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(and(eq(users.isGuest, false), ne(users.id, me.id), or(ilike(users.username, term), ilike(users.displayName, term))))
      .limit(10);
    return { users: rows.map((r) => toPublic(r.u, r.xp ?? 0)) };
  });

  app.get('/api/me/recent-opponents', async (req) => {
    const me = requireAccount(req);
    const mine = db.select({ id: matchPlayers.matchId }).from(matchPlayers).where(eq(matchPlayers.userId, me.id));
    const rows = await db
      .select({ u: users, last: sql<Date>`max(${matches.endedAt})`.as('last') })
      .from(matchPlayers)
      .innerJoin(matches, eq(matches.id, matchPlayers.matchId))
      .innerJoin(users, eq(users.id, matchPlayers.userId))
      .where(and(inArray(matchPlayers.matchId, mine), ne(matchPlayers.userId, me.id), eq(users.isGuest, false)))
      .groupBy(users.id)
      .orderBy(desc(sql`last`))
      .limit(12);
    const friends = new Set((await friendsWithProfiles(db, me.id)).map((f) => f.id));
    return { opponents: rows.map((r) => ({ ...toPublic(r.u), lastPlayed: r.last, isFriend: friends.has(r.u.id) })) };
  });

  app.get('/api/notifications', async (req) => {
    const me = requireUser(req);
    const rows = await db.select().from(notifications).where(eq(notifications.userId, me.id)).orderBy(desc(notifications.createdAt)).limit(30);
    return { notifications: rows, unread: rows.filter((r) => !r.readAt).length };
  });

  app.post('/api/notifications/read', async (req) => {
    const me = requireUser(req);
    await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, me.id), sql`${notifications.readAt} is null`));
    return { ok: true };
  });

  return { getProfileXp: (id: string) => getProfileXp(db, id) };
}
