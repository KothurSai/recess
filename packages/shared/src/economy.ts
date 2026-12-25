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

/** Miss a day and a sick note covers it by itself, at most once in this many days. Streaks should survive a cold. */
export const SICK_NOTE_EVERY = 7;
const dayNo = (key: string) => Math.floor(Date.parse(`${key}T00:00:00Z`) / 86_400_000);
/**
 * The attendance streak as it stands today. `note` is true when it's only alive because a sick note
 * will cover yesterday.
 */
export function streakToday(streak: number, lastClaimDay: string | null, sickDay: string | null, today: string): { streak: number; note: boolean } {
  if (!lastClaimDay) return { streak: 0, note: false };
  const gap = dayNo(today) - dayNo(lastClaimDay);
  if (gap <= 1) return { streak, note: false };
  const rested = !sickDay || dayNo(today) - 1 - dayNo(sickDay) >= SICK_NOTE_EVERY;
  return gap === 2 && streak > 0 && rested ? { streak, note: true } : { streak: 0, note: false };
}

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
/** Most coins one player can win from strangers (public rooms) in a day; stops a second account feeding the first. */
export const PUBLIC_WIN_CAP = 500;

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

export type ItemSlot = 'avatar' | 'table' | 'effect' | 'plate' | 'sound' | 'frame' | 'nameColour' | 'dice' | 'cardBack' | 'celebration' | 'gear';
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
  table: 'Tables',
  effect: 'Move effects',
  plate: 'Name plates',
  sound: 'Sound packs',
  frame: 'Avatar frames',
  nameColour: 'Name colours',
  dice: 'Dice',
  cardBack: 'Card backs',
  celebration: 'Finishers',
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
  // Premium avatars (the free set stays free). `look` is the drawing's key.
  { id: 'avatar-dino', slot: 'avatar', name: 'Dino Eraser', price: 150, rarity: 'common', look: 'dino', description: 'Smells of strawberry. Never erased a thing.' },
  { id: 'avatar-peacock', slot: 'avatar', name: 'Peacock Bookmark', price: 150, rarity: 'common', look: 'peacock', description: 'Pressed in a science book since Class 4' },
  { id: 'avatar-elephant', slot: 'avatar', name: 'Haathi', price: 150, rarity: 'common', look: 'elephant', description: 'Remembers every card you flipped' },
  { id: 'avatar-ninja', slot: 'avatar', name: 'Back-bench Ninja', price: 250, rarity: 'rare', look: 'ninja', description: 'Eats lunch in second period, unseen' },
  { id: 'avatar-wizard', slot: 'avatar', name: 'Spell Bee Wizard', price: 250, rarity: 'rare', look: 'wizard', description: 'Got “rhythm” right first time' },
  { id: 'avatar-astronaut', slot: 'avatar', name: 'Cosmonaut Pawn', price: 250, rarity: 'rare', look: 'astronaut', description: 'Rolled a six and kept going' },
  { id: 'avatar-dragon', slot: 'avatar', name: 'Dragon Kite', price: 300, rarity: 'epic', look: 'dragon', description: 'Bo kata! Cuts every string in the sky' },
  { id: 'avatar-tiger', slot: 'avatar', name: 'Kabaddi Tiger', price: 350, rarity: 'epic', look: 'tiger', description: 'One breath. Seven defenders. No problem.' },
  { id: 'avatar-rocket', slot: 'avatar', name: 'Diwali Rocket', price: 450, rarity: 'epic', look: 'rocket', description: 'The fuse is lit. It moves.' },
  { id: 'avatar-cobra', slot: 'avatar', name: 'Cobra on 98', price: 650, rarity: 'legendary', look: 'cobra', description: 'The one that waits two squares from home. It moves.' },
  { id: 'avatar-phoenix', slot: 'avatar', name: 'Firebird', price: 600, rarity: 'legendary', look: 'phoenix', description: 'Lost three in a row. Came back. It moves.' },
  { id: 'avatar-disco', slot: 'avatar', name: 'Annual Day Disco', price: 800, rarity: 'legendary', look: 'disco', description: 'Main character of the school function. It moves.' },
  // Tables: the whole game area changes, in every game you play.
  { id: 'table-blackboard', slot: 'table', name: 'Blackboard', price: 180, rarity: 'common', look: 'blackboard', description: 'Chalk on slate, wooden frame' },
  { id: 'table-carrom', slot: 'table', name: 'Carrom Wood', price: 260, rarity: 'rare', look: 'carrom', description: 'Polished ply and a dusting of powder' },
  { id: 'table-sky', slot: 'table', name: 'Kite Sky', price: 260, rarity: 'rare', look: 'sky', description: 'Rooftop, January, wind from the west' },
  { id: 'table-blueprint', slot: 'table', name: 'Geometry Box', price: 320, rarity: 'rare', look: 'blueprint', description: 'White lines on drafting blue' },
  { id: 'table-rangoli', slot: 'table', name: 'Rangoli', price: 480, rarity: 'epic', look: 'rangoli', description: 'Diwali colours round every board' },
  { id: 'table-comic', slot: 'table', name: 'Comic Book', price: 480, rarity: 'epic', look: 'comic', description: 'Dots, bold ink, BAM' },
  { id: 'table-stadium', slot: 'table', name: 'Night Match', price: 750, rarity: 'legendary', look: 'stadium', description: 'Floodlights on, stands full' },
  { id: 'table-arcade', slot: 'table', name: 'Video Game Parlour', price: 900, rarity: 'legendary', look: 'arcade', description: 'Five rupees, one more life' },
  // Move effects: play on the board each time you make a move, for the whole room.
  { id: 'effect-chalk', slot: 'effect', name: 'Chalk puff', price: 90, rarity: 'common', look: 'chalk', description: 'Clap the duster on every move' },
  { id: 'effect-ink', slot: 'effect', name: 'Ink splat', price: 120, rarity: 'common', look: 'ink', description: 'Fountain pen, flicked' },
  { id: 'effect-marigold', slot: 'effect', name: 'Marigolds', price: 220, rarity: 'rare', look: 'marigold', description: 'Petals wherever you play' },
  { id: 'effect-sparkler', slot: 'effect', name: 'Sparkler', price: 280, rarity: 'rare', look: 'sparkler', description: 'Phuljhadi in your fingertips' },
  { id: 'effect-pow', slot: 'effect', name: 'POW!', price: 420, rarity: 'epic', look: 'pow', description: 'Every move lands like a comic punch' },
  { id: 'effect-thunder', slot: 'effect', name: 'Thunder', price: 700, rarity: 'legendary', look: 'thunder', description: 'The board shakes when you move' },
  // Name plates: behind your name at every table, in the lobby and in the versus intro.
  { id: 'plate-notebook', slot: 'plate', name: 'Notebook label', price: 80, rarity: 'common', look: 'notebook', description: 'Name, Class, Section, Roll No.' },
  { id: 'plate-pitch', slot: 'plate', name: 'Cricket pitch', price: 180, rarity: 'rare', look: 'pitch', description: 'Mown stripes and a crease' },
  { id: 'plate-truck', slot: 'plate', name: 'Truck art', price: 320, rarity: 'epic', look: 'truck', description: 'Horn OK please' },
  { id: 'plate-film', slot: 'plate', name: 'Film poster', price: 380, rarity: 'epic', look: 'film', description: 'Your name above the title' },
  { id: 'plate-gold', slot: 'plate', name: 'Trophy plate', price: 850, rarity: 'legendary', look: 'gold', description: 'Engraved brass. It shines.' },
  // Sound packs: what your moves, turns and wins sound like on your device.
  { id: 'sound-wood', slot: 'sound', name: 'Carrom club', price: 120, rarity: 'common', look: 'wood', description: 'Knocks, clicks and a felt thud' },
  { id: 'sound-tabla', slot: 'sound', name: 'Tabla', price: 260, rarity: 'rare', look: 'tabla', description: 'Every move is a bol' },
  { id: 'sound-arcade', slot: 'sound', name: 'Eight-bit', price: 260, rarity: 'rare', look: 'arcade', description: 'Cartridge games on a Sunday' },
  { id: 'sound-musicbox', slot: 'sound', name: 'Music box', price: 400, rarity: 'epic', look: 'musicbox', description: 'Tiny bells, wound by hand' },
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
  // Finishers: played on top of the game's own celebration when you win, for the winners and anyone watching.
  { id: 'celebrate-confetti', slot: 'celebration', name: 'Confetti', price: 120, rarity: 'common', look: 'confetti', description: 'Paper everywhere. Someone has to sweep.' },
  { id: 'celebrate-chalk', slot: 'celebration', name: 'Chalk dust', price: 150, rarity: 'common', look: 'chalk', description: 'Your name on the board, in a cloud' },
  { id: 'celebrate-emoji', slot: 'celebration', name: 'Sweet rain', price: 200, rarity: 'rare', look: 'emoji', description: 'It’s someone’s birthday somewhere' },
  { id: 'celebrate-fireworks', slot: 'celebration', name: 'Fireworks', price: 350, rarity: 'epic', look: 'fireworks', description: 'The whole street comes out to look' },
  { id: 'celebrate-crown', slot: 'celebration', name: 'Crowned', price: 700, rarity: 'legendary', look: 'crown', description: 'It drops from the sky and fits' },
  // Three items for every game, applied on that game's board.
  ...GEAR,
  // A medallion of the game for its champions. Earned, never sold.
  ...Object.keys(GEAR_RAW).map((game): ShopItem => ({ id: `avatar-champ-${game}`, slot: 'avatar', name: 'Champion', price: 0, rarity: 'legendary', look: `champ-${game}`, game, mastery: true })),
];

