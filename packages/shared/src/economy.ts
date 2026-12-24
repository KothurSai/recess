/**
 * The coin economy, shared by the server (authoritative) and the web app (display).
 *
 * Coins are a play-only currency for registered players: earned by playing, spent on
 * cosmetics, and optionally staked between friends in private rooms. They can't be bought
 * with or exchanged for real money, and nothing that coins buy changes how a game plays.
 */
import { GEAR_RAW } from './data/gear.js';
import type { GameMeta } from './engine.js';

// ── Earning ──────────────────────────────────────────────────────────────────

export const COINS = {
  play: 6,
  win: 14,
  draw: 6,
  /** Single-player practice runs (Typing Test, Wordle, Sequence Memory alone). */
  solo: 3,
  firstWinOfDay: 50,
  /** Matches shorter than this earn nothing (stops instant-forfeit farming). Stakes still settle. */
  minMatchSeconds: 25,
  /** Ceiling on coins from matches per UTC day (bonuses, rewards and stakes don't count). */
  dailyMatchCap: 600,
  /** Featured game of the day pays double. */
  featuredMultiplier: 2,
  challenge: 40,
  levelUpPerLevel: 25,
  startingBalance: 100,
} as const;

/** Longer games pay a little more per match: 0.7× for a 1-minute game up to 2× for 20+ minutes. */
export const lengthFactor = (avgMinutes: number) => Math.min(2, Math.max(0.7, 0.55 + avgMinutes / 14));

export interface MatchCoinInput {
  meta: Pick<GameMeta, 'avgMinutes' | 'id'>;
  result: 'win' | 'loss' | 'draw' | 'solo';
  featured: boolean;
}

/** Base coins for one match, before the first-win bonus and the daily cap. */
export function matchCoins({ meta, result, featured }: MatchCoinInput): number {
  const base = result === 'solo' ? COINS.solo : COINS.play + (result === 'win' ? COINS.win : result === 'draw' ? COINS.draw : 0);
  return Math.round(base * lengthFactor(meta.avgMinutes) * (featured ? COINS.featuredMultiplier : 1));
}

/** Seven-day login calendar; missing a day starts it again. Day 7 repeats after that. */
export const DAILY_REWARDS = [20, 30, 40, 50, 60, 80, 150] as const;
export const dailyRewardFor = (streakDay: number) => DAILY_REWARDS[Math.min(Math.max(streakDay, 1), DAILY_REWARDS.length) - 1]!;

/** One featured game per UTC day, the same for everyone. */
export function featuredGameFor(dateKey: string, gameIds: readonly string[]): string {
  let h = 5381;
  for (const ch of `featured:${dateKey}`) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
  const sorted = [...gameIds].sort();
  return sorted[h % sorted.length]!;
}

// ── Friendly stakes ──────────────────────────────────────────────────────────

/** Stakes the host can choose. Every player puts in the same amount; winners share the pot. */
export const STAKE_OPTIONS = [0, 10, 25, 50, 100] as const;
export const MAX_STAKE = 100;

/** Split a pot between winners. A draw (no winners) refunds everyone. Remainder coins go to the first winners. */
export function splitPot(stake: number, players: string[], winners: string[]): Record<string, number> {
  const pot = stake * players.length;
  if (!winners.length) return Object.fromEntries(players.map((p) => [p, stake]));
  const each = Math.floor(pot / winners.length);
  let rest = pot - each * winners.length;
  return Object.fromEntries(
    players.map((p) => {
      if (!winners.includes(p)) return [p, 0];
      const extra = rest > 0 ? 1 : 0;
      rest -= extra;
      return [p, each + extra];
    }),
  );
}

// ── Shop ─────────────────────────────────────────────────────────────────────

export type ItemSlot = 'avatar' | 'frame' | 'nameColour' | 'dice' | 'cardBack' | 'celebration' | 'gear';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface ShopItem {
  id: string;
  slot: ItemSlot;
  name: string;
  price: number;
  rarity: Rarity;
  /** Slot-specific look: an emoji, a CSS colour/gradient, or a style key the client knows. */
  look: string;
  description?: string;
  /** Gear belongs to one game. */
  game?: string;
  /** Unlocked by mastery; can't be bought. */
  mastery?: boolean;
}

export const SLOT_LABELS: Record<ItemSlot, string> = {
  avatar: 'Avatars',
  frame: 'Avatar frames',
  nameColour: 'Name colours',
  dice: 'Dice',
  cardBack: 'Card backs',
  celebration: 'Win celebrations',
  gear: 'Game gear',
};

