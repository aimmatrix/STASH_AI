// Run with: node scripts/verification/student-hardening-db.mjs node_modules/@electric-sql/pglite/dist/index.js
// Isolated in-memory PostgreSQL; never connects to Supabase. Covers the 2026-09-14 hardening:
// institution from domain, graduation-year bounds, plus-alias collapse, one year change, flags table.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(pathToFileURL(process.argv[2]).href);
const db = new PGlite();
const a = '11111111-1111-4111-8111-111111111111';
const b = '22222222-2222-4222-8222-222222222222';
const ch = '33333333-3333-4333-8333-333333333333';
let checks = 0;
const check = (actual, expected) => { assert.deepEqual(actual, expected); checks++; };
const scalar = async (sql, params = []) => Object.values((await db.query(sql, params)).rows[0])[0];
async function denied(sql) { await assert.rejects(db.exec(sql)); checks++; }
const start = (user, email, year) => scalar('select student_start_challenge($1,$2,$3,$4,$5)', [user, email, ch, 'correct', year]);
const finish = (user, hash = 'correct') => scalar('select student_finish_challenge($1,$2,$3)', [user, ch, hash]);
const cooldownOver = user => db.query("update student_email_challenges set requested_at=now()-interval '61 seconds' where user_id=$1", [user]);
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema public, auth to authenticated, service_role;
    grant execute on function auth.uid() to authenticated, service_role;
    create table profiles(id uuid primary key references auth.users(id));
    insert into auth.users values('${a}'),('${b}');
    insert into profiles(id) values('${a}'),('${b}');
  `);
  for (const file of ['20260913161000_student_verification.sql', '20260914200000_student_verification_hardening.sql']) {
    await db.exec(await readFile(`supabase/migrations/${file}`, 'utf8'));
  }
  const minYear = await scalar('select student_min_graduation_year()');
  const ucl = 'University College London, University of London';
  // Institution comes from the domain, including departmental subdomains.
  check(await scalar("select student_institution_for('cs.ucl.ac.uk')"), ucl);
  check(await scalar("select student_institution_for('nowhere.ac.uk')"), null);
  check(await scalar("select student_email_key('Me.Name+promo@UCL.ac.uk')"), 'me.name@ucl.ac.uk');
  // Graduation year is bounded by the academic calendar.
  check(Boolean((await start(a, 'me@ucl.ac.uk', minYear - 1)).error), true);
  check(Boolean((await start(a, 'me@ucl.ac.uk', minYear + 8)).error), true);
  check(Boolean((await start(a, 'me@ucl.ac.uk', null)).error), true);
  const started = await start(a, 'me@cs.ucl.ac.uk', minYear + 1);
  check(started.ok, true); check(started.institution, ucl);
  const done = await finish(a);
  check(done.eligible, true); check(done.institution, ucl); check(done.graduationYear, minYear + 1);
  check(await scalar("select valid_until <= make_timestamptz(graduation_year,9,1,0,0,0,'UTC') and valid_until > now() from student_verifications where user_id=$1", [a]), true);
  // Allowed domain without a named institution still verifies.
  await cooldownOver(b);
  const unnamed = await start(b, 'someone@nowhere.ac.uk', minYear);
  check(unnamed.ok, true); check(unnamed.institution, null);
  // A plus-addressed alias of a verified inbox cannot verify a second account.
  await cooldownOver(b);
  check((await start(b, 'me+other@cs.ucl.ac.uk', minYear)).error, 'This student email is already linked to another account');
  // The owner may re-verify the same inbox, and change the graduation year once.
  await cooldownOver(a);
  check((await start(a, 'me+phone@cs.ucl.ac.uk', minYear + 2)).ok, true);
  check((await finish(a)).eligible, true);
  check(await scalar('select graduation_year_changes from student_verifications where user_id=$1', [a]), 1);
  await cooldownOver(a);
  check(Boolean((await start(a, 'me@cs.ucl.ac.uk', minYear + 3)).error), true);
  await cooldownOver(a);
  check((await start(a, 'me@cs.ucl.ac.uk', minYear + 2)).ok, true);
  // Graduation year in the final valid year caps expiry at that September.
  await cooldownOver(b);
  check((await start(b, 'final@ox.ac.uk', minYear)).ok, true);
  check((await finish(b)).eligible, true);
  check(await scalar("select valid_until = make_timestamptz($2,9,1,0,0,0,'UTC') from student_verifications where user_id=$1", [b, minYear]), true);
  // Flags are service-role only and record the reason.
  await db.query("insert into student_pricing_flags(user_id,product_id,event_type,reason,environment) values($1,'stash_ai_student_annual','RENEWAL','verification_expired','PRODUCTION')", [a]);
  check(await scalar('select count(*)::integer from student_pricing_flags'), 1);
  await db.exec(`set role authenticated; set request.jwt.claim.sub='${a}';`);
  const status = await scalar('select student_verification_status()');
  check(status.eligible, true); check(status.institution, ucl); check(status.graduationYear, minYear + 2);
  await denied('select * from student_pricing_flags');
  await denied("insert into student_pricing_flags(user_id,product_id,event_type,reason) values('" + a + "','x','y','z')");
  await denied('select * from student_institutions');
  await denied("select student_institution_for('ucl.ac.uk')");
  await denied(`select student_start_challenge('${a}','me@ucl.ac.uk','${ch}','x',${minYear})`);
  await denied("update student_verifications set graduation_year_changes=0");
  console.log(`student hardening: ${checks} checks passed`);
} finally { await db.close(); }
