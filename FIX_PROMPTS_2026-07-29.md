# Fix prompts — 2026-07-29 ship batch

Seven user-reported issues, traced to root cause in the codebase. Each prompt below is self-contained — hand one prompt to one agent/session on its own branch. Issues 3 and 7 (keyboard Done button + keyboard covering inputs) are merged into a single prompt because they touch the same files.

**Done bar for every prompt:** `npx tsc --noEmit` clean, lint clean, jest green, then verify on the iOS simulator (cold relaunch after edits — Fast Refresh ghosts are a known issue in this repo). Do not report done if any step fails; report the failure output instead.

---

## Prompt 1 — Income doesn't convert when the user changes region/currency

**Bug:** Change currency in Settings (e.g. GBP → NGN) and everything converts except the income section — £10 becomes ₦10 (symbol flips, number doesn't).

**How conversion works today:** Currency change is a real DB re-denomination, not display-side. `context/CurrencyContext.tsx` → `setCurrency` (line ~118) fetches an FX rate (`lib/exchangeRates.ts` `getExchangeRate`) and `convertAllBalances` (lines ~243–408) multiplies stored values by the rate and writes them back for: `profiles.manual_wallet_balance / monthly_income / monthly_budget / budget_limits`, `pots`, `goals`, `category_budgets`, `obligations`, `subscriptions`, `recurring_payments`, `transactions`, manual `bank_accounts`. Then `conversionVersion` increments and the dashboard refetches (`app/(tabs)/index.tsx:639–643`).

**Root cause:** `profiles.income_amount` (the raw per-paycheck amount the user typed, saved at `app/(tabs)/profile.tsx:673`) is **missing from `convertAllBalances`** — it's neither in the profile select at `CurrencyContext.tsx:131` nor updated anywhere. Only `monthly_income` converts (`CurrencyContext.tsx:257–259`).

**Three downstream consequences to fix in the same pass:**
1. **Settings income input shows the stale number** — `app/(tabs)/profile.tsx` loads `incomeAmount` local state once on mount (lines ~394–402) and renders `{currencySymbol}` as prefix (line ~1280). Symbol updates on currency change, number never does. Nothing in profile.tsx listens to `conversionVersion`.
2. **Re-save regression** — the next `handleUpdateIncome` (profile.tsx:649) recomputes `monthly_income` from the stale raw `income_amount` (lines 669–675), silently reverting the converted `monthly_income` in the DB. Dashboard income (Monthly review "Money in", tax cards, budget rebalance) snaps back to old-magnitude numbers.
3. **Payday credits in the wrong scale** — `lib/paydayTrigger.ts:136–146` prefers `rawPerPaycheck = Number(profile.income_amount)` when crediting weekly/biweekly paychecks; after GBP→NGN it credits ₦10 instead of the converted amount.

**Also fix (same bug family, found in the trace):** the `conversionVersion` effect at `index.tsx:639–643` only calls `refetch()` — it does NOT call `fetchCashflowSummary(true)` / `fetchNetWorth(true)`, so the cashflow tile ("X spent of Y income", `index.tsx:~3101`) keeps old-currency magnitudes with the new symbol until pull-to-refresh.

**Fix:**
1. Add `income_amount` to the select at `CurrencyContext.tsx:131` and convert it in `convertAllBalances` alongside `monthly_income`: `roundTo(Number(profile.income_amount) * rate, newCode)`, only when non-null/non-zero.
2. In profile.tsx, after `setCurrencyContext(...)` resolves in `handleSaveRegionalSettings` (line ~740), re-fetch `income_amount` from the profile (or scale the local `incomeAmount` state by the same rate) so the input shows the converted value immediately.
3. In the `conversionVersion` effect at `index.tsx:639–643`, also force-refresh the cashflow summary and net worth (`fetchCashflowSummary(true)`, `fetchNetWorth(true)` — same calls used by pull-to-refresh at `index.tsx:2215–2217`).

**Guardrails:** This is money-math — no model downgrades on the conversion code. Respect the existing convert-prompt flow (user can decline conversion; if declined, do NOT convert `income_amount` either — keep it consistent with `monthly_income` handling). `profiles.income_amount` already exists; no migration needed. Don't touch `lib/incomeMode.ts` / `income_sources` — income-mode stores no amounts and is currency-clean.

**Verify on sim:** set income to 10 in GBP → switch currency to NGN accepting conversion → Settings income shows the converted amount with ₦; save income again and confirm dashboard "Money in" does NOT revert; cashflow tile magnitude updates without pull-to-refresh. Add a jest test for the `convertAllBalances` profile-update shape including `income_amount`.

---

## Prompt 2 — "Edit dashboard" shows £ instead of the selected currency

**Bug:** In dashboard edit mode, amounts render with £ even when the user's currency is something else.

**Key finding:** There is NO literal `£` in the edit-dashboard chrome itself (`components/DashboardEditRow.tsx`, `components/DashboardCustomizeModal.tsx`, `lib/dashboardWidgets.ts`, edit-mode block at `app/(tabs)/index.tsx:2384–2450` are all clean). Edit mode mounts **live widget bodies** (`index.tsx:2398` → `renderDashboardWidget(id)`), so the £ comes from widgets that pin/hardcode currency. Fix these sources, in likelihood order:

1. **RunwayWidget ("Making it last")** — `components/RunwayWidget.tsx:92` uses `formatMoneyAnyCurrency(amount, state?.currency ?? currencyCode)`. Runways store a frozen per-runway `currency` (`lib/runwayStore.ts:149–153`, "v1 is SINGLE-CURRENCY per runway") and the runway store is NOT in `convertAllBalances` (`context/CurrencyContext.tsx:243–408`). A runway created under GBP renders £ forever. Fix: when the user accepts balance conversion in `convertAllBalances`, also convert the active runway's amounts and update its stored `currency` to the new code (follow the same rate/rounding pattern as the other tables; runway state lives in `lib/runwayStore.ts` — check whether it's a DB table or local store and convert accordingly).
2. **Monthly review pinned to GBP** — `constants/Currencies.ts:103–105` `getReviewCurrencyCode(walletCurrency, isUk)` returns `'GBP'` whenever `isUk`; consumed at `index.tsx:361–362`, passed at `2134–2135`. UK-region users see £ on "Money in / Expenses / Net" regardless of selected currency. Decide with a bias to wallet currency: if the user explicitly selected a non-GBP currency, the review row should follow `currencyCode`. Change the pin so it only applies when wallet currency IS GBP (i.e. `isUk && walletCurrency === 'GBP'`), preserving the original intent.
3. **Hardcoded `£` literals reachable from dashboard flows** — replace with `currencySymbol` from `useCurrency()`:
   - `components/EditDebtModal.tsx:142,168` (literal `<Text>£</Text>` input prefixes)
   - `components/DebtPaymentSheet.tsx:177` (same)
   - `components/CompactTransactionList.tsx:36` (literal `£{amount}`; currently unreferenced — fix or delete)
