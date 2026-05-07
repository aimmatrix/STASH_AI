# Irregular Income — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Stash AI work for users with variable / no-fixed-schedule income (freelancers, students) without altering the experience for regular-income users.

**Architecture:** Hybrid mode. Reuse the existing `pay_frequency = 'irregular'` DB value (app-side: `'ondemand'`). Add one nullable profile column (`stretch_horizon_days`). Three detection helpers gate every behaviour change. Daily safe-to-spend has three modes: regular monthly (unchanged), irregular w/ estimate (calendar-month cycle), irregular w/o estimate (`(wallet − goal_locks) ÷ stretch_horizon_days`). Mirror the pay-frequency control in profile + onboarding screens; hide pay-day controls and skip payday notifications when irregular.

**Tech Stack:** TypeScript, React Native (Expo Router), Supabase Postgres + Edge Functions, Jest, Gemini 2.5 Flash.

**Spec:** [`docs/superpowers/specs/2026-05-06-irregular-income-design.md`](docs/superpowers/specs/2026-05-06-irregular-income-design.md)

**Branch:** v1 (`main`). Currently working in worktree `claude/brave-tu-5b7323`.

---

## File Structure

| File | Action | Responsibility |
|---|---|---|
| `supabase/migrations/20260506000000_profiles_stretch_horizon.sql` | CREATE | Add `stretch_horizon_days` column |
| `utils/paydayLogic.ts` | MODIFY | Add `isIrregularFrequency` / `hasIncomeEstimate` / `useStretchMode` exports |
| `utils/payCycle.ts` | MODIFY | Irregular branch in `getPayCycle`; extend `PaydayProfile` with optional `pay_frequency` |
| `hooks/useDashboardData.ts` | MODIFY | Select new fields; stretch-mode safe-to-spend branch |
| `hooks/useChatContext.ts` | MODIFY | Same selection + branch + new context payload fields |
| `app/(tabs)/chat.tsx` | MODIFY | `fetchContext` mirror of useChatContext changes |
| `lib/paydayTrigger.ts` | MODIFY | Early-return on irregular pay frequency |
| `lib/notificationService.ts` | MODIFY | Add `cancelPaydayMidnightNotification` helper |
| `app/(tabs)/profile.tsx` | MODIFY | Relabelled dropdown, conditional rendering, stretch-horizon row, save-logic branch |
| `components/onboarding/OnboardingFlow.tsx` | MODIFY | Mirror of profile changes |
| `app/(tabs)/index.tsx` | MODIFY | Stretch-mode label tweak on Daily Safe to Spend card |
| `app/(tabs)/calendar.tsx` | MODIFY | Empty-state card for irregular users |
| `supabase/functions/gemini-proxy/index.ts` | MODIFY | Short prompt clause for irregular users |
| `__tests__/payCycle.test.ts` | MODIFY | Three new cases (irregular w/ and w/o estimate, regression) |
| `__tests__/paydayTrigger.test.ts` | MODIFY | Early-return cases for irregular |
| `__tests__/irregularIncome.test.ts` | CREATE | Detection helpers + stretch-mode formula tests |

---

## Task 1: Migration — `stretch_horizon_days` column

**Files:**
- Create: `supabase/migrations/20260506000000_profiles_stretch_horizon.sql`

- [ ] **Step 1: Write the migration**

```sql
-- Adds the stretch_horizon_days column used by irregular-income users
-- (freelancers, students) when they have no monthly income estimate.
-- Their daily safe-to-spend is computed as (wallet - goal_locks) / stretch_horizon_days.
-- Default 30 covers the most common "stretch this month" case.
-- Range check prevents zero-division and absurd inputs.

ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS stretch_horizon_days INTEGER NOT NULL DEFAULT 30
    CHECK (stretch_horizon_days BETWEEN 1 AND 365);
```

- [ ] **Step 2: Apply via the Supabase MCP**

