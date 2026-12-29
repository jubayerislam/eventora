#!/usr/bin/env sh
# Back up the Eventora Postgres database running in docker compose.
#
#   sh scripts/backup.sh                 -> backups/eventora-YYYYmmdd-HHMMSS.dump
#   BACKUP_DIR=/srv/backups BACKUP_KEEP=30 sh scripts/backup.sh
#
# Format: pg_dump custom format (-Fc, compressed). Restore with scripts/restore.sh.
# Keeps the newest BACKUP_KEEP files (default 14) and deletes older ones.
# Cron (daily 02:30):  30 2 * * * cd /opt/eventora && sh scripts/backup.sh >> backups/backup.log 2>&1
set -eu

cd "$(dirname "$0")/.."

BACKUP_DIR="${BACKUP_DIR:-./backups}"
BACKUP_KEEP="${BACKUP_KEEP:-14}"
mkdir -p "$BACKUP_DIR"

if ! docker compose ps --status running --services 2>/dev/null | grep -qx db; then
  echo "error: the 'db' service is not running (start it with: docker compose up -d db)" >&2
  exit 1
fi

ts="$(date +%Y%m%d-%H%M%S)"
file="$BACKUP_DIR/eventora-$ts.dump"
tmp="$file.partial"

echo "Backing up database to $file ..."
# Credentials come from the db container's own environment; nothing secret on this command line.
if ! docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-privileges' > "$tmp"; then
  rm -f "$tmp"
  echo "error: pg_dump failed" >&2
  exit 1
fi

if [ ! -s "$tmp" ]; then
  rm -f "$tmp"
  echo "error: backup file is empty" >&2
  exit 1
fi
mv "$tmp" "$file"
chmod 600 "$file" 2>/dev/null || true

size="$(du -h "$file" | cut -f1)"
echo "OK: $file ($size)"

# Retention: keep the newest $BACKUP_KEEP dumps.
count=0
for old in $(ls -1t "$BACKUP_DIR"/eventora-*.dump 2>/dev/null); do
  count=$((count + 1))
  if [ "$count" -gt "$BACKUP_KEEP" ]; then
    rm -f "$old"
    echo "removed old backup: $old"
  fi
done