4. Leave `lib/tax/ukTaxCalculator.ts` `formatPenceAsPounds` (GBP hardcode) alone — that's intentionally UK tax in GBP; the region change already swaps `UkTaxCard` for `RegionTaxCard`.

**Canonical pattern:** `useCurrency()` from `context/CurrencyContext.tsx` (`currencyCode`, `currencySymbol`, `formatMoney`) and pure formatters `formatMoney` / `formatMoneyAnyCurrency` from `constants/Currencies.ts:176/194` — same as `index.tsx:2493–2535` and `EditBudgetModal.tsx:450`.

**Verify on sim:** switch currency to NGN (accept conversion) → open Edit dashboard → every visible widget amount shows ₦; open debts edit modal and payment sheet → prefix is ₦. tsc/lint/jest green.

---

## Prompt 3 (covers reported issues 3 + 7) — Keyboard sweep: missing Done button + inputs covered with no scroll

Two related iOS keyboard failures, fixed in one pass because they touch the same files. iOS numeric/decimal/phone pads have NO return key, so without an accessory the user is stuck; separately, several modals/screens have no keyboard avoidance so the focused input is hidden.

### Canonical patterns already in the repo (use these, don't invent new ones)

- **Done bar:** `components/KeyboardDoneBar.tsx:20–36` — iOS-only `InputAccessoryView` with a Done button. Usage example: `app/(tabs)/profile.tsx:956` (id), `:1290`/`:1382` (`inputAccessoryViewID`, iOS-guarded), `:2572` (bar rendered). Note `patches/react-native+0.81.5.patch` carries the Fabric InputAccessoryView fix — the accessory is safe to use.
- **HARD CONSTRAINT:** auth screens deliberately dropped `inputAccessoryViewID` (Fabric jitter) and `__tests__/authScreensKeyboard.test.tsx` FAILS if any auth input re-adds it. Never add the accessory under `app/(auth)/`.
- **Keyboard avoidance:** the contract in `components/auth/AuthUI.tsx:55–71` — ONE `KeyboardAvoidingView` wrapping ONE `ScrollView` with `keyboardShouldPersistTaps="handled"`. For gorhom sheets: `BottomSheetTextInput` + `keyboardBehavior="interactive"` (e.g. `components/SubGoalBottomSheet.tsx:107`, `components/PotBottomSheet.tsx:137`). Manual keyboard-listener lift examples: `components/AddCashModal.tsx:69–73`, `components/EditBudgetModal.tsx:70–76`.
- **Optional (recommended) central fix:** `components/TextInput.tsx` is the app-wide TextInput wrapper — you MAY attach a default Done accessory there for numeric keyboard types (`numeric`, `number-pad`, `decimal-pad`, `phone-pad`) with an opt-out prop, which fixes the whole class at once. If you do this, you MUST exclude/opt-out auth screens and confirm `authScreensKeyboard.test.tsx` still passes, and remove now-redundant per-screen accessories only if trivially safe. If the central approach proves risky, fall back to per-file `KeyboardDoneBar` additions.

