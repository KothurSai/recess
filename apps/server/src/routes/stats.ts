import type { FastifyInstance } from 'fastify';
import { and, desc, eq, gt, inArray, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  ACHIEVEMENTS,
  isFreeAvatar,
  GAME_MODULES,
  ROADMAP_GAMES,
  dailyChallengesFor,
  levelFromXp,
  roomCodeSchema,
  utcDateKey,
} from '@recess/shared';
import type { Deps } from '../context.js';
import {
  dailyChallengeProgress,
  gameStatistics,
  leaderboardEntries,
  matchPlayers,
  matches,
  userAchievements,
  userProfiles,
  userSettings,
  users,
} from '../db/schema.js';
import { badRequest, containsProfanity, maskProfanity, notFound } from '../lib/errors.js';
import type { Realtime } from '../realtime/socket.js';
import { claimName, cleanName } from '../services/names.js';
import { friendIds } from '../services/social.js';
import { seasonKey, weekKey } from '../services/progression.js';
import { cosmeticsFor, featuredGame, ownsItem } from '../services/economy.js';
import { toAuthUser, toPublic } from '../services/users.js';
import { exportAccount } from '../services/export.js';
import { replayFor, replayable, setShared, sharedReplay } from '../services/replays.js';
import { reauthenticate } from './auth.js';
import { parse, requireAccount, requireUser } from './helpers.js';

