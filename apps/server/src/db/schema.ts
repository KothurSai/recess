import { sql } from 'drizzle-orm';
import {
  boolean,
  customType,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({ dataType: () => 'bytea', fromDriver: (v) => Buffer.from(v) });
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

/** What makes two names "the same": letters and digits only, lower case. */
export const nameKeySql = (col: unknown) => sql`lower(regexp_replace(${col}, '[[:space:]_.''-]+', '', 'g'))`;

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    username: text('username').notNull(),
    email: text('email'),
    passwordHash: text('password_hash'),
    googleId: text('google_id'),
    isGuest: boolean('is_guest').notNull().default(false),
    displayName: text('display_name').notNull(),
    avatar: text('avatar').notNull().default('fox'),
    createdAt: createdAt(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    role: text('role', { enum: ['player', 'moderator', 'admin'] }).notNull().default('player'),
    /** Two-step sign-in secret, encrypted with ENCRYPTION_KEY. Active once totpEnabledAt is set. */
    totpSecret: text('totp_secret'),
    totpEnabledAt: timestamp('totp_enabled_at', { withTimezone: true }),
    /** Last accepted 30-second step, so a code works once. */
    totpLastStep: integer('totp_last_step').notNull().default(0),
    suspendedUntil: timestamp('suspended_until', { withTimezone: true }),
    suspendReason: text('suspend_reason'),
    mutedUntil: timestamp('muted_until', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('users_username_lower_idx').on(sql`lower(${t.username})`),
    // The name people see in games is unique too, ignoring case, spaces and punctuation.
    uniqueIndex('users_display_name_key_idx').on(nameKeySql(t.displayName)),
    uniqueIndex('users_email_lower_idx').on(sql`lower(${t.email})`),
    uniqueIndex('users_google_id_idx').on(t.googleId),
    index('users_guest_seen_idx').on(t.isGuest, t.lastSeenAt),
  ],
);

export const userProfiles = pgTable('user_profiles', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  bio: text('bio').notNull().default(''),
  xp: integer('xp').notNull().default(0),
  level: integer('level').notNull().default(1),
  gamesPlayed: integer('games_played').notNull().default(0),
  wins: integer('wins').notNull().default(0),
  losses: integer('losses').notNull().default(0),
  draws: integer('draws').notNull().default(0),
  winStreak: integer('win_streak').notNull().default(0),
  bestWinStreak: integer('best_win_streak').notNull().default(0),
  lossStreak: integer('loss_streak').notNull().default(0),
  lastPlayedDay: text('last_played_day'),
  daysPlayed: integer('days_played').notNull().default(0),
}, (t) => [index('user_profiles_xp_idx').on(t.xp)]);

export const userSettings = pgTable('user_settings', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  theme: text('theme').notNull().default('system'),
  sound: boolean('sound').notNull().default(true),
  allowFriendRequests: boolean('allow_friend_requests').notNull().default(true),
  showOnline: boolean('show_online').notNull().default(true),
});

export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 of the session token – raw tokens are never stored. */
    id: text('id').primaryKey(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    userAgent: text('user_agent'),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('sessions_user_idx').on(t.userId), index('sessions_expires_idx').on(t.expiresAt)],
);

export const passwordResets = pgTable('password_resets', {
  tokenHash: text('token_hash').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index('password_resets_user_idx').on(t.userId)]);

/** Undirected friendship stored once with user_a < user_b. */
export const friendships = pgTable(
  'friendships',
  {
    userA: uuid('user_a').notNull().references(() => users.id, { onDelete: 'cascade' }),
    userB: uuid('user_b').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userA, t.userB] }), index('friendships_b_idx').on(t.userB), check('friendships_order', sql`${t.userA} < ${t.userB}`)],
);

export const friendRequests = pgTable(
  'friend_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    fromId: uuid('from_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    toId: uuid('to_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    status: text('status', { enum: ['pending', 'accepted', 'declined'] }).notNull().default('pending'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('friend_requests_pending_idx').on(t.fromId, t.toId).where(sql`${t.status} = 'pending'`),
    index('friend_requests_to_idx').on(t.toId, t.status),
  ],
);

export const blocks = pgTable(
  'blocks',
  {
    blockerId: uuid('blocker_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    blockedId: uuid('blocked_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] }), index('blocks_blocked_idx').on(t.blockedId)],
);

