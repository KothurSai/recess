-- Guests rank from now on. Count the games they have already played, by the same rules as progression.ts:
-- 20 XP a game (+30 win, +10 draw, +25 for the first game of a day), half for solo runs and games against bots;
-- weekly and season points only for games with other people.
CREATE TEMP TABLE guest_games ON COMMIT DROP AS
SELECT t.*, row_number() OVER (PARTITION BY user_id, day ORDER BY ended_at, match_id) = 1 AS first_of_day
FROM (
  SELECT mp.user_id, mp.match_id, m.game_id, mp.result, mp.score, m.ended_at,
    to_char(m.ended_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
    jsonb_array_length(m.bots) > 0 AND m.player_count - jsonb_array_length(m.bots) = 1 AS vs_bots,
    jsonb_array_length(m.bots) = 0 AND m.player_count = 1 AS solo
  FROM match_players mp
  JOIN matches m ON m.id = mp.match_id
  JOIN users u ON u.id = mp.user_id AND u.is_guest
  JOIN user_profiles p ON p.user_id = u.id AND p.games_played = 0
) t;
--> statement-breakpoint
UPDATE user_profiles p SET
  xp = p.xp + g.xp, games_played = g.played, wins = g.wins, losses = g.losses, draws = g.draws, days_played = g.days, last_played_day = g.last_day
FROM (
  SELECT user_id,
    sum(CASE
      WHEN solo THEN 10 + CASE WHEN first_of_day THEN 25 ELSE 0 END
      ELSE round((20 + CASE result WHEN 'win' THEN 30 WHEN 'draw' THEN 10 ELSE 0 END + CASE WHEN first_of_day THEN 25 ELSE 0 END) * CASE WHEN vs_bots THEN 0.5 ELSE 1 END)
    END)::int AS xp,
    count(*)::int AS played, count(DISTINCT day)::int AS days, max(day) AS last_day,
    count(*) FILTER (WHERE result = 'win' AND NOT vs_bots AND NOT solo)::int AS wins,
    count(*) FILTER (WHERE result = 'loss' AND NOT vs_bots AND NOT solo)::int AS losses,
    count(*) FILTER (WHERE result = 'draw' AND NOT vs_bots AND NOT solo)::int AS draws
  FROM guest_games GROUP BY user_id
) g WHERE g.user_id = p.user_id;
--> statement-breakpoint
INSERT INTO game_statistics (user_id, game_id, played, wins, losses, draws, bot_played, bot_wins, best_score, last_played_at)
SELECT user_id, game_id,
  count(*) FILTER (WHERE NOT vs_bots), count(*) FILTER (WHERE result = 'win' AND NOT vs_bots AND NOT solo),
  count(*) FILTER (WHERE result = 'loss' AND NOT vs_bots AND NOT solo), count(*) FILTER (WHERE result = 'draw' AND NOT vs_bots AND NOT solo),
  count(*) FILTER (WHERE vs_bots), count(*) FILTER (WHERE vs_bots AND result = 'win'), greatest(0, max(score)), max(ended_at)
FROM guest_games GROUP BY user_id, game_id
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO leaderboard_entries (period, game_id, user_id, points, wins, played)
SELECT per.period, b.game_id, g.user_id, sum(CASE g.result WHEN 'win' THEN 3 WHEN 'draw' THEN 1 ELSE 0 END), count(*) FILTER (WHERE g.result = 'win'), count(*)
FROM guest_games g
CROSS JOIN LATERAL (VALUES ('W:' || to_char(g.ended_at AT TIME ZONE 'UTC', 'IYYY-"W"IW')), ('S:' || to_char(g.ended_at AT TIME ZONE 'UTC', 'YYYY-"Q"Q'))) per(period)
CROSS JOIN LATERAL (VALUES ('all'), (g.game_id)) b(game_id)
WHERE NOT g.vs_bots AND NOT g.solo
GROUP BY per.period, b.game_id, g.user_id
ON CONFLICT DO NOTHING;
