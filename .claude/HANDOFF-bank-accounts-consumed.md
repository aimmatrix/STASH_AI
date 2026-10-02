# Handoff — 2026-09-28: multiple bank accounts (manual account balance + audit)
# NOTE: .claude/HANDOFF.md is a DIFFERENT, unconsumed handoff (retention plan). Leave it alone.

## 1. Done and on origin/main (nothing to redo)
- 1fef58e6: manual current/savings accounts can change their balance + rename on
  app/bank-account/[id].tsx (manual only; update scoped .eq('is_manual', true).select('id'),
  zero rows = failure, waits for queued offline spends like lib/balanceCheckInSave.ts).
  Home "Other accounts" rows open the account (lib/accountPagerPages.ts accountPageHref).
  Parser: lib/manualBankAccounts.ts parseManualBalanceEdit (minus only on TRANSACTION; refuses
  "1.2.3", "1,,5" and an ambiguous "1.250" unless OMR).
- e36a49fa: the 4 audit follow-ups:
  1. Migration supabase/migrations/20260928150000_account_balance_rpcs_allow_hidden.sql, ALREADY
     APPLIED to prod (MCP name account_balance_rpcs_allow_hidden). It drops `is_hidden = false`
     from apply_transaction_to_account and add_income_to_account (owner check and grants intact,
     verified live). "Hide from totals" is on every account screen; Your accounts marks hidden
     rows "Hidden from totals".
  2. lib/accountOptions.ts fetchBankAccountOptions({ manualOnly: true }) in QuickExpenseModal,
     AddCashModal and scan-expenses. Guard: __tests__/moneyPickersManualOnly.test.ts.
     SubscriptionCarousel keeps linked accounts because "paid from" is only a label.
  3. Savings pages show the balance under "Balance" (accountPageFigure). A lone savings account
     keeps the combined page (accountPageStandsAlone), and savings stay off the widget
     (widgetAccountPages).
  4. Your accounts shows "Couldn't load your accounts. Pull to refresh."; hooks/useBankConnections.ts
     now uses getSession, not getUser.
- Data: the owner's main account was put back to £1,088.70 (+£67.07 adjustment row 224ed7e3;
  the mistaken −£67.07 row b492cf0d was kept on purpose). Tide (f5483a5a) is £794.53.

## 2. Decisions the user made (don't re-ask)
- NO OTA until the user says the accounts work is fully done. Then use npm run ota:prepare and
  ota:publish per docs/deploy/ota-safety.md; never bare `eas update`.
- Money pickers are manual-only (the user approved). The reviewer's alternative, "keep linked but
  skip the balance RPC", was rejected: in practice the only linked accounts are the demo's.
- "Hide" stays OFF the ⋮ header menu: Android Alert shows only 3 buttons. Actions live as rows.
- Auto-push to main after a green gate is the standing rule (memory feedback).

## 3. Open fixes for this session (do in order)
A. **Card sentinel trap (needs a migration, so get the user's go first).**
   ensure_manual_bank_connection returns the OLDEST manual connection of ANY bank, so a new
   manual card can be filed under a hidden, emptied "Chase"/"Revolut" connection and show under
   that name. It is still reachable: components/StatementAccountPicker.tsx:141 and the
   Manual{Credit,Debit}CardForm create paths. (The Your accounts buttons were removed in
   da10b9be, but the routes and the statement picker remain.)
   Fix: pull the LIVE def first (pg_get_functiondef; local migrations have drifted), then
   CREATE OR REPLACE adding `AND institution_id = 'manual'` or the card-sentinel id. Check
   ensure_manual_bank_connection_for_institution too. Add a migration-text test like
   __tests__/accountBalanceRpcsHidden.test.ts. The demo account has 2 empty hidden manual
   connections ("Revolut" 8f2b466e…, "R" ad30ffed…) that clients can't delete; offer SQL cleanup.
B. **Enable Banking "Disconnect" always fails** (app/connected-accounts.tsx still deletes
   bank_connections client-side, which is SELECT-only; see __tests__/bankAccountClientWritesGuard.test.ts
   KNOWN_CONNECTION_WRITES). It needs an edge function or a SECURITY DEFINER RPC, so get the
   user's go before deploying. Only live connection = the demo's.
C. **Linked-account duplicates: checked, no data work needed.** All 277 transactions on linked
   accounts are the demo's (73d332d3) and have external_id, i.e. they came from the sync. No real
   user hand-logged against a linked account. Only revisit if Open Banking launches: the syncs
   (supabase/functions/{truelayer-sync,truelayer-cron-sync,enablebanking-sync}) dedupe on
   external_id only.
D. **Simulator verify, never done:** manual account screen (tap Balance, type -45.20, Save;
   Rename; Hide/Show), Home "Other accounts" row → account, a savings page reads "Balance".
   The booted iPhone 17 belonged to the home-cards session (Metro :8096). Check
   `lsof -a -p <metro> -d cwd` before using any sim. Never sign in (prod creds) or sign out
   (global).

## 4. Live gotchas
- STASH_AI-main is ~150 commits behind origin/main with other sessions' dirty files. Work in the
  worktree ../STASH_AI-bank-accounts (branch fix/manual-account-balance-2026-09-28;
  node_modules is a symlink to ../STASH_AI-main/node_modules, the same lockfile) and
  `git rebase origin/main` first.
- Transactions synced from a bank carry source='manual' (the column default), so don't use
  `source` to tell hand-logged rows from synced ones; use external_id.
- __tests__/splitNotifyRow.test.tsx and friendRequestHomeCard.test.tsx are timing-flaky under
  full-suite load. They pass alone and are unrelated to this work.
- hooks/useDashboardData.ts carries 5 lint warnings that were already there, so lint it
  separately from --max-warnings=0.
- supabase.auth.getSession has no user when run through MCP execute_sql, so RPCs that check
  auth.uid() can't be called there. Mirror them in one guarded SQL statement (as done for the
  +£67.07 fix).

## 5. Verification status at handoff
tsc clean; eslint clean on the changed files; full jest 579/579 suites green at e36a49fa.
The migration was verified live (no is_hidden filter; authenticated EXECUTE only). There was an
opus adversarial review of both commits and every finding was fixed or dismissed with a reason.
NOT done: simulator check, OTA.
