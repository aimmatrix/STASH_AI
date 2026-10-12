# Expense capture and imports: how the code works and what it tracks

Repo read: `the behaviour-intel worktree`, a clean worktree at `f1dcad5b` (origin/main).
This was a read-only pass. Nothing in the repo was edited. PostHog, Supabase and RevenueCat were not queried, because this session has no PostHog tool and the phase is read-only.
The audit at `STASH_AI-main/docs/audits/full-system-audit-2026-10-09/` is untracked and dated. Its claims are used only as leads and are marked LEAD.

Labels used below:
- **VERIFIED** means read in code and cited as path:line.
- **INFERRED** means reasoned from code but not observed at runtime.
- **LEAD** means a claim from the 9 Oct audit that I have not re-measured.

Three different reasons can explain an empty number:
- **missing data**: the event or column does not exist.
- **no observed use**: the event exists but nobody fired it. I could not check this without PostHog.
- **feature unavailable**: the code path is off or unreachable.

---

## 0. How analytics flows (VERIFIED)

- Every custom event goes through `track()` in `lib/analytics.ts:120-129` (the call is `posthog.capture(event, {...props, ...featureProps(event)})`). `featureProps` adds `feature` and `feature_area` from `lib/analyticsFeatures.json` (`lib/analyticsFeatures.ts:69-72`).
- Screens are tracked with `screen()` in `lib/analytics.ts:143-160`, called from `app/_layout.tsx:1170-1184` whenever the pathname changes. Only the param KEYS are sent, never the values (`lib/analytics.ts:148`). Time on screen is sent as `screen_time` when a screen is left (`app/_layout.tsx:1159-1161`, `lib/analytics.ts:968`).
- Touch autocapture keeps only the `testID` and `ph-label` props (`lib/posthogAutocapture.ts:5-15`, wired at `app/_layout.tsx:1390-1393`). Text and accessibility labels are not captured, so merchant names inside row labels never leave the device.
  - In SDK 4.41.1, an element without its own label inherits the nearest outer `ph-label` as its `tag_name` (`node_modules/posthog-react-native/dist/autocapture.js`).
  - `screen()` registers `$screen_name` for the session (`posthog-rn.js` `_screen`), so `$autocapture` events carry the last screen name.
- Amounts are always banded (`amountBand`, `lib/analytics.ts:49-57`).
- No scan or import code path reports to Sentry. A grep for Sentry/captureException across `app/scan-expenses.tsx`, `hooks/useReceiptExpense.ts`, `components/BankImportScreen.tsx`, `lib/scanTransactions.ts`, `lib/receiptScan.ts`, `lib/plan/statementScan.ts`, `lib/plan/spendScan.ts` and `app/split-bill/scan.tsx` returns nothing.
  - `reportAiError` in `lib/gemini_v2.ts:229-245` is only called from the chat error mapper (`lib/gemini_v2.ts:249`).
  - Sentry drops console breadcrumbs (`lib/sentry.ts:~226-230`).

## 1. Every path at a glance

| Path | Screen or code | Extraction | Writes | Rows tagged as (`transactions.source`) |
|---|---|---|---|---|
| A. Screenshot scan of a bank app (+ "photograph a paper statement") | `app/scan-expenses.tsx` | gemini-proxy `scan_transactions` (`lib/scanTransactions.ts:176`) | `transactions` insert per row, plus account RPCs / `adjust_wallet_balance` (`lib/scanTransactions.ts:420-528`) | `'statement_scan'` (`lib/scanTransactions.ts:379,433`; `lib/transactionSource.ts:18`) |
| B. Receipt into a Quick Expense prefill | `hooks/useReceiptExpense.ts`, inside `components/QuickExpenseModal.tsx:201-210` | gemini-proxy `scan_receipt_items` (`lib/receiptScan.ts:394`) | Normal Quick Expense insert when the user taps Save (`components/QuickExpenseModal.tsx:564-573`) | none set, so the column default `'manual'` applies (`supabase/migrations/20260810100000_transactions_statement_import_source.sql:14`) |
| B2. Receipt into a split bill | `app/split-bill/scan.tsx` | `scan_receipt_items` | `splitbill-create`, not `transactions` | n/a |
| B3. Receipt in an Atlas check-in | `app/assistant/[id].tsx:3301-3340` | `scan_receipt_items` | check-in answer only | n/a |
| C. Statement import ("Money Scan") from PDF, CSV or photos | `components/BankImportScreen.tsx`, mounted at `/import` (`app/(tabs)/import.tsx:26`) AND as a dashboard modal (`app/(tabs)/index.tsx:4026-4040`) | edge fn `analyze-bank-statement` (`components/BankImportScreen.tsx:962-970`) | optional backfill of history into `transactions` (`:1351-1437`); apply writes `recurring_payments`, `subscriptions`, `profiles.budget_limits`, `category_budgets`, plus optional passed charges (`:1439-1688`) | backfill rows: `'statement_import'` (`:1403`). Passed-charge rows: default `'manual'` (`:1292-1303`) |
| C2. Onboarding statement scan (plan flow) | `components/onboarding/plan/PlanOnboardingFlow.tsx:506-578`, `lib/plan/statementScan.ts` | `analyze-bank-statement` with `context:'onboarding'`, `include_itemized:false` (`lib/plan/statementScan.ts:228-237`) | plan draft payments (`PlanOnboardingFlow.tsx:580-610`) | n/a |
| C3. Onboarding spend scan ("what did you spend today") | `PlanOnboardingFlow.tsx:757-850`, `lib/plan/spendScan.ts` | `scan_transactions` (`lib/plan/spendScan.ts:99`) | `savePlan` | `'statement_scan'` for scanned spends (`lib/plan/planPersist.ts:196`) |
| D. Connected bank (TrueLayer / Enable Banking / Plaid) | `app/connected-accounts.tsx` and the callback screens | provider APIs inside edge functions (`supabase/functions/enablebanking-sync/index.ts:126`, `truelayer-sync/index.ts:123-124`, `truelayer-cron-sync/index.ts:123-124`) | `transactions` insert, deduped on `external_id` | none set, so the default `'manual'` applies (`supabase/functions/_shared/ebTransactionImport.ts:151-163` has no `source`) |

