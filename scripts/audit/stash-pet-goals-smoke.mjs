// Smoke test for supabase/migrations/20261019160000_stash_pet_goals.sql on PGlite, on top
// of every earlier Stash pet migration. No network, no prod. Run:
//   PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/stash-pet-goals-smoke.mjs
// One goal a day that changes every day (most need no spending), weekly goals paid once,
// claims only count for today's goal, and a shut-down bot earns nothing.
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
import fs from 'node:fs';
const dir = new URL('../../supabase/migrations/', import.meta.url).pathname;

const db = new PGlite();
const U = '11111111-1111-1111-1111-111111111111';
const D = '22222222-2222-2222-2222-222222222222'; // shut down
let failures = 0;
const ok = (c, m) => { if (!c) { failures++; console.log('FAIL', m); } else console.log('ok  ', m); };

await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key, email text);
create table auth.cfg (uid uuid);
insert into auth.cfg values (null);
create function auth.uid() returns uuid language sql stable as $$ select uid from auth.cfg $$;
create table public.profiles (id uuid primary key, timezone text, monthly_budget numeric,
  is_pro boolean, subscription_status text, subscription_current_period_end timestamptz);
create table public.transactions (id serial, user_id uuid, amount numeric, type text, category text, merchant text, description text,
  created_at timestamptz, recorded_at timestamptz, is_sample boolean, exclude_from_budget boolean);
create table public.goal_contributions (id serial, contributor_id uuid, amount numeric, created_at timestamptz);
create table public.referral_redemptions (referee_id uuid primary key, referrer_id uuid not null, redeemed_at timestamptz not null default now(), referee_reward_days int not null);
grant usage on schema auth to authenticated; grant select on auth.cfg to authenticated;
insert into auth.users values ('${U}', 'u@example.com'), ('${D}', 'd@example.com');
insert into public.profiles values ('${U}', 'Europe/London', 520, false, null, null), ('${D}', 'Europe/London', 520, false, null, null);
`);
for (const f of ['20261016120000_stash_pet.sql', '20261016140000_stash_pet_habits.sql', '20261016150000_stash_pet_founder.sql',
  '20261017120000_stash_pet_workout_progress.sql', '20261017150000_stash_bot_soul.sql',
  '20261019120000_stash_pet_pro_perks.sql', '20261019130000_stash_pet_invite_unlock.sql',
  '20261019160000_stash_pet_goals.sql', '20261019160000_stash_pet_goals.sql']) { // twice: re-running is harmless
  await db.exec(fs.readFileSync(dir + f, 'utf8'));
}

const as = async (u) => db.query(`update auth.cfg set uid = $1`, [u]);
const q1 = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const goals = async (claim) => (await q1(`select public.stash_pet_goals($1) r`, [claim ?? null])).r;
const today = (await q1(`select (now() at time zone 'Europe/London')::date::text d`)).d;
const balance = async (u = U) => (await q1(`select balance, lifetime from public.stash_pets where user_id = $1`, [u]));

// ── the rotation ──
const daily = async (day, stage = 'kid') => (await q1(`select public.stash_pet_daily_goal($1::date, $2) g`, [day, stage])).g;
const week = async (day, stage = 'kid') => (await q1(`select public.stash_pet_week_goals($1::date, $2) g`, [day, stage])).g;
const run = [];
for (let i = 0; i < 10; i++) run.push(await daily(`2026-10-${String(10 + i).padStart(2, '0')}`));
ok(new Set(run.slice(0, 5)).size === 5, `five different goals in five days (${run.slice(0, 5).join(', ')})`);
ok(run.every((g, i) => i === 0 || g !== run[i - 1]), 'never the same goal two days running');
ok(run.filter((g) => g === 'log').length === 2, 'logging a purchase is the goal on only 2 days in 10');
ok(await daily('2026-01-05') === 'pat' && await daily('2026-01-01') === 'log' && await daily('2025-12-31') === 'pat', 'days before the start date keep the same order');
ok(!(await Promise.all(Array.from({ length: 5 }, (_, i) => daily(`2026-10-${10 + i}`, 'baby')))).includes('gym'), 'a Baby never gets the gym (no arms): pat instead');
const w1 = await week('2026-10-12'), w2 = await week('2026-10-19'), w3 = await week('2026-10-26');
ok([w1, w2, w3].every((w) => w.length === 2 && w[0] === 'daily4'), 'every week: finish 4 daily goals, plus one more');
ok(new Set([w1[1], w2[1], w3[1]]).size === 3, `the second weekly goal changes each week (${w1[1]}, ${w2[1]}, ${w3[1]})`);
ok(!(await Promise.all(['2026-10-12', '2026-10-19', '2026-10-26'].map((d) => week(d, 'baby')))).flat().includes('gym3'), 'a Baby never gets gym3');

// ── no client access to the claims table ──
let denied = false;
try { await db.exec(`set role authenticated; select * from public.stash_pet_goal_claims;`); } catch { denied = true; } finally { await db.exec('reset role'); }
ok(denied, 'clients cannot read or write stash_pet_goal_claims');

// ── a real day ──
await as(U);
let r = await goals();
ok(r.ok === false && r.error === 'no_pet', 'no pet yet: no goals');
await q1(`select public.stash_pet_sync()`);
await db.exec(`update public.stash_pets set lifetime = 400, balance = 400 where user_id = '${U}'`); // a Kid
r = await goals();
const g = r.today.goal;
ok(r.ok === true && r.today.day === today && r.today.points === 15 && r.today.done === false && r.earned === 0, `today's goal (${g}) is open and pays nothing yet`);
ok(r.week.goals.length === 2 && r.week.goals.every((x) => x.progress === 0 && !x.done), 'weekly goals start at 0');

