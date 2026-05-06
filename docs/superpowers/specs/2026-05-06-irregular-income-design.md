# Irregular Income (Freelancers + Students) — Design

**Status:** Approved (sections 1–3 explicitly via "yes / yes / nope just do whats best")
**Author:** Claude
**Date:** 2026-05-06
**Branch:** v1 (App Store shipping branch — `main`)
**Related:** `utils/paydayLogic.ts`, `utils/payCycle.ts`, `app/(tabs)/profile.tsx`, `components/onboarding/OnboardingFlow.tsx`, `hooks/useDashboardData.ts`, `hooks/useChatContext.ts`, `app/(tabs)/calendar.tsx`, `app/(tabs)/chat.tsx`, `lib/paydayTrigger.ts`, `lib/notificationService.ts`, `supabase/functions/gemini-proxy/index.ts`

---

## 0. Problem & Locked Decisions

The app's income model assumes a fixed amount on a fixed schedule (`monthly_income` + `pay_day` + `next_payday`). Two real user reports surfaced gaps:

1. **Freelancer** — earns variable amounts on no fixed schedule (depends on gigs landing).
2. **Student** — no monthly allowance; receives ad-hoc transfers when needed.

Both users currently have to lie to the app (enter a fake fixed monthly figure) for any feature to work, which then poisons daily safe-to-spend, payday notifications, and Atlas advice.

The existing `'ondemand'` pay-frequency option ([utils/paydayLogic.ts:3](utils/paydayLogic.ts:3)) is a stub: it accepts the value but treats whatever amount the user enters as their monthly income (`case 'ondemand': return amount;` at [utils/paydayLogic.ts:52](utils/paydayLogic.ts:52)). It does not handle variable amounts or unknown timing.

**Decisions locked during brainstorming (verbatim user answers):**

| # | Question | Decision |
|---|----------|----------|
| Q1 | Approach selection | **(C) Hybrid + (1) Optional Estimate** — keep regular-income flow unchanged; add an "Irregular" pay-frequency option that gracefully degrades when no estimate is provided. |
| Q2 | "Don't change a lot" | Regular users see *zero* difference. New behaviour is opt-in via the existing pay-frequency dropdown. |
| Q3 | Surface in profile | Yes — onboarding and profile mirror each other 1:1. |
| Q4 | New "Log Income" widget | No — the existing **Add Cash** modal already covers irregular deposits. |
| Q5 | Daily safe-to-spend modes | Three modes: regular monthly (unchanged), irregular *with* estimate (calendar-month cycle), irregular *without* estimate (`wallet ÷ stretch_horizon_days`). |

**Out of scope (intentionally not shipped):**

- Rolling 30-day income average (Approach 2 from brainstorm — rejected for minimal-change).
- Wallet-driven budget categories (Approach 3 — rejected; existing category UX unchanged).
- New "Log Income" / "Mark as Income" UI — Add Cash already handles it; income transactions are not tagged or distinguished from other inflows.
- Irregular-mode-specific dashboard layout — only label and number change in stretch mode; widget structure is identical.
- Migration / backfill of users currently entered as `'ondemand'` with a fake fixed amount — they keep their amount (it becomes the "estimate" automatically and behaves identically to before).
- Server-side enforcement that pay_day/next_payday be NULL for irregular users — client writes NULL; we do not add a CHECK constraint.

---

## 1. Data Model & Migration

**One new migration:** `supabase/migrations/20260506000000_profiles_stretch_horizon.sql`

```sql
ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS stretch_horizon_days INTEGER NOT NULL DEFAULT 30
    CHECK (stretch_horizon_days BETWEEN 1 AND 365);
```

Semantics:
- Only meaningful when the user is in **irregular-without-estimate** mode (i.e. `pay_frequency IN ('irregular','ondemand') AND COALESCE(monthly_income,0) = 0`).
- Default `30` covers the most common student/freelancer case ("stretch this month").
- Existing rows pick up `30` automatically — no UI surfaces the value for regular users.
- Range check `1..365` prevents accidental zero-division on the dashboard and absurd values from typos.

