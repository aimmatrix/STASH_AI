# Phase A — Salary-vocabulary copy audit (Prompt 2)

Sweep of `constants/i18n/*`, every `translateUiString(...)` call site, JSX text nodes
(auto-translated by the `<Text>` patch), and onboarding copy for: **salary, income,
payday, paycheck, monthly budget, allowance (budget-allocation sense), earn**.

Raw hits: 1,459 lines across 60 files. After excluding data-layer identifiers
(`type: 'income'`, `category: 'Income'`, enum members, column names) and the tax
modules — where "income tax" / "gross income" is the legally correct term and is
*not* a salary assumption — **58 user-facing strings** need a decision.

Verdict key:
- **keep** — not a salary assumption, or domain-correct (tax).
- **swap-by-mode** — genuinely different meaning per mode; add `key__nosalary`.
- **rewrite-for-everyone** — the neutral wording is as good or better for salaried
  users too, so one string replaces two.

Bias applied: *if the neutral rewrite is just as good for salaried users, rewrite for
everyone.* That resolved 34 of the 58 to a single string.

---

## 1. Onboarding

| Key / site | Current copy | Verdict | New copy |
|---|---|---|---|
| `OnboardingFlow.tsx:126` (step `income_details`.title) | "Let's set up your income" | **rewrite-for-everyone** | "Let's set up your money" (already the non-salary branch — promote it to the only copy) |
| `OnboardingFlow.tsx:127` (subtitle) | "This helps us predict your cash flow." | keep | — |
| `OnboardingFlow.tsx:1918` | "Monthly Income" | **swap-by-mode** | `__nosalary`: "Money in, per month (rough)" |
| `OnboardingFlow.tsx:356` (loading line) | "Reading your income & goals…" | **rewrite-for-everyone** | "Reading your money & goals…" |
| `OnboardingFlow.tsx:1089/1095` (payday confirm alert) | "🎉 It's your payday! … Have you already received your pay today?" | **swap-by-mode** (already gated by `hidePaydayFeatures` upstream — copy still needed for `student`) | `__nosalary`: "🎉 Money's due to land! Has it arrived yet?" |
| `OnboardingFlow.tsx:2411` | "No income figure needed — just tell us what you have right now and how long it needs to last." | keep (already non-salary branch) | — |
| `SuccessAnimation.tsx:12` | "Calculating your Weekly Allowance... 📊" | **rewrite-for-everyone** | "Working out your weekly limit... 📊" |
| `strings.ts income_mode_*` (10 keys) | Income-source chips, catch-up card | keep | Written mode-neutral in Prompt 1 |

## 2. Dashboard

| Key / site | Current copy | Verdict | New copy |
|---|---|---|---|
| `index.tsx:412` (coach finale chip) | "What can I safely spend before my next payday?" | **swap-by-mode** | `__nosalary`: "What can I safely spend with what I've got left?" |
| `index.tsx:413` (coach finale chip) | "Help me split my pay this payday." | **swap-by-mode** | `__nosalary`: "Help me split up the money I have right now." |
| `index.tsx:1385–1386` (overspend alert) | "Overspend Warning" / "You've gone a bit over your daily limit. Your allowance for the rest of your pay cycle has been adjusted to keep you on track." | **rewrite-for-everyone** | "Spending faster than planned" / "You've gone over today's limit. We've adjusted the rest so your money still stretches." |
| `DashboardTutorial.tsx:22` | "…your daily spending allowance — what's left of your budget divided across the remaining days of the month." | **rewrite-for-everyone** | "…your daily limit — what's left of your money spread across the days ahead." |
| `BalanceHeader.tsx:301` (a11y) | "borrowing capacity, not spending allowance" | **rewrite-for-everyone** | "…not money you can spend" |
| `BalanceHeader.tsx:309` (a11y) | "of {x} daily allowance" | **rewrite-for-everyone** | "of {x} daily limit" |
| `MonthlyReviewCardNew.tsx:228` | "Income" (summary column label) | **rewrite-for-everyone** | "Money in" |
| `MonthlyReviewCardNew.tsx` | "Expenses" / "Net" | keep | — |
| `dashboardWidgets.ts:114` (`incomeModeCatchUp`.description) | "One-time question so Stash stops assuming you get a monthly paycheck." | keep | Deliberately names the assumption it removes |
| `dashboardWidgets.ts:163` (`monthlyReview`.description) | "End-of-month income, spend, and net savings summary." | **rewrite-for-everyone** | "End-of-month money in, spend, and net savings summary." |
| `dashboardWidgets.ts:149` (`taxCard`.description) | "…based on income and expenses." | keep | Tax domain |
| `operantConditioning.ts:186` | "You're {cost} over budget this week." | **rewrite-for-everyone** | "You're spending {cost} faster than planned this week." |
| `operantConditioning.ts:180` | " — about {n} days of your allowance" | **rewrite-for-everyone** | " — about {n} days of your limit" |
| `operantConditioning.ts:195` | "Today's allowance is spent — back tomorrow." | **rewrite-for-everyone** | "Today's limit is spent — back tomorrow." |
| `AffordabilityCard.tsx:114/129/199` | "…until payday", "…before payday", "at payday you'll have…" | **swap-by-mode** | `__nosalary`: "…with what you have left" / "…than you can spare right now" / "Wait {days} days — you'll have about {x} then." |
| `AIWhisper.tsx:436` (AI context) | "…and a weekly allowance of {x}." | **rewrite-for-everyone** | "…and a weekly limit of {x}." |

