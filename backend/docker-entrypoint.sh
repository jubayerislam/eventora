#!/bin/sh
# Container start: apply pending migrations, then run the given command (default: the API).
# Set RUN_MIGRATIONS=false to skip (e.g. for one-off seed containers).
set -e

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "[entrypoint] prisma migrate deploy"
  attempt=1
  # Postgres may still be starting even after its healthcheck flips; retry a few times.
  until ./node_modules/.bin/prisma migrate deploy; do
    if [ "$attempt" -ge 5 ]; then
      echo "[entrypoint] migrations failed after $attempt attempts" >&2
      exit 1
    fi
    attempt=$((attempt + 1))
    echo "[entrypoint] retrying migrations in 5s (attempt $attempt)..."
    sleep 5
  done
fi

exec "$@"
