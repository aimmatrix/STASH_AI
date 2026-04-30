---
slug: pdf-import-subscription-dates
status: resolved
trigger: "PDF upload in import history adds all subscriptions to the 1st of the next month — user wants accurate billing dates as actually billed, not normalized to month start"
created: 2026-04-30
updated: 2026-04-30
---

# Debug Session: pdf-import-subscription-dates

## Symptoms

- **Expected behavior:** When a user uploads a PDF in the import history (bank statement import flow), each detected subscription should retain its actual billing date — the day the user is actually charged each month — so the billing calendar / dashboard reflects reality.
- **Actual behavior:** All detected subscriptions get added with `next_billing_date` (or equivalent) set to the 1st of the next month, regardless of when they actually bill. This causes user confusion (every subscription appears to charge on the 1st).
- **Error messages:** None — silent data correctness bug. No exception thrown.
- **Timeline:** Reported 2026-04-30. Affects current production behavior of the bank-statement import → subscription detection → save flow.
- **Reproduction:**
  1. Open the app, navigate to the import / bank-import screen
  2. Upload a PDF bank statement that contains recurring subscriptions (Netflix, Spotify, etc.) billed on various days of the month (not just the 1st)
  3. Run the AI analysis (analyze-bank-statement edge function)
  4. Confirm/save the detected subscriptions
  5. Check the subscriptions list / billing calendar — every subscription's next billing date is the 1st of next month

## Suspected Code Paths

- `supabase/functions/analyze-bank-statement/index.ts` — Gemini prompt may not be asking for / preserving the actual billing day
- `components/BankImportScreen.tsx` — client-side handling after analysis returns; this writes subscription rows
- `lib/subscriptionDetector.ts` — local detection / next-billing-date computation
- `lib/subscriptionBilling.ts` — getNextBillingDate / getNextCycleDate helpers
- `components/SubscriptionConfirmModal.tsx` — confirmation UI before save
- `components/SubscriptionCarousel.tsx` — display layer (probably not the bug)

## Current Focus

- **hypothesis:** The bank statement import flow either (a) discards the actual billing day from each detected subscription and falls back to a default like `new Date(year, month+1, 1)`, OR (b) the Gemini prompt does not request the actual billing day and the client uses a single default for all rows.
- **test:** Trace the data flow from `analyze-bank-statement/index.ts` Gemini response → `BankImportScreen.tsx` save handler → `subscriptions` table insert. Identify where `next_billing_date` is computed and whether it uses the transaction date from the statement.
- **expecting:** A line of code that defaults `next_billing_date` to start-of-next-month, ignoring the per-subscription billing day from the statement.
- **next_action:** Read the analyze-bank-statement edge function output schema and the BankImportScreen save path. Then read subscriptionBilling.ts helpers to confirm what they expect.

## Evidence

- timestamp: 2026-04-30T15:39
  finding: BOTH (a) AND (b) confirmed — the bug compounds across server and client.
  detail: |
    Server (`supabase/functions/analyze-bank-statement/index.ts`):
      - Gemini prompt example schema (line 932 pre-fix) declared `"next_due_date": null` as the literal example value, and never asked for `last_transaction_date` at all. So Gemini never extracted the actual billing day-of-month, and `next_due_date` came back null in practice.
      - Deterministic CSV path (`buildDeterministicAnalysis`, ~line 586 pre-fix) explicitly hardcoded `next_due_date: null` in every subscription object.
      - Simplified retry prompt (~line 1000 pre-fix) also used `next_due_date: null`.

    Client (`components/BankImportScreen.tsx::handleApplyToProfile`, lines 404-438 pre-fix):
      - Computed once: `const nextMonthFirst = new Date(); nextMonthFirst.setMonth(nextMonthFirst.getMonth() + 1, 1); const nextDueDate = nextMonthFirst.toISOString().split('T')[0];`
      - Applied that SAME value to every recurring_payments row's `next_due_date` AND every subscriptions row's `next_billing_date`.
      - Wrote `billing_day: today.getDate()` for every row — i.e. whichever day the user happened to import on, not the actual billing day.

    Result: every detected subscription landed on the 1st of next month with `billing_day` equal to the import day. Both UI surfaces (carousel + billing calendar) and the auto-billing worker (`lib/subscriptionBilling.ts::processSubscriptionBilling`) were therefore wrong.