---

## 2. Path A: screenshot scanner `/scan-expenses` (VERIFIED unless marked)

### 2.1 Ways in

There are four live ways to reach the scanner, plus two that no longer work:

| Entry | Code | What records it |
|---|---|---|
| Quick Expense "Scan bank app" card | `components/ExpenseEntry.tsx:168` (`ph-label expense.scan-bank-app`), handler `components/QuickExpenseModal.tsx:783-795`, push at `:794` | `log_sheet_scan_tapped` (`QuickExpenseModal.tsx:792`), plus autocapture |
| The same card when the scan is locked, and the "scan-pro-link" | `ExpenseEntry.tsx:376-379`, `QuickExpenseModal.tsx:784-790` | `scan_upsell_tapped {surface:'quick_add'}` (`:787`). Opens the Pro sheet, does not navigate |
| Home "Daily Scan" pill | `app/(tabs)/index.tsx:3702` (`ph-label home.scan-today`) | autocapture only. **Hidden on Focused Home**, which is every binary at 2.3.3 or later (`app/(tabs)/index.tsx:3696-3706`, `focusedHome ? null`; `lib/homeFocused.ts:12,51-54`) |
| Free-scan gift popup "use" | `app/(tabs)/index.tsx:1633-1638` | `scan_gift_used` (`:1636`). The popup also fires `scan_gift_shown` (`:1609`) and `scan_gift_dismissed` (`:1630`) |
| Roast "scan" CTA in Atlas | `app/assistant/[id].tsx:4038-4045` | `roast_scan_cta_tapped` (`:4040`) |
| Feature tour slide "Try a scan" | `components/FeatureTourModal.tsx:119-129,351` | `feature_tour_closed {route:'/scan-expenses'}` (`app/(tabs)/index.tsx:1296-1310`) |
| `?from=log` ("log today" reminder) | `app/scan-expenses.tsx:105-159` | **Dead code (INFERRED from grep).** Nothing pushes `from=log`. The reminder's `action:'scan_expenses'` now opens the balance check-in (`app/_layout.tsx:536-545`; `lib/notificationTap.ts:107-111`). `lib/logEntryTarget.ts` no longer exists |

None of these pushes passes an entry or source param. `$screen /scan-expenses` therefore has `param_keys: []` for every way in. The only attribution is `previous_screen` and the event that came just before.

### 2.2 Choosing a method

- The primary button is "Choose Screenshots" (`app/scan-expenses.tsx:535`, `ph-label scan.choose`), which calls `handlePickAndScan('library')`.
- The secondary button is "Or photograph a paper statement" (`:539`, `ph-label scan.camera`), which calls `handlePickAndScan('camera')`.
- A cross-link goes to the statement flow (`:549-561`, `ph-label scan.statement-instead`, `router.push('/import')` at `:552`).
- The `source` argument (`'library'|'camera'`, `:179`) is **local only**. It is never sent anywhere.
- Free-scan copy: "1 free scan left" (`:532-534`, `:79-83`).

### 2.3 Permissions

- **Library**: no permission request. The system photo picker needs none (`lib/scanTransactions.ts:67-74,75-85`). Cancelling, or an unavailable picker, returns `[]` and nothing happens (`app/scan-expenses.tsx:212`).
- **Camera**: the in-app `StashCamera` (`components/StashCamera.tsx:206-207`) uses `useCameraPermissions`. If access is denied it shows a full-screen `NoAccessNotice` (`:308-319,601-660`) with "Open Settings" and "Choose from library".
  - `allowLibrary` defaults to true (`:196`), so a "camera" scan can actually deliver library photos (`:313-316`, `pickFromLibrary` at `:138-155`).
  - The no-access notice root has `testID="stash-camera-no-access"` (`:617`), so taps on it show up in autocapture element chains (INFERRED). No custom event fires.
  - A camera cancel returns `[]`, and the screen returns silently (`app/scan-expenses.tsx:205`).

### 2.4 Extraction call

- The client checks `isOnline` first. If offline it shows an Alert and returns (`:181-184`). No event fires.
- Images are capped at `MAX_SCAN_SCREENSHOTS = 6` (`lib/scanTransactions.ts:32`) and 7M base64 characters each (`:34,102-104,140-142`). An oversized image throws, the screen shows the Alert "Scan failed", and the message is passed through (`app/scan-expenses.tsx:91,260`).
- The call is `invokeGeminiProxy('scan_transactions', {images, currencyCode, todayISO})` (`lib/scanTransactions.ts:176-180`). It goes through `invokeAuthedFunction` (`lib/functionAuth.ts:70-85`).
  - **There is no client-side timeout on the function call.** Only auth refresh has a 10 s timeout (`lib/functionAuth.ts:10,25-29`).
  - The server-side model budget is `GEMINI_VISION_TIMEOUT_MS = 55_000` (`supabase/functions/_shared/geminiModel.ts:355`, used at `gemini-proxy/index.ts:3298`).
