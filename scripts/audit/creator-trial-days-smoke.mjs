// Rehearses supabase/migrations/20261007235900_creator_trial_days.sql in PGlite on top
// of the creator promo migrations that precede it: a renewing trial with its own
// length (QUIET = 7 days) is held to that length, a month trial and a gift are unchanged.
//   PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/creator-trial-days-smoke.mjs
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
  await db.exec(await readFile(new URL('../../supabase/migrations/20261007120000_creator_gift_days.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/20261007235900_creator_trial_days.sql', import.meta.url), 'utf8'));
  await db.exec(`reset role;
    drop function public.redeem_creator_promo(text,text,text);
    grant execute on function public.redeem_creator_promo_unchecked(text,text,text) to authenticated;`);
  for (let n = 1; n <= 25; n++) {
    await query('insert into auth.users(id) values($1)', [uid(n)]);
    await query('insert into profiles(id) values($1)', [uid(n)]);
  }

  const su = async (sql, args = []) => { await db.exec('reset role'); return query(sql, args); };
  const HOUR = 3600000;
  const hours = n => n * HOUR;
  const trialCode = (code, trial_days, extra = {}) => issue(code, { status: 'active', apple_code: code,
    apple_offer_reference: `${code} offer`, apple_product_id: 'pro_monthly', apple_trial_verified: true,
    ...(trial_days === undefined ? {} : { trial_days }), ...extra });
  const claim = async (n, code, delivery = 'app_store') => { await asUser(n); const r = await redeem(code, delivery); await asService(); return r; };
  const rx = (n, code, start, until, extra = {}) => [uid(n), `${code} offer`, 'pro_monthly', `ev-${n}-${extra.tag ?? 'a'}`, `tx-${n}`,
    start, until, 'APP_STORE', `orig-${n}`, !!extra.sandbox];

  // ── Schema guard: trial_days is a renewing, iPhone-only, 1-366 day override ──
  await db.exec('reset role');
  const quiet = await trialCode('QUIET', 7);
  assert.equal(quiet.offer_mode, 'renewing_trial');
  assert.equal(quiet.trial_days, 7, 'issue_creator_promo returns trial_days');
  const month = await trialCode('MONTHTRIAL');
  assert.equal(month.trial_days, null, 'no trial_days = the unchanged month');
  await assert.rejects(trialCode('GIFT7DAYS', 7, { offer_mode: 'gift', gift_enabled: true, apple_trial_verified: false, apple_code: undefined, apple_offer_reference: undefined, apple_product_id: undefined }), /creator_trial_days_valid/, 'a gift cannot carry trial_days');
  await assert.rejects(trialCode('PLAYSEVEN', 7, { play_product_id: 'pro_monthly', play_option_id: 'o', play_offer_id: 'f', play_trial_verified: true }), /creator_trial_days_valid/, 'a verified Play trial cannot carry trial_days');
  await assert.rejects(trialCode('ZERODAYS', 0), /creator_trial_days_valid/);
  await assert.rejects(trialCode('ONEDAY', 1), /creator_trial_days_valid/, 'plural days only');
  await assert.rejects(trialCode('TOOLONG', 367), /creator_trial_days_valid/);
  const three = await trialCode('THREEDAYS', 3);
  assert.equal(three.trial_days, 3);

  // ── The claim carries the length to the app ──────────────────────────────
  const pendingQuiet = await claim(1, 'QUIET');
  assert.equal(pendingQuiet.status, 'pending');
  assert.equal(pendingQuiet.trial_days, 7, 'the redeem result tells the app the length');
  assert.equal(pendingQuiet.apple_code, 'QUIET');
  assert.equal(pendingQuiet.product_id, 'pro_monthly');
  await asUser(1);
  assert.equal((await query('select my_creator_promo() r'))[0].r.trial_days, 7, 'my_creator_promo returns trial_days');
  assert.equal(await isPro(1), false, 'nothing is granted before the store confirms');
  await asService();

  // ── A 7-day code is held to 7 days (+/- 2h) ──────────────────────────────
  const refused = [
    ['a month-long receipt', at(0), at(30 * DAY)], ['a 3-day receipt', at(0), at(3 * DAY)],
    ['a 14-day receipt', at(0), at(14 * DAY)], ['7 days + 3 hours', at(0), at(7 * DAY + hours(3))],
    ['7 days - 3 hours', at(0), at(7 * DAY - hours(3))], ['one day', at(0), at(DAY)],
  ];
  for (const [label, s, u] of refused) assert.equal(await confirm(rx(1, 'QUIET', s, u)), null, `${label} never confirms a 7-day code`);
  assert.equal((await su('select confirmed_at from creator_promo_redemptions where user_id=$1', [uid(1)]))[0].confirmed_at, null, 'rejected receipts leave the claim pending');
  assert.equal(await confirm(rx(1, 'QUIET', at(0), at(7 * DAY - hours(1)), { tag: 'edge' })), 'renewing_trial', '7 days - 1 hour is inside the slack');
  await su('update creator_promo_redemptions set confirmed_at=null, starts_at=null, pro_until=null, store_event_id=null, store_transaction_id=null, original_transaction_id=null where user_id=$1', [uid(1)]);
  const exact = rx(1, 'QUIET', at(0), at(7 * DAY), { tag: 'exact' });
  assert.equal(await confirm(exact), 'renewing_trial', 'exactly 7 days confirms');
  assert.equal(await confirm(exact), 'renewing_trial', 'a replay of the same receipt is idempotent');
  const confirmed = (await su('select starts_at, pro_until, confirmed_at from creator_promo_redemptions where user_id=$1', [uid(1)]))[0];
  assert.ok(confirmed.confirmed_at);
  assert.equal(Math.round((new Date(confirmed.pro_until) - new Date(confirmed.starts_at)) / HOUR), 7 * 24, 'the stored window is the 7-day receipt');
  await asUser(1);
  const mine = (await query('select my_creator_promo() r'))[0].r;
  assert.equal(mine.status, 'confirmed');
  assert.equal(mine.trial_days, 7);
  await asService();

  // ── Another length is held to its own length ─────────────────────────────
  await claim(2, 'THREEDAYS');
  assert.equal(await confirm(rx(2, 'THREEDAYS', at(0), at(7 * DAY))), null, 'a 7-day receipt never confirms a 3-day code');
  assert.equal(await confirm(rx(2, 'THREEDAYS', at(0), at(3 * DAY))), 'renewing_trial');

  // ── The month code (trial_days NULL) is exactly what it was ──────────────
  await claim(3, 'MONTHTRIAL');
  for (const [label, s, u] of [['7 days', at(0), at(7 * DAY)], ['14 days', at(0), at(14 * DAY)], ['27 days', at(0), at(27 * DAY)], ['32 days', at(0), at(32 * DAY)], ['28 days - 3h', at(0), at(28 * DAY - hours(3))]]) {
    assert.equal(await confirm(rx(3, 'MONTHTRIAL', s, u)), null, `${label} still never confirms a month code`);
  }
  assert.equal(await confirm(rx(3, 'MONTHTRIAL', at(0), at(28 * DAY - hours(1)), { tag: 'feb' })), 'renewing_trial', 'a DST-shortened February month is still accepted');
  await claim(4, 'MONTHTRIAL');
  assert.equal(await confirm(rx(4, 'MONTHTRIAL', at(0), at(31 * DAY))), 'renewing_trial', 'a 31-day month still confirms');

  // ── Other guards still bite on a trial_days code ─────────────────────────
  await claim(5, 'QUIET');
  assert.equal(await confirm(rx(5, 'QUIET', at(0), at(7 * DAY)).map((v, i) => i === 1 ? 'SOMEOTHEROFFER' : v)), null, 'the offer must still match the code');
  assert.equal(await confirm(rx(5, 'QUIET', at(0), at(7 * DAY)).map((v, i) => i === 2 ? 'pro_yearly' : v)), null, 'the product must still match');
  assert.equal(await confirm(rx(5, 'QUIET', at(0), at(7 * DAY)).map((v, i) => i === 7 ? 'PLAY_STORE' : v)), null, 'the store must still match the claim');
  assert.equal(await confirm(rx(5, 'QUIET', at(-DAY), at(6 * DAY))), null, 'a receipt older than the claim never confirms');
  assert.equal(await confirm(rx(5, 'QUIET', at(0), at(5 * 60000), { sandbox: true, tag: 'sb' })), 'renewing_trial', 'flagged sandbox still skips the window');
  assert.equal(await confirm(rx(1, 'QUIET', at(0), at(7 * DAY), { sandbox: false, tag: 'other-user' }).map((v, i) => i === 0 ? uid(20) : v)), null, 'a user with no claim confirms nothing');

  // ── Terms freeze once claimed; reporting joins on pro_until, not a month ──
  await assert.rejects(su("update creator_promo_codes set trial_days = 14 where code='QUIET'"), /Create a new code to change terms/);
  await assert.rejects(su("update creator_promo_codes set trial_days = 14 where code='THREEDAYS'"), /Create a new code to change terms/);
  const reportRow = await su("select * from creator_trial_report limit 1");
  assert.ok(Array.isArray(reportRow), 'creator_trial_report still reads');

  // ── Gifts are untouched: gift_days still gives exactly N days ────────────
  await db.exec('reset role');
  const hamz = await gift('HAMZ7', { gift_days: 7 });
  assert.equal(hamz.gift_days, 7);
  assert.equal(hamz.trial_days, null);
  await asUser(6);
  const giftResult = await redeem('HAMZ7', 'gift');
  assert.equal(giftResult.status, 'confirmed');
  assert.equal((await query("select ($1::timestamptz + interval '7 days') = $2::timestamptz ok", [giftResult.starts_at, giftResult.pro_until]))[0].ok, true, 'a 7-day gift is exactly 7 days');
  assert.equal(giftResult.trial_days, null);
  await asService();
  console.log('PASS: trial_days is renewing-only, iPhone-only and 2-366 days; the redeem result and my_creator_promo carry it; a 7-day code is held to 7 days +/- 2h and refuses 3/14/30-day receipts; a 3-day code to 3; the month code (NULL) still needs 28-31 days and refuses 7/14/27/32; offer/product/store/claim-age guards still bite; sandbox still skips the window; claimed terms are frozen; gift_days gifts are unchanged.');
} finally { await db.close(); }
