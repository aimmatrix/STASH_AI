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
// 20260914010000 renamed the implementation to redeem_creator_promo_unchecked and
// left redeem_creator_promo as an update_required stub for old app builds, so
// rehearsing the old name proved nothing about production. Only the service-role
// screened wrapper may call this in production; the harness grants it to
// authenticated below to exercise the inner logic without the risk tables.
const redeem = async (code, delivery = 'gift', terms = TERMS) =>
  (await query('select redeem_creator_promo_unchecked($1,$2,$3) r', [code, delivery, terms]))[0].r;
const issue = async (code, options = {}) => (await query('select issue_creator_promo($1,$2,$3) r', ['Creator', code, JSON.stringify(options)]))[0].r;
const gift = (code, options = {}) => issue(code, { offer_mode: 'gift', gift_enabled: true, status: 'active', ...options });
const confirm = async (values) => (await query('select confirm_creator_store_promo($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) mode', values))[0].mode;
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
    create table recurring_payments(id serial primary key, user_id uuid references auth.users,
      name text, amount numeric, source text);
    grant select,update on profiles to authenticated;
    create function guard_existing() returns trigger language plpgsql as $$begin
      if current_user = 'authenticated' then
        new.is_pro := old.is_pro; new.subscription_current_period_end := old.subscription_current_period_end;
      end if; return new; end$$;
    create trigger trg_guard_profile_entitlement before update on profiles for each row execute function guard_existing();`);
  await db.exec(await readFile(new URL('../../supabase/migrations/20260909190000_creator_promos.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/20260919134520_creator_promo_prelaunch_gift.sql', import.meta.url), 'utf8'));
  await db.exec(`reset role;
    drop function public.redeem_creator_promo(text,text,text);
    grant execute on function public.redeem_creator_promo_unchecked(text,text,text) to authenticated;`);
  for (let n = 1; n <= 25; n++) {
    await query('insert into auth.users(id) values($1)', [uid(n)]);
    await query('insert into profiles(id) values($1)', [uid(n)]);
  }

  // ── Program launch: a store trial waits, a gift is banked ──────────────
  // The shipped migration pins the launch to 1 October 2026 UTC. Check that
  // once, then rehearse before/at/after-launch on an isolated test clock: the
  // launch moves to a fixed instant ten days from now, so this result never
  // depends on the date the harness runs. Production time semantics are unchanged.
  await db.exec('reset role');
  assert.equal(new Date((await query('select public.creator_promos_launch_at() t'))[0].t).toISOString(),
    '2026-10-01T00:00:00.000Z', 'the shipped launch boundary is exactly 1 October UTC');
  const LAUNCH_AT = new Date(Math.ceil((Date.now() + 10 * DAY) / 1000) * 1000).toISOString();
  const BEFORE_LAUNCH = new Date(Date.parse(LAUNCH_AT) - 1000).toISOString();
  await db.exec(`create or replace function public.creator_promos_launch_at() returns timestamptz
    language sql immutable set search_path = '' as 'select timestamptz ''${LAUNCH_AT}''';`);
  await asService();
  const launch = await gift('LAUNCH');
  const launchRow = (await query('select starts_at from creator_promo_codes where id=$1', [launch.code_id]))[0];
  assert.equal(new Date(launchRow.starts_at).toISOString(), LAUNCH_AT,
    'creator codes start when the all-Pro promotion ends');
  assert.equal((await query(
    'select starts_at > $2::timestamptz and starts_at <= $3::timestamptz ok from creator_promo_codes where id=$1',
    [launch.code_id, BEFORE_LAUNCH, LAUNCH_AT],
  ))[0].ok, true, 'the launch boundary is exact to the second');
  // A store trial still cannot be queued: Apple and Google begin the free month
  // the instant the code is accepted, so redeeming one now would spend it inside
  // the all-Pro promotion, while Stash is free anyway.
  await issue('LAUNCHTRIAL', { offer_mode: 'renewing_trial', status: 'active',
    apple_code: 'LAUNCHTRIAL', apple_offer_reference: 'CREATOR1M',
    apple_product_id: 'pro_monthly', apple_trial_verified: true });
  await asUser(21);
  const storeEarly = await redeem('LAUNCHTRIAL', 'app_store');
  assert.equal(storeEarly.status, 'not_started', 'a store trial cannot be queued before launch');
  assert.equal(new Date(storeEarly.starts_at).toISOString(), LAUNCH_AT);
  await asService();
  assert.equal((await query('select count(*)::int n from creator_promo_redemptions'))[0].n, 0,
    'checking a store code early never reserves a seat or grants Pro');

  // A gift is a server-owned window, so it is claimed now and banked for the
  // start date. This claimer is promo-shaped: free Pro until the promotion ends.
  await db.exec('reset role');
  await query(`update profiles set is_pro=true, subscription_status='active',
    subscription_current_period_end=$2::timestamptz where id=$1`, [uid(22), LAUNCH_AT]);
  await asUser(22);
  const banked = await redeem('LAUNCH');
  assert.equal(banked.status, 'confirmed', 'a gift is claimable before the program opens');
  assert.equal(new Date(banked.starts_at).toISOString(), LAUNCH_AT,
    'the banked month starts when the promotion ends, not on the day it was claimed');
  assert.equal(await monthExact(banked), true, 'a banked gift is still exactly one calendar month');
  await db.exec('reset role');
  assert.equal(new Date((await query('select creator_pro_until c from profiles where id=$1', [uid(22)]))[0].c).toISOString(),
    new Date(banked.pro_until).toISOString(),
    'the window is written at claim time, so nothing has to run on launch day');

  // Without any existing access the code's own start date still floors it.
  await asUser(23);
  assert.equal(new Date((await redeem('LAUNCH')).starts_at).toISOString(), LAUNCH_AT,
    "the code's start date floors the window even with no access to stack behind");

  // iOS always asks for the App Store; a gift code with no verified Apple offer
  // is served as the in-app gift rather than refused as platform_unavailable.
  await asUser(25);
  const android = await redeem('LAUNCH', 'play_store');
  assert.equal(android.status, 'confirmed', 'an Android device asking for Google Play gets the gift');
  assert.equal(android.delivery, 'gift', 'with no Play offer, product or option configured on the code');
  assert.equal(new Date(android.starts_at).toISOString(), LAUNCH_AT,
    'and the same banked start date as iPhone');
  await asUser(24);
  const resolved = await redeem('LAUNCH', 'app_store');
  assert.equal(resolved.status, 'confirmed', 'an iPhone asking for the App Store still gets the gift');
  assert.equal(resolved.delivery, 'gift', 'and it is recorded as a gift, whatever the caller asked for');
  assert.equal((await redeem('LAUNCH', 'app_store')).status, 'confirmed',
    'so re-entering the same code from the same phone recovers the claim');
  await db.exec('reset role');
  assert.equal((await query("select creator_promo_effective_delivery('LAUNCH','app_store') d"))[0].d, 'gift');
  assert.equal((await query("select creator_promo_effective_delivery('LAUNCH','play_store') d"))[0].d, 'gift',
    'Android sends play_store and is served the same gift');
  assert.equal((await query("select creator_promo_effective_delivery('LAUNCHTRIAL','app_store') d"))[0].d, 'app_store',
    'a store trial is never rewritten to a gift');
  const banking = (await query("select offer_windows_active a, offer_windows_scheduled s from creator_promo_report where code='LAUNCH'"))[0];
  assert.equal(Number(banking.s), 4, 'banked months report as scheduled');
  assert.equal(Number(banking.a), 0, 'and never as already running');

  const clamped = await gift('EARLY', { starts_at: BEFORE_LAUNCH });
  assert.equal(new Date((await query(
    'select starts_at from creator_promo_codes where id=$1', [clamped.code_id],
  ))[0].starts_at).toISOString(), LAUNCH_AT,
  'the server clamps a trusted RPC call that asks for an early start');
  await assert.rejects(query(
    'update creator_promo_codes set starts_at=$2::timestamptz where id=$1',
    [clamped.code_id, BEFORE_LAUNCH],
  ), /creator_program_launch/, 'the table constraint rejects direct early writes');
  await query('update creator_promo_codes set starts_at=$2::timestamptz where id=$1', [clamped.code_id, LAUNCH_AT]);
  assert.equal(new Date((await query('select starts_at from creator_promo_codes where id=$1', [clamped.code_id]))[0].starts_at)
    .toISOString(), LAUNCH_AT, 'and accepts a start exactly at launch');
  // The rest of this end-to-end rehearsal exercises post-launch behavior.
  await db.exec(`reset role;
    create or replace function public.creator_promos_launch_at() returns timestamptz
    language sql immutable set search_path = '' as 'select timestamptz ''2000-01-01 00:00:00+00''';`);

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

  // ── The payer guard does not depend on profiles.pro_plan ────────────────
  // pro_plan shipped 2026-09-07 unbackfilled and is null for ~all existing Pro
  // accounts, so a guard resting on it alone lets a real subscriber take a gift
  // — and the resulting creator_pro_until window is then re-asserted against
  // every writer, surviving even a refund.
  await db.exec('reset role');
  await query("update profiles set is_pro=true,pro_plan=null,subscription_current_period_end=now()+interval '330 days' where id=$1", [uid(17)]);
  await query("insert into recurring_payments(user_id,name,source) values($1,'Stash AI Pro','stash_pro')", [uid(17)]);
  await asUser(17);
  assert.equal((await redeem('MORE')).status, 'already_pro', 'a billed subscriber with a null pro_plan is still protected');
  await db.exec('reset role');
  assert.equal((await query('select creator_pro_until, subscription_current_period_end from profiles where id=$1', [uid(17)]))[0].creator_pro_until, null,
    'the blocked gift wrote nothing at all');
  // A stored entitlement further out than the gift is never shortened.
  await query("update profiles set is_pro=false,subscription_current_period_end=now()+interval '200 days' where id=$1", [uid(18)]);
  await asUser(18);
  const late = await redeem('MORE');
  assert.equal(late.status, 'confirmed');
  await db.exec('reset role');
  assert.ok(Date.parse((await query('select subscription_current_period_end e from profiles where id=$1', [uid(18)]))[0].e) > Date.now() + 199 * DAY,
    'a gift never shortens a longer stored entitlement');

  // ── A pending store hand-off holds a seat against the cap ───────────────
  await gift('CAPPED', { gift_enabled: false, apple_code: 'CAPPED', apple_offer_reference: 'GIFT1M',
    apple_product_id: 'pro_monthly', apple_no_renew_verified: true, redemption_limit: 1 });
  await asUser(19);
  assert.equal((await redeem('CAPPED', 'app_store')).status, 'pending');
  await asUser(20);
  assert.equal((await redeem('CAPPED', 'app_store')).status, 'exhausted',
    'an unconfirmed reservation consumes the cap, so a viral code cannot overshoot it');
  await asUser(19);
  assert.equal((await redeem('CAPPED', 'app_store')).status, 'pending',
    'the seat holder can re-check their own claim at a full cap instead of being told exhausted');
  // Eligibility is settled at the first claim: finishing a store hand-off after
  // day 30 re-checks the same claim and must not be refused as not_eligible.
  await db.exec('reset role');
  await query("update auth.users set created_at=now()-interval '31 days' where id=$1", [uid(19)]);
  await asUser(19);
  assert.equal((await redeem('CAPPED', 'app_store')).status, 'pending', 'a claim made in time can be finished after day 30');
  assert.equal((await redeem('MORE')).status, 'already_claimed', 'but no new code can be started');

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
  assert.equal(await confirm(monthArgs.map((v, i) => i === 1 ? 'WRONG' : v)), null, 'wrong offer');
  assert.equal(await confirm(monthArgs.map((v, i) => i === 6 ? at(14 * DAY) : v)), null, 'a fortnight is not the promised month');
  assert.equal(await confirm(monthArgs.map((v, i) => i === 6 ? at(27 * DAY) : v)), null, '27 days rejected');
  assert.equal(await confirm(monthArgs.map((v, i) => i === 6 ? at(32 * DAY) : v)), null, '32 days rejected');
  assert.equal(await confirm(monthArgs.map((v, i) => i === 7 ? 'PLAY_STORE' : v)), null, 'wrong store');
  assert.equal(await confirm(monthArgs), 'gift', 'late confirmation survives pause, and reports its mode');
  assert.equal(await confirm(monthArgs), 'gift', 'retries idempotent');
  await asUser(9);
  const confirmedGift = (await query('select my_creator_promo() r'))[0].r;
  assert.equal(confirmedGift.status, 'confirmed');
  assert.equal(confirmedGift.offer_mode, 'gift');
  await asUser(10); assert.equal((await query('select my_creator_promo() r'))[0].r.status, 'none', 'account isolation');

  await db.exec('reset role');
  await query("update creator_promo_codes set status='active' where code='APPLEGIFT'");
  await asUser(12); assert.equal((await redeem('APPLEGIFT', 'app_store')).status, 'pending');
  await asService();
  assert.equal(await confirm(monthArgs.map((v, i) => i === 0 ? uid(12) : i === 3 ? 'different-event' : v)), null,
    'same store transaction cannot credit another account or cause endless webhook retries');
  // Sandbox: a compressed month is accepted only when the webhook flags it.
  assert.equal(await confirm([uid(12), 'GIFT1M', 'pro_monthly', 'sb-event', 'sb-tx', at(0), at(5 * 60000), 'APP_STORE', 'sb-orig', false]), null);
  // A zero-length window is refused on its own merits, so assert it on a claim
  // that is still UNconfirmed — asserting it after a successful confirm would
  // pass via the already-confirmed branch no matter what the check did.
  assert.equal(await confirm([uid(12), 'GIFT1M', 'pro_monthly', 'sb-ev-0', 'sb-tx-0', at(0), at(0), 'APP_STORE', 'sb-orig', true]), null, 'empty window never confirms');
  assert.equal(await confirm([uid(12), 'GIFT1M', 'pro_monthly', 'sb-event', 'sb-tx', at(0), at(5 * 60000), 'APP_STORE', 'sb-orig', true]), 'gift', 'flagged sandbox event confirms');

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
  assert.equal(await confirm(t13.map((v, i) => i === 7 ? 'PLAY_STORE' : v)), null, 'App Store claim rejects Play receipts');
  assert.equal(await confirm(t13), 'renewing_trial', 'a trial reports its mode, so the webhook keeps sending its purchase email');
  // What RevenueCat really sends for a Play SubscriptionOption purchase: the
  // product as `<subscription_id>:<base_plan_id>` and NO offer code (that field
  // is a Play promotion code). Both must still confirm the Android trial.
  const t14 = [uid(14), null, 'pro_monthly:monthly-base', 'ev-14', 'tx-14', at(0), at(30 * DAY), 'PLAY_STORE', 'orig-14', false];
  assert.equal(await confirm(t14.map((v, i) => i === 1 ? 'CREATOR1M' : v)), null, 'a present Play code must still match the offer id');
  assert.equal(await confirm(t14.map((v, i) => i === 2 ? 'pro_yearly:annual' : v)), null, 'a different Play subscription never confirms');
  assert.equal(await confirm(t14.map((v, i) => i === 1 ? 'Creator-1M' : v)), 'renewing_trial', 'matching offer id (case-free) confirms');
  await query("update creator_promo_redemptions set confirmed_at=null, starts_at=null, pro_until=null, store_event_id=null, store_transaction_id=null, original_transaction_id=null where user_id=$1", [uid(14)]);
  assert.equal(await confirm(t14), 'renewing_trial', 'a base-plan product id with no offer code confirms');
  assert.equal(await confirm([uid(14), null, 'pro_monthly', 'ev-14b', 'tx-14', at(0), at(30 * DAY), 'PLAY_STORE', 'orig-14', false]),
    'renewing_trial', 'a retry with the bare subscription id is the same idempotent confirmation');
  const record = (values) => query('select record_creator_subscription_event($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ok', values);
  assert.equal((await record([uid(13), 'ev-13', 'APP_STORE', 'orig-13', 'pro_monthly', 'INITIAL_PURCHASE', at(0), at(0), 0, null]))[0].ok, true);
  assert.equal((await record([uid(13), 'ev-13-cancel', 'APP_STORE', 'orig-13', 'pro_monthly', 'CANCELLATION', at(3 * DAY), at(0), 0, 'UNSUBSCRIBE']))[0].ok, true);
  assert.equal((await record([uid(14), 'ev-14-renew', 'PLAY_STORE', 'orig-14', 'pro_monthly:monthly-base', 'RENEWAL', at(30 * DAY), at(30 * DAY), 6.99, null]))[0].ok, true,
    'Play lifecycle events carry the base-plan product id and are still retained');
  assert.equal((await record([uid(15), 'ev-15', 'APP_STORE', 'orig-15', 'pro_monthly', 'RENEWAL', at(0), at(0), 6.99, null]))[0].ok, false, 'events from non-trial users are not retained');
  assert.equal((await record([uid(9), 'ev-9', 'APP_STORE', 'orig-1', 'pro_monthly', 'RENEWAL', at(0), at(0), 6.99, null]))[0].ok, false, 'gift claims produce no trial events');
  const report = (await query("select * from creator_trial_report where code='JSMCC'"))[0];
  assert.equal(Number(report.trials_started), 2);
  assert.equal(Number(report.cancelled_during_trial), 1);
  assert.equal(Number(report.paid_conversions), 1);
  assert.equal(Number(report.trials_in_progress), 1);
  // Family sharing, a subscription transfer, or restore-then-repurchase can put
  // the SAME original transaction on two accounts of the SAME store. Joining on
  // that id alone made ONE store event credit the creator with TWO conversions.
  // Both rows must share a delivery, or the store check masks the collision.
  await query(`insert into creator_promo_redemptions(user_id, code_id, delivery, offer_mode,
      claimed_at, confirmed_at, starts_at, pro_until, original_transaction_id)
    select $1, code_id, 'app_store', 'renewing_trial', claimed_at, now(), starts_at, pro_until, 'shared-orig'
    from creator_promo_redemptions where user_id = $2`, [uid(15), uid(13)]);
  await query("update creator_promo_redemptions set original_transaction_id='shared-orig' where user_id = $1", [uid(13)]);
  // Detach the other trial's genuine conversion so this asserts the collision alone.
  await query("update creator_promo_redemptions set original_transaction_id='orig-14-moved' where user_id = $1", [uid(14)]);
  assert.equal((await record([uid(13), 'ev-shared', 'APP_STORE', 'shared-orig', 'pro_monthly', 'RENEWAL', at(31 * DAY), at(31 * DAY), 6.99, null]))[0].ok, true);
  const shared = (await query("select * from creator_trial_report where code='JSMCC'"))[0];
  assert.equal(Number(shared.paid_conversions), 1, 'one store event credits only the account it belongs to');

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
  // Expired first: once this account holds a banked gift, every later redeem
  // recovers that claim instead of judging the code it was handed.
  assert.equal((await redeem('EXPIRED')).status, 'unavailable');
  const future = await redeem('FUTURE');
  assert.equal(future.status, 'confirmed', 'a gift with a future start date is banked, not refused');
  assert.ok(Date.parse(future.starts_at) >= Date.now() + DAY - 60_000,
    'and the month begins on that date rather than today');
  assert.equal(await monthExact(future), true, 'still exactly one calendar month from its start');
  // Only gifts are banked. A store trial with the same future start is refused,
  // because Apple and Google would begin the month on redemption.
  await db.exec('reset role');
  await issue('FUTURETRIAL', { offer_mode: 'renewing_trial', status: 'active', starts_at: at(DAY),
    apple_code: 'FUTURETRIAL', apple_offer_reference: 'CREATOR1M',
    apple_product_id: 'pro_monthly', apple_trial_verified: true });
  await asUser(20);
  assert.equal((await redeem('FUTURETRIAL', 'app_store')).status, 'not_started',
    'a store trial is never banked, whatever its start date');
  await db.exec('reset role');
  const before = (await query('select count(*)::int n from creator_partners'))[0].n;
  await assert.rejects(issue('MAYA'), /duplicate key/);
  await assert.rejects(gift('BROKEN', { apple_code: 'BROKEN', apple_no_renew_verified: true }), /check constraint/);
  assert.equal((await query('select count(*)::int n from creator_partners'))[0].n, before, 'issuance rolls back on duplicate/bad config');
  const promoReport = (await query('select * from creator_promo_report where id=$1', [code.code_id]))[0];
  assert.equal(Number(promoReport.redeemed), 1);
  assert.equal(promoReport.offer_mode, 'gift');
  console.log('PASS: 1 October launch boundary (store trials wait, gifts are banked and start on the code date), delivery resolved from the code, creator issuance, one-month gifts, renewing trials (App Store + Play), terms gate, replay, limits, private tables/RPCs/views, rate limiting, account age, anonymous denial, offer dates, existing promo stacking, paid/lifetime protection, webhook protection, month-length + sandbox confirmation rules, frozen claimed terms, trial reporting, account isolation and atomic rollback.');
} finally { await db.close(); }
