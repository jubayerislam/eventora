#!/usr/bin/env sh
# Restore a Eventora database backup made by scripts/backup.sh.
#
#   sh scripts/restore.sh backups/eventora-20261224-023000.dump
#   sh scripts/restore.sh backups/eventora-20261224-023000.dump --yes   (no question, for scripts)
#
# WARNING: replaces ALL current data with the backup. The api/web containers are stopped
# during the restore and started again afterwards. Take a fresh backup first if unsure.
set -eu

cd "$(dirname "$0")/.."

file="${1:-}"
if [ -z "$file" ] || [ ! -f "$file" ]; then
  echo "usage: sh scripts/restore.sh <backup-file.dump> [--yes]" >&2
  echo "available backups:" >&2
  ls -1t backups/eventora-*.dump 2>/dev/null >&2 || echo "  (none in ./backups)" >&2
  exit 1
fi

if [ "${2:-}" != "--yes" ]; then
  printf 'This will REPLACE all data in the database with %s.\nType "restore" to continue: ' "$file"
  read -r answer
  if [ "$answer" != "restore" ]; then
    echo "cancelled"
    exit 1
  fi
fi

echo "Starting database (if needed) ..."
docker compose up -d --wait db

echo "Stopping api and web ..."
docker compose stop web api >/dev/null 2>&1 || true

echo "Restoring $file ..."
# --clean --if-exists: drop existing objects first; --single-transaction: all or nothing.
if ! docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-privileges --single-transaction' < "$file"; then
  echo "error: pg_restore failed; the database was left unchanged (single transaction)." >&2
  echo "Starting api and web again ..." >&2
  docker compose up -d api web >&2
  exit 1
fi

echo "Starting api and web ..."
docker compose up -d api web
echo "OK: restore finished. Check: curl -s http://localhost:${API_PORT:-5000}/api/v1/health/ready"
