// SQL-text checks for the UK-activation lifecycle migrations (W10). They are
// staged, not applied, so these pin the properties a reviewer would otherwise
// have to re-derive by hand before `apply_migration`.

import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';

function migration(name: string): string {
    return readFileSync(join(__dirname, '../supabase/migrations', name), 'utf8');
}

/** SQL with full-line `--` comments removed (the headers quote the old bodies). */
function code(sql: string): string {
    return sql
        .split('\n')
        .filter((line) => !line.trimStart().startsWith('--'))
        .join('\n');
}

/** The dollar-quoted bodies of every function in the file. */
function functionBodies(sql: string): string[] {
    const bodies: string[] = [];
    const re = /AS\s+(\$[a-z_]*\$)([\s\S]*?)\1/gi;
    for (const m of code(sql).matchAll(re)) bodies.push(m[2]);
    return bodies;
}

/** Every relation named after FROM or JOIN (subqueries and EXTRACT(... FROM (...)) are skipped). */
function relations(body: string): string[] {
    const names: string[] = [];
    for (const m of body.matchAll(/\b(?:from|join)\s+([A-Za-z_][A-Za-z0-9_.]*)/gi)) names.push(m[1]);
    return names;
}

const M100450 = migration('20260923100450_lifecycle_activation_real_expense.sql');
const M100400 = migration('20260923100400_lifecycle_messages_email_class.sql');
const M100500 = migration('20260923100500_no_expense_backlog_cohort.sql');

