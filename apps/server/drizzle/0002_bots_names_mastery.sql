CREATE TABLE "bot_skills" (
	"user_id" uuid NOT NULL,
	"game_id" text NOT NULL,
	"skill" real NOT NULL,
	"run" integer DEFAULT 0 NOT NULL,
	"played" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "bot_skills_user_id_game_id_pk" PRIMARY KEY("user_id","game_id")
);
--> statement-breakpoint
ALTER TABLE "game_statistics" ADD COLUMN "bot_played" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "game_statistics" ADD COLUMN "bot_wins" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "game_statistics" ADD COLUMN "mastery" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "bots" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "bot_skills" ADD CONSTRAINT "bot_skills_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bot_skills" ADD CONSTRAINT "bot_skills_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Names shown in games become unique. Where people share one, the oldest registered account keeps
-- it and the others get a short suffix (they can pick a new name in Settings).
UPDATE "users" u SET "display_name" = rtrim(left(u."display_name", 17)) || ' ' || upper(substr(replace(u."id"::text, '-', ''), 1, 6))
FROM (
	SELECT "id", row_number() OVER (PARTITION BY lower(regexp_replace("display_name", '[[:space:]_.''-]+', '', 'g')) ORDER BY "is_guest", "created_at", "id") AS rn FROM "users"
) d
WHERE d."id" = u."id" AND d.rn > 1;--> statement-breakpoint
CREATE UNIQUE INDEX "users_display_name_key_idx" ON "users" USING btree (lower(regexp_replace("display_name", '[[:space:]_.''-]+', '', 'g')));