## Eliminated

- `lib/subscriptionDetector.ts` is correct — it derives `estimatedBillingDay` from the latest transaction's `getDate()` and `confirmSubscription()` honours it. The bug bypasses this code entirely (BankImportScreen never calls confirmSubscription).
- `lib/subscriptionBilling.ts::getNextCycleDate` is correct — given a real `billing_day` it preserves it. The bug feeds it a corrupted `billing_day` from import day.
- `components/SubscriptionCarousel.tsx` is read-only — display reflects whatever was written.

## Resolution

- **Root cause:** Two compounding defects, one server-side and one client-side, both feeding into the `subscriptions` table writes during the bank-statement import flow.

- **Fix (3 layers, defence in depth):**

  1. **Edge function prompt** (`supabase/functions/analyze-bank-statement/index.ts`):
     - Gemini schema now requests `last_transaction_date` (YYYY-MM-DD of most recent statement entry) AND `next_due_date` (rolled forward by one cycle, preserving day-of-month).
     - Prompt explicitly forbids defaulting to the 1st of the month.
     - Same fields added to the simplified retry prompt.

  2. **Edge function deterministic CSV path** + **server-side sanitiser**:
     - Added `formatLocalDate()` and `computeNextDueDate(lastDate, cycle)` helpers that preserve day-of-month with leap-year/short-month clamping (Jan 31 → Feb 28/29).
     - `buildDeterministicAnalysis` now sorts each merchant's transactions, takes the latest, and rolls it forward by one cycle.
     - After Gemini returns, if we have parsed CSV transactions, a sanitiser walks `analysis.subscriptions` and overwrites `last_transaction_date` / `next_due_date` from the real CSV — defence in depth against the model ignoring the prompt.

  3. **Client save handler** (`components/BankImportScreen.tsx::handleApplyToProfile`):
     - Extracted shared `resolveBillingSchedule(sub, now?)` into `lib/importBillingSchedule.ts`. Priority: server `next_due_date` → roll(`last_transaction_date`) → roll(`now`). Fallback rolls by ONE CYCLE, NEVER to first-of-next-month.
     - `next_billing_date` and `billing_day` are now derived from the same resolved date, so the carousel and billing-cycle worker can roll future cycles correctly.
     - Removed the `nextMonthFirst.setMonth(month+1, 1)` default entirely.

- **Test coverage:** `__tests__/importBillingSchedule.test.ts` — 18 unit tests covering monthly/yearly day-of-month preservation, leap-year/short-month clamping, December → January rollover, biweekly/weekly stride, the variety-of-billing-days regression scenario from the user report (3rd, 7th, 15th, 22nd, 28th — all preserved), and an explicit guard "no fallback path produces -01 unless that's the user's actual day". `npx jest` shows 56/56 tests pass across all 5 suites.

- **Files touched:**
  - `supabase/functions/analyze-bank-statement/index.ts` — prompt + deterministic path + server-side sanitiser
  - `components/BankImportScreen.tsx` — uses shared resolver, no local first-of-next-month default
  - `lib/importBillingSchedule.ts` — NEW shared resolver + helpers
  - `__tests__/importBillingSchedule.test.ts` — NEW 18-test regression suite
  - `.wolf/buglog.json` — bug-152 logged
  - `.wolf/cerebrum.md` — Key Learning + Do-Not-Repeat entries
  - `.wolf/memory.md` — session entries

- **Logged as bug-152 in `.wolf/buglog.json`.**

- **Follow-up:** `components/onboarding/OnboardingFlow.tsx` (lines 843-883) has a parallel save path that also writes `subscriptions` rows from imported analysis. It currently does `next_billing_date: sub.next_due_date || subRows[0]?.next_due_date` and `billing_day: today.getDate()` — partially correct but still uses today.getDate() for billing_day. Worth migrating it to `resolveBillingSchedule` too on the next onboarding pass. Logged in cerebrum.md as a watch-out.
