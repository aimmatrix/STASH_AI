// Behaviour suite for the free-access pilot migrations (14-day grant) on a REAL,
// throwaway PostgreSQL 17 server (concurrency needs real connections; PGlite
// is single-connection). Synthetic identities only. Each run creates its own
// database and drops it at the end.
//
//   DATABASE_URL=postgres://postgres@127.0.0.1:55433/postgres \
//   PG_MODULE=/abs/node_modules/pg/lib/index.js node scripts/audit/access-pilot-smoke.mjs
//
// DATABASE_URL must point at a DISPOSABLE server (it creates and drops a
// database named access_pilot_<random>). Never point it at production.
// Scenario ids (A01, M07, ...) refer to docs/development/stash-experience-2026-10-23/ACCEPTANCE.md.
import assert from 'node:assert/strict';
import { bootstrap, PILOT_MIGRATIONS, readMigration, readRepoFile, ROLLBACK } from './lib/access-pilot-schema.mjs';

const pgMod = await import(process.env.PG_MODULE || 'pg');
const { Pool } = pgMod.default ?? pgMod;
const adminUrl = process.env.DATABASE_URL;
if (!adminUrl) throw new Error('DATABASE_URL (a disposable server) is required');
if (/supabase\.(co|com)|pooler\./i.test(adminUrl)) throw new Error('refusing to run against a hosted database');

const dbName = `access_pilot_${Math.random().toString(36).slice(2, 10)}`;
const admin = new Pool({ connectionString: adminUrl, max: 2 });
await admin.query(`create database ${dbName}`);
const url = new URL(adminUrl); url.pathname = `/${dbName}`;
const pool = new Pool({ connectionString: url.toString(), max: 60 });
// Idle clients are terminated by the forced drop at the end; that is expected.
pool.on('error', () => {});

const only = (process.env.ONLY_MIGRATIONS || '').split(',').filter(Boolean);
const migrations = only.length ? PILOT_MIGRATIONS.filter(m => only.some(o => m.includes(o))) : PILOT_MIGRATIONS;
const has = suffix => migrations.some(m => m.endsWith(suffix));

const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let passed = 0;
const check = label => { passed += 1; console.log(`ok ${passed} - ${label}`); };

/** Run SQL as a Supabase role with request claims, on its own connection. */
async function as(role, user, sql, args = [], { anonymous = false } = {}) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    const claims = role === 'postgres' ? {} : { role, ...(user != null ? { sub: uid(user), is_anonymous: anonymous } : {}) };
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    if (role !== 'postgres') await c.query(`set local role ${role}`);
    const res = await c.query(sql, args);
    await c.query('commit');
    return res.rows;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
const owner = (sql, args) => as('postgres', null, sql, args);
const service = (sql, args) => as('service_role', null, sql, args);
const user = (n, sql, args, opts) => as('authenticated', n, sql, args, opts);
const one = async p => (await p)[0];
const rpc = async (n, fn, args = [], opts) => {
  const placeholders = args.map((_, i) => `$${i + 1}`).join(', ');
  return (await user(n, `select public.${fn}(${placeholders}) as r`, args, opts))[0].r;
};
const denied = (p, re = /permission denied/) => assert.rejects(p, re);

async function makeUser(n, { createdAgoDays = 0, email = `u${n}@example.com`, confirmed = true, anonymous = false,
  profile = {} } = {}) {
  await owner(`insert into auth.users(id, email, created_at, is_anonymous, email_confirmed_at)
    values ($1, $2, now() - make_interval(days => $3), $4, $5)`,
  [uid(n), anonymous ? null : email, createdAgoDays, anonymous, confirmed ? new Date() : null]);
  const cols = Object.keys(profile);
  await owner(`insert into public.profiles(id${cols.map(c => `, ${c}`).join('')}) values ($1${cols.map((_, i) => `, $${i + 2}`).join('')})`,
    [uid(n), ...cols.map(c => profile[c])]);
}
const setConfig = (patch) => {
  const keys = Object.keys(patch);
  return owner(`update public.access_pilot_config set ${keys.map((k, i) => `${k} = $${i + 1}`).join(', ')} where id = 1`,
    keys.map(k => patch[k]));
};
const prepare = (n, currency = 'GBP', storefront = 'GBR') => rpc(n, 'prepare_access_offer', [storefront, currency, 'ios', '2.3.5']);
const start = (n, req = null) => rpc(n, 'start_access_period', [req]);
const profileOf = n => one(owner('select * from public.profiles where id = $1', [uid(n)]));
const entitledAt = (n, at) => one(owner('select public.access_profile_entitled($1, $2) as e', [uid(n), at])).then(r => r.e);

