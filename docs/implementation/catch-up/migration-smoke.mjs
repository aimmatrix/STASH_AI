// Smoke test for supabase/migrations/20261104120000_catchup_checkins.sql on a real
// Postgres (PGlite, WASM). NOT part of jest and NOT a repo dependency: install
// PGlite into a scratch folder and pass the migration path.
//
//   mkdir /tmp/catchup-pglite && cd /tmp/catchup-pglite && npm init -y && npm i @electric-sql/pglite
//   cp <repo>/docs/implementation/catch-up/migration-smoke.mjs . && node migration-smoke.mjs <repo>/supabase/migrations/20261104120000_catchup_checkins.sql
//
// It stubs Supabase's roles (anon / authenticated / service_role), auth.users and
// auth.uid(), applies the file, then proves RLS, column grants, CHECKs and the
// monotone-state trigger by acting as each role. Last run: 25 passed, 0 failed.
// Touches nothing outside its own in-memory database.
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
import { readFileSync } from 'node:fs';
const sql = readFileSync(process.argv[2], 'utf8');
const db = new PGlite();
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
await db.exec(`
 create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
 grant usage on schema auth to anon, authenticated; grant usage on schema public to anon, authenticated, service_role;
 alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
 insert into auth.users values ('${A}'),('${B}');
`);
await db.exec(sql);
let pass = 0, fail = 0;
const as = async (uid, role = 'authenticated') => { await db.exec(`reset role; select set_config('request.jwt.claim.sub','${uid ?? ''}',false); set role ${role};`); };
const expectOk = async (name, q) => { try { const r = await db.query(q); pass++; console.log('ok  ', name); return r; } catch (e) { fail++; console.log('FAIL', name, '->', e.message); } };
const expectErr = async (name, q, re) => { try { await db.query(q); fail++; console.log('FAIL', name, '-> succeeded but should be refused'); } catch (e) { if (re.test(e.message)) { pass++; console.log('ok  ', name, '(refused:', e.message.slice(0,60)+')'); } else { fail++; console.log('FAIL', name, 'wrong error:', e.message); } } };
const ins = (uid, op, extra = '') => `insert into public.catchup_checkins (user_id, operation_id, kind, local_day, time_zone, captured_at ${extra ? ',' + extra.cols : ''}) values ('${uid}','${op}','expense_save','2026-11-04','Europe/London','2026-11-04T09:00:00Z' ${extra ? ',' + extra.vals : ''}) on conflict (user_id, operation_id) do nothing`;

