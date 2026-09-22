-- One-off backfill: transactions.currency_code on manual rows that took the
-- 'GBP' column default while their owner's wallet is another currency.
-- RUN on live 2026-09-23 on the user's go, after migration 20260922234020
-- (the stamping trigger): 592 rows re-tagged, backed up in
-- backfill_20260922.transactions_currency_code; verify queries both 0.
-- Safe to re-run from the Supabase SQL editor (project inilmwnucqhxdnznlidt).
-- Never via `supabase db push`.
--
-- Background: public.transactions.currency_code is `text DEFAULT 'GBP'`, and
-- until 2026-09-22 no client insert set it (the fix: lib/walletCurrency.ts +
-- every insert site). So every row an NGN / EUR / USD / AED / EGP / CAD / TRY
-- wallet logged is tagged GBP, and lib/spendingReview.ts (Atlas) and
-- app/money-plan.tsx skip those rows as foreign currency — as does every
-- isForeignLinkedTxn reader (dashboard, safe-to-spend, Solon, Atlas, runway)
-- for card-funded rows.
--
-- Scope — mirrors isWalletCurrencyTxn() in lib/walletCurrency.ts:
--   * not on a LINKED bank account. Wallet rows (bank_account_id IS NULL) and
--     rows on manual cards/accounts are in; synced rows carry the provider's
--     currency (the 56 EUR rows on GBP profiles are exactly that; left alone).
--     `source` can't make this cut: synced rows are source='manual' too.
--   * currency_code IS NULL or exactly 'GBP' (the column default). No manual
--     path ever stamped another code, so any other tag is deliberate.
--   * not a split-bill ledger row (external_id 'split:%'): the ledger stamps
--     the bill/payer currency on purpose. 5 such GBP rows on NGN profiles
--     (May 2026) belong to bills that no longer exist; left alone.
--   * the owner's profiles.currency_code is a valid code and differs.
-- 'subscription:%' rows ARE included: bill_subscription() only auto-bills
-- subscriptions in the wallet currency.
--
-- Live counts from the preview below, 2026-09-22 (all-time, all types):
--   NGN 421 (412 manual + 9 statement_scan), EUR 66, USD 56, AED 16,
--   EGP 15, CAD 15, TRY 3  →  592 rows (none of them on a manual account).
--   The audit's "112 NGN rows in the last 60 days" is the expenses subset;
--   income/transfer rows (starting balance, cash added, goal refunds, pot
--   moves) are wallet money too and included.
--
-- What it asserts: a legacy 'GBP' tag on these rows carries no information,
-- so they take the wallet currency every screen already reads them in. The
-- one row it can't tell apart: a genuinely-£ row logged before a Keep-Original
-- switch away from GBP also becomes the new wallet currency. From the client
-- fix on, tags are stamped at entry and a Keep-Original switch leaves them.
-- Amounts are never touched.
--
-- Side effects checked on live 2026-09-22: transactions has NO update
-- triggers (balance/points/giveaway triggers are INSERT-only and never read
-- currency_code), so no balance moves. The table is in the realtime
-- publication: open apps get one change event per row and refetch.
--
-- Re-runnable: each run backs up and updates only the rows that are
-- candidates at that moment, judged against today's wallets — a later
-- currency switch is never undone. Re-run it to sweep rows that old app
-- binaries and the server writers created before the stamping trigger went
-- live (supabase/migrations/20260922234020_transactions_currency_stamp_trigger.sql).


-- ===========================================================================
-- 1. Preview (read-only) — safe to run as is
-- ===========================================================================
WITH candidates AS (
    SELECT t.id, t.user_id, t.source, t.type, t.created_at,
           upper(btrim(p.currency_code)) AS new_currency_code
    FROM public.transactions t
    JOIN public.profiles p ON p.id = t.user_id
    WHERE (t.bank_account_id IS NULL
           OR EXISTS (SELECT 1 FROM public.bank_accounts b WHERE b.id = t.bank_account_id AND b.is_manual))
      AND (t.currency_code IS NULL OR t.currency_code = 'GBP')
      AND (t.external_id IS NULL OR t.external_id NOT LIKE 'split:%')
      AND upper(btrim(p.currency_code)) ~ '^[A-Z]{3}$'
      AND upper(btrim(p.currency_code)) IS DISTINCT FROM t.currency_code
)
SELECT new_currency_code, source,
       count(*)                                  AS rows_to_fix,
       count(*) FILTER (WHERE type = 'expense')  AS expenses,
       count(DISTINCT user_id)                   AS users,
       min(created_at)::date                     AS oldest,
       max(created_at)::date                     AS newest
FROM candidates
GROUP BY 1, 2
ORDER BY 3 DESC;

