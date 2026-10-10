# Billing truth: who writes Pro, what the 10 Oct data really says, and what changed

Prepared 11 Oct 2026 from code and the 10 Oct data pack (`stash-data-2026-10/s1-billing`). No production access was used: everything that must run against production is a file listed in section 8.

## 1. The short version

- **The database mostly agrees with RevenueCat once you stop reading `created_at` as a purchase date.** RevenueCat's four active subscriptions line up with the four live-looking mirror rows by *expiry date*, to the day (section 2). The NGN row is real, not stale.
- **There have been no new paying customers for at least 28 days.** RevenueCat's last-28-day revenue is GBP 20; the three renewals in the pack sum to GBP 19.5. That, not a tracking fault, is why `subscription_started` is silent since the summer. The "two payers who appeared 9 Sep and 3 Oct" in the audit are renewals whose mirror row was re-created on those days.
- **Real bugs found and fixed** (code + tests + one migration file): the sync/Pro-gate backfill never wrote `pro_plan`, nothing ever set `subscription_tier='pro'` for a monthly or yearly payer, the app and the edge gate disagreed on what counts as Pro (`status`), side effects of a replayed webhook event were not guarded, billing analytics had no renewal/cancel/refund/product-change events and no environment, `paywall_viewed` could go out with no trigger and never carried `offering`, and four lapsed users' "Stash AI Pro" bill rows from June–July (left behind by the pre-September webhook, which removed the row on EXPIRATION but never on CANCELLATION) still reserve about GBP 6.99 a month each in safe-to-spend.
- **Not bugs:** the drop in `sync-entitlement` calls (section 5), and `store_subscription_evidence` being empty is *explained but not yet proven* (section 4).

## 2. Reconciling RevenueCat to the database

| RevenueCat (10 Oct dashboard) | Database mirror row | Match basis | Confidence |
|---|---|---|---|
| `a4fc…348d` monthly £6.99, latest renewal 7 days ago, expires in **24 days** | `2c5e43fb8c` £6.99 monthly, next due **3 Nov**, row created 3 Oct | expiry 10 Oct + 24 d = 3 Nov; the "created 3 Oct" is the renewal day | high |
| `3a3f…e1e5` renewals £5.34 / £5.39 / £5.55 (a non-GBP storefront converted), expires in **10 days** | `e23f56faa7` **9,900 NGN** monthly, next due **20 Oct** | ₦9,900 ≈ £5.34–5.55 at 0.00054–0.00056; expiry 20 Oct | high |
| `04ba…e0d9` monthly £6.99, latest renewal 22 days ago, expires in **8 days** | `ab767c80d5` £6.99 monthly, next due **18 Oct** | expiry 18 Oct | high |
| (not in the recent-transaction list; "likely the yearly") | `06230bf29f` £44.99 **yearly**, next due 13 May 2027 | the fourth active subscription | medium (confirm in the export) |
| `5e68…d110` £6.99 renewals, **expired 2 days ago** | none of the 13 rows has an 8 Oct due date | unmapped | ask (section 8) |
| `0f8d…6146` one £6.99 purchase ~3 months ago, never renewed | `9763a5c60f` £6.99 GBP, next due 28 Jul (stale) | plausible (July) | medium |

Consequences:

- The NGN row is a real subscription, priced in its own storefront currency. The app writes the storefront price and currency (`syncStashProSubscription`), which is why it reads 9,900. Do not delete it.
- 4 active rows = 4 active subscriptions; the normalised MRR from the database markers is **£23.18** (`6.99 + 6.99 + 9,900 NGN × 0.00055 + 44.99 / 12`) against RevenueCat's **£25**. The £1.82 gap is FX and rounding on the NGN and yearly lines; RevenueCat's own figure wins, and `scripts/ops/payer-report.ts --rc-mrr 25` prints the difference every time.
- **`recurring_payments.created_at` is when the row was last (re)created, not when someone paid.** The app deletes the row when the account is not renewing (`willRenew === false`), not Pro, or Lifetime, and re-creates it later. Dropping the audit's "two new payers (9 Sep, 3 Oct)" claim: RevenueCat lists both as renewals.
- A mirror row is written for **any** RevenueCat entitlement the device holds, promotional ones included. It is not proof of payment, and `profiles.is_pro` / `subscription_*` are not payer markers either (`scripts/send_promo_ending_email.sql` says the same). Only RevenueCat is revenue truth.

