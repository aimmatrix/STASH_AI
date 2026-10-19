// Smoke test for supabase/migrations/20261019120000_stash_pet_pro_perks.sql and
// 20261019130000_stash_pet_invite_unlock.sql on PGlite, on top of
// every earlier Stash pet migration. No network, no prod. Run:
//   PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/stash-pet-pro-perks-smoke.mjs
// Pro wears the Pro pieces free and gets +5 once a day; nobody else can wear or buy them.
// Bringing in a friend (a referral_redemptions row) unlocks the Propeller cap, for anyone.
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
import fs from 'node:fs';
const dir = new URL('../../supabase/migrations/', import.meta.url).pathname;

const db = new PGlite();
const P = '11111111-1111-1111-1111-111111111111'; // Pro
const F = '22222222-2222-2222-2222-222222222222'; // free
const L = '33333333-3333-3333-3333-333333333333'; // Pro that ran out yesterday
const R = '44444444-4444-4444-4444-444444444444'; // brought a friend in before the migration
const N = '55555555-5555-5555-5555-555555555555'; // the friend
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
insert into auth.users values ('${P}', 'pro@example.com'), ('${F}', 'free@example.com'), ('${L}', 'lapsed@example.com'), ('${R}', 'r@example.com'), ('${N}', 'n@example.com');
insert into public.referral_redemptions (referee_id, referrer_id, referee_reward_days) values ('${N}', '${R}', 14);
insert into public.profiles values
  ('${P}', 'Europe/London', 520, true, 'active', now() + interval '20 days'),
  ('${F}', 'Europe/London', 520, false, null, null),
  ('${L}', 'Europe/London', 520, true, 'active', now() - interval '1 day');
