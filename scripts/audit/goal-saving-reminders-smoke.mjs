// Rehearses supabase/migrations/20261105120000_goal_saving_reminders.sql in PGlite on top of the
// REAL goal_plans migration (20261008220034): the push-preference backfill, that an old-client
// save_goal_plan cannot overwrite the new preference, the owner-only toggle RPC (no revision bump),
// the once-per-user-per-local-day claim, no client access to the delivery log, cron registration,
// and that the migration re-runs cleanly.
// PGlite is NOT a declared dependency (do not add it to package.json). Install it into a scratch dir:
//   mkdir -p /tmp/pglite-scratch && (cd /tmp/pglite-scratch && npm init -y && npm i @electric-sql/pglite)
//   PGLITE_MODULE=/tmp/pglite-scratch/node_modules/@electric-sql/pglite/dist/index.js node scripts/audit/goal-saving-reminders-smoke.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const gid = n => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const rid = n => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`;
const query = async (sql, args = []) => (await db.query(sql, args)).rows;
const asUser = async n => {
    await db.exec('reset role; set role authenticated');
    await query("select set_config('request.jwt.claim.sub',$1,false)", [uid(n)]);
};
const su = async (sql, args = []) => { await db.exec('reset role'); return query(sql, args); };
const today = new Date().toISOString().slice(0, 10);
const oldClientSave = async (goal, amount, { expected = null, req, reminders = 'in_app' }) =>
    (await query('select save_goal_plan($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) r',
        [gid(goal), amount, 'weekly', today, null, null, null, reminders, expected, rid(req), '{}']))[0].r;
const toggle = async (goal, on) => (await query('select set_goal_plan_push_reminders($1,$2) r', [gid(goal), on]))[0].r;
const readPlan = async goal => (await su('select * from goal_plans where goal_id=$1', [gid(goal)]))[0];

let passed = 0;
const check = (name, fn) => fn().then(() => { passed++; console.log('ok', name); });