## 3. Every way the entitlement columns are set and cleared

| Writer | Sets | Clears | Notes |
|---|---|---|---|
| `revenuecat-webhook` (service role) | `is_pro`, `subscription_status='active'`, `subscription_current_period_end`, `pro_plan` (now also `subscription_tier='pro'`), mirror row in `recurring_payments` + `subscriptions` | non-Pro state: `is_pro=false`, `inactive`, plan null, tier `free`, mirror rows removed | State is **re-read from RevenueCat per user**, never taken from the event, so a replay or an old expiry cannot grant or revoke (`2459511e`). Before 7 Sep (`63444599`) the handler was event-driven: EXPIRATION cleared Pro **and deleted the `recurring_payments` row**, but CANCELLATION only set `is_pro = accessStillActive` and left the row (and never touched the `subscriptions` row at all) |
| `sync-entitlement` and every Pro gate (`reconcileProEntitlement`) | `is_pro`, `active`, period end (now also `pro_plan`, tier) when RevenueCat says Pro and the DB is behind | **never clears**: an unknown or non-Pro answer keeps the DB verdict | Clearing is the webhook's and the nightly job's job |
| App `syncToSupabase` (client) | tries `is_pro`/`status`/period end | n/a | **Silently no-op'd** for authenticated users by `guard_profile_entitlement_columns` (20260610000000). Kept as a hint. The mirror-row writes in the same function do land (own rows) |
| Client `syncStashProSubscription` | mirror row (storefront price + currency, `expirationDate` as next due) | deletes the mirror row when not renewing / not Pro / Lifetime | `created_at` therefore tracks re-creation |
| Server-grant triggers: `protect_referral/points/retention/family/creator_pro_window` | `is_pro=true`, `status='active'` (if not already active/trialing/past_due), period end ≥ window; creator and referral RPCs also set tier `pro` | windows expire; the nightly `reconcile-stale-pro` cron (prod-only, not in the repo) clears `is_pro` once the period end has passed | A row with **no period end is never expired by anything** |
| August all-Pro promo (migrations 20260731100000 → 20260823120000; `promo-end-reconcile` on 1 Oct) | `is_pro`, `active`, tier `pro`, `referral_pro_until` = promo end | reverted 1 Oct from a snapshot, or healed from RevenueCat | Deliberately **preserved** open-ended comped Pro rows (`20260731101500`); `restoreProfile` restores snapshot rows verbatim |
| `scripts/ops/reconcile-sandbox-entitlements.ts` | – | sandbox-only Pro (manual, owner) | |

### Why `subscription_tier` read `free` on payers
Nothing wrote `pro` for a monthly/yearly payer: the webhook never wrote the column except for Lifetime, the backfill likewise, and the client cannot. Referral/promo/creator grants and Lifetime did set `pro`, so the column meant "granted" more than "paid" (a sentence `send_promo_ending_email.sql` already records). **No app or edge-function code reads it** (`promo-end-reconcile` only copies it). Fixed at the source: both server writers now use one `entitlementProfilePatch()` (tier `pro` when RevenueCat confirms access, `free` when it does not), and the migration backfills the four live payers.

### Why `pro_plan` was null on `06230bf29f` (the yearly)
`pro_plan` shipped on 7 Sep unbackfilled and only the webhook wrote it; this account's last event predates that and the backfill (the only path that reaches it between events) never wrote the plan. Fixed in the shared patch; backfilled by the migration from the bill row's frequency (never overwriting an existing plan).

### The `948d4f83c5` pattern (is_pro true, status `inactive`, tier `free`, no period end, no source)
Nothing in the current write paths can produce this shape: the webhook writes status and flag together, sync writes `active`, the client is no-op'd, and every trigger forces `active`. What can: **a manual `is_pro=true` on an account whose other columns were still defaults**, and the August promo explicitly preserved such "open-ended comped Pro" rows. `0a96f2e9b8` (internal) has the same shape. This is a **hypothesis from code**: `open-ended-pro-flags.sql` shows each row beside its `promo_aug2026_snapshot` row and settles it.

