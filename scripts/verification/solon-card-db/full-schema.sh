#!/usr/bin/env bash
# Build a throwaway database from the PRODUCTION schema (structure only, no data)
# for __tests__/solonActionCardPersistence.db.test.tsx and
# __tests__/solonActionCardFullSchema.db.test.tsx.
#
# Nothing here writes to production. The two dumps are read-only, schema-only
# pg_dump output fetched by the Supabase CLI through its login role:
#
#   supabase db dump --linked -f "$DUMP_DIR/prod-schema.sql"                 # public + app schemas
#   supabase db dump --linked --schema auth -f "$DUMP_DIR/prod-auth-schema.sql"
#
# Then (own container; the Postgres image matches supabase/.temp/postgres-version):
#
#   docker run -d --rm --name solon-card-fullschema -e POSTGRES_PASSWORD=solontest \
#     -p 127.0.0.1:55791:5432 public.ecr.aws/supabase/postgres:17.6.1.063
#   DUMP_DIR=... CONTAINER=solon-card-fullschema bash scripts/verification/solon-card-db/full-schema.sh
#
# What is real: every table, column, constraint, index, RLS policy, grant,
# default privilege, function and trigger in public (and the other app schemas),
# plus the real auth schema (auth.users, auth.uid(), auth.jwt(), and the
# triggers on auth.users that create the profile). What is not: any row of
# data (config tables such as access_pilot_config are empty until a test seeds
# them), cron jobs (pg_cron runs no job here), and pg_net calls (queued, never
# delivered). Never point this at a shared or production database.
set -euo pipefail

: "${DUMP_DIR:?DUMP_DIR must hold prod-schema.sql and prod-auth-schema.sql}"
CONTAINER="${CONTAINER:-solon-card-fullschema}"
PUBLIC_DUMP="$DUMP_DIR/prod-schema.sql"
AUTH_DUMP="$DUMP_DIR/prod-auth-schema.sql"
[ -s "$PUBLIC_DUMP" ] && [ -s "$AUTH_DUMP" ] || { echo "missing dump files in $DUMP_DIR" >&2; exit 1; }
# Refuse anything that looks like data: a schema-only dump has no COPY or INSERT.
if grep -qE '^(COPY|INSERT INTO) ' "$PUBLIC_DUMP" "$AUTH_DUMP"; then echo "dump contains data rows; refusing" >&2; exit 1; fi
# Only a local container (docker exec) is ever written to.
docker inspect -f '{{.State.Running}}' "$CONTAINER" | grep -q true

psql_as() { # role, then psql args; reads SQL on stdin
    local role="$1"; shift
    docker exec -i -e PGPASSWORD=solontest "$CONTAINER" psql -h 127.0.0.1 -U "$role" -d postgres -v ON_ERROR_STOP=1 -q "$@"
}

until docker exec "$CONTAINER" pg_isready -h 127.0.0.1 -q; do sleep 1; done

echo "1/5 clear the image's default privileges (a restore must end with production's grants, not the image's)"
psql_as supabase_admin <<'SQL'
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, service_role;
alter default privileges for role supabase_admin in schema public revoke all on tables from anon, authenticated, service_role, postgres;
alter default privileges for role supabase_admin in schema public revoke all on sequences from anon, authenticated, service_role, postgres;
alter default privileges for role supabase_admin in schema public revoke all on functions from anon, authenticated, service_role, postgres;
SQL

echo "2/5 replace the image's stub auth schema with production's (triggers come after public)"
{ echo 'drop schema auth cascade;'; grep -v '^CREATE OR REPLACE TRIGGER' "$AUTH_DUMP"; } | psql_as supabase_admin

echo "3/5 load the production public schema as postgres (its owner in production)"
psql_as postgres < "$PUBLIC_DUMP"

echo "4/5 the triggers on auth.users (profile creation and the rest)"
{ echo "SELECT pg_catalog.set_config('search_path', '', false);"; grep '^CREATE OR REPLACE TRIGGER' "$AUTH_DUMP"; } | psql_as supabase_admin

echo "5/5 summary"
psql_as postgres -tA <<'SQL'
select 'tables(public)=' || count(*) from pg_tables where schemaname = 'public';
select 'policies(public)=' || count(*) from pg_policies where schemaname = 'public';
select 'triggers(public,auth)=' || count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace where not t.tgisinternal and n.nspname in ('public', 'auth');
select 'functions(public)=' || count(*) from pg_proc where pronamespace = 'public'::regnamespace;
SQL
echo "done: SOLON_TEST_DB_URL=postgres://postgres:solontest@127.0.0.1:<port>/postgres SOLON_TEST_DB_FULL=1"
