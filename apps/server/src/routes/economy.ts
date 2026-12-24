import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { SHOP_ITEMS, type ItemSlot } from '@recess/shared';
import type { Deps } from '../context.js';
import type { Realtime } from '../realtime/socket.js';
import { buyItem, claimDaily, equipItem, ledger, walletInfo } from '../services/economy.js';
import { grantAndApply } from '../services/progression.js';
import { parse, requireAccount } from './helpers.js';

const SLOTS = ['avatar', 'frame', 'nameColour', 'dice', 'cardBack', 'celebration', 'gear'] as const satisfies readonly ItemSlot[];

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
    rt.io.to(`user:${me.id}`).emit('wallet:changed', { balance: r.balance });
    return r;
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
    rt.rooms.updateUser(me.id, r.avatar ? { avatar: r.avatar } : { cosmetics: r.equipped });
    return walletInfo(db, me.id);
  });
}