What the shape does today (verified in code, now covered by `profileEntitlementParity.test.ts`):

| Reader | Treats it as |
|---|---|
| edge Pro gate (`profileEntitlementActive`) | **free** (needs status active/trialing/past_due), RevenueCat has nothing |
| SQL gates that read `is_pro` directly (`create_sub_goal`, `goal_chat_fetch`) | Pro |
| the app (before this change) | **Pro**: it ignored `status`, so the person saw Pro features that returned 402 |

The app now applies the server's rule (`lib/profileEntitlement.ts`), so app and edge agree: free. **Decision for the owner:** if `948d4f83c5` is a deliberate comp, set `subscription_status='active'` (statement in `open-ended-pro-flags.sql`) and all three readers agree on Pro; if it is a leftover, clear it. I did not touch the account.

### Stale mirror rows (the four lapsed June–July users)
Mechanism, from the pre-7-Sep webhook (`git show 63444599^:supabase/functions/revenuecat-webhook/index.ts`): EXPIRATION deleted the bill row, CANCELLATION did not, and a subscription that ends by refund or an immediate cancel arrives as a CANCELLATION with access already over, so Pro was switched off and the row stayed. Three of the four stale rows belong to subscriptions that lapsed after 3, 6 and 13 days, the shape of a refund or early cancel. **That fit is circumstantial, not proven** (the RevenueCat export will show the cancel reason). The current handler is state-based and clears the rows on any event that leaves the account not Pro (`revenuecatWebhookReplay.test.ts` covers a refund). The rows left behind are removed by the migration (strict predicate: due date more than 3 days ago **and** the owner is not Pro now; only `name='Stash AI Pro'`, `source='stash_pro'`; the matching `subscriptions` rows are deactivated). They are not harmless: the bill reserve in safe-to-spend counts them.

## 4. `store_subscription_evidence` has 0 rows

**What writes it.** `public.record_store_subscription_evidence` (migration `20261008150000`, applied to production on 8 Oct as version `20261008020237`), called from exactly two places: `revenuecat-webhook` (`syncCurrentEntitlement`, after every state event) and `_shared/auth.ts` (`reconcileProEntitlement`, whenever it asks RevenueCat: `sync-entitlement` always, other Pro gates only when the DB is not already Pro). It is service-role only and refuses sandbox, promotional and family-shared records by design. History: `git log -S store_subscription_evidence` → `fb9edffa`, `d490670e` (8 Oct), nothing else.

**Is the code path broken? No, as far as tests can show.** `billingEntitlementWriters.test.ts` takes a production App Store monthly record from the RevenueCat pack through `resolveRevenueCatSubscriber`, checks every key the SQL reads exists and satisfies the table's CHECKs, and the existing `free-access-hardening-smoke.mjs` (30 checks, real Postgres) exercises the RPC. Webhook v59 and sync-entitlement v33 are byte-identical to `origin/main`, so the deployed code is the tested code.

**Why 0 rows, ranked:**
1. **Nothing has reached it yet.** Functions deployed 8 Oct 12:33 UTC. The four payers' next renewals are 18 Oct, 20 Oct and 3 Nov (the yearly: May 2027), so no webhook event has arrived for them. `sync-entitlement` records evidence only when a RevenueCat-Pro device opens the app; 25 calls a day exist, but the edge logs carry no user id, so we cannot tell payers from creator trials/internal testers (whose RevenueCat records are promotional or sandbox, which never become evidence). The only webhook events since the deploy that the pack names are the 9 Oct creator-trial BILLING_ISSUE / CANCELLATION / EXPIRATION: an expiry writes *absence* (deletes), not a row.
2. A failing write (RPC error) logged only as a `console.warn`. Now surfaced: the sync-entitlement response and log line carry `evidence: recorded | absent | failed | not_attempted` and `revenuecat: ok | unknown | skipped`.
3. RevenueCat unreachable from `sync-entitlement` (`revenuecat: "unknown"`): the function would still answer 200, indistinguishable from success before this change. The webhook's 200s on 9 Oct (it re-reads RevenueCat before answering) show the key and endpoint work from the same code.

**To settle it** (section 8): the function-log search for `store evidence not recorded` / `RevenueCat state unknown`, then `scripts/ops/rc-reconcile.ts --record-evidence`, which runs the same resolver for every Pro-flagged account and writes the table (one-off backfill, owner go-ahead). It is **not dead code**; it should fill itself at the next renewals and every sync after deploy.

