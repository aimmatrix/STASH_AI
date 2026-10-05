// Rehearses supabase/migrations/20260929123403_atlas_create_goal_priority.sql in
// PGlite on top of the live 20260913162000_atlas_plan_actions.sql: an Atlas
// create_goal now sets priority and kind in the same INSERT. Stub tables only;
// nothing here touches a real database.
//   PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/atlas-create-goal-priority-smoke.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const query = async (sql, args = []) => (await db.query(sql, args)).rows;
const asUser = async n => {
  await db.exec('reset role; set role authenticated');
  await query("select set_config('request.jwt.claim.sub',$1,false)", [uid(n)]);
};
const asOwner = () => db.exec('reset role');
const dayOffset = async (tz, days) => (await query(
  "select (((now() at time zone coalesce(nullif($1,''),'UTC'))::date) + $2::int)::text d", [tz, days]))[0].d;
const apply = async (ref, action) => (await query(
  'select public.atlas_apply_plan_action($1,$2::jsonb,$3) r', [ref, JSON.stringify(action), 'GBP']))[0].r;
const goalOf = async id => (await query('select priority, kind, target_date::text td from goals where id=$1', [id]))[0];
const read = f => readFile(new URL(`../../supabase/migrations/${f}`, import.meta.url), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; console.log('ok  -', msg); };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; console.log('ok  -', msg); };

try {
  await db.exec(`create role authenticated; create role anon;
    create schema auth; grant usage on schema auth to authenticated,anon;
    create function auth.uid() returns uuid language sql as
      'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
    create table auth.users(id uuid primary key);
    create table profiles(id uuid primary key references auth.users, currency_code text default 'GBP',
      timezone text, monthly_budget numeric);
    create table goals(id uuid primary key default gen_random_uuid(), user_id uuid not null,
      name text, emoji text, target_amount numeric, current_amount numeric, currency_code text,
      is_shared boolean, is_top_goal boolean, target_date date,
      priority text not null default 'medium' check (priority in ('high','medium','low')),
      kind text not null default 'goal' check (kind in ('goal','event','wishlist')));
    create table pots(id uuid primary key default gen_random_uuid(), user_id uuid, name text, amount_locked numeric);
    create table transactions(id serial primary key, user_id uuid, amount numeric, merchant text,
      category text, type text, is_one_off boolean);
    create table category_budgets(user_id uuid, category_name text, monthly_limit numeric,
      primary key (user_id, category_name));
    create function public.transfer_to_pot(u uuid, p uuid, a numeric) returns void language sql as 'select';
    grant select, update on profiles to authenticated;
    grant select, insert, update on goals, pots, category_budgets to authenticated;
    grant insert on transactions to authenticated;
    grant usage on sequence transactions_id_seq to authenticated;`);
  // The live definition first, then the migration under test on top of it.
  await db.exec(await read('20260913162000_atlas_plan_actions.sql'));
  await db.exec(await read('20260929123403_atlas_create_goal_priority.sql'));
  for (const [n, tz] of [[1, 'Europe/London'], [2, 'Not/AZone'], [3, null]]) {
    await query('insert into auth.users(id) values($1)', [uid(n)]);
    await query('insert into profiles(id, timezone) values($1,$2)', [uid(n), tz]);
  }

  // ── Grants survive the replace ───────────────────────────────────────────
  eq((await query("select has_function_privilege('anon','public.atlas_apply_plan_action(text,jsonb,text)','execute') a, has_function_privilege('authenticated','public.atlas_apply_plan_action(text,jsonb,text)','execute') b"))[0],
    { a: false, b: true }, 'anon cannot execute, authenticated can');

  await asUser(1);
  // ── Priority and kind follow the date ────────────────────────────────────
  const near = await apply('near', { kind: 'create_goal', name: 'Festival', target_amount: 300, target_date: await dayOffset('Europe/London', 10) });
  eq(await goalOf(near.id), { priority: 'high', kind: 'event', td: await dayOffset('Europe/London', 10) }, 'a date 10 days out gives high + event');
  const edge = await apply('edge', { kind: 'create_goal', name: 'Edge', target_amount: 100, target_date: await dayOffset('Europe/London', 56) });
  eq((await goalOf(edge.id)).priority, 'high', '56 days out (the boundary) is still high');
  const past = await apply('past', { kind: 'create_goal', name: 'Just past', target_amount: 100, target_date: await dayOffset('Europe/London', 57) });
  eq((await goalOf(past.id)).priority, 'medium', '57 days out is medium');
  const far = await apply('far', { kind: 'create_goal', name: 'Holiday', target_amount: 900, target_date: await dayOffset('Europe/London', 100) });
  eq(await goalOf(far.id), { priority: 'medium', kind: 'event', td: await dayOffset('Europe/London', 100) }, 'a date 100 days out gives medium + event');
  const undated = await apply('undated', { kind: 'create_goal', name: 'Rainy day', target_amount: 500, target_date: null });
  eq(await goalOf(undated.id), { priority: 'medium', kind: 'goal', td: null }, 'no date gives medium + goal');
  const missing = await apply('missing', { kind: 'create_goal', name: 'No key', target_amount: 500 });
  eq(await goalOf(missing.id), { priority: 'medium', kind: 'goal', td: null }, 'an absent target_date key gives medium + goal');

  // ── Replay: same reference returns the stored receipt, mutates nothing ───
  await query("update goals set priority='low' where id=$1", [near.id]);
  const before = (await query('select count(*)::int n from goals'))[0].n;
  const replay = await apply('near', { kind: 'create_goal', name: 'Festival', target_amount: 300, target_date: await dayOffset('Europe/London', 10) });
  eq(replay, near, 'a replay returns the same id');
  eq((await goalOf(near.id)).priority, 'low', 'a replay leaves a goal the user set to low untouched');
  eq((await query('select count(*)::int n from goals'))[0].n, before, 'a replay creates no second goal');

  // ── Other actions and guards are unchanged ───────────────────────────────
  await assert.rejects(apply('old', { kind: 'create_goal', name: 'Old', target_amount: 10, target_date: await dayOffset('Europe/London', -3) }),
    /Goal deadline has passed/); checks++; console.log('ok  - a past date is still rejected');
  const pot = await apply('pot', { kind: 'create_pot', name: 'Trip', initial_amount: 10 });
  ok(!!pot.id, 'create_pot still works');
  const budget = await apply('budget', { kind: 'update_budget', monthly_budget: 800 });
  eq(budget.monthly_budget, 800, 'update_budget still works');

  // ── Timezones: bad name and empty/null fall back without error ───────────
  await asUser(2);
  const badTz = await apply('bad-tz', { kind: 'create_goal', name: 'Bad tz', target_amount: 50, target_date: await dayOffset('UTC', 10) });
  eq((await goalOf(badTz.id)).priority, 'high', 'an invalid timezone name falls back without error (10 days out is high)');
  await asUser(3);
  const nullTz = await apply('null-tz', { kind: 'create_goal', name: 'Null tz', target_amount: 50, target_date: await dayOffset('UTC', 100) });
  eq((await goalOf(nullTz.id)).priority, 'medium', 'a null timezone is treated as UTC');

  console.log(`\nPASS - ${checks} checks`);
} catch (e) {
  console.error('FAIL', e);
  process.exitCode = 1;
}