/** Avatars earned at Champion. */
export const championAvatar = (game: string) => shopItem(`avatar-champ-${game}`);

// ── Daily picks ──────────────────────────────────────────────────────────────

/** Four items are a quarter off each UTC day, the same four for everyone. */
export const DEAL = { count: 4, off: 0.25 } as const;
export function dealsFor(dateKey: string): string[] {
  let h = 2166136261;
  for (const ch of `deal:${dateKey}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const next = () => (h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0);
  const forSale = SHOP_ITEMS.filter((i) => !i.mastery);
  // One piece of game gear and three from different shelves, so the picks never look the same.
  const out = [forSale.filter((i) => i.slot === 'gear')[next() % forSale.filter((i) => i.slot === 'gear').length]!];
  while (out.length < DEAL.count) {
    const pool = forSale.filter((i) => i.slot !== 'gear' && !out.some((o) => o.slot === i.slot));
    out.push(pool[next() % pool.length]!);
  }
  return out.map((i) => i.id);
}
/** What an item costs today, rounded to 5 coins. */
export const priceToday = (item: ShopItem, deals: readonly string[]) => (deals.includes(item.id) ? Math.round((item.price * (1 - DEAL.off)) / 5) * 5 : item.price);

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
  /** Item ids that cost less today. */
  deals: string[];
  /** Crunches towards the next packet, and packets waiting to be opened. */
  crunches: number;
  packets: number;
  /** A sick note is ready to cover a missed day / covered yesterday. */
  sickNote: 'ready' | 'used' | 'covering';
}

/** What was in a packet. */
export interface PacketResult { chakri: string | null; coins: number; setComplete: boolean; achievements: string[]; wallet: WalletInfo }

export interface LedgerEntry { id: string; delta: number; balanceAfter: number; reason: string; detail: string; at: string }

export type CoinReason = 'starting' | 'match' | 'first-win' | 'daily' | 'challenge' | 'achievement' | 'level-up' | 'purchase' | 'stake' | 'payout' | 'refund' | 'chakri';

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
  /** Crunches this match added, how full the packet is now, and packets waiting. */
  packet?: { gained: number; crunches: number; packets: number } | null;
  /** Wins in a row, this one included. */
  streak?: number;
}
