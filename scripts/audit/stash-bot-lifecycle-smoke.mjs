// Smoke test for supabase/migrations/20261103120000_stash_bot_lifecycle.sql on PGlite, on top of
// every earlier Stash pet migration. No network, no prod. Run:
//   PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/stash-bot-lifecycle-smoke.mjs
// Owner rules 3 Nov 2026: switched off when Pro ends, dies 14 days later unless Pro comes back;
// day 7 with no expense = 48 hours to use a spare battery; 3 spares per account, one per bot.
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
import fs from 'node:fs';
const dir = new URL('../../supabase/migrations/', import.meta.url).pathname;

const db = new PGlite();
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(4)}-${String(n).repeat(12)}`;
const [A, B, C, D, E, F, G, H, S] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(id);
const J = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'; // Pro, quiet for 7 days, never opened since (care cohort)
const K = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'; // Pro, 3 days quiet
const Q = 'cccccccc-cccc-cccc-cccc-cccccccccccc'; // Pro, 3 days quiet, turned Stash Bot pushes off
let failures = 0;
let denied = false;
const ok = (c, m) => { if (!c) { failures++; console.log('FAIL', m); } else console.log('ok  ', m); };

await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key, email text);
create table auth.cfg (uid uuid);
insert into auth.cfg values (null);
create function auth.uid() returns uuid language sql stable as $$ select uid from auth.cfg $$;
create table public.profiles (id uuid primary key, timezone text, monthly_budget numeric,
  is_pro boolean, subscription_status text, subscription_current_period_end timestamptz, access_pro_until timestamptz, language text);
create table public.push_tokens (user_id uuid, token text);
create table public.user_notification_prefs (user_id uuid primary key, notify_lifecycle boolean not null default true);
create table public.lifecycle_messages (id uuid primary key default gen_random_uuid(), user_id uuid, touch_key text, channel text, sent_at timestamptz default now(), unique (user_id, touch_key, channel));
create table public.transactions (id serial, user_id uuid, amount numeric, type text, category text, merchant text, description text,
  created_at timestamptz, recorded_at timestamptz, is_sample boolean, exclude_from_budget boolean);
create table public.goal_contributions (id serial, contributor_id uuid, amount numeric, created_at timestamptz);
create table public.referral_redemptions (referee_id uuid primary key, referrer_id uuid not null, redeemed_at timestamptz not null default now(), referee_reward_days int not null);
grant usage on schema auth to authenticated; grant select on auth.cfg to authenticated;
insert into auth.users select u, u || '@example.com' from unnest(array['${A}','${B}','${C}','${D}','${E}','${F}','${G}','${H}','${S}','${J}','${K}','${Q}']::uuid[]) u;
insert into public.profiles (id, timezone, monthly_budget, is_pro, subscription_status, subscription_current_period_end)
  select u, 'Europe/London', 520, true, 'active', now() + interval '20 days'
  from unnest(array['${A}','${B}','${C}','${D}','${E}','${F}','${H}','${S}','${J}','${K}','${Q}']::uuid[]) u;
insert into public.push_tokens select u, 'ExponentPushToken[' || u || ']' from unnest(array['${A}','${B}','${C}','${D}','${E}','${F}','${G}','${H}','${S}','${J}','${K}']::uuid[]) u;
insert into public.profiles (id, timezone, monthly_budget, is_pro) values ('${G}', 'Europe/London', 520, false);
`);
const before = ['20261016120000_stash_pet.sql', '20261016140000_stash_pet_habits.sql', '20261016150000_stash_pet_founder.sql',
  '20261017120000_stash_pet_workout_progress.sql', '20261017150000_stash_bot_soul.sql', '20261019120000_stash_pet_pro_perks.sql',
  '20261019130000_stash_pet_invite_unlock.sql', '20261019160000_stash_pet_goals.sql', '20261027120000_stash_bot_name_and_sleep.sql'];
for (const f of before) await db.exec(fs.readFileSync(dir + f, 'utf8'));

const as = async (u) => db.query(`update auth.cfg set uid = $1`, [u]);
const q1 = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const sync = async (u) => { await as(u); return (await q1(`select public.stash_pet_sync() s`)).s; };
const spare = async (u) => { await as(u); return (await q1(`select public.stash_pet_use_spare() r`)).r; };
const pet = async (u) => q1(`select * from public.stash_pets where user_id = $1`, [u]);
const lapse = (u, ago) => db.query(`update public.profiles set is_pro = false, subscription_status = 'expired',
  subscription_current_period_end = now() - $2::interval where id = $1`, [u, ago]);
const charged = (u, ago) => db.query(`update public.stash_pets set last_charged_at = now() - $2::interval,
  created_at = now() - interval '30 days' where user_id = $1`, [u, ago]);

// Before the migration: S is a bot that is asleep (Pro ended) on the old rules.
await sync(S);
await lapse(S, '40 days');
await sync(S);
ok((await pet(S)).asleep_since !== null, 'old rules: S is asleep before the migration');
await db.exec(`update public.stash_pets set asleep_since = now() - interval '30 days' where user_id = '${S}'`);

