/**
 * Progression rules shared by server (authoritative) and client (display).
 * Rewards are purely cosmetic/progression based – nothing affects gameplay.
 */

/** Total XP needed to *reach* `level` (level 1 = 0 XP). Gentle quadratic curve. */
export const xpForLevel = (level: number) => Math.round(50 * (level - 1) * (level - 1) + 100 * (level - 1));

export function levelFromXp(xp: number): { level: number; into: number; needed: number } {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const base = xpForLevel(level);
  return { level, into: xp - base, needed: xpForLevel(level + 1) - base };
}

export const XP_REWARDS = { play: 20, win: 30, draw: 10, dailyChallenge: 75, firstGameOfDay: 25 } as const;

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  /** XP granted once on unlock. */
  xp: number;
  /** Coins granted once on unlock (registered players). */
  coins: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-victory', name: 'First Victory', description: 'Win your first match.', icon: '🏅', xp: 50, coins: 50 },
  { id: 'ten-games', name: '10 Games Played', description: 'Play 10 matches of anything.', icon: '🎒', xp: 75, coins: 75 },
  { id: 'recess-regular', name: 'Recess Regular', description: 'Play on 5 different days.', icon: '🔔', xp: 100, coins: 100 },
  { id: 'unbeatable', name: 'Unbeatable', description: 'Win 5 matches in a row.', icon: '🛡️', xp: 150, coins: 150 },
  { id: 'cricket-champion', name: 'Cricket Champion', description: 'Win 10 Hand Cricket matches.', icon: '🏏', xp: 150, coins: 150 },
  { id: 'six-machine', name: 'Six Machine', description: 'Hit 3 sixes in one Hand Cricket match.', icon: '💥', xp: 75, coins: 75 },
  { id: 'word-wizard', name: 'Word Wizard', description: 'Play a 10+ letter word in Word Chain.', icon: '🪄', xp: 100, coins: 100 },
  { id: 'original-thinker', name: 'Original Thinker', description: 'Score 10 unique answers in one game of Name Place Animal Thing.', icon: '💡', xp: 100, coins: 100 },
  { id: 'comeback-king', name: 'Comeback King', description: 'Win a match right after losing 3 in a row.', icon: '👑', xp: 100, coins: 100 },
  { id: 'box-boss', name: 'Box Boss', description: 'Claim 10+ boxes in one Dots and Boxes game.', icon: '📦', xp: 75, coins: 75 },
  { id: 'social-butterfly', name: 'Social Butterfly', description: 'Make 3 friends.', icon: '🦋', xp: 50, coins: 50 },
  { id: 'all-rounder', name: 'All-Rounder', description: 'Win at 5 different games.', icon: '🌟', xp: 200, coins: 200 },
  { id: 'speed-demon', name: 'Speed Demon', description: 'Type 80 WPM or faster in Type Racer or the Typing Test.', icon: '⌨️', xp: 120, coins: 150 },
  { id: 'wordle-genius', name: 'Wordle Genius', description: 'Solve a Wordle Race word in 2 guesses.', icon: '🟩', xp: 120, coins: 150 },
  { id: 'elephant-memory', name: 'Elephant Memory', description: 'Reach level 12 in Sequence Memory.', icon: '🐘', xp: 120, coins: 150 },
  { id: 'connect-master', name: 'Connect Master', description: 'Win 10 games of Connect 4.', icon: '🔴', xp: 150, coins: 150 },
  { id: 'ludo-king', name: 'Ludo King', description: 'Win 10 games of Ludo.', icon: '🎲', xp: 150, coins: 150 },
  { id: 'high-roller', name: 'High Roller', description: 'Win a match played for coins.', icon: '💰', xp: 75, coins: 50 },
  { id: 'collector', name: 'Collector', description: 'Own 5 items from the shop.', icon: '🛍️', xp: 100, coins: 100 },
  { id: 'bot-buster', name: 'Bot Buster', description: 'Beat a bot at 5 different games.', icon: '🔧', xp: 100, coins: 100 },
  { id: 'team-captain', name: 'Team Captain', description: 'Reach Captain mastery in any game.', icon: '🎖️', xp: 150, coins: 150 },
  { id: 'centurion', name: 'Centurion', description: 'Play 100 matches.', icon: '💯', xp: 300, coins: 300 },
];

export interface ChallengeDef {
  id: string;
  title: string;
  /** Metric counted by the server from finished matches. */
  metric: 'play' | 'win' | 'play-game' | 'win-game';
  gameId?: string;
  target: number;
  xp: number;
}

