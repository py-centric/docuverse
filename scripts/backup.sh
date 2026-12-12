#!/usr/bin/env bash
# Encrypted PostgreSQL backup for Afrihost or any self-hosted host.
# Requires pg_dump, gzip, and optionally age.
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
OUT_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$OUT_DIR"

BASE="$OUT_DIR/${BACKUP_PREFIX:-app}-$STAMP.sql.gz"
pg_dump --no-owner --no-privileges "$DATABASE_URL" | gzip -9 > "$BASE"

FINAL="$BASE"
if [ -n "${BACKUP_AGE_RECIPIENT:-}" ]; then
  command -v age >/dev/null 2>&1 || { echo "age is required when BACKUP_AGE_RECIPIENT is set" >&2; exit 1; }
  age -r "$BACKUP_AGE_RECIPIENT" -o "$BASE.age" "$BASE"
  rm -f "$BASE"
  FINAL="$BASE.age"
fi

find "$OUT_DIR" -type f -name "${BACKUP_PREFIX:-app}-*" -mtime "+$RETENTION_DAYS" -delete
echo "$FINAL"