### Gap list A — numeric inputs with NO Done affordance (verified: no accessory in file)

app/: `auto-save.tsx:440,520,691` · `challenges/new.tsx:293` · `complaints/new.tsx:327` · `obligations.tsx:615` · `region-tax.tsx:255,309` · `scan-expenses.tsx:443` · `split-bill/create.tsx:446,548` · `split-bill/edit/[id].tsx:389,441` · `split-bill/scan.tsx:713,753,765` · `transaction-rules.tsx:404` · `uk-tax.tsx:223,286,305` · `(auth)/forgot-password.tsx:322` (number-pad OTP — accessory BANNED here; add a non-accessory affordance, e.g. tap-outside dismiss already exists, ensure it works, or a small visible Done above the field).

components/: `DebtPaymentSheet.tsx:181` · `EditDebtModal.tsx:146,158,172` · `EditTransactionSheet.tsx:129` · `ManualCreditCardForm.tsx:342,349,356,363,377` · `ManualDebitCardForm.tsx:332,339` · `MathWithdrawChallenge.tsx:85` (zero dismiss affordance at all; rendered inside GoalWithdrawModal, WithdrawConfirmSheet, auto-save) · `RunwaySetupSheet.tsx:167` · `SolonImpulseModal.tsx:167` · `StatementAccountPicker.tsx:348` · `SwipeQueue.tsx:539`.

### Gap list B — screens/modals with inputs and NO keyboard avoidance

High confidence (input sits where the keyboard appears):
- `components/ChangeNicknameSheet.tsx` — bottom-anchored Modal (`justifyContent:'flex-end'` :213), no KAV/ScrollView.
- `components/ScanSubscriptionReconcile.tsx` — bottom-anchored Modal (:403), no KAV.
- `components/EditDebtModal.tsx:114–117` — fullscreen Modal + ScrollView, NO KAV; 4 stacked numeric fields (:146–172) go under the keyboard.
- `components/DebtPaymentSheet.tsx:150–153` — fullscreen Modal + ScrollView, no KAV.
- `components/StatementAccountPicker.tsx:202,270` — two transparent Modals, 3 inputs incl. decimal-pad, no KAV/ScrollView.
- `components/SolonFlagModal.tsx:171,264` — transparent Modal card with TextInput, no KAV.
- Manual form family: `components/ManualCreditCardForm.tsx` / `ManualDebitCardForm.tsx` / `ManualBankAccountForm.tsx` + host screens `app/credit-card/manual/new.tsx`, `app/credit-card/manual/[id].tsx`, `app/debit-card/manual/new.tsx`, `app/debit-card/manual/[id].tsx`, `app/manual-bank/new.tsx` — hosts have neither KAV nor ScrollView; limit/APR fields at the bottom.
- `app/join-split/[code].tsx:465` — "add me" name input, lower half of a non-scrolling screen.
- `components/WithdrawConfirmSheet.tsx:79` — gorhom sheet WITHOUT `keyboardBehavior`, hosts the MathWithdrawChallenge number-pad input.