const GEAR: ShopItem[] = Object.entries(GEAR_RAW).flatMap(([game, rows]) =>
  rows.map(([name, look, price, description], i) => ({
    id: `gear-${game}-${i + 1}`,
    slot: 'gear' as const,
    game,
    name,
    price,
    rarity: (['common', 'epic', 'legendary'] as const)[i]!,
    look,
    description,
    ...(price === 0 ? { mastery: true } : {}),
  })),
);

export const SHOP_ITEMS: readonly ShopItem[] = [
  // Premium avatars (the free set stays free).
  { id: 'avatar-dragon', slot: 'avatar', name: 'Dragon', price: 300, rarity: 'epic', look: '🐲' },
  { id: 'avatar-astronaut', slot: 'avatar', name: 'Astronaut', price: 250, rarity: 'rare', look: '🧑‍🚀' },
  { id: 'avatar-ninja', slot: 'avatar', name: 'Ninja', price: 250, rarity: 'rare', look: '🥷' },
  { id: 'avatar-wizard', slot: 'avatar', name: 'Wizard', price: 250, rarity: 'rare', look: '🧙' },
  { id: 'avatar-dino', slot: 'avatar', name: 'Dino', price: 150, rarity: 'common', look: '🦖' },
  { id: 'avatar-peacock', slot: 'avatar', name: 'Peacock', price: 150, rarity: 'common', look: '🦚' },
  { id: 'avatar-elephant', slot: 'avatar', name: 'Elephant', price: 150, rarity: 'common', look: '🐘' },
  { id: 'avatar-phoenix', slot: 'avatar', name: 'Firebird', price: 600, rarity: 'legendary', look: '🐦‍🔥' },
  // Frames: a ring drawn around your avatar everywhere.
  { id: 'frame-gold', slot: 'frame', name: 'Gold star', price: 200, rarity: 'rare', look: 'gold' },
  { id: 'frame-chalk', slot: 'frame', name: 'Chalk', price: 80, rarity: 'common', look: 'chalk' },
  { id: 'frame-rainbow', slot: 'frame', name: 'Rainbow', price: 350, rarity: 'epic', look: 'rainbow' },
  { id: 'frame-flame', slot: 'frame', name: 'On fire', price: 400, rarity: 'epic', look: 'flame' },
  { id: 'frame-neon', slot: 'frame', name: 'Neon', price: 250, rarity: 'rare', look: 'neon' },
  { id: 'frame-crown', slot: 'frame', name: 'Royal', price: 800, rarity: 'legendary', look: 'crown' },
  // Name colours.
  { id: 'name-red', slot: 'nameColour', name: 'Red pen', price: 60, rarity: 'common', look: 'var(--c-red)' },
  { id: 'name-blue', slot: 'nameColour', name: 'Blue ink', price: 60, rarity: 'common', look: 'var(--c-blue)' },
  { id: 'name-green', slot: 'nameColour', name: 'Green tick', price: 60, rarity: 'common', look: 'var(--c-green)' },
  { id: 'name-purple', slot: 'nameColour', name: 'Purple', price: 100, rarity: 'rare', look: 'var(--c-purple)' },
  { id: 'name-sunset', slot: 'nameColour', name: 'Sunset', price: 300, rarity: 'epic', look: 'linear-gradient(90deg,#f2894a,#ef6461,#8c6cf0)' },
  { id: 'name-gold', slot: 'nameColour', name: 'Gold', price: 500, rarity: 'legendary', look: 'linear-gradient(90deg,#c99a2e,#f5d77a,#c99a2e)' },
  // Dice (Ludo, Snake and Ladder).
  { id: 'dice-gold', slot: 'dice', name: 'Golden dice', price: 250, rarity: 'epic', look: 'gold' },
  { id: 'dice-wood', slot: 'dice', name: 'Wooden dice', price: 120, rarity: 'common', look: 'wood' },
  { id: 'dice-neon', slot: 'dice', name: 'Neon dice', price: 180, rarity: 'rare', look: 'neon' },
  { id: 'dice-galaxy', slot: 'dice', name: 'Galaxy dice', price: 400, rarity: 'legendary', look: 'galaxy' },
  // Card backs (Memory Cards).
  { id: 'cards-stripes', slot: 'cardBack', name: 'Notebook stripes', price: 100, rarity: 'common', look: 'stripes' },
  { id: 'cards-stars', slot: 'cardBack', name: 'Starry night', price: 200, rarity: 'rare', look: 'stars' },
  { id: 'cards-rangoli', slot: 'cardBack', name: 'Rangoli', price: 300, rarity: 'epic', look: 'rangoli' },
  // Celebrations everyone in the room sees when you win.
  { id: 'celebrate-confetti', slot: 'celebration', name: 'Confetti', price: 120, rarity: 'common', look: 'confetti' },
  { id: 'celebrate-fireworks', slot: 'celebration', name: 'Fireworks', price: 350, rarity: 'epic', look: 'fireworks' },
  { id: 'celebrate-emoji', slot: 'celebration', name: 'Emoji rain', price: 200, rarity: 'rare', look: 'emoji' },
  { id: 'celebrate-chalk', slot: 'celebration', name: 'Chalk dust', price: 150, rarity: 'common', look: 'chalk' },
  { id: 'celebrate-crown', slot: 'celebration', name: 'Crowned', price: 700, rarity: 'legendary', look: 'crown' },
  // Three items for every game, applied on that game's board.
  ...GEAR,
];

