import { gunzipSync, gzipSync } from 'node:zlib';
import { and, eq, inArray, lt } from 'drizzle-orm';
import type { Replay } from '@recess/shared';
import type { Db } from '../db/client.js';
import { matchPlayers, matchReplays, matches, users } from '../db/schema.js';
import { newToken } from '../lib/crypto.js';
import { notFound } from '../lib/errors.js';

export const MAX_FRAMES = 800;
const MAX_RAW = 4_000_000;
const MAX_STORED = 300_000;

/** Collects what a spectator could see after each move. Gives up quietly on oversized games. */
export class Recorder {
  frames: string[] = [];
  private size = 0;
  private over = false;
  add(active: string[], view: unknown) {
    if (this.over) return;
    const f = JSON.stringify({ a: active, v: view });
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

/** Kept with the moves. Players' names are looked up when watching, so a deleted account takes its name with it. */
export interface Seat { id: string; team: 0 | 1 | null; bot?: { name: string; avatar: string } }

export async function saveReplay(db: Db, matchId: string, r: { frames: string[]; seats: Seat[]; winners: string[] }) {
  if (r.frames.length < 2) return;
  const data = gzipSync(`{"seats":${JSON.stringify(r.seats)},"winners":${JSON.stringify(r.winners)},"frames":[${r.frames.join(',')}]}`, { level: 6 });
  if (data.length > MAX_STORED) return;
  await db.insert(matchReplays).values({ matchId, data, frames: r.frames.length }).onConflictDoNothing();
}

async function load(db: Db, row: { r: typeof matchReplays.$inferSelect; m: typeof matches.$inferSelect }): Promise<Replay> {
  const players = await db.select({ id: matchPlayers.userId, name: matchPlayers.displayName, username: users.username, guest: users.isGuest, avatar: users.avatar }).from(matchPlayers).innerJoin(users, eq(users.id, matchPlayers.userId)).where(eq(matchPlayers.matchId, row.m.id));
  const saved = JSON.parse(gunzipSync(row.r.data).toString('utf8')) as { seats: Seat[]; winners: string[]; frames: Replay['frames'] };
  return {
    gameId: row.m.gameId,
    summary: row.m.summary,
    endedAt: row.m.endedAt.toISOString(),
    winners: saved.winners,
    seats: saved.seats.map((s) => {
      const p = players.find((x) => x.id === s.id);
      return { id: s.id, team: s.team, bot: !!s.bot, name: s.bot?.name ?? p?.name ?? 'Former player', username: p && !p.guest ? p.username : null, avatar: s.bot?.avatar ?? p?.avatar ?? 'ghost' };
    }),
    frames: saved.frames,
  };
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
