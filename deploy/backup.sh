#!/usr/bin/env bash
# Nightly backup of SQLite DB + uploads. Optional S3 sync if env is set.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
DATA_DIR="${DATA_DIR:-$ROOT/data}"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backups}"
KEEP_DAYS="${KEEP_DAYS:-30}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
OUT="$BACKUP_DIR/$STAMP"
mkdir -p "$OUT"

DB="$DATA_DIR/app.db"
if [[ -f "$DB" ]]; then
  if command -v sqlite3 >/dev/null 2>&1; then
    sqlite3 "$DB" ".backup '$OUT/app.db'"
  else
    cp "$DB" "$OUT/app.db"
  fi
  gzip -f "$OUT/app.db"
fi

if [[ -d "$DATA_DIR/uploads" ]]; then
  tar -C "$DATA_DIR" -czf "$OUT/uploads.tar.gz" uploads
fi

# prune
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -mtime +"$KEEP_DAYS" -exec rm -rf {} +

if [[ -n "${S3_BUCKET:-}" ]]; then
  # Requires aws CLI or compatible tool configured via env.
  aws s3 sync "$OUT" "s3://${S3_BUCKET}/yining-note/${STAMP}/" --only-show-errors
fi

echo "Backup written to $OUT"
