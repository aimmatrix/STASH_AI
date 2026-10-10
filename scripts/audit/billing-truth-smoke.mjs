// Real-Postgres check of supabase/migrations/20261011100000_billing_truth.sql:
//   1. the RevenueCat event ledger (claim / duplicate / in-flight / retry / privileges),
//   2. the one-off data repair (tier + plan for paying accounts, stale "Stash AI Pro" bill rows).
// Local PGlite, synthetic identities, no network. The migration body is loaded UNMODIFIED.
//   PGLITE_MODULE=/abs/path/@electric-sql/pglite/dist/index.js node scripts/audit/billing-truth-smoke.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
const one = async (sql, args = []) => (await q(sql, args))[0];
let passed = 0;
const check = label => { passed += 1; console.log(`ok ${passed} - ${label}`); };

await db.exec(`
  create role authenticated; create role anon; create role service_role bypassrls;
  grant usage on schema public to authenticated, anon, service_role;
  create schema auth;
  create table auth.users(id uuid primary key, email text);
  create table profiles(id uuid primary key references auth.users on delete cascade,
    is_pro boolean default false, subscription_status text, subscription_tier text default 'free',
    subscription_current_period_end timestamptz, pro_plan text);
  create table recurring_payments(id serial primary key, user_id uuid references auth.users on delete cascade,
    name text, amount numeric, frequency text, next_due_date date, source text, created_at timestamptz default now());
  create table subscriptions(id serial primary key, user_id uuid references auth.users on delete cascade,
    merchant text, is_active boolean default true, next_billing_date date);
`);

const mk = async (n, { pro = false, status = null, tier = 'free', end = null, plan = null } = {}) => {
  await q('insert into auth.users(id, email) values ($1, $2)', [uid(n), `u${n}@example.invalid`]);
  await q(`insert into profiles(id, is_pro, subscription_status, subscription_tier, subscription_current_period_end, pro_plan)
           values ($1, $2, $3, $4, $5, $6)`, [uid(n), pro, status, tier, end, plan]);
};
const bill = async (n, { frequency = 'monthly', dueInDays, name = 'Stash AI Pro', source = 'stash_pro' }) => {
  await q(`insert into recurring_payments(user_id, name, amount, frequency, next_due_date, source)
           values ($1, $2, 6.99, $3, current_date + $4::int, $5)`, [uid(n), name, frequency, dueInDays, source]);
  await q(`insert into subscriptions(user_id, merchant, next_billing_date) values ($1, $2, current_date + $3::int)`, [uid(n), name, dueInDays]);
};
const profile = n => one('select subscription_tier, pro_plan, is_pro from profiles where id = $1', [uid(n)]);
const billRows = n => q("select 1 from recurring_payments where user_id = $1 and source = 'stash_pro'", [uid(n)]);
const subActive = async n => (await one("select is_active from subscriptions where user_id = $1 and merchant = 'Stash AI Pro'", [uid(n)]))?.is_active;

// ── Data the repair must classify correctly (shapes from the 10 Oct pack) ──────────
await mk(1, { pro: true, status: 'active', end: null });                    // placeholder: replaced below
await q('delete from profiles where id = $1', [uid(1)]); await q('delete from auth.users where id = $1', [uid(1)]);
const paying = async (n, extra) => { await mk(n, { pro: true, status: 'active', end: null, ...extra }); await q('update profiles set subscription_current_period_end = now() + interval \'20 days\' where id = $1', [uid(n)]); };
await paying(10);                         await bill(10, { dueInDays: 8 });                       // monthly payer (04ba pattern)
await paying(11);                         await bill(11, { dueInDays: 10 });                      // NGN monthly payer (3a3f pattern)
await paying(12);                         await bill(12, { frequency: 'yearly', dueInDays: 200 }); // yearly payer (06230bf29f pattern, plan null)
await paying(13, { plan: 'student_annual' }); await bill(13, { frequency: 'yearly', dueInDays: 200 }); // plan already set: never overwritten
await mk(14, { pro: true, status: 'inactive', end: null });                                       // 948d4f83c5 pattern: no bill row, no window
await mk(15, { pro: true, status: 'active', tier: 'pro', plan: 'lifetime', end: null });         // lifetime, no mirror
await mk(16, { pro: false, status: 'inactive' });                       await bill(16, { dueInDays: -90 }); // lapsed in Jul, row left behind
await mk(17, { pro: false, status: 'inactive' });                       await bill(17, { dueInDays: -2 });  // lapsed 2 days ago: inside the 3-day margin
await mk(18, { pro: true, status: 'active', end: null });               await bill(18, { dueInDays: -90 }); // open-ended Pro: the row stays (never expires, nothing says otherwise)
await paying(19);                         await bill(19, { dueInDays: -5 });                      // still Pro (renewed late): row stays
await mk(20, { pro: true, status: 'active', tier: 'pro', end: null });  await bill(20, { dueInDays: -90, name: 'Netflix', source: 'manual' }); // somebody's own bill: never touched