export function statsRoutes(app: FastifyInstance, deps: Deps, rt: Realtime) {
  const { db } = deps;

  // Popularity is cheap to compute but no need to hit the DB on every library view.
  let popularity: { at: number; data: Record<string, number> } = { at: 0, data: {} };
  async function getPopularity() {
    if (Date.now() - popularity.at < 60_000) return popularity.data;
    const rows = await db
      .select({ gameId: matches.gameId, n: sql<number>`count(*)::int` })
      .from(matches)
      .where(gt(matches.endedAt, new Date(Date.now() - 30 * 86400_000)))
      .groupBy(matches.gameId);
    popularity = { at: Date.now(), data: Object.fromEntries(rows.map((r) => [r.gameId, r.n])) };
    return popularity.data;
  }

  app.get('/api/games', async () => {
    const pop = await getPopularity();
    const waiting = rt.matchmaker.waitingCounts();
    return {
      games: Object.values(GAME_MODULES).map((m) => ({ ...m.meta, available: true, plays30d: pop[m.meta.id] ?? 0, waiting: waiting[m.meta.id] ?? 0, defaultConfig: m.defaultConfig })),
      roadmap: ROADMAP_GAMES,
    };
  });

  app.get('/api/achievements', async () => ({ achievements: ACHIEVEMENTS }));

  app.get('/api/stats/live', async () => ({ online: rt.presence.count(), ...rt.rooms.stats() }));

  app.get('/api/rooms/public', async () => ({ rooms: rt.rooms.listPublic() }));

  app.get('/api/rooms/:code', async (req) => {
    const { code } = parse(z.object({ code: roomCodeSchema }), req.params);
    const info = rt.rooms.publicInfo(code);
    if (!info) throw notFound('No room with that code');
    return { room: info };
  });

  // ── Me ───────────────────────────────────────────────────────────────────
  app.patch('/api/me', async (req) => {
    const me = requireUser(req);
    const body = parse(
      z.object({
        displayName: z.string().transform(cleanName).pipe(z.string().min(1).max(24).regex(/^[\p{L}\p{N} _.'-]+$/u).regex(/[\p{L}\p{N}]/u)).optional(),
        avatar: z.string().max(40).optional(),
        bio: z.string().trim().max(160).optional(),
      }),
      req.body,
    );
    if (body.displayName && containsProfanity(body.displayName)) throw badRequest('Please pick a friendlier name');
    if (body.displayName && body.displayName !== me.displayName) await claimName(db, body.displayName, me.id);
    // Free avatars for everyone; premium ones only if bought in the shop.
    if (body.avatar && !isFreeAvatar(body.avatar) && (me.isGuest || !(await ownsItem(db, me.id, body.avatar)))) throw badRequest('Get that avatar from the shop first');
    // A bio on its own leaves nothing to change in this table, and an empty update is an error.
    const [u] = !body.displayName && !body.avatar ? [me] : await db
      .update(users)
      .set({ ...(body.displayName ? { displayName: body.displayName } : {}), ...(body.avatar ? { avatar: body.avatar } : {}) })
      .where(eq(users.id, me.id))
      .returning();
    if (body.bio !== undefined) await db.update(userProfiles).set({ bio: maskProfanity(body.bio) }).where(eq(userProfiles.userId, me.id));
    if (body.avatar || body.displayName) await rt.refreshUser(me.id);
    return { user: await toAuthUser(db, u!) };
  });

  /** Permanently delete the signed-in user. FKs cascade to profile, sessions, friends, stats and history rows. */
  app.get('/api/me/export', { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } }, async (req, reply) => {
    const me = requireUser(req);
    reply.header('content-disposition', `attachment; filename="recess-${me.username}.json"`).header('cache-control', 'no-store');
    return exportAccount(db, me);
  });

  // ── Replays ──────────────────────────────────────────────────────────────
  const matchId = z.object({ id: z.string().uuid() });
  app.get('/api/matches/:id/replay', async (req) => {
    const me = requireUser(req);
    return replayFor(db, parse(matchId, req.params).id, me.id);
  });
  app.post('/api/matches/:id/replay/share', async (req) => {
    const me = requireUser(req);
    const { on } = parse(z.object({ on: z.boolean() }), req.body);
    return { shareToken: await setShared(db, parse(matchId, req.params).id, me.id, on) };
  });
  app.get('/api/replays/:token', async (req) => sharedReplay(db, parse(z.object({ token: z.string().regex(/^[\w-]{20,40}$/) }), req.params).token));

  app.delete('/api/me', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const me = requireUser(req);
    await reauthenticate(deps, me, parse(z.object({ password: z.string().max(128).optional(), confirm: z.string().max(40).optional(), code: z.string().max(20).optional() }), req.body));
    rt.rooms.leave(me.id);
    rt.matchmaker.leave(me.id);
    await db.delete(users).where(eq(users.id, me.id));
    deps.drop({ user: me.id });
    reply.clearCookie('recess_sid', { path: '/' });
    return { ok: true };
  });

  app.get('/api/me/settings', async (req) => {
    const me = requireUser(req);
    const [s] = await db.select().from(userSettings).where(eq(userSettings.userId, me.id));
    return { settings: s };
  });

  app.patch('/api/me/settings', async (req) => {
    const me = requireUser(req);
    const body = parse(
      z.object({
        theme: z.enum(['system', 'light', 'dark']).optional(),
        sound: z.boolean().optional(),
        allowFriendRequests: z.boolean().optional(),
        showOnline: z.boolean().optional(),
      }),
      req.body,
    );
    const [s] = await db.update(userSettings).set(body).where(eq(userSettings.userId, me.id)).returning();
    return { settings: s };
  });

  app.get('/api/me/dashboard', async (req) => {
    const me = requireUser(req);
    const today = utcDateKey();
    const [profile] = await db.select().from(userProfiles).where(eq(userProfiles.userId, me.id));
    const progress = await db
      .select()
      .from(dailyChallengeProgress)
      .where(and(eq(dailyChallengeProgress.userId, me.id), eq(dailyChallengeProgress.dateKey, today)));
    const challenges = dailyChallengesFor(today).map((c) => {
      const p = progress.find((x) => x.challengeId === c.id);
      return { ...c, progress: p?.progress ?? 0, completed: !!p?.completedAt };
    });
    const recent = await db
      .select({ gameId: matches.gameId, last: sql<Date>`max(${matches.endedAt})`.as('last'), n: sql<number>`count(*)::int` })
      .from(matchPlayers)
      .innerJoin(matches, eq(matches.id, matchPlayers.matchId))
      .where(eq(matchPlayers.userId, me.id))
      .groupBy(matches.gameId)
      .orderBy(desc(sql`last`))
      .limit(6);
    const xp = profile?.xp ?? 0;
    const roomCode = rt.rooms.roomOf(me.id);
    const room = roomCode ? rt.rooms.publicInfo(roomCode) : null;
    // Same pick that pays double coins today.
    const featured = featuredGame();
    const msToReset = new Date(`${today}T00:00:00Z`).getTime() + 86400_000 - Date.now();
    return {
      progress: { xp, ...levelFromXp(xp), winStreak: profile?.winStreak ?? 0, gamesPlayed: profile?.gamesPlayed ?? 0, wins: profile?.wins ?? 0 },
      challenges,
      challengesResetInMs: msToReset,
      recent,
      activeRoom: room,
      featured,
    };
  });

  app.get('/api/me/matches', async (req) => {
    const me = requireUser(req);
    const { before, gameId } = parse(z.object({ before: z.coerce.date().optional(), gameId: z.string().max(40).optional() }), req.query);
    return { matches: await matchHistory(me.id, { before, gameId, limit: 20 }) };
  });

  async function matchHistory(userId: string, o: { before?: Date; gameId?: string; limit: number }) {
    const conds = [eq(matchPlayers.userId, userId)];
    if (o.before) conds.push(lt(matches.endedAt, o.before));
    if (o.gameId) conds.push(eq(matches.gameId, o.gameId));
    const rows = await db
      .select({ m: matches, mp: matchPlayers })
      .from(matchPlayers)
      .innerJoin(matches, eq(matches.id, matchPlayers.matchId))
      .where(and(...conds))
      .orderBy(desc(matches.endedAt))
      .limit(o.limit);
    if (!rows.length) return [];
    const others = await db
      .select({ matchId: matchPlayers.matchId, userId: matchPlayers.userId, name: matchPlayers.displayName, result: matchPlayers.result, score: matchPlayers.score, username: users.username, avatar: users.avatar })
      .from(matchPlayers)
      .innerJoin(users, eq(users.id, matchPlayers.userId))
      .where(inArray(matchPlayers.matchId, rows.map((r) => r.m.id)));
    const withReplay = await replayable(db, rows.map((r) => r.m.id));
    return rows.map((r) => ({
      replay: withReplay.has(r.m.id),
      id: r.m.id,
      gameId: r.m.gameId,
      summary: r.m.summary,
      endedAt: r.m.endedAt,
      durationSec: Math.round((r.m.endedAt.getTime() - r.m.startedAt.getTime()) / 1000),
      result: r.mp.result,
      score: r.mp.score,
      xp: r.mp.xpGained,
      players: others.filter((o2) => o2.matchId === r.m.id).map(({ matchId: _m, ...p }) => p),
      bots: r.m.bots,
    }));
  }

  // ── Public profiles ──────────────────────────────────────────────────────
  app.get('/api/users/:username', async (req) => {
    const { username } = parse(z.object({ username: z.string().min(1).max(30) }), req.params);
    const [row] = await db
      .select({ u: users, p: userProfiles })
      .from(users)
      .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(sql`lower(${users.username}) = lower(${username})`)
      .limit(1);
    if (!row) throw notFound('Player not found');
    const perGame = await db.select().from(gameStatistics).where(eq(gameStatistics.userId, row.u.id)).orderBy(desc(gameStatistics.played));
    const unlocked = await db.select().from(userAchievements).where(eq(userAchievements.userId, row.u.id));
    const isMe = req.user?.id === row.u.id;
    const friendSet = req.user && !req.user.isGuest ? new Set(await friendIds(db, req.user.id)) : new Set<string>();
    const [settings] = await db.select({ showOnline: userSettings.showOnline }).from(userSettings).where(eq(userSettings.userId, row.u.id));
    const p = row.p;
    const decided = p.wins + p.losses;
    return {
      user: toPublic(row.u, p.xp),
      cosmetics: row.u.isGuest ? {} : await cosmeticsFor(db, row.u.id),
      isMe,
      isFriend: friendSet.has(row.u.id),
      online: (settings?.showOnline ?? true) && rt.presence.isOnline(row.u.id),
      joinedAt: row.u.createdAt,
      bio: p.bio,
      progress: { xp: p.xp, ...levelFromXp(p.xp) },
      totals: {
        played: p.gamesPlayed,
        wins: p.wins,
        losses: p.losses,
        draws: p.draws,
        winRate: decided ? Math.round((p.wins / decided) * 100) : 0,
        winStreak: p.winStreak,
        bestWinStreak: p.bestWinStreak,
        daysPlayed: p.daysPlayed,
      },
      games: perGame.map(({ userId: _u, ...g }) => ({ ...g, winRate: g.wins + g.losses ? Math.round((g.wins / (g.wins + g.losses)) * 100) : 0 })),
      favorites: perGame.slice(0, 3).map((g) => g.gameId),
      achievements: ACHIEVEMENTS.map((a) => ({ ...a, unlockedAt: unlocked.find((u) => u.achievementId === a.id)?.unlockedAt ?? null })),
      matches: await matchHistory(row.u.id, { limit: 10 }),
    };
  });

  // ── Leaderboards ─────────────────────────────────────────────────────────
  app.get('/api/leaderboards', async (req) => {
    const q = parse(
      z.object({
        scope: z.enum(['global', 'weekly', 'season', 'friends']).default('global'),
        game: z.string().max(40).default('all'),
      }),
      req.query,
    );
    if (q.game !== 'all' && !GAME_MODULES[q.game]) throw badRequest('Unknown game');
    let rows: { user: ReturnType<typeof toPublic>; value: number; wins: number; played: number }[] = [];
    let ids: string[] | null = null;
    if (q.scope === 'friends') {
      const me = requireAccount(req);
      ids = [me.id, ...(await friendIds(db, me.id))];
    }

    if (q.scope === 'weekly' || q.scope === 'season') {
      const period = q.scope === 'weekly' ? weekKey() : seasonKey();
      const r = await db
        .select({ u: users, xp: userProfiles.xp, points: leaderboardEntries.points, wins: leaderboardEntries.wins, played: leaderboardEntries.played })
        .from(leaderboardEntries)
        .innerJoin(users, eq(users.id, leaderboardEntries.userId))
        .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
        .where(and(eq(leaderboardEntries.period, period), eq(leaderboardEntries.gameId, q.game)))
        .orderBy(desc(leaderboardEntries.points), desc(leaderboardEntries.wins), users.username)
        .limit(50);
      rows = r.map((x) => ({ user: toPublic(x.u, x.xp), value: x.points, wins: x.wins, played: x.played }));
    } else if (q.game === 'all') {
      const conds = [eq(users.isGuest, false), gt(userProfiles.gamesPlayed, 0)];
      if (ids) conds.push(inArray(users.id, ids));
      const r = await db
        .select({ u: users, p: userProfiles })
        .from(userProfiles)
        .innerJoin(users, eq(users.id, userProfiles.userId))
        .where(and(...conds))
        .orderBy(desc(userProfiles.xp), desc(userProfiles.wins), users.username)
        .limit(50);
      rows = r.map((x) => ({ user: toPublic(x.u, x.p.xp), value: x.p.xp, wins: x.p.wins, played: x.p.gamesPlayed }));
    } else {
      const conds = [eq(gameStatistics.gameId, q.game), eq(users.isGuest, false)];
      if (ids) conds.push(inArray(users.id, ids));
      const r = await db
        .select({ u: users, xp: userProfiles.xp, g: gameStatistics })
        .from(gameStatistics)
        .innerJoin(users, eq(users.id, gameStatistics.userId))
        .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
        .where(and(...conds))
        .orderBy(desc(gameStatistics.wins), gameStatistics.played, users.username)
        .limit(50);
      rows = r.map((x) => ({ user: toPublic(x.u, x.xp), value: x.g.wins, wins: x.g.wins, played: x.g.played }));
    }
    const metric = q.scope === 'weekly' || q.scope === 'season' ? 'points' : q.game === 'all' ? 'xp' : 'wins';
    const period = q.scope === 'weekly' ? weekKey().slice(2) : q.scope === 'season' ? seasonKey().slice(2) : null;
    return { scope: q.scope, game: q.game, metric, period, entries: rows.map((r, i) => ({ rank: i + 1, ...r })) };
  });
}
