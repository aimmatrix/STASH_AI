// Execute real PostgreSQL functions and role checks in an isolated PGlite DB.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const hash = n => String(n).padStart(64, '0');
const q = async (sql, args = []) => (await db.query(sql,args)).rows;
const migration = async name => db.exec(await readFile(new URL(`../../supabase/migrations/${name}.sql`, import.meta.url), 'utf8'));
const asUser = async n => { await db.exec('reset role; set role authenticated'); await q("select set_config('request.jwt.claim.sub',$1,false)",[uid(n)]); };
const service = () => db.exec('reset role; set role service_role');
const claim = async (n, device=n, ip=1, email=n, delivery='gift', code='TESTCODE') => {
  await service();
  return (await q('select public.redeem_creator_promo_screened($1,$2,$3,$4,$5,$6,$7) r',
    [uid(n),code,delivery,'creator-trial-v1',hash(email),hash(device),ip === null ? null : hash(ip)]))[0].r;
};
try {
  await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
    create schema auth; grant usage on schema auth to authenticated,anon,service_role;
    create function auth.uid() returns uuid language sql as 'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
    create table auth.users(id uuid primary key, created_at timestamptz default now(), is_anonymous boolean default false, email_confirmed_at timestamptz default now());
    create table profiles(id uuid primary key references auth.users, username text, created_at timestamptz default now(),
      is_pro boolean default false, subscription_tier text default 'free', subscription_status text,
      subscription_current_period_end timestamptz, pro_plan text);
    create table recurring_payments(id serial primary key, user_id uuid references auth.users, name text, amount numeric, source text);
    grant select,update on profiles to authenticated;
  `);
  await migration('20260909190000_creator_promos');
  await migration('20260914010000_creator_promo_risk_gate');
  await migration('20260913170000_fix_username_matches_format_grant');
  await migration('20260919140000_creator_promo_prelaunch_gift');
  await db.exec(`alter table profiles add constraint profiles_username_format check (username is null or public.username_matches_format(username));
    create or replace function public.creator_promos_launch_at() returns timestamptz language sql immutable set search_path = '' as 'select timestamptz ''2000-01-01 00:00:00+00''';`);
  for(let n=1;n<=30;n++) {
    await q('insert into auth.users(id) values($1)', [uid(n)]);
    await q('insert into profiles(id,username) values($1,$2)', [uid(n),`user.${n}`]);
  }
  await service();
  await q("select public.issue_creator_promo('Test Creator','TESTCODE', $1)", [JSON.stringify({offer_mode:'gift',gift_enabled:true,status:'active'})]);
  // These names are isolated fixtures, never production codes or store offers.
  for (const code of ['MRBEAST','SPEED']) {
    await q('select public.issue_creator_promo($1,$2,$3)', [code,code,JSON.stringify({
      offer_mode:'gift',gift_enabled:true,status:'active',apple_no_renew_verified:true,
      apple_code:code,apple_offer_reference:`test-${code}`,apple_product_id:'test.monthly',
    })]);
  }
  await asUser(1);
  await q('update profiles set username=$1 where id=$2',['still.works',uid(1)]);
  assert.equal((await q("select has_function_privilege('authenticated','public.username_matches_format(text)','EXECUTE') ok"))[0].ok,true);
  await assert.rejects(q('update profiles set username=$1 where id=$2',['bad..name',uid(1)]),/profiles_username_format/);
  assert.equal((await q("select public.redeem_creator_promo('TESTCODE','gift',null) r"))[0].r.status,'update_required');
  await assert.rejects(q('select public.redeem_creator_promo_unchecked($1,$2,$3)', ['TESTCODE','gift','creator-trial-v1']),/permission denied/);
  await assert.rejects(q('select public.redeem_creator_promo_screened($1,$2,$3,$4,$5,$6,$7)',[uid(1),'TESTCODE','gift','creator-trial-v1',hash(1),hash(1),hash(1)]),/permission denied/);
  await assert.rejects(q('select * from public.creator_promo_risk_claims'),/permission denied/);
  for(let n=1;n<=11;n++) assert.equal((await claim(n)).status,'confirmed', 'shared IP alone must not deny independent users');
  const first = await claim(1);
  const retry = await claim(1);
  assert.equal(retry.pro_until, first.pro_until, 'retry does not extend free access');
  assert.equal((await claim(12,1)).status,'trial_not_eligible','device reuse plus busy IP denies');
  assert.equal((await claim(13,13,2,1)).status,'trial_not_eligible','verified identity cannot claim twice');
  await db.exec('reset role');
  await q('delete from profiles where id=$1',[uid(1)]);
  assert.equal((await claim(14,14,2,1)).status,'trial_not_eligible','account deletion retains anti-abuse evidence');
  await db.exec('reset role');
  await q('update auth.users set email_confirmed_at=null where id=$1',[uid(15)]);
  assert.equal((await claim(15)).status,'verification_required');
  assert.equal((await claim(16,16,null)).status,'confirmed','missing proxy evidence is neutral');
  for(let i=0;i<10;i++) await claim(17,1);
  assert.equal((await claim(17,1)).status,'rate_limited','denied attempts are rate limited too');

  // Replay the same original store subscription under a different receipt/account.
  await db.exec('reset role');
  const codeId = (await q("select id from creator_promo_codes where code='TESTCODE'"))[0].id;
  const receipt = async (n,txn) => q(`insert into creator_promo_redemptions
    (user_id,code_id,delivery,offer_mode,confirmed_at,starts_at,pro_until,store_transaction_id,original_transaction_id)
    values($1,$2,'app_store','gift',now(),now(),now()+interval '1 month',$3,'original-1')`,[uid(n),codeId,txn]);
  await receipt(18,'receipt-1');
  await q('delete from profiles where id=$1',[uid(18)]);
  await assert.rejects(receipt(19,'receipt-2'),/already used/);
  // A store trial still gets the softer ladder: Apple and Google each allow one
  // introductory offer per store account, so a genuinely shared phone is not
  // the last line of defence and two people on it are let through.
  await service();
  await q('select public.issue_creator_promo($1,$2,$3)', ['Trial Creator','TRIALCODE',JSON.stringify({
    offer_mode:'renewing_trial',status:'active',apple_trial_verified:true,
    apple_code:'TRIALCODE',apple_offer_reference:'test-TRIALCODE',apple_product_id:'test.monthly',
  })]);
  assert.equal((await claim(28,101,null,28,'app_store','TRIALCODE')).status,'pending');
  assert.equal((await claim(29,101,null,29,'app_store','TRIALCODE')).status,'pending','a store trial allows two people sharing an installation');
  assert.equal((await claim(30,101,null,30,'app_store','TRIALCODE')).status,'trial_not_eligible','the third account on one install is denied');
  // A gift has none of that: no store account, no payment method, no receipt.
  // The install is the only thing tying two claims to one person, so a single
  // reuse is decisive — otherwise one phone takes two free months under two
  // addresses and only the third account is stopped.
  assert.equal((await claim(20,100,null)).status,'confirmed');
  assert.equal((await claim(21,100,null)).status,'trial_not_eligible','a gift denies the second account on one install');
  assert.equal((await claim(22,100,null)).status,'trial_not_eligible','and every one after it');
  // One lifetime offer across different creators, independent of trial expiry
  // and the shorter-lived device/email/IP risk evidence.
  assert.equal((await claim(24,24,null,24,'gift','MRBEAST')).status,'confirmed');
  assert.equal((await claim(24,25,null,24,'gift','SPEED')).status,'already_claimed', 'cannot switch creator during trial');
  await db.exec('reset role');
  await q(`update creator_promo_redemptions set starts_at=now()-interval '3 years',
    pro_until=now()-interval '3 years'+interval '1 month' where user_id=$1`, [uid(24)]);
  await q("update auth.users set created_at=now()-interval '3 years' where id=$1", [uid(24)]);
  await q("update creator_promo_risk_claims set expires_at=now()-interval '1 day' where user_id=$1", [uid(24)]);
  await q(`update profiles set creator_pro_until=now()-interval '2 years',
    subscription_current_period_end=now()-interval '2 years', is_pro=false where id=$1`, [uid(24)]);
  const oldWindow = (await q('select creator_pro_until from profiles where id=$1',[uid(24)]))[0].creator_pro_until;
  await service();
  await q('select public.prune_creator_promo_risk()');
  assert.equal((await q('select * from creator_promo_risk_claims where user_id=$1',[uid(24)])).length,0);
  assert.equal((await claim(24,26,null,24,'gift','SPEED')).status,'already_claimed', 'expired MrBeast offer permanently blocks Speed');
  const expiredRetry = await claim(24,26,null,24,'gift',' mrbeast ');
  assert.equal(expiredRetry.status,'confirmed');
  assert.ok(new Date(expiredRetry.pro_until).getTime()<Date.now(), 'same-code recovery keeps the expired original window');
  assert.equal((await q('select count(*)::int n from creator_promo_redemptions where user_id=$1',[uid(24)]))[0].n,1);
  await db.exec('reset role');
  assert.deepEqual((await q('select creator_pro_until from profiles where id=$1',[uid(24)]))[0].creator_pro_until,oldWindow);

  // New-user eligibility uses Auth age, even if the profile looks brand new.
  await db.exec('reset role');
  await q("update auth.users set created_at=now()-interval '31 days' where id=$1", [uid(25)]);
  assert.equal((await claim(25,25,null,25,'gift','SPEED')).status,'not_eligible');
  assert.equal((await q('select * from creator_promo_redemptions where user_id=$1',[uid(25)])).length,0);
  await db.exec('reset role');
  await q("update auth.users set created_at=now()-interval '29 days' where id=$1", [uid(26)]);
  assert.equal((await claim(26,26,null,26,'app_store','MRBEAST')).status,'pending');
  await db.exec('reset role');
  await q("update auth.users set created_at=now()-interval '31 days' where id=$1", [uid(26)]);
  assert.equal((await claim(26,27,null,26,'app_store','SPEED')).status,'already_claimed', 'pending checkout cannot switch creator either');
  assert.equal((await claim(26,27,null,26,'app_store','MRBEAST')).status,'pending', 'original checkout can finish after day 30');
  assert.equal((await claim(27,27,null,27,'gift','SPEED')).status,'confirmed', 'new user with no previous code is eligible');
  await service();
  assert.equal((await q('select public.redeem_creator_promo_screened($1,$2,$3,$4,$5,$6,$7) r',
    [uid(23),'TESTCODE','gift','creator-trial-v1',hash(23),null,null]))[0].r.status,'risk_unavailable');
  await db.exec('reset role');
  await q("update creator_promo_risk_claims set claimed_at = now() - interval '2 days' where user_id=$1", [uid(2)]);
  await q("update creator_promo_risk_claims set expires_at = now() - interval '1 day' where user_id=$1", [uid(3)]);
  await service();
  await q('select public.prune_creator_promo_risk()');
  assert.equal((await q('select ip_hash from creator_promo_risk_claims where user_id=$1',[uid(2)]))[0].ip_hash,null);
  assert.equal((await q('select * from creator_promo_risk_claims where user_id=$1',[uid(3)])).length,0);
  console.log('PASS: authenticated profile CHECK, invalid username rejection, RPC isolation, shared IP fairness, atomic claim gate, lifetime cross-creator eligibility after expiry and retention cleanup, Auth signup age, pending checkout recovery, idempotency, deletion resistance, verified email, fail-closed hashes, attempt limits, store replay protection.');
} finally { await db.close(); }