**Reused existing columns (no schema change):**

| Column | Behaviour for irregular users |
|---|---|
| `pay_frequency` | Stores `'irregular'` (DB) ↔ `'ondemand'` (app), already round-trips in [utils/paydayLogic.ts:38](utils/paydayLogic.ts:38). |
| `income_amount` | The user's optional estimate (raw input). `0` or NULL when no estimate. |
| `monthly_income` | The normalised estimate. `> 0` ⇒ "has estimate". `0` or NULL ⇒ "stretch mode". This is the single source of truth callers branch on. |
| `pay_day` | Written as `NULL` for irregular users. Already nullable. |
| `next_payday` | Written as `NULL` for irregular users. Already nullable. |
| `working_days_only` | Written as `FALSE` (or left as-is — irrelevant when frequency is irregular). |

**Detection helpers** (new exports in [utils/paydayLogic.ts](utils/paydayLogic.ts)):

```ts
export function isIrregularFrequency(freq: PayFrequency | string | null | undefined): boolean {
    const f = String(freq ?? '').toLowerCase();
    return f === 'ondemand' || f === 'irregular';
}

export function hasIncomeEstimate(profile: { monthly_income?: number | null }): boolean {
    return (profile?.monthly_income ?? 0) > 0;
}

export function useStretchMode(profile: {
    pay_frequency?: string | null;
    monthly_income?: number | null;
}): boolean {
    return isIrregularFrequency(profile?.pay_frequency) && !hasIncomeEstimate(profile);
}
```

These three helpers are the canonical detection. Every call site that previously read `monthly_income` or `pay_day` directly should call one of these to decide which branch to take. **No call site is allowed to compare `pay_frequency === 'ondemand'` inline** — it goes through `isIrregularFrequency()` so the DB↔app value confusion stays in one place.

---

## 2. Math: Pay Cycle, Safe-to-Spend, Atlas Context

### 2.1 — `getPayCycle()` gains an irregular branch

[utils/payCycle.ts](utils/payCycle.ts) currently falls back to `DEFAULT_MONTHLY_PAY_DAY = 25` when no payday is configured. For irregular users this is wrong: there is no payday at all.

New behaviour:

```ts
export function getPayCycle(profile: PaydayProfile | null | undefined, now = new Date()): PayCycle {
    // NEW: irregular branch — synthetic calendar-month cycle.
    if (isIrregularFrequency(profile?.pay_frequency)) {
        const today = startOfLocalDay(now);
        const cycleStart = new Date(today.getFullYear(), today.getMonth(), 1);
        const nextPayday = new Date(today.getFullYear(), today.getMonth() + 1, 1);
        return {
            cycleStart,
            nextPayday,
            daysRemaining: daysUntilPayday(today, nextPayday),
        };
    }
    // ... existing logic unchanged below.
}
```

`PaydayProfile` extends with one optional field:

```ts
export interface PaydayProfile {
    next_payday?: string | Date | null;
    pay_day?: number | string | null;
    working_days_only?: boolean | null;
    pay_frequency?: string | null;   // NEW — only consulted by the irregular branch
}
```

Existing callers that pass `{next_payday, pay_day, working_days_only}` continue working unchanged (the new field is optional and only consulted when irregular).

### 2.2 — Daily safe-to-spend at three call sites

The pattern repeats at three places: [hooks/useDashboardData.ts](hooks/useDashboardData.ts), [hooks/useChatContext.ts](hooks/useChatContext.ts), and the inline `fetchContext` in [app/(tabs)/chat.tsx](app/(tabs)/chat.tsx). Each one:

1. Selects `pay_frequency` and `stretch_horizon_days` from the profile (in addition to existing fields).
2. After computing wallet/locked/goals/spent, branches:

```ts
// At each safe-to-spend call site:
const stretch = useStretchMode(profile);
const dailySafeToSpend = stretch
    ? Math.max(0, (walletBalance - totalLockedForGoals) / Math.max(1, stretchHorizonDays))
    : calculateDailySafeToSpend(monthlyBudget, totalSpentInCycle, todaySpending, payCycle.daysRemaining);
```