describe('100450 lifecycle cohort: real-expense activation', () => {
    const sql = code(M100450);
    const cohort = sql.slice(sql.indexOf('CREATE FUNCTION public.get_lifecycle_cohort'));

    it('defines is_real_expense exactly as BUILD_SPEC §1', () => {
        expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.is_real_expense\(p_type text, p_category text, p_is_sample boolean\)/);
        expect(sql).toMatch(/IMMUTABLE\s+SET search_path = ''/);
        expect(sql).toMatch(/p_type = 'expense'/);
        expect(sql).toMatch(/coalesce\(p_category, ''\) NOT IN \('Initial Setup', 'Adjustment', 'Manual Stash', 'Goal'\)/);
        expect(sql).toMatch(/NOT coalesce\(p_is_sample, false\)/);
        expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.is_real_expense\(text, text, boolean\) TO authenticated, service_role;/);
    });

    it('keeps the live signature and attributes', () => {
        expect(sql).toMatch(/DROP FUNCTION public\.get_lifecycle_cohort\(timestamp with time zone, boolean\);/);
        expect(cohort).toMatch(/p_include_dormant boolean DEFAULT false/);
        expect(cohort).toMatch(/LANGUAGE sql\s+STABLE SECURITY DEFINER\s+SET search_path TO ''/);
    });

    it('appends has_expense then has_daily_reminder after the live columns', () => {
        const returns = cohort.match(/RETURNS TABLE\(([\s\S]*?)\)\s*LANGUAGE/);
        expect(returns).not.toBeNull();
        const columns = returns![1].split(',').map((c) => c.trim().split(/\s+/)[0]).filter(Boolean);
        expect(columns[columns.length - 1]).toBe('has_daily_reminder');
        // Every live column is still there, in the live order.
        expect(columns).toEqual([
            'user_id', 'email', 'language', 'full_name', 'nickname', 'currency_symbol', 'is_pro',
            'has_push', 'activated', 'account_age_hours', 'days_inactive', 'has_expense', 'has_daily_reminder',
        ]);
    });

    it('counts a balance check-in as logging, and reports the daily reminder', () => {
        expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.is_balance_checkin\(p_merchant text, p_is_sample boolean\)/);
        expect(sql).toMatch(/coalesce\(p_merchant, ''\) = 'Balance check-in'/);
        const body = functionBodies(M100450).find((b) => b.includes('AS has_expense'))!;
        expect((body.match(/public\.is_balance_checkin\(tx\.merchant, tx\.is_sample\)/g) ?? []).length).toBe(2);
        expect(body).toMatch(/p\.logging_reminder_minutes IS NOT NULL AS has_daily_reminder/);
    });

    it('bases activation and has_expense on is_real_expense, and counts Atlas messages', () => {
        const body = functionBodies(M100450).find((b) => b.includes('AS has_expense'))!;
        expect(body).toBeDefined();
        expect((body.match(/public\.is_real_expense\(tx\.type, tx\.category, tx\.is_sample\)/g) ?? []).length).toBe(2);
        expect(body).toMatch(/ch\.role = 'user'\s+AND c\.persona = 'atlas'/);
        expect(body).not.toMatch(/atlas_messages_this_month/);
    });

    it('only returns and targets confirmed, non-suppressed email addresses', () => {
        const body = functionBodies(M100450).find((b) => b.includes('AS has_expense'))!;
        expect(body).toMatch(/AND u\.email_confirmed_at IS NOT NULL\s+AND NOT EXISTS \(\s*SELECT 1 FROM public\.email_suppressions s/);
        expect(body).toMatch(/AND u\.email IS NOT NULL\s+AND u\.email_confirmed_at IS NOT NULL/);
    });

    it('does not count a device that said "Don\'t Allow" as a push user', () => {
        const body = functionBodies(M100450).find((b) => b.includes('AS has_expense'))!;
        expect(body).toMatch(/COALESCE\(np\.notify_lifecycle, true\)\s+AND COALESCE\(p\.notification_state, 'full'\) <> 'denied'\s+AND EXISTS \(SELECT 1 FROM public\.push_tokens pt WHERE pt\.user_id = p\.id\)\s+\) AS has_push/);
    });

    it('leaves internal accounts out of the cohort, in the live function only', () => {
        const body = functionBodies(M100450).find((b) => b.includes('AS has_expense'))!;
        expect(body).toMatch(/WHERE p\.has_completed_onboarding = true\s+AND NOT p\.is_internal\s/);
    });

    it('sorts after 100400 and before 100500 (it needs is_real_expense for the backlog)', () => {
        const { readdirSync } = require('fs') as typeof import('fs');
        const files = readdirSync(join(__dirname, '../supabase/migrations')).filter((f: string) => f.startsWith('20260923'));
        const sorted = [...files].sort();
        const at = (prefix: string) => sorted.findIndex((f) => f.startsWith(prefix));
        expect(at('20260923100200')).toBeLessThan(at('20260923100450'));
        expect(at('20260923100400')).toBeLessThan(at('20260923100450'));
        expect(at('20260923100450')).toBeLessThan(at('20260923100500'));
        expect(files.some((f: string) => f.startsWith('20260923100300'))).toBe(false);
    });

    it('re-applies the service-role-only grants', () => {
        expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.get_lifecycle_cohort\(timestamp with time zone, boolean\) FROM PUBLIC, anon, authenticated;/);
        expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.get_lifecycle_cohort\(timestamp with time zone, boolean\) TO service_role;/);
    });

    it('carries the pulled live body in its header as the rollback', () => {
        expect(M100450).toMatch(/-- ─── ROLLBACK: the live definition this replaces/);
        expect(M100450).toMatch(/--             COALESCE\(p\.atlas_messages_this_month, 0\) > 0/);
    });
});

describe('100450 and 100500: every relation is schema-qualified', () => {
    it.each([
        ['100450', M100450],
        ['100500', M100500],
    ])('%s qualifies every relation with public. or auth.', (_name, sql) => {
        const bodies = functionBodies(sql);
        expect(bodies.length).toBeGreaterThan(0);
        const names = bodies.flatMap(relations);
        expect(names.length).toBeGreaterThan(0);
        for (const name of names) expect(name).toMatch(/^(public|auth)\./);
    });
});

