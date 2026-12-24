#!/bin/bash
# Mac version of update-cloud.ps1: applies new database changes to the LIVE (Neon) database.
# Safe: it only adds what is new (prisma migrate deploy) and keeps all data.
#
# Run from the project folder BEFORE merging code that needs the database change:
#   bash scripts/update-cloud.sh
#
# It asks for the Neon DIRECT connection string (Neon -> Connect -> Connection pooling OFF).
# Typing is hidden and nothing is saved to disk.
set -euo pipefail
cd "$(dirname "$0")/.."

echo
echo "Abirami Home Furniture - update the live database"
read -r -s -p "Paste the Neon DIRECT connection string and press Enter (it stays hidden): " url
echo
url="$(printf '%s' "$url" | tr -d "[:space:]'\"")"
case "$url" in
  postgres://* | postgresql://*) ;;
  *) echo "That doesn't look like a Postgres connection string (postgresql://...)."; exit 1 ;;
esac
case "$url" in
  *-pooler.*) echo "That is the POOLED string. In Neon -> Connect, turn 'Connection pooling' off and copy again."; exit 1 ;;
esac
case "$url" in
  *sslmode=*) ;;
  *\?*) url="$url&sslmode=require" ;;
  *) url="$url?sslmode=require" ;;
esac

if ! DATABASE_URL="$url" npx prisma migrate deploy; then
  echo
  echo "The database update failed (see above). Don't merge the new code yet."
  exit 1
fi
echo
echo "Done. Now you can merge the code, and Vercel will deploy it."