Notes:
- `totalLockedForGoals` is the **same figure** regular-mode safe-to-spend already subtracts — no new query, no goal-date filtering.
- The `Math.max(1, stretchHorizonDays)` guard is belt-and-braces against a future schema regression; the CHECK constraint already enforces ≥ 1.
- The wallet figure is the same balance the dashboard already shows — no new query.
- Stretch mode does **not** subtract `cycle_spend` because there is no cycle. It is a pure "what's left in the wallet ÷ how long you want it to last" formula. Once a user spends on a given day, their wallet balance drops, and the next render shows a smaller per-day figure — the math self-adjusts without any cycle bookkeeping.

### 2.3 — Atlas / Gemini context

[hooks/useChatContext.ts](hooks/useChatContext.ts) and [app/(tabs)/chat.tsx](app/(tabs)/chat.tsx) `fetchContext` add three fields to the context payload sent to the `gemini-proxy` edge function:

```ts
{
    // ...existing fields,
    is_irregular_income: boolean,        // isIrregularFrequency(pay_frequency)
    has_income_estimate: boolean,        // hasIncomeEstimate(profile)
    stretch_horizon_days: number,        // profile.stretch_horizon_days ?? 30
}
```

[supabase/functions/gemini-proxy/index.ts](supabase/functions/gemini-proxy/index.ts) gets one short clause appended to the system prompt for affected actions (`atlas_chat`, `monthly_audit`, `subscription_audit`, `budget`):

> "If `is_irregular_income` is true and `has_income_estimate` is false, the user has no fixed monthly income. Do not reference 'until next payday', 'this month's salary', or any payday-relative timeframe. Frame all advice in terms of their current wallet balance and a `stretch_horizon_days`-day stretch window. If `has_income_estimate` is true, treat their estimate as a soft target — actual income will vary."

`subscription_audit` rule 3b (the >£200/mo or >15%-of-income outlier rule from cerebrum) gracefully degrades when `monthly_income = 0`: the percentage check becomes a no-op and the absolute-cost check still fires.

---

## 3. UI Changes

### 3.1 — Profile screen ([app/(tabs)/profile.tsx](app/(tabs)/profile.tsx))

`PAY_FREQUENCIES` ([app/(tabs)/profile.tsx:55](app/(tabs)/profile.tsx:55)) gets a relabel + ordering tweak (no new value — `'ondemand'` already exists):

```ts
const PAY_FREQUENCIES = [
    { label: 'Weekly',     value: 'weekly' },
    { label: 'Bi-weekly',  value: 'biweekly' },
    { label: 'Monthly',    value: 'monthly' },
    { label: 'Irregular',  value: 'ondemand' },   // was: 'On-demand'
] as const;
```