export const reports = pgTable(
  'reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    reporterId: uuid('reporter_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    reportedId: uuid('reported_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    reason: text('reason', { enum: ['cheating', 'abuse', 'spam', 'inappropriate-name', 'other'] }).notNull(),
    details: text('details').notNull().default(''),
    roomCode: text('room_code'),
    status: text('status', { enum: ['open', 'reviewed', 'dismissed'] }).notNull().default('open'),
    /** The reported player's last lines in that room, copied when the report was sent. */
    evidence: jsonb('evidence').$type<string[]>().notNull().default([]),
    handledBy: uuid('handled_by').references(() => users.id, { onDelete: 'set null' }),
    handledAt: timestamp('handled_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('reports_status_idx').on(t.status, t.createdAt), index('reports_reported_idx').on(t.reportedId), index('reports_reporter_idx').on(t.reporterId)],
);

/** Problems players told us about. Kept without the account if it's deleted. */
export const bugReports = pgTable(
  'bug_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    message: text('message').notNull(),
    /** Page, game and browser, to help reproduce it. */
    context: jsonb('context').$type<Record<string, string>>().notNull().default({}),
    status: text('status', { enum: ['open', 'done'] }).notNull().default('open'),
    createdAt: createdAt(),
  },
  (t) => [index('bug_reports_status_idx').on(t.status, t.createdAt), index('bug_reports_user_idx').on(t.userId)],
);

/** Catalog mirror of the game registry (seeded) so matches have a FK target. */
export const games = pgTable('games', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  available: boolean('available').notNull().default(true),
});

/** Audit record of rooms. Live room membership and state are ephemeral (memory/Redis). */
export const gameRooms = pgTable(
  'game_rooms',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull(),
    gameId: text('game_id').notNull().references(() => games.id),
    hostId: uuid('host_id').references(() => users.id, { onDelete: 'set null' }),
    isPrivate: boolean('is_private').notNull().default(true),
    createdAt: createdAt(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (t) => [index('game_rooms_code_idx').on(t.code), index('game_rooms_host_idx').on(t.hostId)],
);

export const matches = pgTable(
  'matches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    gameId: text('game_id').notNull().references(() => games.id),
    roomCode: text('room_code').notNull(),
    config: jsonb('config').notNull().default({}),
    summary: text('summary').notNull(),
    isDraw: boolean('is_draw').notNull().default(false),
    playerCount: integer('player_count').notNull(),
    /** Names of any bots at the table. */
    bots: jsonb('bots').$type<string[]>().notNull().default([]),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('matches_game_ended_idx').on(t.gameId, t.endedAt)],
);

export const matchPlayers = pgTable(
  'match_players',
  {
    matchId: uuid('match_id').notNull().references(() => matches.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    result: text('result', { enum: ['win', 'loss', 'draw'] }).notNull(),
    score: integer('score').notNull().default(0),
    xpGained: integer('xp_gained').notNull().default(0),
    stats: jsonb('stats').notNull().default({}),
    displayName: text('display_name').notNull(),
  },
  (t) => [primaryKey({ columns: [t.matchId, t.userId] }), index('match_players_user_idx').on(t.userId)],
);

export const gameStatistics = pgTable(
  'game_statistics',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    gameId: text('game_id').notNull().references(() => games.id),
    played: integer('played').notNull().default(0),
    wins: integer('wins').notNull().default(0),
    losses: integer('losses').notNull().default(0),
    draws: integer('draws').notNull().default(0),
    bestScore: integer('best_score').notNull().default(0),
    winStreak: integer('win_streak').notNull().default(0),
    bestWinStreak: integer('best_win_streak').notNull().default(0),
    /** Games against bots are counted apart: they never touch wins, losses or leaderboards. */
    botPlayed: integer('bot_played').notNull().default(0),
    botWins: integer('bot_wins').notNull().default(0),
    mastery: integer('mastery').notNull().default(0),
    lastPlayedAt: timestamp('last_played_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.gameId] }), index('game_statistics_game_wins_idx').on(t.gameId, t.wins)],
);

export const achievements = pgTable('achievements', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  icon: text('icon').notNull(),
  xp: integer('xp').notNull(),
});

export const userAchievements = pgTable(
  'user_achievements',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    achievementId: text('achievement_id').notNull().references(() => achievements.id),
    unlockedAt: timestamp('unlocked_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.achievementId] })],
);

/** Hidden bot strength per player and game. Internal: never returned by any endpoint. */
export const botSkills = pgTable(
  'bot_skills',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    gameId: text('game_id').notNull().references(() => games.id),
    skill: real('skill').notNull(),
    /** Consecutive wins (positive) or losses (negative) against bots. */
    run: integer('run').notNull().default(0),
    played: integer('played').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.gameId] })],
);

/**
 * Period leaderboards. period = 'W:2026-W50' (weekly) or 'S:2026-Q4' (season).
 * gameId = 'all' for the cross-game board.
 */
export const leaderboardEntries = pgTable(
  'leaderboard_entries',
  {
    period: text('period').notNull(),
    gameId: text('game_id').notNull(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    points: integer('points').notNull().default(0),
    wins: integer('wins').notNull().default(0),
    played: integer('played').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.period, t.gameId, t.userId] }), index('leaderboard_rank_idx').on(t.period, t.gameId, t.points), index('leaderboard_user_idx').on(t.userId)],
);