try {
    await db.exec(`
    create role authenticated; create role anon; create role service_role bypassrls;
    create schema auth; grant usage on schema auth to authenticated, anon, service_role;
    create function auth.uid() returns uuid language sql as
      'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
    create table auth.users(id uuid primary key);
    create table profiles(id uuid primary key references auth.users, currency_code text,
      manual_wallet_balance numeric default 0, wallet_balance numeric default 0);
    create table goals(id uuid primary key, user_id uuid references auth.users, name text,
      target_amount numeric, current_amount numeric default 0, currency_code text,
      is_shared boolean default false, archived_at timestamptz);
    create table goal_contributors(goal_id uuid references goals, user_id uuid references auth.users, unique(goal_id, user_id));
    create table goal_contributions(id uuid primary key default gen_random_uuid(), goal_id uuid references goals,
      contributor_id uuid, amount numeric check (amount > 0), note text, source_amount numeric not null,
      source_currency text not null, exchange_rate numeric not null, created_at timestamptz default now());
    create table transactions(id uuid primary key default gen_random_uuid(), user_id uuid, amount numeric,
      merchant text, category text, type text, created_at timestamptz, external_id text, currency_code text);
    create unique index idx_transactions_user_external_id on transactions(user_id, external_id) where external_id is not null;
    create table user_notification_prefs(user_id uuid primary key references auth.users, notify_split_reminder boolean not null default true);
    grant usage on schema public to authenticated, anon;
    grant select on goals, goal_contributions, profiles, transactions to authenticated;
    create function public.is_goal_member(p_goal_id uuid) returns boolean language sql stable security definer
      set search_path to 'public' as $$
        select exists (select 1 from public.goals g where g.id = p_goal_id and g.user_id = auth.uid())
            or exists (select 1 from public.goal_contributors c where c.goal_id = p_goal_id and c.user_id = auth.uid()); $$;
    grant execute on function public.is_goal_member(uuid) to authenticated;
    -- pg_cron / cron_http_post stand-ins (PGlite has neither).
    create schema cron;
    create table cron.job(jobid serial primary key, jobname text unique, schedule text, command text);
    create function cron.schedule(n text, s text, c text) returns bigint language sql as
      'insert into cron.job(jobname, schedule, command) values (n, s, c) returning jobid::bigint';
    create function cron.unschedule(n text) returns boolean language sql as
      'delete from cron.job where jobname = n returning true';
    create function public.cron_http_post(p_job text, p_fn text, p_timeout_ms integer default 5000, p_body jsonb default null)
      returns bigint language sql as 'select 1::bigint';`);
    for (let n = 1; n <= 3; n++) {
        await query('insert into auth.users(id) values($1)', [uid(n)]);
        await query('insert into profiles(id, currency_code) values($1,$2)', [uid(n), 'GBP']);
    }
    // 1: user 1's goal; 2: user 1's goal that user 1 explicitly turned reminders OFF on; 3: shared goal with member 2
    await query("insert into goals values ($1,$2,'Trip',300,20,'GBP',false,null)", [gid(1), uid(1)]);
    await query("insert into goals values ($1,$2,'Bike',300,0,'GBP',false,null)", [gid(2), uid(1)]);
    await query("insert into goals values ($1,$2,'Flat',900,0,'GBP',true,null)", [gid(3), uid(1)]);
    await query('insert into goal_contributors values ($1,$2)', [gid(3), uid(2)]);

    await db.exec(await readFile(new URL('../../supabase/migrations/20261008220034_goal_plans.sql', import.meta.url), 'utf8'));

    // Pre-existing plans, written by the shipped clients BEFORE the new migration.
    await asUser(1);
    assert.equal((await oldClientSave(1, 20, { req: 1, reminders: 'in_app' })).success, true);
    assert.equal((await oldClientSave(2, 15, { req: 2, reminders: 'off' })).success, true);
    await asUser(2);
    assert.equal((await oldClientSave(3, 10, { req: 3 })).success, true);

    const migration = (await readFile(new URL('../../supabase/migrations/20261105120000_goal_saving_reminders.sql', import.meta.url), 'utf8'))
        .replace('CREATE EXTENSION IF NOT EXISTS pg_cron;', '');
    const cronMigration = await readFile(new URL('../../supabase/migrations/20261105120100_goal_saving_reminders_cron.sql', import.meta.url), 'utf8');
    await su('select 1');
    await db.exec(migration);
    assert.equal((await su("select count(*)::int c from cron.job where jobname = 'goal-saving-reminders'"))[0].c, 0);
    await db.exec(cronMigration);

    await check('backfill: existing explicit off stays off, in_app plans default on', async () => {
        assert.equal((await readPlan(1)).push_reminders, true);
        assert.equal((await readPlan(2)).push_reminders, false);
        assert.equal((await readPlan(3)).push_reminders, true);
    });

    await check('toggle off: owner only, no revision bump, in-app reminders untouched', async () => {
        await asUser(1);
        const before = (await readPlan(1)).revision;
        const r = await toggle(1, false);
        assert.equal(r.success, true);
        assert.equal(r.plan.push_reminders, false);
        assert.equal(r.plan.reminders, 'in_app');
        assert.equal((await readPlan(1)).revision, before);
    });

    await check('an OLD client re-saving the plan (in_app, correct revision) cannot flip push back on', async () => {
        await asUser(1);
        const rev = (await readPlan(1)).revision;
        const r = await oldClientSave(1, 25, { expected: rev, req: 10 });
        assert.equal(r.success, true, JSON.stringify(r));
        assert.equal(r.plan.revision, rev + 1);
        assert.equal((await readPlan(1)).push_reminders, false);
        assert.equal(Number((await readPlan(1)).amount), 25);
    });

    await check('a push toggle does not make an old client save conflict (revision unchanged)', async () => {
        await asUser(1);
        const rev = (await readPlan(1)).revision;
        await toggle(1, true);
        await toggle(1, false);
        await toggle(1, true);
        assert.equal((await readPlan(1)).revision, rev);
        const r = await oldClientSave(1, 26, { expected: rev, req: 11 });
        assert.equal(r.success, true, JSON.stringify(r));
        assert.equal((await readPlan(1)).push_reminders, true);
    });

    await check('turning push ON for an explicitly-off plan also clears reminders=off', async () => {
        await asUser(1);
        const r = await toggle(2, true);
        assert.equal(r.success, true);
        assert.equal(r.plan.push_reminders, true);
        assert.equal(r.plan.reminders, 'in_app');
    });

    await check('an old client writing reminders=off is still honoured by the sender rule (reminders off OR push off)', async () => {
        await asUser(1);
        const rev = (await readPlan(2)).revision;
        const r = await oldClientSave(2, 15, { expected: rev, req: 12, reminders: 'off' });
        assert.equal(r.success, true);
        const p = await readPlan(2);
        assert.equal(p.reminders, 'off');
        assert.equal(p.push_reminders, true); // the sender skips on reminders = 'off'
    });

    await check('toggle is owner-only: a stranger, a member without a plan, and anon are refused', async () => {
        await asUser(3);
        assert.equal((await toggle(1, false)).error, 'goal_not_found');
        await asUser(1); // member of goal 3 via ownership but has no plan there
        assert.equal((await toggle(3, false)).error, 'plan_not_found');
        await asUser(2); // user 2 has its own plan on the shared goal; user 1's plan is not touched
        assert.equal((await toggle(3, false)).success, true);
        assert.equal((await su('select push_reminders from goal_plans where goal_id=$1 and user_id=$2', [gid(3), uid(2)]))[0].push_reminders, false);
        await db.exec('reset role; set role anon');
        await assert.rejects(() => query('select set_goal_plan_push_reminders($1,$2)', [gid(1), false]), /permission denied/);
        await asUser(1);
        assert.equal((await query('select set_goal_plan_push_reminders($1,$2) r', [gid(1), null]))[0].r.error, 'invalid_value');
    });

    await check('membership loss stops the toggle and is visible to the sender (member row gone)', async () => {
        await su('delete from goal_contributors where goal_id=$1 and user_id=$2', [gid(3), uid(2)]);
        await asUser(2);
        assert.equal((await toggle(3, true)).error, 'goal_not_found');
    });

    await check('a cleared plan cannot be toggled', async () => {
        await asUser(1);
        const rev = (await readPlan(1)).revision;
        await query('select clear_goal_plan($1,$2)', [gid(1), rev]);
        assert.equal((await toggle(1, true)).error, 'plan_not_found');
    });

    await check('delivery log: one claim per user per local date, a second claim inserts nothing', async () => {
        const claim = async (user, key, status = 'claimed') => su(
            `insert into goal_reminder_deliveries(user_id, period_key, goal_ids, status) values ($1,$2,$3::uuid[],$4)
             on conflict (user_id, period_key) do nothing returning id`, [uid(user), key, `{${gid(1)}}`, status]);
        assert.equal((await claim(1, '2026-11-06')).length, 1);
        assert.equal((await claim(1, '2026-11-06')).length, 0);
        assert.equal((await claim(1, '2026-11-07')).length, 1);
        assert.equal((await claim(2, '2026-11-06')).length, 1);
        await su("update goal_reminder_deliveries set status='uncertain', updated_at=now() where user_id=$1 and period_key='2026-11-06'", [uid(1)]);
        assert.equal((await claim(1, '2026-11-06')).length, 0); // an uncertain row still blocks a resend
        await assert.rejects(() => su("update goal_reminder_deliveries set status='maybe' where user_id=$1", [uid(2)]), /check/i);
    });

    await check('delivery log has no client access (RLS on, no grants)', async () => {
        await asUser(1);
        await assert.rejects(() => query('select * from goal_reminder_deliveries'), /permission denied/);
        await assert.rejects(() => query("insert into goal_reminder_deliveries(user_id, period_key) values ($1,'x')", [uid(1)]), /permission denied/);
        await db.exec('reset role; set role anon');
        await assert.rejects(() => query('select * from goal_reminder_deliveries'), /permission denied/);
        assert.equal((await su("select relrowsecurity from pg_class where relname='goal_reminder_deliveries'"))[0].relrowsecurity, true);
        await db.exec('reset role; set role service_role');
        assert.ok((await query('select count(*)::int c from goal_reminder_deliveries'))[0].c >= 3);
    });

    await check('master switch column exists with default true', async () => {
        await su('insert into user_notification_prefs(user_id) values ($1)', [uid(1)]);
        assert.equal((await su('select notify_goal_reminders from user_notification_prefs where user_id=$1', [uid(1)]))[0].notify_goal_reminders, true);
    });

    await check('cron: hourly sender and nightly prune are registered', async () => {
        const jobs = Object.fromEntries((await su('select jobname, schedule, command from cron.job')).map(j => [j.jobname, j]));
        assert.equal(jobs['goal-saving-reminders'].schedule, '5 * * * *');
        assert.match(jobs['goal-saving-reminders'].command, /cron_http_post\('goal-saving-reminders', 'goal-saving-reminders', 30000\)/);
        assert.equal(jobs['prune-goal-reminder-deliveries'].schedule, '55 3 * * *');
        assert.match(jobs['prune-goal-reminder-deliveries'].command, /interval '60 days'/);
    });

    await check('the migration re-runs cleanly and changes no preference', async () => {
        const before = await su('select goal_id, push_reminders from goal_plans order by goal_id');
        await db.exec(migration);
        await db.exec(cronMigration);
        assert.deepEqual(await su('select goal_id, push_reminders from goal_plans order by goal_id'), before);
        assert.equal((await su("select count(*)::int c from cron.job where jobname like 'goal-saving%'"))[0].c, 1);
    });

    console.log(`goal-saving-reminders smoke: ${passed} checks passed`);
} catch (error) {
    console.error('FAIL', error);
    process.exitCode = 1;
}
