# Expense recording and money-record mutations: evidence notes

Scope: typed, voice, Siri and offline expense recording, plus the other money-record mutations (income, balance check-in / "fix balance", pot transfers, edit, delete, undo, payday credit, quick subscription, manual bank account).
Code base: `the behaviour-intel worktree` @ f1dcad5b (clean worktree off origin/main). All paths below are repo-relative.
Live DB: read-only checks on the Supabase project `inilmwnucqhxdnznlidt`: the schema, plus counts with no user ids. These counts were NOT filtered for demo or anonymous accounts, so treat them as directional only.
PostHog was not queried in this pass. The earlier audit (`STASH_AI-main/docs/audits/full-system-audit-2026-10-09/`) is used only as leads.

Legend: **[V]** = verified in code (or live schema). **[I]** = inferred from the code, not observed at runtime.
Three different things are kept apart throughout:
- **missing data**: the event or column does not exist.
- **no observed use**: the event exists but has no or few hits.
- **feature unavailable**: the platform or build cannot do it.

---

## 0. Analytics plumbing that matters for this scope

- [V] Every custom event goes through `track()` (`lib/analytics.ts:120-129`). It adds `feature` and `feature_area` from `lib/analyticsFeatures.json` (`lib/analyticsFeatures.ts:68-72`). All the transaction events map to feature `transactions` (`lib/analyticsFeatures.json:102-114`).
- [V] The PostHog client is in `lib/posthog.ts:20-34`: flushAt 20, flushInterval 10s, maxQueueSize 1000, 3 fetch retries.
  - The SDK's default persistence is `'file'`, an optimistic AsyncStorage store (`node_modules/posthog-react-native/dist/posthog-rn.js`). Events captured offline therefore sit in the SDK queue and survive an app kill on a best-effort basis.
  - The event timestamp is the device time at capture (`@posthog/core` `timestamp: options?.timestamp ?? now`).
  - When no token is configured, the client is created `disabled` (`lib/posthog.ts:8,23`).
- [V] Touch autocapture is ON (`lib/posthogAutocapture.ts:5-15`, wired at `app/_layout.tsx:1390-1393`).
  - Only `testID` and `ph-label` are captured, never children or accessibilityLabel. That is good for privacy: the voice receipt's accessibilityLabel carries the amount and merchant (`app/voice-expense.tsx:237`) and is never shipped.
  - The SDK walks the React fiber chain and reads `memoizedProps` on composite components too (`node_modules/posthog-react-native/dist/autocapture.js`). So `ph-label` on `<SaveButton>` / `<ScanCard>` is still captured even though those components never forward it (`components/ExpenseEntry.tsx:168-174,366-374,398-400,465`).
  - Capture happens on the root `onTouchEndCapture` (PostHogProvider.js). [I] So taps on DISABLED Save buttons also produce `$autocapture` touches. `expense.save` touches are an upper bound on intent, not a count of save attempts.
- [V] Screens are tracked by hand (`captureScreens:false`) on every pathname change, and again on background→active (`app/_layout.tsx:1170-1204`, `lib/analytics.ts:143-161`).
  - Only the sorted param KEYS are sent.
  - Quick Expense, Balance check-in and Quick Subscription are root overlays, not routes, so they have NO `$screen`. `log_sheet_opened` / `balance_checkin_opened` stand in for them.
- [V] `amountBand()` (`lib/analytics.ts:49-57`) bands every amount. No merchant name is sent on any transaction event in scope.
  - Exception: `bnpl_marked.provider` is user-typed free text (`components/QuickSubscriptionModal.tsx:229`, `lib/analytics.ts:1137-1138`). This is a low privacy risk.

---

## 1. Transaction data model (live schema, verified via information_schema)

Columns on `public.transactions`: id, user_id, amount, merchant, category (default 'General'), **created_at timestamptz default now() (nullable)**, type (default 'expense'), is_one_off, currency_code, pot_id, description, notes, is_verified, search_text, is_reviewed, **external_id**, solon_status, solon_reason, solon_flagged_at, bank_account_id, is_sample, **source NOT NULL default 'manual'**, **recorded_at timestamptz NOT NULL default clock_timestamp()**, exclude_from_budget.