try {
  const boot = await pool.connect();
  try { await bootstrap(sql => boot.query(sql), { migrations }); } finally { boot.release(); }
  console.log(`# migrations: ${migrations.join(', ')}`);

  // ── Defaults are inert ────────────────────────────────────────────────
  await makeUser(1);
  let cfg = await one(owner('select * from public.access_pilot_config'));
  assert.equal(cfg.enrollment_enabled, false); assert.equal(cfg.enforcement_enabled, false);
  assert.equal(cfg.experiment_enabled, false); assert.equal(cfg.starts_enabled, true); assert.equal(cfg.grant_hours, 336);
  assert.equal(cfg.policy_version, 'fourteen_day_v1');
  let st = await prepare(1);
  assert.equal(st.eligibility, 'enrollment_closed');
  assert.equal((await one(owner('select count(*)::int n from public.access_pilot_members'))).n, 0);
  check('P10 defaults: config row exists; enrollment, enforcement and experiment off (starts on, inert without members); an offer view enrols nobody');

  await assert.rejects(setConfig({ enrollment_enabled: true }), /access_pilot_enrollment_needs_cutoff/);
  await assert.rejects(setConfig({ experiment_enabled: true }), /access_pilot_experiment_needs_products/);
  check('D6 legal combinations: enrollment needs a cutoff, an experiment needs both arm products');

  const openFor = async (role, storefront, currency) =>
    (await one(as(role, role === 'anon' ? null : 1, 'select public.access_offer_open($1, $2) as r', [storefront, currency]))).r;
  assert.deepEqual(await openFor('anon', 'GBR', 'GBP'), { open: false, grant_hours: 336 });
  await assert.rejects(setConfig({ grant_hours: 100 }), /check/i);
  await assert.rejects(setConfig({ grant_hours: 48 }), /check/i);
  await setConfig({ enrollment_enabled: true, eligible_after: new Date(Date.now() - 3600_000) });
  assert.deepEqual(await openFor('anon', 'GBR', 'GBP'), { open: true, grant_hours: 336 });
  assert.deepEqual(await openFor('authenticated', null, 'GBP'), { open: true, grant_hours: 336 });
  assert.equal((await openFor('anon', 'USA', 'USD')).open, false);
  assert.equal((await openFor('anon', 'GBR', null)).open, false);
  await setConfig({ starts_enabled: false });
  assert.equal((await openFor('anon', 'GBR', 'GBP')).open, false);
  await setConfig({ starts_enabled: true });
  check('D15 pre-sign-up check: access_offer_open is callable before an account exists, true only while enrolment and starts are on for an eligible store, and reports the 14-day length; grant_hours accepts whole days 3–30 only');

  // ── Eligibility (pre-assignment exclusions, E02 / A08) ────────────────
  const cases = [
    [2, { createdAgoDays: 30 }, 'not_new'],
    [3, { anonymous: true }, 'anonymous'],
    [4, { confirmed: false }, 'verification_required'],
    [5, { profile: { is_internal: true } }, 'internal'],
    [6, { profile: { pro_plan: 'lifetime', is_pro: true } }, 'has_access'],
    [7, { profile: { is_pro: true, subscription_status: 'active', subscription_current_period_end: new Date(Date.now() + 20 * 864e5) } }, 'has_access'],
    [8, { profile: { family_pro_until: new Date(Date.now() + 5 * 864e5) } }, 'has_access'],
    [9, { profile: { creator_pro_until: new Date(Date.now() + 5 * 864e5) } }, 'has_access'],
    [10, {}, 'skip'],
  ];
  for (const [n, opts, expected] of cases) {
    await makeUser(n, opts);
    if (expected === 'skip') continue;
    st = await rpc(n, 'prepare_access_offer', ['GBR', 'GBP', 'ios', '2.3.5'], { anonymous: !!opts.anonymous });
    assert.equal(st.eligibility, expected, `user ${n}`);
  }
  // A lapsed store subscriber (server-recorded evidence, no Pro today).
  await owner(`insert into public.store_subscription_evidence(user_id, store, product_id, period_type, paid, subscription_key_hash)
    values ($1, 'app_store', 'stash_ai_pro_monthly', 'normal', true, repeat('a', 64))`, [uid(10)]);
  assert.equal((await prepare(10)).eligibility, 'previous_subscriber');
  await makeUser(11);
  assert.equal((await prepare(11, 'USD', 'USA')).eligibility, 'unsupported_storefront');
  assert.equal((await prepare(11, 'GBP', 'USA')).eligibility, 'unsupported_storefront');
  assert.equal((await prepare(11, null, null)).eligibility, 'storefront_unknown');
  assert.equal((await one(owner('select count(*)::int n from public.access_pilot_members'))).n, 0);
  check('E02/A08 exclusions before assignment: old, anonymous, unverified, internal, lifetime, paid, family, creator, previous subscriber, storefront');

  // ── A01 start ─────────────────────────────────────────────────────────
  st = await prepare(1);
  assert.equal(st.member, true); assert.equal(st.eligibility, 'member'); assert.equal(st.grant, null);
  assert.equal(st.entitled, false);
  st = await prepare(1);
  assert.equal((await one(owner('select count(*)::int n from public.access_pilot_members where user_id = $1', [uid(1)]))).n, 1);
  let res = await start(1, '11111111-1111-4111-8111-111111111111');
  assert.equal(res.status, 'started');
  const g1 = await one(owner('select * from public.access_grants where user_id = $1', [uid(1)]));
  const hours = await one(owner("select extract(epoch from ends_at - started_at)::int as s from public.access_grants where id = $1", [g1.id]));
  assert.equal(hours.s, 336 * 3600);
  let p = await profileOf(1);
  assert.equal(p.is_pro, true); assert.equal(p.subscription_tier, 'pro');
  assert.equal(p.access_pro_until.getTime(), g1.ends_at.getTime());
  assert.equal(p.subscription_current_period_end.getTime(), g1.ends_at.getTime());
  assert.equal((await one(owner('select count(*)::int n from public.revenuecat_webhook_events'))).n, 0);
  assert.equal((await one(owner('select count(*)::int n from public.store_subscription_evidence where user_id = $1', [uid(1)]))).n, 0);
  assert.equal(res.state.grant.id, g1.id); assert.equal(res.state.entitled, true);
  check('A01/B01 explicit start: one server grant, end = start + 336 h (14 days) exactly, Pro mirrored, no store/purchase record');

  // ── A02 duplicate / concurrent / retried ──────────────────────────────
  await makeUser(20);
  await prepare(20);
  const racers = await Promise.all(Array.from({ length: 30 }, () => start(20)));
  const tally = racers.reduce((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {});
  assert.deepEqual(tally, { started: 1, existing: 29 });
  assert.equal(new Set(racers.map(r => r.state.grant.id)).size, 1);
  assert.equal((await one(owner('select count(*)::int n from public.access_grants where user_id = $1', [uid(20)]))).n, 1);
  const again = await start(20);
  assert.equal(again.status, 'existing');
  assert.equal(again.state.grant.ends_at, racers[0].state.grant.ends_at);
  check('A02 30 simultaneous starts + a later retry: exactly one grant, same id and expiry for every caller');

  // ── A12 client cannot mint, extend or read others ─────────────────────
  await user(1, `update public.profiles set access_pro_until = now() + interval '90 days', is_pro = true,
    subscription_current_period_end = now() + interval '90 days', subscription_status = 'active' where id = auth.uid()`);
  p = await profileOf(1);
  assert.equal(p.access_pro_until.getTime(), g1.ends_at.getTime());
  assert.equal(p.subscription_current_period_end.getTime(), g1.ends_at.getTime());
  await denied(user(1, `insert into public.access_grants(member_id, user_id, policy_version, started_at, ends_at)
    select id, auth.uid(), 'x', now(), now() + interval '1 year' from public.access_pilot_members limit 1`));
  await denied(user(1, 'update public.access_grants set ends_at = ends_at + interval \'30 days\''));
  await denied(user(1, 'update public.access_pilot_config set enforcement_enabled = false'));
  await denied(user(1, 'select * from public.access_pilot_members'));
  await denied(user(1, 'select public.access_state_for($1, null, null)', [uid(20)]));
  await denied(user(1, 'select public.access_core_enforced($1)', [uid(20)]));
  await denied(user(1, "select public.admin_adjust_access_grant($1, now() + interval '1 year', 'x', 'y')", [uid(1)]));
  await denied(as('anon', null, "select public.start_access_period(null)"));
  await denied(as('anon', null, "select public.prepare_access_offer('GBR','GBP',null,null)"));
  // A user-inserted profile can never carry a window either.
  await owner(`insert into auth.users(id, email) values ($1, 'u30@example.com')`, [uid(30)]);
  await user(30, `insert into public.profiles(id, access_pro_until, is_pro) values (auth.uid(), now() + interval '1 year', true)`);
  p = await profileOf(30);
  assert.equal(p.access_pro_until, null); assert.equal(p.is_pro, false);
  check('A12/A13 profile/grant/config tampering is frozen or refused; no cross-account reads; anon cannot start');

  // ── A14 webhook vs grant, grant end vs payment ────────────────────────
  await service(`update public.profiles set is_pro = false, subscription_status = 'expired',
    subscription_current_period_end = now() - interval '1 day' where id = $1`, [uid(1)]);
  p = await profileOf(1);
  assert.equal(p.is_pro, true); assert.equal(p.subscription_current_period_end.getTime(), g1.ends_at.getTime());
  assert.equal(await entitledAt(1, new Date()), true);
  check('A14 a store EXPIRATION-style write inside the window cannot erase the grant');

  // A06 boundary on the stored end (compared in SQL: timestamps carry microseconds, JS Dates do not).
  const edge = await one(owner(`select public.access_profile_entitled(user_id, ends_at - interval '1 microsecond') as before,
      public.access_profile_entitled(user_id, ends_at) as at_end,
      public.access_profile_entitled(user_id, ends_at + interval '1 microsecond') as after
    from public.access_grants where id = $1`, [g1.id]));
  assert.deepEqual(edge, { before: true, at_end: false, after: false });
  const end = g1.ends_at.getTime();
  check('A06 capability ends exactly at the stored end (1 µs before: entitled; at and after: not)');

  // Paid during the grant: a later paid end wins and survives the grant end.
  const paidEnd = new Date(end + 25 * 864e5);
  await service(`update public.profiles set is_pro = true, subscription_status = 'active',
    subscription_current_period_end = $2, pro_plan = 'monthly' where id = $1`, [uid(1), paidEnd]);
  p = await profileOf(1);
  assert.equal(p.subscription_current_period_end.getTime(), paidEnd.getTime());
  assert.equal(await entitledAt(1, new Date(end + 1)), true);
  assert.equal(await entitledAt(1, new Date(paidEnd.getTime() + 1)), false);
  check('A14/A09 a paid period bought during access outlives the grant and ends at its own paid end');

  // ── D5 repeat sign-up after deletion; members kept for ITT ────────────
  await makeUser(40, { email: 'first.last+pilot@gmail.com' });
  await prepare(40); await start(40);
  await owner('delete from auth.users where id = $1', [uid(40)]);
  const orphan = await one(owner("select count(*)::int n from public.access_pilot_members where user_id is null"));
  assert.equal(orphan.n, 1);
  assert.equal((await one(owner('select count(*)::int n from public.access_grants where user_id is null'))).n, 1);
  await makeUser(41, { email: 'firstlast@gmail.com' });
  assert.equal((await prepare(41)).eligibility, 'already_used');
  check('D5/E07 deleted account: member + grant kept pseudonymously; same canonical mailbox cannot start another week');

  // ── D9 email-hash retention: cleared after the window, never early ────
  await owner("update public.access_grants set started_at = now() - interval '401 days', ends_at = now() - interval '394 days' where user_id is null");
  await denied(user(41, 'select public.prune_access_pilot_evidence(400)'));
  let pruned = await one(service('select public.prune_access_pilot_evidence(400) as r'));
  assert.equal(pruned.r.hashes_cleared, 1);
  assert.equal((await one(owner('select count(*)::int n from public.access_grants where user_id is null and email_hash is not null'))).n, 0);
  const recentHashes = (await one(owner('select count(*)::int n from public.access_grants where email_hash is not null'))).n;
  assert.ok(recentHashes >= 1);
  // A shorter window is floored at 30 days: this week's hashes survive.
  pruned = await one(service('select public.prune_access_pilot_evidence(0) as r'));
  assert.equal(pruned.r.hashes_cleared, 0);
  assert.equal((await one(owner('select count(*)::int n from public.access_grants where email_hash is not null'))).n, recentHashes);
  check('D9 email hash cleared only after the retention window (service role only, 30-day floor); recent hashes kept');

  // ── A23 pause: enrollment off, starts off ─────────────────────────────
  await makeUser(50); await makeUser(51);
  await prepare(50);
  await setConfig({ enrollment_enabled: false });
  assert.equal((await prepare(51)).eligibility, 'enrollment_closed');
  assert.equal((await start(50)).status, 'started');
  await makeUser(52);
  await setConfig({ enrollment_enabled: true });
  await prepare(52);
  await setConfig({ starts_enabled: false });
  res = await start(52);
  assert.equal(res.status, 'starts_paused');
  assert.equal((await one(owner('select count(*)::int n from public.access_grants where user_id = $1', [uid(50)]))).n, 1);
  assert.equal(await entitledAt(50, new Date()), true);
  await setConfig({ starts_enabled: true });
  check('A23 enrollment pause stops new members only; a starts pause refuses starts; existing grants untouched');

  // ── Admissions (D4) ───────────────────────────────────────────────────
  res = await rpc(1, 'request_access_admission', ['offline_lease', null]);
  assert.equal(res.status, 'issued');
  assert.equal(res.admission.max_uses, 30);
  const lease = res.admission;
  assert.equal(new Date(lease.complete_by).getTime(), new Date(lease.entitled_until).getTime() + 72 * 3600_000);
  assert.equal((await rpc(1, 'request_access_admission', ['offline_lease', null])).status, 'reused');
  for (let i = 0; i < 3; i++) assert.equal((await rpc(1, 'request_access_admission', ['scan_review', 12])).status, 'issued');
  assert.equal((await rpc(1, 'request_access_admission', ['scan_review', 12])).status, 'rate_limited');
  assert.equal((await rpc(30, 'request_access_admission', ['offline_lease', null])).status, 'not_required');
  let reg = await rpc(1, 'register_admitted_writes', [lease.id, ['local:a', 'local:b', 'local:a']]);
  assert.equal(reg.status, 'ok'); assert.equal(reg.remaining, 28);
  reg = await rpc(1, 'register_admitted_writes', [lease.id, ['local:a', 'local:b']]);
  assert.equal(reg.remaining, 28);
  assert.equal((await rpc(20, 'register_admitted_writes', [lease.id, ['local:z']])).status, 'unknown_admission');
  await owner('update public.access_admissions set uses = max_uses - 1 where id = $1', [lease.id]);
  reg = await rpc(1, 'register_admitted_writes', [lease.id, ['local:c', 'local:d']]);
  assert.equal(reg.status, 'exhausted'); assert.deepEqual(reg.admitted, ['local:c']); assert.deepEqual(reg.refused, ['local:d']);
  await owner("update public.access_admissions set complete_by = now() - interval '1 second', uses = 0 where id = $1", [lease.id]);
  reg = await rpc(1, 'register_admitted_writes', [lease.id, ['local:e', 'local:a']]);
  assert.equal(reg.status, 'expired'); assert.deepEqual(reg.admitted, ['local:a']); assert.deepEqual(reg.refused, ['local:e']);
  check('D4 admissions: issued only to entitled members, lease reused, scan cap, replays free, exhausted and expired refused');

  // ── Experiment (E01) ──────────────────────────────────────────────────
  await setConfig({ experiment_enabled: true, offer_config_version: 'uk_v1_2026-10-23',
    arm_products: JSON.stringify({ A: { ios: 'stash_ai_pro_monthly' }, B: { ios: 'stash_ai_pro_monthly_standard' } }) });
  const arms = { A: 0, B: 0 };
  for (let n = 100; n < 500; n++) {
    await makeUser(n);
    const s = await prepare(n);
    arms[s.experiment.arm] += 1;
    if (n < 105) {
      const s2 = await prepare(n);
      assert.equal(s2.experiment.arm, s.experiment.arm);
      assert.equal(s.experiment.offer_config_version, 'uk_v1_2026-10-23');
      assert.ok(s.experiment.products.ios);
    }
  }
  assert.ok(arms.A > 160 && arms.B > 160, JSON.stringify(arms));
  await start(100);
  const before = (await prepare(100)).experiment;
  await setConfig({ experiment_enabled: false });
  assert.deepEqual((await prepare(100)).experiment, before);
  assert.equal((await rpc(1, 'access_state', [null, null])).experiment, null);
  check(`E01 persistent 50/50 assignment at the offer view (400 accounts: A=${arms.A}, B=${arms.B}); never rerolled by retry, start or switching the experiment off`);

  // ── Support correction (audited) ──────────────────────────────────────
  res = await one(service("select public.admin_adjust_access_grant($1, now() + interval '16 days', '', 'ops') r", [uid(50)]));
  assert.equal(res.r.status, 'reason_and_actor_required');
  res = await one(service("select public.admin_adjust_access_grant($1, now() + interval '1 day', 'scan outage', 'ops') r", [uid(50)]));
  assert.equal(res.r.status, 'would_shorten');
  res = await one(service("select public.admin_adjust_access_grant($1, now() + interval '16 days', 'scan outage 23 Oct', 'ops') r", [uid(50)]));
  assert.equal(res.r.status, 'adjusted');
  p = await profileOf(50);
  const g50 = await one(owner('select * from public.access_grants where user_id = $1', [uid(50)]));
  assert.equal(p.access_pro_until.getTime(), g50.ends_at.getTime());
  assert.equal((await one(owner("select count(*)::int n from public.access_grant_events where event = 'adjusted'"))).n, 1);
  // An explicit shortening really ends access at the new instant (not at the old period end).
  res = await one(service("select public.admin_adjust_access_grant($1, now() + interval '1 day', 'granted in error', 'ops', true) r", [uid(50)]));
  assert.equal(res.r.status, 'adjusted');
  assert.equal(await entitledAt(50, new Date(Date.now() + 12 * 3600e3)), true);
  assert.equal(await entitledAt(50, new Date(Date.now() + 2 * 86400e3)), false);
  // The repeat-week hash is keyed: it is not the plain sha256 of the address.
  const plain = await one(owner("select encode(sha256(convert_to(public.canonical_email(email), 'UTF8')), 'hex') h from auth.users where id = $1", [uid(50)]));
  const stored = await one(owner('select email_hash from public.access_grants where user_id = $1', [uid(50)]));
  assert.ok(stored.email_hash && stored.email_hash !== plain.h);
  await denied(user(50, 'select * from public.access_pilot_secrets'));
  await denied(user(50, "select public.access_email_hash('a@b.c')"));
  check('Operator correction: reason+actor required, no silent shortening, an explicit shortening ends access at the new end, mirrored, audited; repeat-week hash is peppered and its key unreadable');

  if (has('_enforcement')) {
    const { runEnforcement } = await import('./access-pilot-enforcement-cases.mjs');
    passed = await runEnforcement({ owner, service, user, rpc, one, denied, makeUser, setConfig, prepare, start, uid, check, as, passed });
  }
  if (has('_expired_allowance')) {
    const { runAllowance } = await import('./access-pilot-allowance-cases.mjs');
    passed = await runAllowance({ owner, service, user, rpc, one, denied, makeUser, setConfig, prepare, start, uid, check, as, passed });
  }
  if (has('_reporting')) {
    const { runReporting } = await import('./access-pilot-reporting-cases.mjs');
    passed = await runReporting({ owner, service, user, rpc, one, denied, makeUser, setConfig, prepare, start, uid, check, as, passed });
  }
  if (has('_existing_accounts')) {
    const { runExistingAccounts } = await import('./access-pilot-existing-accounts-cases.mjs');
    passed = await runExistingAccounts({ owner, service, user, rpc, one, denied, makeUser, setConfig, prepare, start, uid, check, as, passed });
  }
  if (migrations.length === PILOT_MIGRATIONS.length) {
    // ── O02 re-apply: idempotent, data and switches preserved ─────────────
    const snap = async () => ({
      cfg: await one(owner('select enrollment_enabled, enforcement_enabled, experiment_enabled, experiment_key, eligible_after, expired_allowance_enabled, expired_allowance_per_week, include_existing_accounts from public.access_pilot_config')),
      members: (await one(owner('select count(*)::int n from public.access_pilot_members'))).n,
      grants: (await one(owner('select count(*)::int n from public.access_grants'))).n,
      ledger: (await one(owner('select count(*)::int n from public.access_allowance_uses'))).n,
      arms: (await owner('select user_id, arm from public.access_pilot_members order by id')),
    });
    const before = await snap();
    const c = await pool.connect();
    try { for (const name of PILOT_MIGRATIONS) await c.query(await readMigration(name)); } finally { c.release(); }
    assert.deepEqual(await snap(), before);
    assert.equal(before.cfg.expired_allowance_enabled, true); assert.ok(before.ledger > 0);
    assert.equal(before.cfg.include_existing_accounts, true);
    check('O02 all five migrations re-applied on a populated database: no error; switches (incl. the allowance and existing accounts), members, grants, arms and the allowance ledger unchanged');

    // ── O08 structural rollback ───────────────────────────────────────────
    const text = await readRepoFile(ROLLBACK);
    const part = n => text.slice(text.indexOf(`-- ===== part ${n}`), n === 1 ? text.indexOf('-- ===== part 2') : undefined);
    await makeUser(900); await setConfig({ enrollment_enabled: true, enforcement_enabled: true, starts_enabled: true });
    await prepare(900); await start(900);
    await makeUser(901); await prepare(901);
    await assert.rejects(user(901, "insert into public.goals(user_id, name) values (auth.uid(), 'x')"), e => e.code === 'PT402');
    await setConfig({ expired_allowance_enabled: true });
    const guards = async () => (await owner(`select tgname from pg_trigger where tgrelid = 'public.transactions'::regclass
      and tgname in ('trg_access_allowance_row_guard', 'trg_access_allowance_undo') order by 1`)).map(r => r.tgname);
    assert.deepEqual(await guards(), ['trg_access_allowance_row_guard', 'trg_access_allowance_undo']);
    await owner(part(1));
    assert.deepEqual(await guards(), []);
    assert.deepEqual(await one(owner(`select to_regprocedure('public.guard_allowance_row_update()') is null as guard_gone,
        to_regprocedure('public.release_allowance_slot_on_delete()') is null as undo_gone`)), { guard_gone: true, undo_gone: true });
    assert.equal((await one(owner('select expired_allowance_enabled as e from public.access_pilot_config'))).e, false);
    assert.equal((await one(owner('select include_existing_accounts as e from public.access_pilot_config'))).e, false);
    assert.equal((await one(owner("select to_regprocedure('public.access_existing_accounts_report(timestamptz)') is null as gone"))).gone, true);
    await user(901, "insert into public.goals(user_id, name) values (auth.uid(), 'x')");
    assert.equal(await entitledAt(900, new Date()), true);
    assert.equal((await rpc(900, 'access_state', [null, null])).grant !== null, true);
    await assert.rejects(owner(part(2)), /a free week is still running/);
    await owner("update public.access_grants set ends_at = now() - interval '1 second', started_at = now() - interval '169 hours'");
    await owner(part(2));
    assert.equal((await one(owner("select to_regclass('public.access_grants') is null as gone"))).gone, true);
    assert.deepEqual(await one(owner(`select to_regclass('public.access_allowance_uses') is null as ledger_gone,
        to_regclass('public.access_pilot_config') is null as config_gone,
        to_regprocedure('public.access_allowance_status(uuid, timestamptz)') is null as status_gone,
        to_regprocedure('public.access_allowance_applies(uuid, timestamptz)') is null as applies_gone,
        to_regprocedure('public.access_allowance_week_start(timestamptz)') is null as week_gone,
        to_regprocedure('public.access_raise_allowance_used()') is null as raise_gone`)),
      { ledger_gone: true, config_gone: true, status_gone: true, applies_gone: true, week_gone: true, raise_gone: true });
    assert.equal((await one(owner("select count(*)::int n from information_schema.columns where table_name = 'profiles' and column_name = 'access_pro_until'"))).n, 1);
    check('O08 rollback: part 1 lifts every refusal, switches the allowance off and drops its two transactions guards while a running week keeps working; part 2 refuses while a week runs, then removes the pilot objects, the allowance ledger, its columns and its functions');
  }
  console.log(`# ${passed} checks passed`);
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await pool.end().catch(() => {});
  await admin.query(`drop database if exists ${dbName} with (force)`).catch(() => {});
  await admin.end().catch(() => {});
}