export const dailyChallengeProgress = pgTable(
  'daily_challenge_progress',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    dateKey: text('date_key').notNull(),
    challengeId: text('challenge_id').notNull(),
    progress: integer('progress').notNull().default(0),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.dateKey, t.challengeId] })],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull().default(''),
    data: jsonb('data').notNull().default({}),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.createdAt)],
);

// ── Coin economy ─────────────────────────────────────────────────────────────

/** One wallet per registered user, created on first use. Balance can never go negative. */
export const wallets = pgTable(
  'wallets',
  {
    userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
    balance: integer('balance').notNull().default(0),
    lifetimeEarned: integer('lifetime_earned').notNull().default(0),
    /** UTC day that `earnedToday` refers to. */
    dayKey: text('day_key').notNull().default(''),
    earnedToday: integer('earned_today').notNull().default(0),
    loginStreak: integer('login_streak').notNull().default(0),
    lastClaimDay: text('last_claim_day'),
    firstWinDay: text('first_win_day'),
    equipped: jsonb('equipped').notNull().default({}),
    /** Crunches towards the next chakri packet, and packets not opened yet. Everyone starts with one, and the next half full. */
    crunches: integer('crunches').notNull().default(2),
    packets: integer('packets').notNull().default(1),
    /** The last missed day a sick note covered. */
    sickDay: text('sick_day'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check('wallets_balance_nonneg', sql`${t.balance} >= 0`), index('wallets_lifetime_idx').on(t.lifetimeEarned)],
);

/** Append-only record of every coin movement. `ref` makes one-off credits idempotent. */
export const coinLedger = pgTable(
  'coin_ledger',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    delta: integer('delta').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    reason: text('reason').notNull(),
    detail: text('detail').notNull().default(''),
    ref: text('ref'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('coin_ledger_user_idx').on(t.userId, t.createdAt), uniqueIndex('coin_ledger_ref_uq').on(t.userId, t.reason, t.ref)],
);

export const inventory = pgTable(
  'inventory',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    itemId: text('item_id').notNull(),
    acquiredAt: timestamp('acquired_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.itemId] })],
);

/** Coins held in escrow for a staked match: held → paid (to winners) or refunded. */
export const stakes = pgTable(
  'stakes',
  {
    roundKey: text('round_key').notNull(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    roomCode: text('room_code').notNull(),
    gameId: text('game_id').notNull(),
    amount: integer('amount').notNull(),
    status: text('status', { enum: ['held', 'paid', 'refunded'] }).notNull().default('held'),
    payout: integer('payout').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    settledAt: timestamp('settled_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.roundKey, t.userId] }), index('stakes_status_idx').on(t.status, t.createdAt), index('stakes_user_idx').on(t.userId)],
);

export const recoveryCodes = pgTable(
  'recovery_codes',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    codeHash: text('code_hash').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.codeHash] })],
);

export const MOD_ACTIONS = ['warn', 'mute', 'unmute', 'suspend', 'ban', 'lift', 'rename', 'clear-bio', 'role'] as const;
/** Everything staff (or the system) did to an account. Rows are only ever added. */
export const moderationActions = pgTable(
  'moderation_actions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    targetId: uuid('target_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    /** null = automatic (mutes only; automation never suspends anyone). */
    moderatorId: uuid('moderator_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action', { enum: MOD_ACTIONS }).notNull(),
    reason: text('reason').notNull(),
    until: timestamp('until', { withTimezone: true }),
    reportId: uuid('report_id').references(() => reports.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('moderation_actions_target_idx').on(t.targetId, t.createdAt), index('moderation_actions_created_idx').on(t.createdAt)],
);

export const appeals = pgTable(
  'appeals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    message: text('message').notNull(),
    status: text('status', { enum: ['open', 'accepted', 'rejected'] }).notNull().default('open'),
    response: text('response'),
    handledBy: uuid('handled_by').references(() => users.id, { onDelete: 'set null' }),
    handledAt: timestamp('handled_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('appeals_one_open_idx').on(t.userId).where(sql`${t.status} = 'open'`)],
);

/** Things a person should look at. A flag never punishes anyone by itself. */
export const riskFlags = pgTable(
  'risk_flags',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['coin-funnel', 'match-farming', 'ledger-mismatch', 'chat-spam'] }).notNull(),
    detail: text('detail').notNull(),
    day: text('day').notNull(),
    status: text('status', { enum: ['open', 'closed'] }).notNull().default('open'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('risk_flags_day_idx').on(t.userId, t.kind, t.day), index('risk_flags_status_idx').on(t.status, t.createdAt)],
);

/** Finished games as a gzip of spectator views, one per move. Kept for REPLAY_DAYS. */
export const matchReplays = pgTable(
  'match_replays',
  {
    matchId: uuid('match_id').primaryKey().references(() => matches.id, { onDelete: 'cascade' }),
    data: bytea('data').notNull(),
    frames: integer('frames').notNull(),
    shareToken: text('share_token'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('match_replays_share_idx').on(t.shareToken), index('match_replays_created_idx').on(t.createdAt)],
);
