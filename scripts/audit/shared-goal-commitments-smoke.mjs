// Rehearses supabase/migrations/20261009233341_shared_goal_commitments.sql (on
// top of 20261008220034_goal_plans.sql) in PGlite on a minimal stub of the live
// schema: only the member writes their own commitment, members see only the
// shared columns, private plans and reasons stay private, revoked members drop
// out, and a shared contribution records money exactly once.
//   PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/shared-goal-commitments-smoke.mjs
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
const share = async (goal, amount, { expected = null, req = 1, cadence = 'weekly', first = today } = {}) =>
    (await query('select save_shared_goal_commitment($1,$2,$3,$4,$5,$6) r',
        [gid(goal), amount, cadence, first, expected, rid(req)]))[0].r;
const savePrivate = async (goal, amount, { expected = null, req = 1, reason = null } = {}) =>
    (await query('select save_goal_plan($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) r',
        [gid(goal), amount, 'weekly', today, null, reason, null, 'in_app', expected, rid(req), '{}']))[0].r;
const groupPlan = async goal => (await query('select get_shared_goal_plan($1) r', [gid(goal)]))[0].r;
const contribute = async (goal, { goalAmt, src, cur = 'GBP', rate = 1, wallet, sub = null, req }) =>
    (await query('select record_shared_goal_contribution($1,$2,$3,$4,$5,$6,$7,$8,$9) r',
        [gid(goal), goalAmt, src, cur, rate, wallet ?? src, null, sub, rid(req)]))[0].r;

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
      is_shared boolean default false, archived_at timestamptz, parent_goal_id uuid,
      target_date timestamptz, created_at timestamptz default now());
    create table goal_contributors(goal_id uuid references goals, user_id uuid references auth.users, unique(goal_id, user_id));
    create table goal_contributions(id uuid primary key default gen_random_uuid(), goal_id uuid references goals,
      contributor_id uuid, amount numeric check (amount > 0), note text, source_amount numeric not null,
      source_currency text not null, exchange_rate numeric not null, sub_goal_id uuid references goals,
      created_at timestamptz default now());
    create table goal_withdrawals(id uuid primary key default gen_random_uuid(), goal_id uuid references goals,
      withdrawer_id uuid, amount numeric, created_at timestamptz default now());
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
    // 1: shared GBP goal owned by user 1, members 2 and 3 (4 is an outsider)
    // 2: personal goal of user 1;  3: shared EUR goal of user 1 with member 2
    // 5: a sub-goal of goal 1;    6: a sub-goal of goal 3
    await query("insert into goals(id,user_id,name,target_amount,current_amount,currency_code,is_shared) values ($1,$2,'Trip',600,360,'GBP',true)", [gid(1), uid(1)]);
    await query("insert into goals(id,user_id,name,target_amount,current_amount,currency_code,is_shared) values ($1,$2,'Bike',300,0,'GBP',false)", [gid(2), uid(1)]);
    await query("insert into goals(id,user_id,name,target_amount,current_amount,currency_code,is_shared) values ($1,$2,'Paris',500,0,'EUR',true)", [gid(3), uid(1)]);
    await query("insert into goals(id,user_id,name,target_amount,current_amount,currency_code,is_shared,parent_goal_id) values ($1,$2,'Flights',200,0,'GBP',true,$3)", [gid(5), uid(1), gid(1)]);
    await query("insert into goals(id,user_id,name,target_amount,current_amount,currency_code,is_shared,parent_goal_id) values ($1,$2,'Hotel',200,0,'EUR',true,$3)", [gid(6), uid(1), gid(3)]);
    await query('insert into goal_contributors values ($1,$2),($1,$3),($4,$2)', [gid(1), uid(2), uid(3), gid(3)]);
    // The owner also has a stray contributor row (the live detail RPC UNIONs without DISTINCT).
    await query('insert into goal_contributors values ($1,$2)', [gid(1), uid(1)]);

    await db.exec(await readFile(new URL('../../supabase/migrations/20261008220034_goal_plans.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../../supabase/migrations/20261009233341_shared_goal_commitments.sql', import.meta.url), 'utf8'));

    await check('the roster is verified membership, owner exactly once', async () => {
        await asUser(2);
        const p = await groupPlan(1);
        assert.deepEqual(p.members.map(m => [m.user_id, m.is_owner]), [[uid(1), true], [uid(2), false], [uid(3), false]]);
        assert.deepEqual(p.commitments, []);
    });

    await check('a member shares their own commitment; everyone sees the same public columns', async () => {
        await asUser(2);
        const r = await share(1, 10, { req: 1 });
        assert.equal(r.success, true);
        assert.equal(r.commitment.revision, 1);
        assert.equal(r.commitment.currency_code, 'GBP');
        assert.deepEqual(Object.keys(r.commitment).sort(),
            ['accepted_at', 'amount', 'cadence', 'currency_code', 'first_due_date', 'revision', 'updated_at', 'user_id']);
        await asUser(1);
        const p = await groupPlan(1);
        assert.equal(p.commitments.length, 1);
        assert.equal(p.commitments[0].user_id, uid(2));
        assert.equal(Number(p.commitments[0].amount), 10);
        assert.equal(Number(p.commitments[0].recorded_net_since_accept), 0);
    });

    await check('replaying the same share changes nothing; a stale revision is refused', async () => {
        await asUser(2);
        const dup = await share(1, 99, { req: 1, expected: 1 });
        assert.equal(dup.duplicate, true);
        assert.equal(Number(dup.commitment.amount), 10);
        const ok = await share(1, 15, { req: 2, expected: 1 });
        assert.equal(ok.commitment.revision, 2);
        const stale = await share(1, 20, { req: 3, expected: 1 });
        assert.equal(stale.error, 'revision_conflict');
        assert.equal(stale.revision, 2);
    });

    await check('the owner cannot accept for a member: their save only ever writes their own row', async () => {
        await asUser(1);
        const r = await share(1, 50, { req: 10 });
        assert.equal(r.commitment.user_id, uid(1));
        const rows = await su('select user_id, amount from goal_plans where goal_id=$1 order by user_id', [gid(1)]);
        assert.deepEqual(rows.map(x => [x.user_id, Number(x.amount)]), [[uid(1), 50], [uid(2), 15]]);
        await asUser(1);
        assert.equal((await query('select count(*)::int n from goal_plans where user_id=$1', [uid(2)]))[0].n, 0);
    });

    await check('a private plan and its reason never reach the group', async () => {
        await asUser(3);
        const priv = await savePrivate(1, 25, { req: 20, reason: 'Paying off my card first' });
        assert.equal(priv.success, true);
        await asUser(2);
        const p = await groupPlan(1);
        assert.equal(p.commitments.some(c => c.user_id === uid(3)), false);
        assert.equal(JSON.stringify(p).includes('Paying off'), false);
        // Sharing it later keeps the reason private.
        await asUser(3);
        const shared = await share(1, 25, { req: 21, expected: 1 });
        assert.equal(shared.success, true);
        await asUser(2);
        const p2 = await groupPlan(1);
        assert.equal(p2.commitments.some(c => c.user_id === uid(3)), true);
        assert.equal(JSON.stringify(p2).includes('Paying off'), false);
        assert.equal((await su('select reason from goal_plans where user_id=$1', [uid(3)]))[0].reason, 'Paying off my card first');
    });

    await check('a shared commitment cannot be changed through the private path', async () => {
        await asUser(3);
        const r = await savePrivate(1, 1, { req: 22, expected: 2 });
        assert.equal(r.error, 'shared_commitment');
    });

    await check('outsiders and personal goals are refused', async () => {
        await asUser(4);
        assert.equal((await groupPlan(1)).error, 'not_a_member');
        assert.equal((await share(1, 10, { req: 30 })).error, 'goal_not_found');
        await asUser(1);
        assert.equal((await share(2, 10, { req: 31 })).error, 'not_shared');
        assert.equal((await groupPlan(2)).error, 'goal_not_found');
    });

    await check('validation: amount, schedule, past first date', async () => {
        await asUser(2);
        assert.equal((await share(1, 0, { req: 40, expected: 2 })).error, 'invalid_amount');
        assert.equal((await share(1, 10, { req: 41, expected: 2, cadence: 'when_paid' })).error, 'invalid_schedule');
        assert.equal((await share(1, 10, { req: 42, expected: 2, first: '2020-01-01' })).error, 'invalid_first_due_date');
        const flex = await share(1, 10, { req: 43, expected: 2, cadence: 'when_paid', first: null });
        assert.equal(flex.success, true);
        assert.equal(flex.commitment.first_due_date, null);
    });

    await check('a shared contribution records once: goal, wallet, audit row, earmark', async () => {
        await asUser(2);
        const r = await contribute(1, { goalAmt: 15, src: 15, sub: gid(5), req: 50 });
        assert.equal(r.success, true);
        assert.equal(r.duplicate, false);
        assert.equal(Number(r.new_total), 375);
        const again = await contribute(1, { goalAmt: 15, src: 15, sub: gid(5), req: 50 });
        assert.equal(again.duplicate, true);
        const [g] = await su('select current_amount from goals where id=$1', [gid(1)]);
        assert.equal(Number(g.current_amount), 375);
        const [w] = await su('select manual_wallet_balance m, wallet_balance b from profiles where id=$1', [uid(2)]);
        assert.equal(Number(w.m), 485);
        assert.equal(Number(w.b), 485);
        assert.equal((await su("select count(*)::int n from transactions where user_id=$1 and category='Goal'", [uid(2)]))[0].n, 1);
        assert.equal((await su('select sub_goal_id from goal_contributions where request_id=$1', [rid(50)]))[0].sub_goal_id, gid(5));
    });

    await check('recorded totals since acceptance keep withdrawals negative', async () => {
        await su('insert into goal_withdrawals(goal_id, withdrawer_id, amount) values ($1,$2,5)', [gid(1), uid(2)]);
        await asUser(1);
        const p = await groupPlan(1);
        const b = p.commitments.find(c => c.user_id === uid(2));
        assert.equal(Number(b.recorded_net_since_accept), 10);
        assert.equal(Number(p.activity.added), 15);
        assert.equal(Number(p.activity.withdrawn), 5);
    });

    await check('contribution validation: currencies, foreign sub-goal, outsider', async () => {
        await asUser(2);
        assert.equal((await contribute(1, { goalAmt: 10, src: 12, req: 60 })).error, 'invalid_amount');
        assert.equal((await contribute(1, { goalAmt: 10, src: 10, sub: gid(6), req: 61 })).error, 'invalid_sub_goal');
        assert.equal((await contribute(1, { goalAmt: 10, src: 10, cur: 'USD', rate: 0.8, wallet: 10, req: 62 })).error, 'currency_mismatch');
        // GBP wallet into a EUR goal: typed £10 → €11.50 on the goal, £10 off the wallet.
        const fx = await contribute(3, { goalAmt: 11.5, src: 10, cur: 'GBP', rate: 1.15, wallet: 10, req: 63 });
        assert.equal(fx.success, true);
        assert.equal(fx.goal_currency, 'EUR');
        await asUser(4);
        assert.equal((await contribute(1, { goalAmt: 10, src: 10, req: 64 })).error, 'goal_not_found');
        await asUser(1);
        assert.equal((await contribute(2, { goalAmt: 10, src: 10, req: 65 })).error, 'goal_not_found');
    });

    await check('ending a commitment removes it from the group plan; recorded money stays', async () => {
        await asUser(3);
        const cur = (await query('select revision from goal_plans where user_id=$1', [uid(3)]))[0].revision;
        const r = (await query('select clear_goal_plan($1,$2) r', [gid(1), cur]))[0].r;
        assert.equal(r.cleared, true);
        await asUser(2);
        const p = await groupPlan(1);
        assert.equal(p.commitments.some(c => c.user_id === uid(3)), false);
        // A later private plan does not reappear in the group plan.
        await asUser(3);
        assert.equal((await savePrivate(1, 5, { req: 70 })).success, true);
        await asUser(2);
        assert.equal((await groupPlan(1)).commitments.some(c => c.user_id === uid(3)), false);
        assert.equal(Number((await su('select current_amount from goals where id=$1', [gid(1)]))[0].current_amount), 375);
    });

    await check('a removed member drops out of the plan and loses access', async () => {
        await su('delete from goal_contributors where goal_id=$1 and user_id=$2', [gid(1), uid(2)]);
        await asUser(1);
        const p = await groupPlan(1);
        assert.equal(p.commitments.some(c => c.user_id === uid(2)), false);
        assert.equal(p.members.some(m => m.user_id === uid(2)), false);
        await asUser(2);
        assert.equal((await groupPlan(1)).error, 'not_a_member');
        assert.equal((await share(1, 10, { req: 80, expected: 3 })).error, 'goal_not_found');
        // History is kept.
        assert.equal((await su('select count(*)::int n from goal_contributions where contributor_id=$1 and goal_id=$2', [uid(2), gid(1)]))[0].n, 1);
    });

    await check('no direct client writes and no anon access', async () => {
        await asUser(1);
        await assert.rejects(query("update goal_plans set shared_with_group=true"));
        await db.exec('reset role; set role anon');
        await assert.rejects(query('select get_shared_goal_plan($1)', [gid(1)]));
        await assert.rejects(query('select record_shared_goal_contribution($1,1,1,$2,1,1,null,null,$3)', [gid(1), 'GBP', rid(90)]));
        await db.exec('reset role; set role authenticated');
        await assert.rejects(query('select shared_commitment_json(gp) from goal_plans gp'));
    });

    console.log(`\n${passed} checks passed`);
} catch (e) {
    console.error('FAILED after', passed, 'checks:', e);
    process.exitCode = 1;
}
