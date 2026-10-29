# Solon action cards against the full production schema

29 Oct 2026. This follows RESPONSE.md §2, which ran the cards against reduced tables.
Branch `test/solon-cards-full-schema`, based on `4fb856ae`. Nothing here wrote to
production. The only production access was two read-only, schema-only dumps.

## Schema source

- **Production, schema only.** Fetched 28 Oct 2026 23:40 UTC from project
  `inilmwnucqhxdnznlidt` with the Supabase CLI 2.90.0. There are no data rows: the
  build script refuses any `COPY` or `INSERT`. No role passwords were dumped.
  - `supabase db dump --linked` (public and the other app schemas): sha256 `5b2e7ccc…f11f`
  - `supabase db dump --linked --schema auth`: sha256 `d79ef830…429d`
- **Database.** A disposable `public.ecr.aws/supabase/postgres:17.6.1.063` container
  (`solon-card-fullschema`). This matches `supabase/.temp/postgres-version`.
- **Loaded by** `scripts/verification/solon-card-db/full-schema.sh`, in this order:
  1. Clear the image's default privileges, which would otherwise give `anon` full
     table and function rights that production does not have.
  2. Replace the image's stub auth schema with production's.
  3. Load the public dump as `postgres`.
  4. Add production's triggers on `auth.users`.

**Fidelity check.** The local database was dumped again the same way and diffed
against production's dump:

- The auth dump is identical.
- The public dump differs only in these ways:
  - the image ships an extra `pg_graphql` extension;
  - three CHECK constraints and one view print with different parentheses or
    column aliases (same meaning);
  - the citext and pg_trgm extension functions lack the grants to
    `anon`/`authenticated`. Only `supabase_admin` can grant those; no card path
    uses them.
  - one grant prints in a different order.
- Every table, column, constraint, RLS policy, grant, function and trigger of the
  app is the same.

**Function bodies against the repo.**

- `atlas_apply_plan_action`: identical to `20261008160100_atlas_plan_action_memory.sql`
  (`pg_get_functiondef` diff).
- `log_manual_transaction`: matches `20260823120000_log_manual_transaction_rpc.sql`
  with `20260908150000_wallet_rpc_caller_authorization.sql` applied. The only
  difference is that production's copy has no comments.
- Grants match the migrations' intent: `authenticated` and `service_role` can
  execute both, `anon` cannot.

## What is real and what is stubbed

