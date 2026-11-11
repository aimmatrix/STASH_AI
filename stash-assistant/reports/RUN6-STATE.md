# Owner decisions, website and hosting continuation

11 November 2026. Continues the owner's request after Run 5, base `8d569c3a`.

## Implemented

- Holding-mode public sign-up creates nothing for every caller.
- Holding-mode account deletion invokes the confirmed delete flow, including bank disconnection and subscription cancellation. No-account deletion clears messaging history and retains a minimal hashed opt-out. Confirmation accurately refers payment/waitlist record requests to support.
- Founders with subscriptions pause collection until their free period ends, with retry protection and no change to access. Waitlist purchases remain one-off.
- Buyer CSV refresh runs every ten minutes; errors, empty results, and results without usable phone numbers preserve the last good founder list.
- Founder onboarding describes the founder free period. Phone-only matching is confirmed.
- Docker/Railway configuration uses persistent storage, drops to the node user, exposes health, and stops startup if storage is missing or maintenance fails.
- Marketing `/start` lives in the separate `feat/assistant-signup-page` checkout; UK/NG numbers, consent, visible monthly pricing, safe chat links, retry and loading states.
- All 98 remaining owner questions are in `reports/OWNER-QUESTIONS.md`.

## Validation

- Typecheck exit 0.
- Full Vitest exit 0: 86 files, 4,654 passed, 1 skipped. An earlier run hit the unchanged 5-second HTTP scenario test timeout during concurrent Docker activity; its standalone rerun passed (52 tests), then the full suite passed without changing timeouts.
- E2E exit 0, every persona has zero problems; tracked `out/` unchanged.
- Service independent acceptance: PASS after two fixes (usable-phone refresh guard and honest deletion wording). New specs fail on baseline.
- Website independent acceptance: PASS; 5 DOM tests and independent iMessage/privacy/accessibility probes pass.
- Container build and `node scripts/check-hosting.mjs` pass: required volume, failed/timed-out maintenance refused, UID 1000, real clock, health, clean SIGTERM, same database after restart. No real provider calls.
- Browser preview automation timed out twice. Mobile visual layout/native chat launch remains unverified.
- No dependency or version change. Live 4400/4401 untouched.

## External setup in progress

Railway login refreshed; project and service created with a persistent `/app/data` volume. Generated storage/bank/analytics keys were configured without printing them; an owner-only recovery file is outside git. Provider credentials are not yet set; `WAITLIST_MODE=1`.

Next: deploy committed candidate, verify live health/CORS/rate limit, then publish the website pointing at the working service.

Real Stripe pause/resume, bank providers, WhatsApp templates and iMessage provider behavior remain unverified. Payment/waitlist record deletion requires support.
