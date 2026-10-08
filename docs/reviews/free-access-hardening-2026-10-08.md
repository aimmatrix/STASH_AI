# Free-access hardening: findings, fixes, tests and rollout

Date: 8 October 2026.

## Status (8 Oct 2026, ~03:15 BST)

| Step | State |
|---|---|
| PR #80 merged to `main` | Done (`7a2f38a8`) |
| Staging rehearsal | Done: branch `free-access-staging` (`acbrafzoiirycpboviud`). Supabase's own branch build failed (production migration history cannot replay), so it was seeded from `supabase db dump --linked --schema public` (schema only, no data); the copy matched production exactly. Migration applied cleanly; synthetic rolled-back checks passed for retention, referrals and creator gifts |
| Edge functions on staging | Deployed: `revenuecat-webhook`, `sync-entitlement`, `creator-promo-redeem`, `winback-feedback`, `gemini-proxy`; HTTP smoke tests passed |
| **Migration on production** | **Applied** (`20261008020237 free_access_hardening`). All 26 functions match staging (code, security definer, search_path, grants); new tables closed to clients; both cron jobs and both triggers present; link-time referral points trigger gone; no early gift unlocks; no pending referees, so no sweep was needed |
| **Edge functions on production** | **Not deployed.** Claude Code's permission check blocked production deploys. Until they go out, retention offers answer `not_eligible` for everyone (no evidence is written), and the server-side sandbox fix is not live |
| RevenueCat sandbox access | Read in the dashboard: **"Anybody"** (the default). Not changed: Android 2.3.2 (vc20) is in Play review and restricting now could break a reviewer's test purchase |
| App changes (OTA) | Not published: the repo rules require a test on a compatible release device |

### To finish (owner)

1. Deploy the 54 functions that import `_shared/auth.ts` or `_shared/revenueCatState.ts` (list: `grep -rl "_shared/auth.ts\|_shared/revenueCatState.ts" supabase/functions --include=index.ts`). At minimum `revenuecat-webhook` and `sync-entitlement`. Before each one, check the live code matches `main` before this PR (`620a116c`), and keep each function's live `verify_jwt` setting.
2. Set `REVENUECAT_SANDBOX_ALLOWED_USER_IDS` on production (suggested: your confirmed internal accounts `c5b2d630-3cc4-48ec-80dc-acf0645d84dd`, `3ab389bc-8046-4a6f-bbdf-8e4052c99403`, `9651f3a8-7e3d-4a89-88d1-13eb77d208f9`, `9dd6c1e2-a756-40f2-9029-095690f49cf9`, `dfa47cc6-562d-4826-b3cb-672ed4835a5a`, `73d332d3-fa1c-4d4a-a58a-245857dde35a`, `6d0600bd-6716-4cfb-9ffc-f35964ce2c6d`, `647b28e0-5757-42a0-82e5-45a89f8127a6`, plus the marketing demo account). Do this **before** step 1, or your own TestFlight purchases stop opening server Pro.
3. After Play review of vc20 finishes, set RevenueCat → Project settings → Sandbox testing access to "Allowed App User IDs only" with the same ids.
4. Run `scripts/ops/reconcile-sandbox-entitlements.ts` as a dry run.
5. Ship the app changes in the next OTA through `docs/deploy/ota-safety.md`.
6. Delete the staging branch when done (it costs $0.01344 an hour).

 Branch `fix/free-access-hardening` (worktree `../STASH_AI-free-access-hardening`, cut from `origin/main` @620a116c because the main checkout was 392 commits behind on exactly this backend). **Nothing was deployed, applied, published, issued or sent.** Production was only read (SELECT) to verify findings.

Follows up `free-trial-creator-abuse-review-2026-10-08.md`; that review ran against the older local checkout.

## 1. Findings (verified against origin/main + read-only production)

