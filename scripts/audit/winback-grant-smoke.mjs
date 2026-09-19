// Synthetic PostgreSQL smoke test; never connects to Supabase.
// npm install --prefix /tmp/stash-audit-sql --ignore-scripts @electric-sql/pglite
// PGLITE_MODULE=/tmp/stash-audit-sql/node_modules/@electric-sql/pglite/dist/index.js node scripts/audit/winback-grant-smoke.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
try {
    await db.exec(`
        create role anon; create role authenticated; create role service_role bypassrls;
        create schema auth;
        create table auth.users(id uuid primary key, email text);
        create table public.profiles(id uuid primary key, language text, full_name text, nickname text,
            last_active_at timestamptz default now() - interval '40 days', has_completed_onboarding boolean default true,
            is_pro boolean default false, pro_plan text, subscription_current_period_end timestamptz,
            subscription_status text, referral_pro_until timestamptz);
        create table public.user_notification_prefs(user_id uuid, notify_lifecycle_email boolean);
        create table public.lifecycle_messages(user_id uuid, channel text, touch_key text);
        create table public.recurring_payments(user_id uuid, source text);
        create table public.email_suppressions(email text);
        create table public.winback_feedback(id uuid default gen_random_uuid(), user_id uuid,
            reason text, touch_key text, granted_until timestamptz, created_at timestamptz default now());
        create function public.submit_winback_feedback(uuid, text, text) returns timestamptz
            language sql as 'select null::timestamptz';
    `);
    const lifetime = await readFile(new URL('../../supabase/migrations/20260908010010_lifetime_pro_plan.sql', import.meta.url), 'utf8');
    const start = lifetime.indexOf('create or replace function public.protect_referral_pro_window()');
    const end = lifetime.indexOf('create or replace function public.protect_points_pro_window()', start);
    await db.exec(lifetime.slice(start, end));
    await db.exec('create trigger protect_referral before update on public.profiles for each row execute function public.protect_referral_pro_window();');
    await db.exec(await readFile(new URL('../../supabase/migrations/20260908120000_winback_grant_safety.sql', import.meta.url), 'utf8'));
    const users = Array.from({ length: 5 }, (_, i) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`);
    for (const id of users) {
        await db.query('insert into auth.users values($1, $2)', [id, `${id}@example.test`]);
        await db.query('insert into public.profiles(id) values($1)', [id]);
    }
    await db.query("update profiles set is_pro=true, pro_plan='lifetime' where id=$1", [users[1]]);
    await db.query("update profiles set is_pro=true, pro_plan='monthly', subscription_current_period_end=now()+interval '60 days' where id=$1", [users[2]]);
    await db.query("insert into recurring_payments values($1, 'stash_pro')", [users[4]]);
    const expires = Math.floor(Date.now() / 1000) + 86400;
    const token = n => `${expires}.${String(n).repeat(64)}`;
    const claim = async (id, token, paid = false) => (await db.query(
        'select public.submit_winback_feedback($1, $2, $3, $4, $5) as until',
        [id, 'Too complicated', 'winback_monthly:1', token, paid],
    )).rows[0].until;
    assert.ok(await claim(users[0], token(1)), 'eligible free account gets a month');
    assert.equal(await claim(users[0], token(1)), null, 'replay grants nothing');
    assert.equal((await db.query('select count(*)::int as n from winback_feedback where user_id=$1', [users[0]])).rows[0].n, 1);
    for (const [i, paid] of [[1, false], [2, false], [3, true], [4, false]]) {
        assert.equal(await claim(users[i], token(i + 2), paid), null, 'payer and lifetime protection');
    }
    const owner = (await db.query('select * from profiles where id=$1', [users[1]])).rows[0];
    assert.equal(owner.subscription_current_period_end, null);
    assert.equal(owner.referral_pro_until, null);
    const cohort = (await db.query('select * from get_winback_cohort(now())')).rows;
    assert.ok(!cohort.some(r => [users[0], users[1], users[2], users[4]].includes(r.user_id)), 'active Pro and payers excluded');
    // Even once the 90-day cooldown passes, the same signed claim stays consumed.
    await db.query("update winback_feedback set created_at=now()-interval '100 days' where user_id=$1", [users[0]]);
    await db.query('update profiles set referral_pro_until=null, is_pro=false, subscription_current_period_end=null where id=$1', [users[0]]);
    assert.equal(await claim(users[0], token(1)), null);
    await assert.rejects(claim(users[0], `1000000000.${'a'.repeat(64)}`), /expired claim/);
    await db.exec('set role authenticated');
    await assert.rejects(claim(users[0], token(8)), /permission denied/);
    await db.exec('reset role');
    assert.equal((await db.query("select to_regprocedure('public.submit_winback_feedback(uuid,text,text)') as old")).rows[0].old, null);
    console.log('PASS: migration executes; eligible grant, replay, expired claim, paid/lifetime protection, cohort exclusions and RPC permissions verified.');
} finally { await db.close(); }