- [V] There is **no `date` column, no `updated_at` and no `deleted_at`**.
  - `created_at` = "when the financial event happened (may be backdated/imported)".
  - `recorded_at` = DB-clock insert time (`supabase/migrations/20260818130000_record_activity_insertion_time.sql:1-28`).
  - Edits change `created_at` only through the date picker, and keep the time of day (`lib/transactionEdit.ts:172-182,190-192,246`).
  - Deletes are hard deletes (`lib/transactionEdit.ts:399-403`). **An edit or delete leaves no trace in the DB, and none in PostHog (§7).**
- [V] `source` only has `manual | statement_import | statement_scan` (`lib/transactionSource.ts:13`). Typed, Siri, voice, Add-cash, payday, check-in and Atlas rows are ALL `manual` (column default). `source` cannot tell the surfaces apart.
- [V] The `external_id` prefix partly identifies the writer:
  - `local:<uuid>`: Quick Expense, the offline queue, Add cash, Atlas, the wallet audit row, onboarding spends (`lib/txnIdempotency.ts:26-46`).
  - `siri:<uuid>`: Siri and in-app voice (`supabase/migrations/20260922210000_log_siri_expense_currency_code.sql:51`).
  - `split:`, `goalsave:`, `subscription:` and bank provider ids are the others.
  - Payday income, the balance-check-in Adjustment row and debt payments have NO external_id (`lib/paydayTrigger.ts:775-786`, `lib/debtPayments.ts:78-87`).
  - Dedup index: `idx_transactions_user_external_id` on (user_id, external_id) WHERE external_id IS NOT NULL (`lib/txnIdempotency.ts:3-8`).
- **Expense date precision:**
  - [V] Quick Expense offers a day choice only: `today | yesterday` (`components/ExpenseEntry.tsx:87-91`).
  - [V] `created_at = new Date(Date.now() - (backdated ? 24h : 0)).toISOString()` (`components/QuickExpenseModal.tsx:396-397`). A backdated row therefore carries a SYNTHETIC time of day: now minus 24h.
  - [I] Around the spring-forward DST change, now−24h taken just after midnight lands two local days back. This is low impact.
  - [V] Siri and voice use server `now()` (`20260922210000_log_siri_expense_currency_code.sql:51`). They cannot be backdated: the parser refuses "yesterday" (`lib/siriExpense.ts:368`).
  - [V] Offline rows keep the tap time in `created_at`; `recorded_at` = flush time (`components/QuickExpenseModal.tsx:420-429`, `lib/offlineQueue.ts:526-546`). So `recorded_at − created_at` shows how long a row sat in the queue, except for backdated rows, which show 24h by design.
- Aggregate, last 60 days, unfiltered, directional only:

  | Writer | Rows | Users |
  |---|---|---|
  | `local:` manual expense (Quick Expense, Atlas, onboarding typed) | 46 | 9 |
  | ↳ of which recorded >10 min after created_at (backdated or queued) | 2 | |
  | ↳ of which ≈1 day lag | 2 | |
  | `siri:` | 6 | 2 |
  | Null-external_id manual income 'Income' (payday) | 114 | 42 |
  | 'Initial Setup' (onboarding start balance) | 38 | 37 |
  | 'Adjustment' transfer (balance check-in) | 46 | 17 |

  **This explains the old audit's "transaction_logged: 12 people vs 85 who entered money".** Most people "entering money" in the DB arrived through payday, onboarding or check-in rows, which by design never fire `transaction_logged`. That gap is a definition gap (semantics), not lost events. [I: no PostHog cross-check in this pass.]

---

## 2. Quick Expense (the one typed form): `components/QuickExpenseModal.tsx` + `components/ExpenseEntry.tsx`