// a claim for a goal that isn't today's does nothing
const other = ['pat', 'dress'].find((x) => x !== g);
r = await goals(other);
ok(r.today.done === false && r.earned === 0, `claiming "${other}" on a "${g}" day pays nothing`);
r = await goals('nonsense');
ok(r.today.done === false && r.earned === 0, 'a made-up claim pays nothing');

// do today's goal
async function satisfy(goal, day = today) {
  if (goal === 'log') await db.query(`insert into public.transactions (user_id, amount, type, created_at, recorded_at) values ($1, 4.5, 'expense', ($2::date + time '12:00') at time zone 'Europe/London', ($2::date + time '12:00') at time zone 'Europe/London')`, [U, day]);
  else if (goal === 'goal') await db.query(`insert into public.goal_contributions (contributor_id, amount, created_at) values ($1, 10, ($2::date + time '12:00') at time zone 'Europe/London')`, [U, day]);
  else if (goal === 'gym') await db.query(`insert into public.stash_pet_ledger (user_id, delta, reason, ref) values ($1, -25, 'gym', $2) on conflict do nothing`, [U, day]);
  else return goals(goal);
  return goals();
}
const before = await balance();
r = await satisfy(g);
ok(r.today.done === true && r.earned === 15 && r.events.some((e) => e.reason === 'daily_goal' && e.points === 15 && e.goal === g), `doing "${g}" pays +15`);
const after = await balance();
ok(after.balance === before.balance + 15 && after.lifetime === before.lifetime + 15, 'the +15 goes to the balance and to growth');
r = await goals(g === 'pat' || g === 'dress' ? g : undefined);
ok(r.today.done === true && r.earned === 0 && (await balance()).balance === after.balance, 'asking again pays nothing more');
ok((await q1(`select count(*)::int n from public.stash_pet_ledger where user_id = $1 and reason = 'daily_goal'`, [U])).n === 1, 'one daily_goal row for today');

