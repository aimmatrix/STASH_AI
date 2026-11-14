#!/usr/bin/env bash
# Runs the assistant with the TrueLayer (UK) and Mono (Nigeria) SANDBOX keys on
# http://localhost:3000, the redirect URI registered in the TrueLayer console.
# Keys come from the repo-root .env.truelayer-sandbox.local and
# .env.mono-sandbox.local (gitignored); set KEYS_DIR to read them elsewhere.
set -euo pipefail
cd "$(dirname "$0")/.."
KEYS_DIR="${KEYS_DIR:-$(cd .. && pwd)}"
set -a
[ -f .env ] && . ./.env
for f in "$KEYS_DIR/.env.truelayer-sandbox.local" "$KEYS_DIR/.env.mono-sandbox.local"; do
  if [ -f "$f" ]; then . "$f"; else echo "Missing $f (bank linking for that country stays off)"; fi
done
set +a
if [ "${TRUELAYER_ENV:-sandbox}" != "sandbox" ] || [[ "${MONO_SECRET_KEY:-test_}" != test_* ]]; then
  echo "Refusing to run: these are not sandbox/test keys." >&2
  exit 1
fi
export PORT="${PORT:-3000}"
export PUBLIC_BASE_URL="${PUBLIC_BASE_URL:-http://localhost:$PORT}"
exec npx tsx src/server/index.ts