- Server gates, in order, for `scan_transactions` (`supabase/functions/gemini-proxy/index.ts`):
  1. Rate buckets, including `ai:gemini:vision:min` at 10/min (`:604-606`).
  2. If the user is not Pro: validate the images, then call `consume_free_scan` (`:624-639`). A spent allowance returns `402 {error:'free_scan_used', code:'pro_required'}` (`:639`).
  3. Per-IP limit (refunds on hit) (`:669-676`).
  4. Monthly loop cap. A 429 there returns 402 with the scan kept spent (`:678-697`).
- Prompt (`:3261`): "screenshot(s) of their banking app / payment app transaction list **or receipts**". It is the same prompt for every input kind, and no input-kind parameter exists.
- The server refunds a free scan when there are zero usable rows (`:3309`).
- The client maps errors to Alerts through `scanErrorMessage` (`app/scan-expenses.tsx:85-93`): `PRO_REQUIRED`, `RATE_LIMIT`/429, `AUTH_ERROR`, `SERVER_CONFIG`, "too large", or a generic message.
  - `PRO_REQUIRED` for a non-Pro user marks the allowance spent locally and opens the paywall `openPaywall('scanReceipts')` (`:246-256`). That produces `paywall_viewed {trigger:'scanReceipts'}` (`components/ProPaywallModal.tsx:197-205`, INFERRED from the trigger key).
- **An empty result and an unreadable model reply look the same.** `parseScanResult` returns `[]` on JSON failure (`lib/scanParsing.ts:130-150`). The screen shows the Alert "No transactions found" and goes back to the pick step (`app/scan-expenses.tsx:225-233`). No event fires.
- Duplicate check: the code reads up to 200 of the user's own `transactions` since the earliest scanned date minus 3 days (`lib/scanTransactions.ts:188-202`; `DUPLICATE_WINDOW_DAYS = 3`, `lib/scanParsing.ts:89`). If that fetch fails, nothing is flagged and nothing is logged.
  - Repeats within the batch are flagged `duplicateReason:'batch'` (`lib/scanParsing.ts:189-199`).
  - A same-day match in history is flagged `'history'`. A nearby day gives only a `similarTo` hint (`lib/scanParsing.ts:244-280`).

### 2.5 Review and correction (`app/scan-expenses.tsx:576-771`)

Fields the user can edit on each row:
- included checkbox (`:619-635`)
- merchant name TextInput (`:636-644`)
- direction toggle, expense or income (`:647-663`)
- amount TextInput (`:664-670`)
- category picker (`:675-683`, sheet at `:934-953`)
- account picker (`:684-695`, sheet at `:954-976`)
- date picker (`:696-705`, sheet at `:917-933`, not after today)

Bulk control: "Pay everything from" chips (`:592-607`).

Rows shown with a warning strip:
- duplicates, excluded by default (`:237`, strip at `:708-717`)
- `similarTo` hint (`:718-728`)
- low confidence below 0.6 (`:729-734`)

Validation Alerts (`:336-345`): an invalid amount or a missing name blocks the save. No event fires.

**No event records anything that happens on the review step.** There is no row count, no duplicate-override count, no edit count and no flip count.

### 2.6 Subscription reconcile before save

- Rows flagged as subscriptions go through `ScanSubscriptionReconcile` (`app/scan-expenses.tsx:359-394,982-997`).
- Events, one item at a time:
  - `scan_subscription_prompt_shown` (`components/ScanSubscriptionReconcile.tsx:179-188`)
  - `scan_subscription_declined` (`:197-210`)
  - `scan_subscription_added` (`:245-251`)
  - `scan_subscription_date_fixed` (`:282-288`)
- Each sends `{merchant_hash, cycle, source:'scan'}`. `merchant_hash` is an unsalted djb2 hash (`lib/analytics.ts:1222-1229`).
- Gaps in these events:
  - Cancelling (`:327`, then `cancelReconcile` at `app/scan-expenses.tsx:434-438`) fires nothing.
  - "Skip all" (`:218-221`) fires nothing.
  - The "Already tracked" path skips the declined event on purpose (`:263-268`).
  - `runFix` with no match calls `advance()`, which **fires `declined`** (`:274-275`).
  - The rename path hashes `nameOverride` (`:248`), so its hash cannot be joined to the earlier `prompt_shown` hash.

### 2.7 Save (`lib/scanTransactions.ts:339-565`)

For each row:
1. Mint an idempotency key (`:406`).
2. Insert into `transactions` with `source:'statement_scan'` and `external_id` (`:420-439`).
3. If the row is on a bank account, call `apply_transaction_to_account` or `add_income_to_account`, and roll the insert back if that fails (`:461-490`).
4. Rows for the wallet add up into one `adjust_wallet_balance` call (`:503-521`).

Any row that fails goes to the offline queue instead (`:367-402`): `queued` (transient), `rejected` (permanent), or `failed` (local storage failed). If the device is offline, every row is queued (`:407-410`).

**Events:**
- `transaction_logged {category, amount_band, currency:<symbol>}` fires **once per row that was inserted** (`:500`).
  - It has no `surface` property. Income rows are included. Queued, rejected and failed rows never fire it, not even when the queue later flushes (no analytics in `lib/offlineQueue.ts`).
- `markActivatedOnce('transaction_logged')` runs once when at least one row was inserted (`:530-531`).

Partial save:
- The done screen shows `inserted/queued/rejected/failed` through `scanResultCopy` (`app/scan-expenses.tsx:788-798`).
- If the wallet move failed, it shows "Saved, but your balance didn't update" (`:796-798`).
- None of these counts is sent to PostHog.

