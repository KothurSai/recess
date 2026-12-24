import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { botSkills } from '../db/schema.js';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * How strong bots play against each person, per game.
 *
 * The aim is a close game: roughly six wins in ten for the player. Strength moves a little after
 * every match, faster during a run in either direction, so nobody is stuck losing (or bored).
 * The number is internal. Players know bots adjust (it's in the help text), not by how much.
 */
export const START_SKILL = 0.32;
const LO = 0.04;
const HI = 0.95;
const clamp = (n: number) => Math.min(HI, Math.max(LO, n));

export function nextSkill(cur: { skill: number; run: number }, result: 'win' | 'loss' | 'draw'): { skill: number; run: number } {
  if (result === 'draw') return { skill: clamp(cur.skill - 0.01), run: 0 };
  const run = result === 'win' ? Math.max(0, cur.run) + 1 : Math.min(0, cur.run) - 1;
  const streak = Math.min(Math.abs(run) - 1, 3);
  // Losing eases off about 1.5× as fast as winning ramps up, which settles near 60% wins.
  const step = result === 'win' ? 0.05 + streak * 0.025 : -(0.075 + streak * 0.035);
  return { skill: clamp(cur.skill + step), run };
}

/** Strength for a table: the average of its people, with some variety so no two games feel alike. */
export async function botSkillFor(db: Db, userIds: string[], gameId: string, rand: () => number = Math.random): Promise<number> {
  const rows = userIds.length ? await db.select().from(botSkills).where(and(inArray(botSkills.userId, userIds), eq(botSkills.gameId, gameId))) : [];
  const each = userIds.map((id) => rows.find((r) => r.userId === id)?.skill ?? START_SKILL);
  let skill = each.reduce((a, b) => a + b, 0) / (each.length || 1) || START_SKILL;
  skill += (rand() - 0.5) * 0.14;
  // Now and then a noticeably different mood, but never harder right after a losing run.
  const struggling = rows.some((r) => r.run <= -2);
  if (rand() < 0.18) skill += rand() < 0.5 && !struggling ? 0.14 : -0.14;
  return clamp(skill);
}

export async function recordBotResult(tx: Tx, userId: string, gameId: string, result: 'win' | 'loss' | 'draw') {
  const [row] = await tx.select().from(botSkills).where(and(eq(botSkills.userId, userId), eq(botSkills.gameId, gameId)));
  const next = nextSkill({ skill: row?.skill ?? START_SKILL, run: row?.run ?? 0 }, result);
  const played = (row?.played ?? 0) + 1;
  await tx
    .insert(botSkills)
    .values({ userId, gameId, ...next, played })
    .onConflictDoUpdate({ target: [botSkills.userId, botSkills.gameId], set: { ...next, played } });
}