`);
for (const f of ['20261016120000_stash_pet.sql', '20261016140000_stash_pet_habits.sql', '20261016150000_stash_pet_founder.sql',
  '20261017120000_stash_pet_workout_progress.sql', '20261017150000_stash_bot_soul.sql',
  '20261019120000_stash_pet_pro_perks.sql', '20261019120000_stash_pet_pro_perks.sql', // twice: re-running is harmless
  '20261019130000_stash_pet_invite_unlock.sql', '20261019130000_stash_pet_invite_unlock.sql']) {
  await db.exec(fs.readFileSync(dir + f, 'utf8'));
}

const as = async (u) => db.query(`update auth.cfg set uid = $1`, [u]);
const q1 = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const PRO = ['hat:halo', 'hat:wizard', 'hat:viking', 'hat:cowboy', 'glasses:aviators', 'shell:holo',
  'top:galaxy', 'top:tracksuit', 'neck:icechain', 'hand:trophy', 'back:goldpack', 'bag:designer', 'watch:goldwatch'];
const BODY = PRO.filter((k) => !/^(hat|glasses|shell):/.test(k));
const PRO_LOOK = { shell: 'holo', led: 'green', face: 'dots', wear: { hat: 'wizard', glasses: 'aviators' } };

const cat = (await db.query(`select item_key, price, min_stage, pro_only, active from public.stash_pet_catalog where pro_only order by 1`)).rows;
ok(cat.length === 13 && cat.every((r) => PRO.includes(r.item_key) && r.price === 0 && r.active && r.min_stage === (BODY.includes(r.item_key) ? 'kid' : 'baby')), '13 Pro rows, one or more per slot: free, active; Baby for hats/glasses/shell, Kid for the body');
ok((await q1(`select count(*)::int n from public.stash_pet_catalog where not pro_only and item_key = any($1)`, [PRO])).n === 0, 'no Pro piece is an ordinary row');

// Pro: a brand-new Baby wears the Pro pieces at once
await as(P);
let s = (await q1(`select public.stash_pet_sync() s`)).s;
ok(s.stage === 'baby' && s.balance === 100, 'Pro starts as a Baby with the welcome 100');
let r = (await q1(`select public.stash_pet_set_look($1::jsonb) r`, [JSON.stringify(PRO_LOOK)])).r;
ok(r.ok === true && r.look.shell === 'holo' && r.look.wear.hat === 'wizard' && r.look.wear.glasses === 'aviators', 'Pro Baby wears the Holo shell, wizard hat and aviators');
r = (await q1(`select public.stash_pet_buy('hat:halo') r`)).r;
ok(r.ok === true && r.price === 0, 'Pro can "buy" a Pro piece for nothing');
ok((await q1(`select balance from public.stash_pets where user_id = $1`, [P])).balance === 100, 'no points taken');

// Pro: +5 once a day
r = (await q1(`select public.stash_pet_pro_daily() r`)).r;
ok(r.ok === true && r.claimed === true && r.points === 5 && r.pro_today === true && r.balance === 105 && r.lifetime === 105, 'first open today pays +5 (balance and growth)');
r = (await q1(`select public.stash_pet_pro_daily() r`)).r;
ok(r.ok === true && r.claimed === false && r.points === 0 && r.balance === 105, 'second open today pays nothing');
ok((await q1(`select count(*)::int n from public.stash_pet_ledger where user_id = $1 and reason = 'pro_daily'`, [P])).n === 1, 'one ledger row for today');
await db.exec(`update public.stash_pet_ledger set ref = (current_date - 1)::text where user_id = '${P}' and reason = 'pro_daily'`);
r = (await q1(`select public.stash_pet_pro_daily() r`)).r;
ok(r.claimed === true && r.balance === 110, 'a new day pays again');
const FULL = { shell: 'holo', led: 'green', face: 'dots', wear: { hat: 'halo', glasses: 'aviators', top: 'galaxy', neck: 'icechain', hand: 'trophy', back: 'goldpack', bag: 'designer', watch: 'goldwatch' } };
await db.exec(`update public.stash_pets set lifetime = 400 where user_id = '${P}'`); // a Kid
r = (await q1(`select public.stash_pet_set_look($1::jsonb) r`, [JSON.stringify(FULL)])).r;
ok(r.ok === true && Object.keys(r.look.wear).length === 8, 'a Pro Kid wears a Pro piece in every slot at once');
r = (await q1(`select public.stash_pet_buy('top:galaxy') r`)).r;
ok(r.ok === true && r.price === 0, 'Pro body pieces cost nothing too');

// Free: can't wear, buy, or collect
await as(F);
await q1(`select public.stash_pet_sync()`);
await db.exec(`update public.stash_pets set balance = 5000, lifetime = 5000 where user_id = '${F}'`);
r = (await q1(`select public.stash_pet_set_look($1::jsonb) r`, [JSON.stringify(PRO_LOOK)])).r;
ok(r.ok === false && r.error === 'not_owned', 'free user cannot wear Pro pieces');
r = (await q1(`select public.stash_pet_set_look($1::jsonb) r`, [JSON.stringify({ shell: 'mint', led: 'green', face: 'dots', wear: { hat: 'bow' } })])).r;
ok(r.ok === false && r.error === 'not_owned', 'free user still cannot wear an unbought paid hat');
for (const k of PRO) {
  r = (await q1(`select public.stash_pet_buy($1) r`, [k])).r;
  ok(r.ok === false && r.error === 'pro_required', `free user cannot buy ${k}`);
}
r = (await q1(`select public.stash_pet_pro_daily() r`)).r;
ok(r.ok === false && r.error === 'pro_required', 'free user gets no daily +5');
ok((await q1(`select balance from public.stash_pets where user_id = $1`, [F])).balance === 5000, 'free balance untouched');

// Lapsed Pro: same as free
await as(L);
await q1(`select public.stash_pet_sync()`);
r = (await q1(`select public.stash_pet_set_look($1::jsonb) r`, [JSON.stringify(PRO_LOOK)])).r;
ok(r.ok === false, 'expired Pro cannot wear Pro pieces');
r = (await q1(`select public.stash_pet_pro_daily() r`)).r;
ok(r.ok === false && r.error === 'pro_required', 'expired Pro gets no daily +5');

// A shut-down bot earns nothing; no pet yet is reported
await as(P);
await db.exec(`update public.stash_pets set died_at = now() where user_id = '${P}'`);
await db.exec(`delete from public.stash_pet_ledger where user_id = '${P}' and reason = 'pro_daily'`); // today would pay, if it were alive
r = (await q1(`select public.stash_pet_pro_daily() r`)).r;
ok(r.ok === false && r.error === 'shut_down', 'a dead bot gets no +5');
await db.exec(`delete from public.stash_pet_ledger where user_id = '${P}'; delete from public.stash_pets where user_id = '${P}'`);
r = (await q1(`select public.stash_pet_pro_daily() r`)).r;
ok(r.ok === false && r.error === 'no_pet', 'no pet yet: no_pet');

// The invite reward: the Propeller cap
const owns = async (u, k) => (await q1(`select count(*)::int n from public.stash_pet_items where user_id = $1 and item_key = $2`, [u, k])).n === 1;
ok((await q1(`select active, price from public.stash_pet_catalog where item_key = 'hat:propeller'`)).active === false, 'the cap is an inactive row: never sold');
ok(await owns(R, 'hat:propeller'), 'someone who already brought a friend in has it (backfill)');
ok(!(await owns(F, 'hat:propeller')), 'nobody else has it yet');
await as(F);
r = (await q1(`select public.stash_pet_buy('hat:propeller') r`)).r;
ok(r.ok === false && r.error === 'unknown_item', 'it cannot be bought, even with 5000 points');
r = (await q1(`select public.stash_pet_set_look($1::jsonb) r`, [JSON.stringify({ shell: 'mint', led: 'green', face: 'dots', wear: { hat: 'propeller' } })])).r;
ok(r.ok === false && r.error === 'not_owned', 'it cannot be worn before a friend joins');
await db.exec(`insert into auth.users values ('66666666-6666-6666-6666-666666666666', 'friend2@example.com');
  insert into public.referral_redemptions (referee_id, referrer_id, referee_reward_days) values ('66666666-6666-6666-6666-666666666666', '${F}', 14);`);
ok(await owns(F, 'hat:propeller'), 'a friend signing up with the code unlocks it (free user)');
r = (await q1(`select public.stash_pet_set_look($1::jsonb) r`, [JSON.stringify({ shell: 'mint', led: 'green', face: 'dots', wear: { hat: 'propeller' } })])).r;
ok(r.ok === true && r.look.wear.hat === 'propeller', 'and then it can be worn');
await db.exec(`insert into auth.users values ('77777777-7777-7777-7777-777777777777', 'friend3@example.com');
  insert into public.referral_redemptions (referee_id, referrer_id, referee_reward_days) values ('77777777-7777-7777-7777-777777777777', '${F}', 7);`);
ok((await q1(`select count(*)::int n from public.stash_pet_items where user_id = $1 and item_key = 'hat:propeller'`, [F])).n === 1, 'a second friend changes nothing (one cap)');
let threw = false;
try { await db.exec(`insert into public.referral_redemptions (referee_id, referrer_id, referee_reward_days) values ('88888888-8888-8888-8888-888888888888', '99999999-9999-9999-9999-999999999999', 14)`); } catch { threw = true; }
ok(!threw && (await q1(`select count(*)::int n from public.referral_redemptions where referrer_id = '99999999-9999-9999-9999-999999999999'`)).n === 1, 'a referrer with no account never blocks the referral');
await db.exec(`update public.stash_pets set died_at = now() where user_id = '${F}'`);
await q1(`select public.stash_pet_reboot()`);
ok(await owns(F, 'hat:propeller'), 'starting a new Stash Bot keeps the cap');

// grants: clients call the three functions, never the Pro test
const g = (await db.query(`select p.proname, has_function_privilege('authenticated', p.oid, 'execute') a, has_function_privilege('anon', p.oid, 'execute') n
  from pg_proc p where p.proname in ('stash_pet_pro_daily', 'stash_pet_is_pro', 'stash_pet_buy', 'stash_pet_set_look') order by 1`)).rows;
const byName = Object.fromEntries(g.map((x) => [x.proname, x]));
ok(byName.stash_pet_pro_daily.a && !byName.stash_pet_pro_daily.n, 'pro_daily: signed-in users only');
ok(!byName.stash_pet_is_pro.a && !byName.stash_pet_is_pro.n, 'is_pro: not callable by clients');
ok(byName.stash_pet_buy.a && byName.stash_pet_set_look.a, 'buy and set_look still callable');

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
