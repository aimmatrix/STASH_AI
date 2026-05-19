-- Drop two confirmed-stale transaction search indexes.
--
-- Created 2026-02-24 via create_transaction_search migration; the
-- transactions.search_text generated column was added alongside them
-- for ILIKE / @@ tsquery searches. App never integrated transaction
-- search (no /search route, no `search_text` column reference in the
-- React Native client, no edge function queries against it). Both
-- indexes show zero scans on a healthy MAU baseline — they're pure
-- write amplification.
--
-- search_text itself is a STORED generated column maintained by
-- Postgres; dropping the indexes does not touch the column. If
-- transaction search returns in a future milestone, recreate via
-- the original create_transaction_search migration's CREATE INDEX
-- statements.
--
-- The other 24 advisor-flagged "unused" indexes are intentionally
-- left in place — they back v2 features (sub-goals, friends, goal
-- invites, PIS payments, chat dedup, etc.) that haven't accumulated
-- production traffic yet but will once v2 ships to users.

DROP INDEX IF EXISTS public.idx_transactions_search_trgm;
DROP INDEX IF EXISTS public.idx_transactions_search_fts;