describe('100500 no-expense backlog cohort', () => {
    const sql = code(M100500);

    it('is a service-role-only, stable, security-definer SQL function with an empty search_path', () => {
        expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.get_no_expense_backlog\(p_now timestamptz\)\s+RETURNS TABLE\(user_id uuid\)/);
        expect(sql).toMatch(/LANGUAGE sql\s+STABLE SECURITY DEFINER\s+SET search_path TO ''/);
        expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.get_no_expense_backlog\(timestamptz\) FROM PUBLIC, anon, authenticated;/);
        expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.get_no_expense_backlog\(timestamptz\) TO service_role;/);
    });

    it('joins public.user_notification_prefs and honours the lifecycle email opt-out', () => {
        expect(sql).toMatch(/LEFT JOIN public\.user_notification_prefs np ON np\.user_id = p\.id/);
        expect(sql).toMatch(/coalesce\(np\.notify_lifecycle_email, true\)/);
    });

    it('applies every eligibility rule', () => {
        expect(sql).toMatch(/NOT coalesce\(u\.is_anonymous, false\)/);
        expect(sql).toMatch(/u\.email IS NOT NULL/);
        expect(sql).toMatch(/u\.email_confirmed_at IS NOT NULL/);
        expect(sql).toMatch(/NOT p\.is_internal/);
        expect(sql).toMatch(/public\.email_suppressions s\s+WHERE s\.email = lower\(u\.email::text\)/);
        expect(sql).toMatch(/u\.created_at <= p_now - interval '18 days'/);
        expect(sql).toMatch(/public\.is_real_expense\(t\.type, t\.category, t\.is_sample\)/);
        expect(sql).toMatch(/public\.is_balance_checkin\(t\.merchant, t\.is_sample\)/);
        expect(sql).toMatch(/ORDER BY p\.id/);
    });
});

