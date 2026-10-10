# Billing sandbox test: owner device script (iOS sandbox tester + Android licence tester)

Prepared 11 Oct 2026. One run covers **purchase → relaunch → renewal → cancel → restore → expiry → refund** and says what to see in the app, RevenueCat, the database and PostHog after each step. It needs the billing-truth migration and the two edge functions deployed first (`docs/ops/billing-entitlement-writers-2026-10.md`, section 8); without them the ledger and the new PostHog events do not exist and steps are marked where that matters.

This is a **sandbox** test: no money moves. It cannot prove the production path (store evidence is written for production purchases only; see the last section).

## 0. Before you start

**Who runs what.** You hold the devices. Anything marked *main session* is a query or a secret change the main session runs for you; paste the tester's user id into the placeholders.

1. **Tester account.** Create or choose a *throwaway Stash account* (a fresh email) for the test, not your own. Sign in to it on the device. *Main session* finds its id:
   `select id, email, created_at from auth.users where email = '<TESTER_EMAIL>';` — call it `<TESTER_USER_ID>`.
2. **Allow sandbox for that account.** By design the server **ignores sandbox purchases for everyone except an allow-listed tester** (`REVENUECAT_SANDBOX_POLICY` defaults to `allowlist`; `docs/reviews/free-access-hardening-2026-10-08.md`). Without this step a sandbox purchase makes the app show Pro on the device but the server stays free, and every check below fails for the wrong reason. *Main session:* add `<TESTER_USER_ID>` to the `REVENUECAT_SANDBOX_ALLOWED_USER_IDS` secret (comma-separated, keep existing ids), and **remove it again after the test**.
3. **Builds.** iOS: TestFlight build of the current release (TestFlight purchases are sandbox). Android: an installed Play testing-track build (Alpha vc20/vc21), not a sideload. Both must be a build that includes the app changes in this branch for the `offering` / trigger checks; the server checks work on any build.
4. **iOS sandbox tester.** App Store Connect → Users and Access → Sandbox → add a tester (an email that is not a real Apple ID). On the iPhone: Settings → App Store → Sandbox Account → sign in with it. Sandbox renewals are accelerated: **1 month = 5 minutes, at most 6 renewals**, then the subscription expires.
5. **Android licence tester.** Play Console → Settings → Licence testing → add the Gmail on the device. Test subscriptions renew every **5 minutes** (monthly), at most 6 times; purchases show "test card, always approves".
6. **Record the start time** (your clock and timezone). Every query below filters on it: replace `<T0>` with an ISO time shortly before you begin, e.g. `2026-10-12 09:00+01`.
7. **Baseline (main session).** Run the queries in the "SQL" block below once and note that the account has no Pro, no bill rows, no ledger rows.

### SQL (main session; read-only; replace the placeholders)
```sql
-- A. profile entitlement
select is_pro, subscription_status, subscription_tier, pro_plan, subscription_current_period_end
  from public.profiles where id = '<TESTER_USER_ID>';
-- B. bill rows the app/webhook mirror
select 'recurring' as t, name, amount, currency_code, frequency, next_due_date::text as due, created_at
  from public.recurring_payments where user_id = '<TESTER_USER_ID>' and source = 'stash_pro'
union all
select 'subscriptions', merchant, amount, currency_code, cycle, next_billing_date::text, null
  from public.subscriptions where user_id = '<TESTER_USER_ID>' and merchant = 'Stash AI Pro';
-- C. store evidence (production purchases only: expect NO row for sandbox, that is correct)
select store, product_id, period_type, paid, active_until, observed_at
  from public.store_subscription_evidence where user_id = '<TESTER_USER_ID>';
-- D. webhook ledger (needs the migration): every delivery, once
select event_type, environment, store, product_id, period_type, event_at, attempts, processed_at
  from public.revenuecat_webhook_events where user_id = '<TESTER_USER_ID>' and event_at > '<T0>' order by event_at;
```
### HogQL (main session; PostHog project 156279)
```sql
-- P1. server-side billing events for the tester (webhook)
select timestamp, event, properties.rc_event_type, properties.environment, properties.product_id, properties.plan,
       properties.price, properties.currency, properties.period_type, properties.cancel_reason, properties.rc_event_id
  from events
 where distinct_id = '<TESTER_USER_ID>' and properties.source = 'revenuecat_webhook' and timestamp > toDateTime('<T0>')
 order by timestamp
-- P2. the app's own funnel events for the tester
select timestamp, event, properties.trigger, properties.offering, properties.offering_status, properties.arm, properties.product_id
  from events
 where distinct_id = '<TESTER_USER_ID>' and event in ('paywall_viewed','subscription_started','free_trial_started','purchases_restored')
   and timestamp > toDateTime('<T0>')
 order by timestamp
```
(PostHog can take a minute or two; refresh before calling anything missing.)

