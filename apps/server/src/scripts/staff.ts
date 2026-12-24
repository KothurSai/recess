/** Give or take a staff role from the server's command line: `npm run staff -- <username> <player|moderator|admin>` */
import 'dotenv/config';
import { sql } from 'drizzle-orm';
import { loadConfig } from '../config.js';
import { createDb } from '../db/client.js';
import { moderationActions, users } from '../db/schema.js';

const [username, role] = process.argv.slice(2);
if (!username || !['player', 'moderator', 'admin'].includes(role ?? '')) {
  console.error('Usage: npm run staff -- <username> <player|moderator|admin>');
  process.exit(1);
}
const { db, close } = await createDb(loadConfig().DATABASE_URL, 1);
const [u] = await db.update(users).set({ role: role as 'admin' }).where(sql`lower(${users.username}) = lower(${username}) and not ${users.isGuest}`).returning({ id: users.id });
if (u) await db.insert(moderationActions).values({ targetId: u.id, action: 'role', reason: `Set from the command line (now ${role})` });
console.log(u ? `@${username} is now ${role}. They must turn on two-step sign-in before the desk opens in production.` : `No registered player called ${username}`);
await close();
process.exitCode = u ? 0 : 1;
