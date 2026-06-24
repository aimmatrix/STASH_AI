# Making STASH_AI Better: What the Budgeting-App Research Tells Us to Build

A demand-side read of Emma, Monzo, YNAB and Goodbudget, mapped against STASH_AI's actual code. The lens throughout is the binding constraint: **Week-1 retention and first-session AI activation**. Every recommendation is filtered through "does this make a brand-new user come back on day 2–7?" and grounded in real files in the repo.

---

## 1. Executive summary — the 6 highest-leverage moves (ordered by W1 impact)

1. **Make the cap legible and instrument the activation→paywall funnel first** — add a visible Atlas usage meter near the composer (`app/(tabs)/chat.tsx`) so the free cap surfaces as "2 of 5 left today" instead of a silent error, AND fire exposure/funnel events (`limit_reached → paywall_viewed → subscription_started`, post-onboarding `markActivatedOnce`) so every W1 lever below is measurable. This is near-zero effort and is the precondition for knowing whether anything else worked — you cannot fix a retention loop you cannot see.
2. **Guarantee an effortless, rewarding session-1 win** — don't bet W1 solely on the screenshot scanner (itself an effortful path). Sequence the lightest win first: FirstRun → FirstWins quick-log → instant safe-to-spend ring update, then *offer* a free screenshot scan (`app/scan-expenses.tsx` ProGate → free quota via a `consume_free_scan` RPC mirroring `consume_solon_call`) as the heavier capture option. The goal is a populated dashboard in session 1 by whatever path the user will actually take.
3. **Put numbers in the weekly summary push body** (`lib/notificationService.ts::scheduleWeeklySummaryNotification`) so the "fresh value each week" loop reaches the silent majority who never tap. `WeeklyRecapModal` already computes the totals client-side — this is plumbing those numbers into the push body, not building new aggregation.
4. **Frame STASH's safe-to-spend + envelope pots as a repeatable *method*, not just a tracker** — the strongest single retention driver in the research is YNAB's "the method becomes a habit." Add a daily logging streak AND a one-line method narrative ("log it → see what's safe → stash the rest") that users internalise, plus celebration pushes (`hooks/useAchievements.ts` → `lib/notificationService.ts`). A streak is a reminder; the method is the habit.
5. **Fix the dead-ends that cause "I stopped trusting it" churn** — correct the multi-currency aggregation bug (`hooks/useDashboardData.ts` ~L584–592) for the multi-currency cohort, and add subscription/recurring dedup-on-import so a scan never creates a duplicate of a sub the user already tracks manually (the duplicate-subs trap is exactly the pain-#3 trust-killer).
6. **Add round-ups on the existing pot pipeline** (`lib/wallet.ts::moveMoneyToPot` + `TransactionBottomSheet`/`scanTransactions`) so every manual log produces a small visible win. Note the dependency: round-ups only fire on logs, so their impact is contingent on the session-1 capture fix (move #2) landing first.

---

## 2. The core truth

**STASH's structural problem is the inverse of every app the research praises.** Emma and Monzo win on *automatic capture* — the #1 most-loved feature and the #1 named retention driver. STASH cannot ship that today: TrueLayer is blocked/ghosted (`lib/banking/trueLayer.ts`, `EMAIL_TO_TRUELAYER.md` still shows "Testing mode active"). Stripe Financial Connections is genuinely ambiguous in the codebase — one section shows a scaffolded-but-stubbed edge function (`supabase/functions/stripe-bank-connect`), another describes the US path as not scaffolded — so treat live bank aggregation as **not shippable in the W1 window** without asserting more precision than the code supports. Every surface STASH owns — budgets, pots, subscriptions, audit, cashflow — is real and well-built, but it is only ever as full as the user's manual effort. That is also the research's #1 *pain point* ("too much effort → feels like homework → abandon"). So the entire W1 problem reduces to one question: **how do you make a manual-entry app feel effortless and rewarding in the first session?**

The answer is not to keep chasing aggregation. It is to (a) make the **lightest capture path** (FirstWins quick-log) the default session-1 win and the **screenshot scanner** a free, optional heavier substitute, and (b) make every manual log produce an instant, visible *win* (updated safe-to-spend, round-up, streak tick). The machinery already exists — `scanTransactions.ts`, `moveMoneyToPot`, the safe-to-spend ring in `BalanceHeader.tsx`. The work is sequencing and ungating, not building.

**The AI money team is the real moat — and most of it is gated during exactly the window that decides retention.** Atlas (`app/(tabs)/chat.tsx`), Solon voice (`app/solon-call.tsx`), the Strategic Audit score (`app/(tabs)/audit.tsx`), and subscription verdicts are genuinely differentiated — "you call Solon before you splurge, and he talks you out of it" is true. **Important correction to a common misread:** free W1 users do *not* hit an empty "Stash Pro required" card on first view of the Strategic Audit. `audit.tsx` calls `generateAIInsights()` for everyone on first load (≈L163), so a free user gets a real generated audit with score ring and insight cards; the empty upsell card only fires on the *refresh* path (`!isPro && forceRefresh`, ≈L145–160). The real gaps are therefore narrower: the refresh path and the monthly cadence for free users, plus Solon (1 call in 7 days) and Atlas (5 messages/day with **no visible meter**). The cheapest retention win is making the existing free coach moments legible (the cap meter) and ensuring the Whisper always ends with a concrete next-step — not "unlocking" an audit that already renders.

---

## 3. Theme A — What makes top budgeting apps good

Breadth, smart budgets, visual analytics, sticky savings tools. STASH has remarkable *surface breadth*; the gaps are aggregation (blocked) and a few effortless-savings hooks.

| Research point | STASH today | Gap | Recommendation | Impact | Effort |
|---|---|---|---|---|---|
| Breadth in one place via multi-bank aggregation | Surfaces exist (budgets, subs, pots, audit, cashflow); aggregation **blocked** (`trueLayer.ts`, `stripe-bank-connect` ambiguous) | "One place" is only as full as manual effort | Offer a **free scan** in onboarding/first-run via a `consume_free_scan` RPC mirroring `consume_solon_call`, *after* the lighter FirstWins quick-log win | High | M |
| Smart budgets by category + pay period, synced to payday | Shipped: `category_budgets`, 50/30/20 (`spendingAudit.ts`), pay-cycle + stretch (`payCycle.ts`, `paydayLogic.ts`), AI build-from-spending | Weekly card uses calendar weeks (`getWeekWindow`), not pay cycle → numbers disagree | Thread `payCycle.cycleStart` into `CategoryBudgetProgress` so budget window matches safe-to-spend | Medium | S |
| Budget by merchant | Merchant *tracking* only (`useTransactionRules`, `subscriptionDetector`); no merchant cap | Can't cap "Deliveroo < £40/mo" | Piggyback on rule engine; let a rule carry a monthly cap. **Defer** | Low | M |
| Roll budgets forward | Missing — weekly reset every Monday, no carry-forward; **no fixed-vs-flexible category type** | Punishes underspenders; lumpy/irregular costs blow up a period (pain #4) | Opt-in rollover on whole-week summary (`budgetPeriod.ts`) **plus** a flexible/rolling-average category type for lumpy costs — rollover alone doesn't tame within-period spikes | Medium | M |
| Visual analytics + weekly summaries, low effort | Strong: pie, pace markers, audit ring, `WeeklyRecapModal`, Sunday push | Weekly push body is generic with **no numbers** (confirmed `notificationService.ts` L445) | Plumb the already-computed `WeeklyRecapModal` totals into the push body ("spent £214, £36 under, stashed £20") | High | S |
| Subscription discovery + **cancellation** | Discovery strong (`subscriptionDetector`, `SubscriptionAuditCard` cut/keep/renegotiate); cancellation is a dead end | "CUT" verdict shows a badge only, no action | One-tap on CUT: open provider cancel URL (static merchant→URL map) + "Did you cancel X?" follow-up push | Medium | M |
| Savings pots + **round-ups** | Pots shipped (`wallet.ts`, `PotBottomSheet`); round-ups **missing** | No effortless gamified savings loop | Round each logged/scanned txn up to nearest £1 into a pot via `moveMoneyToPot`; show "spare change saved this week". **Depends on capture fix landing first** | High | M |
| Cashback / deal comparison / rent reporting | None | Partner-dependent, trust risk (pain #7) | **Deprioritize.** Differentiated equivalent: Atlas/Solon proactively flag savings using existing context | Low | L |
| All-accounts net-worth overview | Exists but Pro-gated; multi-currency math unsound for the multi-currency cohort (`useDashboardData` L584–592) | Wrong number = trust killer — but only for multi-currency users; single-currency totals are already correct | Convert to display currency before summing (reuse frozen-rate FX from `goal_contributions`/`splitBillConversion`); show basic net worth to free users | Medium | M |

---

## 4. Theme B — Retention drivers (fresh weekly value loop)

STASH has excellent alert/recap *machinery*; the leak is that the richest value is hidden, Pro-gated, delivered only to tappers, or **not instrumented so you can't tell if it works**.

| Research point | STASH today | Gap | Recommendation | Impact | Effort |
|---|---|---|---|---|---|
| Instrument the loop you're trying to fix | `markActivatedOnce` exists but is **independent of `has_completed_onboarding`**; no `limit_reached→paywall_viewed→subscription_started` funnel; no A/B exposure events; lifecycle send→tap invisible | You cannot measure whether any W1 lever moved retention/conversion | Fire activation + soft-paywall funnel + lifecycle send/tap exposure events to PostHog; tie post-onboarding drop-off to `markActivatedOnce` | High | S |
| YNAB: the **method becomes a habit** | Safe-to-spend + envelope pots exist but are framed as *features*, not a repeatable method | The single strongest retention driver in the research is under-exploited | Frame "log → see safe-to-spend → stash the rest" as an explicit, repeatable method (onboarding line + recurring nudge), with the daily streak reinforcing it | High | M |
| Budget alerts ("am I on track?") | Has: 80% warning, large-txn, card alerts | Fires on calendar week, not pay cycle | Align category window to `payCycle` (consistency, not a W1 lever) | Low | S |
| Bill reminders / subscription tracking | Strong, but `detectRecurringPayments` only sees **manually-logged** txns; `recurring_payments` and `subscriptions` are **two schemas with naive upsert, no dedup/merge** | A scan/import can create a duplicate of an already-tracked sub → pain-#3 distrust | Run detection on any scanned/imported set immediately AND dedup against existing subs by merchant+amount±tol before insert; fire `importSubsToFindThem` nudge after first scan | High | M |
| Spending breakdowns | `categoryBudgets` + `monthlyReview` widgets are `defaultHidden:true` | New user never sees the control-building breakdown in W1 | Flip `monthlyReview` (or a weekly "where it went" strip) to visible once ≥5 txns logged | High | S |
| Cash-flow analysis (forward-looking) | Real hub (`app/cashflow.tsx`) but **Pro-gated + hidden** | Free W1 users get zero forward-looking value | Free "next 7 days" strip from `upcomingSubsTotal` + `payCycle.nextPayday`; keep full forecast Pro | High | M |
| Weekly progress summaries | Push (free) + modal exist; recap totals computed client-side | Push body carries **no numbers** | Plumb the local-scheduled push body with the recap totals; only move aggregation server-side if/when personalisation needs server data | High | S–M |
| Budgeting embedded in daily use (Monzo) | Pots + safe-to-spend ring; instant spend **structurally blocked** | Daily loop depends on remembering to log | One-tap quick-log (verify `siriQuickExpense` ships) + instant ring animation; tie daily check-in to a logging streak | High | M |
| Habit/method stickiness (YNAB) | Only streak = AI-insight opens; achievements unlock **silently** | Gamifies AI-opens, not money behavior | Daily **logging streak** in `user_nudge_state`; celebration push on badge unlock; streak-break win-back touch | High | M |
| Shared/envelope budgeting (Goodbudget) | Shared goals/split bills strong; no shared **budget** | Flatmates/couples can't co-budget | **Defer** (new schema/RLS). Interim: shared-expenses total on `split_bills` | Low | L |
| Tracker → coach evolution | Built (Atlas/Solon/audit); audit **already renders free on first load**, upsell only on refresh | Free taste is real but under-surfaced; refresh + monthly cadence are the only true gaps | Whisper always ends with a concrete action + "Ask Atlas"; soften the *refresh-path* upsell, not the first-load audit | Medium | S |
| Alert fatigue / digest controls | Per-category thresholds only; many independent senders | Heavy free user over-pinged in W1 (pain #2) | Per-user daily push cap / quiet hours in `user_notification_prefs`; coalesce sends | Medium | S |
| Long-tail re-engagement (email + D14+) | Lifecycle drip exists but **email arm is dark by default** (needs `RESEND_API_KEY`, may be untested in prod); **no D14+ cadence** | Win-back loop has a hole past D14 and an unverified channel | Verify/enable the email arm in prod; add a D14+ re-engagement cadence to `lifecycle-push` | Medium | M |

---

## 5. Theme C — What users love most (review signal)

STASH already has the two most-praised primitives (Pots, all-in-one total). The gaps are discoverability and the blocked auto-sync.

| Research point | STASH today | Gap | Recommendation | Impact | Effort |
|---|---|---|---|---|---|
| All accounts in one view | Blended `totalBalance` exists; rich per-account list (`connected-accounts.tsx` + `currencyAggregation.ts`) **gated behind blocked bank linking** | Manual-only users never see the loved overview | Decouple accounts-overview UI from bank linking; build a manual "My Accounts" (wallet + manual banks + pots + cards) from `totalBalance` tap-through | High | M |
| Monzo Pots | Real primitive (`pots`, `moveMoneyToPot`, 3 free / unlimited Pro) | No pots dashboard widget (`dashboardWidgets.ts` only `topGoal`) → undiscovered in W1 | Add a Pots widget (`defaultHidden:false`) with one-tap "Stash"; wire into FirstWins/tour; payday salary-sort prompt | High | M |
| Automatic transaction sync | **Missing** (TrueLayer blocked, Stripe ambiguous) | The #1 loved driver is structurally unavailable | Don't chase sync. Free scan allowance + recurring auto-fill confirm + daily-check-in deep-link to scanner | High | M |
| Automatic categorization | AI categorizer (`categorizeMerchantsWithAI`) + rule engine, but **manual-trigger**; manual-add path just stores the user's pick | No background pass → categorization friction (pain #1/#3) persists on the daily path | Auto-run categorizer in background on "Other"/unmatched adds; offer one-tap "always categorize X" rule | High | M |
| Clear visuals | Strong (ring, bars, pie, audit ring) | Best visuals are `defaultHidden:true` | Flip `categoryBudgets`/`monthlyReview` visible (or auto-reveal at 5+ txns) | Medium | S |
| Instant spend visibility | Manual adds reflect instantly; no real-time feed (blocked) | "Card ping" magic needs auto-capture | Reframe "instant" to the log moment: in-app "£12 logged — £34 left today" with ring animation (`calculateDailySafeToSpend`) | Medium | S |
| Salary sorting | Payday detected + announced (`schedulePaydayMidnightNotification`); no allocation | Announces payday but doesn't sort it | Payday "sort your money" sheet splitting deposit across pots via `buildBudgetFromAudit` split + `moveMoneyToPot` | Medium | L |
| Sense of control / time saved | Has it, but spread across tabs | First-session user doesn't connect into one felt moment | Sequence FirstRun → FirstWins → Whisper CTA to culminate in "£X safe to spend today" after first log | High | S |
| Net worth in one place, live | Computed but **Pro-gated**; multi-currency blend bug for that cohort | Locked from free W1; wrong for multi-currency users (correct for single-currency) | Show basic net-worth tile free (gate trend on Pro); fix blend via `currencyAggregation.ts` | Medium | M |

---

## 6. Theme D — Young adult / student / teen needs

STASH's safe-to-spend and onboarding are genuinely strong for this cohort. The biggest unmet, demographic-perfect feature is a **term/lump-sum budget**.

| Research point | STASH today | Gap | Recommendation | Impact | Effort |
|---|---|---|---|---|---|
| Fast setup (minutes) | 7-step, auto-advance, persisted; income step (3) **already supports `pay_frequency='Irregular'`** + optional stretch-horizon when income ≤ 0 | The irregular path exists but isn't surfaced as a one-tap choice → small friction, not a hard stall | Surface a one-tap "I'm a student / irregular income" chip that sets the *existing* irregular + stretch path and hides the payday picker | Medium | S |
| Effortless tracking | Manual + Pro screenshot scan; auto-sync blocked | Lowest-friction *heavy* path (scanner) is paywalled for the most price-sensitive users | Free scan quota (e.g. 3/mo) via `proFeatures.ts` — but lead with FirstWins quick-log; scanner is the heavier option | High | M |
| Safe-to-spend ("spend now?") | Shipped + hero ring (`BalanceHeader`, `calculateDailySafeToSpend`) | Total-only, no per-category | Strong already. Per-category line later from `weeklyFromMonthly`. **Don't prioritize over W1** | High | S |
| Goal progress + visual motivation | Goals = bars/%, not rings; only AI-insight streak | No satisfying goal ring; no savings/logging streak | Reuse `BalanceHeader` ring as `<ProgressRing>` in `GoalCard`; add logging/savings streak | High | M |
| Alerts/reminders/weekly summaries | Very strong coverage | No pre-summarized push body; no digest controls | Numbers in weekly push body; defer digest controls unless fatigue shows in PostHog | Medium | S |
| Bill splitting (rent/utilities/nights out) | Fully shipped (`split-bill`, FX-locked) | **Equal-split only**; no per-person % | Add custom per-participant amounts/percentages (schema + `app/split-bill/[id].tsx`). W2+ viral hook | Medium | M |
| Student term budgets / make-it-last (avoid term-end overdraft) | **Missing** — only generic irregular stretch; "Student Housing" is cosmetic | No "spread £3k loan until term-end" first-class concept; lumpy within-term costs still unhandled | Build "Term/lump-sum budget" on existing stretch infra (amount + end-date, depletion pace marker via `budgetPace`) **and** pair with the flexible-category type so a big one-off doesn't break the term plan | High | M |
| Clean, not overwhelming, no jargon | Clean core; tax/50-30-20/cascade surfaces risk intimidation | `profiles.age` captured (13–120) but surface isn't age-tailored | Suppress tax/jargon surfaces for under-18/student; plain-language framing ("money in vs out") | Medium | M |
| Gamification = habit not homework | 8 badges (`useAchievements`) but **silent unlocks**; no streak-reset nudge | Wins under-celebrated where they'd pull users back | `achievement_unlocked` push from `useAchievements`; streak-break recovery nudge; celebrate first-goal-funded | High | S |
| Teen parent visibility (coach not control) | **Missing**; closest = shared-goal membership | No read-only minor/parent role | **Don't build now** (consent/safeguarding/store policy). Later: read-only "share goal with parent" on existing goal-chat | Low | L |
| Sense of progress (wins not mistakes) | Strong: Whisper, FirstWins, audit next-steps | Insight feed is ephemeral — can't see improvement over weeks | Persist past daily insights into a scrollable history (data already flows through `AIWhisper`) | Medium | S |

---

## 7. Theme E — Pain points to avoid / fix

STASH dodges several pains by construction (no bank creds asked, transparent paywall), but a few correctness/framing issues actively hurt W1.

| Research point | STASH today | Gap | Recommendation | Impact | Effort |
|---|---|---|---|---|---|
| #1 Too much effort → homework | Good correction tooling (Tidy-Up, AI categorize, dedupe); core loop still manual + no rollover | Free W1 users need a *low-effort first win*, not only the effortful scanner | Lead with FirstWins quick-log + instant ring; offer free scan as the heavier option (relax `ProGate` in `scan-expenses.tsx`); surface Tidy-Up banner on dashboard | High | M |
| #2 Noisy insights | Strong: safe-to-spend ring + pace markers answer the real questions | Weekly card (calendar) vs ring (pay cycle) can disagree | Align category window to `payCycle.cycleStart` | Low | S |
| #3 Bad categorization / sync failures → distrust | Defensible categorization; transfers excluded; scanner dedupes 14d; **but manual-add path stores the pick with no AI pass, and subs have no dedup/merge** | Multi-currency blend bug (multi-currency cohort); duplicate subs on import; no background categorization | Background-categorize manual adds; fix FX aggregation in `useDashboardData` (reuse frozen `exchange_rate`); dedupe subs on import/scan by merchant+amount±tol | High | M |
| #4 Rigid monthly assumptions | Strong income flexibility (weekly/biweekly/irregular/stretch) | No rollover; **no flexible vs fixed category type / rolling averages** for lumpy costs | Optional weekly rollover in `budgetPeriod.ts` **plus** a flexible-category type — both are needed; rollover alone doesn't smooth lumpy costs | Medium | M |
| #5 Guilt after overspending → avoidance | Coaching tone in audit; positive reinforcement exists | Over-budget surface is blunt red "+£X over"; 80% push scolds, no recovery | Reframe `pace='over'` to recovery line ("under £X/day for 3 days to land on target") using existing `daysLeft`/limit/spent; soften 80% push | High | S |
| #6 Too complex / jargon | Low-friction onboarding; AI builds the budget for you | "50/30/20"/"Needs/Wants" jargon; **blocked** bank-link interstitial pushes FCA/AISP jargon for a dead-end flow | Plain-language gloss on budget reveal; remove/soften `OnboardingLinkCardStep` | Medium | S |
| #7 Privacy/trust connecting banks | Low exposure — no live aggregation, no ads; discovery only sees manual txns | Onboarding **invites a bank link that can't complete** (worst-case trust) | Gate `OnboardingLinkCardStep` behind a real feature flag; replace with scanner pitch ("snap your bank app — we never see your login") | Medium | S |
| #8 Hidden costs / surprise charges | Transparent paywall (`ProPaywallModal`: trial length, cancel anytime, auto-renew, restore); D-2 reminder | Free AI caps surface as an **error with no meter** on the paid-conversion path | Add a visible usage meter near Atlas composer ("2 of 5 free messages left today") — near-zero effort, directly on the conversion path | Medium | S |
| #9 Weak shared-living support | Split bills + shared goals strong | No shared **budget**; subs not shareable; equal-split only | Don't build household budgets. Extend shared-goal primitive with a "shared bills pot" running total | Low | L |
| #10 No sense of progress | Badges, streaks, FirstWins, day-over-day ring arrow | **No month-over-month improvement view** (`MonthlyReviewCardNew` = current month only) | Add prior-period delta to `WeeklyRecapModal` + `MonthlyReviewCardNew` (spend down £X, savings rate +Y pts); fire achievement celebration push | High | M |

---

## 8. What STASH already nails — amplify, don't rebuild

These are validated by the research as core to retention and are genuinely well-built. Make them *more visible/free/legible in W1* — do not re-engineer.

- **Safe-to-spend / daily allowance** (`utils/payCycle.ts`, `BalanceHeader.tsx`) — answers the research's #1 student need with proper remaining-budget-over-remaining-days math and a hero ring. Sequence it into session 1 and frame it as the core of a repeatable method.
- **Pots** (`lib/wallet.ts`, `PotBottomSheet.tsx`) — the single most-praised Monzo feature, already shipped. Needs a dashboard widget, not a rebuild.
- **Strategic Audit (free first-load)** (`app/(tabs)/audit.tsx`) — already generates a real score ring + insights for free users on first view. The fix is the refresh path and cadence, not "unlocking" it.
- **Irregular-income / stretch mode** (`utils/paydayLogic.ts`) — directly answers pain #4 and the irregular-income step already exists. Reuse it for the term-budget feature and surface it as a one-tap chip.
- **AI money team** (Atlas, Solon, Strategic Audit, subscription verdicts, cascade simulator) — the real moat and the "tracker → coach" evolution the research prescribes. Make the free taste legible (cap meter); don't add features.
- **Smart budgets from real spending** (`buildBudgetFromAudit`, canonicalization) — removes the finance-knowledge barrier (pain #6). Reuse the needs/wants/savings split for salary-sorting.
- **Transparent paywall + lifecycle drip** (`ProPaywallModal`, `lifecycle-push`) — already avoids pains #7/#8. Layer numbers-in-body recap on the existing pipeline; verify the email arm is live and add D14+.
- **Split bills + shared goals** (`split-bill`, shared-goal stack, goal chat with @atlas/@solon) — the social/viral differentiator. Extend (custom splits, shared-bills pot), don't rebuild.

---

## 9. Prioritized roadmap

### NOW — W1 retention + measurability, ship first
- [ ] **Atlas usage meter + activation/paywall instrumentation** — meter near composer in `app/(tabs)/chat.tsx`; fire `limit_reached→paywall_viewed→subscription_started` funnel + post-onboarding `markActivatedOnce` exposure events. *Near-zero effort; makes the cap legible (pain #8) AND lets every lever below be measured.*
- [ ] **Effortless session-1 win sequence** — FirstRun → FirstWins quick-log → instant safe-to-spend ring; then *offer* a free scan (relax `ProGate` in `app/scan-expenses.tsx` + `consume_free_scan` RPC). *Populates the dashboard by the path the user will actually take — don't bet W1 on the scanner alone.*
- [ ] **Numbers in weekly summary push** — plumb `WeeklyRecapModal` totals into `scheduleWeeklySummaryNotification`. *Delivers the weekly value loop to non-tappers; the totals already exist client-side.*
- [ ] **Frame safe-to-spend + pots as a method** — explicit "log → safe-to-spend → stash the rest" narrative + daily logging streak in `user_nudge_state`. *Captures the strongest retention driver in the research (YNAB method-as-habit), not just a reminder.*
- [ ] **Subscription dedup-on-import + fix multi-currency aggregation** — dedup `recurring_payments`/`subscriptions` by merchant+amount±tol before insert; fix FX blend in `useDashboardData` (L584–592). *Closes the two "I stopped trusting the numbers" traps (pain #3) — dedup is universal, FX fix is for the multi-currency cohort.*
- [ ] **Un-hide breakdown + soften refresh-path audit upsell** — `monthlyReview` visible at ≥5 txns; Whisper ends with a concrete action; soften the *refresh* upsell card (first-load audit already renders free). *W1 free users see visuals + a real coach moment.*
- [ ] **Over-budget → recovery framing** — `CategoryBudgetProgress.tsx` swap "+£X over" for "under £X/day for 3 days." *Counters guilt→avoidance churn (pain #5).*
- [ ] **Student fast-path chip on income step** — surface the *existing* irregular + stretch path as a one-tap chip in onboarding. *Removes friction for the target demographic (the path exists; it just isn't one tap).*

### NEXT
- [ ] **Background auto-categorization on the manual-add path** — `categorizeMerchantsWithAI` runs on "Other"/unmatched adds + one-tap "always categorize X" rule. *Daily-loop trust lever (pain #1/#3) — promoted from LATER because categorization friction is one of the two highest-frequency trust killers.*
- [ ] **Round-ups into pots** — `TransactionBottomSheet`/`scanTransactions` + `moveMoneyToPot`. *Makes every manual log rewarding — but only fires on logs, so sequence after the session-1 capture fix.*
- [ ] **Daily logging streak + achievement/streak-break pushes** — `user_nudge_state`, `useAchievements` → `notificationService`. *Reinforces the method; re-surfaces near-misses.*
- [ ] **Pots dashboard widget + payday salary-sort** — `dashboardWidgets.ts`, `schedulePaydayMidnightNotification`. *Discovers the most-loved primitive in W1; builds a payday ritual.*
- [ ] **Manual "My Accounts" overview** — decouple `connected-accounts.tsx` UI from bank linking. *Delivers the #1 loved "all in one place" view without aggregation.*
- [ ] **Free "next 7 days" cashflow strip** — `useDashboardData` (`upcomingSubsTotal`, `payCycle.nextPayday`). *Free forward-looking value + warm Pro upsell.*
- [ ] **Term/lump-sum budget mode + flexible-category type** — extend `paydayLogic.ts` stretch with an end-date AND add a flexible/rolling-average category. *Strongest unbuilt demographic-fit feature; flexible categories stop lumpy costs breaking the plan.*
- [ ] **Subscription "CUT" → cancel action** — `SubscriptionAuditCard.tsx` + merchant→cancelURL map. *Closes the money-saving loop; justifies Pro in trial.*
- [ ] **Month-over-month improvement delta** — `WeeklyRecapModal`, `MonthlyReviewCardNew`. *Converts "mistake recorder" into "coach showing wins."*
- [ ] **Verify lifecycle email arm + add D14+ cadence** — confirm `RESEND_API_KEY` path works in prod; extend `lifecycle-push` past D14. *Repairs the long-tail win-back hole.*

### LATER
- [ ] Opt-in budget rollover/carry-forward (`budgetPeriod.ts`) layered on the flexible-category work.
- [ ] Custom per-participant split-bill allocation (schema + `split-bill`).
- [ ] Salary-sort allocation sheet on payday.
- [ ] Shared "bills pot" on existing shared-goal primitive (interim household-budget answer).
- [ ] Read-only parent/guardian goal visibility (consent/safeguarding/store review first).
- [ ] Age-tailored surface suppression for under-18 users (`profiles.age`).
- [ ] Merchant-level budget caps on the rule engine.
- [ ] Per-user daily push cap / quiet hours (only if PostHog shows fatigue).

---

## 10. Quick wins (≤2 files each)

- [ ] **Atlas usage meter ("2 of 5 left today")** — `app/(tabs)/chat.tsx` (reuse existing daily-cap counter).
- [ ] **Activation/paywall exposure events** — wire `limit_reached`/`paywall_viewed`/`markActivatedOnce` through `lib/analytics.ts` (already a thin wrapper).
- [ ] **Numbers in weekly push body** — `lib/notificationService.ts` (totals from `WeeklyRecapModal`).
- [ ] **Soften 80% budget push + over-budget recovery copy** — `lib/notificationService.ts`, `components/CategoryBudgetProgress.tsx`.
- [ ] **Flip `monthlyReview`/`categoryBudgets` widgets visible** — `lib/dashboardWidgets.ts`.
- [ ] **Align category-budget window to pay cycle** — `components/CategoryBudgetProgress.tsx` (pass `payCycle.cycleStart`).
- [ ] **Persist daily insights into a scrollable history** — `components/AIWhisper.tsx`.
- [ ] **Subscription dedup guard on import** — add merchant+amount±tol check in the scan/import upsert (single file).

> Note on onboarding edits: the student fast-path chip and de-jargon budget-reveal gloss touch `components/onboarding/OnboardingFlow.tsx`, which is ~3,000 lines. These are valuable but are **not** trivial ≤2-file quick wins — scope and test them as small NOW/NEXT tasks, not drive-by edits.
