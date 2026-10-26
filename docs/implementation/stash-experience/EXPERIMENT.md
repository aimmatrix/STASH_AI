# Experiment and measurement — free-access pilot (14 days, policy fourteen_day_v1)

**State on 23 Oct 2026: prepared, not running.** `access_pilot_config` ships with enrollment, enforcement and the
experiment off; arm B has no store product; nobody is enrolled. Nothing here is a result. Every number below that is
not a definition is labelled with its source and date.

## 1. Questions and hypotheses

| # | Question | Hypothesis (founder-selected, untested) | How this build measures it |
|---|---|---|---|
| H1 | Does a no-card 14-day free Pro period that ends in "subscribe to keep going" produce more paying accounts per new eligible account than today's model? | Yes, if the period delivers repeated value | Pilot cohort vs the pre-pilot baseline is **not causal** (different time, traffic). A causal answer needs a same-price model comparison with real traffic (BUILD-BRIEF §12 step 3); this build does not run one. |
| H2 | £3.99 first month then £6.99 (A) vs £6.99 from month one (B): which gives more 60-day net contribution per assigned account? | Unknown; A may convert more, B may earn more per payer | `uk_first_month_price_v1`, below |

## 2. Population (pre-assignment exclusions)

An account becomes a member only when **all** of these hold at its first access-offer view
(`access_eligibility()`, evaluated in this order; the first failing reason is returned and nothing is recorded):

1. Signed in, not anonymous, email verified, profile row exists.
2. `enrollment_enabled` on.
3. Account created at or after `eligible_after` ("new under this policy"; no back-enrolment by app version).
4. Not `profiles.is_internal` (staff, review and demo accounts must carry this flag before enrollment opens).
5. No independent entitlement (`access_independent_entitlement`): lifetime; a live creator, family, referral, points or
   retention window; or an active paid profile entitlement (`is_pro` with status active/trialing/past_due and a
   future period end that is not merely the access mirror).
6. Not a previous subscriber: `profiles.pro_plan` set, or any `store_subscription_evidence` row.
7. No previous grant for the account, nor for the same canonical email while its hash is retained (D5).
8. Storefront currency in `eligible_currencies` (`{GBP}`) and storefront in `eligible_storefronts` (`{GBR}`).
9. Below `max_members` when set.

**Limitation (E02).** Storefront and currency are reported by the app from StoreKit / Google Play via RevenueCat
(`lib/access/storefront.ts`). The server cannot verify them before a purchase. A tampered client could join from
another storefront. It would still be shown its own store's real prices; the effect is cohort contamination, not a
wrong charge. Purchases carry the store country, so contamination is measurable afterwards.

Operator-flagged QA members (`access_pilot_members.is_test = true`) stay in the ledger and are reported separately.
Sandbox purchases are excluded by RevenueCat `environment` in the readout.

## 3. Assignment

| Item | Value |
|---|---|
| Unit | Account (`auth.users.id`) |
| Point | First access-offer view by an eligible account (`prepare_access_offer`) — since D15 the automatic start on the first Home visit — **before** any arm-specific terms are shown (the price first appears in the last 3 days, D16). This is also cohort entry. |
| Mechanism | `access_arm_for(user, experiment_key)`: first byte of `sha256(user_id || ':' || experiment_key)`, even → A, odd → B. Deterministic, 50/50 in expectation, independent of time, device and retries. |
| Persistence | `access_pilot_members` (`experiment_key`, `arm`, `arm_assigned_at`, `offer_config_version`, `policy_version`, `eligibility`), one row per account, written once. Reinstall, second device, retry, start or switching the experiment off never reroll it (DB check E01, 400 synthetic accounts). |
| Deletion | `user_id` is nulled on account deletion; the row stays, so the assigned denominator holds. |
| Experiment off | Members joined while `experiment_enabled` is off get `arm = null` and the default monthly package with its true terms; reported as arm `none`. |

## 4. Arms and products

Both arms: the same 14-day access, features, screens, copy apart from the price sentence, timing, reminders,
membership screen and later renewal price. Only monthly membership is offered to members (annual and lifetime are not
shown to either arm; the resolver refuses a non-monthly product, E04). Existing annual, lifetime, creator and gift
holders are excluded before assignment (§2.5).

