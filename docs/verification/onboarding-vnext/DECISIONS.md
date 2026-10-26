# Onboarding vNext — DECISIONS

Format: problem → evidence → chosen behaviour → verification.

## D1 Flow selection without changing the production default
- Problem: build the candidate fully but keep swipe v3 the default and keep resumed drafts on their own flow.
- Evidence: `PlanOnboardingFlow` records the variant once per draft; `swipeOnboarding` is baked from `STASH_SWIPE_ONBOARDING` and its OTA receipt handling needed special care (docs/verification/swipe-v3/review-1.md).
- Chosen: draft `variant: 'vnext'` + `vnextVersion: 1`, recorded at creation. Selection order for a fresh draft: `__DEV__` override (AsyncStorage `dev_onboarding_flow_v1`, set from a dev-only selector that renders nothing outside `__DEV__`) → `featureFlags.onboardingVNext` (default `false`, **not** wired to any env var, so no build can switch it on by accident) → existing swipe/Questions logic. Flags unavailable → defaults.
- Rejected: an env var (adds an OTA-receipt hazard for a dev-only candidate); a second experiment platform.
- Verification: `__tests__/onboardingVNextFlow.test.ts(x)` (selection precedence, resumed drafts keep variant, flag absent).

## D2 Rollback-safe draft shape
- Problem: an older bundle reading a vNext draft must not lose it.
- Evidence: old `readPlanDraft` maps unknown variants to Questions and nulls drafts whose `screen` is not in `PLAN_SCREEN_ORDER`.
- Chosen: vNext uses only existing screen names (`welcome, money, date, payments, reveal, save`) and keeps `payments`/`paymentsMode` synced from its bills on every change, so an older reader resumes the same balance/date/bills in the Questions flow. New fields are optional and sanitised individually; malformed bills are dropped one by one.
- Verification: planDraft tests with legacy, malformed and vNext drafts.

## D3 Bills: knowledge separate from value
- Problem: unknown, estimate, entered, statement must stay distinct; old `paymentsMode` must not be overloaded.
- Chosen: `lib/plan/planBills.ts` `PlanBill { amount|null, amountBasis, due|null, dueBasis, repeat }` + `billsAnswer: listed|none|later`; derived `PlanPayment` rows carry provenance in their id prefix (`bill-row:` / `bill-est:`), never in a translated name. `BillsState` closed enum: none_due, confirmed, estimated, partial, unknown. `paymentsMode` keeps its old meaning (`added` when anything is counted).
- Estimates: GBP only, the existing "typical UK student" monthly figures (rent 529, bills 84, subscriptions 13), always labelled Estimate. No converted estimates for other currencies.
- Recurrence: only the person's explicit "Repeats every month" (offered only when a second payment can fall before the end date). Unknown dates are reserved conservatively (once; or `habitPaymentCount` times for monthly) and labelled.
- Verification: `__tests__/planBills.test.ts` incl. brief fixtures.

