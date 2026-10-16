// Smoke test for supabase/migrations/20261016150000_stash_pet_founder.sql (on top of stash_pet) on PGlite.
// The founder's set: only the founder owns it and can wear it; nobody can buy it or wear it unowned.
// Run: PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/stash-pet-founder-smoke.mjs
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
import fs from 'node:fs';
const dir = new URL('../../supabase/migrations/', import.meta.url).pathname;

const db = new PGlite();
const F = '11111111-1111-1111-1111-111111111111'; // the founder
const V = '22222222-2222-2222-2222-222222222222'; // anyone else
let failures = 0;
const ok = (c, m) => { if (!c) { failures++; console.log('FAIL', m); } else console.log('ok  ', m); };

await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key, email text);
create table auth.cfg (uid uuid);
insert into auth.cfg values (null);
create function auth.uid() returns uuid language sql stable as $$ select uid from auth.cfg $$;
create table public.profiles (id uuid primary key, timezone text, monthly_budget numeric);
create table public.transactions (id serial, user_id uuid, amount numeric, type text, created_at timestamptz, recorded_at timestamptz, is_sample boolean, exclude_from_budget boolean);
create table public.goal_contributions (id serial, contributor_id uuid, amount numeric, created_at timestamptz);
insert into auth.users values ('${F}', 'Muhammad.U@astraai.co.uk'), ('${V}', 'someone@example.com');
insert into public.profiles values ('${F}', 'Europe/London', 520), ('${V}', 'Europe/London', 520);
`);
await db.exec(fs.readFileSync(dir + '20261016120000_stash_pet.sql', 'utf8'));
await db.exec(fs.readFileSync(dir + '20261016150000_stash_pet_founder.sql', 'utf8'));
await db.exec(fs.readFileSync(dir + '20261016150000_stash_pet_founder.sql', 'utf8')); // re-running is harmless

const as = async (u) => db.query(`update auth.cfg set uid = $1`, [u]);
const q1 = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const KEYS = ['top:founderjacket', 'hat:foundercap', 'glasses:foundershades', 'face:matrix'];
const FOUNDER_LOOK = { shell: 'cloud', led: 'green', face: 'matrix', wear: { top: 'founderjacket', hat: 'foundercap', glasses: 'foundershades' } };

const rows = (await db.query(`select item_key, price, active from public.stash_pet_catalog where item_key = any($1) order by 1`, [KEYS])).rows;
ok(rows.length === 4 && rows.every((r) => r.active === false && r.price === 100000), 'four founder rows: inactive, priced out of reach');
const granted = (await db.query(`select user_id, item_key, price_paid from public.stash_pet_items where item_key = any($1)`, [KEYS])).rows;
ok(granted.length === 4 && granted.every((r) => r.user_id === F && r.price_paid === 0), 'granted to the founder only (email matched case-insensitively), once, for nothing');
ok((await q1(`select count(*)::int n from public.stash_pet_ledger`)).n === 0, 'no ledger rows: nothing was spent');

// the founder
await as(F);
let s = (await q1(`select public.stash_pet_sync() s`)).s;
ok(KEYS.every((k) => s.owned.includes(k)), 'the founder sees all four as owned');
let r = (await q1(`select public.stash_pet_set_look($1::jsonb) r`, [JSON.stringify(FOUNDER_LOOK)])).r;
ok(r.ok === true && r.look.wear.top === 'founderjacket' && r.look.wear.hat === 'foundercap' && r.look.wear.glasses === 'foundershades' && r.look.face === 'matrix', 'the founder can wear the set and the face');

// everyone else
await as(V);
s = (await q1(`select public.stash_pet_sync() s`)).s;
ok(!KEYS.some((k) => s.owned.includes(k)), 'nobody else owns it');
await db.exec(`update public.stash_pets set balance = 200000, lifetime = 5000 where user_id = '${V}'`);
for (const k of KEYS) {
  r = (await q1(`select public.stash_pet_buy($1) r`, [k])).r;
  ok(r.ok === false && r.error === 'unknown_item', `cannot buy ${k}, even with the points`);
}
r = (await q1(`select public.stash_pet_set_look($1::jsonb) r`, [JSON.stringify(FOUNDER_LOOK)])).r;
ok(r.ok === false && r.error === 'not_owned', 'cannot wear it unowned');
const bal = (await q1(`select balance from public.stash_pets where user_id = $1`, [V])).balance;
ok(bal === 200000, 'no points taken');

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
