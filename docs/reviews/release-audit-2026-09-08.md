# September 5–8 release audit

Audited and released to the backend on 8 September 2026 against `45cd6d1f`, covering the batch beginning after build 121 (`9b9ffcf4`). The batch spans 349 files. Review concentrated on money calculations, persistence, entitlement transitions, security boundaries and launch instructions; the full application test suite covers the wider changes.

Existing edits to `components/pro/ProWelcomeModal.tsx`, `app/pro-welcome-preview.tsx` and `public/` were preserved. The preview route is explicitly excluded from the analytics coverage registry.

## Fixed in this audit

| Area | Verified problem | Result |
|---|---|---|
| Lifetime / RevenueCat | Old monthly expiry, cancellation or renewal events could overwrite a later Lifetime purchase. | Webhook reads current RevenueCat entitlement state before writing. Lifetime survives unrelated older events; actual refunds revoke when RC confirms access ended. |
| Purchase transfers | `TRANSFER` was rejected for lacking `app_user_id`; copying the event could not identify the transferred product. | Both ownership lists are independently reconciled, including Lifetime. |
| Webhook reliability | Database errors were ignored and acknowledged as successful delivery. | Entitlement and bookkeeping failures return 503 for retry. Unavailable/malformed RC responses never become a free-user verdict. No invented fallback price when an event lacks a current-product price. |
| Promo-end reconciliation | RC HTTP 429 and some other non-success responses meant “not active”, allowing a payer to be demoted. | Shared strict RC lookup preserves access on unknown results; Lifetime backfill includes its permanent-plan marker. |
| Win-back grants | Links never expired, could be reused after 90 days and could grant over paid access; Lifetime payers were absent from the recurring-row exclusion. | Links bind user + touch + expiry, expire after 30 days, and are consumed once. SQL serializes account claims and excludes active Pro / Lifetime / recurring payers; the edge also checks current RC ownership. Cohort excludes active Pro and Lifetime. |
| Win-back signing | Fallback used the retired edge-environment cron master. | Uses the dedicated signing secret or current database master. Legacy unexpiring links are rejected. |
| Cron credentials | Retired shared environment secrets and the raw master remained accepted. | Only the endpoint's derived bearer is accepted, with the database as the source of truth. |
| AI spend limiter | A null/malformed limiter result silently allowed the paid AI call. | Only a boolean result is valid; malformed results return 503. |
| Friend-request privacy | Caller could read the recipient's email delivery/consent/suppression outcome. | Public response exposes only push count; detailed outcome stays in server logs. |
| Runway bills | Auto-billed rent counted again as everyday spending. | Auto-billing ledger entries count as paid bills; ordinary category-matching purchases do not. |
| Overdue reserves | An outstanding recurring bill disappeared once its date passed. | Reserves keep its outstanding occurrence and the original future cadence. BNPL keeps its remaining-instalment cap. |
| Currency precision | Bill reserves forced two decimal places. | Uses the currency's supported precision, including OMR. |
| Money dates | Editing a recorded date reset it to planned while retaining its transaction link. | Edits preserve recorded status for the same direction; returning to planned/cancelled clears stale links. |
| Forecast | Tiny floating-point residue at zero produced a false “runs out” date. | Sub-minor-unit numerical noise is normalized, while genuine deficits remain visible. |
| New bills | Creation silently used GBP despite another displayed currency. | The screen passes the selected currency. Existing wrongly labelled rows are not guessed or relabelled. |
| Weekly-plan Home | Its new query group could hang without a deadline. | Uses the shared read deadline and validates marker calendar dates. |
| Subscription editing | Invalid Date values reached `toISOString()` and threw outside validation. | Both billing and trial dates are validated first. |
| Paywall copy / eligibility | Paid intros were labelled free trials and returning buyers were assumed eligible. | Trial copy requires a zero-price offer plus confirmed purchaser eligibility; unknown/ineligible users see regular pricing. Trial events/reminders use the actual purchased entitlement. |
| Release instructions | Promo runbook scraped a removed plaintext cron credential; monetisation docs still prescribed the shelved student annual launch. | Runbook uses `cron_bearer('promo-expiry')`; historical pricing checklist is marked superseded; rollout cautions are explicit. |