Save throws: the Alert "Could not save" appears, the screen returns to review, and a retry skips rows already handled (`app/scan-expenses.tsx:322-328`, `handledIds`). No event fires.

### 2.8 Done screen

- **Match my bank** (`app/scan-expenses.tsx:802-838`) calls `saveBalanceCheckIn(..., 'scan')` (`:422`), which fires `balance_checkin_saved {direction, source:'scan'}` (`lib/balanceCheckInSave.ts:117`) and `markActivatedOnce('balance_checkin')` (`:114`).
  - Showing the offer fires no exposure event. "Not now" is autocapture only (`ph-label scan.match-skip`, `:829`).
- **Split it** pushes `/split-bill/create` with merchant and amount params (`:865-868`). Only the param keys reach `$screen`.
- "Close" has no `ph-label` (`:879-885`). "Scan more" has `ph-label scan.again` (`:889`).

### 2.9 Fallback to manual entry

- The `from=log` hand-off to Quick Expense (`:149-159`) is dead (see 2.1).
- No other screen state offers manual entry. After an empty or failed scan the user is back on the pick step.

### 2.10 Pro gate

- `<ProGate featureKey="scanReceipts" isPro={scanOpen}>` (`:504`) fires `pro_gate_viewed {gated_feature:'scanReceipts'}` when the lock card renders (`components/ProGate.tsx:55-61`).
- While access is still loading the screen shows a spinner (`app/scan-expenses.tsx:457,499-503`). No event fires for it.

---

## 3. Path B: receipt into Quick Expense (VERIFIED)

- **Entry**: the "Scan receipt" card `ph-label expense.scan-receipt` (`components/ExpenseEntry.tsx:169-171`). It only shows when `!scanLocked`, and `scanLocked` comes from the *screenshot* scan allowance (`ExpenseEntry.tsx:107-116,165-171`).
  - A free user who still has a free screenshot scan sees the receipt card, but receipt scanning is Pro-only.
- **Choosing a method**: `run()` checks `viewerIsPro` first. A non-Pro user gets `proSheet.open('receiptExpense')` (`hooks/useReceiptExpense.ts:139-145`; `QuickExpenseModal.tsx:209`). That fires `pro_gate_viewed {gated_feature:'scanReceipt'}` (`components/ProUpsellSheet.tsx:116`; `lib/proUpsell.ts:23-24`).
  - A Pro user gets a native Alert: "Take a photo" / "Choose from library" / "Cancel" (`:146-150`). No event fires for the choice.
- **Permissions**: `permissionGranted` asks for camera or media-library access (`:54-61`). Note that the library path *does* ask for Photos permission, unlike Path A.
  - If denied, an Alert offers "Open Settings" (`:84-93`). No event fires.
  - `captureReceiptImage` asks again and returns `[]` on denial or cancel (`lib/receiptScan.ts:303-332`).
- **Extraction**:
  - `scanReceipt` calls `scan_receipt_items` (`lib/receiptScan.ts:390-397`).
  - Unreadable results throw `RECEIPT_UNREADABLE_MSG` (`:417-442`).
  - A total of 0 or less also throws (`hooks/useReceiptExpense.ts:100`).
  - The read is held for at least 1.6 s so the animation can play (`:38,101-102`).
  - Server side, `scan_receipt_items` is in `PRO_ACTIONS` (`gemini-proxy/index.ts:381`) with the 55 s vision timeout (`:4012`).
- **Success**:
  - `expense_receipt_scanned {surface:'quick_expense'}` (`hooks/useReceiptExpense.ts:103`). This fires when the **extraction** succeeds, before the user has saved anything.
  - The merchant and amount are prefilled (`QuickExpenseModal.tsx:203-207`). The receipt `date` comes back from `scanReceipt` and is **ignored** by the modal (`:203`).
  - If the receipt is in a different currency, an Alert appears and the amount is left blank (`useReceiptExpense.ts:106-117`). No event property records this.
- **Failure**: `PRO_REQUIRED` opens the upsell sheet (`:125-129`). Any other error shows the Alert "Couldn't read that receipt" (`:130-133`). **No event fires.**
- **Save**: the normal Quick Expense save fires `transaction_logged {surface:'quick_expense', entry, named, backdated}` (`QuickExpenseModal.tsx:437,545-548,635-638`). **Nothing marks the row as receipt-prefilled.** The DB insert has no `source` (`:564-573`).
- The `'log_sheet'` surface value is dead. The only host is QuickExpenseModal (`QuickExpenseModal.tsx:201-202`; `components/TransactionBottomSheet.tsx` no longer exists).

### 3.1 Receipt into a split bill (B2, short)

`app/split-bill/scan.tsx:269-344`:
- The camera is the in-app `StashCamera` in `mode:'receipt'` with at most 2 pages. Library pick goes through `captureReceiptImage`.
- Events:
  - `receipt_scanned {items}` on extraction success (`:312`)
  - `receipt_tax_heuristic {direction, currency, items}` (`:316-322`)
  - `receipt_tax_corrected` (`:412`)
  - later `split_items_created` and `split_finalized` (`:578-581`)
- A failure shows an Alert (`:338`). No event fires.
- No method property is sent.
- Entry: `app/split-bill/index.tsx:107`.

### 3.2 Receipt in an Atlas check-in (B3)

The same `scan_receipt_items` action is used inside an Atlas check-in (`app/assistant/[id].tsx:3301-3340`). It sits outside expense capture, but it shares the server action (see section 10).

---

## 4. Path C: statement import, "Money Scan" (`components/BankImportScreen.tsx`, VERIFIED)

### 4.1 Ways in

