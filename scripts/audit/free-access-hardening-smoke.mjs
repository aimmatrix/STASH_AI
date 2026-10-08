// Desired-behaviour regression suite for 20261008150000_free_access_hardening.
// Replaces the "REPRODUCED" assertions of creator-abuse-review.mjs: every
// check below FAILS on the pre-hardening schema (run with HARDENING=0 to see).
// Real SQL roles (anon / authenticated / service_role), real migration bodies,
// synthetic identities, no network.
//   PGLITE_MODULE=/abs/path/@electric-sql/pglite/dist/index.js node scripts/audit/free-access-hardening-smoke.mjs
import assert from 'node:assert/strict';
import { bootstrap, readMigration, HARDENING } from './lib/free-access-schema.mjs';

const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const hash = n => String(n).padStart(64, '0');
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
const one = async (sql, args = []) => (await q(sql, args))[0];
const asService = () => db.exec('reset role; set role service_role');
const asOwner = () => db.exec('reset role');
const asUser = async n => {
  await db.exec('reset role; set role authenticated');
  await q("select set_config('request.jwt.claim.sub', $1, false)", [uid(n)]);
};
const denied = async (fn, label) => {
  await assert.rejects(fn, /permission denied/, label);
};
let passed = 0;
const check = (label) => { passed += 1; console.log(`ok ${passed} - ${label}`); };

const users = new Set();
const makeUser = async (n, { email = `user${n}@example.com`, anonymous = false, verified = true, ageDays = 0 } = {}) => {
  await asOwner();
  await q(`insert into auth.users(id, email, is_anonymous, email_confirmed_at, created_at)
           values ($1, $2, $3, case when $4 then now() end, now() - make_interval(days => $5))`,
    [uid(n), anonymous ? null : email, anonymous, verified && !anonymous, ageDays]);
  await q('insert into profiles(id, referral_code) values ($1, $2)', [uid(n), `REF${n}`]);
  users.add(n);
};
const profile = n => one('select * from profiles where id = $1', [uid(n)]);
const evidence = async (n, ev) => {
  await asService();
  await q('select public.record_store_subscription_evidence($1, $2)', [uid(n), ev === null ? null : JSON.stringify(ev)]);
};
const paidEvidence = (key, extra = {}) => ({ store: 'app_store', product_id: 'stash_ai_pro_monthly', period_type: 'normal',
  paid: true, active_until: new Date(Date.now() + 20 * 86400000).toISOString(), subscription_key: key,
  store_started_at: new Date(Date.now() - 40 * 86400000).toISOString(), ...extra });