When `payFrequency === 'ondemand'`:
- Income amount input's label changes from "Monthly Income" to **"Rough monthly estimate (optional)"** with placeholder e.g. `£1,200`.
- The pay-day picker row, the working-days-only toggle, and the next-payday display **are hidden** (`pay_day` / `working_days_only` aren't relevant).
- A new compact row appears: **"Stretch this for: [30] days"** — a number input bound to local `stretchHorizonDays` state. Only shown when the income estimate field is empty/zero (otherwise irrelevant — the calendar-month cycle takes over).

`fetchProfile` selects the new column:
```ts
.select('region, currency_code, currency_symbol, income_amount, pay_frequency, pay_day, working_days_only, stretch_horizon_days')
```

`handleUpdateIncome` ([app/(tabs)/profile.tsx:151](app/(tabs)/profile.tsx:151)) gains a branch:

```ts
const isIrregular = isIrregularFrequency(payFrequency);
const rawAmount = parseFloat(incomeAmount) || 0;

// Irregular-mode validation: amount is OPTIONAL.
if (!isIrregular && (isNaN(rawAmount) || rawAmount <= 0)) {
    Alert.alert('Error', 'Please enter a valid income amount');
    return;
}

const normalizedValue = isIrregular ? rawAmount : getNormalizedMonthly(rawAmount, payFrequency);

const upsertPayload = {
    id: user.id,
    income_amount: rawAmount,
    pay_frequency: toDbPayFrequency(payFrequency),
    monthly_income: normalizedValue,
    stretch_horizon_days: stretchHorizonDays,
    ...(isIrregular
        ? { pay_day: null, next_payday: null, working_days_only: false }
        : { pay_day: payDay, next_payday: nextPayday.toISOString(), working_days_only: workingDaysOnly }
    ),
};
```

`schedulePaydayMidnightNotification` is **only** called when `!isIrregular`. When switching monthly → irregular we additionally call `cancelPaydayMidnightNotification()` (new helper, see §4) so any previously-scheduled fire is cleared.

The success Alert text changes per mode:
- Regular: `Saved as £X/month\nNext Payday: ...` (existing)
- Irregular w/ estimate: `Saved as £X/month estimate\nLog actual income via Add Cash`
- Irregular w/o estimate: `Saved — wallet stretches across N days\nLog income via Add Cash when received`

### 3.2 — Onboarding ([components/onboarding/OnboardingFlow.tsx](components/onboarding/OnboardingFlow.tsx))

Mirrors profile 1:1:
- Same relabel of "On-demand" → "Irregular".
- Same conditional UI: amount field becomes optional, pay-day step is skipped, stretch-horizon control appears when estimate is blank.
- The Continue button is enabled with all fields blank (only the frequency selection is required).
- `handleSave` writes the same shape as profile's `handleUpdateIncome`, including `stretch_horizon_days`.
- The post-onboarding "Smart Import" flow ([components/BankImportScreen.tsx](components/BankImportScreen.tsx)) is unaffected — it does not write `pay_frequency` or `monthly_income`.

### 3.3 — Dashboard ([app/(tabs)/index.tsx](app/(tabs)/index.tsx))

Minimal label + number tweak in **stretch mode only** (irregular AND no estimate):
- The "Daily Safe to Spend" card label flips to **"Stretch / day"** (single line).
- A small subtitle below the number reads `"Available ÷ N days"` (where "Available" = wallet − goal locks, matching the formula in §2.2). If no goals are locked, "Available" is the same as the wallet figure shown in the header.
- All other widgets (wallet header, goals carousel, transactions, AI Whisper, subscriptions) render exactly as today.

Irregular-with-estimate users see no label change — they get the standard "Daily Safe to Spend" with the calendar-month cycle math underneath.

### 3.4 — Pay Day calendar ([app/(tabs)/calendar.tsx](app/(tabs)/calendar.tsx))

When `isIrregularFrequency(profile.pay_frequency)`:
- The marked-payday dot disappears from the calendar grid.
- A new empty-state card replaces the "Next Payday: ..." strip:
  > **No scheduled payday**
  > Your income is irregular. Log money via **Add Cash** when it arrives.
  > [Add Cash button — opens existing AddCashModal]
- All other calendar interactions (selecting a day, viewing transactions) stay the same.

---

## 4. Notifications & Triggers

[lib/paydayTrigger.ts](lib/paydayTrigger.ts):
- The trigger function early-returns when `isIrregularFrequency(profile.pay_frequency)`. Irregular users do not receive auto-payday top-ups or transitions.
- Existing tests in [__tests__/paydayTrigger.test.ts](__tests__/paydayTrigger.test.ts) get one new case asserting the early-return.

[lib/notificationService.ts](lib/notificationService.ts):
- `schedulePaydayMidnightNotification` is **not** called for irregular users — gating happens at the call sites (profile save, onboarding save) rather than inside the function, so the function's existing contract is unchanged.
- New helper `cancelPaydayMidnightNotification(): Promise<void>` cancels any scheduled payday notification for the current device. Called when a user switches monthly → irregular.
- Weekly Recap notifications ([lib/notificationService.ts:358](lib/notificationService.ts:358)) are unaffected — they are gated on Pro status, not pay frequency.

---

## 5. Mode-Switching Semantics

| Transition | What happens at save |
|---|---|
| Regular (any) → Irregular | `monthly_income = (estimate or 0)`, `pay_day = NULL`, `next_payday = NULL`, `working_days_only = FALSE`, `stretch_horizon_days = (UI value or 30)`. `cancelPaydayMidnightNotification()` fires. |
| Irregular → Monthly | User must pick `pay_day` (default 25, same as today's profile default). `monthly_income` is recomputed via `getNormalizedMonthly(rawAmount, 'monthly')`. `next_payday` recomputed via `calculateNextPayday`. `schedulePaydayMidnightNotification` fires. |
| Irregular → Weekly / Biweekly | Same as Irregular → Monthly with corresponding frequency normalisation. |
| Irregular w/ estimate → Irregular w/o estimate | User clears the income field. On save, `monthly_income = 0`. Math automatically switches to stretch mode at next dashboard render. |
| Irregular w/o estimate → Irregular w/ estimate | User enters a positive number. On save, `monthly_income > 0`. Math switches to calendar-month cycle. |

The user-visible profile screen always reflects the current persisted state on focus — no stale-cache pitfalls.

---

## 6. Edge Cases

1. **Existing user with `pay_frequency = 'ondemand'` and a non-zero `income_amount`** — these users were workaround-using the on-demand option as a free-form monthly. After the change:
   - Their `monthly_income` is unchanged (now formally the "estimate").
   - Their cycle math switches from `pay_day`-anchored (e.g. 25th-to-25th) to **calendar-month** (1st-to-1st). On most dates this is barely visible. On the days between their old `pay_day` and the 1st, daily safe-to-spend will be computed against a slightly different cycle window — the practical difference is small and consistently *more correct* for an irregular earner who does not actually have a fixed payday.
   - Any stale `pay_day` / `next_payday` columns are simply ignored by the new `getPayCycle` irregular branch; they get cleared the next time the user saves their profile.
   - This is a behaviour change but not a user-visible regression — no migration is run on these rows.

2. **Wallet balance unavailable / loading** — stretch-mode safe-to-spend uses the same wallet figure the dashboard reads. If the dashboard shows a loading state, so does the stretch widget — no parallel fetch.

3. **`stretch_horizon_days` somehow zero or negative** at runtime (defence in depth) — `Math.max(1, stretchHorizonDays)` in the divisor; the CHECK constraint should prevent this server-side anyway.

4. **`monthly_income` is NULL vs `0`** — `hasIncomeEstimate` uses `?? 0` then `> 0`, so both are treated as "no estimate". Writers normalise to `0` to keep the column non-null where possible, but readers tolerate either.

5. **User on irregular w/ estimate at month-end** — the calendar-month cycle's `daysRemaining` is `1` on the 31st, so daily safe-to-spend correctly shows their entire remaining estimate as today's allowance. This is consistent with regular-monthly behaviour the day before payday.

6. **AI Whisper free-tier cap and Atlas quota** — unchanged. Irregular users hit the same gates.

7. **Audit screen ([app/(tabs)/audit.tsx](app/(tabs)/audit.tsx))** — relies on `monthly_income` for spending-vs-income comparisons. When `monthly_income = 0`, the audit prompt should fall back to "spending audit only, no income comparison". The plan must spot-check that the existing prompt copes; if not, it gets a one-line fallback ("If income is 0 or unknown, audit absolute spending only — do not compute percentage of income").

8. **Goal contribution math in the user's wallet currency** — irregular has no impact; goal mechanics are wallet-driven not income-driven.

---

## 7. Test Plan

**Unit tests** ([__tests__/payCycle.test.ts](__tests__/payCycle.test.ts)):
1. `getPayCycle({pay_frequency: 'irregular'})` returns `cycleStart = 1st of current month` and `nextPayday = 1st of next month`.
2. `getPayCycle({pay_frequency: 'ondemand'})` returns the same (DB↔app value equivalence).
3. Regression: `getPayCycle({pay_frequency: 'monthly', pay_day: 25})` is **byte-for-byte identical** to the pre-change behaviour for at least three sample dates (1st, 15th, 31st of various months). Captures any accidental regression in the regular path.

**Unit tests** ([__tests__/paydayTrigger.test.ts](__tests__/paydayTrigger.test.ts)):
1. Trigger early-returns when `pay_frequency = 'irregular'`.
2. Trigger early-returns when `pay_frequency = 'ondemand'`.
3. Trigger fires as before for `'monthly'`, `'weekly'`, `'biweekly'`.

**Unit tests** (new file: [__tests__/irregularIncome.test.ts](__tests__/irregularIncome.test.ts)):
1. `isIrregularFrequency` matches both `'irregular'` and `'ondemand'` (case-insensitive); returns false for `'monthly'`, `null`, `undefined`, `''`.
2. `hasIncomeEstimate` returns true only when `monthly_income > 0` (false for `0`, `null`, `undefined`).
3. `useStretchMode` returns true only when irregular AND no estimate.
4. Stretch-mode safe-to-spend formula: `walletBalance / horizon` for representative inputs, including `horizon = 1` and `walletBalance < 0` (clamped to 0).

**Manual / smoke tests** (added to [LAUNCH_CHECKLIST.md](LAUNCH_CHECKLIST.md) or equivalent):
1. New user picks Irregular in onboarding, leaves estimate blank → dashboard shows "Stretch / day" widget.
2. Same user enters £1,200 estimate → dashboard reverts to "Daily Safe to Spend" with calendar-month cycle.
3. Existing monthly user switches to Irregular in profile → next-payday strip disappears from calendar; payday notification cancelled.
4. Switching back to Monthly → asked to pick pay day; notification reschedules.
5. Atlas chat with irregular user does not say "until next payday".

---

## 8. Files Touched (Final List)

**Migration:**
- `supabase/migrations/20260506000000_profiles_stretch_horizon.sql` (NEW)

**Logic:**
- `utils/paydayLogic.ts` — add `isIrregularFrequency`, `hasIncomeEstimate`, `useStretchMode` exports
- `utils/payCycle.ts` — irregular branch in `getPayCycle`; extend `PaydayProfile` with optional `pay_frequency`
- `hooks/useDashboardData.ts` — select `stretch_horizon_days`, `pay_frequency`; add stretch-mode safe-to-spend branch
- `hooks/useChatContext.ts` — same selection + branch + new context payload fields
- `app/(tabs)/chat.tsx` `fetchContext` — same branch + payload fields
- `lib/paydayTrigger.ts` — early-return on irregular
- `lib/notificationService.ts` — add `cancelPaydayMidnightNotification`

**UI:**
- `app/(tabs)/profile.tsx` — relabelled dropdown, conditional rendering, stretch-horizon row, save-logic branch, notification cancel call
- `components/onboarding/OnboardingFlow.tsx` — mirror of profile changes
- `app/(tabs)/index.tsx` — stretch-mode label tweak on the Daily Safe to Spend card
- `app/(tabs)/calendar.tsx` — empty-state card for irregular users

**Server:**
- `supabase/functions/gemini-proxy/index.ts` — short prompt addition for irregular users (atlas_chat, monthly_audit, subscription_audit, budget)

**Tests:**
- `__tests__/payCycle.test.ts` — extend
- `__tests__/paydayTrigger.test.ts` — extend
- `__tests__/irregularIncome.test.ts` — new

---

## 9. Success Criteria

1. A user picking "Irregular" in onboarding can complete the flow with no income amount entered, and lands on a dashboard that shows a coherent "Stretch / day" figure.
2. A user picking "Irregular" with a £X estimate sees the same dashboard layout as a monthly user, with daily-safe-to-spend that spans calendar-month and updates as the month progresses.
3. Existing monthly users see no visual or behavioural change anywhere in the app.
4. Atlas chat with an irregular-no-estimate user never references "until next payday" in any of three sampled conversations.
5. All regression unit tests pass; new irregular tests pass; manual smoke tests pass.
6. App Store build (v1) ships with this change without altering existing user data (defaults populate `stretch_horizon_days = 30` invisibly for everyone).
