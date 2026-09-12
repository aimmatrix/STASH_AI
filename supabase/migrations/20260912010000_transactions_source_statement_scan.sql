-- Allow source = 'statement_scan' on transactions.
--
-- The end-of-day screenshot scanner (lib/scanTransactions.ts) has written
-- source = 'statement_scan' since the giveaway launch commit (08133e62,
-- 2026-09-05) so the "import a statement" quest could count scanned rows, but
-- transactions_source_check (migrations/20260810100000) was never widened.
-- Every scanned row was rejected with 23514 and the client reported
-- "N rows couldn't be saved" — confirmed in prod Postgres logs 2026-09-12.
--
-- Client-side allow-list lives in lib/transactionSource.ts and a guard test
-- (__tests__/transactionSourceConstraint.test.ts) keeps the two in step.
--
-- update_balance_on_transaction only skips 'statement_import' (backfilled
-- history the balance already reflects). Scanned rows are today's charges the
-- user has not logged yet, so they apply to balances exactly like manual rows —
-- no trigger change.

ALTER TABLE public.transactions
    DROP CONSTRAINT IF EXISTS transactions_source_check;

ALTER TABLE public.transactions
    ADD CONSTRAINT transactions_source_check
    CHECK (source IN ('manual', 'statement_import', 'statement_scan'));