// ── this week ──
const ws = r.week.start;
ok(new Date(ws + 'T00:00:00Z').getUTCDay() === 1 && ws <= today, 'the week starts on a Monday, on or before today');
// three more daily goals earlier this week (or, early in the week, pretend: rows dated this week)
for (let i = 1; i <= 3; i++) await db.query(`insert into public.stash_pet_ledger (user_id, delta, reason, ref, created_at) values ($1, 15, 'daily_goal', 'x${i}', now())`, [U]);
r = await goals();
ok(r.week.goals.find((x) => x.goal === 'daily4').progress === 1, 'daily4 counts only real days (refs that are dates)');
await db.exec(`delete from public.stash_pet_ledger where user_id = '${U}' and ref like 'x%'`);
const days = [];
for (let i = 0; i < 7; i++) { const d = new Date(ws + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + i); const s = d.toISOString().slice(0, 10); if (s !== today) days.push(s); }
const pastWeek = days.filter((d) => d < today);
// put the other three on any other days of this week (future days only count as rows; the function reads up to today)
for (const d of days.slice(0, 3)) await db.query(`insert into public.stash_pet_ledger (user_id, delta, reason, ref) values ($1, 15, 'daily_goal', $2)`, [U, d]);
const b2 = await balance();
r = await goals();
const d4 = r.week.goals.find((x) => x.goal === 'daily4');
const counted = 1 + days.slice(0, 3).filter((d) => d <= today).length;
ok(d4.progress === Math.min(4, counted) && d4.done === (counted >= 4), `daily4 shows ${Math.min(4, counted)}/4`);
if (counted >= 4) {
  ok(r.events.some((e) => e.reason === 'weekly_goal' && e.goal === 'daily4' && e.points === 40) && (await balance()).balance === b2.balance + 40, 'finishing 4 daily goals pays +40');
  r = await goals();
  ok(!r.events.length && r.week.goals.find((x) => x.goal === 'daily4').done, 'and only once');
} else console.log('skip ', 'daily4 payout (too early in the week to have 4 past days; goal1/log3/gym3 cover the same payout path)');
const wEnd = (await q1(`select ($1::date + 6)::text d`, [ws])).d;
ok((await q1(`select public.stash_pet_goal_progress($1, 'daily4', $2::date, $3::date, 'Europe/London') n`, [U, ws, wEnd])).n === 4, 'over the whole week, the four daily goals add up to 4');
const second = r.week.goals[1];
for (const d of [today, ...pastWeek].slice(0, 3)) await satisfy(second.goal.replace(/\d$/, ''), d);
r = await goals();
const s2 = r.week.goals[1];
const need = second.goal === 'goal1' ? 1 : 3;
const can = Math.min(need, 1 + pastWeek.length);
ok(s2.progress === can && s2.target === need, `${second.goal} shows ${can}/${need}`);
if (can >= need) ok((await q1(`select count(*)::int n from public.stash_pet_ledger where user_id = $1 and reason = 'weekly_goal' and ref = $2`, [U, `${ws}:${second.goal}`])).n === 1, `${second.goal} paid once, ref = week:goal`);

// ── after a reboot, the old bot's daily goals don't count ──
await db.exec(`insert into public.stash_pet_ledger (user_id, delta, reason, ref, created_at) values ('${U}', -1, 'reboot', 'r1', now() + interval '1 second')`);
await db.exec(`update public.stash_pet_ledger set created_at = now() - interval '1 minute' where user_id = '${U}' and reason = 'daily_goal'`);
r = await goals();
ok(r.week.goals.find((x) => x.goal === 'daily4').progress === 0, 'daily goals from before a reboot no longer count toward daily4');

// ── shut down: nothing ──
await as(D);
await q1(`select public.stash_pet_sync()`);
await db.exec(`update public.stash_pets set died_at = now() where user_id = '${D}'`);
r = await goals('pat');
ok(r.ok === false && r.error === 'shut_down', 'a shut-down bot has no goals and earns nothing');
ok((await q1(`select count(*)::int n from public.stash_pet_goal_claims where user_id = $1`, [D])).n === 0, 'and its claims are not kept');

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