| # | Severity | Status | Evidence |
|---|---|---|---|
| R1 retention RPC grants 30 days to anyone signed in | **High** | Confirmed. Live body = repo body; 26 anonymous Auth users exist in production; 0 retention grants so far | `20260828120000_retention_grant.sql:105-177` |
| R2 account farming on creator gifts (fresh mailbox + caller-chosen installation id) | **High** | Confirmed (12/12 gifts on one IP before the fix) | `creator-promo-redeem/index.ts:18`, `20260919134520:180` |
| R3a referee gets 14 days at link | — | **Disproved for current code**: since 28 Sep `redeem_referral` writes no Pro (`20260928110754`, live) | |
| R3b referrer reward on a client-asserted "activation" | **Medium** (cap: 28 days per referrer, lifetime) | Confirmed; no identity/age/self checks, profile-age eligibility | `20260917155206:250` |
| R3c **new**: production-only `trg_points_on_referral_granted` pays the referrer 200 points on a bare link; 1,000 points buys a Pro week, with no limit on referees | **Medium** | Confirmed from live definitions (not in any migration) | live `points_on_referral_granted`, `points_redeem` |
| R4 sandbox purchases become general Pro | **High if RevenueCat sandbox access is "Anybody"** (its default) | Confirmed in both resolvers; RevenueCat setting **unverified** (no dashboard access) | `_shared/revenueCatState.ts`, `_shared/auth.ts:126` |
| R5 deleting an account reopens a spent code seat | Medium | Confirmed with the real deletion RPC | `20260909190000:75` (cascade) |
| R6 scheduled gifts unlock immediately | Medium | Confirmed in code; production has **0** future-dated gifts today | `20261007120000:199` |
| R7 lapsed reservations recover without re-screening | Medium | Confirmed; production has 0 stale pending claims today | `20260919134520:210-264` |
| W1 **new**: win-back "dormancy" reads client-writable `last_active_at` (backdate → 30 free days every 90 days) | Medium | Confirmed: `authenticated` has UPDATE on `profiles.last_active_at` in production | `20260908120000:6` |
| P1 **new**: `points_redeem('pro_week')` has no identity check (anonymous accounts can redeem) | Low | Confirmed from the live body | live only |

Drift worth knowing: `points_*` functions/tables, `points_pro_until` + its protect trigger, `trg_summer_referral_award`, `has_active_solon_grant` exist only in production. `20260923100200_profiles_is_internal` is applied in production even though its header says STAGED.

## 2. What changed

Forward migration `supabase/migrations/20261008150000_free_access_hardening.sql` (no historical migration edited):

- **Retention (R1):** `grant_retention_extension` now needs a verified, non-anonymous identity AND server-written evidence of a current, **paid**, production store subscription (`store_subscription_evidence`, written only by service-role code after production-aware RevenueCat resolution). One grant per account and one per store subscription for ever (`retention_grant_ledger`, survives deletion). `my_retention_offer()` lets the cancel screen show the offer only when it will be honoured. Cancellation and deletion are untouched.
- **Referrals (R3):** `redeem_referral` needs a verified identity, uses `auth.users.created_at`, and refuses the referrer's own mailbox (Gmail aliases canonicalised). The referrer reward is awarded **by the server** when it observes the referee's first real expense (`transactions` insert, `is_real_expense`). That is the promise the app makes ("Your friend gets their Pro days once you log your first expense"). It is not triggered by the client calling `claim_referrer_reward`, which now only checks. Same-mailbox and shared-installation pairs are recorded and never rewarded. 14/7/7 cap, durable log and idempotency kept. Referral points move from LINK to the qualified reward (same 200). Operator catch-up: `sweep_pending_referrer_rewards()`.
- **Creator (R2, R5–R7):**
  - `creator_pro_from`: a gift writes no entitlement before its start. Readers compute `[from, until)`, so access starts on time. A 10-minute backstop job then writes `is_pro` for the SQL gates that read it directly.
  - `creator_promo_consumptions`: durable confirmed use. Caps, the report and the terms freeze read it, so deletion no longer frees a seat.
  - `reserved_at` is now separate from `claimed_at`. A lapsed reservation is re-scored and must win a seat again under the code lock. The original claim time still attributes a delayed receipt, and a confirmed period is never extended.
  - Gift budgets per programme per day and per code per hour give a temporary `throttled` with a retry time. More than 3 confirmed gifts from one **trusted** proxy IP in a day gives `review_required` (an operator approves or denies). Nothing is ever permanently denied because of an IP alone.
  - Every decision is logged without identities; view `creator_promo_abuse_monitor`.
