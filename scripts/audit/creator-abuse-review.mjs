// Local-only audit reproduction, 2026-10-08. No network or production writes.
// These assertions document CURRENT weaknesses, not desired security behavior.
// Run: PGLITE_MODULE=/absolute/path/to/pglite/dist/index.js node scripts/audit/creator-abuse-review.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const hash = n => String(n).padStart(64, '0');
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
const migration = async name => db.exec(await readFile(new URL(`../../supabase/migrations/${name}.sql`, import.meta.url), 'utf8'));
const service = () => db.exec('reset role; set role service_role');
const asUser = async n => {
  await db.exec('reset role; set role authenticated');
  await q("select set_config('request.jwt.claim.sub',$1,false)", [uid(n)]);
};
const claim = async (n, { device = n, email = n, ip = 777, code = 'AUDITGIFT', delivery = 'gift' } = {}) => {
  await service();
  return (await q('select public.redeem_creator_promo_screened($1,$2,$3,$4,$5,$6,$7) r',
    [uid(n), code, delivery, 'creator-trial-v1', hash(email), hash(device), hash(ip)]))[0].r;
};
const issue = async (code, opts = {}) => {
  await service();
  await q('select public.issue_creator_promo($1,$2,$3)', ['Isolated audit fixture', code,
    JSON.stringify({ offer_mode: 'gift', gift_enabled: true, status: 'active', ...opts })]);
};
try {
  // Minimal surrounding schema; the offer/referral/deletion functions below
  // are loaded unmodified from migrations. This is not a full Supabase reset.
  await db.exec(`
    create role authenticated; create role anon; create role service_role bypassrls;
    create schema auth; grant usage on schema auth to authenticated,anon,service_role;
    create function auth.uid() returns uuid language sql as
      'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
    create table auth.users(id uuid primary key, created_at timestamptz default now(),
      is_anonymous boolean default false, email_confirmed_at timestamptz default now());
    create table profiles(id uuid primary key references auth.users on delete cascade,
      created_at timestamptz default now(), is_pro boolean default false,
      subscription_tier text default 'free', subscription_status text,
      subscription_current_period_end timestamptz, pro_plan text,
      referral_code text unique, referred_by uuid, referral_reward_granted_at timestamptz);
    create table recurring_payments(id serial primary key,
      user_id uuid references auth.users on delete cascade, name text, amount numeric, source text);
    create table system_config_secrets(name text, value text);
    grant select on profiles to authenticated;
  `);
  await migration('20260828120000_retention_grant');
  await migration('20260909190000_creator_promos');
  await migration('20260914010000_creator_promo_risk_gate');
  await migration('20260919134520_creator_promo_prelaunch_gift');
  await migration('20260917155206_referral_reward_at_signup');
  await migration('20260417020000_fix_delete_user_account_goal_cleanup');
  for (let n = 1; n <= 70; n++) {
    await q('insert into auth.users(id) values($1)', [uid(n)]);
    await q('insert into profiles(id,referral_code) values($1,$2)', [uid(n), `AUDIT${n}`]);
  }
  await issue('AUDITGIFT');

  // Each new user has a new email hash and a caller-selected installation ID.
  // Even trusted evidence of one shared IP does not bound the total grants.
  for (let n = 1; n <= 12; n++) assert.equal((await claim(n)).status, 'confirmed');
  assert.equal((await q('select score from creator_promo_risk_claims where user_id=$1', [uid(12)]))[0].score, 40);
  console.log('REPRODUCED: 12 new identities/install IDs on one IP all receive gifts; IP score tops out below denial.');

  await issue('AUDITCAP', { redemption_limit: 1 });
  assert.equal((await claim(31, { code: 'AUDITCAP' })).status, 'confirmed');
  assert.equal((await claim(32, { code: 'AUDITCAP' })).status, 'exhausted');
  await asUser(31);
  await q('select public.delete_user_account()');
  await service();
  assert.equal((await q('select count(*)::int n from creator_promo_risk_claims where user_id=$1', [uid(31)]))[0].n, 1);
  assert.equal((await claim(32, { code: 'AUDITCAP' })).status, 'confirmed');
  console.log('REPRODUCED: real account-deletion RPC reopens a confirmed seat on a limit-1 code, despite retained risk evidence.');

  await issue('AUDITFUTURE', { starts_at: new Date(Date.now() + 90 * 86400000).toISOString() });
  const future = await claim(40, { code: 'AUDITFUTURE' });
  assert.ok(Date.parse(future.starts_at) > Date.now() + 89 * 86400000);
  await db.exec('reset role');
  const profile = (await q('select is_pro,subscription_status,subscription_current_period_end from profiles where id=$1', [uid(40)]))[0];
  assert.equal(profile.is_pro, true);
  assert.equal(profile.subscription_status, 'active');
  assert.ok(new Date(profile.subscription_current_period_end).getTime() > Date.now());
  console.log('REPRODUCED: a gift scheduled 90 days ahead immediately writes an active Pro entitlement.');

  await issue('AUDITTRIAL', { offer_mode: 'renewing_trial', gift_enabled: false,
    apple_trial_verified: true, apple_code: 'AUDITTRIAL',
    apple_offer_reference: 'AUDIT1M', apple_product_id: 'audit.monthly' });
  assert.equal((await claim(50, { code: 'AUDITTRIAL', delivery: 'app_store' })).status, 'pending');
  await db.exec('reset role');
  await q("update creator_promo_risk_claims set claimed_at=now()-interval '2 days' where user_id=$1", [uid(50)]);
  await q("update creator_promo_redemptions set claimed_at=now()-interval '2 days' where user_id=$1", [uid(50)]);
  assert.equal((await claim(50, { code: 'AUDITTRIAL', delivery: 'app_store' })).status, 'pending');
  assert.equal((await claim(51, { device: 50, email: 50 })).status, 'confirmed');
  console.log('REPRODUCED: recovering an old pending checkout does not refresh risk reservation; another account reuses its email/device evidence.');

  await db.exec('reset role');
  await q('update auth.users set is_anonymous=true,email_confirmed_at=null where id=$1', [uid(60)]);
  await asUser(60);
  const referee = (await q("select public.redeem_referral('AUDIT61') r"))[0].r;
  assert.equal(referee.status, 'granted');
  const referrer = (await q('select public.claim_referrer_reward() r'))[0].r;
  assert.equal(referrer.status, 'referrer_rewarded');
  assert.equal(referrer.referrer_reward_days, 14);
  console.log('REPRODUCED: an authenticated anonymous/unverified fixture receives 14 days and grants its referrer 14 days without activation evidence.');

  await db.exec('reset role');
  await q("update auth.users set created_at=now()-interval '100 days' where id=$1", [uid(62)]);
  await asUser(62);
  assert.equal((await q("select public.redeem_referral('AUDIT61') r"))[0].r.status, 'granted');
  console.log('REPRODUCED: referral eligibility uses profile age, accepting an old Auth account with a recent profile.');

  await db.exec('reset role');
  await q('update auth.users set is_anonymous=true,email_confirmed_at=null where id=$1', [uid(64)]);
  await asUser(64);
  const retention = (await q('select public.grant_retention_extension(null) r'))[0].r;
  assert.equal(retention.status, 'granted');
  assert.equal(retention.days, 30);
  console.log('REPRODUCED: fresh anonymous/unverified free account obtains 30 retention days with no subscription, cancellation or creator claim.');
} finally {
  await db.close();
}
