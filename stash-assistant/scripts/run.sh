#!/usr/bin/env bash
# Runs a TypeScript entry with this folder's .env loaded. If GEMINI_API_KEY is
# not set here, take only that one key from the repo root .env (never echoed).
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -f .env ]; then set -a; . ./.env; set +a; fi
if [ -z "${GEMINI_API_KEY:-}" ] && [ -f ../.env ]; then
  GEMINI_API_KEY="$( (set -a; . ../.env >/dev/null 2>&1; printf '%s' "${GEMINI_API_KEY:-}") )"
  export GEMINI_API_KEY
fi
exec npx tsx "$@"