- **Win-back (W1):** dormancy is the latest of `last_active_at`, Auth `last_sign_in_at` and session refreshes (server-owned). The live body was pulled today and only that line changed.
- **Points (P1):** live `points_redeem` body plus a verified-identity check; created only where the points schema exists.

Edge functions:
- `_shared/revenueCatState.ts` resolves Pro from the purchase records, not the bare entitlement. Sandbox records count only for allowed testers (`REVENUECAT_SANDBOX_POLICY` = `allowlist` by default, and the allowlist is `REVENUECAT_SANDBOX_ALLOWED_USER_IDS` only; `profiles.is_internal` is deliberately not trusted, because it is set at sign-up from unconfirmed email patterns such as `testing@…`). Sandbox records never become store evidence and never hide a production record. A sandbox lifetime cannot outrank a production monthly. An entitlement with no usable purchase record behind it (or only records with unparsable dates) is UNVERIFIABLE: nothing is written and the webhook answers 200 rather than retrying for ever. Timeouts and errors are UNKNOWN and are retried.
- `_shared/auth.ts` (every Pro gate) and `sync-entitlement` share that resolver, honour gift start dates, and record store evidence. `sync-entitlement` always asks RevenueCat; an unknown answer keeps the DB verdict.
- `revenuecat-webhook` uses the same resolution per user (so a SANDBOX event resolves to production truth) and records evidence. Evidence failure never fails billing.

App (needs a future OTA, not done):
- `lib/serverGrant.ts` honours `creator_pro_from`.
- The cancel flow hides the extension unless the server says eligible. "Too expensive" with no offer now skips the save card.
- New creator messages for `throttled` / `review_required` (7 languages).
- A referral code waits while the email is unverified.

Ops: `scripts/ops/reconcile-sandbox-entitlements.ts` is a dry-run by default and clears only profile Pro that is certainly sandbox-only.

### Review fixes (second commit)

Self-review of PR #80 found ten issues, all fixed:
- the sandbox allowlist no longer trusts `is_internal`;
- the server gate and the app reader fall back to the old columns if `creator_pro_from` is missing, so deploy order or a rollback cannot drop server grants;
- undecided creator reviews lapse after 24 hours and are re-evaluated;
- the referral sweep only visits referees who already qualify;
- an unverifiable RevenueCat state no longer makes the webhook retry for ever;
- mutual referral pairs are refused at link and screened at reward;
- every screened exit is logged;
- the webhook no longer duplicates the tester lookup;
- the extra profile read is gone.

## 3. Policy assumptions (owner, please confirm)

1. **Programmes stack, as today.** One account can hold: one creator offer, the store's own intro trial (Apple/Google enforce one per store account and subscription group), referrer days (max 28 for life), one retention month (paid subscribers only), win-back (dormant only, 30 days per 90) and points weeks. "One free trial" is not a cross-programme rule in the code or docs, so I kept the stacking and tightened each route's own abuse controls. If you want a single cap across programmes, say so.
2. **Retention is for paying subscribers only.** A store free-trial user who cancels is not offered 30 free days. The old copy promised it to anyone on the cancel screen.
3. **The referral qualifying event stays "first real expense"**, as the app promises. A stronger option is built in: set `free_access_policy.referral_qualifying_event = "store_subscription"` and the reward waits for the referee to start a production store trial or subscription. The copy would then need to change.
4. **Default budgets:** 300 gifts/day across all codes, 60/hour per code, 3/day per trusted IP before review. All three are rows in `free_access_policy`.
5. **Sandbox testers:** env allowlist (`REVENUECAT_SANDBOX_ALLOWED_USER_IDS`) only. Add the owner, QA and App Review demo account ids there. For a reviewer account you cannot allowlist, set `REVENUECAT_SANDBOX_POLICY=allow` temporarily.

