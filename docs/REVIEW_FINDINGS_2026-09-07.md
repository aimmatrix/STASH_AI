# Review of the 4–7 Sept 2026 change batch

Scope: commits `617a6991~1..HEAD` (monetisation readiness, security lock-down, per-function cron bearers, runway/money-dates, chat redesign, plan onboarding), plus the live Supabase project. Finders: logic, money/entitlement, state/data, security, i18n, dead code, UI. Every finding below was re-read in the code by the reviewer before it was kept; the "refuted" list at the end is the noise that was dropped.

## Live infrastructure (checked against prod, not the repo)

- **Cron fleet: fixed and confirmed.** Every HTTP cron job returned 401 from about 2 Sept until 22:00 UTC on 6 Sept. All fourteen cron functions were redeployed at 22:02 UTC with the database-read `cronAuth` (live bundle diffed against the repo: identical). Every scheduled firing since then has returned 200 (lifecycle-push, notify-*, challenge-daily-eval, family-pro-reconcile, 22:10 UTC 6 Sept through 12:30 UTC 7 Sept).
- Migrations `planned_cashflows`, `lockdown_anon_rpc_grants`, `per_function_cron_bearers` are applied live.
- `refund_atlas_message` and `rate_limit_hit` are service_role-only live (the lock-down regression was corrected in `b39f96bc`).
- Sentry, 7 days: two unresolved issues, both single-user, both from the old 2.1.9 build.
- Activity, last 7 days vs the 7 before: signups 24 vs 9; users logging transactions 25 vs 12; 34 users made 318 AI calls, 1 failure (rate limit). 263 profiles lose promo Pro on 1 Oct; 39 of them were active in the last 14 days.
- Loose end: 114 users received the "MacBook Neo giveaway teaser" email on 2 Sept (`lifecycle_messages` touch `promo:sep2026_giveaway_teaser`), and `giveaway_config.active` is now false with 2 entries. Nothing in the app tells them it was withdrawn.

## Fixed in this pass (committed)

1. `lib/atlasContext.ts` — the strict runway read (`loadActiveRunwayState(userId, true)`) threw inside the big gather `try`, so any transient failure on the runways table degraded the WHOLE Atlas/Solon context to placeholders. Now the two spend figures alone degrade, and `data_incomplete_fields` names `runway`, `safe_to_spend_today`, `true_safe_to_spend` so the model says what it cannot see. `true_safe_to_spend` is also clamped at 0 again (a runway with bills reserved above its remaining produced a negative "spendable").
2. `app/runway.tsx` — navigating from the calendar with `?amount=` opened `RunwaySetupSheet` (a transparent `<Modal>`) synchronously on mount, mid push-transition: the zombie-window freeze class. The sheet now opens after `InteractionManager.runAfterInteractions`; the button path is unchanged.
3. `hooks/useRunway.ts` — the four supabase-js reads in `load()` (active runway, transactions, bill schedule, declined top-ups) had no deadline, so a hung request pinned the runway spinner forever. All four go through `lib/withDeadline.ts`; the error string is translated.
4. i18n — `Alert.alert` titles/bodies in `app/money-plan.tsx` (6) and `app/student-support.tsx` (4) and the compact `RunwayWidget` error title were raw English. Wrapped in `translateUiString`; the two strings that had no translations got them in `supplementalStrings.ts`; `__tests__/moneyDatesAlertsI18n.test.ts` guards all 23 keys in 7 languages.

## Committed (in ac6d9d04), needs a deploy decision (edge function, not deployed)

5. `supabase/functions/analyze-bank-statement/index.ts` — the plan-onboarding scan signs in anonymously per attempt (`lib/plan/statementScan.ts`), so the per-user burst limiter and the 1-free-scan cap reset on every new session, and while the all-Pro promo trigger marks every new profile Pro the cap never applies at all. A loop of `signInAnonymously → POST` is bounded only by Supabase's anon sign-in throttle (30/hour/IP) × 60 scans/hour = ~1,800 vision calls/hour from one IP. Added a per-IP bucket for anonymous callers only (40 scans/hour/IP, skipped when the IP is unknown so a campus NAT is never collapsed into one bucket). **Deploy `analyze-bank-statement` to activate.**

## Reported, not fixed here (another session is actively editing these files)

The plan-onboarding flow (`lib/plan/*`, `hooks/usePlanWeek.ts`, `components/onboarding/plan/*`) and the winback functions were committed on 7 Sept and the tree was still being edited during this review, so these are handed over with fix sketches instead of concurrent edits.