Medium: `app/challenges/new.tsx` (ScrollView :241, no KAV) · `app/scan-expenses.tsx` (editable rows :443, no KAV) · `components/SubscriptionCarousel.tsx:622–625` (pageSheet Modal, price inputs at :771,:955,:1105,:1128) · `components/ReviewQueue.tsx:393` (gorhom sheet, plain TextInput not BottomSheetTextInput, no keyboardBehavior) · `components/UsernameGate.tsx:225`.

**Approach:** fix Gap A first (central wrapper preferred), then Gap B file-by-file using the matching canonical pattern (KAV+ScrollView for Modals/screens; `keyboardBehavior="interactive"` + `BottomSheetTextInput` for gorhom sheets). Match each file's existing style; don't restructure layouts beyond what avoidance requires.

**Verify on sim (spot-check at minimum):** EditDebtModal (all 4 fields reachable + Done dismisses), split-bill create, ManualCreditCardForm bottom fields, ChangeNicknameSheet, WithdrawConfirmSheet math challenge, forgot-password OTP. Run `__tests__/authScreensKeyboard.test.tsx` explicitly. tsc/lint/jest green.

---

## Prompt 4 — Tax take-home number shrinks to unreadable after currency change

**Bug:** After changing currency, the take-home amount in the tax section shrinks so much it's barely visible.

**Where it renders:** four sites share the pattern `numberOfLines={1}` + `adjustsFontSizeToFit` + `minimumFontScale={0.65–0.7}`:
- `components/RegionTaxCard.tsx:150–159` and `components/UkTaxCard.tsx:93–100` — dashboard `heroAmount` (fontSize 30, **fixed `lineHeight: 36`**) — the likely bug site.
- `app/region-tax.tsx:282–289` (`summaryAmount`, fontSize 34, no lineHeight; parent View in row `summaryBand` at :500 has no width constraint) and `:265–272`; `app/uk-tax.tsx:202–204`.
- Breakdown rows: `app/region-tax.tsx:410–426`, `app/uk-tax.tsx:475–489`.

**Root cause (two mechanisms):**
1. Legitimate: currency change swaps the tax model (`app/(tabs)/index.tsx:2097–2110` picks the card; `components/RegionTaxCard.tsx:19–34` formats via `formatRegionMoney` in `lib/tax/regions/engine.ts:172`), and e.g. ₦36,000,000 is a much longer string than £30,000 → scales toward minimumFontScale. That alone is "smaller", not "barely visible".
2. **The killer: `adjustsFontSizeToFit` combined with a fixed `lineHeight` on RN 0.81 Fabric.** When the text content of an already-mounted `adjustsFontSizeToFit` Text changes in place, the fit re-runs against the unscaled fixed lineHeight box and over-shrinks drastically — `minimumFontScale` is not respected in that path, and it doesn't recover when the string shortens (currency change re-renders in place; no remount).

**Fix:**
1. Remove the fixed `lineHeight` from `heroAmount` in both `RegionTaxCard.tsx` and `UkTaxCard.tsx` (keep the visual height via container padding if needed).
2. Force a clean re-fit on currency change by keying the amount Text (or the card) by currency: `key={model.currency}` in RegionTaxCard / `key={currencyCode}` in UkTaxCard, and the same on `summaryAmount` in `app/region-tax.tsx` / `app/uk-tax.tsx`.
3. In `app/region-tax.tsx`, give the take-home Text's parent View inside `summaryBand` (:279–297) a proper flex constraint (`flex: 1, minWidth: 0`-equivalent) so the fitter sees a stable width.
4. For very long currencies, consider compact formatting (existing pattern check: see how other widgets handle large NGN values) — but only if the above still looks cramped; don't change formatting semantics otherwise.

