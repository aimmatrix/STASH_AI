// Smoke test for supabase/migrations/20261016120000_stash_pet.sql on PGlite (no network, no prod).
// Run: PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/stash-pet-smoke.mjs
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
import fs from 'node:fs';
const MIG = process.argv[2] || new URL('../../supabase/migrations/20261016120000_stash_pet.sql', import.meta.url).pathname;

const db = new PGlite();
const U = '11111111-1111-1111-1111-111111111111';
const V = '22222222-2222-2222-2222-222222222222';
let failures = 0;
const ok = (c, m) => { if (!c) { failures++; console.log('FAIL', m); } else console.log('ok  ', m); };

await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key);
create table auth.cfg (uid uuid);
insert into auth.cfg values (null);
create function auth.uid() returns uuid language sql stable as $$ select uid from auth.cfg $$;
create table public.profiles (id uuid primary key, timezone text, monthly_budget numeric);
create table public.transactions (id serial, user_id uuid, amount numeric, type text, created_at timestamptz, recorded_at timestamptz, is_sample boolean, exclude_from_budget boolean);
create table public.goal_contributions (id serial, contributor_id uuid, amount numeric, created_at timestamptz);
insert into auth.users values ('${U}'), ('${V}');
insert into public.profiles values ('${U}', 'Europe/London', 520), ('${V}', 'Not/AZone', null);
`);
await db.exec(fs.readFileSync(MIG, 'utf8'));

const as = async (u) => db.query(`update auth.cfg set uid = $1`, [u]);
const q1 = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const sync = async () => (await q1(`select public.stash_pet_sync() s`)).s;
const ago = (d) => `now() - interval '${d} days'`;

// 1. first sync creates the pet with the welcome bonus
await as(U);
let s = await sync();
ok(s.created === true && s.balance === 100 && s.lifetime === 100 && s.stage === 'baby', 'first sync: +100 welcome, baby');
s = await sync();
ok(s.created === false && s.balance === 100, 'second sync pays nothing again');

// 2. a log today pays +10 once
await db.exec(`insert into public.transactions (user_id, amount, type, created_at, recorded_at) values ('${U}', 5, 'expense', now(), now())`);
s = await sync();
ok(s.balance === 110 && s.logged_today === true && s.earned === 10, 'log today: +10');
await db.exec(`insert into public.transactions (user_id, amount, type, created_at, recorded_at) values ('${U}', 6, 'expense', now(), now())`);
s = await sync();
ok(s.balance === 110, 'second log same day pays nothing');

// sample rows never count
await db.exec(`insert into public.transactions (user_id, amount, type, created_at, recorded_at, is_sample) values ('${V}', 5, 'expense', now(), now(), true)`);

// 3. goal deposit +20
await db.exec(`insert into public.goal_contributions (contributor_id, amount, created_at) values ('${U}', 10, now())`);
s = await sync();
ok(s.balance === 130 && s.goal_today === true, 'goal deposit: +20');

// 4. buying
let b = (await q1(`select public.stash_pet_buy('top:tee') r`)).r;
ok(b.ok === false && b.error === 'too_young', 'baby cannot buy a top');
b = (await q1(`select public.stash_pet_buy('hat:crown') r`)).r;
ok(b.ok === false && b.error === 'too_young', 'baby cannot buy a crown');
b = (await q1(`select public.stash_pet_buy('hat:bow') r`)).r;
ok(b.ok === true && b.balance === 70 && b.owned.includes('hat:bow'), 'buy bow 60');
b = (await q1(`select public.stash_pet_buy('hat:bow') r`)).r;
ok(b.ok === true && b.already_owned === true && b.balance === 70, 'buying twice does not charge');
b = (await q1(`select public.stash_pet_buy('shell:gold') r`)).r;
ok(b.ok === false && b.error === 'not_enough_points' && b.short_by === 180, 'cannot afford gold');
b = (await q1(`select public.stash_pet_buy('hat:nope') r`)).r;
ok(b.ok === false && b.error === 'unknown_item', 'unknown item');
b = (await q1(`select public.stash_pet_buy('shell:mint') r`)).r;
ok(b.ok === true && b.balance === 70, 'free item costs nothing');

// 5. look
let l = (await q1(`select public.stash_pet_set_look('{"shell":"mint","led":"pink","face":"cat","wear":{"hat":"bow","glasses":""}}'::jsonb) r`)).r;
ok(l.ok === true && l.look.shell === 'mint' && l.look.wear.hat === 'bow' && l.look.wear.glasses === undefined, 'save owned + free look');
l = (await q1(`select public.stash_pet_set_look('{"shell":"gold"}'::jsonb) r`)).r;
ok(l.ok === false && l.error === 'not_owned', 'cannot wear unowned gold');
l = (await q1(`select public.stash_pet_set_look('{"wear":{"hat":"crown"}}'::jsonb) r`)).r;
ok(l.ok === false, 'cannot wear unowned crown');
l = (await q1(`select public.stash_pet_set_look('{"face":"evil"}'::jsonb) r`)).r;
ok(l.ok === false, 'unknown face refused');

// 6. clients cannot write tables
let denied = false;
try { await db.exec(`set role authenticated; update public.stash_pets set balance = 99999;`); } catch (e) { denied = true; }
await db.exec(`reset role`);
ok(denied, 'authenticated cannot update stash_pets directly');
denied = false;
try { await db.exec(`set role authenticated; insert into public.stash_pet_ledger (user_id, delta, reason, ref) values ('${U}', 999, 'welcome', 'x');`); } catch (e) { denied = true; }
await db.exec(`reset role`);
ok(denied, 'authenticated cannot insert ledger rows');
denied = false;
try { await db.exec(`set role anon; select public.stash_pet_sync();`); } catch (e) { denied = true; }
await db.exec(`reset role`);
ok(denied, 'anon cannot call sync');

// 7. battery: last charge 3 days ago -> low, nothing paid for the empty days
await db.exec(`update public.stash_pets set last_charged_at = ${ago(3)}, created_at = ${ago(20)} where user_id = '${U}'`);
await db.exec(`delete from public.transactions where user_id = '${U}'`);
s = await sync();
ok(s.days_since_log === 3 && s.dead === false, 'battery: 3 days since log');

// a log 1 day ago (recorded then) recharges and pays for that day
await db.exec(`delete from public.stash_pet_ledger where user_id = '${U}' and reason = 'daily_log'`);
await db.exec(`insert into public.transactions (user_id, amount, type, created_at, recorded_at) values ('${U}', 5, 'expense', ${ago(1)}, ${ago(1)})`);
s = await sync();
ok(s.days_since_log === 1, 'log yesterday recharges (1 day)');

// 8. death: last charge 8 days ago, no logs
await db.exec(`delete from public.transactions where user_id = '${U}'`);
await db.exec(`update public.stash_pets set last_charged_at = ${ago(8)} where user_id = '${U}'`);
s = await sync();
ok(s.dead === true && s.days_since_log === 7, 'no log for 8 days: shut down');
const before = s.balance;
b = (await q1(`select public.stash_pet_buy('hat:cap') r`)).r;
ok(b.ok === false && b.error === 'shut_down', 'cannot shop while shut down');
await db.exec(`insert into public.transactions (user_id, amount, type, created_at, recorded_at) values ('${U}', 5, 'expense', now(), now())`);
s = await sync();
ok(s.dead === true && s.balance === before, 'logging after death does not revive or pay');

// 9. a gap of 7+ days between two logs kills, even with a log today
await as(V);
s = await sync();
ok(s.timezone === 'Europe/London', 'bad timezone falls back to London');
await db.exec(`update public.stash_pets set last_charged_at = ${ago(12)}, created_at = ${ago(20)} where user_id = '${V}'`);
await db.exec(`insert into public.transactions (user_id, amount, type, created_at, recorded_at) values ('${V}', 5, 'expense', ${ago(2)}, ${ago(2)}), ('${V}', 5, 'expense', now(), now())`);
s = await sync();
ok(s.dead === true, 'gap of 10 days between logs = shut down');

// 10. reboot
await as(U);
let r = (await q1(`select public.stash_pet_reboot() r`)).r;
ok(r.ok === true && r.balance === 0 && r.lifetime === 0 && r.stage === 'baby' && r.dead === false && r.points_lost === before, 'reboot: all points gone, baby, alive');
ok(r.owned.includes('hat:bow'), 'reboot keeps items');
r = (await q1(`select public.stash_pet_reboot() r`)).r;
ok(r.ok === false && r.error === 'not_shut_down', 'cannot reboot a live pet');
s = await sync();
ok(s.balance === 10, 'a log earlier on reboot day still pays +10 once');

// 11. week under budget (520/month -> 120/week); fresh user W
const W = '33333333-3333-3333-3333-333333333333';
await db.exec(`insert into auth.users values ('${W}'); insert into public.profiles values ('${W}', 'Europe/London', 520);`);
await as(W);
await sync();
await db.exec(`update public.stash_pets set created_at = ${ago(15)}, last_charged_at = now() where user_id = '${W}'`);
const mon = (await q1(`select (date_trunc('week', (now() at time zone 'Europe/London'))::date - 7) d`)).d;
for (const k of [0, 2, 4]) await db.exec(`insert into public.transactions (user_id, amount, type, created_at, recorded_at) values ('${W}', 30, 'expense', ('${mon.toISOString().slice(0, 10)}'::date + ${k} + time '12:00') at time zone 'Europe/London', ('${mon.toISOString().slice(0, 10)}'::date + ${k} + time '12:00') at time zone 'Europe/London')`);
s = await sync();
const weekRows = (await q1(`select count(*)::int n from public.stash_pet_ledger where user_id = '${W}' and reason = 'week_under_budget'`)).n;
ok(weekRows === 1, 'last week under budget with 3 log days: +50');
ok(s.lifetime === 100 + 30 + 50, `lifetime adds welcome + 3 days + week (${s.lifetime})`);

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