await db.exec(fs.readFileSync(dir + '20261103120000_stash_bot_lifecycle.sql', 'utf8'));
await db.exec(fs.readFileSync(dir + '20261103120000_stash_bot_lifecycle.sql', 'utf8')); // twice: re-running is harmless

// Migration: no retroactive deaths
let p = await pet(S);
ok(p.last_on_at !== null && Date.now() - new Date(p.asleep_since).getTime() < 60_000, 'S: its 14 days off start at apply time, not 30 days ago');
let s = await sync(S);
ok(s.dead === false && s.switched_off === true && s.asleep === true, 'S: still alive and switched off after the migration');

// A: Pro, alive and well
s = await sync(A);
ok(s.dead === false && s.dying === false && s.spares_left === 3 && s.can_use_spare === false && s.switched_off === false, 'A: new bot, 3 spares, nothing wrong');
ok((await pet(A)).last_on_at !== null, 'A: seen on');

// B: day 7 with no expense = dying, 48 h to tap
await sync(B);
await charged(B, '7 days');
s = await sync(B);
ok(s.dead === false && s.dying === true && s.can_use_spare === true && s.days_since_log === 6 && s.rescue_until, 'B: day 7 = dying, spare offered; reads as day 6 so older apps never draw a gravestone');
ok(s.lifecycle_events.some((e) => e.reason === 'dying'), 'B: a dying event, once');
s = await sync(B);
ok(s.dying === true && !s.lifecycle_events.some((e) => e.reason === 'dying'), 'B: still dying on a second sync, no second dying event');
let r = await spare(B);
ok(r.ok === true && r.spares_left === 2 && r.dying === false && r.dead === false && r.days_since_log === 0 && r.spared_this_life === true, 'B: spare used, back to full, 2 left');
r = await spare(B);
ok(r.ok === true && r.already_rescued === true && r.spares_left === 2, 'B: a second tap uses nothing');
ok((await q1(`select count(*)::int n from public.stash_pet_ledger where user_id = $1 and reason = 'spare_battery'`, [B])).n === 1, 'B: one spare_battery ledger row');
// B neglected again: no spare for this bot, so day 7 is final
await charged(B, '7 days');
s = await sync(B);
ok(s.dead === true && s.died_reason === 'battery' && s.can_use_spare === false, 'B: second neglect on the same bot = dead on day 7');
// B reboots: the new bot can be saved once, the account has 2 left
await as(B);
r = (await q1(`select public.stash_pet_reboot() r`)).r;
ok(r.ok === true && r.dead === false && r.spares_left === 2 && r.spared_this_life === false && r.died_reason === null, 'B: new bot after reboot, account still has 2 spares');

// C: 10 days with nothing and nobody opened the app: the window passed, dead
await sync(C);
await charged(C, '10 days');
s = await sync(C);
p = await pet(C);
ok(s.dead === true && s.died_reason === 'battery' && s.dying === false, 'C: missed the 48 hours = dead');
ok(s.lifecycle_events.some((e) => e.reason === 'died' && e.cause === 'battery') && s.events.every((e) => e.reason !== 'died' && e.reason !== 'dying'), 'C: death is a lifecycle event, never a payout event');
ok(Math.abs(new Date(p.died_at).getTime() - (new Date(p.dying_since ?? 0).getTime())) > 0 || p.dying_since === null, 'C: dying_since cleared at death');
r = await spare(C);
ok(r.ok === false && r.error === 'shut_down', 'C: a spare cannot raise the dead');

// D: account has used all 3: day 7 is final, no window
await sync(D);
await db.exec(`update public.stash_pets set spares_used = 3 where user_id = '${D}'`);
await charged(D, '7 days');
s = await sync(D);
ok(s.dead === true && s.died_reason === 'battery' && s.spares_left === 0, 'D: no spares left = dead on day 7');

// E: trial ended 3 days ago = switched off, 11 days left; Pro again = back on, fresh battery
await sync(E);
await db.exec(`update public.stash_pets set last_on_at = now() - interval '5 days' where user_id = '${E}'`);
await db.query(`update public.profiles set is_pro = false, subscription_status = null, subscription_current_period_end = null,
  access_pro_until = now() - interval '3 days' where id = $1`, [E]);
s = await sync(E);
const offFor = (Date.now() - new Date((await pet(E)).asleep_since).getTime()) / 86400e3;
ok(s.switched_off === true && s.dead === false && s.dying === false && offFor > 2.9 && offFor < 3.1, 'E: switched off from when the trial ended (3 days ago)');
ok(Math.round((new Date(s.off_dies_at).getTime() - Date.now()) / 86400e3) === 11, 'E: off_dies_at is 11 days away');
r = await spare(E);
ok(r.ok === false && r.error === 'not_dying', 'E: no spare for a switched-off bot');
await db.query(`update public.profiles set is_pro = true, subscription_status = 'active', subscription_current_period_end = now() + interval '30 days' where id = $1`, [E]);
s = await sync(E);
ok(s.switched_off === false && s.asleep === false && s.dead === false && s.days_since_log === 0, 'E: Pro again = back on with a fresh battery');

