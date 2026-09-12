# Scanner "rows couldn't be saved" — deploy runbook (2026-09-12)

## What broke

Every row saved from **Scan Transactions** has been rejected by the database
since build 2.2.x shipped commit `08133e62` (giveaway launch, 2026-09-05).
The scanner writes `source = 'statement_scan'`; the live
`transactions_source_check` constraint only allows `manual` and
`statement_import`. Postgres logs show the same error for every row:

```
new row for relation "transactions" violates check constraint "transactions_source_check"
```

The client swallowed the error and showed "N rows couldn't be saved".

## 1. Apply the migration (fixes every shipped build immediately)

File: `supabase/migrations/20260912010000_transactions_source_statement_scan.sql`

```bash
cd /Users/ammad/Downloads/Projects/STASH_AI-main && supabase db push --include-all
```

Or paste the file's SQL into the SQL editor. It only drops and re-adds the
check constraint; no data changes, no trigger changes.

Verify:

```sql
select pg_get_constraintdef(oid) from pg_constraint where conname = 'transactions_source_check';
-- expect: CHECK ((source = ANY (ARRAY['manual'::text, 'statement_import'::text, 'statement_scan'::text])))
```

Then re-run a scan on any 2.2.4 device: rows should insert and the wallet /
account balance should move.

## 2. Client (next EAS build or OTA)

JS-only changes, so they can go OTA to 2.2.4 (check app.json `version` equals
the live store version before `eas update`).

- Rejected / offline scanner rows are kept in the offline queue and synced
  later instead of being dropped; the result screen states the server's
  reason.
- Income rows can be assigned to a bank account and credit it.
- Offline-queue flush now moves bank-account balances for queued card rows.
- Parked queue rows get one retry the first time a new app version runs.

## 3. Guard against recurrence

`__tests__/transactionSourceConstraint.test.ts` fails if
`lib/transactionSource.ts` and the latest `transactions_source_check`
migration disagree, or if any transactions insert writes a source literal not
in that list.