| Entry | Code | Mount | What records it |
|---|---|---|---|
| Home "Scan Statement" pill | `app/(tabs)/index.tsx:3708` (`ph-label home.scan-statement`), handler `:2451-2453` | **dashboard pageSheet Modal** (`:4026-4040`) | autocapture only. **No `$screen`**, because the pathname stays `/` |
| Subscriptions carousel "Import a statement" nudge | `components/SubscriptionCarousel.tsx:675-688`, then `requestImportHistoryOpen()` (`lib/dashboardEvents.ts:6`), then `app/(tabs)/index.tsx:2457-2463` | dashboard Modal | **nothing**. `hooks/useFeatureNudge.ts` has no analytics |
| Cross-link from the screenshot scanner | `app/scan-expenses.tsx:552` | `/import` route | autocapture `scan.statement-instead`, plus `$screen /import` |
| Giveaway quest "connect" | `app/giveaway/index.tsx:223-226` | `/import` route | `giveaway_quest_tapped {code}` (giveaway is ended) |
| Website money-check hand-off | `lib/webAuditNavigation.ts:12-27`, called from `app/web-audit/[code].tsx` and `app/(tabs)/index.tsx:79` | `/import` route (`acceptWebAudit`) | `web_audit_handoff {stage}` (`lib/webAudit.ts:576,610`) |

The `statement_*` events have **no surface or entry property**, so the route and the dashboard modal cannot be told apart.

### 4.2 Choosing a method

- `StatementCapture` (`components/statement/StatementCapture.tsx`) has `testID`s `statement-add` (`:134`), `statement-add-more` (`:161`) and `statement-read` (`:175`).
- `StatementSourceSheet` rows have `testID`s `statement-source-file` (`StatementSourceSheet.tsx:73`), `statement-source-photos` (`:89`) and `statement-source-camera` (`:105`). These are visible to autocapture through `attr__testID`, but no custom event fires.
- Files: `DocumentPicker` accepting CSV, plain text or PDF (`BankImportScreen.tsx:515-548`), at most `MAX_STATEMENT_FILES`. **No event fires** when a file is added.
- Photos (library or camera): `stagePhotos` (`:451-474`) fires `statement_screenshots_added {count}` (`:467`). Library and camera are not distinguished.
- Camera denial is handled the same way as in Path A (StashCamera, mode `'statement'`, `:485-503`).

### 4.3 Analyse

- `handleAnalyse` (`:886-896`), then `analyseStatements` (`:898-1097`):
  1. Live Pro check (`:902-903`).
  2. "Nothing to analyse" Alert (`:904-907`). No event fires.
  3. **`statement_scan_started {files, screenshots}`** (`:909`).
- Reading files on the client can end the run early with no terminal event:
  - PDF read failure: Alert "PDF Error" (`:940-942`)
  - Empty text: "Empty File" (`:950-952`)
  - Unreadable: "Error" (`:957-959`)
  - In each case `statement_scan_started` has no `completed` or `failed` after it.
- The call is `invokeAuthedFunction('analyze-bank-statement', {file_texts, file_pdfs, file_images})` (`:964-971`). There is no client timeout.
  - Server timeout errors carry code `GEMINI_TIMEOUT` or 504 (`:138-142`).
  - On the server, CSV-only uploads are parsed deterministically and **never call Gemini** (`supabase/functions/analyze-bank-statement/index.ts:2038-2068`). Cache hits return `cached:true` before the free-scan gate (`:1945-1950`).
  - The free allowance is `FREE_STATEMENT_SCANS = 1` (`supabase/functions/analyze-bank-statement/freeScan.ts:25`). The 402 path is at `index.ts:2023-2027`.
  - The client comment still says "3 free analyses" (`BankImportScreen.tsx:895-897`), which is stale.
- If the user leaves the screen mid-analysis, the result is saved as unseen and **no event fires** (`:982-987`). It is later restored on mount (`:1114-1160`), again with **no event**.
- A superseded run returns silently (`:991`).
- Error path: `statement_scan_failed {code}` (`:1002`). The code is `parsedError.code ?? String(status ?? 'unknown')`.
  - **402 / `PRO_REQUIRED` is included**, and the Pro sheet opens (`:1003-1009`).
  - `INVALID_PROVIDER_RESPONSE` shows an Alert with a "Try Again" button, and Try Again fires a new `statement_scan_started` (`:1011-1021`).
  - A thrown error goes through the same mapping, firing `statement_scan_failed` at `:1075`.
- A response with no `analysis` shows the Alert "Analysis Empty" (`:1063-1065`). **No event fires.**
- Success: `processAnalysisResponse` (`:672-753`) fires **`statement_scan_completed {files, screenshots, months_covered, transaction_count, cached}`**, only for `origin==='upload'` (`:739-747`).
  - It does not send `rows_source`, `deterministic`, or the subscription count. The server returns those (`analyze-bank-statement/index.ts:2049,2063`).
- Duplicate subscriptions: `runDuplicateCheck` shows the Alert "Duplicate subscription spotted" (`:1214-1262`, alert at `:1249-1250`). No event fires.

### 4.4 Review sheet

What the user can change (`:2080-2465`):
- the keep toggle on each subscription (`toggleSubscription`, `:1099-1105`)
- the paying account on each subscription (`:1193-1199`, UI `:2384`)
- the "include passed charge" toggle (`:1185-1191`, UI `:2398`)
- the batch account picker (`StatementAccountPicker`, `:2023-2033`)

The budget is not editable here ("You can change any of it later", `:2457-2461`). The Apply, "Add to Recent Activity" and "Not now" buttons have **no `ph-label` or `testID`** (`:2165-2178,2457`).