### Entry points
Every path calls `requestQuickExpenseOpen` or `noteQuickExpenseOpen`, carrying a `LogSheetEntry` (`lib/analytics.ts:187-202`). [V]

| entry | where |
|---|---|
| home | Home FAB `app/(tabs)/index.tsx:3971-3978` (ph-label `home.add-expense`); **also** the feature-tour / What's-New "log" CTA `app/(tabs)/index.tsx:4190,4202` (mislabelled as `home`) |
| offline | offline Home FAB `app/(tabs)/index.tsx:2737-2744` |
| weekly_recap | `app/(tabs)/index.tsx:2237` → `components/WeeklyRecapModal.tsx:285` |
| first_wins | `app/(tabs)/index.tsx:2992` |
| plan_checkin | hero "how much did the night out cost?" `app/(tabs)/index.tsx:2353-2358` (prefill yesterday) |
| audit | `app/(tabs)/audit.tsx:589` |
| scanner | `app/scan-expenses.tsx:158` |
| check_in | `components/BalanceCheckInModal.tsx:102,149` (incl. an automatic redirect when the check-in does not fit the main account) |
| whisper | `components/AIWhisper.tsx:312` (prefill) |
| shake | `app/_layout.tsx:856-864` (after `shake_to_log_triggered`) |
| push | notification quick-add `app/_layout.tsx:902-906` |
| siri_widget | `stashai://quick-expense` root deep-link handler `app/_layout.tsx:1307-1311`; AsyncStorage flag pickup `app/_layout.tsx:968-975`; `/quick-expense` route `app/quick-expense.tsx:10-14`. Sources: the Siri "Quick expense" App Shortcut (`plugins/siri/StashAppIntents.swift:161-170,235-238`), the widget streak tile (`targets/widget/index.swift:541-544`), **and the in-app "Type an expense instead" fallback on the voice screen** (`app/voice-expense.tsx:233,254` → `/quick-expense`). That last one is a mislabel. |
| plan_card | **declared but never used** (`lib/analytics.ts:189`; grep shows no caller) |
| unknown | options expire after 15s (`lib/quickExpenseEvents.ts:22,34-39`). [I] A cold start behind auth or Face ID that takes >15s reports `unknown`. |

### Steps / validation
- [V] Only the amount is required.
  - `previewTypedExpense` can pull an amount out of the name field ("3.5k bolt") (`components/QuickExpenseModal.tsx:309-318,378-379`).
  - An amount ≤0 or invalid → `Alert 'Invalid Amount'` (`:380-383`). No event.
  - Offline with a card selected → `Alert 'Account unavailable offline'` (`:411-416`). No event.
- [V] The category is auto-suggested with a 250 ms debounce (`:327-346`). A fast Save resolves the suggestion directly (`:391`).
- [V] Double-tap guard: `useSingleFlight` claims synchronously (`:698-699`, `lib/singleFlight.ts:58-69`). It releases after the 650 ms "saved" hold and the close; the network tail runs outside the guard (`:484-490`). A new open always mints a new `opId` (`:404`).

### Online path
1. [V] Haptic, then remember the merchant, then **show the Saved tick and CLOSE the sheet** (`:473-482`).
2. [V] Only then does the network tail start (`:490`, `finishOnlineSave :495-693`): insert with `external_id = local:<opId>` (`:564-573`), then `apply_transaction_to_account` (card) or `adjust_wallet_balance` (wallet) (`:593-623`). If the balance RPC fails, the row is deleted (`:599,616`) and an alert shown.
3. [V] On success:
   - `emitDashboardInvalidate` and `emitExpenseLogged` (the toast with Undo) (`:629-632`).
   - **then `transaction_logged`** (`:635-638`) with surface `quick_expense`, entry, named and backdated.
   - `activated` (`:639`), streak (`:640`), round-up (`:644`).
   - Subscriptions-category auto-add → `subscription_detected` (`:658-682`).
4. [V] Failure (non-network): an alert only, no event (`:583-586,600-603,617-620,688-691`).
   - A 23505 dedup is treated as success with no event (`:581,686`). That is correct, because the first attempt already fired.