describe('100400 lifecycle_messages email class', () => {
    const sql = code(M100400);

    it('adds the four columns additively, with a guarded CHECK', () => {
        for (const col of ['email_class text', 'provider_message_id text', 'opened_at timestamptz', 'clicked_at timestamptz']) {
            expect(sql).toContain(`ADD COLUMN IF NOT EXISTS ${col}`);
        }
        expect(sql).toMatch(/IF NOT EXISTS \(\s*SELECT 1 FROM pg_constraint/);
        expect(sql).toMatch(/CHECK \(email_class IS NULL OR email_class IN \('marketing', 'transactional'\)\)/);
    });

    it('adds the cap index and the partial provider-id index', () => {
        expect(sql).toMatch(/ON public\.lifecycle_messages \(user_id, channel, sent_at DESC\)/);
        expect(sql).toMatch(/ON public\.lifecycle_messages \(provider_message_id\)\s+WHERE provider_message_id IS NOT NULL/);
    });

    it('never drops or rewrites existing data beyond the email_class backfill', () => {
        expect(sql).not.toMatch(/\bDROP (TABLE|COLUMN)\b/i);
        expect(sql).not.toMatch(/\bDELETE FROM\b/i);
        expect((sql.match(/\bUPDATE public\./g) ?? []).length).toBe(1);
    });
});

/**
 * Executes 100450 and 100500 in PGlite (synthetic Postgres, never Supabase)
 * against stubs of the live tables they read, and checks who each function
 * returns. Same opt-in as freeScanAllowanceMigration.test.ts: runs when
 * PGLITE_MODULE points at an install, and REQUIRE_SQL_SMOKE=1 turns a missing
 * install into a failure.
 */
const PGLITE_MODULE = process.env.PGLITE_MODULE;
const SQL_SMOKE_REQUIRED = process.env.REQUIRE_SQL_SMOKE === '1';
const describeDb = PGLITE_MODULE || SQL_SMOKE_REQUIRED ? describe : describe.skip;

const LIFECYCLE_STUB_SQL = `
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz,
        is_anonymous boolean default false, created_at timestamptz not null default now());
    create table public.profiles(id uuid primary key references auth.users(id),
        has_completed_onboarding boolean default false, created_at timestamptz not null default now(),
        last_active_at timestamptz, language text, full_name text, nickname text, currency_symbol text,
        is_pro boolean default false, is_internal boolean not null default false,
        atlas_messages_this_month integer default 0, notification_state text,
        logging_reminder_minutes smallint);
    create table public.user_notification_prefs(user_id uuid primary key, notify_lifecycle boolean,
        notify_lifecycle_email boolean);
    create table public.push_tokens(user_id uuid, token text);
    create table public.email_suppressions(email text primary key);
    create table public.transactions(id serial primary key, user_id uuid, type text, category text,
        is_sample boolean, merchant text);
    create table public.conversations(id uuid primary key, persona text);
    create table public.chat_history(id serial primary key, user_id uuid, role text, conversation_id uuid);
    -- The live function the migration drops (its body does not matter here).
    create function public.get_lifecycle_cohort(p_now timestamptz, p_include_dormant boolean default false)
        returns table(user_id uuid) language sql stable as $$ select null::uuid where false $$;
`;

const LIFECYCLE_SMOKE = `
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(process.env.PGLITE_URL);
const db = new PGlite();
const q = async (text, params) => (await db.query(text, params)).rows.map((r) => ({ ...r }));
const id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
async function user(n, { email = 'u' + n + '@uni.ac.uk', confirmed = true, anon = false, ageDays = 1,
    onboarded = true, internal = false, optOutEmail = null } = {}) {
    await db.query("insert into auth.users(id, email, email_confirmed_at, is_anonymous, created_at) values ($1, $2, case when $3 then now() end, $4, now() - make_interval(days => $5))",
        [id(n), email, confirmed, anon, ageDays]);
    await db.query("insert into public.profiles(id, has_completed_onboarding, created_at, is_internal) values ($1, $2, now() - make_interval(days => $3), $4)",
        [id(n), onboarded, ageDays, internal]);
    if (optOutEmail !== null) await db.query('insert into public.user_notification_prefs(user_id, notify_lifecycle, notify_lifecycle_email) values ($1, true, $2)', [id(n), !optOutEmail]);
}
const spend = (n, category = 'Food', type = 'expense', sample = false) =>
    db.query('insert into public.transactions(user_id, type, category, is_sample) values ($1, $2, $3, $4)', [id(n), type, category, sample]);
const checkIn = (n) =>
    db.query("insert into public.transactions(user_id, type, category, is_sample, merchant) values ($1, 'transfer', 'Adjustment', false, 'Balance check-in')", [id(n)]);
try {
    await db.exec(process.env.STUB_SQL);
    for (const f of process.env.MIGRATION_PATHS.split('|')) await db.exec(readFileSync(f, 'utf8'));

    // is_real_expense: the one definition.
    const real = async (t, c, s) => (await q('select public.is_real_expense($1, $2, $3) as r', [t, c, s]))[0].r;
    assert.equal(await real('expense', 'Food', false), true);
    assert.equal(await real('expense', null, null), true);
    for (const c of ['Initial Setup', 'Adjustment', 'Manual Stash', 'Goal']) assert.equal(await real('expense', c, false), false, c);
    assert.equal(await real('expense', 'Food', true), false);
    assert.equal(await real('income', 'Food', false), false);

    // ── get_lifecycle_cohort ──
    await user(1); await spend(1);                               // logged a real expense
    await user(2); await spend(2, 'Initial Setup');              // onboarding setup row only
    await user(3); await spend(3);                               // internal (owner / QA / demo)
    await db.query('update public.profiles set is_internal = true where id = $1', [id(3)]);
    await user(4);                                               // asked Atlas, logged nothing
    await db.query("insert into public.conversations(id, persona) values ($1, 'atlas')", [id(904)]);
    await db.query("insert into public.chat_history(user_id, role, conversation_id) values ($1, 'user', $2)", [id(4), id(904)]);
    await user(5, { confirmed: false });                         // unconfirmed address
    await user(6); await db.query("insert into public.email_suppressions(email) values ('u6@uni.ac.uk')");
    await user(7, { onboarded: false });                         // never finished onboarding
    await user(8, { ageDays: 30 });                              // past the 18-day drip, not dormant-eligible
    await user(9); await spend(9, 'Food', 'expense', true);      // sample data only
    await user(10); await checkIn(10);                           // balance check-in only
    await db.query('update public.profiles set logging_reminder_minutes = 1230 where id = $1', [id(10)]);

    const cohort = await q('select * from public.get_lifecycle_cohort(now(), false) order by user_id');
    const byId = Object.fromEntries(cohort.map((r) => [r.user_id, r]));
    assert.deepEqual(Object.keys(byId).sort(), [1, 2, 4, 5, 6, 9, 10].map(id).sort());
    assert.equal(byId[id(10)].has_expense, true); assert.equal(byId[id(10)].activated, true);
    assert.equal(byId[id(10)].has_daily_reminder, true);
    assert.equal(byId[id(1)].has_daily_reminder, false);
    assert.equal(byId[id(1)].has_expense, true);  assert.equal(byId[id(1)].activated, true);
    assert.equal(byId[id(2)].has_expense, false); assert.equal(byId[id(2)].activated, false);
    assert.equal(byId[id(4)].has_expense, false); assert.equal(byId[id(4)].activated, true);
    assert.equal(byId[id(9)].has_expense, false);
    assert.equal(byId[id(1)].email, 'u1@uni.ac.uk');
    assert.equal(byId[id(5)].email, null);
    assert.equal(byId[id(6)].email, null);
    assert.equal(Object.keys(cohort[0]).at(-1), 'has_daily_reminder');

    // has_push: a token counts unless the device said "Don't Allow".
    await db.query("insert into public.push_tokens(user_id, token) values ($1, 't1'), ($2, 't2'), ($3, 't4')", [id(1), id(2), id(4)]);
    await db.query("update public.profiles set notification_state = 'denied' where id = $1", [id(2)]);
    await db.query("update public.profiles set notification_state = 'quiet' where id = $1", [id(4)]);
    const push = Object.fromEntries((await q('select user_id, has_push from public.get_lifecycle_cohort(now(), false)')).map((r) => [r.user_id, r.has_push]));
    assert.equal(push[id(1)], true);   // token, state not reported yet
    assert.equal(push[id(2)], false);  // token, denied
    assert.equal(push[id(4)], true);   // token, quiet
    assert.equal(push[id(5)], false);  // no token

    // ── get_no_expense_backlog ──
    await user(20, { ageDays: 25 });                              // in
    await user(21, { ageDays: 25 }); await spend(21);             // logged: out
    await user(22, { ageDays: 25, internal: true });              // internal: out
    await user(23, { ageDays: 25, anon: true });                  // anonymous: out
    await user(24, { ageDays: 25, confirmed: false });            // unconfirmed: out
    await user(25, { ageDays: 25, optOutEmail: true });           // opted out: out
    await user(26, { ageDays: 10 });                              // too new: out
    await user(27, { ageDays: 25 }); await spend(27, 'Adjustment'); // only a balance adjustment: in
    await user(28, { ageDays: 25 }); await checkIn(28);           // checked in: out
    const backlog = (await q('select user_id from public.get_no_expense_backlog(now())')).map((r) => r.user_id);
    assert.deepEqual(backlog.filter((u) => u >= id(20)), [id(20), id(27)]);
    assert.ok(backlog.includes(id(8)));   // 30 days old, never logged, confirmed
    assert.ok(!backlog.includes(id(1)));

    // Service role only.
    await db.exec('set role authenticated');
    await assert.rejects(q('select * from public.get_lifecycle_cohort(now(), false)'), /permission denied/);
    await assert.rejects(q('select * from public.get_no_expense_backlog(now())'), /permission denied/);
    await db.exec('reset role');
    console.log('PASS lifecycle migrations smoke');
} finally {
    await db.close();
}
`;

describeDb('lifecycle migrations 100450 + 100500 (PGlite smoke)', () => {
    it('execute and return the right people', () => {
        if (!PGLITE_MODULE) {
            throw new Error('REQUIRE_SQL_SMOKE=1 but PGLITE_MODULE is not set, so the migration SQL was never executed.');
        }
        const dir = join(__dirname, '../supabase/migrations');
        const res = spawnSync(process.execPath, ['--input-type=module', '-e', LIFECYCLE_SMOKE], {
            encoding: 'utf8',
            timeout: 90_000,
            env: {
                ...process.env,
                PGLITE_URL: pathToFileURL(PGLITE_MODULE as string).href,
                MIGRATION_PATHS: [
                    join(dir, '20260923100450_lifecycle_activation_real_expense.sql'),
                    join(dir, '20260923100500_no_expense_backlog_cohort.sql'),
                ].join('|'),
                STUB_SQL: LIFECYCLE_STUB_SQL,
            },
        });
        if (res.status !== 0) {
            throw new Error(`smoke failed (exit ${res.status})\n${res.stdout}\n${res.stderr}`);
        }
        expect(res.stdout).toContain('PASS lifecycle migrations smoke');
    }, 120_000);
});


describe('scripts/lifecycle/no-expense-backlog.sql', () => {
    const backlog = readFileSync(join(__dirname, '../scripts/lifecycle/no-expense-backlog.sql'), 'utf8');

    it('reads each chunk\'s own pg_net response by request id, never the newest row', () => {
        const code = backlog.split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');
        expect(code.match(/timeout_milliseconds := 300000\) as request_id;/g) ?? []).toHaveLength(4);
        expect(code.match(/from net\._http_response where id = <request_id>;/g) ?? []).toHaveLength(4);
        expect(code).not.toMatch(/order by created desc/i);
    });
});

