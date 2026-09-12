/**
 * Allowed values for transactions.source — the client-side twin of the
 * transactions_source_check CHECK constraint on the live table.
 *
 * Every write to transactions.source in the app must use one of these, and
 * every value here must be allowed by the LATEST migration that (re)creates
 * transactions_source_check. __tests__/transactionSourceConstraint.test.ts
 * fails when the two drift, which is exactly what happened with
 * 'statement_scan' (written from 2026-09-05, allowed by the DB only from
 * migrations/20260912010000): every scanned row was rejected with 23514 and
 * the scanner reported "N rows couldn't be saved".
 */
export const TRANSACTION_SOURCES = ['manual', 'statement_import', 'statement_scan'] as const;

export type TransactionSource = (typeof TRANSACTION_SOURCES)[number];

/** Rows written by the end-of-day screenshot scanner. */
export const STATEMENT_SCAN_SOURCE: TransactionSource = 'statement_scan';
