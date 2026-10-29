// Build a throwaway test database for the Solon action-card persistence test
// (__tests__/solonActionCardPersistence.db.test.tsx). Never point this at a
// shared or production database: it creates and drops tables.
//
//   docker run -d --rm --name solon-card-db-test -e POSTGRES_PASSWORD=solontest \
//     -p 127.0.0.1:55790:5432 public.ecr.aws/supabase/postgres:17.6.1.106
//   SOLON_PG_MODULE=<dir>/node_modules/pg SOLON_TEST_DB_URL=postgres://postgres:solontest@127.0.0.1:55790/postgres \
//     node scripts/verification/solon-card-db/setup.cjs
//
// The two write functions come from the repo's own migrations, unchanged. The
// tables are reduced to the columns those functions touch (no RLS, no
// triggers), so this proves the card's payloads against the real SQL, not the
// live schema. For the production schema (RLS, grants, triggers) use
// full-schema.sh in this folder and SOLON_TEST_DB_FULL=1.
const fs = require('fs');
const path = require('path');

const url = process.env.SOLON_TEST_DB_URL;
if (!url || !/@(127\.0\.0\.1|localhost):/.test(url)) throw new Error('SOLON_TEST_DB_URL must be a local throwaway database');
const { Client } = require(process.env.SOLON_PG_MODULE || 'pg');
// Run from the repository root.
const MIGRATIONS = path.join(process.cwd(), 'supabase/migrations');

const SCHEMA = `
drop table if exists public.atlas_plan_action_receipts, public.transactions, public.goals, public.pots, public.category_budgets, public.profiles cascade;
create table public.profiles(id uuid primary key, currency_code text, timezone text, monthly_budget numeric,
  manual_wallet_balance numeric, wallet_balance numeric);
create table public.transactions(id uuid primary key default gen_random_uuid(), user_id uuid not null, amount numeric not null,
  merchant text, category text, type text, created_at timestamptz default now(), external_id text, description text,
  bank_account_id uuid, is_one_off boolean, currency_code text);
create unique index idx_transactions_user_external_id on public.transactions(user_id, external_id) where external_id is not null;
create table public.goals(id uuid primary key default gen_random_uuid(), user_id uuid not null, name text, emoji text,
  target_amount numeric, current_amount numeric, currency_code text, is_shared boolean, is_top_goal boolean,
  target_date date, priority text, kind text, created_at timestamptz default now());
create table public.pots(id uuid primary key default gen_random_uuid(), user_id uuid, name text, amount_locked numeric);
create table public.category_budgets(user_id uuid, category_name text, monthly_limit numeric, primary key(user_id, category_name));
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles, public.transactions, public.goals, public.pots, public.category_budgets to authenticated;
`;

async function main() {
    const db = new Client({ connectionString: url });
    await db.connect();
    try {
        await db.query(SCHEMA);
        for (const file of ['20260823120000_log_manual_transaction_rpc.sql', '20260913162000_atlas_plan_actions.sql', '20261008160100_atlas_plan_action_memory.sql']) {
            await db.query(fs.readFileSync(path.join(MIGRATIONS, file), 'utf8'));
            console.log('applied', file);
        }
    } finally {
        await db.end();
    }
}
main().catch((e) => { console.error(e); process.exit(1); });