export const shopItem = (id: string | null | undefined) => (id ? SHOP_ITEMS.find((i) => i.id === id) : undefined);

/** What a player has equipped, by slot. Shared with everyone in their rooms. */
export type Cosmetics = Partial<Record<Exclude<ItemSlot, 'avatar' | 'gear'>, string>> & {
  /** Equipped gear item per game id. */
  gear?: Record<string, string>;
};

export const gearFor = (game: string) => SHOP_ITEMS.filter((i) => i.slot === 'gear' && i.game === game);
export const masteryItem = (game: string) => gearFor(game).find((i) => i.mastery);
export interface GearLook { emblem: string; accent: string; pattern: string }
/** The parsed look of a gear item (null when nothing is equipped). */
export function gearLook(id: string | null | undefined): GearLook | null {
  const item = shopItem(id);
  if (item?.slot !== 'gear') return null;
  const [emblem, accent, pattern] = item.look.split('|') as [string, string, string];
  return { emblem, accent, pattern };
}

/** Cosmetics with every id checked against the catalog and slot (anything else is dropped). */
export function cleanCosmetics(raw: unknown): Cosmetics {
  const out: Cosmetics = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [slot, id] of Object.entries(raw as Record<string, unknown>)) {
    if (slot === 'gear') {
      const gear: Record<string, string> = {};
      for (const [game, g] of Object.entries((id ?? {}) as Record<string, unknown>)) {
        const item = typeof g === 'string' ? shopItem(g) : undefined;
        if (item?.slot === 'gear' && item.game === game) gear[game] = item.id;
      }
      if (Object.keys(gear).length) out.gear = gear;
      continue;
    }
    const item = typeof id === 'string' ? shopItem(id) : undefined;
    if (item && item.slot === slot && slot !== 'avatar') out[slot as Exclude<keyof Cosmetics, 'gear'>] = item.id;
  }
  return out;
}

// ── Wallet API shapes ────────────────────────────────────────────────────────

export interface WalletInfo {
  balance: number;
  lifetimeEarned: number;
  earnedToday: number;
  dailyCap: number;
  loginStreak: number;
  /** Day number (1–7) whose reward can be claimed now, or null if today's is claimed. */
  claimableDay: number | null;
  owned: string[];
  equipped: Cosmetics;
  featuredGame: string;
  firstWinAvailable: boolean;
  /** Mastery points per game id. */
  mastery: Record<string, number>;
}

export interface LedgerEntry { id: string; delta: number; balanceAfter: number; reason: string; detail: string; at: string }

export type CoinReason = 'starting' | 'match' | 'first-win' | 'daily' | 'challenge' | 'achievement' | 'level-up' | 'purchase' | 'stake' | 'payout' | 'refund';

/** Per-match reward breakdown sent to each registered player after a game. */
export interface MatchReward {
  xp: number;
  coins: number;
  breakdown: { label: string; coins: number }[];
  balance: number;
  levelUp: number | null;
  capped: boolean;
  /** New mastery tier reached in this game, and the item it unlocked. */
  mastery?: { game: string; tier: string; item: string | null } | null;
  /** First time this game counted: its card joins the player's album. */
  newCard?: string | null;
}