## 5. `sync-entitlement`: 138 → 75 → 32 → 25 a day (6–9 Oct): expected, not a regression

- `lib/subscription.ts` and `hooks/useSubscription.ts` have **not changed since 5 Oct** (only analytics and a goals tweak). The 8 Oct commits (`fb9edffa`, `d490670e`) touched the edge function (4 lines), `_shared/auth.ts`, `_shared/revenueCatState.ts` and the webhook. The deployed functions equal `origin/main`.
- The client pings the function whenever **RevenueCat reports Pro on the device**, once per forced status read; `useSubscription` forces one on mount, every foreground and after every purchase/restore. A free device never pings; server-granted Pro (promo, referral, creator gift) is invisible to RevenueCat and never pings. Volume therefore follows how many RevenueCat-Pro devices open the app: four payers, creator trials/gifts and internal testers.
- A failing function would not *reduce* calls (a forced read always calls; the client restores its TTL on error and retries the rest); all calls were 200 apart from one 401.
- The 6–7 Oct peak matches owner/internal testing around the 2.3.x OTAs, but the logs cannot prove it. `entitlementSyncCallers.test.ts` pins purchase → sync, restore → sync, foreground → sync, so a real regression fails a test; the sandbox run (section 7 of the sandbox doc) is the live check.

## 6. Webhook: replay, ledger, analytics

**Replay.** The entitlement write was already idempotent (re-read from RevenueCat). The side effects were not: PostHog events, the cancellation email and the creator-ledger calls ran on every delivery. New `revenuecat_webhook_events` ledger (migration `20261010152555`): the webhook *claims* the event id before side effects; a duplicate answers 200 and does nothing, one being processed answers 503 so RevenueCat retries after it, an abandoned attempt (60 s lease) is retried. If the migration is not applied, or the claim fails, the webhook behaves exactly as before and logs `event ledger unavailable`. Proven in `revenuecatWebhookReplay.test.ts` (9 tests) and, for the SQL itself, `scripts/audit/billing-truth-smoke.mjs` (24 checks, real Postgres). PostHog also dedupes on a deterministic `uuid` derived from the RevenueCat event id, so even the unguarded path cannot double-count there.

The ledger is also the first record of **every** delivery (type, environment, store, product, price, whether it was one of our accounts), including RENEWALs, which nothing stored before. Events for anonymous RevenueCat ids are recorded with `app_user_id_kind='anonymous'` and `user_id` null (the handler has always skipped them; it now says so in the log).

**Analytics: what emits what.** Only `revenuecat-webhook` emits `subscription_expired` and `subscription_billing_issue` (since 3 Jul, `5b210582`; they appear Aug–Oct, so PostHog capture works). The same function already emitted `subscription_started`, `trial_started`, `trial_converted`. The client emits its own `subscription_started` / `free_trial_started` from the paywall and the onboarding offer. Why started/trial are silent since the summer:

1. **No one has started a subscription**: 28-day revenue GBP 20 = three renewals; the only recorded new purchase is ~3 months old. Strong.
2. **No renewal event ever existed**: `RENEWAL` produced nothing except `trial_converted` for a trial's first charge, so "renewal doesn't fire" is a gap, not a fault. Added `subscription_renewed`.
3. **Unexplained:** at least three subscriptions started 21–29 Jul by their bill-row dates (after the webhook analytics shipped on 3 Jul) and left no `subscription_started` either. Candidate: the INITIAL_PURCHASE arrived under an anonymous RevenueCat id and was skipped (`isSupabaseUserId`). The ledger records every skipped delivery from now on, and the RevenueCat webhook delivery history (section 8) answers it for July.

**New server-side events** (all keyed on our user id as `distinct_id`, timestamped with the store event time):

