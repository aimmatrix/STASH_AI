#!/usr/bin/env bash
# The retention plan's remaining production steps (docs/deploy/retention-plan-2026-09-28.md),
# in order, each one checked before the next. Run from this worktree:
#
#   bash scripts/deploy/retention-owner-2026-09-28.sh            # all three
#   SKIP_OTA=1 bash scripts/deploy/retention-owner-2026-09-28.sh # site + functions only
#
# 1. Marketing site (/log-today), deployed from a copy outside git (the @gmial.com author
#    email makes `vercel --prod` hang inside the repo). Must be live before 1 Oct 20:00 UTC.
# 2. lifecycle-push, lifecycle-unsubscribe, resend-webhook, adhoc-email from this checkout.
#    Safe with the lifecycle cron running: until migration 100450 is applied, the new
#    lifecycle-push reads has_expense fail-closed, so it sends fewer touches than today.
#    Afterwards Claude finishes §3.3 through MCP (dry-run check, 100450, 100500, preview, cron).
# 3. The prepared OTA (dist/ota-QyzzvN, from 1953ec76), same bytes ota:prepare verified.
set -euo pipefail

cd "$(dirname "$0")/../.."
REF=inilmwnucqhxdnznlidt
OTA_DIR="$PWD/dist/ota-QyzzvN"
VERCEL_LINK="$PWD/../STASH_AI-main/marketing-site/.vercel/project.json"

stop() { echo "STOP: $*" >&2; exit 1; }

[ -f "$VERCEL_LINK" ] || stop "no Vercel link at $VERCEL_LINK"
[ -z "$(git status --porcelain)" ] || stop "working tree is not clean"
git fetch -q origin
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || stop "HEAD is not origin/main; run: git pull --ff-only"

echo "== 1/3 marketing site"
site=$(mktemp -d)
rsync -a --exclude .git marketing-site/ "$site/"
mkdir -p "$site/.vercel" && cp "$VERCEL_LINK" "$site/.vercel/"
(cd "$site" && vercel --prod --yes)
code=$(curl -s -o /dev/null -w '%{http_code}' https://stashai.co.uk/log-today)
[ "$code" = 200 ] || stop "https://stashai.co.uk/log-today returned $code"
# Fetched into variables first: with pipefail, `curl | grep -q` can fail on SIGPIPE.
page=$(curl -sS https://stashai.co.uk/log-today)
links=$(curl -sS https://stashai.co.uk/.well-known/assetlinks.json)
grep -q 'Open Stash' <<<"$page" || stop "/log-today is up but has no 'Open Stash' button"
grep -q 'A5:0F:17' <<<"$links" || stop "assetlinks.json lost the upload-key fingerprint"
echo "site OK"

echo "== 2/3 lifecycle functions"
for f in lifecycle-push lifecycle-unsubscribe resend-webhook adhoc-email; do
  supabase functions deploy "$f" --project-ref "$REF" --use-api || stop "deploy failed at $f"
done
supabase functions list --project-ref "$REF" | grep -E " (lifecycle-push|lifecycle-unsubscribe|resend-webhook|adhoc-email) "

if [ "${SKIP_OTA:-0}" = 1 ]; then
  echo "== 3/3 OTA skipped (SKIP_OTA=1)"
else
  echo "== 3/3 OTA"
  [ -d "$OTA_DIR" ] || stop "prepared OTA missing: $OTA_DIR (re-run: npm run ota:prepare -- --platform ios)"
  npm run ota:publish -- "$OTA_DIR" 'Check-in, quieter first days, reminder skips checked-in days'
fi

echo
echo "Done. Tell Claude: \"functions deployed\" so it can finish the lifecycle step."