// ── 1. the ledger ──────────────────────────────────────────────────────────────────
await db.exec(await readFile(new URL('../../supabase/migrations/20261011100000_billing_truth.sql', import.meta.url), 'utf8'));
check('migration applies to a fresh schema');

const claim = async (p, role = 'service_role') => {
  await db.exec(`reset role; set role ${role}`);
  try { return (await one('select public.claim_revenuecat_webhook_event($1::jsonb) as r', [JSON.stringify(p)])).r; }
  finally { await db.exec('reset role'); }
};
const complete = async id => { await db.exec('reset role; set role service_role'); await q('select public.complete_revenuecat_webhook_event($1)', [id]); await db.exec('reset role'); };
await q('insert into auth.users(id, email) values ($1, $2)', [uid(99), 'ledger@example.invalid']);
const ev = (id, extra = {}) => ({ event_id: id, event_type: 'RENEWAL', app_user_id_kind: 'uuid', user_id: uid(99), product_id: 'stash_ai_pro_monthly',
  store: 'APP_STORE', environment: 'production', period_type: 'NORMAL', currency: 'GBP', price_in_purchased_currency: 6.99, event_at_ms: Date.parse('2026-10-03T10:00:00Z'), ...extra });

assert.equal(await claim(ev('e1')), 'new');                                   check('first delivery is new');
assert.equal(await claim(ev('e1')), 'in_flight');                             check('a second delivery while the first is processing is in_flight (503, RevenueCat retries)');
await complete('e1');
assert.equal(await claim(ev('e1')), 'duplicate');                             check('after completion every replay is a duplicate');
assert.equal(await claim(ev('e1')), 'duplicate');                             check('...every time');

assert.equal(await claim(ev('e2')), 'new');
await q("update public.revenuecat_webhook_events set started_at = now() - interval '61 seconds' where event_id = 'e2'");
assert.equal(await claim(ev('e2')), 'retry');                                 check('an abandoned attempt (lease expired) is taken over as a retry');
assert.equal((await one("select attempts from public.revenuecat_webhook_events where event_id = 'e2'")).attempts, 2);
assert.equal(await claim(ev('e2')), 'in_flight');                             check('and the takeover re-arms the lease');
await complete('e2');
assert.equal(await claim(ev('e2')), 'duplicate');

const row = await one("select * from public.revenuecat_webhook_events where event_id = 'e1'");
assert.equal(row.user_id, uid(99)); assert.equal(row.event_type, 'RENEWAL'); assert.equal(row.environment, 'production');
assert.equal(Number(row.price_in_purchased_currency), 6.99); assert.equal(row.currency, 'GBP');
assert.equal(new Date(row.event_at).toISOString(), '2026-10-03T10:00:00.000Z');
assert.ok(row.processed_at);                                                   check('the ledger row records who, what, where, how much and when');

