# Owner decisions, website and hosting continuation

> **Current owner decision: use the Railway trial.** This supersedes the earlier Hobby approval. Do not submit the paid checkout without a new explicit request.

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
- Website independent acceptance: PASS; 6 DOM tests and independent iMessage/privacy/accessibility probes pass.
- Container build and `node scripts/check-hosting.mjs` pass: required volume, failed/timed-out maintenance refused, UID 1000, real clock, health, clean SIGTERM, same database after restart. No real provider calls.
- Browser preview automation timed out twice. Mobile visual layout/native chat launch remains unverified. The published page was subsequently checked in native Safari at normal and enlarged zoom: GB/NG selection, ₦6,000 price, labels and primary action render without clipping.
- No dependency or version change. Live 4400/4401 untouched.

## External setup

Railway login refreshed; project and service created with a persistent `/app/data` volume. Generated storage/bank/analytics keys were configured without printing them; an owner-only recovery file is outside git. Provider credentials are not yet set; `WAITLIST_MODE=1`.

Service and website are deployed; final status follows below.

Real Stripe pause/resume, bank providers, WhatsApp templates and iMessage provider behavior remain unverified. Payment/waitlist record deletion requires support.

## First live verification

Code `a34c0da6` deployed successfully to `https://stash-assistant-production.up.railway.app`. Health 200: encrypted store OK, real clock/ticker on, all provider flags false. `/api/state` and `/api/users` return 404. CORS: site origin gets 204, untrusted origin 403. Synthetic holding sign-up returns the generic note and no chat destination. Spoofing both forwarded-IP headers does not evade the per-IP cap: later invalid attempts return 429. No messages were sent.

A following small change adds public holding-state fields so the website leads with Join the waitlist instead of suggesting a chat before opening. `railway.json` stays in deployment archives (it is not copied into the image). Custom-domain creation returned Unauthorized despite otherwise working account access; the working Railway HTTPS domain is used instead.

## Deployed state

- Service code: `d52e688c`, Railway deployment `a4594871-5e5b-4f9d-bc49-56247a577641`, SUCCESS. Public health: https://stash-assistant-production.up.railway.app/api/health. Real clock, encrypted store OK, providers all unconfigured.
- Website code: `81eee16e`, Vercel deployment `dpl_4fMTcwW7kGsanhJwwYQS1KXTjERP`, READY and aliased to https://stashai.co.uk. New page: https://stashai.co.uk/start. Existing marketing files were based on verified current origin/main `1b789c56`; no other homepage or paid-waitlist changes were included.
- Full suite after the holding-state change: 86 files, 4,654 passed, 1 skipped; typecheck and E2E exit 0. Website has 6 passing DOM tests.
- Railway account UI shows Limited Trial, 30 days or $5 usage, with network restrictions. Hobby is $5 monthly minimum including $5 usage, with extra resource usage billed afterwards. The owner initially approved Hobby, then chose to stay on the trial instead. The paid upgrade must not be completed. Earlier activation was blocked: native browser control first failed with a capture error and a timeout, then refused a stale action while the owner was using Safari. The Railway Plans tab remains available, but no checkout submission or confirmed paid-plan change occurred. Managed backup schedules and custom-domain setup remain pending.
- Generated key recovery file: `~/.config/stash-assistant/production.keys.env` (owner-only permissions, outside git). Keep a separate secure backup. Keys were never printed or included in deployments' source files.
- Twilio and LoopMessage setup remains with the owner; Stripe/TrueLayer/Mono/model credentials and real-provider checks remain outstanding. No real message, bank operation or payment was sent. The old local server on 4400/4401 was not switched over or stopped.

## Resume point

Continue on the existing Railway trial; do not buy Hobby. The trial last showed 30 days or $5 usage, with network restrictions. Keep providers off until credentials and real-provider tests are ready. Managed backups and custom-domain setup remain outstanding.

## Hobby checkout reached

The owner made the Railway tab available. Checkout at `https://railway.com/workspace/upgrade` shows Hobby, $5 upfront and $5 monthly minimum plus usage above included $5. No saved payment card is present; Subscribe is disabled. The owner was asked to enter card details directly in Safari and confirm when ready (or complete subscription themselves). No charge or active Hobby plan has been confirmed. That earlier approval was subsequently superseded by the owner choosing the trial.

## Trial decision confirmed

The owner said “lets do the trail” and then asked to continue. No paid checkout submission was made by the assistant. A read-only checkout check before interruption showed Subscribe enabled, but it was not clicked. Browser control later failed (`Sky Computer Use native pipe startup failed`), so the paid checkout could not be closed and current billing state could not be re-read. Latest observed plan remains trial. Live service health was checked again: status OK, version `d52e688c`, encrypted store OK, real clock, WhatsApp/iMessage off. No application changes or redeploy were needed.
