-- 0008 counted guests' earlier games but not their winning streaks. Work them out from the saved games, by the
-- same rules as progression.ts: practice runs and games against bots neither add to a streak nor end one.
-- A streak only ever goes up here, so running it twice changes nothing.
CREATE TEMP TABLE ranked_games ON COMMIT DROP AS
SELECT mp.user_id, m.game_id, mp.result, m.ended_at, m.id AS match_id
FROM match_players mp
JOIN matches m ON m.id = mp.match_id
WHERE NOT (jsonb_array_length(m.bots) > 0 AND m.player_count - jsonb_array_length(m.bots) = 1)
  AND NOT (jsonb_array_length(m.bots) = 0 AND m.player_count = 1);
--> statement-breakpoint
WITH g AS (
  SELECT user_id, result, count(*) FILTER (WHERE result <> 'win') OVER (PARTITION BY user_id ORDER BY ended_at, match_id) AS run FROM ranked_games
), runs AS (
  SELECT user_id, run, count(*) FILTER (WHERE result = 'win')::int AS n FROM g GROUP BY user_id, run
), s AS (
  SELECT DISTINCT ON (user_id) user_id, n AS now, max(n) OVER (PARTITION BY user_id) AS best FROM runs ORDER BY user_id, run DESC
)
UPDATE user_profiles p SET win_streak = greatest(p.win_streak, s.now), best_win_streak = greatest(p.best_win_streak, s.best) FROM s WHERE s.user_id = p.user_id;
--> statement-breakpoint
WITH g AS (
  SELECT user_id, game_id, result, count(*) FILTER (WHERE result <> 'win') OVER (PARTITION BY user_id, game_id ORDER BY ended_at, match_id) AS run FROM ranked_games
), runs AS (
  SELECT user_id, game_id, run, count(*) FILTER (WHERE result = 'win')::int AS n FROM g GROUP BY user_id, game_id, run
), s AS (
  SELECT DISTINCT ON (user_id, game_id) user_id, game_id, n AS now, max(n) OVER (PARTITION BY user_id, game_id) AS best FROM runs ORDER BY user_id, game_id, run DESC
)
UPDATE game_statistics p SET win_streak = greatest(p.win_streak, s.now), best_win_streak = greatest(p.best_win_streak, s.best) FROM s WHERE s.user_id = p.user_id AND s.game_id = p.game_id;