/** Pool the daily challenge rotation draws from (3 per day, deterministic by date). */
export const DAILY_CHALLENGE_POOL: ChallengeDef[] = [
  { id: 'play-3', title: 'Play 3 matches', metric: 'play', target: 3, xp: 75 },
  { id: 'win-2', title: 'Win 2 matches', metric: 'win', target: 2, xp: 100 },
  { id: 'cricket-1', title: 'Win a Hand Cricket match', metric: 'win-game', gameId: 'hand-cricket', target: 1, xp: 75 },
  { id: 'npat-2', title: 'Play 2 rounds of Name Place Animal Thing', metric: 'play-game', gameId: 'name-place-animal-thing', target: 2, xp: 75 },
  { id: 'ttt-win', title: 'Win at Tic Tac Toe', metric: 'win-game', gameId: 'tic-tac-toe', target: 1, xp: 50 },
  { id: 'dots-2', title: 'Play 2 games of Dots and Boxes', metric: 'play-game', gameId: 'dots-and-boxes', target: 2, xp: 60 },
  { id: 'sos-win', title: 'Win an SOS game', metric: 'win-game', gameId: 'sos', target: 1, xp: 60 },
  { id: 'rps-3', title: 'Play 3 Rock Paper Scissors matches', metric: 'play-game', gameId: 'rock-paper-scissors', target: 3, xp: 50 },
  { id: 'charades-1', title: 'Play a round of Dumb Charades', metric: 'play-game', gameId: 'dumb-charades', target: 1, xp: 75 },
  { id: 'chain-win', title: 'Survive a Word Chain', metric: 'win-game', gameId: 'word-chain', target: 1, xp: 75 },
  { id: 'ludo-1', title: 'Play a game of Ludo', metric: 'play-game', gameId: 'ludo', target: 1, xp: 75 },
  { id: 'c4-win', title: 'Win at Connect 4', metric: 'win-game', gameId: 'connect-four', target: 1, xp: 60 },
  { id: 'race-2', title: 'Run 2 Type Racer races', metric: 'play-game', gameId: 'type-racer', target: 2, xp: 60 },
  { id: 'wordle-1', title: 'Play a Wordle Race', metric: 'play-game', gameId: 'wordle-race', target: 1, xp: 60 },
  { id: 'skribbl-1', title: 'Play a game of Skribbl', metric: 'play-game', gameId: 'guess-the-drawing', target: 1, xp: 75 },
  { id: 'carrom-1', title: 'Play a game of Carrom', metric: 'play-game', gameId: 'carrom', target: 1, xp: 75 },
  { id: 'play-5', title: 'Play 5 matches', metric: 'play', target: 5, xp: 100 },
  { id: 'snake-1', title: 'Climb to 100 in Snake and Ladder', metric: 'win-game', gameId: 'snake-and-ladder', target: 1, xp: 60 },
];

/** Deterministic daily picks so every player sees the same challenges (UTC day). */
export function dailyChallengesFor(dateKey: string): ChallengeDef[] {
  let h = 2166136261;
  for (const ch of dateKey) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const pool = DAILY_CHALLENGE_POOL.slice();
  const out: ChallengeDef[] = [];
  while (out.length < 3 && pool.length) {
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
    out.push(pool.splice(h % pool.length, 1)[0]!);
  }
  return out;
}

export const utcDateKey = (d = new Date()) => d.toISOString().slice(0, 10);

/** Monday-based ISO week key, e.g. "2026-W50". */
export function isoWeekKey(d = new Date()): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Avatar set (doodle-style emoji on coloured paper chips). */
export const AVATARS = [
  'fox', 'owl', 'cat', 'dog', 'panda', 'tiger', 'frog', 'monkey', 'penguin', 'koala', 'lion', 'unicorn', 'octopus', 'robot', 'alien', 'ghost',
] as const;
export type AvatarId = (typeof AVATARS)[number];
export const AVATAR_EMOJI: Record<AvatarId, string> = {
  fox: '🦊', owl: '🦉', cat: '🐱', dog: '🐶', panda: '🐼', tiger: '🐯', frog: '🐸', monkey: '🐵', penguin: '🐧', koala: '🐨', lion: '🦁',
  unicorn: '🦄', octopus: '🐙', robot: '🤖', alien: '👾', ghost: '👻',
};

// ── Mastery ──────────────────────────────────────────────────────────────────
/** Every game has its own ladder. You climb by playing it, a little faster by winning. */
export const MASTERY_TIERS = [
  { name: 'New kid', at: 0 },
  { name: 'Regular', at: 30 },
  { name: 'Captain', at: 100 },
  { name: 'Champion', at: 260 },
  { name: 'Legend', at: 600 },
] as const;
/** Reaching this tier (Captain) unlocks the game's mastery item, which can't be bought. */
export const MASTERY_REWARD_TIER = 2;
export const MASTERY_POINTS = { win: 10, draw: 6, loss: 5, botWin: 6, botPlay: 3 } as const;
export function masteryFor(points: number) {
  let tier = 0;
  while (tier + 1 < MASTERY_TIERS.length && points >= MASTERY_TIERS[tier + 1]!.at) tier++;
  const next = MASTERY_TIERS[tier + 1];
  return { tier, name: MASTERY_TIERS[tier]!.name, points, next: next ? { name: next.name, at: next.at } : null, into: next ? (points - MASTERY_TIERS[tier]!.at) / (next.at - MASTERY_TIERS[tier]!.at) : 1 };
}

export const usernameSchemaRule = /^[a-zA-Z0-9_]{3,20}$/;

import { shopItem } from './economy.js';

/** Emoji for any avatar id: the free set, or a premium avatar from the shop. */
export const avatarEmoji = (id: string): string => (AVATAR_EMOJI as Record<string, string>)[id] ?? shopItem(id)?.look ?? '🙂';
export const isFreeAvatar = (id: string): id is AvatarId => (AVATARS as readonly string[]).includes(id);