**Verify on sim:** GBP → NGN switch while the dashboard tax card is mounted: amount stays readable (≥ ~65% of 30pt); switch back to GBP: recovers to full size. Also check the full `region-tax` screen. Cold-relaunch before judging (HMR ghosts). tsc/lint/jest green.

---

## Prompt 5 — Subscriptions/bills shouldn't crater daily safe-to-spend on charge day (and budget must reflect them)

**Feature request from a user:** "If my daily safe-to-spend is £30 and two subscriptions totalling £40 charge today, I go red — even though those subscriptions were already accounted for." Since we know charge dates, safe-to-spend should stay constant through a subscription charge.

**How the pipeline works today (all traced):**
- Single source of truth: `lib/safeToSpend.ts` → `deriveSafeToSpend()` (:297–381). Consumers: dashboard (`hooks/useDashboardData.ts:616–641`), Atlas chat (`hooks/useChatContext.ts:~396`). Display: `components/BalanceHeader.tsx:163–353`.
- Leaf formula: `utils/payCycle.ts::calculateDailyAllowance(monthlyBudget, totalSpentInCycle, todaySpending, daysRemaining, upcomingBills)` — `remainingBeforeToday = monthlyBudget − spentBeforeToday − upcomingBills; allowance = remainingBeforeToday / daysRemaining`.
- **The budget DOES already reserve future bills:** `lib/safeToSpend.ts::sumUpcomingBills()` (:214–259) sums committed charges in `[today, nextPayday)` from the `subscriptions` table (row shape in `lib/subscriptionDetector.ts:20–52`: `merchant, amount, cycle, next_billing_date, is_active, is_sample, currency_code, is_bnpl…`) and passes it as `upcomingBills` — bills later in the cycle are reserved off the top. So the reserve side is done.
- **The gap — charge day:** `lib/subscriptionBilling.ts::processSubscriptionBilling()` (:36–200) inserts a real `transactions` row (`{amount: -amount, merchant, category: sub.category || 'Subscriptions', is_verified: true, description: '<merchant> – auto-billed subscription'}` at :140–148) and advances `next_billing_date` — which removes the bill from the reserve window. The charge transaction passes `isCountableSpend` (`lib/transactionFilters.ts:54–61`) and lands in BOTH `cycleSpent` and `todaySpending` (`lib/safeToSpend.ts:307–311`). The headline is `max(0, dailyAllowance − todaySpending)` (:345, :365) — so the full bill is subtracted from today's figure exactly as if it were impulse spend. £40 of subs charging today zeroes a £15/day allowance. (The reserve→spend handoff is even commented at `lib/safeToSpend.ts:205–212`.)

