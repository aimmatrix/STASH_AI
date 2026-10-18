// Smoke test for supabase/migrations/20261017150000_stash_bot_soul.sql on PGlite, on top of
// every earlier Stash pet migration. No network, no prod. Run:
//   PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/stash-bot-soul-smoke.mjs
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
import fs from 'node:fs';
const dir = new URL('../../supabase/migrations/', import.meta.url).pathname;

const db = new PGlite();
const U = '11111111-1111-1111-1111-111111111111';
const V = '22222222-2222-2222-2222-222222222222';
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
create table public.transactions (id serial, user_id uuid, amount numeric, type text, category text, merchant text, description text,
  created_at timestamptz, recorded_at timestamptz, is_sample boolean, exclude_from_budget boolean);
create table public.goal_contributions (id serial, contributor_id uuid, amount numeric, created_at timestamptz);
grant usage on schema auth to authenticated; grant select on auth.cfg to authenticated;
insert into auth.users values ('${U}', 'matrixm.u123@gmail.com'), ('${V}', 'someone@example.com');
insert into public.profiles values ('${U}', 'Europe/London', 520), ('${V}', 'Europe/London', 520);
`);
for (const f of ['20261016120000_stash_pet.sql', '20261016140000_stash_pet_habits.sql', '20261016150000_stash_pet_founder.sql',
  '20261017120000_stash_pet_workout_progress.sql', '20261017150000_stash_bot_soul.sql']) {
  await db.exec(fs.readFileSync(dir + f, 'utf8'));
}

const as = async (u) => db.query(`update auth.cfg set uid = $1`, [u]);
const q1 = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const soul = async () => (await q1(`select public.stash_bot_soul() s`)).s;

// 1. no pet yet: nothing to have a soul
await as(U);
let s = await soul();
ok(s.ok === false && s.error === 'no_pet', 'no pet, no soul');

// 2. the first sync makes the pet; the soul call gives it bot number 1
await q1(`select public.stash_pet_sync()`);
s = await soul();
ok(s.ok === true && s.life && s.life.life_no === 1 && Number(s.life.seed) >= 0 && s.grave === null, 'bot #1 is born with a seed');
const firstSeed = s.life.seed;
s = await soul();
ok(s.life.life_no === 1 && s.life.seed === firstSeed, 'asking again keeps the same bot');

// 3. clients cannot write a soul
let denied = false;
try { await db.exec(`set role authenticated; update public.stash_bot_lives set feelings = '{"love":100}'`); } catch (e) { denied = true; }
await db.exec('reset role');
ok(denied, 'authenticated cannot update stash_bot_lives');
denied = false;
try { await db.exec(`set role authenticated; insert into public.stash_bot_lives (user_id, life_no) values ('${U}', 9)`); } catch (e) { denied = true; }
await db.exec('reset role');
ok(denied, 'authenticated cannot insert a life');

// 4. starting over while alive is refused
let r = (await q1(`select public.stash_pet_reboot() r`)).r;
ok(r.ok === false && r.error === 'not_shut_down', 'cannot start over while alive');

// 5. earn, buy, dress, work out, then die
await db.exec(`update public.stash_pets set balance = 900, lifetime = 900 where user_id = '${U}'`);
r = (await q1(`select public.stash_pet_buy('hat:bow') r`)).r;
ok(r.ok === true, 'bought a bow');
r = (await q1(`select public.stash_pet_buy('top:tee') r`)).r;
ok(r.ok === true, 'bought a tee');
await q1(`select public.stash_pet_set_look('{"shell":"mint","wear":{"hat":"bow","top":"tee"}}'::jsonb)`);
await db.exec(`insert into public.stash_pet_workouts (user_id, request_id, workout_day, extra) values ('${U}', gen_random_uuid(), current_date, false)`);
ok(Number((await q1(`select count(*) c from public.stash_pet_workouts where user_id = '${U}'`)).c) === 1, 'a workout is on record');
const founderBefore = Number((await q1(`select count(*) c from public.stash_pet_items where user_id = '${U}' and item_key like 'top:founder%'`)).c);
ok(founderBefore === 1, 'the founder jacket was granted');
await db.exec(`update public.stash_pets set died_at = now() - interval '1 hour', last_charged_at = now() - interval '8 days' where user_id = '${U}'`);

s = await soul();
ok(s.life === null && s.grave && s.grave.life_no === 1 && s.grave.died_at, 'dead: no living bot, a grave for #1');
ok(s.grave.final_stats && s.grave.final_stats.items === 2 && s.grave.final_stats.lifetime === 900 && s.grave.final_stats.stage === 'kid', 'the grave keeps its final stats (2 bought items, kid)');

// 6. starting over loses everything
r = (await q1(`select public.stash_pet_reboot() r`)).r;
ok(r.ok === true && r.points_lost === 900 - 60 - 60 && r.items_lost === 2, 'start over: all points and both bought items lost');
ok(r.balance === 0 && r.lifetime === 0 && r.stage === 'baby' && r.dead === false, 'back to a baby with nothing');
ok(Object.keys(r.look).length === 0 || (r.look.wear && Object.keys(r.look.wear).length === 0 && !r.look.shell), 'the look is reset');
const owned = (await db.query(`select item_key from public.stash_pet_items where user_id = '${U}' order by 1`)).rows.map((x) => x.item_key);
ok(!owned.includes('hat:bow') && !owned.includes('top:tee') && owned.includes('top:founderjacket'), 'bought items gone; granted founder pieces stay');
const workouts = Number((await q1(`select count(*) c from public.stash_pet_workouts where user_id = '${U}'`)).c);
ok(workouts === 0, 'workout progress gone');

s = await soul();
ok(s.life && s.life.life_no === 2 && s.grave === null, 'a brand-new bot #2');
ok(Array.isArray(s.life.memories) && s.life.memories.length === 0 && Object.keys(s.life.feelings).length === 0, 'bot #2 has no memories or feelings');
const graves = (await db.query(`select life_no, died_at is not null dead from public.stash_bot_lives where user_id = '${U}' order by life_no`)).rows;
ok(graves.length === 2 && graves[0].dead && !graves[1].dead, 'bot #1 stays buried');

// 7. a pet that died before this migration still gets a bot to bury
await as(V);
await q1(`select public.stash_pet_sync()`);
await db.exec(`delete from public.stash_bot_lives where user_id = '${V}'; update public.stash_pets set died_at = now() where user_id = '${V}'`);
s = await soul();
ok(s.grave && s.grave.life_no === 1 && s.life === null, 'an old dead pet gets a grave');

// 8. one user cannot see another's bot
await db.exec(`set role authenticated`);
const seen = (await db.query(`select count(*) c from public.stash_bot_lives`)).rows[0];
await db.exec('reset role');
ok(Number(seen.c) === 1, 'RLS: only your own bots are visible');

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
