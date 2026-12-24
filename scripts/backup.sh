#!/usr/bin/env bash
# Back up the database, and prove the backup restores.
#   DATABASE_URL=… scripts/backup.sh backups                       → backups/recess-<date>.dump
#   DATABASE_URL=… RESTORE_URL=<empty database> scripts/backup.sh backups   → also restores and compares
# Needs pg_dump/pg_restore, the same major version as the server or newer.
# The file holds e-mail addresses and password hashes: keep it private and encrypted.
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL}"
dir="${1:-backups}"; mkdir -p "$dir"; umask 077
file="$dir/recess-$(date -u +%Y%m%d-%H%M%S).dump"
pg_dump --format=custom --no-owner --no-privileges --file="$file" "$DATABASE_URL"
echo "Saved $file ($(du -h "$file" | cut -f1))"
[ -z "${RESTORE_URL:-}" ] && exit 0
[ "$RESTORE_URL" = "$DATABASE_URL" ] && { echo "RESTORE_URL must be a different, empty database"; exit 1; }
[ "$(psql "$RESTORE_URL" -Atc "select count(*) from pg_tables where schemaname='public'")" = 0 ] || { echo "RESTORE_URL isn't empty; refusing to touch it"; exit 1; }
pg_restore --no-owner --no-privileges --exit-on-error --dbname="$RESTORE_URL" "$file"
counts() { for t in users matches match_players coin_ledger wallets inventory friendships moderation_actions; do echo "$t $(psql "$1" -Atc "select count(*) from $t")"; done; }
if diff <(counts "$DATABASE_URL") <(counts "$RESTORE_URL"); then echo "Restore check passed:"; counts "$RESTORE_URL"; else echo "Counts differ (expected only if people played meanwhile)"; exit 1; fi
