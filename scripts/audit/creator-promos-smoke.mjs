// Rehearses supabase/migrations/20260909190000_creator_promos.sql end to end in
// PGlite: gifts, renewing trials, store confirmation, reporting and privacy.
//   PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/creator-promos-smoke.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const DAY = 86400000;
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const query = async (sql, args = []) => (await db.query(sql, args)).rows;
const asUser = async n => {
  await db.exec('reset role; set role authenticated');
  await query("select set_config('request.jwt.claim.sub',$1,false)", [uid(n)]);
};
const asService = () => db.exec('reset role; set role service_role');
const TERMS = 'creator-trial-v1';
const redeem = async (code, delivery = 'gift', terms = TERMS) =>
  (await query('select redeem_creator_promo($1,$2,$3) r', [code, delivery, terms]))[0].r;
const issue = async (code, options = {}) => (await query('select issue_creator_promo($1,$2,$3) r', ['Creator', code, JSON.stringify(options)]))[0].r;
const gift = (code, options = {}) => issue(code, { offer_mode: 'gift', gift_enabled: true, status: 'active', ...options });
const confirm = (values) => query('select confirm_creator_store_promo($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ok', values);
const at = (offsetMs) => new Date(Date.now() + offsetMs).toISOString();
const isPro = async n => (await query('select is_pro from profiles where id=$1', [uid(n)]))[0].is_pro;
const monthExact = async r => (await query("select ($1::timestamptz + interval '1 month') = $2::timestamptz ok", [r.starts_at, r.pro_until]))[0].ok;
try {
  await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
    create schema auth; grant usage on schema auth to authenticated,anon,service_role;
    create function auth.uid() returns uuid language sql as
      'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
    create table auth.users(id uuid primary key, created_at timestamptz default now(), is_anonymous boolean default false);
    create table profiles(id uuid primary key references auth.users, created_at timestamptz default now(),
      is_pro boolean default false, subscription_tier text default 'free', subscription_status text,
      subscription_current_period_end timestamptz, pro_plan text);
    grant select,update on profiles to authenticated;
    create function guard_existing() returns trigger language plpgsql as $$begin
      if current_user = 'authenticated' then
        new.is_pro := old.is_pro; new.subscription_current_period_end := old.subscription_current_period_end;
      end if; return new; end$$;
    create trigger trg_guard_profile_entitlement before update on profiles for each row execute function guard_existing();`);
  await db.exec(await readFile(new URL('../../supabase/migrations/20260909190000_creator_promos.sql', import.meta.url), 'utf8'));
  for (let n = 1; n <= 20; n++) {
    await query('insert into auth.users(id) values($1)', [uid(n)]);
    await query('insert into profiles(id) values($1)', [uid(n)]);
  }

  // ── Gifts: one calendar month, one per account, capped, private ──────────
  const code = await gift('MAYA', { redemption_limit: 1 });
  assert.equal(code.offer_mode, 'gift');
  await gift('MORE');
  await asUser(1);
  const g = await redeem('  maya ');
  assert.equal(g.status, 'confirmed');
  assert.equal(g.offer_mode, 'gift');
  assert.equal(await monthExact(g), true, 'gift is exactly one calendar month');
  assert.ok(Date.parse(g.pro_until) - Date.parse(g.starts_at) >= 28 * DAY, 'at least 28 days');
  assert.equal((await redeem('MORE')).pro_until, g.pro_until, 'one gift per account across codes');
  await asUser(2);
  assert.equal((await redeem('MAYA')).status, 'exhausted');
  await assert.rejects(query('select * from creator_promo_codes'), /permission denied/);
  await assert.rejects(issue('FORGED'), /permission denied/);
  for (const view of ['creator_promo_report', 'creator_trial_report', 'creator_trial_outcomes']) {
    await assert.rejects(query(`select * from ${view}`), /permission denied/, `${view} is private`);
  }
  await assert.rejects(query('select * from creator_subscription_events'), /permission denied/);
  await query("update profiles set creator_pro_until=now()+interval '100 years' where id=$1", [uid(2)]);
  assert.equal((await query('select creator_pro_until from profiles where id=$1', [uid(2)]))[0].creator_pro_until, null, 'clients cannot write the gift window');

  await db.exec('reset role');
  await query("update profiles set is_pro=true,subscription_current_period_end=now()+interval '21 days' where id=$1", [uid(3)]);
  await asUser(3);
  const stacked = await redeem('MORE');
  assert.ok(Date.parse(stacked.pro_until) > Date.now() + (21 + 27) * DAY, 'gift month stacks after an existing promotion');
  await db.exec('reset role');
  await query("update profiles set is_pro=false,subscription_status='inactive',subscription_current_period_end=now()-interval '1 day' where id=$1", [uid(3)]);
  assert.equal(await isPro(3), true, 'billing expiry cannot erase an active gift');
  await query("update profiles set creator_pro_until=now()-interval '1 day',is_pro=false,subscription_current_period_end=now()-interval '1 day' where id=$1", [uid(3)]);
  assert.equal(await isPro(3), false, 'expired gift does not revive access');

  for (const [n, plan, end] of [[4, 'monthly', "now()+interval '10 days'"], [5, 'lifetime', 'null']]) {
    await query(`update profiles set is_pro=true,pro_plan=$1,subscription_current_period_end=${end} where id=$2`, [plan, uid(n)]);
    await asUser(n);
    assert.equal((await redeem('MORE')).status, 'already_pro');
    await db.exec('reset role');
  }
  await query("update auth.users set created_at=now()-interval '31 days' where id=$1", [uid(6)]);
  await asUser(6);
  assert.equal((await redeem('MORE')).status, 'not_eligible', 'fresh profile date cannot bypass account age');
  await db.exec('reset role');
  await query('update auth.users set is_anonymous=true where id=$1', [uid(7)]);
  await asUser(7); assert.equal((await redeem('MORE')).status, 'unauthenticated');
  await asUser(8);
  for (let i = 0; i < 10; i++) assert.equal((await redeem('WRONG')).status, 'invalid_code');
  assert.equal((await redeem('MORE')).status, 'rate_limited');

  // ── Native gift (App Store offer with auto-renew disabled) ───────────────
  await db.exec('reset role');
  await gift('APPLEGIFT', { gift_enabled: false, apple_code: 'APPLEGIFT', apple_offer_reference: 'GIFT1M', apple_product_id: 'pro_monthly', apple_no_renew_verified: true });
  await asUser(9);
  assert.equal((await redeem('APPLEGIFT', 'gift')).status, 'platform_unavailable', 'server gift not enabled on this code');
  const nativeGift = await redeem('APPLEGIFT', 'app_store');
  assert.equal(nativeGift.status, 'pending');
  assert.equal(nativeGift.apple_code, 'APPLEGIFT');
  assert.equal(nativeGift.product_id, 'pro_monthly');
  assert.equal((await redeem('MORE')).status, 'already_claimed');
  assert.equal(await isPro(9), false, 'opening the store grants nothing');
  const monthArgs = [uid(9), 'GIFT1M', 'pro_monthly', 'event-1', 'transaction-1', at(0), at(30 * DAY), 'APP_STORE', 'orig-1', false];
  await assert.rejects(confirm(monthArgs), /permission denied/, 'client cannot confirm');
  await db.exec('reset role');
  await query("update creator_promo_codes set status='paused' where code='APPLEGIFT'");
  await asService();
  assert.equal((await confirm(monthArgs.map((v, i) => i === 1 ? 'WRONG' : v)))[0].ok, false, 'wrong offer');
  assert.equal((await confirm(monthArgs.map((v, i) => i === 6 ? at(14 * DAY) : v)))[0].ok, false, 'a fortnight is not the promised month');
  assert.equal((await confirm(monthArgs.map((v, i) => i === 6 ? at(27 * DAY) : v)))[0].ok, false, '27 days rejected');
  assert.equal((await confirm(monthArgs.map((v, i) => i === 6 ? at(32 * DAY) : v)))[0].ok, false, '32 days rejected');
  assert.equal((await confirm(monthArgs.map((v, i) => i === 7 ? 'PLAY_STORE' : v)))[0].ok, false, 'wrong store');
  assert.equal((await confirm(monthArgs))[0].ok, true, 'late confirmation survives pause');
  assert.equal((await confirm(monthArgs))[0].ok, true, 'retries idempotent');
  await asUser(9);
  const confirmedGift = (await query('select my_creator_promo() r'))[0].r;
  assert.equal(confirmedGift.status, 'confirmed');
  assert.equal(confirmedGift.offer_mode, 'gift');
  await asUser(10); assert.equal((await query('select my_creator_promo() r'))[0].r.status, 'none', 'account isolation');

  await db.exec('reset role');
  await query("update creator_promo_codes set status='active' where code='APPLEGIFT'");
  await asUser(12); assert.equal((await redeem('APPLEGIFT', 'app_store')).status, 'pending');
  await asService();
  assert.equal((await confirm(monthArgs.map((v, i) => i === 0 ? uid(12) : i === 3 ? 'different-event' : v)))[0].ok, false,
    'same store transaction cannot credit another account or cause endless webhook retries');
  // Sandbox: a compressed month is accepted only when the webhook flags it.
  assert.equal((await confirm([uid(12), 'GIFT1M', 'pro_monthly', 'sb-event', 'sb-tx', at(0), at(5 * 60000), 'APP_STORE', 'sb-orig', false]))[0].ok, false);
  assert.equal((await confirm([uid(12), 'GIFT1M', 'pro_monthly', 'sb-event', 'sb-tx', at(0), at(5 * 60000), 'APP_STORE', 'sb-orig', true]))[0].ok, true, 'flagged sandbox event confirms');
  assert.equal((await confirm([uid(12), 'GIFT1M', 'pro_monthly', 'sb-event-2', 'sb-tx-2', at(0), at(0), 'APP_STORE', 'sb-orig', true]))[0].ok, false, 'empty window never confirms');

  // ── Renewing trial (default mode): terms gate, both stores, reporting ────
  await db.exec('reset role');
  const trial = await issue('JSMCC', { status: 'active', apple_code: 'JSMCC', apple_offer_reference: 'CREATOR1M',
    apple_product_id: 'pro_monthly', apple_trial_verified: true,
    play_product_id: 'pro_monthly', play_option_id: 'creator-trial', play_offer_id: 'creator-1m', play_trial_verified: true });
  assert.equal(trial.offer_mode, 'renewing_trial');
  await assert.rejects(issue('BADTRIAL', { status: 'active', gift_enabled: true }), /check constraint/, 'trial mode cannot enable a gift');
  await assert.rejects(issue('BADTRIAL', { status: 'active' }), /check constraint/, 'trial cannot activate without a verified store');
  await asUser(13);
  assert.equal((await redeem('JSMCC', 'app_store', null)).status, 'update_required', 'old clients that cannot show terms are refused');
  assert.equal((await redeem('JSMCC', 'app_store', 'creator-trial-v0')).status, 'update_required');
  assert.equal((await redeem('JSMCC', 'gift')).status, 'platform_unavailable', 'a trial is never a server gift');
  const appleTrial = await redeem('JSMCC', 'app_store');
  assert.equal(appleTrial.status, 'pending');
  assert.equal(appleTrial.offer_mode, 'renewing_trial');
  assert.equal(appleTrial.product_id, 'pro_monthly');
  assert.equal(await isPro(13), false, 'nothing granted before the store confirms');
  await asUser(14);
  const playTrial = await redeem('JSMCC', 'play_store');
  assert.equal(playTrial.status, 'pending');
  assert.equal(playTrial.play_option_id, 'creator-trial');
  await asService();
  const t13 = [uid(13), 'CREATOR1M', 'pro_monthly', 'ev-13', 'tx-13', at(0), at(31 * DAY), 'APP_STORE', 'orig-13', false];
  assert.equal((await confirm(t13.map((v, i) => i === 7 ? 'PLAY_STORE' : v)))[0].ok, false, 'App Store claim rejects Play receipts');
  assert.equal((await confirm(t13))[0].ok, true);
  const t14 = [uid(14), 'creator-1m', 'pro_monthly', 'ev-14', 'tx-14', at(0), at(30 * DAY), 'PLAY_STORE', 'orig-14', false];
  assert.equal((await confirm(t14.map((v, i) => i === 1 ? 'CREATOR1M' : v)))[0].ok, false, 'Play claim requires the Play offer id');
  assert.equal((await confirm(t14))[0].ok, true);
  const record = (values) => query('select record_creator_subscription_event($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ok', values);
  assert.equal((await record([uid(13), 'ev-13', 'APP_STORE', 'orig-13', 'pro_monthly', 'INITIAL_PURCHASE', at(0), at(0), 0, null]))[0].ok, true);
  assert.equal((await record([uid(13), 'ev-13-cancel', 'APP_STORE', 'orig-13', 'pro_monthly', 'CANCELLATION', at(3 * DAY), at(0), 0, 'UNSUBSCRIBE']))[0].ok, true);
  assert.equal((await record([uid(14), 'ev-14-renew', 'PLAY_STORE', 'orig-14', 'pro_monthly', 'RENEWAL', at(30 * DAY), at(30 * DAY), 6.99, null]))[0].ok, true);
  assert.equal((await record([uid(15), 'ev-15', 'APP_STORE', 'orig-15', 'pro_monthly', 'RENEWAL', at(0), at(0), 6.99, null]))[0].ok, false, 'events from non-trial users are not retained');
  assert.equal((await record([uid(9), 'ev-9', 'APP_STORE', 'orig-1', 'pro_monthly', 'RENEWAL', at(0), at(0), 6.99, null]))[0].ok, false, 'gift claims produce no trial events');
  const report = (await query("select * from creator_trial_report where code='JSMCC'"))[0];
  assert.equal(Number(report.trials_started), 2);
  assert.equal(Number(report.cancelled_during_trial), 1);
  assert.equal(Number(report.paid_conversions), 1);
  assert.equal(Number(report.trials_in_progress), 1);
  await asUser(13);
  assert.equal((await query('select my_creator_promo() r'))[0].r.status, 'confirmed');

  // ── Claimed terms are frozen; distribution controls stay editable ────────
  await db.exec('reset role');
  await assert.rejects(query("update creator_promo_codes set apple_product_id='pro_yearly' where code='JSMCC'"), /Create a new code/);
  await assert.rejects(query("update creator_promo_codes set offer_mode='gift', apple_trial_verified=false, play_trial_verified=false, gift_enabled=true where code='JSMCC'"), /Create a new code/);
  await query("update creator_promo_codes set status='paused', redemption_limit=5 where code='JSMCC'");
  await asUser(16); assert.equal((await redeem('JSMCC', 'app_store')).status, 'unavailable', 'paused codes stop new claims');

  // ── Atomicity, offer dates, issuance rollback ────────────────────────────
  await db.exec('reset role');
  await db.exec(`create function fail_grant() returns trigger language plpgsql as $$begin
    if new.id = '${uid(10)}' then raise exception 'test rollback'; end if; return new; end$$;
    create trigger fail_grant before update on profiles for each row execute function fail_grant();`);
  await asUser(10);
  await assert.rejects(redeem('MORE'), /test rollback/);
  assert.equal((await query('select my_creator_promo() r'))[0].r.status, 'none', 'failed grant rolls back claim');
  await db.exec('reset role; drop trigger fail_grant on profiles');
  await gift('FUTURE', { starts_at: at(DAY) });
  await gift('EXPIRED', { starts_at: at(-2 * DAY), expires_at: at(-DAY) });
  await asUser(11);
  assert.equal((await redeem('FUTURE')).status, 'unavailable');
  assert.equal((await redeem('EXPIRED')).status, 'unavailable');
  await db.exec('reset role');
  const before = (await query('select count(*)::int n from creator_partners'))[0].n;
  await assert.rejects(issue('MAYA'), /duplicate key/);
  await assert.rejects(gift('BROKEN', { apple_code: 'BROKEN', apple_no_renew_verified: true }), /check constraint/);
  assert.equal((await query('select count(*)::int n from creator_partners'))[0].n, before, 'issuance rolls back on duplicate/bad config');
  const promoReport = (await query('select * from creator_promo_report where id=$1', [code.code_id]))[0];
  assert.equal(Number(promoReport.redeemed), 1);
  assert.equal(promoReport.offer_mode, 'gift');
  console.log('PASS: creator issuance, one-month gifts, renewing trials (App Store + Play), terms gate, replay, limits, private tables/RPCs/views, rate limiting, account age, anonymous denial, offer dates, existing promo stacking, paid/lifetime protection, webhook protection, month-length + sandbox confirmation rules, frozen claimed terms, trial reporting, account isolation and atomic rollback.');
} finally { await db.close(); }
