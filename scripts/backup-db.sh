#!/bin/sh
set -eu
: "${DATABASE_URL:?Set DATABASE_URL}"
if [ "$#" -ne 1 ]; then
  echo "Usage: $0 /secure/path/backup.dump" >&2
  exit 2
fi
umask 077
pg_dump --format=custom --no-owner --no-privileges --file="$1" "$DATABASE_URL"