## D4 Dates contract (unchanged policy, now written down)
- Spending days = today … day before the end date (`computePlan.days`). Bills due today … end date inclusive are reserved from current money; overdue unpaid stay reserved; already-paid bills are not entered. Monthly series clamp 29–31 to short months. Max period 182 days (same as savePlan's habit check).

## D5 Minor units
- Problem: `computePlan` rounded in pennies; OMR has 3 decimals.
- Chosen: optional `currencyCode` on `PlanMathInput`; without it behaviour is byte-identical (factor 100). vNext Reveal, vNext save and Home for vNext accounts pass it. All 10 other supported currencies have 2 decimals, so only OMR changes, and only for vNext.

## D6 Negative balance
- Model supports it (Starting Balance written as an expense row, shortfall on Home). Decimal pads have no minus key, so vNext offers an explicit "My account is overdrawn" switch; the shortfall is labelled as caused by the overdraft, never clamped to zero, and unused overdraft is never counted as money.

## D7 Reserve
- "Keep money outside this plan" disclosure, default zero, at most the available balance, stored in the existing `weekly_plans.protected_amount`. It reduces spending money once and never moves money. A shortfall caused by the reserve is labelled as such.

## D8 Partial bills on Home
- Problem: "before remaining bills" must survive saving, but `weekly_plans.payments_mode` has a CHECK constraint (`added|none|later`) and no production migration may be applied.
- Chosen: device marker `plan_home_v1` gains `flow: 'vnext'` and `billsUnknown`. Prepared migration `supabase/migrations/<ts>_weekly_plans_vnext_fields.sql` adds nullable `onboarding_flow` and `bills_unknown`; the client writes them only for vNext saves and retries without them on PostgREST "unknown column" (PGRST204), and reads them through `select('*')` so the read works before and after the migration. Until the migration is applied the partial-bills qualifier is device-local; numbers are unaffected either way.

## D9 Home first-use slot and the Pro CTA
- Problem: the first useful action must lead Home for a new vNext account without pushing an eligible Pro promotion/expiry CTA off the top, and without a prompt cascade.
- Chosen: `'first_money_action'` is the first candidate in `lib/homeNextStep.ts`'s quiet-day slot, so it takes the one next-step slot only. Render order in `app/(tabs)/index.tsx` is unchanged above it: `PromoBanner` (the Pro promotion/expiry CTA) → hero number + plan qualifier → first-use card. While the card is active the scan-gift popup and the automatic notification pre-prompt are held, the FAB is quietened (one filled button), and the default logging reminder is not switched on for vNext accounts in their first days. Eligibility: vNext plans only, 7 days from save, not dismissed, no reminder already set.
- Verification: `__tests__/firstUseHome.test.tsx`, `homeNextStep.test.ts`, `loggingReminder.test.ts`; dev preview captures `se-30…se-35`.

## D10 Screenshot history never double-subtracts
- Problem: a bank screenshot shows spending that is already reflected in the balance the plan started from.
- Chosen: the anchor is the later of the plan's save day and the last balance check-in. Rows before it are saved as balance-neutral history (`source: 'statement_import'`, no wallet/account move, no round-up); rows after it are normal expenses; rows ON the anchor day are asked about once ("Already included" / "Spent after") and Save stays off until answered. Edit/delete of `statement_import` rows already skip balance moves.
- Verification: `__tests__/firstUseScan.test.ts`, the vNext block in `applyScannedTransactions.test.ts`.

## D11 Keyboard: one Done
- Evidence (native, SE): React Native adds its own toolbar with a "Done" button above number pads whenever `returnKeyType` is `'done'` (the app's TextInput default), on top of the flow's footer Done row — two Done controls.
- Chosen: vNext numeric inputs pass `returnKeyType="default"`; the footer Done row (both platforms) stays; the footer drops its home-indicator inset while the keyboard is up.
- Verification: `p17-02-money-keyboard.png` (one Done, button above the pad).

## D12 The plan picture never implies a zero it doesn't know
- Chosen: no money bar before an amount is entered; no "Bills £0" row while bills are unanswered or unpriced (only when "Nothing due" makes zero true); before bills are asked, the green segment reads "Before bills {amount}", not "Left to spend".
- Verification: native captures `se-04-money-filled`, `se-21-reveal-bills-later`; i18n suite (new source in 7 languages).

## D13 Largest text sizes
- Chosen: the stage header is a bar title (capped 1.3×, one line, like iOS navigation titles); timeline axis labels capped 1.4× and half-width each; bill tiles go one per row above 1.5× with labels capped 2× and no fixed line height (RN scaled the line height past the capped font); currency signs capped with their inputs (1.6×). Body copy and headings keep scaling; screens without a keyboard put the footer inside the scroll above 1.5× (existing VFrame rule).
- Verification: `se-40…se-44-xxxl-*` at Accessibility XXXL.

## D14 Shared calendar and sign-in fixes kept small
- The shared plan `MonthGrid` announced days as ISO keys ("2026-10-01"); it now speaks the date in the active language and keeps the key as `testID` (`plan-day-<iso>`). `DateSheet` says Today/Tomorrow instead of "in 0 days". The shared save screen no longer repeats a social provider's untranslated error under the translated "Sign-in didn't complete" line (a cancel already returns no error). These touch the legacy flows too; each has a test.
- Verification: `planHomeDateSheet.test.tsx` (+1 case), `planSwipeFlow.test.tsx`, `onboardingVNextFlow.test.tsx` (Apple failure case, proven to fail on the old behaviour).

## D15 Independent review (Phase F): what changed
An independent read-only review of the full diff returned nine findings. No crash or hook-order defect was found. Each finding was verified in the code before fixing.
1. **Anchor = when the balance was stated** (was the marker's `savedAt`, which Home's date change rewrites and which can be days after the balance was typed).
   - The draft stamps `balanceAt` on every balance edit, or the statement's closing date when its closing balance is used.
   - Save writes it as `openingBalanceAt` (never later than the save) on the device marker, which recovery and Home's date change carry forward.
   - Tests: `firstUseScan`, `planPersistVNext`, `onboardingVNextFlow`.
2. **"Scan more" re-reads the anchor and resets the anchor-day answer.** A balance match in between moves it.
   - Test: `scanFirstUseAnchor.test.tsx`, proven to fail without the fix.
3. **First-use Save is off while the anchor loads.** The wait is bounded: each read has an 8 s deadline, and the phone's marker stands in for a slow server.
   - Test: `scanFirstUseAnchor`.
4. **Only `type: 'expense'` rows count as a logged first action.** Not check-in adjustments, pot/goal transfers, statement backfill or the Starting Balance.
   - The recent feed now selects `type, source`.
   - Test: `firstUseHome` (`countLoggedSince`).
5. **Auto-presented asks wait while first-use eligibility is still unknown.** These are the scan-gift popup and the notification pre-prompt (its show effect too).
   - Non-vNext accounts resolve to "not eligible" from local reads within one render, so they keep their prompts.
6. **Same number on Home.**
   - An estimate already past its date (resumed draft) is saved as due today.
   - A 3-decimal reserve is rounded up to the 2 decimals `protected_amount` stores, within the balance.
   - The daily allowance is floored to two decimals for every currency, so a 3-decimal currency's daily is never shown rounded up. Sums keep the currency's own minor unit; this supersedes the daily part of D5.
   - Tests: `planPersistVNext`, `planBills`, `onboardingVNextUnits`.
7. **"Before remaining bills" clears once the person adds a bill on Home** (a planned payment without the onboarding's `weekly-plan:` origin). Changing the date alone does not clear it.
   - Test: `usePlanWeek`.
8. **Statement bill ids are capped at 64 characters** (still unique: they keep the row index). A rescan never re-adds a bill the person edited.
   - Test: `onboardingVNextFlow` "statement bills", proven to fail without the fix.
9. **Offline cold start**: when the plan read fails while offline, the card still offers "Enter an expense".
   - Test: `firstUseHome`.

Also from the final native pass:
- The Dev flow chips keep the language and currency chosen on Welcome.
- The reserve error renders above its field, so the small-screen footer can't hide it.
- The stage header mirrors in Arabic: Back on the right, pointing right.

(Further decisions appended as the build proceeds.)

## D16 — Calmer visual pass (23 Oct, after the first commit)

**Problem.** Ammad found the screens "too much on the eyes": every screen had extra lines, cards and a second picture of the same numbers.
**Evidence.** Design canvas approved in chat ("Looks good"): https://claude.ai/artifact/QitfbkPWGQHPLjGJg5Kshk, checked against `docs/design/PRINCIPLES.md`.
**Chosen behavior.** Same flow, data and maths; fewer things on each screen:
- Flat navy background (no ambient glow); headings 30/36 weight 700.
- Welcome: "No bank connection needed." becomes a small tick line under the button.
- Money: one underlined amount (no box, no bar). Overdrawn, Add up my accounts and money kept outside sit inside one "More options" disclosure, which opens itself for a draft that uses them. The double-count line is gone; the first-use scan already asks about it.
- Date: no "Before bills" daily preview and no bar. The chosen date and "I don't know yet" are pinned above the button.
- Bills: one list. Each kind is its bill (tap to edit, as before) or an "Add" row; "Add another payment" is the last row once an Other payment exists. The per-bill "We'll include…" line and the bar are replaced by one "{amount} set aside for bills" line.
- Plan: number, date, one estimate note and one bar with its labels side by side. The sum table, "not a guarantee" line and the edit rows moved into How it's worked out (which already had the sum and edits).
- Save: no name field in vNext (`askName: false`); the swipe flow keeps it.
- Home card: title "Add what you've spent" so it no longer repeats the button; the free-scan count sits beside "Enter an expense instead".
**Kept deliberately.** The Pro card on Home (workflow rule: eligible users' Pro CTA stays near the top), the Have a code? row on Save, and the existing heading copy (already translated in eight languages).
**Verification.** tsc 0; eslint 0 errors; onboarding suites 1 423/1 423; full jest fails only `storeBilledI18n` (pre-existing on base). Native: iPhone 17 sim, screenshots `screenshots/clean-*.png`.

## D17 — Small screen, largest text and Arabic pass on main (26 Oct)

**Scope.** `main` at 73f30f51, which includes the calmer pass (D16) plus the later journey and statement-step work. Checked on a private iPhone SE (3rd gen, 375×667) simulator: at default text, at Accessibility XXXL, and with the device set to Arabic. Screenshots are in `screenshots/calm-checks/` (before/after pairs where something was fixed).
**Fixed.**
- Welcome on SE: the lead was cut in half behind the footer. On screens under 700 pt the example card tightens and drops its daily line.
- Save at XXXL: the summary card and the pinned Log in row pushed every sign-in button off screen. Captions ("Not saved yet", the daily line, the estimate notes, Log in) are now capped at 1.4×. The heading, amount and buttons still scale.
- Plan at XXXL: the estimate note was clamped with "…" so it lost its meaning. It is now unclamped and capped at 1.4×. The legend and "How it's worked out" are capped too. Fixed `lineHeight`s that kept scaling past the cap were removed, because they dropped the swatches and the chevron off their line.
- How it's worked out at XXXL: the title filled the sheet and labels split mid-word ("Av/aila/ble"). The sheet title (shared `PlanSheet`) is capped at 1.8×, like the screen headings, and rows stack the label above the amount past 1.5×.
- Money and Welcome at XXXL: the GBP and "EN · £" chips grew as large as the amount. Both are capped at 1.4×.
- Arabic calendar: every weekday showed "ا", because each Arabic day name starts with "ال" and the code took the first letter. It now uses the locale's narrow weekday names, as MonthGrid does (regression test added).
- Arabic: the Build my plan arrow now points left. The plan bar and legend mirror. Save's header (`StepHeader`, shared with the older flows) now puts Back on the right, pointing right, like `StageHeader`.
**Not changed (flagged).**
- Arabic paragraphs are left-aligned app-wide, because the app deliberately doesn't force RTL. Fixing that is a broader decision than these screens.
- Back sometimes ignored its first tap on the simulator. With logging in place it never reproduced: every logged tap reached `stepBack` first time. The misses came right after a cold relaunch, a sheet closing or a code reload, so it is probably the dev build or simulator. Unconfirmed on a device.
**Verification.** tsc 0; eslint 0 errors on changed files; onboarding suites 1 614/1 614; the new Arabic weekday test fails on the old code and passes on the fix.