| RevenueCat event | PostHog events |
|---|---|
| INITIAL_PURCHASE / NON_RENEWING_PURCHASE | `subscription_started` (+ `trial_started` when `period_type=TRIAL`) |
| RENEWAL | `subscription_renewed` (+ `trial_converted` on a trial's first charge) |
| CANCELLATION | `subscription_cancelled`, or `subscription_refunded` when `cancel_reason=CUSTOMER_SUPPORT` (never both) |
| EXPIRATION | `subscription_expired` |
| BILLING_ISSUE | `subscription_billing_issue` |
| PRODUCT_CHANGE | `subscription_product_changed` |

Properties, whitelisted in `_shared/revenueCatAnalytics.ts` and nothing else: `source`, `rc_event_type`, `rc_event_id`, `environment` (`production`/`sandbox`/`unknown`), `product_id`, `new_product_id`, `plan`, `store`, `period_type`, `price` + `currency` (the buyer's currency; RevenueCat's USD figure only ever labelled `USD`), `is_trial_conversion`, `cancel_reason`, `expiration_reason`. This is the one deliberate exception to "never send a price to PostHog" (the client keeps it). **Existing dashboards** that count `subscription_started` mix the client's and the webhook's events: filter on `properties.source = 'revenuecat_webhook'` (or its absence for client events), and exclude `environment = 'sandbox'`.

## 7. Paywall funnel

12 of 26 views had no trigger because `trigger` was optional on `ProPaywallModal`, `openPaywall()` took an optional key, and nine screens and `ProBadge` passed none. `trigger` is now required at the type level (`ProPaywallModal`, `openPaywall`, `openGlobalPaywall`); all 14 callers name one (`pot_limit`, `goal_limit`, `shared_goal`, `shared_goal_join`, `export`, `profile_plan`, `cashflow`, `manual_bank`, `ai_whisper`, `pro_badge`, `pro_gate`, `dashboard_widget`, `bank_import`, `atlas_chat`); a caller that gets past the types is sent as `unspecified`, never null. `offering` was "always null" because **it was never sent**: only `arm` (the same value) was. `paywall_viewed`, `subscription_started` and `free_trial_started` now carry `offering`; `paywall_viewed` adds `offering_status` (`loaded` / `unavailable` / `expo_go`) so a null says why. Guards: tsc, plus a source test that no `<ProPaywallModal>` lacks `trigger` and no `openPaywall()` is empty. The `/upgrade` route already passed `'upgrade'`.

## 8. What the main session must run, deploy or approve

**Approve and apply (production):**
1. Preview first: `scripts/ops/sql/billing-truth-preview.sql` (expect 4 tier + 4 plan-or-fewer rows and 4 stale bill rows). Then apply `supabase/migrations/20261010152555_billing_truth.sql` by name (never `supabase db push`; check by migration name that it is absent first).
2. After the migration, deploy **`revenuecat-webhook`** and **`sync-entitlement`** from this branch (they carry `_shared/revenueCatState.ts`, `_shared/revenueCatAnalytics.ts`, `_shared/auth.ts`). Diff each live function against `origin/main` before replacing it (S8 showed v59 / v33 equal main on 10 Oct). Other functions that import `_shared/auth.ts` need no redeploy: the only change there is the backfill columns plus an evidence outcome, harmless on old copies. `POSTHOG_PROJECT_API_KEY` must exist (the Aug–Oct `subscription_expired` / `subscription_billing_issue` events prove it does).
3. The app changes (`lib/profileEntitlement.ts`, `serverGrant`, paywall triggers/offering, analytics) need an OTA through `docs/deploy/ota-safety.md` and a compatible-device test. Not prepared or published here.

**Run read-only:** `payer-signals.sql` → JSON → `node scripts/ops/payer-report.ts payer-signals.json --rc-mrr 25 --rc-subs 4`; `rc-reconcile.ts` (Deno, read-only) → `--rc-facts`; `payer-events.sql` once the ledger has data; `open-ended-pro-flags.sql`.

**Owner decisions:** `948d4f83c5` (comp or leftover); whether to run `rc-reconcile.ts --record-evidence` once to backfill evidence; allowlist your sandbox tester before the device test (the sandbox doc, step 0).

**Data requests** are appended to `stash-data-2026-10/REQUESTS.md`: RevenueCat webhook delivery history (event types, id formats, response codes, July), function-log counts for evidence/RevenueCat-unknown lines, the snapshot rows for the two open-ended accounts, the RevenueCat export (and which account is `5e68…d110`), `cron.job` for `reconcile-stale-pro`, and the grants/definition of the evidence RPC.