Use `mcp__8cc36abe-...__apply_migration` with name `profiles_stretch_horizon` and the SQL above. (If the MCP isn't available, run `supabase migration up` against the linked project.)

Expected: migration applies cleanly, no rows touched (default propagates lazily).

- [ ] **Step 3: Verify the column exists**

Run via Supabase MCP `execute_sql`:
```sql
SELECT column_name, data_type, column_default, is_nullable
FROM information_schema.columns
WHERE table_name = 'profiles' AND column_name = 'stretch_horizon_days';
```
Expected: one row, `integer`, default `30`, `NOT NULL`.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20260506000000_profiles_stretch_horizon.sql
git commit -m "feat(profiles): add stretch_horizon_days for irregular-income users"
```

---

## Task 2: Detection helpers in `utils/paydayLogic.ts`

**Files:**
- Modify: `utils/paydayLogic.ts` (append three exports)
- Create: `__tests__/irregularIncome.test.ts`

- [ ] **Step 1: Write the failing test file**

`__tests__/irregularIncome.test.ts`:
```ts
import {
    isIrregularFrequency,
    hasIncomeEstimate,
    useStretchMode,
} from '../utils/paydayLogic';

describe('isIrregularFrequency', () => {
    it('matches irregular and ondemand (case-insensitive)', () => {
        expect(isIrregularFrequency('irregular')).toBe(true);
        expect(isIrregularFrequency('IRREGULAR')).toBe(true);
        expect(isIrregularFrequency('ondemand')).toBe(true);
        expect(isIrregularFrequency('On-demand')).toBe(true);
        expect(isIrregularFrequency('on_demand')).toBe(true);
    });

    it('returns false for monthly / weekly / biweekly / null / undefined / empty', () => {
        expect(isIrregularFrequency('monthly')).toBe(false);
        expect(isIrregularFrequency('weekly')).toBe(false);
        expect(isIrregularFrequency('biweekly')).toBe(false);
        expect(isIrregularFrequency(null)).toBe(false);
        expect(isIrregularFrequency(undefined)).toBe(false);
        expect(isIrregularFrequency('')).toBe(false);
    });
});

describe('hasIncomeEstimate', () => {
    it('returns true only when monthly_income > 0', () => {
        expect(hasIncomeEstimate({ monthly_income: 1200 })).toBe(true);
        expect(hasIncomeEstimate({ monthly_income: 0.01 })).toBe(true);
    });

    it('returns false for 0, null, undefined, missing', () => {
        expect(hasIncomeEstimate({ monthly_income: 0 })).toBe(false);
        expect(hasIncomeEstimate({ monthly_income: null })).toBe(false);
        expect(hasIncomeEstimate({ monthly_income: undefined })).toBe(false);
        expect(hasIncomeEstimate({})).toBe(false);
    });
});

describe('useStretchMode', () => {
    it('returns true only when irregular AND no estimate', () => {
        expect(useStretchMode({ pay_frequency: 'irregular', monthly_income: 0 })).toBe(true);
        expect(useStretchMode({ pay_frequency: 'ondemand', monthly_income: null })).toBe(true);
    });

    it('returns false for irregular with estimate', () => {
        expect(useStretchMode({ pay_frequency: 'irregular', monthly_income: 1200 })).toBe(false);
    });

    it('returns false for monthly users regardless of estimate', () => {
        expect(useStretchMode({ pay_frequency: 'monthly', monthly_income: 0 })).toBe(false);
        expect(useStretchMode({ pay_frequency: 'monthly', monthly_income: 1200 })).toBe(false);
    });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx jest __tests__/irregularIncome.test.ts`
Expected: FAIL with "isIrregularFrequency is not a function" (or similar).

- [ ] **Step 3: Add the three exports to `utils/paydayLogic.ts`**

Append below `getNormalizedMonthly`:

```ts
// ---- Irregular income detection -------------------------------------------

/** Matches both the app value 'ondemand' and the DB value 'irregular' (case-insensitive). */
export function isIrregularFrequency(freq: string | null | undefined): boolean {
    const f = String(freq ?? '').toLowerCase().trim().replace(/[\s-]+/g, '_');
    return f === 'ondemand' || f === 'on_demand' || f === 'irregular';
}

/** True only when the user has provided a positive monthly_income estimate. */
export function hasIncomeEstimate(profile: { monthly_income?: number | null }): boolean {
    return (profile?.monthly_income ?? 0) > 0;
}

/** True when the user is irregular AND has no estimate — drives stretch-mode UI/math. */
export function useStretchMode(profile: {
    pay_frequency?: string | null;
    monthly_income?: number | null;
}): boolean {
    return isIrregularFrequency(profile?.pay_frequency) && !hasIncomeEstimate(profile);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx jest __tests__/irregularIncome.test.ts`
Expected: PASS, 3 describe blocks, all green.

- [ ] **Step 5: Commit**

```bash
git add utils/paydayLogic.ts __tests__/irregularIncome.test.ts
git commit -m "feat(paydayLogic): add irregular-income detection helpers"
```

---

## Task 3: `getPayCycle` irregular branch

**Files:**
- Modify: `utils/payCycle.ts` (extend `PaydayProfile`, add irregular branch in `getPayCycle`)
- Modify: `__tests__/payCycle.test.ts` (add three cases)

- [ ] **Step 1: Write the failing tests**

Append to `__tests__/payCycle.test.ts` inside the existing `describe('pay cycle helpers', ...)` block:

```ts
    describe('irregular pay frequency', () => {
        it('uses calendar-month cycle when pay_frequency is irregular', () => {
            const cycle = getPayCycle(
                { pay_frequency: 'irregular' },
                new Date(2026, 4, 15), // May 15, 2026
            );

            expect(cycle.cycleStart).toEqual(new Date(2026, 4, 1));   // May 1
            expect(cycle.nextPayday).toEqual(new Date(2026, 5, 1));   // June 1
            expect(cycle.daysRemaining).toBe(17);                      // May 15 → June 1 (exclusive) = 17 days
        });

        it('uses calendar-month cycle when pay_frequency is ondemand (app value)', () => {
            const cycle = getPayCycle(
                { pay_frequency: 'ondemand' },
                new Date(2026, 4, 15),
            );

            expect(cycle.cycleStart).toEqual(new Date(2026, 4, 1));
            expect(cycle.nextPayday).toEqual(new Date(2026, 5, 1));
        });

        it('ignores pay_day / next_payday when irregular', () => {
            // Even if the row has stale pay_day/next_payday from before the user
            // switched to irregular, the irregular branch overrides them.
            const cycle = getPayCycle(
                {
                    pay_frequency: 'irregular',
                    pay_day: 25,
                    next_payday: '2026-05-25',
                    working_days_only: true,
                },
                new Date(2026, 4, 15),
            );

            expect(cycle.cycleStart).toEqual(new Date(2026, 4, 1));
            expect(cycle.nextPayday).toEqual(new Date(2026, 5, 1));
        });

        it('regression: monthly users are unchanged', () => {
            // Captures the existing behaviour for at least three sample dates.
            const cases: Array<[Date, Date, Date]> = [
                // [today, expected cycleStart, expected nextPayday]
                [new Date(2026, 4, 1),  new Date(2026, 3, 25), new Date(2026, 4, 25)], // May 1 → next Apr 25 / May 25
                [new Date(2026, 4, 15), new Date(2026, 3, 25), new Date(2026, 4, 25)], // May 15 → mid-cycle
                [new Date(2026, 4, 30), new Date(2026, 4, 25), new Date(2026, 5, 25)], // May 30 → past pay_day, roll
            ];
            for (const [today, expectedStart, expectedNext] of cases) {
                const cycle = getPayCycle({ pay_frequency: 'monthly', pay_day: 25 }, today);
                expect(cycle.cycleStart).toEqual(expectedStart);
                expect(cycle.nextPayday).toEqual(expectedNext);
            }
        });
    });
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx jest __tests__/payCycle.test.ts`
Expected: FAIL — the three irregular tests fail because `getPayCycle` does not branch on `pay_frequency`.

- [ ] **Step 3: Extend `PaydayProfile` and add the irregular branch**

In `utils/payCycle.ts`:

Update the `PaydayProfile` interface:
```ts
export interface PaydayProfile {
    next_payday?: string | Date | null;
    pay_day?: number | string | null;
    working_days_only?: boolean | null;
    pay_frequency?: string | null;
}
```

Import the helper at the top of the file:
```ts
import { isIrregularFrequency } from './paydayLogic';
```

Wait — `utils/payCycle.ts` lives in `utils/` and `paydayLogic.ts` is also in `utils/`. Use a relative import:
```ts
import { isIrregularFrequency } from '../utils/paydayLogic'; // ❌ wrong — same dir
```

Correct (same directory):
```ts
import { isIrregularFrequency } from './paydayLogic';
```

Add the branch as the **first** thing inside `getPayCycle` (before `parseDateOnly` etc.):

```ts
export function getPayCycle(profile: PaydayProfile | null | undefined, now = new Date()): PayCycle {
    const today = startOfLocalDay(now);

    // Irregular users have no scheduled payday. Use a synthetic calendar-month
    // cycle (1st → 1st of next month) so daily safe-to-spend math still works
    // for those who provide a monthly estimate. Stretch-mode users (no estimate)
    // bypass cycle math entirely at the call site.
    if (isIrregularFrequency(profile?.pay_frequency)) {
        const cycleStart = new Date(today.getFullYear(), today.getMonth(), 1);
        const nextPayday = new Date(today.getFullYear(), today.getMonth() + 1, 1);
        return {
            cycleStart,
            nextPayday,
            daysRemaining: daysUntilPayday(today, nextPayday),
        };
    }

    // ... existing body unchanged below — keep all current logic intact.
    const configuredNextPayday = parseDateOnly(profile?.next_payday);
    // ... etc.
}
```

When applying, preserve every existing line below the new `if` block exactly as it was (including the existing `const today = startOfLocalDay(now);` declaration — move it to **above** the irregular branch).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx jest __tests__/payCycle.test.ts`
Expected: PASS — all original tests still pass, plus four new irregular cases.

- [ ] **Step 5: Commit**

```bash
git add utils/payCycle.ts __tests__/payCycle.test.ts
git commit -m "feat(payCycle): add irregular branch (calendar-month cycle)"
```

---

## Task 4: Stretch-mode safe-to-spend in `useDashboardData`

**Files:**
- Modify: `hooks/useDashboardData.ts`

- [ ] **Step 1: Read the file to locate the safe-to-spend computation**

Run: `grep -n "monthly_income\|safeToSpend\|daily_safe\|getPayCycle\|pay_day\|next_payday\|stretch" hooks/useDashboardData.ts`

Identify:
- The Supabase profile select statement — needs `pay_frequency` and `stretch_horizon_days` added.
- The `getPayCycle(...)` call site — needs to also pass `pay_frequency` (the field is now part of `PaydayProfile`).
- The `calculateDailySafeToSpend(...)` call site — needs the stretch-mode early-out wrapped around it.

- [ ] **Step 2: Add new fields to the profile select**

Locate the `.select('...monthly_income, pay_day, next_payday, working_days_only...')` statement and append `, pay_frequency, stretch_horizon_days`. Example diff:

```diff
- .select('manual_wallet_balance, wallet_balance, monthly_income, pay_day, next_payday, working_days_only')
+ .select('manual_wallet_balance, wallet_balance, monthly_income, pay_day, next_payday, working_days_only, pay_frequency, stretch_horizon_days')
```

(The exact column list may differ — preserve all existing columns and only append the two new ones.)

- [ ] **Step 3: Import the stretch-mode helper**

Near the top, alongside the existing `getPayCycle` import:

```ts
import { useStretchMode } from '../utils/paydayLogic';
```

- [ ] **Step 4: Wrap the safe-to-spend calculation with the stretch-mode early-out**

Locate the section that computes `dailySafeToSpend` (or equivalent name — search for `calculateDailySafeToSpend`). Replace the existing single-line assignment with a branch:

```ts
const stretch = useStretchMode(profile);
const stretchHorizonDays = profile?.stretch_horizon_days ?? 30;

const dailySafeToSpend = stretch
    ? Math.max(0, (walletBalance - totalLockedForGoals) / Math.max(1, stretchHorizonDays))
    : calculateDailySafeToSpend(monthlyBudget, totalSpentInCycle, todaySpending, payCycle.daysRemaining);
```

Variable names (`walletBalance`, `totalLockedForGoals`, `monthlyBudget`, `totalSpentInCycle`, `todaySpending`, `payCycle`) MUST match the names already in scope in this hook. If a name differs, use the local equivalent. Do NOT introduce new state — every value already exists.

- [ ] **Step 5: Run the type checker**

Run: `npx tsc --noEmit`
Expected: PASS — no new errors. If `walletBalance` / `totalLockedForGoals` aren't already destructured at this scope, hoist their existing declarations above the safe-to-spend block; do not redefine them.

- [ ] **Step 6: Run the test suite**

Run: `npx jest`
Expected: PASS — all existing tests, plus our new ones from tasks 2 and 3.

- [ ] **Step 7: Commit**

```bash
git add hooks/useDashboardData.ts
git commit -m "feat(dashboard): stretch-mode safe-to-spend for irregular users"
```

---

## Task 5: `useChatContext` + `chat.tsx fetchContext`

**Files:**
- Modify: `hooks/useChatContext.ts`
- Modify: `app/(tabs)/chat.tsx` (the `fetchContext` function)

- [ ] **Step 1: Update `useChatContext.ts`**

a. Add `pay_frequency, stretch_horizon_days` to the profile select.
b. Import `isIrregularFrequency, hasIncomeEstimate, useStretchMode` from `../utils/paydayLogic`.
c. Apply the same stretch-mode branch as in Task 4 around the safe-to-spend calculation.
d. Add three new fields to the context payload returned to callers / sent to the edge function:

```ts
const isIrregular = isIrregularFrequency(profile?.pay_frequency);
const hasEstimate = hasIncomeEstimate(profile);

return {
    // ... existing fields ...
    is_irregular_income: isIrregular,
    has_income_estimate: hasEstimate,
    stretch_horizon_days: profile?.stretch_horizon_days ?? 30,
};
```

- [ ] **Step 2: Apply identical changes to `app/(tabs)/chat.tsx::fetchContext`**

The chat screen has its own inline `fetchContext` (per cerebrum: "fetchContext in chat.tsx" is a known parallel call site). Apply the same select-additions, import, branch, and payload fields. Search with: `grep -n "fetchContext\|monthly_income\|pay_frequency" app/\(tabs\)/chat.tsx`.

- [ ] **Step 3: Run type checker + tests**

```bash
npx tsc --noEmit
npx jest
```
Expected: PASS for both.

- [ ] **Step 4: Commit**

```bash
git add hooks/useChatContext.ts app/\(tabs\)/chat.tsx
git commit -m "feat(chat): pass irregular-income flags to Atlas context"
```

---

## Task 6: Payday trigger + notification cancel

**Files:**
- Modify: `lib/paydayTrigger.ts`
- Modify: `lib/notificationService.ts`
- Modify: `__tests__/paydayTrigger.test.ts`

- [ ] **Step 1: Write the failing test**

Append to `__tests__/paydayTrigger.test.ts` inside the `describe('checkAndProcessPayday', ...)` block:

```ts
  // ── Irregular pay frequency guard ───────────────────────────────────────

  it("returns 'not_payday' when pay_frequency is irregular", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 4, 15));

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({
        next_payday: null,
        monthly_income: 1200,            // even with an estimate, irregular returns not_payday
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: null,
        working_days_only: false,
        pay_frequency: 'irregular',
      }),
    );

    const result = await checkAndProcessPayday();
    expect(result.status).toBe('not_payday');
  });

  it("returns 'not_payday' when pay_frequency is ondemand (app value)", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 4, 15));

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({
        next_payday: null,
        monthly_income: 0,
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: null,
        working_days_only: false,
        pay_frequency: 'ondemand',
      }),
    );

    const result = await checkAndProcessPayday();
    expect(result.status).toBe('not_payday');
  });
```

- [ ] **Step 2: Run the test to verify it fails (or coincidentally passes)**

Run: `npx jest __tests__/paydayTrigger.test.ts`
Expected: PASS already, because the existing `if (!profile.next_payday || !profile.monthly_income)` short-circuits when `next_payday = null`. The test still serves as a regression guard.

If the second test (irregular w/ estimate, no next_payday) FAILS, proceed to step 3. If it passes, the explicit early-return in step 3 is still required as documentation + defence-in-depth (the column might be backfilled non-null by future migrations).

- [ ] **Step 3: Add the explicit early-return in `lib/paydayTrigger.ts`**

a. Update the SELECT statement at line ~23 to also fetch `pay_frequency`:

```ts
const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('next_payday, monthly_income, currency_symbol, last_income_processed_at, pay_day, working_days_only, pay_frequency')
    .eq('id', user.id)
    .single();
```

b. After the `profileError` check (around line 30), insert:

```ts
import { isIrregularFrequency } from '../utils/paydayLogic';
// ... at top of file ...

// (inside checkAndProcessPayday, after the profileError early-return:)
if (isIrregularFrequency(profile.pay_frequency)) {
    return { status: 'not_payday' };
}
```

- [ ] **Step 4: Add `cancelPaydayMidnightNotification` to `lib/notificationService.ts`**

Locate `schedulePaydayMidnightNotification` (line ~358 area, per cerebrum). Add a sibling export:

```ts
const PAYDAY_NOTIFICATION_ID_KEY = '@stashai:payday_notification_id';

/**
 * Cancels any previously-scheduled payday midnight notification.
 * Called when the user switches to irregular income.
 */
export async function cancelPaydayMidnightNotification(): Promise<void> {
    try {
        const id = await AsyncStorage.getItem(PAYDAY_NOTIFICATION_ID_KEY);
        if (id) {
            await Notifications.cancelScheduledNotificationAsync(id);
            await AsyncStorage.removeItem(PAYDAY_NOTIFICATION_ID_KEY);
        }
    } catch (err) {
        if (__DEV__) console.warn('[cancelPaydayMidnightNotification]', err);
    }
}
```

If the existing `schedulePaydayMidnightNotification` does NOT currently store an ID, modify it to do so:
- Capture the return value of `Notifications.scheduleNotificationAsync(...)` into a variable
- Persist it via `await AsyncStorage.setItem(PAYDAY_NOTIFICATION_ID_KEY, id);`

If `AsyncStorage` and/or `Notifications` are not already imported at the top of the file, add them:
```ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
```

- [ ] **Step 5: Run tests**

```bash
npx jest __tests__/paydayTrigger.test.ts
npx tsc --noEmit
```
Expected: PASS for both.

- [ ] **Step 6: Commit**

```bash
git add lib/paydayTrigger.ts lib/notificationService.ts __tests__/paydayTrigger.test.ts
git commit -m "feat(payday): skip trigger + cancel notification for irregular users"
```

---

## Task 7: Profile screen UI ([app/(tabs)/profile.tsx](app/(tabs)/profile.tsx))

**Files:**
- Modify: `app/(tabs)/profile.tsx`

- [ ] **Step 1: Update `PAY_FREQUENCIES` (line ~55)**

```ts
const PAY_FREQUENCIES = [
    { label: 'Weekly',     value: 'weekly' },
    { label: 'Bi-weekly',  value: 'biweekly' },
    { label: 'Monthly',    value: 'monthly' },
    { label: 'Irregular',  value: 'ondemand' },   // was: 'On-demand'
] as const;
```

- [ ] **Step 2: Add stretch_horizon_days state + select**

Near the existing state declarations:
```ts
const [stretchHorizonDays, setStretchHorizonDays] = useState(30);
```

Update the profile fetch select (line ~120):
```ts
.select('region, currency_code, currency_symbol, income_amount, pay_frequency, pay_day, working_days_only, stretch_horizon_days')
```

In the populate block:
```ts
if (typeof data.stretch_horizon_days === 'number') {
    setStretchHorizonDays(data.stretch_horizon_days);
}
```

- [ ] **Step 3: Import the helper**

```ts
import { isIrregularFrequency, ... existing imports } from '../../utils/paydayLogic';
```

- [ ] **Step 4: Add a derived flag in the component body**

```ts
const isIrregular = isIrregularFrequency(payFrequency);
```

- [ ] **Step 5: Conditionally render — wrap the pay-day picker + working-days toggle + next-payday display**

Identify the JSX block that renders the pay-day picker, working-days toggle, and "Next Payday: ..." text. Wrap with `{!isIrregular && (...)}` so they hide when Irregular is selected.

Identify the income-amount TextInput. Update its label conditionally:
```tsx
<Text style={styles.label}>
    {isIrregular ? 'Rough monthly estimate (optional)' : 'Monthly Income'}
</Text>
<TextInput
    /* existing props */
    placeholder={isIrregular ? 'e.g. £1,200 (or leave blank)' : '0.00'}
/>
```

- [ ] **Step 6: Add the stretch-horizon row (visible when Irregular AND amount blank/zero)**

After the income TextInput, before the save button:

```tsx
{isIrregular && (parseFloat(incomeAmount) || 0) <= 0 && (
    <View style={styles.row}>
        <Text style={styles.label}>Stretch this for</Text>
        <TextInput
            value={String(stretchHorizonDays)}
            onChangeText={(t) => {
                const n = parseInt(t.replace(/[^0-9]/g, ''), 10);
                if (Number.isFinite(n) && n >= 1 && n <= 365) {
                    setStretchHorizonDays(n);
                }
            }}
            keyboardType="number-pad"
            style={styles.input}
        />
        <Text style={styles.label}>days</Text>
    </View>
)}
```

(Use the project's existing styles. If `styles.row` doesn't exist, fall back to inline `{ flexDirection: 'row', alignItems: 'center', gap: 8 }`.)

- [ ] **Step 7: Update `handleUpdateIncome` (line ~151)**

Replace the body with:

```ts
const handleUpdateIncome = async () => {
    const isIrregular = isIrregularFrequency(payFrequency);
    const rawAmount = parseFloat(incomeAmount) || 0;

    if (!isIrregular && (isNaN(rawAmount) || rawAmount <= 0)) {
        Alert.alert('Error', 'Please enter a valid income amount');
        return;
    }

    if (!user) {
        Alert.alert('Error', 'User not authenticated');
        return;
    }

    setLoading(true);
    try {
        const normalizedValue = isIrregular ? rawAmount : getNormalizedMonthly(rawAmount, payFrequency);

        const upsertPayload: Record<string, unknown> = {
            id: user.id,
            income_amount: rawAmount,
            pay_frequency: toDbPayFrequency(payFrequency),
            monthly_income: normalizedValue,
            stretch_horizon_days: stretchHorizonDays,
        };

        if (isIrregular) {
            upsertPayload.pay_day = null;
            upsertPayload.next_payday = null;
            upsertPayload.working_days_only = false;
        } else {
            upsertPayload.pay_day = payDay;
            upsertPayload.next_payday = nextPayday.toISOString();
            upsertPayload.working_days_only = workingDaysOnly;
        }

        const { error } = await supabase
            .from('profiles')
            .upsert(upsertPayload, { onConflict: 'id' });

        if (error) {
            Alert.alert('Something went wrong', "We couldn't save your income. Please try again.");
            setLoading(false);
            return;
        }

        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

        if (isIrregular) {
            // Cancel any previously-scheduled payday notification.
            cancelPaydayMidnightNotification().catch(() => {});
            Alert.alert(
                'Income Updated',
                rawAmount > 0
                    ? `Saved as ${formatMoney(rawAmount, currencyCode as CurrencyCode)}/month estimate\nLog actual income via Add Cash`
                    : `Saved — wallet stretches across ${stretchHorizonDays} days\nLog income via Add Cash when received`,
            );
        } else {
            schedulePaydayMidnightNotification(nextPayday, normalizedValue, currencySymbol).catch(() => {});
            Alert.alert(
                'Income Updated',
                `Saved as ${formatMoney(normalizedValue, currencyCode as CurrencyCode)}/month\nNext Payday: ${nextPayday.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`,
            );
        }

        setLoading(false);
    } catch (err) {
        console.error('Save income error:', err);
        Alert.alert('Error', 'An unexpected error occurred');
        setLoading(false);
    }
};
```

Add the `cancelPaydayMidnightNotification` import to the top of the file (alongside the existing `schedulePaydayMidnightNotification` import).

- [ ] **Step 8: Type check**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add app/\(tabs\)/profile.tsx
git commit -m "feat(profile): irregular-income mode with stretch horizon"
```

---

## Task 8: Onboarding mirror

**Files:**
- Modify: `components/onboarding/OnboardingFlow.tsx`

- [ ] **Step 1: Locate the income step**

Run: `grep -n "pay_frequency\|monthly_income\|next_payday\|payDay\|working_days_only\|isIrregular" components/onboarding/OnboardingFlow.tsx`. Form state is at lines ~315–317; income step JSX is around lines ~1164–1255; save logic is around lines ~735–812.

- [ ] **Step 2: Add `stretch_horizon_days` to the form state**

In the `useState` block where `monthly_income`, `pay_frequency`, `next_payday` are defined:
```ts
stretch_horizon_days: 30,
```

- [ ] **Step 3: Import helpers**

```ts
import { isIrregularFrequency, toDbPayFrequency } from '../../utils/paydayLogic';
import { cancelPaydayMidnightNotification, schedulePaydayMidnightNotification } from '../../lib/notificationService';
```
(Skip imports already present.)

- [ ] **Step 4: Update the pay-frequency segmented control**

The existing segmented buttons render `formData.pay_frequency` values like `'Monthly'`, `'Weekly'`, `'Bi-weekly'`. Add `'Irregular'`:

Find the array driving the segments (likely an inline array or constant near line ~1218). Add `'Irregular'` as the fourth option.

- [ ] **Step 5: Add a derived flag**

Inside the income-step render function:
```ts
const isIrregular = isIrregularFrequency(formData.pay_frequency);
```

- [ ] **Step 6: Conditionally hide pay-day picker (line ~1249)**

Wrap the JSX block that renders `formData.next_payday.toLocaleDateString(...)` and the date picker with `{!isIrregular && (...)}`.

- [ ] **Step 7: Update the income field label + placeholder when irregular**

Find the `monthly_income` TextInput (line ~1164). Conditionally label and placeholder:
```tsx
<Text style={...}>{isIrregular ? 'Rough monthly estimate (optional)' : 'Monthly Income'}</Text>
<TextInput
    /* existing props */
    placeholder={isIrregular ? 'e.g. £1,200 (or leave blank)' : '0.00'}
/>
```

- [ ] **Step 8: Add stretch-horizon row when irregular AND no estimate**

Below the income TextInput, before the next-payday block:
```tsx
{isIrregular && (parseFloat(formData.monthly_income) || 0) <= 0 && (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}>
        <Text style={...}>Stretch this for</Text>
        <TextInput
            value={String(formData.stretch_horizon_days ?? 30)}
            onChangeText={(t) => {
                const n = parseInt(t.replace(/[^0-9]/g, ''), 10);
                if (Number.isFinite(n) && n >= 1 && n <= 365) {
                    updateField('stretch_horizon_days', n);
                }
            }}
            keyboardType="number-pad"
            style={...}
        />
        <Text style={...}>days</Text>
    </View>
)}
```

- [ ] **Step 9: Make the Continue button accept blank income when irregular**

Find the validator near line ~962 (`return parseFloat(formData.monthly_income) > 0 && ...`). Update:

```ts
const isIrregular = isIrregularFrequency(formData.pay_frequency);
const incomeOK = isIrregular || parseFloat(formData.monthly_income) > 0;
const paydayOK = isIrregular || formData.next_payday instanceof Date;
return incomeOK && paydayOK;
```

- [ ] **Step 10: Update `handleSave` (line ~735)**

Around line 791 where the upsert payload is built:

```ts
const isIrregular = isIrregularFrequency(formData.pay_frequency);
const rawAmount = parseFloat(formData.monthly_income) || 0;
const normalizedValue = isIrregular ? rawAmount : rawAmount; // monthly path already passes rawAmount as monthly

const profilePayload: Record<string, unknown> = {
    monthly_income: normalizedValue,
    pay_frequency: toDbPayFrequency(formData.pay_frequency),
    stretch_horizon_days: formData.stretch_horizon_days ?? 30,
};

if (isIrregular) {
    profilePayload.pay_day = null;
    profilePayload.next_payday = null;
    profilePayload.working_days_only = false;
} else {
    profilePayload.next_payday = formData.next_payday instanceof Date
        ? formData.next_payday.toISOString().split('T')[0]
        : formData.next_payday;
    profilePayload.pay_day = formData.next_payday instanceof Date
        ? formData.next_payday.getDate()
        : new Date(formData.next_payday).getDate();
}
```

Replace the existing inline upsert payload section with this. Preserve any other existing fields in the payload (currency, region, etc.) — only swap the income/payday-related keys.

After the upsert succeeds, gate the existing payday notification scheduler (line ~812):
```ts
if (!isIrregular && formData.next_payday instanceof Date && rawAmount > 0) {
    schedulePaydayMidnightNotification(formData.next_payday, rawAmount, currencySymbol);
}
```

(If the user previously had a scheduled payday and now picks irregular, also call `cancelPaydayMidnightNotification()` defensively.)

- [ ] **Step 11: Type check + run tests**

```bash
npx tsc --noEmit
npx jest
```
Expected: PASS.

- [ ] **Step 12: Commit**

```bash
git add components/onboarding/OnboardingFlow.tsx
git commit -m "feat(onboarding): irregular-income option mirrored from profile"
```

---

## Task 9: Dashboard label tweak ([app/(tabs)/index.tsx](app/(tabs)/index.tsx))

**Files:**
- Modify: `app/(tabs)/index.tsx`

- [ ] **Step 1: Locate the Daily Safe to Spend card**

Run: `grep -n "Daily Safe to Spend\|safeToSpend\|dailySafeToSpend\|stretch" app/\(tabs\)/index.tsx`

- [ ] **Step 2: Pull stretch-mode flag from useDashboardData**

If `useDashboardData` doesn't already expose `isStretchMode`/`stretchHorizonDays`, return them. In `hooks/useDashboardData.ts` add to the returned object:
```ts
return {
    // ... existing fields ...
    isStretchMode: stretch,
    stretchHorizonDays,
};
```

- [ ] **Step 3: Conditionally render the label + subtitle**

In `app/(tabs)/index.tsx`, replace the static "Daily Safe to Spend" header with:
```tsx
<Text style={styles.cardTitle}>
    {isStretchMode ? 'Stretch / day' : 'Daily Safe to Spend'}
</Text>
{isStretchMode && (
    <Text style={styles.cardSubtitle}>
        Available ÷ {stretchHorizonDays} days
    </Text>
)}
```

(If `styles.cardSubtitle` doesn't exist, use an inline style: `{ fontSize: 12, opacity: 0.6, marginTop: 2 }`.)

- [ ] **Step 4: Type check**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/\(tabs\)/index.tsx hooks/useDashboardData.ts
git commit -m "feat(dashboard): label as 'Stretch / day' when in stretch mode"
```

---

## Task 10: Pay Day calendar empty state ([app/(tabs)/calendar.tsx](app/(tabs)/calendar.tsx))

**Files:**
- Modify: `app/(tabs)/calendar.tsx`

- [ ] **Step 1: Locate the next-payday display + marked-dates logic**

Run: `grep -n "next_payday\|nextPayday\|markedDates\|pay_frequency\|monthly_income" app/\(tabs\)/calendar.tsx`

- [ ] **Step 2: Fetch + branch on `pay_frequency`**

Add `pay_frequency` to the existing profile select:
```ts
.select('next_payday, pay_day, working_days_only, monthly_income, currency_symbol, pay_frequency')
```

Import the helper:
```ts
import { isIrregularFrequency } from '../../utils/paydayLogic';
```

Compute the flag:
```ts
const isIrregular = isIrregularFrequency(profile?.pay_frequency);
```

- [ ] **Step 3: Skip payday-marker injection when irregular**

Wrap the block that adds the payday marker to `markedDates`:
```ts
if (!isIrregular && nextPaydayDate) {
    markedDates[toDateString(nextPaydayDate)] = { marked: true, dotColor: '...' };
}
```

- [ ] **Step 4: Replace the "Next Payday" strip with an empty-state card when irregular**

Find the JSX that renders `Next Payday: {formattedDate}`. Wrap and supplement:
```tsx
{isIrregular ? (
    <View style={styles.emptyStateCard}>
        <Text style={styles.emptyStateTitle}>No scheduled payday</Text>
        <Text style={styles.emptyStateBody}>
            Your income is irregular. Log money via Add Cash when it arrives.
        </Text>
        <Pressable onPress={() => setAddCashModalVisible(true)} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Add Cash</Text>
        </Pressable>
    </View>
) : (
    <Text style={styles.nextPaydayText}>
        Next Payday: {formattedNextPayday}
    </Text>
)}
```

If `setAddCashModalVisible` and the AddCashModal are not already mounted in this screen, wire it up the same way `app/(tabs)/profile.tsx` does (state + modal at the bottom of the JSX tree). Keep style names consistent with the existing screen.

- [ ] **Step 5: Type check**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/\(tabs\)/calendar.tsx
git commit -m "feat(calendar): empty-state for irregular-income users"
```

---

## Task 11: Atlas / Gemini prompt addition

**Files:**
- Modify: `supabase/functions/gemini-proxy/index.ts`

- [ ] **Step 1: Locate the system prompt definitions for the four affected actions**

Run: `grep -n "atlas_chat\|monthly_audit\|subscription_audit\|budget\|systemInstruction\|instructions:" supabase/functions/gemini-proxy/index.ts | head -40`

These actions are typically defined as separate prompt strings or builder functions inside the file. Find each and identify where the user context (`monthly_income`, etc.) is interpolated.

- [ ] **Step 2: Append the irregular clause to each affected prompt**

For each of `atlas_chat`, `monthly_audit`, `subscription_audit`, and `budget`, append (immediately before the closing back-tick / end of the prompt template):

```
If is_irregular_income is true and has_income_estimate is false, the user has no fixed monthly income. Do not reference 'until next payday', 'this month's salary', or any payday-relative timeframe. Frame all advice in terms of their current wallet balance and a stretch_horizon_days-day stretch window. If has_income_estimate is true, treat their estimate as a soft target — actual income will vary.
```

The three context fields (`is_irregular_income`, `has_income_estimate`, `stretch_horizon_days`) come from the request payload sent by `useChatContext` / `chat.tsx::fetchContext` in Task 5.

- [ ] **Step 3: Deploy the edge function**

Use the Supabase MCP `deploy_edge_function` for `gemini-proxy`. (Or `supabase functions deploy gemini-proxy` if MCP isn't available.)

Expected: deployment succeeds. Note the function version.

- [ ] **Step 4: Smoke test via the simulator**

In the iOS simulator (or a dev build):
- Sign in as a user, set Profile → Income → Irregular with no estimate.
- Open chat tab, ask "How much can I spend per day?"
- Verify Atlas does NOT mention "until next payday" or "this month's salary."

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/gemini-proxy/index.ts
git commit -m "feat(gemini-proxy): irregular-income context clause for Atlas + audits"
```

---

## Task 12: Final test pass + manual smoke

- [ ] **Step 1: Full unit test sweep**

```bash
npx jest
```
Expected: PASS — all suites green, including the three new/modified ones.

- [ ] **Step 2: Type check**

```bash
npx tsc --noEmit
```
Expected: PASS.

- [ ] **Step 3: Lint**

```bash
npx eslint .
```
Expected: PASS or pre-existing warnings only (no new errors).

- [ ] **Step 4: Manual smoke test (simulator or dev build)**

Run through these flows and check each off:

a. **New user — irregular w/o estimate**
   - Sign up → onboarding → pick "Irregular" → leave income blank → set stretch to 14 days → continue.
   - Dashboard shows "Stretch / day" with `(wallet − goal locks) ÷ 14`.
   - Chat with Atlas: "How much can I spend per day?" → reply does not mention payday.

b. **New user — irregular w/ estimate**
   - Same as (a) but enter £1,200 estimate.
   - Dashboard shows "Daily Safe to Spend" with calendar-month cycle math.
   - Last day of month: daily safe-to-spend ≈ remaining estimate.

c. **Existing monthly user → switch to irregular**
   - Profile → change frequency to Irregular → save.
   - Pay Day calendar: previous next-payday marker is gone; "No scheduled payday" card shows.
   - No payday notification fires the next day.

d. **Switching back to monthly**
   - Profile → change frequency back to Monthly → enter pay day 25 → save.
   - Pay Day calendar: marker reappears on the 25th.
   - Payday notification reschedules.

e. **Regression — monthly user untouched**
   - On a separate device or test account: dashboard, calendar, chat, audit all work identically to before. Spot-check daily safe-to-spend at three dates around the pay-day boundary.

- [ ] **Step 5: Push the branch**

```bash
git push -u origin claude/brave-tu-5b7323
```

- [ ] **Step 6: Update `.wolf/anatomy.md` and `.wolf/cerebrum.md`**

a. Append the new file (`__tests__/irregularIncome.test.ts`) and migration to `.wolf/anatomy.md` with one-line descriptions and token estimates.

b. Add a Key Learning to `.wolf/cerebrum.md`:

```
- **Irregular income mode (2026-05-06)** — `pay_frequency = 'irregular'` (DB) ↔ `'ondemand'` (app). Detection via `isIrregularFrequency` / `hasIncomeEstimate` / `useStretchMode` in `utils/paydayLogic.ts`. Irregular branch in `getPayCycle` returns calendar-month cycle. Stretch-mode safe-to-spend = `(wallet − goal_locks) / profile.stretch_horizon_days` at three call sites: `useDashboardData`, `useChatContext`, `chat.tsx::fetchContext`. `paydayTrigger` early-returns on irregular. `cancelPaydayMidnightNotification` clears the scheduled payday push when switching modes. Atlas prompts (atlas_chat, monthly_audit, subscription_audit, budget) get an irregular-aware clause. Profile + onboarding mirror each other 1:1 — relabelled "Irregular", optional estimate, conditional stretch-horizon row when estimate is blank.
```

- [ ] **Step 7: Final commit**

```bash
git add .wolf/anatomy.md .wolf/cerebrum.md
git commit -m "docs(wolf): record irregular-income implementation in anatomy + cerebrum"
git push
```

---

## Self-Review Checklist (run before handoff)

1. **Spec coverage** — every section in the design spec maps to at least one task:
   - §0 problem & decisions → covered by overall implementation
   - §1 data model → Task 1
   - §2 math (helpers, getPayCycle, safe-to-spend, Atlas context) → Tasks 2, 3, 4, 5, 11
   - §3 UI (profile, onboarding, dashboard, calendar) → Tasks 7, 8, 9, 10
   - §4 notifications → Task 6
   - §5 mode-switching semantics → covered in profile/onboarding save logic (Tasks 7, 8)
   - §6 edge cases → naturally exercised by the smoke tests in Task 12
   - §7 test plan → Tasks 2, 3, 6 (unit), Task 12 (manual)
   - §8 files touched → matches File Structure table above
   - §9 success criteria → Task 12 step 4

2. **Placeholder scan** — no "TBD" / "TODO" / "implement later" / "similar to" / "etc." in the steps. Each step that changes code includes the actual code or an exact diff fragment.

3. **Type consistency** — `isIrregularFrequency`, `hasIncomeEstimate`, `useStretchMode`, `cancelPaydayMidnightNotification` — names used identically across all tasks. `stretch_horizon_days` (DB) ↔ `stretchHorizonDays` (camelCase JS) consistent. `is_irregular_income`, `has_income_estimate`, `stretch_horizon_days` payload fields used identically in Tasks 5 and 11.