## 4. Tests run (all local; mocked providers are not live-store tests)

| Command | Result |
|---|---|
| `PGLITE_MODULE=… node scripts/audit/free-access-hardening-smoke.mjs` (real migration bodies, real `anon`/`authenticated`/`service_role` roles) | **30/30 pass**; with `HARDENING=0` it fails at the first behavioural check (anonymous retention `granted`) |
| `EMBEDDED_PG_MODULE=… PG_MODULE=… node scripts/audit/free-access-concurrency.mjs` (real PostgreSQL 18 server in a temp dir, 40 connections) | **6/6 pass**: last seats (30 claims → exactly 5), budget (20 → 3 + 17 throttled), shared device (10 → 1), retention over shared subscriptions, same-account retention ×10, referral 14/7/7 under concurrent expenses |
| `REQUIRE_SQL_SMOKE=1 PGLITE_MODULE=… npx jest __tests__/freeAccessHardeningMigration.test.ts` | 5/5 |
| `PGLITE_MODULE=… node scripts/audit/creator-promos-smoke.mjs` | **Pass** (failed at line 60 before). Now runs on an isolated test clock covering before, at and after launch; the shipped 1 October literal is still asserted |
| `PGLITE_MODULE=… node scripts/audit/creator-risk-smoke.mjs` | Pass |
| `deno run scripts/audit/revenuecat-sandbox-review.ts` (now a desired-behaviour check) | Pass |
| `deno test supabase/functions/_shared/creatorPromoRisk_test.ts` | 3/3 |
| `deno check` on the changed functions and the ops script | Clean |
| 21 targeted Jest suites (creator, referral, retention, entitlement, webhook, trial, i18n) + `proEntitlementResolution` + `freeAccessClient` | All pass (1,012 + 17 new) |
| `npm run test:release` | 23/23 |
| `npx jest` (full) | 22,401 pass; **`swipeLiveContracts` 7 fail only because this worktree's folder name contains "free"**. Its forbidden-words regex matches the rendered image path; nothing else in the rendered screens matches |
| `npx tsc --noEmit` | Clean |

`scripts/audit/creator-abuse-review.mjs` is kept unchanged as the historical reproduction of the old behaviour. It loads only pre-hardening migrations.

### Residual gaps

- **Native evidence (R2) is not implemented.** See §6. Until it is, the cost bound for farming is the budgets and the review queue, not device identity.
- The RevenueCat v1 schema page could not be fetched. The fields used (`is_sandbox`, `period_type`, `ownership_type`, `refunded_at`, `original_purchase_date`) match the existing code and RevenueCat's v1 docs as I know them. Confirm with one read-only lookup of a tester account before deploying.
- A scripted client can still insert an "expense" to qualify a referral. That is bounded by verified identities and the 28-day lifetime cap. Use the `store_subscription` policy if that bound is not enough.
- SQL gates that read `is_pro` directly see a scheduled gift up to 10 minutes late (edge and app readers are exact).
- `creator_promo_consumptions` cannot recover seats consumed by accounts deleted before this migration. Their rows are already gone.
- A store confirmation can still exceed `redemption_limit` (late, real receipts are honoured). Store-side code limits remain the authority for store offers.

## 5. Staged rollout, rollback and read-only verification