// F: off for 15 days = dead for good, reason switched_off
await sync(F);
await db.exec(`update public.stash_pets set last_on_at = now() - interval '20 days' where user_id = '${F}'`);
await lapse(F, '15 days');
s = await sync(F);
p = await pet(F);
ok(s.dead === true && s.died_reason === 'switched_off', 'F: 15 days off = dead');
ok(Math.abs(new Date(p.died_at).getTime() - (Date.now() - 1 * 86400e3)) < 120_000, 'F: died at the 14-day mark, not today');
await db.query(`update public.profiles set is_pro = true, subscription_status = 'active', subscription_current_period_end = now() + interval '30 days' where id = $1`, [F]);
s = await sync(F);
ok(s.dead === true, 'F: paying after the deadline does not bring it back');

// G: named at sign-up, never Pro: waits, no clock
s = await sync(G);
ok(s.asleep === true && s.switched_off === false && s.off_dies_at === null, 'G: never on = waiting, not switched off');
await db.exec(`update public.stash_pets set asleep_since = now() - interval '40 days', created_at = now() - interval '40 days' where user_id = '${G}'`);
s = await sync(G);
ok(s.dead === false, 'G: 40 days waiting, still alive');

// H: dying, then the trial ends: switched off wins, the spare is not usable
await sync(H);
await charged(H, '7 days');
s = await sync(H);
ok(s.dying === true, 'H: dying first');
await lapse(H, '1 minute');
s = await sync(H);
ok(s.switched_off === true && s.dying === false && s.can_use_spare === false && s.dead === false, 'H: switched off shows instead of dying');
r = await spare(H);
ok(r.ok === false && r.error === 'pro_required', 'H: spare refused while off');
await db.query(`update public.profiles set is_pro = true, subscription_status = 'active', subscription_current_period_end = now() + interval '30 days' where id = $1`, [H]);
s = await sync(H);
ok(s.dead === false && s.dying === false && s.switched_off === false && s.spares_left === 3, 'H: Pro again = fresh start, spare untouched');

// ── care-push cohort (read-only; never runs sync) ─────────────────────────
for (const u of [J, K, Q]) await sync(u);
await charged(J, '7 days');
await charged(K, '3 days');
await charged(Q, '3 days');
await db.query(`insert into public.push_tokens values ($1, 'tok-q')`, [Q]);
await db.query(`insert into public.user_notification_prefs (user_id, notify_stash_bot) values ($1, false)`, [Q]);
const cohort = new Map((await db.query(`select * from public.stash_bot_care_cohort()`)).rows.map((r) => [r.user_id, r]));
ok((await pet(J)).dying_since === null && cohort.get(J)?.state === 'dying' && cohort.get(J)?.rescue_until, 'cohort: J is dying even though nobody has opened the app');
ok(cohort.get(K)?.state === 'alive' && cohort.get(K)?.days_idle === 3, 'cohort: K is 3 days idle');
ok(!cohort.has(Q), 'cohort: Q turned Stash Bot pushes off');
ok(!cohort.has(G), 'cohort: a bot that was never on gets no warnings');
ok(!cohort.has(C) && !cohort.has(F), 'cohort: dead bots get no warnings');
ok(cohort.get(S)?.state === 'off' && cohort.get(S)?.days_idle === 0 && cohort.get(S)?.off_dies_at, 'cohort: S is switched off, day 0');
ok(cohort.get(A)?.state === 'alive' && cohort.get(A)?.bot_name === 'Stash Bot', 'cohort: A is fine and unnamed');
s = await sync(J);
ok(s.dying === true && new Date(s.rescue_until).getTime() === new Date(cohort.get(J).rescue_until).getTime(), 'cohort and sync agree on when the 48 hours end');
await db.query(`insert into public.lifecycle_messages (user_id, touch_key, channel) values ($1, 'stash_bot:low3:x', 'push')`, [K]);
ok((await q1(`select pushed_today from public.stash_bot_care_cohort() where user_id = $1`, [K])).pushed_today === true, 'cohort: knows a bot push already went today');
denied = false;
try { await db.exec(`set role authenticated; select * from public.stash_bot_care_cohort()`); } catch { denied = true; }
await db.exec('reset role');
ok(denied, 'authenticated cannot read the care cohort');

// Grants
await db.exec(`set role authenticated`);
denied = false;
try { await db.query(`select public.stash_pet_off_since($1, now())`, [A]); } catch { denied = true; }
await db.exec('reset role');
ok(denied, 'authenticated cannot call the off_since helper directly');
denied = false;
try { await db.exec(`set role authenticated; update public.stash_pets set spares_used = 0`); } catch { denied = true; }
await db.exec('reset role');
ok(denied, 'authenticated cannot reset its spare count');

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