### 4.5 Backfill (adding history to Recent Activity)

`handleBackfillActivity` (`:1351-1437`):
- Dedupe: the code reads all of the user's own transactions in the statement's date span and matches on local day, signed amount and merchant (`:1371-1394`).
- It inserts in chunks of 50 with `source:'statement_import'` (`:1395-1424`).
- Success: `statement_backfill_accepted {inserted, skipped}` (`:1429`).
- Failure: the Alert "Could not add history" (`:1433`). No event fires.
- "Not now" (`:2174-2178`) fires nothing.
- `markActivatedOnce` is not called.

### 4.6 Apply ("Add this to my plan", `handleApplyToProfile`, `:1439-1688`)

What it writes:
1. An "Override existing budget?" confirm (`:1443-1468`, `hasExistingBudget` at `:1450`). No event fires.
2. Upsert into `recurring_payments` with `source:'ai_detected'` (`:1484-1510`, `.from('recurring_payments')` at `:1501`).
3. Insert or update `subscriptions` (loop at `:1538-1572`).
4. `logPassedCharge` for each sub the user opted into (`:1584-1588`). This is a `transactions` insert with no `source` and no `external_id` (`:1292-1303`), followed by a client `profiles` wallet update (`:1312-1324`).
5. `profiles.budget_limits` / `monthly_budget` (`:1591-1606`).
6. `category_budgets` prune and upsert (`:1627-1661`).

Then:
- Success: the Alert "Success" (`:1667`), and an App Store review ask if at least 3 subs were found (`:1679-1682`).
- Failure: the Alert "Error Saving" (`:1686`).

**No event fires on success, on failure or on cancel.**
- `smart_import_completed` is defined (`lib/analytics.ts:867-868`) and registered (`lib/analyticsFeatures.json:124`) but **has no call site**. Its emitter and `markActivatedOnce('smart_import…')` were deleted in commit `2f4ced12` on 2026-09-07 (`git log -S"smartImportCompleted("`).
- The docstring at `lib/analytics.ts:1241-1243` still lists "completes a smart import" as an activation moment, which is stale.

### 4.7 Website money-check origin

This path claims an audit made on stashai.co.uk and processes it without uploading anything (`:789-826`). It fires only `web_audit_handoff` stages (`lib/webAudit.ts:576,610`). `statement_scan_completed` is skipped for it on purpose (`:739`).

---

## 5. Onboarding paths (VERIFIED)

### 5.1 C2: statement scan in the plan flow

- Before the picker: `ensureScanSession` signs in anonymously if there is no session (`lib/plan/statementScan.ts:65-74`).
- Picker cancel returns null and fires no event (`PlanOnboardingFlow.tsx:515-516`).
- `smart_import_started {source:'onboarding'}` fires **before the files are read** (`lib/plan/statementScan.ts:182`).
- These outcomes all have **no event**: read errors (`:205,214,217`), server errors (`:244-258`), empty results (`PlanOnboardingFlow.tsx:532-536`), errors (`:540-577`) and "added" (`:580-610`).
- The one exception: `web_audit_handoff {stage:'prefill_added'|'prefill_offered'}` when the result came from the website check (`:609,677,687`).

### 5.2 C3: spend scan

This is the best-instrumented capture path in the app:
- `onboarding_spend_scan_started {screenshots}` (`PlanOnboardingFlow.tsx:812`)
- `onboarding_spend_scan_finished {outcome, rows, seconds}`, through `trackFinished` (`:766-774`) on every exit:
  - cancelled (`:784,796,799`)
  - auth (`:787`)
  - unavailable (`:803`)
  - unreadable (`:808`)
  - rows (`:829`)
  - empty (`:838`)
  - pro_required / busy / auth / unreadable (`:845`)
- `onboarding_spends_saved {count, scanned, typed}` (`:913-916`) is the **only event in the app that splits scanned rows from typed rows**.

Caveats:
- `finished` fires for exits before `started` (picker cancel, session failure), so `finished` > `started` is expected.
- Ticking and unticking rows before `addScannedSpends` (`:852-861`) fires nothing.
- The scan runs on the anonymous Supabase session (`lib/plan/spendScan.ts:15-17,81-88`). The PostHog distinct_id is the device's anonymous id. INFERRED: these events merge into the person when identify runs at sign-up.
- Scanned spends are saved with `source:'statement_scan'` (`lib/plan/planPersist.ts:196`), the same value Path A uses.

---

## 6. Path D: connected bank imports

**Feature unavailable** to new users in shipped config:
- `featureFlags.openBanking:false` and `bankLinking:false` (`app.config.js:76-82`; `lib/featureFlags.ts:95-96,144-150`).
- Grandfathered connections keep list, sync and disconnect, but cannot reconnect (`app/connected-accounts.tsx:581-588`).

How rows arrive:
- **Server**: `enablebanking-sync` (`supabase/functions/enablebanking-sync/index.ts:93-139`, insert at `:126`), `truelayer-sync` (`:108-124`), and `truelayer-cron-sync` (system cron, `:108-124`; schedule migration `supabase/migrations/20260516000000_truelayer_cron_schedule.sql`). Each does SELECT-then-INSERT on `external_id`.
- Row shape: `EbTransactionRow` (`supabase/functions/_shared/ebTransactionImport.ts:151-163`) has `bank_account_id`, a provider `external_id` and `is_verified`, with **no `source`**, so the default `'manual'` applies.
- **Client triggers**:
  - `handleSync` (`app/connected-accounts.tsx:418-446`) on manual tap (`:653`)
  - post-connect syncs (`app/truelayer-callback.tsx:107`, `app/connected-accounts.tsx:357`, `app/enablebanking-connect.tsx:87`, `app/enablebanking-callback.tsx`)
  - `lib/banking/trueLayer.ts:216`, `lib/banking/enableBanking.ts:141`

