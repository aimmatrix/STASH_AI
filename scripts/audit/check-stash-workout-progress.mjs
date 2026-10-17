// Local-only SQL regression. Pass the absolute path to an installed @electric-sql/pglite module.
// No credentials, remote database or user data are used.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const user = '00000000-0000-4000-8000-000000000001';
await db.exec(`
create role anon; create role authenticated; create schema auth;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.user', true),'')::uuid$$;
select set_config('test.user', '${user}', false);
create table stash_pets(user_id uuid primary key, balance int, lifetime int, died_at timestamptz, updated_at timestamptz);
create table stash_pet_ledger(user_id uuid, delta int, reason text, ref text, unique(user_id,reason,ref));
create table transactions(user_id uuid, amount numeric, merchant text, description text, exclude_from_budget bool, created_at timestamptz, category text, type text, is_sample bool);
create table goal_contributions(contributor_id uuid, amount numeric, created_at timestamptz);
create table profiles(id uuid, monthly_budget numeric);
create function stash_pet_tz(uuid) returns text language sql as $$select 'UTC'::text$$;
create function stash_pet_stage(int) returns text language sql as $$select case when $1 < 300 then 'baby' else 'teen' end$$;
create function stash_pet_spend_kind(text,text,text,numeric) returns text language sql as $$select null::text$$;
create function stash_pet_state(uuid) returns jsonb language plpgsql as $$begin return jsonb_build_object('balance',(select balance from stash_pets where user_id=$1),'habits',stash_pet_habits($1));end$$;
insert into stash_pets values('${user}',100,1200,null,now());
`);
await db.exec(readFileSync(new URL('../../supabase/migrations/20261017120000_stash_pet_workout_progress.sql', import.meta.url), 'utf8'));
let key = 0;
const nextId = () => `00000000-0000-4000-8000-${String(++key).padStart(12, '0')}`;
const call = async (id = nextId()) => (await db.query('select stash_pet_workout($1) as r',[id])).rows[0].r;
const fitness = async () => (await db.query('select stash_pet_fitness($1) as r',[user])).rows[0].r;
const request = nextId();
let first = await call(request);
assert.equal(first.ok, true); assert.equal(first.price,25); assert.equal(first.balance,75);
assert.equal(first.habits.gym_effort,4);
assert.equal((await call(request)).balance,75); // replay cannot charge or count twice
assert.equal((await call()).error,'rest');
for(let i=0;i<8;i++) { await db.exec("update stash_pet_workouts set created_at=now()-interval '10 seconds'"); const r = await call(); assert.equal(r.ok,true); assert.equal(r.price,0); }
assert.equal((await fitness()).gym_effort,12);
assert.equal((await fitness()).gym_sessions_today,9);
assert.equal((await call()).error,'daily_limit');
await db.exec('truncate stash_pet_workouts,stash_pet_ledger');
await db.exec(`insert into stash_pet_ledger values('${user}',-25,'gym',(current_date-2)::text),('${user}',-25,'gym',(current_date-1)::text),('${user}',-25,'gym',current_date::text)`);
assert.equal((await fitness()).gym_effort,16); assert.equal((await fitness()).gym_streak,3);
await db.exec(`delete from stash_pet_ledger where ref=(current_date-1)::text`);
assert.equal((await fitness()).gym_effort,8); assert.equal((await fitness()).gym_streak,1);
await db.exec(`update stash_pet_ledger set ref=(current_date-15)::text where ref=(current_date-2)::text`);
assert.equal((await fitness()).gym_effort,4);
await db.exec(`truncate stash_pet_ledger; update stash_pets set balance=10`);
assert.equal((await call()).error,'not_enough_points');
assert.equal((await fitness()).gym_sessions_today,0);
await db.exec('update stash_pets set lifetime=100,balance=100');
assert.equal((await call()).error,'too_young');
await db.exec('update stash_pets set lifetime=1200,died_at=now()');
assert.equal((await call()).error,'shut_down');
await db.exec("select set_config('test.user','',false)");
await assert.rejects(call(),/not signed in/);
// Ordinary clients cannot bypass the RPC to add progress or inspect somebody else's fitness.
await db.exec('set role authenticated');
await assert.rejects(db.exec('insert into stash_pet_workouts values(null,null,current_date,true,now())'),/permission denied/);
await assert.rejects(db.query('select stash_pet_fitness($1)',[user]),/permission denied/);
await db.close();
console.log('PASS: migration executes; cost, replay, cooldown, limits, streaks, expiry, eligibility and permissions verified.');
