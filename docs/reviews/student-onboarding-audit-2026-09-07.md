# Student onboarding audit — 7 September 2026

Reviewed the implemented React Native flow, its draft storage, authentication handoff, payment persistence and first-home weekly estimate. Exercised the running app in the iPhone 17e simulator. Changes are local; no production data or deployment was changed.

## Fixed

| Priority | Finding | Change |
| --- | --- | --- |
| P1 | Onboarding was marked complete before payments were saved. After a payment failure, retry could exit without saving them. | Completion now comes after successful payment writes. Read errors fail explicitly. A synchronous in-flight guard prevents repeated save taps. |
| P1 | Every payment became a monthly recurring payment and subscription, including one-off rent instalments. | Save confirmed entries as dated `planned_cashflows`, using stable origin keys. Same-name instalments remain separate. Edited retries remove only stale, unrecorded rows belonging to this onboarding. |
| P1 | A failed payment read could be treated as an empty list, overstating spending money. | Home checks query errors and shows an unavailable/retry state. It does not display an allowance or a Pro offer in that state. |
| P1 | Past-due unpaid payments disappeared from the calculation. | Keep overdue commitments reserved. Home reads dated payments and excludes recorded/matched or cancelled entries. |
| P2 | Students with a shortfall could not finish onboarding. | Added Save my plan to the shortfall result and a matching shortfall summary on signup. |
| P2 | Skipping bills could become “nothing due” on home; skipping an already populated list could change the saved calculation. | Preserve the skipped-bills mode in the home marker, retain its warning on signup/home, and offer skipping only while the list is empty. |
| P2 | The prefilled 28-day target was labelled as an actual money-arrival date. Expired dates could be accepted. | Default to target mode, reject same-day/past end dates, refresh the day on foreground, and return expired drafts to date selection. |
| P2 | “Set a new date” opened Money dates without changing the weekly plan's end date. | Added a date picker that updates the plan anchor and refreshes the allowance. |
| P2 | A slow draft write could recreate a completed draft after clearing it. Authentication could open before the latest draft was written. | Serialize writes/clears, cancel pending writes after success, persist before external authentication and write save-step changes immediately. |
| P2 | Corrupt draft fields could crash screens; an empty balance was saved as zero. | Validate restored shapes and dates, reject missing/non-finite balances, retain explicit zero and negative balances. |
| P2 | Google failures displayed Apple-specific retry copy; thrown auth errors escaped; resend could claim success despite a returned error. | Catch provider failures, retry the correct provider, check resend responses and prevent duplicate resend requests. |
| P2 | First-time setup inserted fictional subscriptions. | Removed sample subscription seeding from the completion path. |
| P2 | Decimal floating-point arithmetic could produce a tiny false shortfall. | Calculate payment totals and remaining balance in integer pennies before calculating the weekly amount. |

Existing completed accounts remain untouched by draft saving and no longer receive a marker claiming that the abandoned draft was saved. An edited starting balance on retry is reconciled with its existing starting ledger entry.

## Validation

- **77 tests pass across seven focused suites:** calculation, persistence, draft recovery, signup errors, home marker, home allowance and student money planning.
- **TypeScript passes.** Production onboarding/plan files pass ESLint with no warnings or errors. The broader lint command also reported existing import-order/default-import warnings in tests and the route wrapper.
- **iOS JavaScript bundle export passes.** This is not a signed native build or App Store release.
- **Simulator walkthrough:** welcome, balance entry, date target, manual payment sheet, back/edit navigation, £1,200 minus £680 over four weeks = £130/week, £400 minus £680 = £280 shortfall, and signup summaries. No account was created and no real statement was uploaded.
- `git diff --check` passes.

The full-suite run at the audit checkpoint had **312 passing suites / 5,840 passing tests**, with **five failures in three untouched suites**:

1. `analyticsFeatures.test.ts`: stale `onboarding_coach_style_set` registry entry and unmapped `/logging-reminder` route.
2. `dashboardPinnedWidgets.test.ts`: widget registry/order length mismatch.
3. `geminiProxyResponseStyle.test.ts`: two source-string expectations no longer match the working tree's chat implementation.

These checks concern existing code outside this patch; unrelated dashboard/chat changes were preserved. The full-suite process retained open handles after reporting its results and was stopped; focused final runs used `--forceExit`.

## Limits and follow-up

- No live Apple/Google/email provider round trip or live database save was performed. Save failures and auth errors are tested with mocks. The save uses the existing `planned_cashflows` schema; no new migration is introduced.
- Previously saved monthly subscriptions are not automatically rewritten: the old rows do not reliably identify whether they were genuine monthly costs or one-off instalments. The fix applies to new onboarding saves.
- The home-specific marker remains device-local under the existing architecture. Balances and payments are saved to the account, but the special weekly-home surface and skipped-bills metadata are not restored across reinstall/sign-out. Server-backed plan metadata is a separate persistence improvement.
- Save remains a sequence of client requests, with retry reconciliation and an in-flight guard; it is not a single database transaction. Cross-device concurrent onboarding saves were not validated.
- The implemented statement-upload and Pro surfaces were retained. This audit fixes their surrounding calculation/recovery behaviour without reverting the built design to the earlier brief.
