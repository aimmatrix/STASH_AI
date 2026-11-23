#!/usr/bin/env bash
# npm run test:release: the gate before any demo or production deploy (docs/deploy/assistant-release.md, step 1).
# Type-check, the whole test suite in UTC, the whole suite again in Pacific/Auckland (a date sum that only works in UTC fails there),
# then the production build. It stops at the FIRST failure and exits with that step's own code: no pipe, no filter, nothing that could
# turn a failure into a pass. Calls no provider and needs no key.
set -euo pipefail
cd "$(dirname "$0")/.."

step() {
  local name="$1"; shift
  echo ""
  echo "== test:release: ${name}"
  "$@"
}

step "typecheck" npm run typecheck
step "tests in UTC" env TZ=UTC npx vitest run
step "tests in Pacific/Auckland" env TZ=Pacific/Auckland npx vitest run
step "build" npm run build
echo ""
echo "== test:release: all four steps passed"