**Analytics: none.**
- A grep for `Analytics.`, `track(` and `ph-label` across `app/connected-accounts.tsx`, `app/enablebanking-*.tsx`, `app/plaid-*.tsx`, `app/truelayer-callback.tsx`, `lib/banking/*.ts` and `hooks/useBankConnections.ts` returns nothing.
- The registry maps zero events to `bank_linking` (`lib/analyticsFeatures.json`). The only signal is `$screen` on `/connected-accounts`, `/plaid-*`, `/enablebanking-*` and `/truelayer-callback` (registry `:497` and nearby).
- No server function emits to PostHog. Sync outcomes go to `bank_connections.status` and the function logs (INFERRED).

`docs/metrics/definitions.md` (section 2.2, `bank_sync_import`) says such rows are identified by `bank_account_id` set without a `local:` id. Scanned rows on a manual account carry a `local:` external_id (`lib/txnIdempotency.ts:32-46`), so that rule holds (VERIFIED). The doc says "no such rows exist today", which is a LEAD (unverified).

---

## 7. Is a bank-app screenshot ever told apart from a paper receipt or statement photo?

**No, at no layer that analytics or the database can see.** The evidence:

- In Path A, library vs camera is a local argument only (`app/scan-expenses.tsx:179,197-210`). It is not sent to the server, PostHog or the DB.
  - The camera path can still deliver library photos through StashCamera's fallback (`components/StashCamera.tsx:196,313-316`).
  - The server prompt treats "banking app / payment app transaction list or receipts" as one input (`gemini-proxy/index.ts:3261`).
  - The only trace is `mimeType`: the camera path hard-codes `image/jpeg` (`lib/scanTransactions.ts:143`), the library path uses the asset's own type (`:108`). It is not logged anywhere. INFERRED: `ai_calls` does not record mime or image count. For `scan_transactions`, only `promptChars` and timeout are passed (`:3298`).
- Paper receipts go through a **different action** (`scan_receipt_items`) and different screens (Paths B, B2, B3). So the receipt-vs-screenshot split is implicit in the *event name* (`expense_receipt_scanned` / `receipt_scanned` vs the absent Path A events) and in the *ai_calls action*, never in a property.
- Statement photos vs screenshots in Path C are both "screenshots" (`statement_screenshots_added`, `screenshots` count). Files are one `files` count covering CSV, TXT and PDF together (`BankImportScreen.tsx:740-746,909`).

**Property names for method or source that exist today:**

| Property | Where | Values |
|---|---|---|
| `surface` | `transaction_logged` (`lib/analytics.ts:298,309`) | quick_expense / siri / dictation / atlas_proposal / atlas_affordability. **Never set by the scanner** |
| `surface` | `expense_receipt_scanned` (`:1059`) | quick_expense (log_sheet is dead) |
| `surface` | `scan_upsell_tapped` (`:659`) | quick_add (log_sheet is dead) |
| `entry` | `log_sheet_opened` / `transaction_logged` (`:187-201`) | includes `'scanner'`, but only for the dead `from=log` hand-off (`app/scan-expenses.tsx:158`) |
| `source` | `smart_import_started` (`:865-866`) | 'onboarding' |
| `source` | `scan_subscription_*` | constant `'scan'` |
| `source` | `balance_checkin_saved` | `'scan'` when it comes from the Match-my-bank card |
| `files`, `screenshots` | `statement_scan_started` / `completed` | counts |
| `scanned`, `typed` | `onboarding_spends_saved` | counts |
| `outcome` | `onboarding_spend_scan_finished` | rows / empty / cancelled / unavailable / pro_required / busy / auth / unreadable (`lib/analytics.ts:36-37`) |
| `gated_feature` / `trigger` | `pro_gate_viewed` / `paywall_viewed` | `scanReceipts` (screenshot scan), `scanReceipt` (receipt, **shared by expense and split**, `lib/proUpsell.ts:23-24,44-45`), `statementScan` |
| DB `transactions.source` | `lib/transactionSource.ts:13` | manual / statement_import / statement_scan |
| DB `recurring_payments.source` | `BankImportScreen.tsx:1495` | `'ai_detected'` |

---

## 8. Stages with NO event (missing data)

**Path A, screenshot scanner:**
- method chosen (autocapture only)
- offline block
- picker or camera cancel
- camera denied
- extraction started
- extraction empty or unparseable
- extraction error by class
- review shown (rows, duplicates, low-confidence)
- edits and overrides
- validation block
- reconcile cancel or skip-all
- save attempted
- save result (inserted, queued, rejected, failed, wallet failed)
- save error
- match offer shown or dismissed
- split tap
- scan again (autocapture only)

**Path B, receipt into expense:**
- method choice
- permission denied
- picker cancel
- extraction failure
- foreign currency
- prefilled-and-saved vs prefilled-and-abandoned. There is no link from `expense_receipt_scanned` to `transaction_logged`.

**Path C, statement import:**
- opened as the dashboard modal (no `$screen`)
- import nudge tap
- file added
- client read failure, which leaves an orphan `started`
- empty analysis
- left mid-analysis or restored
- duplicate-subscription alert
- results sheet viewed or closed
- subscription keep toggles, account changes, passed-charge toggles
- budget override confirm or cancel
- **apply success or failure**
- backfill failure or dismiss