## 3. Budgets

| Key / site | Current copy | Verdict | New copy |
|---|---|---|---|
| `EditBudgetModal.tsx:381` | "Edit Monthly Budget" | **swap-by-mode** | `__nosalary`: "How far does your money need to stretch?" |
| `EditBudgetModal.tsx:481` | "Monthly budget to spend" | **swap-by-mode** | `__nosalary`: "To spend this month" |
| `EditBudgetModal.tsx:459` (a11y) | "{cat} monthly budget limit, in {sym}" | keep | Neutral already |
| `CategoryBudgetProgress.tsx:115` | "{x} over budget" | keep | Compact numeric label; "over" is factual, not salary-shaped |
| `notificationService.ts:477` | "You're {amount} over budget." | **rewrite-for-everyone** | "You're {amount} past what you planned." |
| `aiService.ts:125` | "…here's a starting point for your {x}/month income." | **rewrite-for-everyone** | "…here's a starting point for the {x}/month you're working with." |

## 4. Goals

| Key / site | Current copy | Verdict | New copy |
|---|---|---|---|
| `app/(tabs)/goals/*`, `GoalCard`, `GoalProgressCard`, `goals.ts`, `goalDeadlines.ts` | — | keep | **Zero** salary/payday/income strings found. Goals copy is already mode-neutral. |
| `insightActions.ts:68` (goal seed prompt) | "…am I on track given my income and spending?" | **rewrite-for-everyone** | "…am I on track given what's coming in and going out?" |
| `useGoalWithdrawals.ts` `type: 'income'` ×4 | — | keep | Data layer |

## 5. Spending / Audit

| Key / site | Current copy | Verdict | New copy |
|---|---|---|---|
| `app/(tabs)/spending.tsx` | — | keep | No salary vocabulary |
| `spendingAudit.ts:427` | "{n}% of your income goes to {cat}" | **rewrite-for-everyone** | "{n}% of your money goes to {cat}" |
| `spendingAudit.ts:435` | "Discretionary spending is {n}% of income" | **rewrite-for-everyone** | "…{n}% of your money" |
| `spendingAudit.ts:448` | "…({n}% of income)." | **rewrite-for-everyone** | "…({n}% of your money)." |
| `spendingAudit.ts:455` | "You're spending more than you earn…" | **rewrite-for-everyone** | "You're spending more than comes in…" |
| `spendingAudit.ts:457/459` | "You're keeping {n}% of your income." | **rewrite-for-everyone** | "You're keeping {n}% of what comes in." |
| `spendingAudit.ts:617` | "…above income, so this needs a manual review" | **rewrite-for-everyone** | "…above what comes in…" |
| `spendingAudit.ts:621` | "Add a monthly income estimate to get a safe savings target" | **swap-by-mode** | `__nosalary`: "Add a rough monthly figure for what comes in…" |
| `moneyMetricInsight.ts:79/90/96` | "how much of your income stays with you" | **rewrite-for-everyone** | "how much of your money stays with you" |
| `moneyMetricInsight.ts:145/151/164/167/171/236` | "daily allowance" ×6 | **rewrite-for-everyone** | "daily limit" |
| `money-personality.tsx:89/90/94` | "How much of your income stays with you." / "Add income to unlock" / "…spending and income are." | **rewrite-for-everyone** | "…your money stays with you." / "Add money in to unlock" / "…spending and money in are." |
| `money-personality.tsx:114/128` | "…left of today's allowance" / "…a daily allowance of {x}" | **rewrite-for-everyone** | "…left of today's limit" / "…a daily limit of {x}" |

## 6. Profile / settings