Pre-flight (read-only):
1. Re-pull the live bodies of `get_winback_cohort`, `points_redeem`, `redeem_creator_promo_unchecked`, `redeem_creator_promo_screened`, `grant_retention_extension`, `redeem_referral` and `claim_referrer_reward`. Diff them against this migration's base. Never apply over a newer live body.
2. Check that the `creator_promos` trigger order is unchanged: `trg_guard_*` before `trg_protect_*` on `profiles`.
3. **RevenueCat** → Project settings → General → "Allow testing entitlements…". Currently unverified; the default is Anybody. Recommend "Allowed App User IDs only", listing the owner, QA and Review demo ids (the same ids as `REVENUECAT_SANDBOX_ALLOWED_USER_IDS`). Restricting it removes existing sandbox-granted entitlements in RevenueCat.
4. Confirm secrets are present (names only, never values): `REVENUECAT_SECRET_API_KEY`, `CREATOR_PROMO_RISK_SECRET`. Confirm `CREATOR_PROMO_TRUST_PROXY_IP` is `true` only if the proxy is verified to overwrite `x-real-ip`.
5. Check Apple offer codes and Play offers per code. Offer codes and developer-determined Play offers do not follow intro-offer eligibility, and local `*_verified` flags are not evidence of store configuration.

Apply (each step needs the owner's go-ahead):
1. Rehearse on a staging branch: run the PGlite and concurrency suites against a staging copy, then apply by name (`free_access_hardening`) via MCP `apply_migration`. Never `supabase db push`.
2. Deploy `revenuecat-webhook`, `sync-entitlement`, `creator-promo-redeem`, `winback-feedback`, `promo-end-reconcile` and every function importing `_shared/auth.ts`.
3. Set `REVENUECAT_SANDBOX_POLICY` (default `allowlist`) and `REVENUECAT_SANDBOX_ALLOWED_USER_IDS`.
4. Run `scripts/ops/reconcile-sandbox-entitlements.ts` as a dry run. Apply only with explicit approval.
5. Optionally run `select public.sweep_pending_referrer_rewards(200)`. It pays referrers whose referees already qualified, and sends their pushes.
6. App changes ship in a later OTA: `docs/deploy/ota-safety.md`, `npm run ota:prepare` / `ota:publish`, `npm run test:release`, a native-runtime compatibility check, and a test on a compatible release device. Old builds keep working: the server refuses an ineligible retention offer and they show their existing error alert.

Verify after apply (read-only):
- Function owners, `search_path` and EXECUTE grants: the smoke suite's privilege query, run against production.
- No client privilege on the new tables.
- `select * from creator_promo_abuse_monitor`.
- `cron.job` contains `activate-due-creator-gifts` and `prune-free-access-evidence`.
- `store_subscription_evidence` rows appear after renewals.
- Count of `profiles` with `creator_pro_from > now()` and `is_pro` = 0.
- Device acceptance on a compatible release build: a paid subscriber sees the offer and is granted; a trial user sees no offer; a creator gift scheduled for later shows no Pro until its start; a sandbox tester on the allowlist gets Pro; a non-tester sandbox purchase does not.

Rollback: re-create the previous bodies listed in the migration header (re-pull live first). Drop `trg_referral_reward_on_expense`. Re-create `trg_points_on_referral_granted` only if you want link-time points back. The new tables can stay. Do not drop `creator_pro_from` while any gift is scheduled.

## 6. Native provisioning still required (not done, nothing faked)

Stronger device evidence for R2 needs a **new native build** (not OTA-able):
- **iOS App Attest:**
  - the App Attest capability and entitlement (`com.apple.developer.devicecheck.appattest-environment = production`);
  - a native module or config plugin for `DCAppAttestService`;
  - server verification of the attestation (Apple certificate chain, `rpIdHash` for the Team ID and bundle id, nonce) and of each assertion (stored public key and monotonically increasing counter).
- **Android Play Integrity (Standard API):**
  - a Google Cloud project linked in Play Console;
  - a service account whose credentials are stored as an edge secret;
  - a native module;
  - server `decodeIntegrityToken` with the request hash bound to the action.
- **Shared server pieces:** single-use challenges bound to user + action + expiry, with replay rejection; key storage keyed by user and installation. Treat the result as one risk signal, not proof of one person. Web, unsupported and shared devices keep today's path: budgets plus the review queue (undecided reviews lapse after a day).

Apple documents DeviceCheck and App Attest as fraud reduction, not as unique identification of a person.
