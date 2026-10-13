# Proposal: prove the repo can rebuild production (not run)

Status: **proposal only**. Nothing here was run, and nothing touches production. Follows
`docs/ops/migration-drift-2026-10.md`. Today the answer is "it cannot": seven tables the app uses
(`profiles`, `transactions`, `goals`, `pots`, `subscriptions`, `chat_history`, `promo_announce_log`) are
created by no migration, eight migration versions are shared by several files, and 245 production versions
carry a different timestamp from their repo file. `drift-check` stops it getting worse; it does not prove a rebuild.

## What "rebuilds" should mean

Rebuilding the **schema and security posture**: tables, columns, constraints, indexes, functions, triggers,
views, RLS policies, grants, extensions, cron job definitions and the realtime publication. It does not mean
data, `auth.users`, Storage objects, Vault values or edge-function secrets (cron jobs call
`public.cron_bearer(...)`, which needs its secret provisioned).

## Option A: schema-only dump compared with a scratch database (recommended, free)

1. **Dump production, schema only, read-only.** `pg_dump --schema-only --no-owner --no-privileges` of `public`
   (plus `storage` policies and `cron.job` rows, which `pg_dump` of `public` does not include) over the
   Supabase pooler with the read-only role, or `supabase db dump --linked`. Needs the database password; the
   owner's session runs it. Keep a second dump with privileges (`--no-privileges` off) for the grants check.
2. **Build a scratch database from the repo only.** Local Docker with the `supabase/postgres` image (it has the
   `auth`, `storage`, `extensions` schemas and the `anon`, `authenticated`, `service_role` roles that policies
   refer to). Apply in order: a *bootstrap* for the seven missing tables (generated once from the production
   dump and committed as the first migration, since no repo file creates them), then every file in
   `supabase/migrations/` ordered by version, then by file name for the eight shared versions. Expect it to
   fail at first: the failures are the findings (missing tables, objects a file expects that another file
   created later, files that were never applied).
   Do **not** apply the 34 recovered files on top of the file twins listed in the drift doc without reading
   it: eight pairs describe the same change. Apply one of each pair.
3. **Dump the scratch database the same way and diff the two dumps.** Use a schema differ
   (`migra`, `pg-schema-diff` or `supabase db diff`), not a text diff: ordering and constraint names vary.
   Allow-list known noise (extension versions, owner names, sequence values). Everything else is drift.
4. **Pass criteria:** zero schema diff after the allow-list, and the access tests below green on the scratch
   database *and* on production (read-only variants).

Cost: Docker and an hour or two of the owner's session; no spend. Risk: none to production if step 1 uses a
read-only role.

## Option B: a Supabase branch (costs money)

`supabase branches create` builds a preview database by running the repo's migrations on a fresh Postgres,
which is a faithful test of "can the repo rebuild a project". **It is billed per hour for as long as the branch
exists** (check current Supabase branching pricing before creating one), needs the Git integration
enabled on the project, and runs the migrations in the order the CLI picks, so the shared versions and missing
tables fail it immediately. Worth doing once Option A is clean, as a final proof and then deleting the branch
the same day. It also exercises edge-function deploys, which Option A does not.

## Role-based access tests (run against the rebuilt schema and, read-only, against production)

Run as real roles over a `SET ROLE` + `request.jwt.claims` session (or PostgREST with real JWTs), not as
`postgres`, which bypasses RLS. One fixture per case, asserted on the SQLSTATE (`42501` permission denied,
`P0001` raised by a guard) or on row counts.

1. **anon**: for every table in `public`, `select`, `insert`, `update` and `delete` all fail or return zero
   rows, except the intentional public ones (for example `badges`, `categories`, the waitlist count RPC).
   For every function, `anon` can execute only the allow-listed set (compare with
   `s2-security/security-definer-functions.tsv`, column `anon_can_execute`).
2. **authenticated, user A vs user B**: A cannot read, update or delete B's rows in any owner-keyed table
   (`transactions`, `goals`, `pots`, `obligations`, `chat_history`, `recurring_payments`, `bank_accounts`, ...);
   shared-goal members can see only goals they belong to; `search_users_by_prefix` and the member-profile
   RPCs do not return email or other PII.
3. **Protected columns**: a client `update` of `profiles.is_pro`, `subscription_*`, the referral, creator, points
   and family window columns is ignored or rejected by the protect triggers; a client `upsert` on `profiles`
   gives `42501`; client writes to `bank_connections` are denied (`SELECT` only).
4. **Constraints and enums**: a `transactions.source` value outside the live CHECK fails (the silent `23514` class).
5. **service_role-only functions**: `consume_*` and `refund_*` style RPCs, the cron-only helpers and
   `purge_web_money_check_sessions` are not executable by `anon` or `authenticated`.
6. **Pro gates**: an `authenticated` non-Pro user fails the Pro-gated RPCs and inserts (this is where
   `obligations_insert_pro_only` shows up as currently *not* enforced).
7. **Views and functions**: views that must be `security_invoker` are; every `SECURITY DEFINER` function has a
   pinned `search_path`.
8. **Realtime and cron**: the `supabase_realtime` publication lists exactly the 18 tables in production; the
   `cron.job` names, schedules and active flags match production.
9. **Edge gateways** (only against production, read-only): each function whose `verify_jwt` is `false` returns
   401 or 403 to an unauthenticated call unless it is documented as public (`invite`, `goal-invite`,
   `giveaway`, webhooks), and each function with `verify_jwt=true` is rejected without a JWT.

The access tests are valuable on their own, before any rebuild: tests 1, 3 and 9 can run against production
today with read-only fixtures.