| Arm | Intended terms | iOS product | Android product | Status |
|---|---|---|---|---|
| A | £3.99 first paid month, then £6.99/month | `stash_ai_pro_monthly` with a 1-month pay-as-you-go introductory offer at £3.99 | the monthly base plan with an introductory offer phase | Intro at £3.99 recorded in project memory on 4 Oct 2026 for both stores; **not re-verified in this session (no store read access)**. The £6.99 renewal price is **unverified**. |
| B | £6.99/month from the first paid month | **does not exist.** Needs a monthly product (or Play base plan) at £6.99 **with no introductory offer**, in the **same** subscription group / entitlement `stash_ai_pro` so it cannot become a second simultaneous subscription | as iOS | Blocked: store configuration (RELEASE-HANDOFF §Products) |

Why B needs its own product: Apple and Google apply an introductory offer automatically to an eligible buyer of the
product that carries it. Hiding the £3.99 label on the same product would still charge £3.99 (BUILD-BRIEF §12). The
client shows only the terms the store returns for the arm's configured product (`lib/access/accessOffer.ts`), flags
`armMismatch` when the B product unexpectedly carries an intro the store would apply, and shows "price unavailable"
rather than another product's price when the configured product is missing.

The experiment cannot be switched on until both arms have products: CHECK `access_pilot_experiment_needs_products`
refuses `experiment_enabled` without `arm_products.A` and `.B` and a non-default `offer_config_version`.

## 5. Event contract (canonical catalogue, `lib/analyticsCatalogue.ts`)

All events are typed enums/ints. None carries an amount, merchant, balance, account number, chat text or image (E09);
the catalogue test rejects unknown props.

| Concept | Event / source | Key properties |
|---|---|---|
| Eligibility, assignment | `access_pilot_members` row (server, authoritative) | experiment, arm, assigned_at, offer_config_version |
| Exposure | `access_offer_viewed` | source, arm, offer_status, terms_kind, arm_mismatch (the store would apply terms other than the arm's, or the arm's product was unavailable and the default monthly was offered — D13; such accounts stay in their assigned arm for intention to treat and are reported) |
| Access start | `access_grants` row + `access_grant_events` (server); `access_start_result` (client) | result started/existing/refused, reason, arm |
| Gate met | `access_gate_shown` | kind, phase, door (start/subscribe/wait), trigger |
| Checkout | `access_subscribe_result` | purchased/unconfirmed/cancelled/pending/failed/terms_changed/unavailable, arm, terms_kind, error_code |
| Revenue, renewals, refunds | `revenuecat_webhook_events` (server, deduplicated by event id) | event type, price in purchased currency, environment |
| Recap | `access_recap_viewed` | phase, coverage none/setup_only/some, lines |
| Reminders | `access_reminder_schedule` | scheduled/no_permission/unsupported/nothing_due/error — scheduling only, never delivery |
| Export | `access_export_result` | shared/empty/unavailable/error |
| First value | `first_value_reached` | path plan/scan/manual/statement, minutes_since_access_start |
| Meaningful return | `meaningful_return` | action, days_since_start |
| Findings | `finding_event` | finding_kind, state shown/dismissed/acted/stale/none_found/failed, action_kind |
| Cost | `ai_calls` tokens by model (server) | input/output tokens |

Grant starts are never revenue and never a store trial; the readout reads revenue only from RevenueCat events.

## 6. Frozen definitions (do not change after enrollment opens)

- **First meaningful value** (`first_value_reached`, once per account): the first grounded finding rendered on Home
  for data the person saved — a confirmed plan, a reviewed import, or logged expenses. A grant start, an empty
  dashboard or an unsaved scan never counts. Path records how the data arrived. Time is measured from access start.
- **Meaningful return** (`meaningful_return`, at most once per local calendar day, only on a day after the first-value
  day): a completed money action — expense saved, scan saved, bill reviewed, recap decision, plan updated, approved
  action. Opens and views never count.
- **Wired today (all six actions, R7):** every emission goes through `lib/access/accessNotes` (fire-and-forget, never
  throws) after the write succeeded, and `lib/access/accessMilestones` applies the once-a-day / after-first-value rule.
  `expense_saved` (expense sheet); `scan_saved` (screenshot scan rows saved, and statement history added to Recent
  Activity); `bill_reviewed` (a bill created, edited or marked paid: obligations, the subscription editors, the quick
  subscription sheet, a BNPL instalment, and bills applied from a statement import); `recap_decision` (free-Pro
  recap); `plan_updated` (a renewed plan end date, a saved budget edit, a statement budget applied to the plan; never
  the first onboarding save, which is first value); `action_approved` (a confirmed Atlas action card). Not counted
  on purpose: opening or dismissing a Home finding (it only navigates), and any write that failed or was refused.
- Markers are kept per account on the device; a reinstall can at worst repeat a marker, never invent a grant or a
  purchase, because analysis joins events to the server ledger.