| Key / site | Current copy | Verdict | New copy |
|---|---|---|---|
| `profile.tsx:1164` | Card title "Income" | **rewrite-for-everyone** | "Money in" |
| `profile.tsx:1178` | "Set how often you get paid" | **swap-by-mode** | `__nosalary`: "Tell us what usually comes in" |
| `profile.tsx:708/721` | Alert "Income Updated" | **rewrite-for-everyone** | "Saved" |
| `profile.tsx:710/711` | "Log actual income via Add Cash" | **rewrite-for-everyone** | "Log money in via Add Cash" |
| `profile.tsx:722` | "Next Payday: {date}" | **swap-by-mode** | `__nosalary`: "Next money in: {date}" |
| `profile.tsx:654/697` | "Please enter a valid income amount" / "We couldn't save your income." | **rewrite-for-everyone** | "…a valid amount" / "…couldn't save that." |
| `profile.tsx:1266/1278/1296/1327/1426` (a11y labels) | "Enter income amount", "Select pay day", "Select your next payday date", "Confirm payday date", "Save income settings" | **swap-by-mode** (payday ones) / **rewrite** (income ones) | See implementation |
| `profile.tsx:1999` | "…sweep money automatically on payday." | **swap-by-mode** | `__nosalary`: "…sweep money automatically when money lands." |
| `profile.tsx:1167` | "Irregular · log income via Add Cash" | **rewrite-for-everyone** | "Irregular · log money in via Add Cash" |

## 7. Payday-specific surfaces (feature-level, not copy)

| Site | Status |
|---|---|
| `auto-save.tsx` payday sweep section | ✅ suppressed in Prompt 1 (`hidePaydayFeatures`) |
| `audit.tsx` payday banner | ✅ suppressed in Prompt 1 |
| `BiometricVault.tsx` payday trigger + `PaydaySuccessModal`/`PaydayReveal` | ✅ suppressed in Prompt 1 |
| `OnboardingFlow` salary fields | ✅ suppressed in Prompt 1 |
| `atlasContext.ts` / `assistant/[id].tsx` AI context line | ✅ Prompt 1 |
| **`notificationService.ts` payday notification** | ❌ straggler — schedule call not gated |
| **`app/(tabs)/index.tsx` coach chips + `nextPayday` copy** | ❌ straggler — copy only |
| **`calendar.tsx` payday legend/panel** | ⚠️ gated on `pay_frequency === irregular`, not on income mode — widen to `hidePaydayFeatures` |
| **`dashboardWidgets.ts` `taxCard` / `monthlyReview`** | ⚠️ `taxCard` already hidden when `monthlyIncome === 0`; `monthlyReview` now falls back to a no-income framing when mode is `none` |

## 8. Kept as-is (representative)

- All of `lib/tax/**`, `uk-tax*.tsx`, `region-tax*.tsx`, `UkTaxCard`, `RegionTaxCard`
  — "income tax" / "gross income" are the legal terms.
- `transactions.type = 'income'`, `category: 'Income'`, `envelope: 'income'`,
  `ScanDirection`, `offlineQueue`, `transactionEdit` — data layer, never rendered raw.
- `affiliate.ts:13` "STASH may earn a small commission" — about STASH, not the user.
- `cashflow.tsx:413` `label="Income"` and `CascadeCard` `envelopeLabel('income')` —
  chart series labels paired with an "Expenses" series; renamed to "Money in" for
  consistency (rewrite-for-everyone), tracked in §2.

---

**Totals:** 58 decisions → 34 rewrite-for-everyone, 16 swap-by-mode (`__nosalary`),
8 keep. 16 new `__nosalary` variants × 8 locales = 128 translation entries.

---

## 9. Addendum — misses caught by the none-mode simulator walkthrough

The static sweep read `profile.tsx` through its *quoted* strings, so JSX text nodes
inside the (collapsed) income card were never inspected. Walking the screen as a
`none`-mode user surfaced six more, all now fixed:

| Site | Was | Now |
|---|---|---|
| `profile.tsx` income card summary | "£1,039.92/mo · **paid Mondays**" | suffix dropped when `hidePaydayFeatures` |
| `profile.tsx` "Pay Day" / "Next Payday" date pickers | visible | hidden when `hidePaydayFeatures` |
| `profile.tsx` "Only on Working Days" + "Shifts **payday** if it falls on a weekend or holiday" | visible | hidden when `hidePaydayFeatures` |
| `profile.tsx` "NEXT PAYDAY / Monday 3 August" callout | visible | hidden when `hidePaydayFeatures` |
| `profile.tsx` "Pay Frequency" label | salary-shaped | **swap-by-mode** → "How often does it come in?" |
| `profile.tsx` "Save Income" button | salary-shaped | **rewrite-for-everyone** → "Save" (`t('save')`) |

Also caught on the Money Profile screen: the archetype narrative is **not** an LLM
prompt, it is deterministic template copy in
`supabase/functions/_shared/personality.ts` — so "often with your income" and
"holding onto about 23% of your income" were server strings the client sweep could
never have reached. Rewritten for everyone to "what comes in".

**Method note for the next sweep:** grepping quoted strings misses JSX text nodes,
which is exactly where a collapsed/expanded card hides its labels. Sweep raw text
between tags too, and always walk the screen in the target mode.
