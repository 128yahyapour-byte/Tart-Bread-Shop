#!/usr/bin/env bash
set -Eeuo pipefail

ENV_FILE="${BACKUP_ENV_FILE:-/etc/tart-bread-backup.env}"
if [[ ! -r "$ENV_FILE" ]]; then
  echo "Backup environment file is missing or unreadable: $ENV_FILE" >&2
  exit 1
fi
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

: "${PGHOST:?PGHOST is required}"
: "${PGDATABASE:?PGDATABASE is required}"
: "${PGUSER:?PGUSER is required}"
: "${PGPASSWORD:?PGPASSWORD is required}"

BACKUP_DIR="${BACKUP_DIR:-/var/backups/tart-bread}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
umask 077

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
final="$BACKUP_DIR/tart-${stamp}.dump"
temporary="$final.partial"
trap 'rm -f "$temporary"' EXIT

pg_dump \
  --format=custom \
  --no-owner \
  --no-acl \
  --file="$temporary"

mv "$temporary" "$final"
find "$BACKUP_DIR" -type f -name 'tart-*.dump' -mtime "+$BACKUP_RETENTION_DAYS" -delete
printf 'Backup created: %s\n' "$final"
