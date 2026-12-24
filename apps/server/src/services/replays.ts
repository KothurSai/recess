import { gunzipSync, gzipSync } from 'node:zlib';
import { and, eq, inArray, lt } from 'drizzle-orm';
import { getGame } from '@recess/shared';
import type { Db } from '../db/client.js';
import { matchPlayers, matchReplays, matches, users } from '../db/schema.js';
import { newToken } from '../lib/crypto.js';
import { notFound } from '../lib/errors.js';

/**
 * Games with no replay: real-time ones and typing races change many times a second, drawings are
 * large, and answers in Truth or Dare and Would You Rather are nobody else's business.
 */
const SKIP = new Set(['guess-the-drawing', 'type-racer', 'typing-test', 'truth-or-dare', 'would-you-rather']);
export const isReplayable = (gameId: string) => !SKIP.has(gameId) && !getGame(gameId)?.meta.realtime;
export const MAX_FRAMES = 800;
const MAX_RAW = 4_000_000;
const MAX_STORED = 300_000;

/** Collects what a spectator could see after each move. Gives up quietly on oversized games. */
export class Recorder {
  frames: string[] = [];
  private size = 0;
  private over = false;
  add(view: unknown) {
    if (this.over) return;
    const f = JSON.stringify(view);
    if (f === this.frames.at(-1)) return;
    this.size += f.length;
    if (this.frames.length >= MAX_FRAMES || this.size > MAX_RAW) {
      this.over = true;
      this.frames = [];
      return;
    }
    this.frames.push(f);
  }
}

export async function saveReplay(db: Db, matchId: string, frames: string[]) {
  if (frames.length < 2) return;
  const data = gzipSync(`[${frames.join(',')}]`, { level: 6 });
  if (data.length > MAX_STORED) return;
  await db.insert(matchReplays).values({ matchId, data, frames: frames.length }).onConflictDoNothing();
}

async function load(db: Db, row: { r: typeof matchReplays.$inferSelect; m: typeof matches.$inferSelect }) {
  const players = await db.select({ id: matchPlayers.userId, name: matchPlayers.displayName, result: matchPlayers.result, score: matchPlayers.score, username: users.username, avatar: users.avatar }).from(matchPlayers).innerJoin(users, eq(users.id, matchPlayers.userId)).where(eq(matchPlayers.matchId, row.m.id));
  return { gameId: row.m.gameId, summary: row.m.summary, endedAt: row.m.endedAt, players, frames: JSON.parse(gunzipSync(row.r.data).toString('utf8')) as unknown[] };
}
/** People who played can watch; nobody else, unless one of them made a share link. */
export async function replayFor(db: Db, matchId: string, userId: string) {
  const [row] = await db
    .select({ r: matchReplays, m: matches })
    .from(matchReplays)
    .innerJoin(matches, eq(matches.id, matchReplays.matchId))
    .innerJoin(matchPlayers, and(eq(matchPlayers.matchId, matches.id), eq(matchPlayers.userId, userId)))
    .where(eq(matchReplays.matchId, matchId));
  if (!row) throw notFound('That replay doesn’t exist, has expired, or isn’t yours');
  return { ...(await load(db, row)), shareToken: row.r.shareToken };
}
export async function sharedReplay(db: Db, token: string) {
  const [row] = await db.select({ r: matchReplays, m: matches }).from(matchReplays).innerJoin(matches, eq(matches.id, matchReplays.matchId)).where(eq(matchReplays.shareToken, token));
  if (!row) throw notFound('This replay link has expired or was turned off');
  return load(db, row);
}
export async function setShared(db: Db, matchId: string, userId: string, on: boolean): Promise<string | null> {
  const cur = await replayFor(db, matchId, userId);
  if (on && cur.shareToken) return cur.shareToken;
  const token = on ? newToken(18) : null;
  await db.update(matchReplays).set({ shareToken: token }).where(eq(matchReplays.matchId, matchId));
  return token;
}
export const replayable = async (db: Db, ids: string[]) => new Set(ids.length ? (await db.select({ id: matchReplays.matchId }).from(matchReplays).where(inArray(matchReplays.matchId, ids))).map((r) => r.id) : []);
export const dropOldReplays = (db: Db, days: number) => db.delete(matchReplays).where(lt(matchReplays.createdAt, new Date(Date.now() - days * 86400_000)));