await as(A);
await expectOk('insert own (ON CONFLICT DO NOTHING, the client shape)', ins(A, 'catchup:smoke-1'));
await expectOk('retry same op id is a silent no-op', ins(A, 'catchup:smoke-1'));
console.log('rows for A:', (await db.query('select count(*)::int c from public.catchup_checkins')).rows[0].c);
await expectOk('insert no_spend with date+scope', `insert into public.catchup_checkins (user_id, operation_id, kind, local_day, time_zone, no_spend_date, scope, captured_at) values ('${A}','catchup:smoke-ns','no_spend','2026-11-04','Europe/London','2026-11-04','{"v":1,"all_tracked":true}','2026-11-04T09:00:00Z') on conflict (user_id, operation_id) do nothing`);
await expectErr('insert for someone else (RLS)', ins(B, 'catchup:smoke-x'), /row-level security/);
await expectErr('no_spend without scope (CHECK)', `insert into public.catchup_checkins (user_id, operation_id, kind, local_day, time_zone, no_spend_date, captured_at) values ('${A}','catchup:smoke-bad','no_spend','2026-11-04','UTC','2026-11-04','2026-11-04T09:00:00Z')`, /no_spend_shape/);
await expectErr('expense kind with scope (CHECK)', `insert into public.catchup_checkins (user_id, operation_id, kind, local_day, time_zone, scope, captured_at) values ('${A}','catchup:smoke-bad2','expense_save','2026-11-04','UTC','{"v":1}','2026-11-04T09:00:00Z')`, /no_spend_shape/);
await expectErr('unknown kind balance_check (CHECK)', `insert into public.catchup_checkins (user_id, operation_id, kind, local_day, time_zone, captured_at) values ('${A}','catchup:smoke-bad3','balance_check','2026-11-04','UTC','2026-11-04T09:00:00Z')`, /check constraint/);
await expectErr('absurd local_day vs captured_at (CHECK)', `insert into public.catchup_checkins (user_id, operation_id, kind, local_day, time_zone, captured_at) values ('${A}','catchup:smoke-bad4','up_to_date','2026-12-25','UTC','2026-11-04T09:00:00Z')`, /day_near_capture/);
await expectErr('insert already-undone (policy)', `insert into public.catchup_checkins (user_id, operation_id, kind, local_day, time_zone, captured_at) values ('${A}','catchup:smoke-bad5','up_to_date','2026-11-04','UTC','2026-11-04T09:00:00Z')` .replace(') values', ', undone_at) values').replace("'2026-11-04T09:00:00Z')", "'2026-11-04T09:00:00Z', now())"), /permission denied|row-level security/);
await expectErr('DO UPDATE upsert (the profiles 42501 trap)', `insert into public.catchup_checkins (user_id, operation_id, kind, local_day, time_zone, captured_at) values ('${A}','catchup:smoke-1','expense_save','2026-11-04','UTC','2026-11-04T09:00:00Z') on conflict (user_id, operation_id) do update set kind = excluded.kind`, /permission denied/);
await expectErr('delete', `delete from public.catchup_checkins where user_id='${A}'`, /permission denied/);
await expectErr('update kind', `update public.catchup_checkins set kind='up_to_date' where operation_id='catchup:smoke-1'`, /permission denied/);
await expectErr('update user_id', `update public.catchup_checkins set user_id='${B}' where operation_id='catchup:smoke-1'`, /permission denied/);
await expectOk('undo (update undone_at)', `update public.catchup_checkins set undone_at='2026-11-04T10:00:00Z' where user_id='${A}' and operation_id='catchup:smoke-1' and undone_at is null`);
await expectOk('re-undo later does not move it (monotone)', `update public.catchup_checkins set undone_at='2026-11-05T10:00:00Z' where operation_id='catchup:smoke-1'`);
const u = (await db.query(`select undone_at from public.catchup_checkins where operation_id='catchup:smoke-1'`)).rows[0].undone_at;
const stayed = new Date(u).toISOString() === '2026-11-04T10:00:00.000Z';
console.log(stayed ? 'ok   undone_at stayed at first value' : 'FAIL undone_at moved: ' + u); stayed ? pass++ : fail++;
await expectOk('clearing undone_at is ignored (cannot un-undo)', `update public.catchup_checkins set undone_at=null where operation_id='catchup:smoke-1'`);
const u2 = (await db.query(`select undone_at from public.catchup_checkins where operation_id='catchup:smoke-1'`)).rows[0].undone_at;
u2 ? (pass++, console.log('ok   still undone')) : (fail++, console.log('FAIL un-undone'));
await expectOk('supersede (update superseded_at)', `update public.catchup_checkins set superseded_at='2026-11-04T18:00:00Z' where user_id='${A}' and kind='no_spend' and no_spend_date='2026-11-04' and superseded_at is null and undone_at is null`);

await as(B);
const bSees = (await db.query('select count(*)::int c from public.catchup_checkins')).rows[0].c;
bSees === 0 ? (pass++, console.log('ok   B sees none of A rows')) : (fail++, console.log('FAIL B sees', bSees));
await expectOk('B update of A row touches nothing (RLS)', `update public.catchup_checkins set undone_at=now() where user_id='${A}'`);
await as(A);
const still = (await db.query(`select count(*)::int c from public.catchup_checkins where user_id='${A}' and operation_id='catchup:smoke-ns' and undone_at is null`)).rows[0].c;
still === 1 ? (pass++, console.log('ok   B could not undo A')) : (fail++, console.log('FAIL B undid A'));

await as(null, 'anon');
await expectErr('anon select', 'select * from public.catchup_checkins', /permission denied/);
await expectErr('anon insert', ins(A, 'catchup:anon'), /permission denied/);
await db.exec('reset role');
try { await db.exec(sql); pass++; console.log('ok   re-running the migration is safe (idempotent)'); } catch (e) { fail++; console.log('FAIL re-run:', e.message); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
