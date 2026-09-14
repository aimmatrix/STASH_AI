# Retired edge functions

Source of edge functions that were deployed to production but had **no copy in
this repository**. Archived here on 2026-09-14 immediately before being deleted
from the Supabase project, so the deletion stays recoverable through git.

Nothing here is deployed, wired up, or expected to work. Do not redeploy any of
it without checking the notes below first.

## teller-sync-transactions (was v40, `verify_jwt = false`)

Teller bank-sync experiment. No `teller_tokens` or `teller_accounts` table has
ever existed in this project, the `bank_connections.provider` CHECK constraint
does not permit `'teller'`, and the source reads no `TELLER_*` environment
variable — so it could not have completed a sync even when it was called. It
was also the only one of these reachable without a JWT.

## yapily-auth (v41), yapily-callback (v36), yapily-sync (v35)

Yapily Open Banking, retired at the database layer on 2026-04-16 by
`supabase/migrations/20260416000000_remove_retired_open_banking_tables.sql`,
which dropped `yapily_tokens`. The three functions were left deployed for five
months afterwards, reading a table that no longer existed. They are the only
readers of `YAPILY_APP_UUID` / `YAPILY_SECRET` / `YAPILY_REDIRECT_URI`, which
were unset from project secrets at the same time.

## Evidence they were dead (checked 2026-09-14, live project)

- no source anywhere in this repo, and no entry in `supabase/config.toml`
- no `cron.job` command referenced either name
- no client code referenced them
- `yapily_tokens` dropped; no Teller table ever created
- `bank_connections` provider constraint permits neither `'teller'` nor `'yapily'`
- 0 rows in `bank_connections` for either provider
- 0 invocations in `function_edge_logs` over the 24h window before deletion
