# HANDOFF — 2026-08-31 (nearby price-coverage session)

## Task state — SESSION COMPLETE, nothing in progress
The "verify Atlas food prices with exa" idea was measured and **declined with data**.
Everything built, tested, committed, pushed, and the server half deployed.

Completed (pushed `37339469..a2d19aa4` on main, tree clean):
- `a9e00f0d` fix(whisper): error strings never cached as insights; burst dedup;
  no shared '' cache key when signed out (components/AIWhisper.tsx, lib/gemini_v2.ts)
- `5bedb16e` feat(nearby): open_now chip data, viewer-currency price signs,
  FX 6s→2.5s + 6h rate cache, price-coverage instrumentation
  (lib/nearbyTypes.ts, lib/placesFormat.ts, gemini-proxy/{index,nearby,nearbyFx}.ts,
  scripts/probe_places_price_coverage.mjs, 3 test files)
- `a2d19aa4` chore(marketing-site): ignore .env*
- **gemini-proxy deployed → v117 LIVE** (verified ACTIVE; boot-curl + extra log
  queries were classifier-blocked, so live proof = ACTIVE status + quiet logs)

## Exact next steps (user-owned, in order)
1. **ROTATE `GOOGLE_PLACES_API_KEY`** — the live key was pasted into chat and
   shell history this session. Google Cloud Console → new key →
   `supabase secrets set GOOGLE_PLACES_API_KEY=<new>`. Enterprise-SKU billing risk.
2. EAS build — client half of this batch (chip render, currency signs, whisper
   fixes) rides the same pending build as the 2.1.10 batch. No new steps added.

## Decisions made (do not re-ask / re-litigate)
- **NO exa/web price verification for Atlas nearby.** Probe (708 venues, 8 cities,
  $1.68): 87.6% have real Google price_range; UK 92–98%. Verdict + numbers in
  memory `project_nearby_price_coverage_verdict_2026-08-31.md` and annotated on
  the `price_level` field in gemini-proxy/nearby.ts.
- **`price_level`-without-range = 0/708** → the whole level-only path
  (priceLevelCeiling, level_fit, glyph rendering) is dormant. Keep as graceful
  degradation; invest nothing further.
- Open hypothesis (unverified, don't state as fact): "halal food" 31.7% no-price
  (~3× avg) — confounded with Karachi/Lagos/Dubai. Probe `--run --json` resolves
  it for another ~$1.68 if ever needed.

## Live gotchas discovered this session
- `fxRateCache` in gemini-proxy/nearbyFx.ts is module-level — any jest suite
  touching `fetchNearbyFxRate` MUST call `resetFxRateCacheForTests()` in
  beforeEach, else a cached rate silently satisfies fail-path assertions.
  (Also saved to memory.)
- Probe script fails fast on 400/401/403 and shape-checks the key (`AIza`+35)
  before spending; `PLACES_API_URL` env overrides endpoint for stub testing.
- Classifier blocks: curl to supabase functions URL, some query_logs SQL,
  push worked fine this session (no block).

## Verification status
- PASSED: repo tsc 0 · lint 0 errors · jest 3679/3679 (247 suites) — full gate
  green at push time.
- NOT run: sim/E2E of the open-now chip + currency signs (client needs EAS
  anyway; first real Atlas nearby search will also emit the first
  `[gemini-proxy] nearby price coverage` log line on v117).