5. **[I] Durability:** the user sees "Saved" before any server write. If the app is killed or suspended in the background before the insert completes, the expense is lost with no event and no alert. The online path keeps nothing on disk (no queue write) until it fails with a network error.

### Network-failure fallback (isOnline is debounced 3.5s, `context/NetworkContext.tsx:32`)
- [V] For wallet expenses only, a network error leads to `enqueue` with the SAME opId (`:526-560`). The event fires right after the enqueue (`:545-548`).
- [V] If the online insert had in fact landed (lost response), the later flush hits 23505 and dedupes (`lib/offlineQueue.ts:548-590`). So there is no duplicate row and no second event.

### Offline path (`isOnline === false`)
- [V] `enqueue()` to AsyncStorage key `@stashai_offline_queue` (`components/QuickExpenseModal.tsx:418-430`, `lib/offlineQueue.ts:97,134-140`). Durable across an app kill once the setItem resolves.
- [V] **`transaction_logged` fires right after the enqueue** (local_success) (`:437`). It also runs `activated` (`:440`), the streak (`:441`) and the referral claim (`:444`), but not the review count.
- [V] The event has NO property saying the row was queued rather than committed. `entry:'offline'` only appears when the sheet was opened from the offline Home FAB.
- [V] There is no toast and no Undo for queued saves: `emitExpenseLogged` exists only on the online path (`:632`).

### Prefill sources
- [V] A receipt scan prefills the merchant and amount (`hooks/useReceiptExpense.ts:80-115`) and fires `expense_receipt_scanned` when the read succeeds (`:103`).
- [V] Recent chips (`components/QuickExpenseModal.tsx:348-364`) and AI Whisper / plan check-in prefill (`:247-261`) also prefill.
- [V] `transaction_logged` does not say the values were prefilled, so a receipt→save conversion cannot be attributed.

---

## 3. Offline queue: `lib/offlineQueue.ts`, `lib/offlineEvents.ts`, `lib/offlineBannerState.ts`

- [V] Storage: AsyncStorage JSON array `@stashai_offline_queue`; dead letter `@stashai_offline_dead_letter`, capped at 100 newest (`lib/offlineQueue.ts:97-107,193-206`).
- [V] Sync triggers:
  - NetInfo change to online → `flushQueue` (`:675-704`), wired in `app/_layout.tsx:711-736`. A once-per-build dead-letter restore runs first (`lib/offlineQueue.ts:244-259`).
  - Manual flushes: `components/OfflineBanner.tsx:213`, `app/profile/needs-attention.tsx:90-91`, `app/bank-account/[id].tsx:216`, `lib/balanceCheckInSave.ts:80`, `lib/scanTransactions.ts:555`.
  - [I] Nothing flushes on app foreground. A row queued by the network-failure fallback while the device was "online" waits for the next NetInfo change or a manual flush (`lib/scanTransactions.ts:549-551` says as much).
- [V] Retries: 5 attempts, backoff 30s→30m (`:104-113,311-327`).
  - Permanent SQLSTATE 22xxx/23xxx/undefined-column errors are parked at once (`:304-309`).
  - The 23505 dedup path counts as synced (`:548-590`).
  - Rows for another user are skipped (`:509-514`).
  - With no auth user (getUser is a network call) the whole flush is skipped silently (`:464-470`).
- [V] Idempotency: `external_id = local:<localId>` on every attempt (`:532-539`). Card rows persist `settled` before dequeue so the account moves only once (`:73-78,385-425`). On the dedup path the wallet adjust re-runs, a known accepted ambiguity (`:554-575`).
- [V] **Analytics on sync: NONE.**
  - No event fires for synced, failed, parked, restored or removed rows (`lib/offlineQueue.ts` has no `track`/`Analytics` import; `lib/offlineEvents.ts` emits DeviceEventEmitter events only; `components/OfflineBanner.tsx` and `app/profile/needs-attention.tsx` have no track calls).
  - `transaction_logged` is not re-fired on sync. That is good: no double count.
  - The only sync-correlated event is `roundup_swept` (`lib/offlineQueue.ts:625-627` → `lib/roundupSweep.ts:79`).
  - **Consequence: an offline expense that is later PARKED (rejected) still counts as `transaction_logged` and `activated`, and there is no signal of the loss.**