try {
  await bootstrap(sql => db.exec(sql), { hardening: process.env.HARDENING !== '0' });

  // ── Privilege surface ────────────────────────────────────────────────
  if (process.env.HARDENING !== '0') {
    await asOwner();
    // Every function this migration creates or replaces (older platform
    // functions keep the lockdown migrations' grants, outside this harness).
    const touched = [...(await readMigration(HARDENING)).matchAll(/create or replace function public\.([a-z_]+)/g)].map(m => m[1]);
    const rows = await q(`
      select p.proname, p.prosecdef, p.proconfig,
        has_function_privilege('authenticated', p.oid, 'execute') auth_exec,
        has_function_privilege('anon', p.oid, 'execute') anon_exec
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef and p.proname = any($1)`, [touched]);
    assert.ok(rows.length >= 20, `found ${rows.length} definer functions`);
    const clientCallable = new Set(['grant_retention_extension', 'my_retention_offer', 'redeem_referral',
      'claim_referrer_reward', 'my_creator_promo', 'delete_user_account', 'points_redeem']);
    for (const r of rows) {
      assert.ok(r.proconfig?.some(c => c.startsWith('search_path=')), `${r.proname} pins search_path`);
      assert.equal(r.anon_exec, false, `${r.proname} is not anon-callable`);
      if (!clientCallable.has(r.proname)) assert.equal(r.auth_exec, false, `${r.proname} is service-only`);
    }
    for (const t of ['store_subscription_evidence', 'retention_grant_ledger', 'creator_promo_consumptions',
      'creator_promo_reviews', 'creator_promo_decision_log', 'free_access_policy', 'creator_promo_risk_claims']) {
      const r = await one(`select has_table_privilege('authenticated', $1, 'select') s,
        has_table_privilege('authenticated', $1, 'insert') i`, [`public.${t}`]);
      assert.equal(r.s || r.i, false, `${t} is invisible to clients`);
    }
    check('every SECURITY DEFINER function pins search_path; internals are service-only; evidence tables are closed');
  }

  // ── R1 retention ────────────────────────────────────────────────────
  await makeUser(1, { anonymous: true });
  await makeUser(2);
  await makeUser(3);
  await makeUser(4);
  await makeUser(5);
  await asUser(1);
  assert.equal((await one('select public.grant_retention_extension(null) r')).r.status, 'verification_required');
  assert.equal((await profile(1)).is_pro, false);
  check('anonymous account: retention refused, no Pro');

  await asUser(2);
  assert.equal((await one('select public.grant_retention_extension($1) r', ['too_expensive'])).r.status, 'not_eligible');
  assert.equal((await one('select public.my_retention_offer() r')).r.status, 'not_eligible');
  check('verified free account with no store subscription: not_eligible (a reason string is not evidence)');

  await evidence(3, paidEvidence('trial-key', { period_type: 'trial', paid: false }));
  await asUser(3);
  assert.equal((await one('select public.grant_retention_extension(null) r')).r.status, 'not_eligible');
  check('store free-trial (never paid): not_eligible');

  await evidence(4, paidEvidence('sub-A'));
  await asUser(4);
  assert.equal((await one('select public.my_retention_offer() r')).r.status, 'eligible');
  const grant = (await one('select public.grant_retention_extension($1) r', ['too_expensive'])).r;
  assert.equal(grant.status, 'granted');
  assert.equal(grant.days, 30);
  const p4 = await profile(4);
  assert.equal(p4.is_pro, true);
  assert.ok(new Date(p4.retention_pro_until) > new Date(Date.now() + 29 * 86400000));
  assert.equal((await one('select public.grant_retention_extension(null) r')).r.status, 'already_granted');
  check('paying production subscriber: one 30-day grant, then already_granted');

  // Delete + re-register with the same store subscription (restore moves it).
  await asUser(4);
  await q('select public.delete_user_account()');
  await makeUser(6);
  await evidence(6, paidEvidence('sub-A'));
  await asUser(6);
  assert.equal((await one('select public.grant_retention_extension(null) r')).r.status, 'already_granted');
  await asOwner();
  assert.equal((await one('select count(*)::int n from retention_grant_ledger where user_id is null')).n, 1);
  check('account deletion + new account restoring the same subscription: still one grant ever (ledger keeps no profile)');

  await evidence(5, paidEvidence('sub-B', { active_until: new Date(Date.now() - 1000).toISOString() }));
  await asUser(5);
  assert.equal((await one('select public.grant_retention_extension(null) r')).r.status, 'not_eligible');
  await evidence(5, paidEvidence('sub-B', { active_until: new Date(Date.now() + 200 * 86400000).toISOString() }));
  await asOwner();
  await q("update profiles set is_pro = true, subscription_current_period_end = now() + interval '200 days' where id = $1", [uid(5)]);
  await asUser(5);
  assert.equal((await one('select public.grant_retention_extension(null) r')).r.status, 'already_covered');
  assert.equal((await one('select count(*)::int n from public.my_retention_offer() x')).n, 1);
  await asOwner();
  assert.equal((await one('select count(*)::int n from retention_grant_ledger where user_id = $1', [uid(5)])).n, 0);
  check('lapsed subscription refused; covered-past-offer refused without burning the one-shot');

  await asUser(2);
  await denied(() => q('select public.record_store_subscription_evidence($1, $2)', [uid(2), JSON.stringify(paidEvidence('forged'))]),
    'clients cannot write their own evidence');
  await denied(() => q('select * from store_subscription_evidence'), 'clients cannot read evidence');
  await db.exec('reset role; set role anon');
  await denied(() => q('select public.grant_retention_extension(null)'), 'anon role cannot call');
  check('direct RPC attacks: evidence writer service-only, anon role denied');

  // ── R3 referrals ────────────────────────────────────────────────────
  await makeUser(10, { email: 'host@gmail.com' });             // referrer
  await makeUser(11, { anonymous: true });
  await makeUser(12, { ageDays: 100 });
  await makeUser(13, { email: 'h.o.s.t+alt@googlemail.com' });   // same Gmail inbox as 10
  await makeUser(14, { verified: false, email: 'unverified@example.com' });
  for (const n of [15, 16, 17, 18]) await makeUser(n);

  await asUser(11);
  assert.equal((await one("select public.redeem_referral('REF10') r")).r.status, 'verification_required');
  await asUser(14);
  assert.equal((await one("select public.redeem_referral('REF10') r")).r.status, 'verification_required');
  await asUser(12);
  assert.equal((await one("select public.redeem_referral('REF10') r")).r.status, 'not_eligible');
  await asUser(13);
  assert.equal((await one("select public.redeem_referral('REF10') r")).r.status, 'self');
  check('referral link refused for anonymous, unverified, 100-day-old Auth account, and a Gmail alias of the referrer');

  await asUser(15);
  assert.equal((await one("select public.redeem_referral('REF10') r")).r.status, 'linked');
  await asOwner();
  assert.equal((await one('select count(*)::int n from point_events where user_id = $1', [uid(10)])).n, 0);
  check('linking alone pays the referrer nothing (production link-points trigger removed)');

  await asUser(15);
  assert.equal((await one('select public.claim_referrer_reward() r')).r.status, 'not_qualified');
  await q("insert into transactions(user_id, type, category) values ($1, 'expense', 'Initial Setup')", [uid(15)]);
  await q("insert into transactions(user_id, type, category, is_sample) values ($1, 'expense', 'Food', true)", [uid(15)]);
  assert.equal((await profile(10)).is_pro, false);
  check('client claim without a real expense: not_qualified; setup/sample rows do not qualify');

  await asUser(15);
  await q("insert into transactions(user_id, type, category) values ($1, 'expense', 'Groceries')", [uid(15)]);
  let p10 = await profile(10);
  assert.equal(p10.is_pro, true);
  assert.ok(new Date(p10.referral_pro_until) > new Date(Date.now() + 13.9 * 86400000));
  await asOwner();
  assert.equal((await one('select referrer_reward_days d from referral_redemptions where referee_id = $1', [uid(15)])).d, 14);
  assert.equal((await one("select coalesce(sum(points), 0)::int n from point_events where user_id = $1 and event_type = 'referral'", [uid(10)])).n, 200);
  assert.equal((await one('select count(*)::int n from net.calls')).n, 1);
  check('first real expense (server-observed insert) rewards the referrer 14 days + 200 points, one push');

  for (const n of [16, 17, 18]) {
    await asUser(n);
    assert.equal((await one("select public.redeem_referral('REF10') r")).r.status, 'linked');
    await q("insert into transactions(user_id, type, category) values ($1, 'expense', 'Coffee')", [uid(n)]);
  }
  await asOwner();
  const days = (await q('select referrer_reward_days d from referral_redemptions where referrer_id = $1 order by referrer_rewarded_at', [uid(10)])).map(r => r.d);
  assert.deepEqual(days, [14, 7, 7, 0]);
  check('referrer cap preserved: 14/7/7 then capped, counted from the durable log');

  // Shared installation evidence between referee and referrer screens the pair.
  await makeUser(19); await makeUser(20);
  await asOwner();
  await q("insert into creator_promo_risk_claims(user_id, email_hash, installation_hash, score) values ($1, $2, $3, 0), ($4, $5, $3, 0)",
    [uid(19), hash(191), hash(999), uid(20), hash(201)]);
  await asUser(20);
  assert.equal((await one("select public.redeem_referral('REF19') r")).r.status, 'linked');
  await q("insert into transactions(user_id, type, category) values ($1, 'expense', 'Coffee')", [uid(20)]);
  assert.equal((await profile(19)).is_pro, false);
  await asOwner();
  assert.equal((await one('select screen_reason r from referral_redemptions where referee_id = $1', [uid(20)])).r, 'shared_installation');
  check('self-controlled pair (same installation evidence) is recorded and never rewarded');

  // Mutual pairs: refused at link, and screened if an older link already exists.
  for (const n of [24, 25, 26, 27, 30, 31, 32]) await makeUser(n);
  await asUser(24);
  assert.equal((await one("select public.redeem_referral('REF25') r")).r.status, 'linked');
  await asUser(25);
  assert.equal((await one("select public.redeem_referral('REF24') r")).r.status, 'self');
  await asUser(26);
  assert.equal((await one("select public.redeem_referral('REF27') r")).r.status, 'linked');
  await asOwner();
  await q('update profiles set referred_by = $1, referral_reward_granted_at = now() where id = $2', [uid(26), uid(27)]);
  await asUser(26);
  await q("insert into transactions(user_id, type, category) values ($1, 'expense', 'Coffee')", [uid(26)]);
  assert.equal((await profile(27)).is_pro, false);
  await asOwner();
  assert.equal((await one('select screen_reason r from referral_redemptions where referee_id = $1', [uid(26)])).r, 'mutual_referral');
  check('a pair referring each other: refused at link, screened at reward');

  // Sweep reaches qualified referees even behind older ones who never qualify.
  await asUser(31);
  assert.equal((await one("select public.redeem_referral('REF30') r")).r.status, 'linked');
  await asUser(32);
  assert.equal((await one("select public.redeem_referral('REF30') r")).r.status, 'linked');
  await asOwner();
  await db.exec('set session_replication_role = replica');
  await q("insert into transactions(user_id, type, category) values ($1, 'expense', 'Coffee')", [uid(32)]);
  await db.exec('set session_replication_role = origin');
  assert.equal((await profile(30)).is_pro, false, 'expense landed before the trigger existed');
  await asService();
  assert.equal((await one('select public.sweep_pending_referrer_rewards(1) n')).n, 1);
  assert.equal((await profile(30)).is_pro, true);
  check('operator sweep rewards an already-qualified referee, not blocked by older unqualified ones');

  await asUser(15);
  await denied(() => q('select public.try_award_referrer_reward($1)', [uid(16)]), 'internal award is service-only');
  check('direct call of the internal award function is denied to clients');

  // ── P1 points Pro week ──────────────────────────────────────────────
  await makeUser(21, { anonymous: true });
  await asOwner();
  await q('insert into user_points(user_id, balance) values ($1, 5000)', [uid(21)]);
  await asUser(21);
  assert.equal((await one("select public.points_redeem('pro_week') r")).r.status, 'verification_required');
  assert.equal((await profile(21)).is_pro, false);
  check('points Pro week refused for an anonymous account');

  // ── W1 win-back cohort ──────────────────────────────────────────────
  await makeUser(22); await makeUser(23);
  await asUser(22);
  await q("update profiles set last_active_at = now() - interval '60 days' where id = $1", [uid(22)]);
  await asOwner();
  await q("insert into auth.sessions(user_id, updated_at) values ($1, now())", [uid(22)]);
  await q("update profiles set last_active_at = now() - interval '60 days' where id = $1", [uid(23)]);
  await q("update auth.users set last_sign_in_at = now() - interval '61 days' where id = $1", [uid(23)]);
  await asService();
  const cohort = (await q('select user_id from public.get_winback_cohort(now())')).map(r => r.user_id);
  assert.ok(!cohort.includes(uid(22)), 'active session beats a backdated last_active_at');
  assert.ok(cohort.includes(uid(23)), 'a genuinely dormant account is still in the cohort');
  check('win-back cohort: client-backdated last_active_at no longer qualifies an active user');

  // ── Creator programme ───────────────────────────────────────────────
  const issue = async (code, opts = {}) => {
    await asService();
    return (await one('select public.issue_creator_promo($1, $2, $3) r', ['Fixture creator', code,
      JSON.stringify({ offer_mode: 'gift', gift_enabled: true, status: 'active', ...opts })])).r;
  };
  const claim = async (n, { device = n, email = n, ip = null, code = 'GIFTCODE', delivery = 'gift' } = {}) => {
    await asService();
    return (await one('select public.redeem_creator_promo_screened($1,$2,$3,$4,$5,$6,$7) r',
      [uid(n), code, delivery, 'creator-trial-v1', hash(email), hash(device), ip === null ? null : hash(ip)])).r;
  };
  for (let n = 100; n <= 199; n++) await makeUser(n);

  // R2: shared trusted IP → review queue after the per-IP budget, not denial.
  await issue('GIFTCODE');
  const statuses = [];
  for (let n = 100; n < 112; n++) statuses.push((await claim(n, { ip: 777 })).status);
  assert.deepEqual(statuses.slice(0, 3), ['confirmed', 'confirmed', 'confirmed']);
  assert.ok(statuses.slice(3).every(s => s === 'review_required'), statuses.join(','));
  await asOwner();
  assert.equal((await one('select count(*)::int n from creator_promo_reviews')).n, 9);
  assert.equal((await profile(104)).is_pro, false);
  await asService();
  await q('select public.decide_creator_promo_review($1, true)', [uid(104)]);
  await q('select public.decide_creator_promo_review($1, false)', [uid(105)]);
  assert.equal((await claim(104, { ip: 777 })).status, 'confirmed');
  assert.equal((await claim(105, { ip: 777 })).status, 'trial_not_eligible');
  // An undecided review lapses after a day and the claim is re-evaluated.
  await asOwner();
  await q("update creator_promo_reviews set requested_at = now() - interval '25 hours' where user_id in ($1, $2)", [uid(106), uid(107)]);
  assert.equal((await claim(106, { ip: 777 })).status, 'review_required', 'same busy IP: queued again');
  assert.equal((await one('select requested_at > now() - interval \'1 minute\' fresh from creator_promo_reviews where user_id = $1', [uid(106)])).fresh, true);
  assert.equal((await claim(107)).status, 'confirmed', 'off that IP the lapsed review no longer blocks');
  assert.equal((await claim(108)).status, 'review_required', 'a fresh undecided review still holds');
  check('12 fresh identities on one trusted IP: 3 gifts, the rest queued for review; approve/deny works; undecided reviews lapse after a day');

  // R2: per-code hourly budget throttles (temporarily) without an IP signal.
  await asOwner();
  await q("update free_access_policy set value = '5' where key = 'creator_gift_hourly_per_code'");
  await issue('BURSTCODE');
  const burst = [];
  for (let n = 120; n < 127; n++) burst.push((await claim(n, { code: 'BURSTCODE' })).status);
  assert.deepEqual(burst, ['confirmed', 'confirmed', 'confirmed', 'confirmed', 'confirmed', 'throttled', 'throttled']);
  await asOwner();
  await q("update free_access_policy set value = '60' where key = 'creator_gift_hourly_per_code'");
  await q("update free_access_policy set value = '1' where key = 'creator_gift_daily_budget'");
  assert.equal((await claim(127, { code: 'BURSTCODE' })).status, 'throttled');
  await q("update free_access_policy set value = '300' where key = 'creator_gift_daily_budget'");
  assert.equal((await claim(127, { code: 'BURSTCODE' })).status, 'confirmed');
  check('per-code hourly and programme-wide daily gift budgets throttle temporarily, then recover');

  // R5: deletion does not reopen a spent seat.
  await issue('CAPONE', { redemption_limit: 1 });
  assert.equal((await claim(130, { code: 'CAPONE' })).status, 'confirmed');
  assert.equal((await claim(131, { code: 'CAPONE' })).status, 'exhausted');
  await asUser(130);
  await q('select public.delete_user_account()');
  assert.equal((await claim(131, { code: 'CAPONE' })).status, 'exhausted');
  await asService();
  const report = await one("select redeemed::int r from creator_promo_report where code = 'CAPONE'");
  assert.equal(report.r, 1);
  await asOwner();
  await assert.rejects(() => q("update creator_promo_codes set gift_days = 3 where code = 'CAPONE'"), /new code to change terms/);
  check('limit-1 code stays spent after the owner deletes their account; report and terms freeze use durable consumption');

  // R6: a scheduled gift unlocks nothing before its start.
  await issue('LATERGIFT', { starts_at: new Date(Date.now() + 90 * 86400000).toISOString(), gift_days: 7 });
  const later = await claim(140, { code: 'LATERGIFT' });
  assert.equal(later.status, 'confirmed');
  let p140 = await profile(140);
  assert.equal(p140.is_pro, false);
  assert.ok(new Date(p140.creator_pro_from) > new Date(Date.now() + 89 * 86400000));
  // A later RevenueCat write before the start must not unlock it either.
  await asService();
  await q("update profiles set subscription_status = 'inactive' where id = $1", [uid(140)]);
  await q('select public.activate_due_creator_gifts()');
  assert.equal((await profile(140)).is_pro, false);
  // Exact boundaries, inside one transaction so now() is fixed.
  await asOwner();
  await db.exec('begin');
  await q("update profiles set creator_pro_from = now(), creator_pro_until = now() + interval '7 days' where id = $1", [uid(140)]);
  p140 = await profile(140);
  await db.exec('commit');
  assert.equal(p140.is_pro, true, 'active exactly at the start instant');
  await db.exec('begin');
  await q("update profiles set is_pro = false, subscription_current_period_end = now(), creator_pro_from = now() - interval '7 days', creator_pro_until = now() where id = $1", [uid(140)]);
  p140 = await profile(140);
  await db.exec('commit');
  assert.equal(p140.is_pro, false, 'inactive exactly at the end instant');
  check('scheduled gift: no Pro before start (even after a billing write), active at start, inactive at end');

  // Gift following existing free access starts at that access's end.
  await asOwner();
  await q("update profiles set is_pro = true, subscription_status = 'active', referral_pro_until = now() + interval '10 days', subscription_current_period_end = now() + interval '10 days' where id = $1", [uid(141)]);
  await issue('AFTERGIFT', { gift_days: 7 });
  const after = await claim(141, { code: 'AFTERGIFT' });
  assert.ok(Math.abs(new Date(after.starts_at) - (Date.now() + 10 * 86400000)) < 60000);
  const p141 = await profile(141);
  assert.ok(new Date(p141.subscription_current_period_end) < new Date(Date.now() + 11 * 86400000), 'period not extended before the gift starts');
  // Once due, the backstop job (no other write needed) extends to the gift end.
  // Time travel without touching the row: move every window back 10 days and
  // the profile period with it, bypassing triggers as a clock would.
  await asOwner();
  await db.exec('set session_replication_role = replica');
  await q(`update profiles set referral_pro_until = now() - interval '1 minute',
    subscription_current_period_end = now() - interval '1 minute',
    creator_pro_from = now() - interval '1 minute', creator_pro_until = now() + interval '7 days' where id = $1`, [uid(141)]);
  await db.exec('set session_replication_role = origin');
  await asService();
  assert.equal((await one('select public.activate_due_creator_gifts() n')).n, 1);
  assert.equal((await profile(141)).is_pro, true);
  assert.ok(new Date((await profile(141)).subscription_current_period_end) > new Date(Date.now() + 6 * 86400000));
  check('gift after existing access: scheduled at its end, extended only once due');

  // Client writes cannot touch the gift window.
  await asUser(142);
  await q("update profiles set full_name = 'x' where id = $1", [uid(142)]);
  await asOwner();
  await q("grant update (creator_pro_from, creator_pro_until) on profiles to authenticated");
  await asUser(142);
  await q("update profiles set creator_pro_from = now() - interval '1 day', creator_pro_until = now() + interval '1 year' where id = $1", [uid(142)]);
  assert.equal((await profile(142)).creator_pro_until, null);
  assert.equal((await profile(142)).is_pro, false);
  check('client UPDATE of creator_pro_from/until is reverted even with a column grant');

  // R7: lapsed reservation is re-acquired (re-scored, re-reserved) on recovery.
  await issue('STORETRIAL', { offer_mode: 'renewing_trial', gift_enabled: false, apple_trial_verified: true,
    apple_code: 'STORETRIAL', apple_offer_reference: 'TRIAL1M', apple_product_id: 'stash.monthly', redemption_limit: 1 });
  assert.equal((await claim(150, { code: 'STORETRIAL', delivery: 'app_store' })).status, 'pending');
  await asOwner();
  await q("update creator_promo_risk_claims set claimed_at = now() - interval '2 days', reserved_at = now() - interval '2 days' where user_id = $1", [uid(150)]);
  await q("update creator_promo_redemptions set claimed_at = now() - interval '2 days', reserved_at = now() - interval '2 days' where user_id = $1", [uid(150)]);
  assert.equal((await claim(150, { code: 'STORETRIAL', delivery: 'app_store', device: 1500 })).status, 'pending');
  await asOwner();
  const rc150 = await one('select installation_hash h, reserved_at > now() - interval \'1 minute\' fresh from creator_promo_risk_claims where user_id = $1', [uid(150)]);
  assert.equal(rc150.fresh, true);
  assert.equal(rc150.h, hash(1500), 'changed installation identifier recorded on re-acquisition');
  const rd150 = await one("select reserved_at > now() - interval '1 minute' fresh, claimed_at < now() - interval '1 day' original from creator_promo_redemptions where user_id = $1", [uid(150)]);
  assert.deepEqual([rd150.fresh, rd150.original], [true, true]);
  // Another account re-using the recovered signals is screened again.
  await issue('OTHERGIFT');
  assert.equal((await claim(151, { code: 'OTHERGIFT', device: 1500 })).status, 'trial_not_eligible');
  check('lapsed checkout recovery re-reserves capacity and risk (new identifiers recorded); signal reuse is blocked again');

  // Last seat taken while the first reservation had lapsed → recovery is exhausted,
  // but the original claim time still attributes a delayed receipt.
  await issue('LASTSEAT', { offer_mode: 'renewing_trial', gift_enabled: false, apple_trial_verified: true,
    apple_code: 'LASTSEAT', apple_offer_reference: 'SEAT1M', apple_product_id: 'stash.monthly', redemption_limit: 1 });
  assert.equal((await claim(152, { code: 'LASTSEAT', delivery: 'app_store' })).status, 'pending');
  await asOwner();
  await q("update creator_promo_redemptions set claimed_at = now() - interval '2 days', reserved_at = now() - interval '2 days' where user_id = $1", [uid(152)]);
  await q("update creator_promo_risk_claims set claimed_at = now() - interval '2 days', reserved_at = now() - interval '2 days' where user_id = $1", [uid(152)]);
  assert.equal((await claim(153, { code: 'LASTSEAT', delivery: 'app_store' })).status, 'pending');
  assert.equal((await claim(152, { code: 'LASTSEAT', delivery: 'app_store' })).status, 'exhausted');
  await asService();
  const start = new Date(Date.now() - 36 * 3600000);
  const mode = (await one('select public.confirm_creator_store_promo($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) m',
    [uid(152), 'SEAT1M', 'stash.monthly', 'ev-late', 'tx-late', start.toISOString(),
     new Date(start.getTime() + 30 * 86400000).toISOString(), 'APP_STORE', 'orig-late', false])).m;
  assert.equal(mode, 'renewing_trial', 'a delayed real receipt still confirms against the original claim');
  const again = (await one('select public.confirm_creator_store_promo($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) m',
    [uid(152), 'SEAT1M', 'stash.monthly', 'ev-late-2', 'tx-other', start.toISOString(),
     new Date(start.getTime() + 30 * 86400000).toISOString(), 'APP_STORE', 'orig-other', false])).m;
  assert.equal(again, null, 'a second transaction never re-confirms or extends');
  check('last seat: lapsed reservation loses it on recovery; delayed receipt still attributed; no double confirm');

  // Confirmed gift retry never extends.
  const first = await claim(160, { code: 'OTHERGIFT' });
  const retry = await claim(160, { code: 'OTHERGIFT' });
  assert.equal(first.pro_until, retry.pro_until);
  check('confirmed gift retry returns the same window');

  // Unverified / anonymous creator claims and the legacy RPC stay inert.
  await makeUser(200, { anonymous: true });
  assert.equal((await claim(200, { code: 'OTHERGIFT' })).status, 'verification_required');
  await asUser(171);
  assert.equal((await one("select public.redeem_creator_promo('OTHERGIFT','gift',null) r")).r.status, 'update_required');
  await denied(() => q("select public.redeem_creator_promo_unchecked('OTHERGIFT','gift',null)"), 'unchecked is internal');
  await denied(() => q("select public.redeem_creator_promo_screened($1,'OTHERGIFT','gift',null,$2,$3,null)", [uid(171), hash(1), hash(2)]), 'screened is service-only');
  check('anonymous creator claim refused; legacy RPC inert; internal RPCs denied to clients');

  // Observability: decisions are logged without identities.
  await asService();
  const mon = await q("select decision, decisions::int n from creator_promo_abuse_monitor where code = 'GIFTCODE' order by decision");
  assert.ok(mon.some(r => r.decision === 'review_required' && r.n >= 9));
  const early = (await q("select decision from creator_promo_abuse_monitor where code = 'OTHERGIFT'")).map(r => r.decision);
  assert.ok(early.includes('verification_required'), early.join(','));
  check('operator monitor shows per-code decisions, including early rejections');

  console.log(`\n${passed} checks passed`);
} catch (error) {
  console.error(`FAILED after ${passed} checks:`, error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