RevenueCat recommends reconciling its current subscriber record after a webhook: [official webhook documentation](https://www.revenuecat.com/docs/integrations/webhooks). Transfer payload shape was checked against [official sample events](https://www.revenuecat.com/docs/integrations/webhooks/sample-events).

## Validation

- Baseline: 5,897 passing / 1 failing test. Failure was the existing unregistered Pro welcome preview route.
- Final: **5,944 passing tests, 328 suites; exit 0**. Jest emits its existing delayed-shutdown warning but exits successfully.
- `npx tsc --noEmit`: exit 0.
- Deno check: exit 0 for every changed release function, including `gemini-proxy` and `analyze-bank-statement`, plus their transitive shared imports. The repository-wide wildcard command is not a valid single-config check because functions can carry separate `deno.json` import maps; for example, `stripe-webhook` passes against its own import map.
- `npm run lint`: exit 0, no warnings or errors.
- `git diff --check`: clean.
- Executed the new SQL migration in temporary PGlite PostgreSQL with synthetic schema/accounts and the real referral-protection trigger. Verified eligible grant, replay, expiry, paid/lifetime guards, cohort exclusions, old RPC removal and authenticated-role rejection. This does not replace running against a staging copy of the full production schema.
- Reproducible SQL test: `scripts/audit/winback-grant-smoke.mjs` (installation/run instructions in the file). Test dependency was installed only under `/tmp`, not in app dependencies.
- Full suite includes onboarding persistence/draft/session guards, paywall/Lifetime/catalog/i18n, nearby filtering and tool guards, splash lifecycle, dashboard refresh, debts/FAQ/subscription editing, goals and simulator arithmetic.

## Production rollout and release closure

- Applied migrations `20260908120000` through `20260908150000` after rehearsing them against the live schema in a rolled-back transaction. This deployed win-back claim safety, owner-scoped weekly-plan recovery, atomic subscription billing, and corrected caller authorization on four wallet RPCs.
- Deployed the win-back pair together, then deployed the remaining reviewed functions in stages. Every stage reached `ACTIVE` and rejected an invalid bearer/JWT with 401. No push or email was sent.
- Production dry runs returned 200. Promo reconciliation checked three candidates with zero RevenueCat lookup failures; win-back found a zero-user cohort. This also proves the configured RevenueCat secret can read production subscriber state.
- All scheduled HTTP jobs use `public.cron_bearer('<endpoint>')`. Recent live responses were healthy apart from one earlier DNS timeout; there was no auth failure after rollout.
- RevenueCat inspection confirmed the named `lifetime` offering contains `$rc_monthly` and `$rc_lifetime`, the Lifetime product is attached to `stash_ai_pro`, and founding metadata ends 15 October. The app now selects that named offering directly, so global Current remains `default` for older builds.
- PostHog's live verification queries passed and dashboard `What sells — gates → paywall → paid` exists. Its conversion table currently has no qualifying rows.
- The weekly-plan marker now persists server-side and recovers on another device. Referral onboarding includes optional typed-code capture in all seven locales. Automatic subscription billing is one row-locked database transaction and excludes linked-bank, sample, BNPL, and foreign-currency rows.
- Live data found one anonymous account, active within seven days, and no account eligible for cleanup. The sole obligation matches its owner's profile currency, so no historical currency repair was warranted.
- A simulator walkthrough exposed an AppsFlyer crash in an older development binary; the loader now checks for the native module before importing the SDK. A Stripe Swift/Objective-C enum mismatch was patched. The corrected local Xcode build succeeded.
- EAS iOS **2.2.2 (build 123)** completed successfully. Build 122 was cancelled after the Stripe issue was found.
- The final limiter typing correction was redeployed to `gemini-proxy` and `analyze-bank-statement`; both pass focused Deno checks and reject unauthenticated POSTs with 401 in production.

## Store handoff

App Store Connect is accessible and the Lifetime product is registered as non-consumable `stash_ai_pro_lifetime` (Apple ID `6809570827`) with US localization, price schedule, all-region availability and saved reviewer instructions. Its status is **Prepare for Submission**. Apple requires a review screenshot before it can be added to the next app version; RevenueCat reports **Missing Metadata** until that is supplied. Build 123 has not been uploaded to App Store Connect or submitted for review. The first Lifetime sandbox purchase/restore/transfer/refund run depends on those store steps.