- [I] Concurrency: `enqueue`, `dequeue`, `markSettled`, `recordAttempt` and `park` are all read-modify-write on one AsyncStorage key with no mutex (`:134-160,193-206,330-349`). An `enqueue` that interleaves with a running flush's `dequeue`/`recordAttempt` can be overwritten, silently losing a queued expense whose `transaction_logged` already fired. The window is narrow: flush concurrent with the network-failure fallback, or with the wallet audit enqueue.
- [V] `syncInProgress` only stops two FLUSHES from overlapping (`:116,685-695,715-728`). It does not cover `enqueue`.

---

## 4. Voice: `app/voice-expense.tsx`, `lib/siriActions.ts`, `lib/voiceExpenseEffects.ts`, `lib/afterExpenseLogged.ts`, `modules/expense-dictation`

- Entry points [V]:
  1. "Speak it" card in Quick Expense (`components/QuickExpenseModal.tsx:775` → `router.push('/voice-expense')`, ph-label `expense.speak`, `components/ExpenseEntry.tsx:174`).
  2. Siri "Stash it" → `SpeakExpenseAppIntent` (`plugins/siri/StashAppIntents.swift:102-115,197-210`) → `stashai://siri-action?id=` → `app/siri-action.tsx` (`dictate-expense`, `lib/siriActions.ts:95-97`) → `router.replace('/voice-expense?requestId=')` (`app/siri-action.tsx:105-110`). The mic auto-starts only with a one-use grant (`lib/voiceExpenseLaunch.ts:5-13`, `app/voice-expense.tsx:207-211`).
- [V] Native module only; iOS only (`ExpenseDictation` null → "needs the latest iPhone build" `app/voice-expense.tsx:231-233`). **Feature unavailable on Android and on old builds; that is not the same as no use.**
- [V] Steps: start → native transcript events (`:98-114`) → `performSiriAction(..., 'dictation')` with a 55s deadline (`:151-162`).
  - That calls the server RPC `log_siri_expense` with `p_request_id = op.id` (a random UUID per recording; `lib/siriActions.ts:120-130`).
  - The RPC is idempotent by request id and returns the EXISTING id on replay, with no "inserted" flag (`supabase/migrations/20260922210000_log_siri_expense_currency_code.sql:50-57`).
- [V] Validation errors come from the parser (`lib/siriExpense.ts:200-393`): income phrases, non-today references, multi-purchase, foreign currency, amount precision. They are shown on screen; **no event**.
- [V] Offline: no queue. A network error → `SiriSaveUnconfirmedError` ("check Activity") (`lib/siriActions.ts:131-142`). No event.
- [V] **Analytics** fire on server success, after the final `assertCurrent` (`lib/siriActions.ts:143-153`):
  - `transaction_logged` (surface `dictation`), via `afterExpenseLogged` (`lib/afterExpenseLogged.ts:52-69,32-39`).
  - **plus** `voice_expense_logged {source, category, amount_band}` (`lib/voiceExpenseEffects.ts:16-21`).
  - Two events per spoken expense; summing both double counts.