| Real (production's own) | Stubbed or absent |
|---|---|
| RLS policies on transactions, goals, profiles, atlas_plan_action_receipts (17) and the other 200 | No data. `access_pilot_config` is empty, so enforcement is off unless a test seeds it. The pilot tests seed it with enforcement on and an expired grant, a stand-in for production's config |
| Table, column and function grants; `anon` has no EXECUTE | No cron jobs run (pg_cron has no jobs) |
| All 95 triggers: currency stamp, `update_balance_on_transaction`, access enforcement and the weekly allowance, points, referral, giveaway, profile guards, and `on_auth_user_created` → `handle_new_user` | pg_net calls queue and are never delivered |
| The auth schema: `auth.users`, `auth.uid()`, `auth.jwt()` | No PostgREST or GoTrue: calls run as role `authenticated` with the JWT `sub`/`claims` settings PostgREST sets, one transaction per call |
| The real `ActionProposalCard` and its write path | `supabase.rpc` is routed to Postgres; analytics, haptics and the goal and pot limit checks are mocked |

There are no `updated_at` or audit triggers on the card's tables in production,
so no test checks them.

## Results

`__tests__/solonActionCardPersistence.db.test.tsx` against the full schema:
**27 passed, 27 total**. That is the original 9 plus 18 new tests.

- **Schema:** RLS is on, `anon` cannot execute either function, and the expected
  triggers are present.
- **Triggers on a confirmed log:**
  - currency stamped `GBP`, or `EUR` for a EUR profile;
  - `source='manual'`, the generated `search_text`, and `recorded_at` are set;
  - wallet, `wallet_balance` and `current_account_balance` each move once.
- **Commit timing:**
  - Success is shown only after COMMIT. While the transaction is held open,
    another connection sees no row and the card shows no success.
  - If COMMIT never happens, there is no row, no balance move and no success.
- **Duplicates and retries:**
  - lost response then retry: one row, each balance moves once;
  - three connections sending the same key at once: one row;
  - double tap on a goal card: one goal and one receipt.
- **RLS:**
  - Another account cannot read, update, delete or insert the first account's
    transactions, goals, receipts or profile, and cannot log for it through the
    RPC ("Not authorized").
  - A card confirmed under a different session fails visibly and writes to neither
    account.
  - A goal reference reused by another account creates that account's own goal,
    never the first account's receipt.
- **anon:** both functions raise 42501 "permission denied". anon reads zero rows
  and cannot read receipts.
- **Reopen:**
  - After a reinstall (local state cleared), the log card offers Confirm again and
    the retry still gives one row.
  - A goal card reopened after a currency change reads back as done with its one
    GBP goal, from the server receipt.
- **Changed currency:** a goal card fails with no goal and no receipt. A new card
  in the new currency creates a EUR goal.
- **Free Pro ended (production access triggers):**
  - A locked account's log card and goal card are refused inside the transaction:
    nothing lands and there is no success.
  - With the weekly allowance at 1, a lost-response retry does not spend a second
    slot, and the next card is refused.

Against the reduced database (`setup.cjs`): 9 passed, 18 skipped. With no database:
27 skipped. `SOLON_TEST_DB_FULL=1` pointed at the reduced database fails every test
on purpose, so it can never pass while testing less.

Other card suites (no database needed):

- `actionProposalCard.test.tsx`: 87 passed
- `solonActionCardIntegration.test.tsx`: 11 passed
- every suite that names `ActionProposalCard`, 12 suites together: 1259 passed

## Defect found and fixed

**A refused card told a locked user to "Try again".**

- **Where it happens:** a user whose free Pro has ended can still open old chats
  and tap the cards in them (`accessAllowanceEntryPoints.test.ts` documents this
  entry point).
- **What happens:** the database refuses the write with PT402 `access_required`.
  The card showed "That didn't work. Try again." A retry can never land, and the
  message contradicts QuickExpenseModal and `lib/userFacingError`.
- **Fix** (`components/chat/ActionProposalCard.tsx`):
  - Log cards, single and multi, and plan-action cards (goal, pot, budget, bill)
    now show "Adding this needs Stash Pro. Nothing was changed." This copy is
    already translated in `constants/i18n/accessPilotStrings.ts`.
  - `logProposedItems` reports `accessRefused`.
- **Regression tests:**
  - 3 in `actionProposalCard.test.tsx`: log locked, log with the allowance used
    up, and goal locked;
  - the 3 pilot tests in the DB suite.
  - All 6 fail without the fix.
- **Repro before the fix:** lock the account (`lockAccount` in the DB test),
  render a `log_transaction` card and tap Confirm. You see "That didn't work. Try
  again."

## Reproduce

```bash
# 1. read-only, schema-only dumps (no data)
supabase db dump --linked -f "$DUMP_DIR/prod-schema.sql"
supabase db dump --linked --schema auth -f "$DUMP_DIR/prod-auth-schema.sql"
# 2. own disposable container
docker run -d --rm --name solon-card-fullschema -e POSTGRES_PASSWORD=solontest \
  -p 127.0.0.1:55791:5432 public.ecr.aws/supabase/postgres:17.6.1.063
DUMP_DIR=$DUMP_DIR bash scripts/verification/solon-card-db/full-schema.sh
# 3. pg is not a repo dependency: install it outside the repo
npm install --prefix "$SCRATCH/pgmod" pg@8.13.1
SOLON_PG_MODULE=$SCRATCH/pgmod/node_modules/pg \
SOLON_TEST_DB_URL=postgres://postgres:solontest@127.0.0.1:55791/postgres SOLON_TEST_DB_FULL=1 \
  npx jest __tests__/solonActionCardPersistence.db.test.tsx
docker stop solon-card-fullschema
```

## Limits

- **No PostgREST or GoTrue in the loop.** The HTTP layer, JWT signature checks and
  PostgREST's own error mapping are not exercised. Errors reach the card in
  PostgREST's `{code, message, hint}` shape, built by the test.
- **Production's data and config are not here.** The pilot config is a stand-in,
  and no cron or pg_net side effects are delivered.
- **The dump can drift.** It is from 28 Oct 23:40 UTC. Anything migrated later is
  not covered.
- **Not covered:**
  - a physical device or simulator (real network loss, app kill mid-write);
  - the Solon voice-call card path;
  - pot, budget and bill cards against the full schema (only log and goal);
  - multi-row `log_transactions` against the full schema.
