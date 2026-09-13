// Run with: node scripts/verification/student-atlas-db.mjs /tmp/stash-sql-test/node_modules/@electric-sql/pglite/dist/index.js
// Uses an isolated in-memory PostgreSQL; never connects to Supabase.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(pathToFileURL(process.argv[2]).href);
const db = new PGlite();
const a = '11111111-1111-4111-8111-111111111111';
const b = '22222222-2222-4222-8222-222222222222';
const challenge = '33333333-3333-4333-8333-333333333333';
let checks = 0;
const check = (actual, expected) => { assert.deepEqual(actual, expected); checks++; };
const scalar = async (sql, params = []) => Object.values((await db.query(sql, params)).rows[0])[0];
async function denied(sql) { await assert.rejects(db.exec(sql)); checks++; }
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema public, auth to authenticated, service_role;
    grant execute on function auth.uid() to authenticated, service_role;
    create table profiles(id uuid primary key references auth.users(id), currency_code text default 'GBP', monthly_budget numeric default 0, manual_wallet_balance numeric default 0, wallet_balance numeric default 0);
    create table category_budgets(user_id uuid references auth.users(id), category_name text, monthly_limit numeric, unique(user_id,category_name));
    create table pots(id uuid primary key default gen_random_uuid(), user_id uuid, name text, amount_locked numeric default 0);
    create table goals(id uuid primary key default gen_random_uuid(), user_id uuid, name text, emoji text, target_amount numeric, current_amount numeric, currency_code text, is_shared boolean, is_top_goal boolean, target_date date);
    create table transactions(id uuid primary key default gen_random_uuid(),user_id uuid,amount numeric,merchant text,category text,type text,is_one_off boolean);
    grant select,insert,update,delete on profiles,category_budgets,pots,goals,transactions to authenticated;
    insert into auth.users values('${a}'),('${b}');
    insert into profiles(id,manual_wallet_balance,wallet_balance) values('${a}',100,100),('${b}',0,0);
  `);
  // Add the same owner boundary expected by the security-invoker Atlas RPC.
  for (const table of ['profiles', 'category_budgets', 'pots', 'goals', 'transactions']) {
    const key = table === 'profiles' ? 'id' : 'user_id';
    await db.exec(`alter table ${table} enable row level security; create policy own on ${table} for all to authenticated using(${key}=auth.uid()) with check(${key}=auth.uid());`);
  }
  // The transfer function used by the new atomic action is the app's existing RPC.
  const walletSql = await readFile('supabase/migrations/20260307000000_atomic_wallet_rpcs.sql', 'utf8');
  await db.exec(walletSql.slice(walletSql.indexOf('CREATE OR REPLACE FUNCTION transfer_to_pot('), walletSql.indexOf('--', walletSql.indexOf('GRANT EXECUTE ON FUNCTION transfer_to_pot'))));
  for (const file of ['20260913162000_atlas_plan_actions.sql', '20260913161000_student_verification.sql']) {
    await db.exec(await readFile(`supabase/migrations/${file}`, 'utf8'));
  }
  check((await scalar('select student_start_challenge($1,$2,$3,$4)', [a, 'me@uni.ac.uk', challenge, 'correct'])).ok, true);
  check(Boolean((await scalar('select student_start_challenge($1,$2,$3,$4)', [a, 'me@uni.ac.uk', challenge, 'correct'])).error), true);
  for (let i = 0; i < 5; i++) check((await scalar('select student_finish_challenge($1,$2,$3)', [a, challenge, 'wrong'])).error, 'Incorrect code');
  check(Boolean((await scalar('select student_finish_challenge($1,$2,$3)', [a, challenge, 'correct'])).error), true);
  check(await scalar('select attempts from student_email_challenges where user_id=$1', [a]), 5);
  await db.query("update student_email_challenges set requested_at=now()-interval '61 seconds' where user_id=$1", [a]);
  check((await scalar('select student_start_challenge($1,$2,$3,$4)', [a, 'me@uni.ac.uk', challenge, 'correct'])).ok, true);
  check((await scalar('select student_finish_challenge($1,$2,$3)', [a, challenge, 'correct'])).eligible, true);
  check(await scalar("select extract(month from valid_until at time zone 'UTC')=9 and extract(day from valid_until at time zone 'UTC')=1 and valid_until>now() from student_verifications where user_id=$1", [a]), true);
  check(Boolean((await scalar('select student_finish_challenge($1,$2,$3)', [a, challenge, 'correct'])).error), true);
  check(Boolean((await scalar('select student_start_challenge($1,$2,$3,$4)', [b, 'x@uni.ac.uk.attacker.com', challenge, 'correct'])).error), true);
  check((await scalar('select student_start_challenge($1,$2,$3,$4)', [b, 'me@uni.ac.uk', challenge, 'correct'])).ok, true);
  check(Boolean((await scalar('select student_finish_challenge($1,$2,$3)', [b, challenge, 'correct'])).error), true);
  await db.exec(`set role authenticated; set request.jwt.claim.sub='${a}';`);
  const status = await scalar('select student_verification_status()');
  check(status.eligible, true); check(status.pricingEnabled, false);
  await denied('select * from student_email_challenges');
  await denied("update student_verifications set valid_until=now()+interval '10 years'");
  await denied(`select student_start_challenge('${a}','me@uni.ac.uk','${challenge}','x')`);
  check(await scalar(`select count(*)::integer from student_verifications where user_id='${b}'`), 0);
  await db.exec(`reset role; update student_verifications set verified_at=now()-interval '2 years',valid_until=now()-interval '1 second' where user_id='${a}'; set role authenticated;`);
  check((await scalar('select student_verification_status()')).eligible, false);
  check((await scalar('select student_verification_status()')).needsReverification, true);
  await db.exec(`insert into category_budgets values('${a}','Food',100),('${a}','Transport',50),('${a}','Savings',30)`);
  const action = (ref, data) => scalar('select atlas_apply_plan_action($1,$2,$3)', [ref, JSON.stringify(data), 'GBP']);
  const budget = { kind: 'update_budget', monthly_budget: 100 };
  check((await action('budget', budget)).monthly_budget, 100);
  check(Number(await scalar(`select sum(monthly_limit) from category_budgets where user_id='${a}' and category_name<>'Savings'`)), 100);
  check(Number(await scalar(`select monthly_limit from category_budgets where user_id='${a}' and category_name='Savings'`)), 30);
  check((await action('budget', budget)).monthly_budget, 100);
  await assert.rejects(action('budget', { ...budget, monthly_budget: 500 })); checks++;
  await action('zero', { kind: 'update_budget', monthly_budget: 0 });
  check(Number(await scalar(`select sum(monthly_limit) from category_budgets where user_id='${a}' and category_name<>'Savings'`)), 0);
  const goal = { kind: 'create_goal', name: 'Laptop', target_amount: 500, target_date: '2027-09-01' };
  const first = await action('goal', goal); check((await action('goal', goal)).id, first.id);
  check(await scalar('select count(*)::integer from goals'), 1);
  const pot = { kind: 'create_pot', name: 'Travel', initial_amount: 20 };
  await action('pot', pot); await action('pot', pot);
  check(Number(await scalar(`select manual_wallet_balance from profiles where id='${a}'`)), 80);
  check(Number(await scalar('select sum(amount_locked) from pots')), 20);
  check(await scalar('select count(*)::integer from transactions'), 1);
  await assert.rejects(action('too-much', { ...pot, initial_amount: 999 })); checks++;
  check(await scalar('select count(*)::integer from pots'), 1);
  check(await scalar("select count(*)::integer from atlas_plan_action_receipts where reference='too-much'"), 0);
  console.log(`PASS: ${checks} database checks (OTP limits/replay, expiry, ownership, pricing activation, budget scaling, atomic goals/pots).`);
} finally { await db.close(); }