6. **High — one-off dated payments are saved as monthly subscriptions.** `lib/plan/planPersist.ts:118-171` writes every plan payment as `recurring_payments.frequency='monthly'` and `subscriptions.cycle='monthly'` (the comment acknowledges it). `processSubscriptionBilling` (run from the dashboard on every open) then auto-deducts a termly rent from `manual_wallet_balance` every month and `reserveBills` / `subscriptionOccurrences` reserve it every month. Input: "Rent £1,500 due 1 Oct" → debited again 1 Nov, 1 Dec. Fix: persist one-off dated payments into `planned_cashflows` (built for exactly this, read by the calendar forecast and `billReserves`) and only mirror genuinely recurring ones into `subscriptions`; the draft needs a cadence flag per payment.
7. **High — a bill auto-posted by `processSubscriptionBilling` counts as everyday spend on the runway.** `lib/billReserves.ts:21` only recognises `planned_cashflows` rows with `status='recorded'` as `paidToday`, so the rent transaction lands in `everydaySpentToday` and `todaySafeToSpend` collapses to £0 on rent day (`lib/runway.ts:490-496`). Fix: also count today's transactions that were posted by subscription billing (linked via `subscriptions.linked_transaction_id` or the subscription category) as paid bills.
8. Medium — `planPersist.ts:98-113`: `has_completed_onboarding` is set before the payment writes; a failure in the payment writes throws, the UI retries, the early-return guard treats the retry as success and the draft is cleared. Rent and bills are lost silently. Fix: write the flag last, or guard on a different marker.
9. Medium — `hooks/usePlanWeek.ts:127-140`: for the "not sure" (+28 days) mode `next_payday` is null and the end date is rebuilt as `today + stretch_horizon_days` on every open, so it drifts forward a day per day and the week card never ends. Fix: persist the computed end date.
10. Medium — `lib/billReserves.ts:15-18`: an unpaid recurring bill whose due date has passed drops out of the reserve (only its next month's occurrence is emitted), inflating `spendableRemaining` by the full amount until it is paid.
11. Medium — anonymous scan sessions each leave a permanent `auth.users` + `profiles` row (marked Pro by the promo trigger until 1 Oct) with no email; nothing deletes them on sign-out. They pollute signup and cohort counts. Fix: a nightly cleanup of `is_anonymous` users older than 24h with no transactions, or delete on sign-out.
12. Medium — winback (`supabase/functions/winback-feedback/index.ts`, `_shared/winbackLink.ts`, migration `20260907150000`): the grant link is signed with `LIFECYCLE_UNSUB_SECRET ?? TRUELAYER_CRON_SECRET` (the pre-rotation shared master), never expires, is not single-use, and `submit_winback_feedback` re-grants 30 days of Pro every 90 days without checking the caller is still non-paying; on a live paid profile the referral protect trigger then overwrites `subscription_current_period_end`. Fix: sign with the DB `cron_master` (or set `LIFECYCLE_UNSUB_SECRET`), add an expiry to the signed payload, and refuse the grant when RevenueCat shows an active entitlement.
13. Low — `cronAuth.ts` steps 2 and 3 still accept raw env secrets (`LIFECYCLE_CRON_SECRET` shared by 8 functions, `TRUELAYER_CRON_SECRET` on truelayer-cron-sync). Now that the DB path is proven, unset those env vars (or delete the fallbacks) so the retired master stops being a valid bearer.
14. Low — `lib/plannedCashflowStore.ts:11-17` spreads the whole fetched row back into the upsert, so editing a recorded row can flip it to `planned` while keeping `transaction_id`, and the runway reserves it again.
15. Low — `lib/forecastCard.ts:241-245`: the student daily rate spends exactly to zero on the funding date, so float residue (−1e-13) flips the card to "runs out". Compare against a penny epsilon.
16. Low — `notify-friend-request` returns the email-fallback outcome (`opted_out`, `suppressed`, `no_email`) to the caller. The app ignores the response, but a direct call with a user JWT reveals it. Return `{ sent }` only.
17. i18n, outside the batch: `app/profile/income.tsx` (5 raw Alert strings, one template-literal sentence, one template accessibilityLabel), `app/profile/app-security.tsx:137`, `app/(tabs)/profile.tsx:452`.

## Refuted (kept for coverage)

- Lock-down migration re-granting `refund_atlas_message` / `rate_limit_hit` to authenticated — was true, fixed in `b39f96bc`, live grants verified service_role-only.
- `lib/onboardingMoneyPlan.ts` sending a non-existent `subscriptions.source` column — file deleted in `2f4ced12`; the remaining `source:'manual'` writes target `recurring_payments`, which has the column.
- `lib/runway.ts:510` `isBust` using gross `remaining` — a design choice: gross-exhausted is the danger tier, and the bill-reserve case surfaces through the amber "behind pace" tier.
- Statement-scan burst limiter "only applies to non-Pro users" — it runs before the Pro check for every authenticated caller.
- Dead-code sweep: nothing deletable found in the range.