const EMAIL_CLASS_SMOKE = `
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(process.env.PGLITE_URL);
const db = new PGlite();
const q = async (text, params) => (await db.query(text, params)).rows.map((r) => ({ ...r }));
try {
    await db.exec(\`
        create role anon; create role authenticated; create role service_role bypassrls;
        create table public.lifecycle_messages(id uuid primary key default gen_random_uuid(),
            user_id uuid not null, touch_key text not null, channel text not null,
            sent_at timestamptz not null default now());
        insert into public.lifecycle_messages(user_id, touch_key, channel) values
            (gen_random_uuid(), 'email_d14_winback', 'email'),
            (gen_random_uuid(), 'friend_request:1', 'email'),
            (gen_random_uuid(), 'd1_log', 'push');
    \`);
    const sql = readFileSync(process.env.MIGRATION_PATH, 'utf8');
    await db.exec(sql);
    const first = await q("select touch_key, email_class from public.lifecycle_messages order by touch_key");
    assert.deepEqual(first.map((r) => r.email_class), [null, 'marketing', 'transactional']);

    // After go-live, lifecycle-push keeps a claim with nothing sent as NULL.
    await db.exec("update public.lifecycle_messages set email_class = null where touch_key = 'email_d14_winback'");
    // A re-run must not turn it back into 'marketing'.
    await db.exec(sql);
    const again = await q("select email_class from public.lifecycle_messages where touch_key = 'email_d14_winback'");
    assert.equal(again[0].email_class, null);
    // The trigger still classifies new rows.
    await db.exec("insert into public.lifecycle_messages(user_id, touch_key, channel) values (gen_random_uuid(), 'adhoc:no_expense_backlog:2026-10', 'email')");
    const fresh = await q("select email_class from public.lifecycle_messages where touch_key = 'adhoc:no_expense_backlog:2026-10'");
    assert.equal(fresh[0].email_class, 'marketing');
    console.log('PASS email_class smoke');
} finally {
    await db.close();
}
`;

describeDb('migration 100400 (PGlite smoke)', () => {
    it('backfills on the first apply only, so a re-run keeps "claim kept, nothing sent" rows NULL', () => {
        if (!PGLITE_MODULE) {
            throw new Error('REQUIRE_SQL_SMOKE=1 but PGLITE_MODULE is not set, so the migration SQL was never executed.');
        }
        const res = spawnSync(process.execPath, ['--input-type=module', '-e', EMAIL_CLASS_SMOKE], {
            encoding: 'utf8',
            timeout: 90_000,
            env: {
                ...process.env,
                PGLITE_URL: pathToFileURL(PGLITE_MODULE as string).href,
                MIGRATION_PATH: join(__dirname, '../supabase/migrations/20260923100400_lifecycle_messages_email_class.sql'),
            },
        });
        if (res.status !== 0) {
            throw new Error(`smoke failed (exit ${res.status})\n${res.stdout}\n${res.stderr}`);
        }
        expect(res.stdout).toContain('PASS email_class smoke');
    }, 120_000);
});
