/**
 * Guards for the staged Solon lifetime free-call migration (U1,
 * 20260928224937). The SQL is applied by name through MCP, never from this
 * repo, so the test pins the contract gemini-proxy and _shared/auth.ts code
 * against: one free Solon call per account for any account age, with the same
 * Pro branch / row lock / 30-minute grant. has_active_solon_grant is left
 * untouched on purpose. The text guards always run; the PGlite smoke at the
 * bottom executes the SQL when PGLITE_MODULE is set.
 */
import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';

const MIGRATION_PATH = join(__dirname, '../supabase/migrations/20260928224937_solon_free_call_lifetime.sql');
const raw = readFileSync(MIGRATION_PATH, 'utf8');
// Executable SQL only: the header quotes the live definitions for the rollback.
const sql = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .toLowerCase();

function fnBody(name: string): string {
    const start = sql.indexOf(`create or replace function public.${name}(`);
    expect(start).toBeGreaterThan(-1);
    const end = sql.indexOf('$$;', start);
    expect(end).toBeGreaterThan(start);
    return sql.slice(start, end);
}

function onlyGrants(fn: string): string[] {
    const escaped = fn.replace(/[()]/g, '\\$&');
    return sql.match(new RegExp(`grant execute on function public\\.${escaped} to ([^;]+);`, 'g')) ?? [];
}

describe('solon lifetime free call migration: consume_solon_call', () => {
    it('drops the 7-day signup window', () => {
        const solon = fnBody('consume_solon_call');
        expect(solon).not.toContain('signup_window');
        expect(solon).not.toContain('within_window');
        expect(solon).not.toContain('created_at');
        expect(solon).not.toContain("interval '7 days'");
        // 'window_expired' is gone from every executable path (only the
        // commented rollback still quotes it).
        expect(sql).not.toContain('window_expired');
        expect(raw).toContain("RETURN QUERY SELECT false, 'window_expired'::text, false;");
    });

    it('keeps the signature, Pro branch, row lock, grant window and reason strings', () => {
        const solon = fnBody('consume_solon_call');
        expect(solon).toContain('consume_solon_call(p_user_id uuid)\nreturns table(allowed boolean, reason text, is_free_call boolean)');
        expect(solon).toMatch(/language plpgsql\s+security definer\s+set search_path to 'public'/);
        expect(solon).toMatch(/where id = p_user_id\s+for update;/);
        expect(solon).toContain('if v_is_pro and (v_period_end is null or v_period_end > v_now) then');
        expect(solon).toContain("v_grant_window  constant interval := interval '30 minutes';");
        expect(solon).toContain('if v_used_at is not null and v_used_at > (v_now - v_grant_window) then');
        for (const reason of ['no_user', 'no_profile', 'pro', 'free_call_started', 'free_call_active', 'free_call_spent']) {
            expect(solon).toContain(`'${reason}'::text`);
        }
        expect(solon.match(/'[a-z_]+'::text/g)?.length).toBe(6);
    });

    it('keeps consume_solon_call service_role only', () => {
        expect(sql).toContain('revoke all on function public.consume_solon_call(uuid) from public;');
        expect(sql).toContain('revoke all on function public.consume_solon_call(uuid) from anon, authenticated;');
        expect(onlyGrants('consume_solon_call(uuid)')).toEqual([
            'grant execute on function public.consume_solon_call(uuid) to service_role;',
        ]);
    });
});

describe('solon lifetime free call migration: scope and header', () => {
    it('redefines only consume_solon_call and nothing from the free-tries file', () => {
        expect(sql.match(/create or replace function /g)?.length).toBe(1);
        expect(sql).not.toMatch(/free_try|free_tries|free_action_usage|onboarding_scan_count/);
    });

    it('does NOT redefine has_active_solon_grant (left with its window: nothing calls it)', () => {
        // Without the window it would say true for every free user who never
        // called, a latent unlimited STT/TTS grant if its caller came back.
        expect(sql).not.toContain('has_active_solon_grant');
        expect(raw).not.toContain('FUNCTION public.has_active_solon_grant');
        expect(raw).toContain('has_active_solon_grant is\n-- deliberately left with its 7-day window because nothing calls it.');
    });

    it('is staged, applied by name, independent, with verification SQL and a rollback', () => {
        expect(raw).toMatch(/^-- APPLIED 2026-09-28 to prod/);
        expect(raw).toContain('MCP apply_migration (name: solon_free_call_lifetime)');
        expect(raw).toContain('never `supabase db push`');
        expect(raw).toContain('INDEPENDENT of 20260928224618_free_tries.sql');
        expect(raw).toContain('-- ── Verify after applying (read-only)');
        expect(raw).toContain("where name = 'solon_free_call_lifetime';");
        expect(raw).toContain('--   CREATE OR REPLACE FUNCTION public.consume_solon_call(p_user_id uuid)');
        expect(raw).toContain("--       v_signup_window constant interval := interval '7 days';");
    });

    it('ties applying to the whisper-stt + tts-stream redeploy without the 7-day window', () => {
        expect(raw).toContain('Apply TOGETHER with redeploying whisper-stt AND tts-stream');
        expect(raw).toContain('requireSolonVoiceAccess has NO\n-- 7-day window');
        expect(raw).toContain('gets 402 from STT/TTS');
        expect(raw).toContain('lib/solonFreeCall.ts');
    });

    it('makes the executed PGlite smoke a pre-apply step that cannot pass on a skip', () => {
        const pre = raw.indexOf('-- ── Before applying: execute this file in PGlite');
        expect(pre).toBeGreaterThan(-1);
        expect(pre).toBeLessThan(raw.indexOf('-- ── Verify after applying'));
        expect(raw).toContain('--   REQUIRE_SQL_SMOKE=1 \\');
        expect(raw).toContain('npx jest __tests__/solonFreeCallLifetimeMigration.test.ts');
    });
});

