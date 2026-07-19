#!/usr/bin/env bash
#
# Staged security fixes — deliberate apply script. Review each .sql before running.
# This does NOT set secrets or touch the RevenueCat dashboard (fix 01) — do those
# by hand per 01_revenuecat_webhook_guard.md. It also does NOT apply the
# coordinated client changes (06, 07) — those ship with a client build.
#
# Usage:
#   export DATABASE_URL='postgresql://...pooler...supabase.com:5432/postgres'  # service role / db owner
#   ./deploy.sh migrations        # apply 02,03,04,05 SQL only
#   ./deploy.sh functions         # deploy edge functions (after you've edited them per the .md files)
#
# Nothing runs unless you pass an explicit subcommand.

set -euo pipefail
cd "$(dirname "$0")"

PROJECT_REF="inilmwnucqhxdnznlidt"

apply_sql() {
  local f="$1"
  echo "── applying ${f} ───────────────────────────────────────────────"
  if [[ -z "${DATABASE_URL:-}" ]]; then
    echo "ERROR: set DATABASE_URL first (service-role Postgres connection string)." >&2
    exit 1
  fi
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
}

case "${1:-}" in
  migrations)
    # 02/03/04 are independent and safe. 05 requires the paired edge deploy right after.
    apply_sql 02_drop_increment_atlas_count.sql
    apply_sql 03_repin_entitlement_guard_search_path.sql
    apply_sql 04_enforce_free_pot_goal_limits.sql
    apply_sql 05_voice_quota_atomic.sql
    echo
    echo "SQL applied. Now deploy whisper-stt + tts-stream (see 05_voice_quota_edge_changes.md)"
    echo "before relying on the new voice meter."
    ;;
  functions)
    # Only deploy functions you've actually edited per the .md runbooks.
    # revenuecat-webhook is intentionally NOT auto-deployed here — set the secret
    # and configure the RC dashboard FIRST (01_revenuecat_webhook_guard.md), then:
    #   supabase functions deploy revenuecat-webhook --project-ref $PROJECT_REF
    echo "Deploy manually after editing, e.g.:"
    echo "  supabase functions deploy whisper-stt  --project-ref $PROJECT_REF"
    echo "  supabase functions deploy tts-stream   --project-ref $PROJECT_REF"
    echo "  supabase functions deploy revenuecat-webhook --project-ref $PROJECT_REF   # ONLY after secret is set"
    ;;
  *)
    echo "usage: ./deploy.sh {migrations|functions}" >&2
    echo "review the .sql and .md files in this directory before running anything." >&2
    exit 1
    ;;
esac
