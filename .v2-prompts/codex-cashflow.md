# Codex task — Cashflow Prediction: paywall + reliability

## Repo
`/Users/ammad/Downloads/Projects/STASH_AI-v2` — branch `v2-deploy`. Expo / React Native app with Supabase edge functions in Deno.

## What's broken (user-reported)
"If the user clicks on the cashflow prediction instead of showing the red error if it's a free user it should show the paywall — and make sure the cashflow prediction actually works well."

There are two distinct surfaces today:
1. **Dashboard fetch** in `app/(tabs)/index.tsx` lines ~428–454 (`fetchCashflowSummary`). On any error it does `console.error(...)` and silently fails — paid users get no diagnostics, free users get nothing at all.
2. **Cashflow screen** at `app/cashflow.tsx`. For free users `invokeEdgeFunction('cashflow-summary')` throws (server returns 402 / `pro_required`). The screen catches it, sets `error = e.message`, and renders the message in a red error card. The `useEdgeFunctionError` helper at `hooks/useEdgeFunctionError.ts` already knows how to upgrade `pro_required` → paywall prompt, but that path runs ALONGSIDE `setError` so the red card still shows after the paywall confirm. We want the paywall to fire instead of the red card for free users.

## Files you own (no one else is touching these)
- `app/cashflow.tsx` — full ownership
- `supabase/functions/cashflow-summary/index.ts` — full ownership
- `app/(tabs)/index.tsx` — **ONLY** the `fetchCashflowSummary` function (lines ~428–454) and the `cashflowSummary` state / cache (lines ~79, ~173, ~215). DO NOT touch the Recent Activity section, the grid, the Debt card, FABs, or Net Worth tile — those are mid-edit by a sibling agent.

## Files you must NOT touch
- `hooks/useDashboardData.ts` (just got a debt-rework pass — leave alone)
- `components/DebtSummaryCard.tsx` (new file)
- `components/DebtBottomSheet.tsx`
- `app/_layout.tsx` (Cursor 1 is patching the bottom-sheet web bug there)
- `app/(tabs)/goals/[id].tsx`, `app/(tabs)/spending.tsx` (Cursor 1 / Cursor 2)
- Anything in `app/credit-card/` (Cursor 2)

## Required behaviour

### 1. Pro gate on the client BEFORE invoking the edge function
- In `app/cashflow.tsx`, on mount: read Pro status via `getSubscriptionStatus()` from `lib/subscription.ts`. The pattern used elsewhere is a layered check (RevenueCat → `profiles.is_pro` → `@stashai:last_known_pro` AsyncStorage cache) — look at `app/(tabs)/audit.tsx::resolveProStatus` for the canonical implementation and copy/extract it. Await `ensureStashProSync()` before the second-attempt check.
- If the user is NOT pro, do not invoke the edge function at all. Render a Pro-gate empty state with a CTA that opens `<ProPaywallModal>` (already imported across the app — see `app/(tabs)/index.tsx` for usage with `setPaywallVisible(true)` + `<ProPaywallModal visible={paywallVisible} onClose={...} onSubscribe={...} />`). The CTA copy: "Cashflow Prediction is a Pro feature — see exactly how your pay cycle will land before it happens. Upgrade to Pro."
- On successful subscribe (`onSubscribe` callback), `await ensureStashProSync()` then re-load the screen (refetch the summary).

### 2. Dashboard fetch must be silent on Pro-gate failure
- In `app/(tabs)/index.tsx::fetchCashflowSummary`: when `error.status === 402` or `error.code === 'pro_required'`, do not console.error — just set `setCashflowSummary(null)` and return. Free users have no dashboard cashflow tile and that's fine. Log every OTHER error path with `console.warn('[dashboard] cashflow-summary failed', error.message, error.code)`.

### 3. Edge function robustness
Audit `supabase/functions/cashflow-summary/index.ts` and harden these failure modes:
- **No `pay_day` / `next_payday` configured** (very common — irregular-income users). Use `utils/payCycle.ts::getPayCycle` logic — the cerebrum note for "Cashflow Hub stack (2026-05-11)" says the function ALREADY replicates this server-side for irregular users. Verify that's still true; if irregular detection misses any `pay_frequency` value, use `'ondemand'` AND `'irregular'` as the same case (also see `utils/paydayLogic.ts::isIrregularFrequency`).
- **No transactions in the cycle** — return zeros for expenses/income with `byCategory: []`, `largestMerchants: []`, `dailyAvg: 0`. Don't 500.
- **Subscriptions table query fails** — log and return `subscriptions: { monthlyEst: 0, dueThisCycle: [] }`, don't take the whole response down.
- **Previous-cycle comparison** when there are no prior-cycle transactions — return `comparison: null` (already in the type), don't `NaN` the `expensesDeltaPct`.
- **Currency**: when the user has multiple currencies in their transactions, pick the modal currency the same way `net-worth/index.ts` does (`currencyCounts` map, pick most-common). Don't crash.
- Every catch path: log `[cashflow-summary]` prefix + error.message + user.id (first 8 chars), return `{ error, code }` JSON with status 500 — but only after trying graceful fallbacks above.

### 4. Tests
- Update `__tests__/useCashflowSummary.test.ts` if your changes to the response shape break it (they probably don't — you're hardening, not reshaping). If you add a new `ProGated` state to the screen, add a quick render test in a new `__tests__/cashflowScreen.test.tsx` (jest + @testing-library/react-native). Don't go overboard — happy path + Pro-gate path is enough.

## Pattern references
- Pro-gate UI: `app/(tabs)/audit.tsx` is the canonical layered-fallback example. `openWeeklyRecap` in `app/(tabs)/index.tsx` is the helper-style version. Either is fine to mirror.
- Edge error mapping: `hooks/useEdgeFunctionError.ts` — re-use as-is in the screen; the screen should ONLY call `handleEdgeError` for unexpected codes (network, validation), NOT for `pro_required` since you're gating client-side now.
- Pro pricing disclosure: `<ProPaywallModal>` already renders the App Store-compliant disclosure block. You don't need to add any extra copy.

## Acceptance
- ✅ Free user opens `/cashflow` → sees Pro-gate empty state with paywall CTA, no red error, no network call to the edge function.
- ✅ Free user taps "Cashflow" entry on the calendar tab → same Pro-gate UI (NOT the red error from `handleEdgeError`'s Alert.alert).
- ✅ Pro user opens `/cashflow` with no transactions → sees zeros for everything, no 500, no error card.
- ✅ Pro user opens `/cashflow` with irregular income and no `pay_day` → sees a synthetic monthly cycle (cycle starts on the 1st), totals populated.
- ✅ Dashboard never logs `[dashboard] cashflow-summary failed` for free users.
- ✅ `npx tsc --noEmit --skipLibCheck` clean.

## Commit conventions
Branch off `v2-deploy`. Commit messages use Conventional Commits — look at recent log (`git log --oneline -10`) for style. Examples: `feat(cashflow): gate Pro on client + harden edge function`, `fix(cashflow): silent dashboard fetch when free`.

When done: open a PR against `v2-deploy` with a short summary listing every acceptance criterion verified.