/**
 * Executes the migration in PGlite (synthetic Postgres, never Supabase) and
 * checks the behaviour the text guards above cannot. PGlite is not a
 * dependency; this runs when PGLITE_MODULE points at an install:
 *   npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite
 *   PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js \
 *     npx jest __tests__/solonFreeCallLifetimeMigration.test.ts
 * It runs in a child node process because PGlite is ESM + WASM.
 * A plain `npx jest` skips it. REQUIRE_SQL_SMOKE=1 (the migration header's
 * pre-apply step) makes a missing PGLITE_MODULE a FAILURE instead of a skip.
 */
const PGLITE_MODULE = process.env.PGLITE_MODULE;
const SQL_SMOKE_REQUIRED = process.env.REQUIRE_SQL_SMOKE === '1';
const describeDb = PGLITE_MODULE || SQL_SMOKE_REQUIRED ? describe : describe.skip;

// Mirrors the live shapes the migration touches (profiles' Solon columns only).
const STUB_SQL = `
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create table public.profiles(
        id uuid primary key references auth.users(id),
        created_at timestamptz default now(),
        is_pro boolean default false,
        subscription_current_period_end timestamptz,
        solon_free_call_used boolean not null default false,
        solon_free_call_used_at timestamptz);
    revoke all on public.profiles from public, anon, authenticated;
`;

