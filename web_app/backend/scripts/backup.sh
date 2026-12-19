#!/usr/bin/env bash
# Offline backup. Stop the API, worker and all other writers before running.
set -euo pipefail
umask 077
: "${PGDATABASE:?Set PGDATABASE and the PostgreSQL connection environment}"
: "${STORAGE_DIR:?Set STORAGE_DIR to the private media directory}"
target=${1:?Usage: backup.sh /absolute/new-backup-directory}
[[ "$target" = /* && ! -e "$target" && ! -L "$target" ]] || { echo 'Use a new absolute backup path.' >&2; exit 1; }
media=$(cd "$STORAGE_DIR" && pwd -P)
parent=$(cd "$(dirname "$target")" && pwd -P)
case "$parent/" in "${media%/}/"*) echo 'Choose a backup location outside the media directory.' >&2; exit 1 ;; esac

mkdir -m 700 "$target"
pg_dump --format=custom --file="$target/database.dump"
tar -czf "$target/media.tar.gz" -C "$media" .
(
  cd "$target"
  shasum -a 256 database.dump media.tar.gz > SHA256SUMS.partial
  mv SHA256SUMS.partial SHA256SUMS
)
echo 'Backup complete: database, private media and SHA256SUMS.'