- [V] If the vault locks, the route unmounts or the 55s deadline fires after commit, `assertCurrent` throws and NO analytics fire even though the row exists (`lib/siriActions.ts:143-151`, `app/voice-expense.tsx:153-155,180`). This is an undercount.
- [V] Undo on the voice screen calls `deleteTransaction` (`app/voice-expense.tsx:187-205`). **No `transaction_log_undone` fires** (the toast's event only).
- [V] `surface` cannot tell Siri-launched voice from in-app voice: both pass `'dictation'` (`app/voice-expense.tsx:159`). [V] Workaround: `$screen /voice-expense` carries `param_keys:['requestId']` only when Siri launched it (`app/_layout.tsx:1170-1180`, `lib/analytics.ts:150-153`).
- [V] There are no voice funnel events at all:
  - start, mic permission blocked (`:214,247`), cancel (`:82-94`), parse error, uncertain.
  - Voice-screen buttons have no ph-label or testID, so autocapture tags are generic.

## 5. Siri text intents: `app/siri-action.tsx`

- [V] `LogSpokenExpenseAppIntent` (Shortcuts automation with text, no Siri phrase; `plugins/siri/StashAppIntents.swift:77-98`) leads to the `expense` action → surface **`siri`** (`lib/siriActions.ts:86,153`).
  - So `surface:'siri'` means a "Shortcuts automation", not "Hey Siri". The main Siri phrase produces `dictation` (§4).
- [V] Gates: request mailbox via the app group (`lib/siriMailbox.ts:19-32`), signed-in, onboarded, vault unlocked, one owner per request (`app/siri-action.tsx:116-151`). An in-process `operations` Map joins duplicate URLs (`:32,134-145`).
  - After a remount whose old operation is no longer current, a NEW `performSiriAction` runs for the same id (`:138-140`). The DB returns the existing row, and `afterVoiceExpenseLogged` runs again.
  - **[I] So a replay can double-fire `transaction_logged` + `voice_expense_logged`, plus streak, round-up and review-count side effects.** That needs a same-id deep-link replay inside the request's 55s life.
- [V] Native code (Swift App Intents and the widget) holds no analytics SDK.
  - Siri invocations that never open the app, or that time out in Siri (`plugins/siri/StashAppIntents.swift:56-73`), are invisible.
  - `safe-to-spend`, `subscription` and `call-solon` Siri actions fire no event of their own (`app/siri-action.tsx:153-216`, `lib/siriActions.ts:95-118`); only `$screen /siri-action` fires.

## 6. Income / transfers / balance adjustments

- **Add cash / income** (`components/AddCashModal.tsx:136-273`; opened from the Home "Add money" pill `app/(tabs)/index.tsx:3692` and the Quick Expense "Add money" switch `:2147`; also `app/profile/income.tsx:1001`):
  - [V] One `external_id` per tap (`:159`), so a retry after an error alert is a NEW key.
  - [V] Writes the insert, then the account RPC / pot update / wallet RPC.
  - [V] **No analytics event at all.** No offline support: it alerts "Failed to add cash".
  - [V] Pot path: if the `pots` update fails after the income row was inserted, the row is NOT rolled back (`:234-243,268-272`). [I] A retry then creates a second income row.
- **Payday credit** (`lib/paydayTrigger.ts:298-839`, run after the vault unlocks `components/BiometricVault.tsx:123-143`):
  - [V] Idempotency: compare-and-swap claim on `profiles.next_payday` (`:698-745`), wallet credit (`:751-764`), then one income row per missed cycle with **no external_id** (`:772-787`).
  - [V] **No analytics event** (none in `lib/paydayTrigger.ts`, none in `BiometricVault.tsx`).
- **Balance check-in / "fix balance" (main wallet)** (`lib/balanceCheckIn.ts`, `lib/balanceCheckInSave.ts`, `components/BalanceCheckInModal.tsx`):
  - Entries [V]: `/log-today` link (`app/log-today.tsx:34-42`), reminder push (`app/_layout.tsx:542-545`), Home balance (`app/(tabs)/index.tsx:2172`), Accounts card (`components/MainAccountCard.tsx:89`), scanner "match my bank" (`app/scan-expenses.tsx:422`, no sheet). `CheckInSource 'plan_card'` is declared but unused (`lib/balanceCheckIn.ts:41`).
  - [V] `balance_checkin_opened` fires once per open and **only when drawn** (`components/BalanceCheckInModal.tsx:164-170`).
  - [V] Save: a pending offline queue blocks it (flush first, `lib/balanceCheckInSave.ts:79-82`), then the RPC `set_manual_wallet_balance_with_adjustment` writes one 'Adjustment' / type 'transfer' row (`:88-103`). Then `balance_checkin_saved {direction, source}` (`:117`), plus `activated('balance_checkin')` and the streak (`:113-114`).
  - [V] A sub-penny no-op still fires `saved` with direction 'same' (`:85-86`).
  - [V] Labelling turns the row into type 'expense' + category → `balance_checkin_labelled {category}` (`:126-146`). **No `transaction_logged`**, although the row now counts as spending.
  - [V] Failures (`PendingSpendsError`, network) are shown inline (`components/BalanceCheckInModal.tsx:195-199`). No event.
- **Manual bank account balance edit** (`app/bank-account/[id].tsx:182-246`):
  - [V] A direct `bank_accounts.balance_minor` update. No transaction row, **no event**.
- **Manual bank account creation** (`app/manual-bank/new.tsx` Pro gate `:26-32,46-63`; `components/ManualBankAccountForm.tsx:111-160`, entry `app/connected-accounts.tsx:818`):
  - [V] **No event.**
- **Transfers between accounts**:
  - [V] There is no account-to-account transfer feature (grep shows `type:'transfer'` only in `lib/wallet.ts`).
  - Pot transfers: `lib/wallet.ts:174,284` RPCs plus an audit row with an offline fallback (`:86-140`). Events `pot_deposited` / `pot_withdrawn` fire after server success (`app/(tabs)/spending.tsx:487,501,569`). These belong to the pots scope.

## 7. Edit / delete / undo (`lib/transactionEdit.ts`)

- [V] Edit: `editTransactionAmount` (`:203-344`). It reads, updates, then applies the wallet/account delta, rolling the row back on failure. Callers: Activity → `components/EditTransactionSheet.tsx:75-109` (via `components/ActivityModal.tsx:453`) and the Atlas card (`components/chat/ActionProposalCard.tsx:460`).
- [V] Delete: `deleteTransaction` (`:351-421`) reverses the balance first, then hard-deletes, compensating on failure. Callers:
  - `components/EditTransactionSheet.tsx:111-135`
  - `components/ExpenseLoggedToast.tsx:171-190` (Undo)
  - `app/voice-expense.tsx:187-205` (voice Undo)
  - `components/chat/ActionProposalCard.tsx:445`
- [V] **Analytics:**
  - The only one is `transaction_log_undone {entry}`, after a successful toast Undo (`components/ExpenseLoggedToast.tsx:188`).
  - Edits, deletes from Activity, voice undo and Atlas edit/delete fire nothing.
  - There is also no `updated_at`, so corrections ("added an extra zero") are invisible.
  - `transaction_log_undone` carries no link to the logged event (only `entry`), so `transaction_logged` cannot be netted per row.

## 8. Quick Subscription (`components/QuickSubscriptionModal.tsx`, route `app/quick-subscription.tsx`)

- [V] Entries: the `stashai://quick-subscription` deep link (`app/_layout.tsx:1316-1320`) and the route (`app/quick-subscription.tsx:12-19`). Sources are the Siri App Shortcut (`plugins/siri/StashAppIntents.swift:176-185,239-243`) and in-app callers.
- [V] Validation: the alerts at `:144-160`. No events.
- [V] The sheet closes optimistically and saves in the background through `confirmSubscription` (`:165-239`). Offline, `auth.getUser()` fails → `false` → "Couldn't save" (`lib/subscriptionDetector.ts:270-271`). There is no queue.
- [V] `loading` is never set true (`:108,486-488`) and there is no single-flight guard. [I] So a fast double tap runs `confirmSubscription` twice. The second insert hits the `subscriptions_user_merchant_unique` index (`supabase/migrations/20260421000001_subscriptions_pro_dedup_and_unique.sql:13-14`) and shows a false failure alert. Only one event fires.
- [V] The event is `subscription_detected` (no props) at server success (`lib/subscriptionDetector.ts:323`). It fires for the manual quick add AND the Quick Expense Subscriptions auto-add (`components/QuickExpenseModal.tsx:664-677`). It is "detected" in name only, and the two sources cannot be told apart.
- [V] `bnpl_marked {provider}` (free text) fires even if the `recurring_payments` write failed (`:211-230`).
- [V] There is no open event for this sheet.

## 9. Other `transaction_logged` emitters (outside my scope, but they change what the event means)

- [V] Scanner: one event per inserted row, **including income rows**, no surface, fired before the batch wallet adjust; queued rows fire nothing (`lib/scanTransactions.ts:495-501,530-532`).
- [V] Atlas proposals: `afterExpenseLogged` for expenses, **`trackTransactionLogged` for income too** (`components/chat/ActionProposalCard.tsx:176-191`). Fired only when `inserted === true`.
- [V] Legacy Atlas affordability "add planned expense": no surface, currency = symbol, no `afterExpenseLogged` (`app/assistant/[id].tsx:1809-1850`).
- [V] Onboarding spends fire `onboarding_spends_saved` plus `activated(first_action:'transaction_logged')`, but **not** `transaction_logged` (`components/onboarding/plan/PlanOnboardingFlow.tsx:911-919`).
- [V] The `currency` prop mixes formats:
  - Quick Expense, scanner and Atlas-legacy send the **symbol** ('£', '$') (`components/QuickExpenseModal.tsx:437,546,636`; `lib/scanTransactions.ts:500`; `app/assistant/[id].tsx:1841`).
  - Voice, Siri and Atlas proposals send the **ISO code** (`lib/afterExpenseLogged.ts:60`; `lib/siriActions.ts:153`; `components/chat/ActionProposalCard.tsx:183,189`).
  - '$' is ambiguous across USD, CAD and AUD.
- [V] `activated` is per INSTALL, not per account (AsyncStorage flag, `lib/analytics.ts:1247-1268`). [I] It is a read-then-write without a lock, so two concurrent value moments could emit two `activated` events.

## 10. Rerender / remount / double fire summary

- `log_sheet_opened`:
  - [V] Fired in an effect keyed on `[visible]` (`components/QuickExpenseModal.tsx:225-263`). `visible` turns true even while the sheet is **suspended behind a locked Face ID vault** (`shown = visible && !suspended`, `:147`; `app/_layout.tsx:599-602`). It counts opens the user never saw, unlike `balance_checkin_opened`, which is gated on `shown`.
  - [V] It fires once per false→true change.
  - [I] Duplicate deep-link deliveries are absorbed by `quickExpenseVisibleRef` (`app/_layout.tsx:660-666`).
- `quick_expense_category_suggested`:
  - [V] Fired INSIDE a `setCategory` updater (`components/QuickExpenseModal.tsx:337-342`).
  - [I] React may re-run updaters: always in dev StrictMode, and possibly in concurrent re-renders. That can double count.
- `transaction_logged`:
  - [V] Fired from async handlers, not from render or effects, so rerender cannot repeat it.
  - Quick Expense: once per opId.
  - Atlas: once per inserted row.
  - Siri/voice: can repeat on a replay (§5).
  - Offline: once at enqueue, never at sync.

## 11. Earlier-audit leads, re-checked

- "transaction_logged undercounts (12 vs 85)": mostly a definition gap (§1 aggregate; payday, onboarding start balance and check-in rows never fire it). That is **not proof** of lost events. Real undercount mechanisms exist but are narrow:
  - Siri post-commit `assertCurrent` (§4).
  - The online tail being killed (§2).
  - The queue RMW race (§3).
- "Quick log sheet 5 people / shake 5": consistent with `log_sheet_opened` existing only since 2026-09-27 (`lib/analytics.ts:183-186` comment). Read low counts as **no observed use**, not missing data.
- "voice_expense_logged 2 events / 1 person": voice is iOS-only, on new builds only (§4). Low counts mix "feature unavailable" with "no use".
