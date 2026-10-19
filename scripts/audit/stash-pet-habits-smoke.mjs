// Smoke test for supabase/migrations/20261016140000_stash_pet_habits.sql (on top of stash_pet) on PGlite.
// No network, no prod. Run:
//   PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/stash-pet-habits-smoke.mjs
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
import fs from 'node:fs';
const dir = new URL('../../supabase/migrations/', import.meta.url).pathname;

const db = new PGlite();
const U = '11111111-1111-1111-1111-111111111111';
const B = '33333333-3333-3333-3333-333333333333';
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
create table public.transactions (id serial, user_id uuid, amount numeric, type text, category text, merchant text, description text,
  created_at timestamptz, recorded_at timestamptz, is_sample boolean, exclude_from_budget boolean);
create table public.goal_contributions (id serial, contributor_id uuid, amount numeric, created_at timestamptz);
insert into auth.users values ('${U}'), ('${B}');
insert into public.profiles values ('${U}', 'Europe/London', 520), ('${B}', 'Europe/London', 520);
`);
await db.exec(fs.readFileSync(dir + '20261016120000_stash_pet.sql', 'utf8'));
await db.exec(fs.readFileSync(dir + '20261016140000_stash_pet_habits.sql', 'utf8'));

const as = async (u) => db.query(`update auth.cfg set uid = $1`, [u]);
const q1 = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const kind = async (c, m, d, a) => (await q1(`select public.stash_pet_spend_kind($1, $2, $3, $4) k`, [c, m, d, a])).k;

// 1. the classifier (cases mirrored in __tests__/stashPetHabits.test.ts)
ok(await kind('Food', 'Deliveroo', null, 24) === 'meal_out', 'Deliveroo is a meal out');
ok(await kind('Other', "McDonald's", null, 7) === 'meal_out', 'McDonald’s in Other is still a meal out');
ok(await kind('Food', 'Tesco', null, 12) === 'groceries', 'Tesco is groceries');
ok(await kind('Food', null, 'lunch', 9) === 'meal_out', 'small unnamed Food is a meal out');
ok(await kind('Food', null, null, 64) === 'groceries', 'a big unnamed Food spend is a shop');
ok(await kind('Food', 'Costa', null, 3.4) === 'coffee', 'Costa under 10 is a coffee');
ok(await kind('Food', 'Pret', 'coffee', 3.1) === 'coffee', 'a Pret coffee is a coffee');
ok(await kind('Shopping', 'ASOS', null, 40) === 'shopping', 'Shopping');
ok(await kind('Subscriptions', 'Netflix', null, 11) === 'subscription', 'Subscriptions');
ok(await kind('Bills', 'EDF', null, 80) === null, 'bills are not a habit');

// 2. habits counts in the state
await as(U);
let s = (await q1(`select public.stash_pet_sync() s`)).s;
ok(s.habits && s.habits.meals_out === 0 && s.habits.gym_today === false, 'a new pet has no habits');
const add = (cat, m, a, daysAgo = 0) => db.exec(`insert into public.transactions (user_id, amount, type, category, merchant, created_at, recorded_at)
  values ('${U}', ${a}, 'expense', ${cat ? `'${cat}'` : 'null'}, ${m ? `'${m}'` : 'null'}, now() - interval '${daysAgo} days', now() - interval '${daysAgo} days')`);
for (let i = 0; i < 6; i++) await add('Food', 'Deliveroo', 22, i);
await add('Food', 'Uber Eats', 18, 20);           // too old to count
await add('Food', 'Tesco', 45, 1);
for (let i = 0; i < 3; i++) await add('Food', 'Costa', 3.5, i);
await add('Subscriptions', 'Netflix', 11, 3); await add('Subscriptions', 'Netflix', 11, 33); await add('Subscriptions', 'Spotify', 10, 5);
await db.exec(`insert into public.transactions (user_id, amount, type, category, merchant, created_at, recorded_at, is_sample) values ('${U}', 30, 'expense', 'Food', 'KFC', now(), now(), true)`);
await db.exec(`insert into public.goal_contributions (contributor_id, amount, created_at) values ('${U}', 20, now()), ('${U}', 10, now()), ('${U}', 5, now() - interval '2 days')`);
s = (await q1(`select public.stash_pet_sync() s`)).s;
const h = s.habits;
ok(h.meals_out === 6, `6 meals out in 14 days (got ${h.meals_out})`);
ok(h.coffees === 3, `3 coffees (got ${h.coffees})`);
ok(h.subs === 2, `2 distinct subscriptions (got ${h.subs})`);
ok(h.saves === 2, `goal deposits on 2 days (got ${h.saves})`);
ok(h.week_budget === 120, `weekly budget 520*12/52 = 120 (got ${h.week_budget})`);
ok(h.week_days >= 1 && h.week_days <= 7, 'week_days is 1-7');

// 3. the gym: 25 points, once a day
let g = (await q1(`select public.stash_pet_gym() g`)).g;
ok(g.ok === false && g.error === 'too_young', 'a Baby cannot go to the gym');
await db.exec(`update public.stash_pets set lifetime = 400, balance = 40 where user_id = '${U}'`);
g = (await q1(`select public.stash_pet_gym() g`)).g;
ok(g.ok === true && g.balance === 15 && g.habits.gym_today === true && g.habits.gym_week === 1, 'gym: -25, counted this week');
g = (await q1(`select public.stash_pet_gym() g`)).g;
ok(g.ok === false && g.error === 'already_today' && g.balance === 15, 'only once a day, no second charge');
await as(B);
await q1(`select public.stash_pet_sync() s`);
await db.exec(`update public.stash_pets set lifetime = 400, balance = 10 where user_id = '${B}'`);
g = (await q1(`select public.stash_pet_gym() g`)).g;
ok(g.ok === false && g.error === 'not_enough_points' && g.short_by === 15, 'cannot afford the gym');
await db.exec(`update public.stash_pets set balance = 100, died_at = now() where user_id = '${B}'`);
g = (await q1(`select public.stash_pet_gym() g`)).g;
ok(g.ok === false && g.error === 'shut_down', 'no gym while shut down');
ok((await q1(`select count(*)::int n from public.stash_pet_ledger where reason = 'gym'`)).n === 1, 'exactly one gym ledger row');

// 4. clients still cannot write, and cannot read someone else's habits
const grants = (await db.query(`select has_function_privilege('authenticated', 'public.stash_pet_habits(uuid)', 'execute') h,
  has_function_privilege('authenticated', 'public.stash_pet_gym()', 'execute') g,
  has_function_privilege('anon', 'public.stash_pet_gym()', 'execute') a`)).rows[0];
ok(grants.h === false, 'clients cannot call stash_pet_habits(uuid) for any user');
ok(grants.g === true && grants.a === false, 'signed-in users can use the gym, anon cannot');

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
