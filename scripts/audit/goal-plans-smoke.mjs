// Rehearses supabase/migrations/20261008170000_goal_plans.sql in PGlite on a
// minimal stub of the live schema: plan revisions + request-id idempotency,
// owner-only privacy on shared goals, membership revocation, and an
// idempotent personal-goal saving that records money exactly once.
//   PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/goal-plans-smoke.mjs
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
const save = async (goal, amount, { expected = null, req = 1, cadence = 'weekly', first = today, checkpoint = null, reason = null } = {}) =>
    (await query('select save_goal_plan($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) r',
        [gid(goal), amount, cadence, first, checkpoint, reason, null, 'in_app', expected, rid(req), '{}'])) [0].r;
const record = async (goal, goalAmt, srcAmt, cur, rate, req) =>
    (await query('select record_personal_goal_saving($1,$2,$3,$4,$5,$6) r', [gid(goal), goalAmt, srcAmt, cur, rate, rid(req)]))[0].r;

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
    grant usage on schema public to authenticated, anon;
    grant select on goals, goal_contributions, profiles, transactions to authenticated;
    create function public.is_goal_member(p_goal_id uuid) returns boolean language sql stable security definer
      set search_path to 'public' as $$
        select exists (select 1 from public.goals g where g.id = p_goal_id and g.user_id = auth.uid())
            or exists (select 1 from public.goal_contributors c where c.goal_id = p_goal_id and c.user_id = auth.uid()); $$;
    grant execute on function public.is_goal_member(uuid) to authenticated;`);
    for (let n = 1; n <= 4; n++) {
        await query('insert into auth.users(id) values($1)', [uid(n)]);
        await query('insert into profiles(id, currency_code, manual_wallet_balance, wallet_balance) values($1,$2,500,500)', [uid(n), 'GBP']);
    }
    // 1: personal GBP goal of user 1; 2: shared goal owned by 1 with member 2; 3: EUR goal of user 1; 4: personal goal of user 3
    await query("insert into goals values ($1,$2,'Trip',300,20,'GBP',false,null)", [gid(1), uid(1)]);
    await query("insert into goals values ($1,$2,'Flat',1000,0,'GBP',true,null)", [gid(2), uid(1)]);
    await query("insert into goals values ($1,$2,'Paris',500,0,'EUR',false,null)", [gid(3), uid(1)]);
    await query("insert into goals values ($1,$2,'Bike',400,0,'GBP',false,null)", [gid(4), uid(3)]);
    await query('insert into goal_contributors values ($1,$2)', [gid(2), uid(2)]);

    await db.exec(await readFile(new URL('../../supabase/migrations/20261008170000_goal_plans.sql', import.meta.url), 'utf8'));

    await check('a plan is saved at revision 1 in the GOAL currency', async () => {
        await asUser(1);
        const r = await save(1, 20, { req: 1 });
        assert.equal(r.success, true);
        assert.equal(r.plan.revision, 1);
        assert.equal(r.plan.currency_code, 'GBP');
    });

    await check('replaying the same request changes nothing', async () => {
        await asUser(1);
        const r = await save(1, 99, { req: 1, expected: 1 });
        assert.equal(r.duplicate, true);
        assert.equal(Number(r.plan.amount), 20);
    });

    await check('a stale revision is refused with the current plan', async () => {
        await asUser(1);
        const ok = await save(1, 25, { req: 2, expected: 1 });
        assert.equal(ok.plan.revision, 2);
        const stale = await save(1, 30, { req: 3, expected: 1 });
        assert.equal(stale.error, 'revision_conflict');
        assert.equal(stale.plan.revision, 2);
        const fresh = await save(1, 30, { req: 4, expected: null });
        assert.equal(fresh.error, 'revision_conflict'); // a second device that thinks there is no plan
    });

    await check('validation: amount, schedule, past date, checkpoint above target', async () => {
        await asUser(1);
        assert.equal((await save(3, 0, { req: 10 })).error, 'invalid_amount');
        assert.equal((await save(3, 10, { req: 11, cadence: 'when_paid' })).error, 'invalid_schedule');
        assert.equal((await save(3, 10, { req: 12, first: '2020-01-01' })).error, 'invalid_first_due_date');
        assert.equal((await save(3, 10, { req: 13, checkpoint: 501 })).error, 'invalid_checkpoint');
        const wp = await save(3, 10, { req: 14, cadence: 'when_paid', first: null });
        assert.equal(wp.success, true);
        assert.equal(wp.plan.currency_code, 'EUR');
    });

    await check('a non-member cannot plan someone else\'s goal', async () => {
        await asUser(2);
        assert.equal((await save(1, 10, { req: 20 })).error, 'goal_not_found');
        assert.equal((await query('select count(*)::int n from goal_plans'))[0].n, 0);
    });

    await check('a shared-goal member\'s reason is private to them', async () => {
        await asUser(2);
        const r = await save(2, 10, { req: 30, reason: 'First trip with my sister' });
        assert.equal(r.success, true);
        assert.equal((await query('select reason from goal_plans'))[0].reason, 'First trip with my sister');
        await asUser(1); // the goal's owner
        assert.equal((await query('select count(*)::int n from goal_plans where goal_id=$1', [gid(2)]))[0].n, 0);
    });

    await check('revoking membership hides and locks the member\'s plan', async () => {
        await su('delete from goal_contributors where goal_id=$1 and user_id=$2', [gid(2), uid(2)]);
        await asUser(2);
        assert.equal((await query('select count(*)::int n from goal_plans'))[0].n, 0);
        assert.equal((await query('select set_goal_plan_snooze($1,$2) r', [gid(2), today]))[0].r.error, 'goal_not_found');
    });

    await check('clients cannot write goal_plans directly; anon cannot call the RPCs', async () => {
        await asUser(1);
        await assert.rejects(query("update goal_plans set amount = 1"));
        await assert.rejects(query("insert into goal_plans(goal_id,user_id,amount,currency_code,cadence,first_due_date) values ($1,$2,1,'GBP','weekly',current_date)", [gid(1), uid(1)]));
        await db.exec('reset role; set role anon');
        await assert.rejects(query('select save_goal_plan($1,1,$2,null,null,null,null,$3,null,$4,$5)', [gid(1), 'when_paid', 'in_app', rid(99), '{}']));
    });

    await check('snooze and clear never touch money', async () => {
        await asUser(1);
        const before = await su('select manual_wallet_balance w from profiles where id=$1', [uid(1)]);
        await asUser(1);
        assert.equal((await query('select set_goal_plan_snooze($1,$2) r', [gid(1), today]))[0].r.success, true);
        assert.equal((await query('select clear_goal_plan($1,$2) r', [gid(1), 1]))[0].r.error, 'revision_conflict');
        assert.equal((await query('select clear_goal_plan($1,$2) r', [gid(1), 2]))[0].r.cleared, true);
        const after = await su('select manual_wallet_balance w from profiles where id=$1', [uid(1)]);
        assert.deepEqual(after, before);
    });

    await check('a saving is recorded once: goal, wallet and audit row move together', async () => {
        await asUser(1);
        const r = await record(1, 15, 15, 'GBP', 1, 100);
        assert.equal(r.success, true);
        assert.equal(Number(r.new_total), 35);
        const replay = await record(1, 15, 15, 'GBP', 1, 100);
        assert.equal(replay.duplicate, true);
        assert.equal(replay.contribution_id, r.contribution_id);
        const [g] = await su('select current_amount from goals where id=$1', [gid(1)]);
        const [p] = await su('select manual_wallet_balance, wallet_balance from profiles where id=$1', [uid(1)]);
        const [{ n }] = await su("select count(*)::int n from transactions where external_id like 'goalsave:%'");
        const [{ c }] = await su('select count(*)::int c from goal_contributions');
        assert.equal(Number(g.current_amount), 35);
        assert.equal(Number(p.manual_wallet_balance), 485);
        assert.equal(Number(p.wallet_balance), 485);
        assert.equal(n, 1);
        assert.equal(c, 1);
    });

    await check('FX provenance is stored as typed; mismatched same-currency amounts are refused', async () => {
        await asUser(1);
        const fx = await record(3, 11.6, 10, 'GBP', 1.16, 101);
        assert.equal(fx.success, true);
        const [row] = await su('select amount, source_amount, source_currency, exchange_rate from goal_contributions where id=$1', [fx.contribution_id]);
        assert.deepEqual([Number(row.amount), Number(row.source_amount), row.source_currency, Number(row.exchange_rate)], [11.6, 10, 'GBP', 1.16]);
        await asUser(1);
        assert.equal((await record(1, 20, 15, 'GBP', 1, 102)).error, 'invalid_amount');
        assert.equal((await record(1, 15, 15, 'EUR', 1, 103)).error, 'currency_mismatch');
    });

    await check('only the owner of a PERSONAL goal can record into it', async () => {
        await asUser(1);
        assert.equal((await record(2, 10, 10, 'GBP', 1, 104)).error, 'goal_not_found'); // shared
        await asUser(2);
        assert.equal((await record(1, 10, 10, 'GBP', 1, 105)).error, 'goal_not_found'); // not theirs
        await asUser(1);
        assert.equal((await record(1, -5, -5, 'GBP', 1, 106)).error, 'invalid_amount');
    });

    console.log(`\n${passed} goal-plans checks passed`);
} catch (err) {
    console.error(err);
    process.exitCode = 1;
}