## 7. Metrics

- **Primary (H2):** 60-day net contribution per assigned eligible account (intention to treat), from assignment.
  Net contribution = gross store proceeds in GBP within the horizon × an explicit take-home rate (store commission and
  VAT, passed as `p_takehome`), minus reversals × the same rate, minus attributable variable AI cost (`ai_calls`
  tokens × `p_token_prices`, which must be in **GBP per million tokens**). Non-buyers count as zero revenue with their
  costs. The readout refuses to compute it without an explicit take-home assumption.
- **Secondary:** paid within 30 days (30-day-matured denominator), free-Pro start rate, first value and time to it,
  meaningful return, checkout success (`access_subscribe_result`), renewals among matured payers, price-related
  cancellations and support contacts (manual).
- **Guardrails:** wrong charges or terms, paid-access failures (402 to a payer), financial calculation errors,
  lost drafts/data, scan/action failure rate, crash rate, refunds/complaints, notification opt-outs, AI cost per
  assigned account.

## 8. Analysis plan (pre-registered)

1. Run `access_pilot_report(p_as_of, 60, p_takehome, p_token_prices)` (service role). It returns per experiment × arm:
   assigned, assigned_matured, excluded_test, deleted_accounts, started, 30-day-matured denominator and payers,
   payers within the matured horizon, renewals, revenue by currency (gross and reversed), AI cost, unpriced AI calls,
   sandbox events excluded, and the GBP net-contribution estimate.
2. Only cohorts whose full 60 days have elapsed enter the primary comparison; immature cohorts are shown separately.
3. Estimator: difference in mean net contribution per matured assigned account (A − B) with a percentile bootstrap
   95% interval over accounts (10,000 resamples). Because the outcome is zero-heavy, also report the two parts
   (payer rate and contribution per payer) — descriptively, not as separate tests.
4. One confirmatory analysis when **both** arms have ≥ the pre-registered minimum matured sample (§9), or at the
   pilot's end date, whichever is first. Interim reads are operational only (guardrails, failures), never used to stop
   for efficacy. "Inconclusive" is a valid, expected result.
5. Do not pick A because checkout conversion is higher, or B because the first charge is larger; renewals and
   contribution decide.

## 9. Sample size — what the current traffic can and cannot show

The 10 Oct 2026 system audit (project memory; not re-queried here) recorded about **12 real installs a week** and
5 real sign-ups since 28 Sep. At that rate the eligible UK cohort is a few new accounts a week.

Back-of-envelope (two-sided α = 0.05, power 0.8): detecting a payer-rate difference of 5% vs 10% needs about
435 matured accounts per arm (~870 total); at ~12 eligible accounts a week that is well over a year. Contribution
differences are noisier still. **Conclusion:** with current traffic the price comparison cannot reach a decision in a
reasonable time. Run the access model first as a small operational pilot (BUILD-BRIEF §12 steps 1–2) with
`experiment_enabled` off; turn the price experiment on only when observed eligible traffic supports a pre-computed
minimum sample, recomputed from fresh traffic and variance at that time.

## 10. Stop conditions (operational, before enrollment)

| Severity | Trigger | Operator action (prose; RELEASE-HANDOFF §Rollback) |
|---|---|---|
| Critical | Any wrong charge or terms shown that differ from the store; a payer refused access; data loss; a security finding | Turn `enrollment_enabled` off immediately; if the failure is enforcement-related also turn `enforcement_enabled` off. Existing grants, members, arms and data stay. |
| High | Repeated 402s to members inside their free period; reminder duplication; scan/save failure rate above the pre-pilot baseline; AI cost per member above the agreed ceiling | Pause enrollment; investigate; resume only after a fix is verified. |
| Normal | Copy or layout issues | Fix in the next release; no pause. |

## 11. Readout limitations (known, documented)

- Revenue joins on `revenuecat_webhook_events.user_id`; a member whose account was deleted (user_id null) keeps
  counting in the denominator but loses any revenue it produced before deletion. Report `deleted_accounts` beside the
  result.
- RevenueCat identity aliasing (anonymous → account) must resolve to the Supabase user id for the join (E05). This is
  how the webhook ledger works today but was **not** re-verified against production in this session.
- Voice (STT/TTS), push, storage and fixed costs are not in the cost term.
- Proceeds are gross in purchased currency; non-GBP revenue is reported per currency and never converted.
- Synthetic-readout evidence (VERIFICATION.md, DB checks E03/E06/E07/E08/E10/E11) proves the query on a fixture, not
  any customer behaviour.
