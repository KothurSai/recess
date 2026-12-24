import type { FastifyInstance } from 'fastify';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { SHOP_ITEMS, type ItemSlot } from '@recess/shared';
import type { Deps } from '../context.js';
import type { Realtime } from '../realtime/socket.js';
import { buyItem, claimDaily, equipItem, ledger, openPacket, walletInfo } from '../services/economy.js';
import { grantAndApply } from '../services/progression.js';
import { parse, requireAccount } from './helpers.js';

const SLOTS = ['avatar', 'table', 'effect', 'plate', 'sound', 'frame', 'nameColour', 'dice', 'cardBack', 'celebration', 'gear'] as const satisfies readonly ItemSlot[];

export function economyRoutes(app: FastifyInstance, { db }: Deps, rt: Realtime) {
  const tight = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } };

  app.get('/api/wallet', async (req) => {
    const me = requireAccount(req);
    return walletInfo(db, me.id);
  });

  app.get('/api/wallet/history', async (req) => {
    const me = requireAccount(req);
    const q = parse(z.object({ before: z.string().datetime().optional() }), req.query);
    return { entries: await ledger(db, me.id, q.before) };
  });

  app.post('/api/wallet/daily', tight, async (req) => {
    const me = requireAccount(req);
    const r = await claimDaily(db, me.id);
    if (r.streak >= 7) await db.transaction((tx) => grantAndApply(tx, me.id, ['perfect-attendance']));
    rt.io.to(`user:${me.id}`).emit('wallet:changed', { balance: r.balance });
    return r;
  });

  app.post('/api/packets/open', tight, async (req) => {
    const me = requireAccount(req);
    const r = await openPacket(db, me.id, () => randomInt(1_000_000) / 1_000_000);
    const ids = [...(r.found >= 10 ? ['chakri-hunter'] : []), ...(r.setComplete ? ['full-set'] : [])];
    const reward = ids.length ? await db.transaction((tx) => grantAndApply(tx, me.id, ids)) : null;
    const wallet = await walletInfo(db, me.id);
    rt.io.to(`user:${me.id}`).emit('wallet:changed', { balance: wallet.balance });
    return { chakri: r.chakri, coins: r.coins, setComplete: r.setComplete, achievements: reward?.achievements.map((a) => a.name) ?? [], wallet };
  });

  app.get('/api/shop', async () => ({ items: SHOP_ITEMS }));

  app.post('/api/shop/buy', tight, async (req) => {
    const me = requireAccount(req);
    const { itemId } = parse(z.object({ itemId: z.string().max(40) }), req.body);
    const r = await buyItem(db, me.id, itemId);
    let achievement: string | null = null;
    if (r.owned >= 5) {
      const reward = await db.transaction((tx) => grantAndApply(tx, me.id, ['collector']));
      achievement = reward.achievements[0]?.name ?? null;
    }
    rt.io.to(`user:${me.id}`).emit('wallet:changed', { balance: r.balance + (achievement ? 100 : 0) });
    return { ...(await walletInfo(db, me.id)), achievement };
  });

  app.post('/api/shop/equip', tight, async (req) => {
    const me = requireAccount(req);
    const { slot, itemId, game } = parse(z.object({ slot: z.enum(SLOTS), itemId: z.string().max(40).nullable(), game: z.string().max(40).optional() }), req.body);
    const r = await equipItem(db, me.id, slot, itemId, game);
    await rt.refreshUser(me.id);
    return walletInfo(db, me.id);
  });
}
