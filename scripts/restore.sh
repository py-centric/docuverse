#!/usr/bin/env bash
# Restore a PostgreSQL backup produced by scripts/backup.sh.
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_FILE:?BACKUP_FILE is required}"

if [ ! -f "$BACKUP_FILE" ]; then
  echo "Backup file not found: $BACKUP_FILE" >&2
  exit 1
fi

case "$BACKUP_FILE" in
  *.age)
    command -v age >/dev/null 2>&1 || { echo "age is required for .age backups" >&2; exit 1; }
    age -d "$BACKUP_FILE" | gunzip -c | psql "$DATABASE_URL"
    ;;
  *.gz)
    gunzip -c "$BACKUP_FILE" | psql "$DATABASE_URL"
    ;;
  *)
    psql "$DATABASE_URL" < "$BACKUP_FILE"
    ;;
esac