### Edge-function logs (main session)
Search the function logs for the tester window: `revenuecat-webhook` lines `duplicate event ignored`, `event for a non-user app_user_id skipped`, `event ledger unavailable`; `sync-entitlement` lines `[sync-entitlement] {"isPro":…,"revenuecat":…,"evidence":…,"backfilled":…}`. These need the new functions.

## 1. Purchase

**Do (iOS):** on the free tester account open a gated feature (e.g. create a 4th pot, or Profile → Plan). Note which gate you used. Pick **Monthly**, confirm with the sandbox account ("[Environment: Sandbox]" is shown on the Apple sheet). **Android:** same flow; the Play sheet shows the test card.

| Where | Expect |
|---|---|
| App | Purchase sheet closes, Pro welcome screen, gated feature unlocks, Plan row says Pro. Open **Cashflow** (a Pro-only server gate): it loads instead of showing a paywall / 402 |
| RevenueCat → Customers → the tester | entitlement `stash_ai_pro` **active**, transaction environment **Sandbox**, store App Store / Play Store |
| SQL A | `is_pro = true`, `status = active`, `tier = pro`, `pro_plan = monthly`, period end ≈ now + 5 min |
| SQL B | exactly **one** `recurring` row (amount = the storefront price, e.g. 6.99 or the intro price, frequency monthly) and one `subscriptions` row |
| SQL C | **no row** (sandbox never becomes store evidence) |
| SQL D | one `INITIAL_PURCHASE`, `environment = sandbox`, `processed_at` set, `attempts = 1` |
| P1 | `subscription_started` with `environment = sandbox`, `product_id`, `plan = monthly`, `price` + `currency`, `rc_event_type = INITIAL_PURCHASE`; if the offer had a trial, also `trial_started` |
| P2 | `paywall_viewed` with a **non-null `trigger`** (the gate you used) and **`offering` = the offering id** (`default` or `monthly_only`); then `subscription_started` from the app (trigger, offering, no price) |
| Logs | `[sync-entitlement] {"isPro":true,"revenuecat":"ok","evidence":"absent","backfilled":false or true}` (`absent` is right for sandbox) |

**Fail signals:** Pro on the device but SQL A free → step 0.2 (allowlist) was missed, or the webhook did not run; `trigger` null or `unspecified` → a paywall caller without a trigger; `offering` null with `offering_status = unavailable` → RevenueCat gave the app no offering.

## 2. Relaunch

**Do:** force-quit the app, reopen. Then switch on airplane mode, force-quit, reopen (offline), then turn it off.

| Where | Expect |
|---|---|
| App | Pro persists online and offline (last-known Pro cache); no paywall flashes; no second "Pro welcome" |
| SQL B | still exactly **one** row per table (no duplicates) |
| SQL D | no new `INITIAL_PURCHASE`; any `RENEWAL` is step 3 |
| Logs | one more `[sync-entitlement]` line per foreground (this is the call volume: one per forced status read on a RevenueCat-Pro device) |
| P2 | no new `subscription_started` |

## 3. Renewal (wait ~5 minutes after the purchase, app can stay open)

| Where | Expect |
|---|---|
| RevenueCat | a second transaction, renewal |
| SQL A | period end moved ~5 min on; still `pro` / `monthly` |
| SQL B | the `due` date moved; still one row |
| SQL D | a `RENEWAL`, sandbox, `processed_at` set |
| P1 | `subscription_renewed` (and **no** `subscription_started`) |

Let it renew once or twice, then continue.

## 4. Cancel (turn off auto-renew)

**Do (iOS):** Settings → Apple ID → Subscriptions (sandbox) → Stash AI Pro → Cancel. **Android:** Play Store → Profile → Payments & subscriptions → Subscriptions → Cancel. Cancel *during* a paid period.

| Where | Expect |
|---|---|
| App | **Still Pro until the period ends**; Customer Center / Profile shows it will not renew; you receive the "subscription cancelled" email at the tester's address |
| RevenueCat | entitlement active, "will not renew" |
| SQL A | still `is_pro = true` until the period end |
| SQL B | the app may remove its bill row once it sees the account is not renewing; the webhook leaves the entitlement alone until expiry |
| SQL D | `CANCELLATION` (sandbox) processed once |
| P1 | `subscription_cancelled` with `cancel_reason = UNSUBSCRIBE` (not `subscription_refunded`) |

