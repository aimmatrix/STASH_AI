import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const user = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
try {
 await db.exec(`create role authenticated; create role anon; create role service_role;
 create schema auth; create function auth.uid() returns uuid language sql as 'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
 create table profiles(id uuid primary key,manual_wallet_balance numeric,wallet_balance numeric,currency_code text);
 create table subscriptions(id uuid primary key default gen_random_uuid(),user_id uuid,name text,merchant text,amount numeric,category text,
  billing_cycle text,cycle text default 'monthly',billing_day integer,next_billing_date date,is_active boolean default true,
  is_sample boolean default false,is_bnpl boolean default false,source_bank_account_id uuid,currency_code text,is_free_trial boolean,trial_end_date timestamptz);
 create table transactions(id uuid primary key default gen_random_uuid(),user_id uuid,amount numeric,merchant text,description text,category text,
  is_verified boolean,external_id text,bank_account_id uuid,created_at timestamptz default now());
 create unique index on transactions(user_id,external_id) where external_id is not null;
 insert into profiles values('${user}',100,100,'GBP'),('${other}',50,50,'GBP');
 select set_config('request.jwt.claim.sub','${user}',false);`);
 for (const file of ['20260908130000_weekly_plan_recovery.sql','20260908140000_atomic_subscription_billing.sql'])
   await db.exec(await readFile(new URL(`../../supabase/migrations/${file}`,import.meta.url),'utf8'));
 const today=(await db.query('select current_date::text d')).rows[0].d;
 const sub=async (fields='')=>(await db.query(`insert into subscriptions(user_id,merchant,amount,next_billing_date ${fields ? ','+fields.split('=')[0] : ''}) values($1,'Test subscription',10,current_date ${fields ? ','+fields.split('=')[1] : ''}) returning id`,[user])).rows[0].id;
 const bill=async(id,due=today,match=null)=>(await db.query('select bill_subscription($1,$2,$3,$4) result',[id,due,today,match])).rows[0].result;
 const id=await sub();
 assert.equal((await bill(id)).new_balance,90);
 assert.equal(await bill(id),null,'expected occurrence prevents replay');
 assert.equal((await db.query('select count(*)::int n from transactions')).rows[0].n,1);
 for(const field of ['is_sample=true',`source_bank_account_id='${other}'`,`currency_code='EUR'`,'is_bnpl=true']) assert.equal(await bill(await sub(field)),null,field);
 const zero=await sub(); await db.query('update profiles set manual_wallet_balance=0,wallet_balance=100 where id=$1',[user]);
 assert.equal((await bill(zero)).new_balance,-10,'explicit zero never falls back to stale wallet');
 const rollback=await sub();
 await db.exec("create function reject_advance() returns trigger language plpgsql as $$ begin raise exception 'advance failed'; end $$; create trigger reject_advance before update on subscriptions for each row execute function reject_advance();");
 const before=(await db.query('select count(*)::int n from transactions')).rows[0].n;
 await assert.rejects(bill(rollback),/advance failed/);
 assert.equal((await db.query('select count(*)::int n from transactions')).rows[0].n,before,'ledger rolled back on advance failure');
 assert.equal(Number((await db.query('select manual_wallet_balance n from profiles where id=$1',[user])).rows[0].n),-10,'wallet rolled back');
 await db.exec('drop trigger reject_advance on subscriptions');
 const overdue=await sub();await db.query("update subscriptions set next_billing_date=current_date-interval '90 days' where id=$1",[overdue]);
 const due=(await db.query('select next_billing_date::text d from subscriptions where id=$1',[overdue])).rows[0].d;
 assert.ok((await bill(overdue,due)).next_billing_date>today,'overdue cycles caught up without repeated deductions');
 await db.exec('set role authenticated');
 await db.query('select set_config($1,$2,false)',['request.jwt.claim.sub',other]);
 await assert.rejects(bill(rollback),/Subscription unavailable/,'cross-account rejected');
 await db.query('insert into weekly_plans(user_id,end_date,date_mode) values($1,current_date,$2)',[other,'target']);
 await assert.rejects(db.query('insert into weekly_plans(user_id,end_date,date_mode) values($1,current_date,$2)',[user,'target']),/row-level security/);
 assert.equal((await db.query('select count(*)::int n from weekly_plans')).rows[0].n,1);
 console.log('PASS: atomic billing, replay, rollback, zero balance, catch-up, tracked-source exclusions, caller scope and plan RLS');
} finally { await db.close(); }