**Path C2, onboarding statement scan:** every outcome after `smart_import_started`.

**Path D, connected bank:** everything.

---

## 9. One batch: N events or 1?

- Path A save produces **N** `transaction_logged` events, one per inserted row, plus one `activated` the first time. There is no batch-level event at all.
- Path A reconcile produces **one event per flagged subscription** (prompt_shown, then one terminal event).
- Path C produces 1 `started`, then 1 `completed` or `failed`, and 1 `backfill_accepted` per backfill (counts as properties). `statement_screenshots_added` fires once per staging action.
- Path C3 produces 1 started and 1 finished, then 1 saved with counts.
- Path B produces 1 `expense_receipt_scanned` per successful read. Every re-read fires again.

---

## 10. Telemetry on the server

- **`public.ai_calls`** (VERIFIED schema, `supabase/migrations/20260902120000_ai_telemetry_and_refund.sql:11-28`) stores, per model attempt: `action, model, latency_ms, ok, error_class, fallback_used, parse_ok, prompt_chars, output_chars, tokens, meta` (`supabase/functions/_shared/geminiCall.ts:146-147`; `_shared/aiTelemetry.ts:19-20,210`).
  - Actions in scope: `scan_transactions` (Path A **and** C3), `scan_receipt_items` (B **and** B2 **and** B3), `statement_analysis` / `statement_itemized` (C and C2) (`analyze-bank-statement/index.ts:262-268,313`).
  - **Not recorded there**:
    - CSV deterministic analyses (`analyze-bank-statement/index.ts:2038-2068`)
    - statement cache hits (`:1945-1950`)
    - free-scan consume and refund
    - client-side failures
    - which surface or method made the call
  - INFERRED, not verified: `meta.client_build` is present only if the client sends it (`_shared/aiTelemetry.ts:181-196`).
- **`free_action_usage`** row `action='scan_free_lifetime'` (`supabase/migrations/20260923100000_free_scan_allowance.sql:17-19`) holds the current count, not an event log. Refunds decrement it.
- **`profiles.onboarding_scan_count`** is the statement free-scan counter (`analyze-bank-statement/index.ts:1990-2014`).
- **`rate_limit_hit`** buckets (`ai:gemini:vision:min`, `ai:scan:free:month`, `ai:scan:free-ip:*`) are windowed counters, not per-scan rows.
- The 9 Oct audit LEAD said "6 failed calls in 1,386 (3 receipt-scan timeouts on 10 Sep)" and "Scan transactions 3 people / 12 calls". It was based on `ai_calls`. I did not re-check it.

---

## 11. Database `source` semantics (VERIFIED)

- `'statement_scan'` covers the Path A library scan, the Path A camera scan, and the C3 onboarding spend scan (`lib/scanTransactions.ts:379,433`; `lib/plan/planPersist.ts:196`). The name is misleading: these are screenshot scans, not statements.
- `'statement_import'` covers only the Path C backfill (`BankImportScreen.tsx:1403`).
- `'manual'` (column default) covers:
  - Quick Expense, including receipt-prefilled rows (`QuickExpenseModal.tsx:564-573`)
  - voice and Atlas (see `scripts/metrics/weekly_digest.sql:33-36`)
  - passed subscription charges from the import (`BankImportScreen.tsx:1292-1303`)
  - **connected-bank synced rows** (`_shared/ebTransactionImport.ts:151-163`)

---

## 12. Leads from the 9 Oct audit, checked against code

| LEAD | What the code shows |
|---|---|
| "Started smart import: 14 people, 14% return" (REPORT section 5.5) | **Partly invalid now.** `smart_import_started` fires only in onboarding C2, before files are read, and has no completion event. Money Scan uses `statement_scan_*`. Before 7 Sep the old onboarding also fired it (git `2f4ced12`) |
| `smart_import_completed` 14 people, last seen 6 Sep (data/posthog_event_inventory_all_persons.tsv) | **Matches the code.** The emitter was deleted on 7 Sep. Any trend shows a false drop to 0 |
| `activated` first_action "smart import 19%" (REPORT section 5) | **Historical.** No current call site passes a smart-import action to `markActivatedOnce` |
| "0 real `receipt_scanned` events"; `expense_receipt_scanned` 2 events, 1 person | No observed use (not re-measured). The events do exist |
| `statement_scan_started` = `completed` = 14 events, 5 persons; `statement_scan_failed` absent from the inventory | No observed failures. That could be real, could be orphaned starts, or the 402 wall never hit. The code allows starts with no outcome (section 4.3), so started = completed suggests few edge exits in that sample |
| `/import` absent from real-person screen usage; `/scan-expenses` 11 people ever | Consistent with most Money Scan opens going through the **dashboard modal**, which fires no `$screen` (INFERRED) |
| "0 real linked bank connections; TrueLayer cron still runs" | Code: open banking is off by flag. I did not verify the live cron state |

---

## 13. Inferred or unverified

- Whether PostHog touch autocapture sees taps inside RN `<Modal>` content (the dashboard Money Scan modal, the scan-expenses picker Modal at `app/scan-expenses.tsx:899-979`). It depends on how responder events bubble through the provider's root View. I have not verified it.
- `paywall_viewed {trigger:'scanReceipts'}` after a `PRO_REQUIRED` scan: inferred from `openPaywall('scanReceipts')` (`app/scan-expenses.tsx:255`) plus `components/ProPaywallModal.tsx:197-205`.
- The share of users still on binaries below 2.3.3, the only ones who see the Home "Daily Scan" pill (`lib/homeFocused.ts`).
- Live volumes. No PostHog or Supabase query was run.