## 5. Restore

**Do:** delete the app and reinstall (or sign out and back in as the tester), then Profile → Plan (Free) → paywall → **Restore purchases** (also try Customer Center → Restore). Do this while the subscription is still within its period.

| Where | Expect |
|---|---|
| App | "Restored!", Pro again |
| P2 | `purchases_restored` with `surface` and `result = restored` |
| Logs | a `[sync-entitlement]` call right after |
| SQL D | **no** new `INITIAL_PURCHASE` (a restore on the same account is not a purchase); a `TRANSFER` only if the store receipt had moved between RevenueCat ids |
| SQL B | still one row per table |

Restore with **nothing to restore** (a second, never-subscribed Apple sandbox account): "No subscription found", `result = nothing_to_restore`, still free.

## 6. Expiry

**Do:** leave the cancelled subscription to run out (≤ 5 min), or let it hit the renewal cap.

| Where | Expect |
|---|---|
| App | Back to free after the next foreground (Pro features gated; paywall offered) |
| RevenueCat | entitlement inactive |
| SQL A | `is_pro = false`, `status = inactive`, `tier = free`, `pro_plan` null, period end = when it ended |
| SQL B | **no rows** in either table (this is the bug the migration backfills for old rows) |
| SQL C | no row (and an old row would be deleted: absence is authoritative) |
| SQL D | `EXPIRATION` processed once |
| P1 | `subscription_expired` |
| Server gate | **Cashflow** (Pro-only) now shows the paywall / answers 402 |

## 7. Refund

- **Android (testable):** Play Console → Order management → find the tester's test order → **Refund** (and revoke access if offered). Expect `CANCELLATION` with `cancel_reason = CUSTOMER_SUPPORT` and then Pro off within minutes: SQL A free, SQL B empty, P1 `subscription_refunded` (**not** `subscription_cancelled`). Without a deploy of the new functions the old behaviour is the stale-row bug.
- **iOS sandbox cannot be refunded** (Apple offers no sandbox refund). Refund handling for iOS is covered by unit tests (`revenuecatWebhookReplay.test.ts`, `revenueCatAnalytics.test.ts`) and is verified live only on the first real refund. Do not mark it "tested".

## 8. Replay (optional, needs the RevenueCat dashboard)

In RevenueCat → Integrations → Webhooks, open an event from this test and **resend** it. Expect: webhook answers 200, log line `duplicate event ignored`, SQL D unchanged (`attempts` still 1), P1 shows **no second event** for that `rc_event_id`, no second email. If the dashboard offers no resend, skip; the guarantee is covered by `revenuecatWebhookReplay.test.ts` and `scripts/audit/billing-truth-smoke.mjs`.

## 9. After the test

1. **Main session removes the tester from `REVENUECAT_SANDBOX_ALLOWED_USER_IDS`.**
2. The tester account can stay (its ledger rows are `environment = sandbox` and the payer report excludes sandbox); or delete it from the app.
3. Fill in the results table and hand it back:

| Step | iOS pass/fail + note | Android pass/fail + note |
|---|---|---|
| 1 Purchase | | |
| 2 Relaunch (online / offline) | | |
| 3 Renewal | | |
| 4 Cancel | | |
| 5 Restore (and nothing-to-restore) | | |
| 6 Expiry | | |
| 7 Refund | n/a (not testable) | |
| 8 Replay | | |

## What this cannot prove: production evidence

`store_subscription_evidence` is written only for **production** records (sandbox, promotional and family-shared are refused on purpose), so this run proves the sandbox path, the ledger, the analytics and the cleanup, not the evidence table. The production check is free and needs no purchase: after the deploy, the live payers' **renewals** (`ab767c80d5` 18 Oct, `e23f56faa7` 20 Oct, `2c5e43fb8c` 3 Nov) arrive as production `RENEWAL` webhooks. Each should leave a `revenuecat_webhook_events` row (`environment = production`), a `subscription_renewed` event in PostHog, and a `store_subscription_evidence` row (`paid = true`, `period_type = normal`, `store = app_store`). If the main session wants it sooner, `scripts/ops/rc-reconcile.ts --record-evidence` runs the same resolver for every Pro-flagged account now.