assert.equal(await claim(ev('e3', { user_id: uid(12345), app_user_id_kind: 'uuid' })), 'new');
assert.equal((await one("select user_id from public.revenuecat_webhook_events where event_id = 'e3'")).user_id, null);
check('an event for an account that no longer exists is recorded with a null user (no FK failure, no 503)');
assert.equal(await claim({ event_id: 'e4', event_type: 'INITIAL_PURCHASE', app_user_id_kind: 'anonymous', user_id: null }), 'new');
assert.equal((await one("select app_user_id_kind, user_id from public.revenuecat_webhook_events where event_id = 'e4'")).app_user_id_kind, 'anonymous');
check('an anonymous RevenueCat id is recorded as such');
assert.equal(await claim({ event_id: 'e5', event_type: 'X', app_user_id_kind: 'bogus', price_in_purchased_currency: 'free' }), 'new');
assert.equal((await one("select app_user_id_kind, price_in_purchased_currency from public.revenuecat_webhook_events where event_id = 'e5'")).app_user_id_kind, 'other');
check('malformed optional fields degrade instead of failing');
await assert.rejects(() => claim({ event_type: 'X' }), /needs an event_id/);   check('no event id, no claim');

await db.exec('reset role; set role authenticated');
await assert.rejects(() => q('select * from public.revenuecat_webhook_events'), /permission denied/);
await assert.rejects(() => q("select public.claim_revenuecat_webhook_event('{\"event_id\":\"x\"}'::jsonb)"), /permission denied/);
await db.exec('reset role; set role anon');
await assert.rejects(() => q('select public.complete_revenuecat_webhook_event($1)', ['e1']), /permission denied/);
await db.exec('reset role');
check('clients (authenticated, anon) can neither read the ledger nor call its functions');

// deleting the account detaches, not deletes, its ledger rows
await q('delete from auth.users where id = $1', [uid(99)]);
assert.equal((await one("select user_id from public.revenuecat_webhook_events where event_id = 'e1'")).user_id, null);
check('account deletion nulls the user on its ledger rows (the facts stay, the identity goes)');

// ── 2. the data repair ───────────────────────────────────────────────────────────────
assert.deepEqual(await profile(10), { subscription_tier: 'pro', pro_plan: 'monthly', is_pro: true });
assert.deepEqual(await profile(11), { subscription_tier: 'pro', pro_plan: 'monthly', is_pro: true });
assert.deepEqual(await profile(12), { subscription_tier: 'pro', pro_plan: 'yearly', is_pro: true });
check('paying accounts get tier=pro and a plan from their bill row (monthly, NGN monthly, yearly)');
assert.equal((await profile(13)).pro_plan, 'student_annual');                  check('a plan that is already set is never overwritten');
assert.deepEqual(await profile(14), { subscription_tier: 'free', pro_plan: null, is_pro: true });
check('an is_pro flag with no bill row and no source (the 948d4f83c5 pattern) is left for a human decision');
assert.deepEqual(await profile(15), { subscription_tier: 'pro', pro_plan: 'lifetime', is_pro: true }); check('lifetime untouched');

assert.equal((await billRows(16)).length, 0); assert.equal(await subActive(16), false);
check('a lapsed user\'s stale bill row is removed and its subscriptions row deactivated');
assert.equal((await billRows(17)).length, 1); assert.equal(await subActive(17), true);
check('inside the 3-day margin nothing is removed (a renewal may be in flight)');
assert.equal((await billRows(18)).length, 1); assert.equal(await subActive(18), true);
check('an open-ended Pro account keeps its row');
assert.equal((await billRows(19)).length, 1); assert.equal(await subActive(19), true);
check('a user who is Pro today keeps their row even if its due date slipped');
assert.equal((await q("select 1 from recurring_payments where user_id = $1 and name = 'Netflix'", [uid(20)])).length, 1);
check('only "Stash AI Pro" rows with source stash_pro are ever removed');

// idempotent
const before = JSON.stringify([await q('select * from profiles order by id'), await q('select * from recurring_payments order by id'), await q('select * from subscriptions order by id')]);
await db.exec(await readFile(new URL('../../supabase/migrations/20261011100000_billing_truth.sql', import.meta.url), 'utf8'));
const after = JSON.stringify([await q('select * from profiles order by id'), await q('select * from recurring_payments order by id'), await q('select * from subscriptions order by id')]);
assert.equal(after, before);                                                   check('re-running the migration changes nothing');

console.log(`\n${passed} checks passed`);
await db.close();