// Plain ESM run with `node --input-type=module`; inputs arrive through env.
const SMOKE = `
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(process.env.PGLITE_URL);
const db = new PGlite();
const A = '00000000-0000-4000-8000-00000000000a'; // free, 30 days old
const B = '00000000-0000-4000-8000-00000000000b'; // free, fresh
const C = '00000000-0000-4000-8000-00000000000c'; // auth user with NO profiles row
const P = '00000000-0000-4000-8000-00000000000d'; // Pro, period end in the future
const L = '00000000-0000-4000-8000-00000000000e'; // lapsed Pro (period ended)
const N = '00000000-0000-4000-8000-00000000000f'; // free, created_at NULL
const q = async (text, params) => (await db.query(text, params)).rows.map((r) => ({ ...r }));
const solon = async (id) => (await q('select * from public.consume_solon_call($1::uuid)', [id]))[0];
const solonState = async (id) => (await q('select solon_free_call_used as used, solon_free_call_used_at is not null as stamped from public.profiles where id = $1', [id]))[0];
const denied = /permission denied for function/;
try {
    await db.exec(process.env.STUB_SQL);
    await db.exec(readFileSync(process.env.MIGRATION_PATH, 'utf8'));
    for (const id of [A, B, C, P, L, N]) await db.query('insert into auth.users(id) values ($1)', [id]);
    await db.query("insert into public.profiles(id, created_at) values ($1, now() - interval '30 days')", [A]);
    await db.query('insert into public.profiles(id) values ($1)', [B]);
    await db.query("insert into public.profiles(id, is_pro, subscription_current_period_end, created_at) values ($1, true, now() + interval '30 days', now() - interval '90 days')", [P]);
    await db.query("insert into public.profiles(id, is_pro, subscription_current_period_end, created_at) values ($1, true, now() - interval '1 day', now() - interval '90 days')", [L]);
    await db.query('insert into public.profiles(id, created_at) values ($1, null)', [N]);

    // ── consume_solon_call ─────────────────────────────────────────────────
    assert.deepEqual(await solon(null), { allowed: false, reason: 'no_user', is_free_call: false });
    assert.deepEqual(await solon(C), { allowed: false, reason: 'no_profile', is_free_call: false });

    // A 30-day-old account (was 'window_expired') gets its one call.
    assert.deepEqual(await solon(A), { allowed: true, reason: 'free_call_started', is_free_call: true });
    assert.deepEqual(await solonState(A), { used: true, stamped: true });
    // Later turns of that call pass inside the 30-minute grant.
    assert.deepEqual(await solon(A), { allowed: true, reason: 'free_call_active', is_free_call: true });
    await db.query("update public.profiles set solon_free_call_used_at = now() - interval '29 minutes' where id = $1", [A]);
    assert.deepEqual(await solon(A), { allowed: true, reason: 'free_call_active', is_free_call: true });
    // After the grant: spent, for good.
    await db.query("update public.profiles set solon_free_call_used_at = now() - interval '31 minutes' where id = $1", [A]);
    assert.deepEqual(await solon(A), { allowed: false, reason: 'free_call_spent', is_free_call: false });
    // Claimed with no timestamp: spent, never an open grant.
    await db.query('update public.profiles set solon_free_call_used_at = null where id = $1', [A]);
    assert.deepEqual(await solon(A), { allowed: false, reason: 'free_call_spent', is_free_call: false });

    // A NULL created_at no longer blocks the call.
    assert.deepEqual(await solon(N), { allowed: true, reason: 'free_call_started', is_free_call: true });

    // Pro path untouched: unlimited, no writes, whatever the account age.
    assert.deepEqual(await solon(P), { allowed: true, reason: 'pro', is_free_call: false });
    assert.deepEqual(await solon(P), { allowed: true, reason: 'pro', is_free_call: false });
    assert.deepEqual(await solonState(P), { used: false, stamped: false });
    // Lapsed Pro is a free user and gets the one call.
    assert.deepEqual(await solon(L), { allowed: true, reason: 'free_call_started', is_free_call: true });

    // ── Grants: neither authenticated nor anon can call it ─────────────────
    for (const role of ['authenticated', 'anon']) {
        await db.exec('set role ' + role);
        await assert.rejects(q('select * from public.consume_solon_call(null)'), denied, role);
        await db.exec('reset role');
    }

    // service_role (the edge functions) can.
    await db.exec('set role service_role');
    assert.deepEqual(await solon(B), { allowed: true, reason: 'free_call_started', is_free_call: true });
    await db.exec('reset role');

    // has_active_solon_grant is not created (or touched) by this file.
    assert.equal((await q("select to_regprocedure('public.has_active_solon_grant(uuid)') as f"))[0].f, null);
    console.log('PASS solon-free-call-lifetime migration smoke');
} finally {
    await db.close();
}
`;

describeDb('solon lifetime free call migration (PGlite smoke)', () => {
    it('executes and behaves as specified', () => {
        if (!PGLITE_MODULE) {
            throw new Error(
                'REQUIRE_SQL_SMOKE=1 but PGLITE_MODULE is not set, so the migration SQL was never executed. '
                + 'Install PGlite to a scratch dir (npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite) '
                + 'and set PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js.',
            );
        }
        const res = spawnSync(process.execPath, ['--input-type=module', '-e', SMOKE], {
            encoding: 'utf8',
            timeout: 90_000,
            env: {
                ...process.env,
                PGLITE_URL: pathToFileURL(PGLITE_MODULE as string).href,
                MIGRATION_PATH,
                STUB_SQL,
            },
        });
        if (res.status !== 0) {
            throw new Error(`smoke failed (exit ${res.status})\n${res.stdout}\n${res.stderr}`);
        }
        expect(res.stdout).toContain('PASS solon-free-call-lifetime migration smoke');
    }, 120_000);
});

describe('requireSolonVoiceAccess matches the lifetime rule (whisper-stt / tts-stream)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs') as typeof import('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path') as typeof import('path');
    const auth = fs.readFileSync(path.join(__dirname, '../supabase/functions/_shared/auth.ts'), 'utf8');
    const fn = auth.slice(
        auth.indexOf('export async function requireSolonVoiceAccess'),
        auth.indexOf('export async function requireProOrActiveSolonCall'),
    );

    it('has no signup window of its own, or a free call started in gemini-proxy would 402 in STT/TTS', () => {
        expect(fn.length).toBeGreaterThan(0);
        expect(auth).not.toMatch(/SOLON_SIGNUP_WINDOW_MS/);
        expect(fn).not.toMatch(/created_at/);
        expect(fn).toMatch(/\.rpc\('consume_solon_call'/);
        expect(fn).toMatch(/SOLON_GRANT_WINDOW_MS/);
    });
});