**Fix (client):**
1. In `deriveSafeToSpend`, identify subscription-charge transactions among today's/this cycle's transactions and treat them as pre-committed rather than discretionary: exclude them from `todaySpending`, and fold them into `spentBeforeToday` (they must still reduce the cycle's remaining money — they just shouldn't hit the daily headline). Net effect: allowance stays smooth through charge day, and total cycle math stays exact (no double-count with `sumUpcomingBills`: once charged and `next_billing_date` advanced, the bill is out of the reserve and in as spend — verify this invariant with a test).
2. Identification mechanisms that already exist (use, don't invent): auto-billed rows carry `description` suffix `'– auto-billed subscription'` (`lib/subscriptionBilling.ts:140–147`); for linked-card charges, `lib/subscriptionReconcile.ts::findMatchingSubscription` / `merchantsMatchReconcile` fuzzy-matches a transaction to a tracked subscription. Build a `isTrackedSubscriptionCharge(txn, subscriptions)` helper in `lib/safeToSpend.ts` (or `lib/transactionFilters.ts`) combining both. Skip `is_sample` and foreign-currency subs consistently with `sumUpcomingBills`.
3. Cap protection: only reclassify up to the amounts of active tracked subs due around that date — don't let arbitrary spending at a subscription merchant (e.g. buying something extra from Amazon) get excluded.
4. **Server parity:** `supabase/functions/cashflow-summary/index.ts:700–702` computes `safeToSpendPerDayMinor = max(0, (expected − totalExpense)/daysRemaining)` — it fetches subs due this cycle (:536–560) but neither reserves them nor smooths charge day. Mirror the client logic: subtract remaining upcoming subs as a reserve and exclude tracked-sub charges from the per-day drain. Deploy note: pull the LIVE function definition first (repo drifts from live — project rule), and deploy via supabase CLI.

**Guardrails:** money-math — no model downgrade; every change needs jest coverage in the existing safe-to-spend tests (extend `__tests__` where `deriveSafeToSpend`/`calculateDailyAllowance` are covered). BNPL rows follow their existing special-casing (`lib/safeToSpend.ts` caps BNPL at remaining installments — keep that). Do NOT touch RevenueCat/Pro subscription code (`lib/subscription.ts`) — that's the app's own Pro tier, unrelated.

**Verify:** jest scenario — budget £450, 30 days, £15/day; a £40 tracked sub charges today with no other spend → headline stays £15 (not 0), and cycle totals reconcile to the penny across the charge-day boundary (day before vs day after). Sim spot-check the dashboard BalanceHeader with a sub due today (`lib/subscriptionBilling.ts` runs on dashboard load).

---

## Prompt 6 — Solon call screen: scroll doesn't work and there's no "more" button

**Bug:** On the Solon voice screen you can't scroll the conversation, and there's no more/overflow button.

**Root cause — there is literally no scroll container.** `app/solon-call.tsx` (modal route registered at `app/_layout.tsx:799`) imports only `View` from react-native (line 27) — no ScrollView/FlatList anywhere:
- Transcript is a plain `Animated.View` card (:1034–1068) showing ONLY the last turn (`lastTurn` state :95, set in `speakTurn` :504). Full history exists in `historyRef` (:133) but is never rendered.
- Overflow is handled by truncation: `numberOfLines={2}` on the user's line (:1043) and `numberOfLines={8}` on Solon's reply (:1053) — long replies are silently cut with no expand affordance. This truncation is almost certainly what reads as "scroll doesn't work".
- The 240×240 orb Pressable (:989–1003) is disabled except while speaking, so it's not stealing gestures — the scrollable just doesn't exist.

**Fix:**
1. Make the mid-section (between the header at :980–983 and the bottom controls row at :1081–1140) a `ScrollView` that renders the conversation from `historyRef` (promote it to state or keep a mirrored state array) — newest at the bottom, auto-scroll-to-end on new turns. Keep the current card styling per turn ("YOU SAID" / "SOLON"). Remove or greatly relax the `numberOfLines` caps (:1043, :1053) since content can now scroll. Reference for a working chat list in this app: the text Solon/Atlas chat `app/assistant/[id].tsx:2658–2712` (inverted FlatList with the documented contentContainerStyle fix at :2667–2670).
2. Add a "more" button using the app's canonical pattern: header-right `MoreVertical size={22}` Pressable → `Alert.alert` action sheet, exactly as `app/bank-account/[id].tsx:153–163` (handler) and `:202` (button); same pattern in `app/credit-card/[id].tsx:664`, `app/debit-card/[id].tsx:341`. The solon-call header (:980–983) currently has no action row — add one. Menu actions: "Open text chat" (route to `/assistant/solon?v=solon` — check the exact route used by the Phone button in `app/assistant/[id].tsx:2624–2633` and mirror it in reverse), "Clear transcript", and any existing toggles that make sense (speaker/mute already have bottom buttons — don't duplicate unless trivial).
3. Don't break the call lifecycle: swipe-down dismissal is intercepted (`beforeRemove` :831–838) to run end-call — leave that intact; the ScrollView must not fight the modal's dismiss gesture (a normal ScrollView inside the modal is fine).
4. Import Pressable from `components/Pressable.tsx` (project rule, iOS Fabric).

**Verify on sim:** start a Solon call, produce 3+ turns with a long reply → transcript scrolls, nothing truncated, auto-scrolls on new turn; orb/mute/speaker/end still work; more button opens the sheet and each action works. Cold relaunch before judging. tsc/lint/jest green.

---

## Prompt 7 — covered by Prompt 3

Reported issue 7 ("some parts get covered by the keyboard and don't allow scrolling") is the Gap list B section of Prompt 3 — run them together.