-- What is deliberately NOT touched (for the record): mismatched rows outside
-- the scope above. Expect the linked-account EUR rows and the 5 split rows.
SELECT (t.bank_account_id IS NOT NULL)                AS on_bank_account,
       coalesce(t.external_id LIKE 'split:%', false)  AS split_ledger,
       t.currency_code, upper(p.currency_code) AS wallet, count(*) AS rows
FROM public.transactions t
JOIN public.profiles p ON p.id = t.user_id
WHERE t.currency_code IS DISTINCT FROM upper(btrim(p.currency_code))
  AND NOT (
        (t.bank_account_id IS NULL
         OR EXISTS (SELECT 1 FROM public.bank_accounts b WHERE b.id = t.bank_account_id AND b.is_manual))
    AND (t.currency_code IS NULL OR t.currency_code = 'GBP')
    AND (t.external_id IS NULL OR t.external_id NOT LIKE 'split:%')
  )
GROUP BY 1, 2, 3, 4
ORDER BY 5 DESC;


-- ===========================================================================
-- 2. Backfill — uncomment and run as ONE block once the preview looks right
-- ===========================================================================
-- Keeps every changed row's old value in a schema PostgREST does not expose
-- (same pattern as demo_backup_20260807), keyed by the run's now().
--
-- BEGIN;
--
-- CREATE SCHEMA IF NOT EXISTS backfill_20260922;
-- REVOKE ALL ON SCHEMA backfill_20260922 FROM PUBLIC;
--
-- CREATE TABLE IF NOT EXISTS backfill_20260922.transactions_currency_code (
--     run_at            timestamptz NOT NULL,
--     id                uuid NOT NULL,
--     user_id           uuid NOT NULL,
--     old_currency_code text,
--     new_currency_code text NOT NULL,
--     PRIMARY KEY (run_at, id)
-- );
--
-- -- now() is fixed for the whole transaction, so it names this run.
-- INSERT INTO backfill_20260922.transactions_currency_code (run_at, id, user_id, old_currency_code, new_currency_code)
-- SELECT now(), t.id, t.user_id, t.currency_code, upper(btrim(p.currency_code))
-- FROM public.transactions t
-- JOIN public.profiles p ON p.id = t.user_id
-- WHERE (t.bank_account_id IS NULL
--        OR EXISTS (SELECT 1 FROM public.bank_accounts b WHERE b.id = t.bank_account_id AND b.is_manual))
--   AND (t.currency_code IS NULL OR t.currency_code = 'GBP')
--   AND (t.external_id IS NULL OR t.external_id NOT LIKE 'split:%')
--   AND upper(btrim(p.currency_code)) ~ '^[A-Z]{3}$'
--   AND upper(btrim(p.currency_code)) IS DISTINCT FROM t.currency_code;
--
-- UPDATE public.transactions t
-- SET currency_code = b.new_currency_code
-- FROM backfill_20260922.transactions_currency_code b
-- WHERE b.run_at = now()
--   AND b.id = t.id
--   AND t.currency_code IS NOT DISTINCT FROM b.old_currency_code;
-- -- Expect "UPDATE n" with n = the preview's total (592 on 2026-09-22).
--
-- COMMIT;


-- ===========================================================================
-- 3. Verify (read-only) — both should return 0
-- ===========================================================================
-- SELECT count(*) AS still_mis_tagged
-- FROM public.transactions t
-- JOIN public.profiles p ON p.id = t.user_id
-- WHERE (t.bank_account_id IS NULL
--        OR EXISTS (SELECT 1 FROM public.bank_accounts b WHERE b.id = t.bank_account_id AND b.is_manual))
--   AND (t.currency_code IS NULL OR t.currency_code = 'GBP')
--   AND (t.external_id IS NULL OR t.external_id NOT LIKE 'split:%')
--   AND upper(btrim(p.currency_code)) ~ '^[A-Z]{3}$'
--   AND upper(btrim(p.currency_code)) IS DISTINCT FROM t.currency_code;
--
-- SELECT count(*) AS latest_run_not_applied
-- FROM backfill_20260922.transactions_currency_code b
-- JOIN public.transactions t ON t.id = b.id
-- WHERE b.run_at = (SELECT max(run_at) FROM backfill_20260922.transactions_currency_code)
--   AND t.currency_code IS NOT DISTINCT FROM b.old_currency_code;


-- ===========================================================================
-- 4. Undo the latest run — only if something is wrong
-- ===========================================================================
-- Restores that run's rows that still hold the backfilled value (a row
-- re-tagged since, e.g. by a Convert, is left alone).
--
-- UPDATE public.transactions t
-- SET currency_code = b.old_currency_code
-- FROM backfill_20260922.transactions_currency_code b
-- WHERE b.run_at = (SELECT max(run_at) FROM backfill_20260922.transactions_currency_code)
--   AND b.id = t.id
--   AND t.currency_code IS NOT DISTINCT FROM b.new_currency_code;
