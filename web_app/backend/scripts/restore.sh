#!/usr/bin/env bash
# Restore a trusted offline backup to unused destinations; never reset a database.
set -euo pipefail
umask 077
backup=${1:?Usage: restore.sh /backup new_database /absolute/new-media-directory}
database=${2:?Missing new database name}
media=${3:?Missing new private media directory}
[[ "$database" =~ ^[a-zA-Z_][a-zA-Z_0-9]{0,62}$ ]] || { echo 'Use a simple database name.' >&2; exit 1; }
[[ "$media" = /* && ! -e "$media" && ! -L "$media" ]] || { echo 'Use a new absolute media path.' >&2; exit 1; }
(
  cd "$backup"
  shasum -a 256 database.dump media.tar.gz | cmp - SHA256SUMS
)
createdb --template=template0 -- "$database"
mkdir -m 700 "$media"
tar --no-same-owner --no-same-permissions -xzf "$backup/media.tar.gz" -C "$media"
pg_restore --single-transaction --exit-on-error --no-owner --no-privileges \
  --dbname="$database" "$backup/database.dump"
echo 'Restore complete. Verify the isolated database and media before starting services.'
