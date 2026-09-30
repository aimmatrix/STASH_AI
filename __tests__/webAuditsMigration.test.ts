/**
 * Guards for the staged web-audits migration (20260930150000_web_audits.sql):
 * the website money check that hands a parsed statement audit to the app by a
 * 10-char code. The SQL is applied by name through MCP, never from this repo,
 * so the test pins the contract the website, the edge function and the app code
 * against: two deny-all tables; create_web_audit granted to `service_role` ONLY
 * (the browser is not in the trust path: rows are written by
 * analyze-bank-statement from its own analysis); get_my_web_audit and
 * claim_web_audit granted to `authenticated` only; a 7-day lifetime and an
 * hourly purge. The text guards always run; the PGlite smoke at the bottom
 * executes the SQL when PGLITE_MODULE is set.
 * Spec: docs/web-audit/SPEC.md sections 1 and 3.
 */
import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';
import {
    WEB_AUDIT_MAX_PAYLOAD_BYTES,
    buildWebAuditPayload,
} from '../supabase/functions/analyze-bank-statement/webAuditPayload';

const MIGRATION_PATH = join(__dirname, '../supabase/migrations/20260930150000_web_audits.sql');
const RATE_LIMIT_PATH = join(__dirname, '../supabase/migrations/20260908010010_lifetime_pro_plan.sql');
const CREATOR_PROMOS_PATH = join(__dirname, '../supabase/migrations/20260909190000_creator_promos.sql');
const CREATOR_RESERVED_PATH = join(__dirname, '../supabase/migrations/20260911120000_creator_promo_reserve_placeholder.sql');
const raw = readFileSync(MIGRATION_PATH, 'utf8');
// Executable SQL only (the header holds the runbook and rollback), lower-cased.
// Anything about the code alphabet is asserted against `raw` instead.
const sql = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .toLowerCase();
const executableRaw = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_RE = `^[${ALPHABET}]{10}$`;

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

describe('web audits migration: alphabet and code', () => {
    it('uses the 31-char alphabet with no I, L, O, 0 or 1', () => {
        expect(ALPHABET).toHaveLength(31);
        expect(ALPHABET).not.toMatch(/[ILO01]/);
        expect(new Set(ALPHABET).size).toBe(31);
        expect(executableRaw).toMatch(new RegExp(`v_alphabet\\s+constant text := '${ALPHABET}';`));
    });

    it('checks the code is exactly 10 chars of the alphabet in the table and in the claim', () => {
        expect(executableRaw).toContain(`check (code ~ '${CODE_RE}')`);
        const claim = executableRaw.slice(executableRaw.indexOf('create or replace function public.claim_web_audit('));
        expect(claim).toContain(`if v_code !~ '${CODE_RE}' then`);
        // A malformed code is a plain not_found and never charges the miss breaker.
        expect(claim).toMatch(
            /if v_code !~ '[^']+' then\s+return jsonb_build_object\('status', 'not_found'\);\s+end if;\s+select \*\s+into v_row/,
        );
    });

    it('normalises like the app: uppercase, strip every char outside A-Z and 0-9', () => {
        expect(executableRaw).toContain(
            "v_code := regexp_replace(upper(left(coalesce(p_code, ''), 200)), '[^A-Z0-9]', '', 'g');",
        );
    });

    it('generates 10 chars from pgcrypto bytes, schema-qualified, retrying on a unique violation', () => {
        const create = fnBody('create_web_audit');
        expect(create).toContain('extensions.gen_random_bytes(10)');
        expect(create).not.toMatch(/[^.]\bgen_random_bytes\(/);
        expect(create).toContain('for v_attempt in 1..5 loop');
        expect(create).toContain('for v_i in 0..9 loop');
        expect(create).toContain('(get_byte(v_bytes, v_i) % 31) + 1');
        expect(create).toContain('exception when unique_violation then');
        expect(create).toContain("raise exception 'web_audit_code_generation_failed'");
    });

    it('states the creator-code rule next to the alphabet', () => {
        expect(raw).toContain(
            'CREATOR CODES MUST NEVER BE ISSUED AS EXACTLY 10 CHARS\n--     OF THIS ALPHABET',
        );
        expect(raw).toContain('Referral codes are always exactly 8 chars');
        // The claim that referral codes are fixed at 8 is backed by the generator.
        expect(raw).toContain('hard-wired to `for i in 1..8`');
        expect(raw).toContain('Section 5 enforces that');
    });

    it('keeps the referral generator at exactly 8 chars, so a 10-char code is never a referral code', () => {
        const referrals = readFileSync(join(__dirname, '../supabase/migrations/20260614000000_referrals.sql'), 'utf8');
        const generator = referrals.slice(
            referrals.indexOf('create or replace function public.gen_referral_code()'),
            referrals.indexOf('$$;', referrals.indexOf('create or replace function public.gen_referral_code()')),
        );
        expect(generator).toContain('for i in 1..8 loop');
        expect(generator).not.toMatch(/for i in 1\.\.(?!8 loop)\d+/);
    });
});

describe('web audits migration: tables', () => {
    it('creates both tables idempotently with RLS on and no policy at all', () => {
        expect(sql).toContain('create table if not exists public.web_audits (');
        expect(sql).toContain('create table if not exists public.web_audit_daily_stats (');
        expect(sql).toContain('alter table public.web_audits enable row level security;');
        expect(sql).toContain('alter table public.web_audit_daily_stats enable row level security;');
        expect(sql).not.toContain('create policy');
        expect(sql).not.toContain('force row level security');
    });

    it('revokes every client privilege on both tables', () => {
        expect(sql).toContain('revoke all on table public.web_audits from public, anon, authenticated;');
        expect(sql).toContain('revoke all on table public.web_audit_daily_stats from public, anon, authenticated;');
        expect(sql).not.toMatch(/grant (all|select|insert|update|delete)[^;]*on (table )?public\.web_audit/);
    });

    it('has the spec columns: one live audit per session, capped payload, 7-day expiry', () => {
        const table = sql.slice(
            sql.indexOf('create table if not exists public.web_audits ('),
            sql.indexOf('create index if not exists web_audits_expires_at_idx'),
        );
        expect(table).toContain('id          uuid primary key default gen_random_uuid()');
        expect(table).toMatch(/code\s+text not null unique/);
        expect(table).toContain('created_by  uuid unique references auth.users(id) on delete set null');
        expect(table).toContain('payload     jsonb not null check (pg_column_size(payload) <= 65536)');
        expect(table).toContain('score       smallint check (score between 0 and 100)');
        expect(table).toContain('created_at  timestamptz not null default now()');
        expect(table).toContain("expires_at  timestamptz not null default now() + interval '7 days'");
        expect(table).toContain('claimed_by  uuid references auth.users(id) on delete cascade');
        expect(table).toContain('claimed_at  timestamptz');
    });

    it('has the funnel stats table with no personal data', () => {
        const stats = sql.slice(sql.indexOf('create table if not exists public.web_audit_daily_stats ('));
        expect(stats).toContain('day      date primary key');
        expect(stats).toContain('created  integer not null default 0');
        expect(stats).toContain('claimed  integer not null default 0');
        expect(stats.slice(0, stats.indexOf(');'))).not.toMatch(/user|uid|email|code|payload/);
    });
});

describe('web audits migration: create_web_audit', () => {
    it('takes the session id as a parameter: security definer, pinned to public + pg_temp, no auth.uid()', () => {
        const create = fnBody('create_web_audit');
        expect(create).toContain('create_web_audit(p_created_by uuid, p_payload jsonb)');
        expect(create).toContain('returns jsonb');
        expect(create).toMatch(/security definer\s+set search_path = public, pg_temp/);
        // It runs for the service role, which has no end-user JWT: nothing here may
        // read the caller's identity, and no p_score parameter exists any more.
        expect(create).not.toContain('auth.uid()');
        expect(create).not.toContain('auth.jwt()');
        expect(create).not.toMatch(/p_score|v_uid/);
        expect(create).toMatch(/if p_created_by is null then\s+raise exception 'web_audit_missing_creator' using errcode = '22004';/);
    });

    it('rate limits 5 creates per hour per session', () => {
        const create = fnBody('create_web_audit');
        expect(create).toContain("public.rate_limit_hit('web_audit_create', p_created_by::text, 5, 3600)");
        expect(create).toMatch(/if not public\.rate_limit_hit\('web_audit_create', p_created_by::text, 5, 3600\) then\s+raise exception 'web_audit_rate_limited';/);
    });

    it('rejects a non-object payload, a non-object analysis, and more than 65536 bytes', () => {
        const create = fnBody('create_web_audit');
        expect(create).toContain("jsonb_typeof(p_payload) is distinct from 'object'");
        expect(create).toContain("jsonb_typeof(p_payload -> 'analysis') is distinct from 'object'");
        expect(create).toContain("raise exception 'web_audit_invalid_payload'");
        expect(create).toMatch(/if pg_column_size\(p_payload\) > 65536 then\s+raise exception 'web_audit_payload_too_large';/);
        // The stored (stripped) payload is capped too; the table CHECK is the backstop.
        expect(create).toMatch(/if pg_column_size\(v_clean\) > 65536 then\s+raise exception 'web_audit_payload_too_large';/);
        // Shape and size are checked BEFORE the rate limiter, so a rejected
        // payload never spends the caller's hourly budget.
        expect(create.indexOf("'web_audit_payload_too_large'")).toBeLessThan(create.indexOf('rate_limit_hit'));
    });

    it('keeps only the five known top-level keys without turning missing ones into null', () => {
        const create = fnBody('create_web_audit');
        expect(create).toContain('jsonb_object_agg(e.key, e.value)');
        expect(create).toContain('from jsonb_each(p_payload) e');
        expect(create).toContain("where e.key in ('v', 'analysis', 'closing_balance', 'reconciliation', 'currency_code')");
        expect(create).not.toContain('jsonb_build_object(k');
    });

    it('never writes score: nothing a client sends is stored there', () => {
        const create = fnBody('create_web_audit');
        expect(create).toContain('insert into public.web_audits as wa (code, created_by, payload)');
        expect(create).toContain('values (v_code, p_created_by, v_clean)');
        expect(create).not.toMatch(/\bscore\b/);
    });

    it('replaces only an UNCLAIMED previous audit, atomically, with a fresh code and 7-day expiry', () => {
        const create = fnBody('create_web_audit');
        expect(create).toContain('on conflict (created_by) do update');
        expect(create).toContain("expires_at = now() + interval '7 days'");
        expect(create).toContain('created_at = now()');
        expect(create).not.toMatch(/delete from public\.web_audits/);
        const doUpdate = create.slice(
            create.indexOf('on conflict (created_by) do update'),
            create.indexOf('returning wa.expires_at'),
        );
        // A claimed row is immutable: the replacement only fires for an unclaimed
        // row and never writes the claim columns.
        expect(doUpdate).toMatch(/\n\s+where wa\.claimed_by is null\s*$/);
        expect(doUpdate).not.toMatch(/claimed_(by|at)\s*=/);
    });

    it('detaches a CLAIMED previous audit (created_by = null) instead of rewriting it', () => {
        const create = fnBody('create_web_audit');
        const detach = /update public\.web_audits wa\s+set created_by = null\s+where wa\.created_by = p_created_by\s+and wa\.claimed_by is not null;/;
        expect(create).toMatch(detach);
        const at = create.search(detach);
        // After the rate limiter, inside the retry loop (so a failed attempt rolls
        // it back and every attempt re-detaches), and before the replacement insert.
        expect(at).toBeGreaterThan(create.indexOf('rate_limit_hit'));
        expect(at).toBeGreaterThan(create.indexOf('for v_attempt in 1..5 loop'));
        expect(create).toMatch(/for v_attempt in 1\.\.5 loop[\s\S]*?\n\s+begin\n\s+update public\.web_audits wa\s+set created_by = null/);
        expect(at).toBeLessThan(create.indexOf('insert into public.web_audits as wa'));
        expect(at).toBeLessThan(create.indexOf('exception when unique_violation then'));
        // The detach is the only update of web_audits in create, and it only clears created_by.
        expect(create.match(/update public\.web_audits/g)).toHaveLength(1);
    });

    it('retries (does not report success) when the guarded replacement returns no row', () => {
        const create = fnBody('create_web_audit');
        // A claim that lands between the detach and the insert makes the guarded
        // DO UPDATE touch nothing; only a returned row may finish the create.
        expect(create).toMatch(
            /returning wa\.expires_at into v_expires;\s+if found then\s+v_done := true;\s+exit;\s+end if;\s+exception when unique_violation then/,
        );
        expect(create).not.toMatch(/returning wa\.expires_at into v_expires;\s+v_done := true;/);
    });

    it('counts created in the daily stats and returns { code, expires_at }', () => {
        const create = fnBody('create_web_audit');
        expect(create).toContain('insert into public.web_audit_daily_stats as s (day, created)');
        expect(create).toContain("values ((now() at time zone 'utc')::date, 1)");
        expect(create).toContain('on conflict (day) do update set created = s.created + 1;');
        expect(create).toContain("return jsonb_build_object('code', v_code, 'expires_at', v_expires);");
    });

    it('is SERVICE ROLE ONLY: revoked from public, anon and authenticated, granted to service_role', () => {
        expect(sql).toContain('revoke all on function public.create_web_audit(uuid, jsonb) from public, anon, authenticated;');
        expect(onlyGrants('create_web_audit(uuid, jsonb)')).toEqual([
            'grant execute on function public.create_web_audit(uuid, jsonb) to service_role;',
        ]);
        // Nothing may hand it back to a client role, under any signature.
        expect(sql).not.toMatch(/grant execute on function public\.create_web_audit\([^)]*\) to [^;]*\b(authenticated|anon|public)\b/);
        // The revoke comes before the grant.
        expect(sql.indexOf('revoke all on function public.create_web_audit(uuid, jsonb)'))
            .toBeLessThan(sql.indexOf('grant execute on function public.create_web_audit(uuid, jsonb)'));
    });

    it('drops the client-callable draft signature create_web_audit(jsonb, integer) before creating the new one', () => {
        const drop = sql.indexOf('drop function if exists public.create_web_audit(jsonb, integer);');
        expect(drop).toBeGreaterThan(-1);
        expect(drop).toBeLessThan(sql.indexOf('create or replace function public.create_web_audit('));
        // No function with the old signature is ever (re)created.
        expect(sql).not.toMatch(/create or replace function public\.create_web_audit\(p_payload/);
        expect(sql).not.toContain('p_score');
    });
});

describe('web audits migration: get_my_web_audit', () => {
    it('is security definer, pinned to public + pg_temp, and needs auth.uid()', () => {
        const mine = fnBody('get_my_web_audit');
        expect(mine).toContain('get_my_web_audit()');
        expect(mine).toContain('returns jsonb');
        expect(mine).toMatch(/security definer\s+set search_path = public, pg_temp/);
        expect(mine).toContain('v_uid  uuid := auth.uid();');
        expect(mine).toMatch(/if v_uid is null then\s+raise exception 'web_audit_unauthenticated' using errcode = '42501';/);
    });

    it('limits 60 reads per hour per caller and returns (not raises) rate_limited', () => {
        const mine = fnBody('get_my_web_audit');
        expect(mine).toMatch(
            /if not public\.rate_limit_hit\('web_audit_get_mine', v_uid::text, 60, 3600\) then\s+return jsonb_build_object\('status', 'rate_limited'\);/,
        );
        expect(mine.match(/rate_limit_hit\(/g)).toHaveLength(1);
    });

    it('reads only the caller\'s own UNCLAIMED, unexpired audit, and never writes', () => {
        const mine = fnBody('get_my_web_audit');
        expect(mine).toMatch(/where wa\.created_by = v_uid\s+and wa\.claimed_by is null\s+and wa\.expires_at > now\(\);/);
        expect(mine).not.toMatch(/\b(update|insert|delete)\b/);
        expect(mine).toContain("return jsonb_build_object('status', 'none');");
        expect(mine).toMatch(
            /'status', 'ok',\s+'code', v_row\.code,\s+'expires_at', v_row\.expires_at,\s+'payload', v_row\.payload/,
        );
    });

    it('grants execute to authenticated only, revoked from public and anon', () => {
        expect(sql).toContain('revoke all on function public.get_my_web_audit() from public, anon;');
        expect(onlyGrants('get_my_web_audit()')).toEqual([
            'grant execute on function public.get_my_web_audit() to authenticated;',
        ]);
    });
});

describe('web audits migration: claim_web_audit', () => {
    it('is security definer, pinned to public + pg_temp, and needs auth.uid()', () => {
        const claim = fnBody('claim_web_audit');
        expect(claim).toContain('claim_web_audit(p_code text)');
        expect(claim).toContain('returns jsonb');
        expect(claim).toMatch(/security definer\s+set search_path = public, pg_temp/);
        expect(claim).toContain('v_uid      uuid := auth.uid();');
        expect(claim).toMatch(/if v_uid is null then\s+raise exception 'web_audit_unauthenticated' using errcode = '42501';/);
    });

    it('limits 20 claims per hour per caller, then a global breaker on misses only', () => {
        const claim = fnBody('claim_web_audit');
        expect(claim).toMatch(
            /if not public\.rate_limit_hit\('web_audit_claim', v_uid::text, 20, 3600\) then\s+return jsonb_build_object\('status', 'rate_limited'\);/,
        );
        expect(claim).toMatch(
            /if not public\.rate_limit_hit\('web_audit_claim_miss', 'global', 1000, 3600\) then\s+return jsonb_build_object\('status', 'rate_limited'\);/,
        );
        // The per-caller limit comes first; the breaker sits after the lookup.
        expect(claim.indexOf("'web_audit_claim'")).toBeLessThan(claim.indexOf('regexp_replace'));
        expect(claim.indexOf('from public.web_audits wa')).toBeLessThan(claim.indexOf("'web_audit_claim_miss'"));
        expect(claim.match(/rate_limit_hit\(/g)).toHaveLength(2);
    });

    it('reads only unexpired rows, under a row lock', () => {
        const claim = fnBody('claim_web_audit');
        expect(claim).toMatch(/where wa\.code = v_code\s+and wa\.expires_at > now\(\)\s+for update;/);
    });

    it('answers not_found for unknown, expired and bound-to-someone-else alike', () => {
        const claim = fnBody('claim_web_audit');
        expect(claim).toContain('if not found or (v_row.claimed_by is not null and v_row.claimed_by <> v_uid) then');
        expect(claim).toContain("return jsonb_build_object('status', 'not_found');");
    });

    it('binds only for a real (non-anonymous) caller on an unbound audit', () => {
        const claim = fnBody('claim_web_audit');
        expect(claim).toContain("v_is_anon := coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);");
        expect(claim).toContain('if not v_is_anon and v_row.claimed_by is null then');
        expect(claim).toMatch(/set claimed_by = v_uid,\s+claimed_at = now\(\)\s+where wa\.id = v_row\.id;/);
        expect(claim).toContain('on conflict (day) do update set claimed = s.claimed + 1;');
        // The bind is the only write to web_audits in this function.
        expect(claim.match(/update public\.web_audits/g)).toHaveLength(1);
    });

    it('returns ok with the payload and expiry', () => {
        const claim = fnBody('claim_web_audit');
        expect(claim).toMatch(
            /'status', 'ok',\s+'payload', v_row\.payload,\s+'expires_at', v_row\.expires_at/,
        );
    });

    it('grants execute to authenticated only, revoked from public and anon', () => {
        expect(sql).toContain('revoke all on function public.claim_web_audit(text) from public, anon;');
        expect(onlyGrants('claim_web_audit(text)')).toEqual([
            'grant execute on function public.claim_web_audit(text) to authenticated;',
        ]);
    });
});

describe('web audits migration: creator codes never look like an audit code', () => {
    const DROP = 'alter table public.creator_promo_codes\n    drop constraint if exists creator_code_not_web_audit_shape;';
    const ADD = `alter table public.creator_promo_codes\n    add constraint creator_code_not_web_audit_shape\n    check (code !~ '${CODE_RE}');`;

    it('adds a CHECK on creator_promo_codes.code for exactly the audit-code shape', () => {
        expect(executableRaw).toContain(ADD);
        // The same alphabet and length as the audit table's own check and the claim.
        expect(ADD).toContain(`'^[${ALPHABET}]{10}$'`);
    });

    it('drops it first so the migration re-runs cleanly (same shape as 20260911120000)', () => {
        expect(executableRaw).toContain(DROP);
        expect(executableRaw.indexOf(DROP)).toBeLessThan(executableRaw.indexOf(ADD));
        // Not NOT VALID: an existing audit-shaped creator code must fail the migration.
        expect(sql).not.toMatch(/not valid/);
    });

    it('sits after the RPCs and the purge, before the schema reload, and is commented with the why', () => {
        const at = executableRaw.indexOf(ADD);
        expect(at).toBeGreaterThan(executableRaw.indexOf("'web-audits-purge'"));
        expect(at).toBeLessThan(executableRaw.indexOf("notify pgrst, 'reload schema';"));
        expect(raw).toContain('-- ── 5. Creator codes must never look like an audit code');
        expect(raw).toContain('BEFORE the creator path');
        expect(raw).toContain('0 audit-shaped rows');
    });

    it('documents the pre-apply row check, the post-apply check and the rollback', () => {
        expect(raw).toContain("where code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$';      -- 0 rows");
        expect(raw.indexOf('from public.creator_promo_codes')).toBeLessThan(raw.indexOf('-- ── Verify after applying'));
        expect(raw).toContain("and conname = 'creator_code_not_web_audit_shape';");
        expect(raw).toContain('DROP CONSTRAINT IF EXISTS creator_code_not_web_audit_shape;');
        expect(raw.indexOf('-- ── Verify after applying')).toBeLessThan(raw.indexOf("and conname = 'creator_code_not_web_audit_shape';"));
        expect(raw.indexOf('-- ── Rollback')).toBeLessThan(raw.indexOf('DROP CONSTRAINT IF EXISTS creator_code_not_web_audit_shape;'));
    });
});

describe('web audits migration: grants, purge and header', () => {
    it('never grants anything to anon or public', () => {
        expect(sql).not.toMatch(/grant [^;]* to [^;]*\b(anon|public)\b/);
        expect(sql.match(/grant execute on function/g)).toHaveLength(3);
        expect(sql.match(/to authenticated;/g)).toHaveLength(2);   // claim + get_my only
        expect(sql.match(/to service_role;/g)).toHaveLength(1);    // create only
    });

    it('creates exactly the three RPCs and nothing else executable', () => {
        expect(sql.match(/create or replace function /g)).toHaveLength(3);
        expect(sql).not.toContain('rate_limit_hit(text');
        expect(sql).not.toMatch(/create (or replace )?(trigger|view)/);
    });

    it('purges expired audits hourly with the unschedule-if-exists guard', () => {
        expect(sql).toContain('create extension if not exists pg_cron;');
        const guard = sql.indexOf(
            "select cron.unschedule('web-audits-purge')\nwhere exists (select 1 from cron.job where jobname = 'web-audits-purge');",
        );
        const schedule = sql.indexOf(
            "select cron.schedule(\n    'web-audits-purge',\n    '17 * * * *',\n    $$delete from public.web_audits where expires_at < now()$$\n);",
        );
        expect(guard).toBeGreaterThan(-1);
        expect(schedule).toBeGreaterThan(guard);
    });

    it('indexes expires_at for the purge and the read gate', () => {
        expect(sql).toContain('create index if not exists web_audits_expires_at_idx');
        expect(sql).toContain('on public.web_audits (expires_at);');
    });

    it('reloads the PostgREST schema cache', () => {
        expect(sql.trim().endsWith("notify pgrst, 'reload schema';")).toBe(true);
    });

    it('is staged, applied by name, with owner decisions, verification SQL and a rollback', () => {
        expect(raw).toMatch(/^-- 20260930150000_web_audits\.sql\n--\n-- STAGED, NOT APPLIED/);
        expect(raw).toContain('MCP apply_migration (name: web_audits)');
        expect(raw).toContain('never `supabase db push`');
        expect(raw).toContain('7 DAYS');
        expect(raw).toContain('The uploaded file is NEVER stored');
        expect(raw).toContain('-- ── Before applying: execute this file in PGlite');
        expect(raw).toContain('--   REQUIRE_SQL_SMOKE=1 \\');
        expect(raw).toContain('npx jest __tests__/webAuditsMigration.test.ts');
        expect(raw.indexOf('-- ── Before applying')).toBeLessThan(raw.indexOf('-- ── Verify after applying'));
        expect(raw).toContain("SELECT cron.unschedule('web-audits-purge');");
        expect(raw).toContain('DROP FUNCTION IF EXISTS public.create_web_audit(uuid, jsonb);');
        expect(raw).toContain('DROP FUNCTION IF EXISTS public.get_my_web_audit();');
        expect(raw).toContain('DROP TABLE IF EXISTS public.web_audits;');
    });

    it('documents the trust boundary and the new signatures in the header', () => {
        expect(raw).toContain('TRUST BOUNDARY: rows are only ever written by the analyze-bank-statement edge');
        expect(raw).toContain('create_web_audit is service_role only');
        expect(raw).toContain('public.create_web_audit(p_created_by uuid, p_payload jsonb)');
        expect(raw).toContain('SERVICE_ROLE ONLY');
        expect(raw).toContain('public.get_my_web_audit() returns jsonb   AUTHENTICATED ONLY');
        expect(raw).toContain('web_audit_missing_creator');
        // The verify block checks the ACL of all three and that the draft signature is gone.
        const verify = raw.slice(raw.indexOf('-- ── Verify after applying'), raw.indexOf('-- ── Rollback'));
        expect(verify).toContain("'create_web_audit', 'claim_web_audit', 'get_my_web_audit'");
        expect(verify).toContain("to_regprocedure('public.create_web_audit(jsonb,integer)')");
        expect(verify).toContain('NO authenticated');
        // The stored payload shape names reconciliation; score is documented as unused.
        expect(raw).toContain('reconciliation: {...}|null, currency_code');
        expect(raw).toContain('Unused, always null');
        // The website must not be the writer any more.
        expect(raw).not.toContain('the website must not call create_web_audit');
    });
});

/**
 * Executes the migration in PGlite (synthetic Postgres, never Supabase) and
 * checks the behaviour the text guards above cannot. PGlite is not a
 * dependency; this runs when PGLITE_MODULE points at an install:
 *   npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite
 *   PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js \
 *     npx jest __tests__/webAuditsMigration.test.ts
 * It runs in a child node process because PGlite is ESM + WASM. A plain
 * `npx jest` skips it. REQUIRE_SQL_SMOKE=1 (the migration header's pre-apply
 * step) makes a missing PGLITE_MODULE a FAILURE instead of a skip.
 *
 * What is real: the migration text (minus the pg_cron extension line, which
 * PGlite cannot load), pgcrypto from PGlite's contrib (a stub when it cannot
 * load), the LIVE rate_limit_hit body, read from 20260908010010, and the real
 * creator promo migrations (20260909190000 + 20260911120000, for the
 * creator_promo_codes table and issue_creator_promo that section 5 constrains).
 * What is stubbed: the auth schema (auth.users, auth.uid, auth.jwt, driven by
 * the request.jwt.claims setting like Supabase), a profiles(id) table for the
 * creator migration's foreign keys, and cron.schedule/unschedule.
 * Roles: create_web_audit is called as service_role (what analyze-bank-statement
 * uses), claim/get_my as authenticated (an anonymous or a real Supabase session).
 * A client-callable create_web_audit(jsonb, integer) from an older draft is
 * planted BEFORE the migration runs, to prove the migration removes it.
 */
const PGLITE_MODULE = process.env.PGLITE_MODULE;
const SQL_SMOKE_REQUIRED = process.env.REQUIRE_SQL_SMOKE === '1';
const describeDb = PGLITE_MODULE || SQL_SMOKE_REQUIRED ? describe : describe.skip;

const STUB_SQL = String.raw`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create table public.profiles(id uuid primary key references auth.users(id) on delete cascade);
    create function auth.jwt() returns jsonb language sql stable
        as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
    create function auth.uid() returns uuid language sql stable
        as $$ select coalesce(
            nullif(current_setting('request.jwt.claim.sub', true), ''),
            (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
        )::uuid $$;
    create schema extensions;
    create schema cron;
    create table cron.job(jobid serial primary key, jobname text, schedule text, command text);
    create function cron.schedule(p_name text, p_schedule text, p_command text) returns bigint language sql
        as $$ insert into cron.job(jobname, schedule, command) values (p_name, p_schedule, p_command) returning jobid $$;
    create function cron.unschedule(p_name text) returns boolean language sql
        as $$ with d as (delete from cron.job where jobname = p_name returning 1) select exists (select 1 from d) $$;
    create table public.edge_rate_limits (
        bucket text not null, ip text not null, window_start timestamptz not null,
        hits integer not null default 0, primary key (bucket, ip, window_start));
    revoke all on public.edge_rate_limits from public, anon, authenticated;
    alter table public.edge_rate_limits enable row level security;
`;

const SMOKE = String.raw`
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(process.env.PGLITE_URL);

// Real pgcrypto when PGlite ships it; otherwise a random-bytes stub.
let pgcrypto = null;
try {
    pgcrypto = (await import(new URL('./contrib/pgcrypto.js', process.env.PGLITE_URL).href)).pgcrypto;
} catch (e) { pgcrypto = null; }
const db = new PGlite(pgcrypto ? { extensions: { pgcrypto } } : {});
const q = async (text, params) => (await db.query(text, params)).rows.map((r) => ({ ...r }));

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE = new RegExp('^[' + ALPHABET + ']{10}$');
const id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const X = id(1);     // website visitor (anonymous session) that creates the audit
const Y = id(2);     // onboarding user (anonymous session) that pre-fills
const A = id(3);     // real user who claims
const B = id(4);     // a different real user
const bad = (what) => new RegExp(what);
const analysis = { summary: 'ok', itemized_transactions: [{ d: '2026-09-01', a: -12.5, m: 'Tesco' }], t: 1 };
const reconciliation = { ok: true, net: -12.5, expectedNet: -12.5, delta: 0, deltaPct: 0 };
const payload = (extra) => Object.assign({
    v: 1, analysis, closing_balance: { amount: 123.45, date: '2026-09-28' }, reconciliation, currency_code: 'GBP',
}, extra || {});

// Runs one statement as an authenticated Supabase session (anonymous or not).
async function as(uid, isAnon, text, params) {
    await db.exec('set role authenticated');
    try {
        const claims = uid ? JSON.stringify({ sub: uid, role: 'authenticated', is_anonymous: !!isAnon }) : '';
        await db.query("select set_config('request.jwt.claims', $1, false)", [claims]);
        return await q(text, params);
    } finally {
        await db.exec('reset role');
    }
}
// Runs one statement as the service role (the edge function): no end-user JWT, so auth.uid() is null.
async function asService(text, params) {
    await db.exec('set role service_role');
    try {
        await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ role: 'service_role' })]);
        return await q(text, params);
    } finally {
        await db.exec('reset role');
    }
}
const create = async (uid, p) =>
    (await asService('select public.create_web_audit($1::uuid, $2::jsonb) as r', [uid, JSON.stringify(p)]))[0].r;
const getMine = async (uid, isAnon) =>
    (await as(uid, isAnon, 'select public.get_my_web_audit() as r'))[0].r;
const claim = async (uid, isAnon, code) =>
    (await as(uid, isAnon, 'select public.claim_web_audit($1::text) as r', [code]))[0].r;
const rows = (extra) => q('select * from public.web_audits ' + (extra || '') + ' order by created_at, id');
const stats = async () => (await q('select * from public.web_audit_daily_stats'))[0] || { created: 0, claimed: 0 };
const fmt = (c) => c.slice(0, 5) + '-' + c.slice(5);

try {
    await db.exec(process.env.STUB_SQL);
    if (pgcrypto) await db.exec('create extension pgcrypto schema extensions');
    else await db.exec('create function extensions.gen_random_bytes(n integer) returns bytea language sql as $$ select decode(substr(md5(random()::text || clock_timestamp()::text) || md5(random()::text), 1, n * 2), $$hex$$) $$');
    await db.exec(process.env.RATE_LIMIT_SQL);
    await db.exec('revoke all on function public.rate_limit_hit(text, text, integer, integer) from public, anon, authenticated');
    for (const u of [X, Y, A, B]) await db.query('insert into auth.users(id) values ($1)', [u]);
    // The REAL creator promo migrations (the table and RPC that section 5 constrains),
    // seeded like live on 2026-09-30: one 5-char creator code, no audit-shaped one.
    await db.exec(process.env.CREATOR_SQL);
    await db.exec(process.env.CREATOR_RESERVED_SQL);
    await db.query("select public.issue_creator_promo('Live Creator', 'JSMCC')");
    assert.equal((await q('select count(*)::int as n from public.creator_promo_codes'))[0].n, 1);

    // An older draft's client-callable create_web_audit(jsonb, integer): the migration must remove it.
    await db.exec("create function public.create_web_audit(p_payload jsonb, p_score integer default null) returns jsonb language sql as $$ select '{}'::jsonb $$");
    await db.exec('grant execute on function public.create_web_audit(jsonb, integer) to authenticated');
    assert.equal((await q("select (to_regprocedure('public.create_web_audit(jsonb,integer)') is null) as gone"))[0].gone, false, 'draft planted');

    // The migration, twice: it must be idempotent. pg_cron cannot load here,
    // and the cron schema is stubbed above.
    const migration = readFileSync(process.env.MIGRATION_PATH, 'utf8')
        .replace('create extension if not exists pg_cron;', '-- (pg_cron: stubbed)');
    assert.ok(migration.includes('-- (pg_cron: stubbed)'));
    await db.exec(migration);
    await db.exec(migration);
    assert.equal((await q("select (to_regprocedure('public.create_web_audit(jsonb,integer)') is null) as gone"))[0].gone, true, 'old client-callable signature is gone');
    assert.equal((await q("select count(*)::int as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'create_web_audit'"))[0].n, 1, 'exactly one create_web_audit');
    assert.deepEqual(await q("select jobname, schedule, command from cron.job"), [{
        jobname: 'web-audits-purge', schedule: '17 * * * *',
        command: 'delete from public.web_audits where expires_at < now()',
    }]);
    const shapeConstraint = () => q("select count(*)::int as n from pg_constraint where conrelid = 'public.creator_promo_codes'::regclass and conname = 'creator_code_not_web_audit_shape'");
    assert.equal((await shapeConstraint())[0].n, 1, 'exactly one shape constraint after two applies');

    // ── creator codes: never the audit shape (section 5) ───────────────────
    // issue_creator_promo (the real RPC) upper-cases and trims, so lower-case and padded forms hit the same check.
    const issue = (code) => q("select public.issue_creator_promo('Creator ' || $1::text, $1::text) as r", [code]);
    const shaped = [ALPHABET.slice(0, 10), ALPHABET.slice(0, 10).toLowerCase(), '  ' + ALPHABET.slice(1, 11) + ' ', 'YZ23456789', '2345678923', 'KKKKKKKKKK'];
    for (const code of shaped) {
        await assert.rejects(issue(code), /creator_code_not_web_audit_shape/, 'audit-shaped creator code accepted: ' + code);
    }
    await assert.rejects(
        db.query("insert into public.creator_promo_codes(creator_id, code) select id, 'ABCDEFGHJK' from public.creator_partners limit 1"),
        /creator_code_not_web_audit_shape/,
    );
    // Everything else still issues: the live 5-char shape, the 4 and 32 char bounds, 9 and 11 chars
    // (the regex is anchored to length 10), and 10 chars with one char outside the audit alphabet.
    for (const code of ['STASH', 'ABCD', 'A'.repeat(32), 'ABCDEFGHJ', 'ABCDEFGHJKM', 'ABCDEFGHJI', 'ABCDEFGHJ0', 'ABCDEFGHJL', 'ABCDEFGHJ1', 'ABCDEFGHJO']) {
        await issue(code);
    }
    assert.deepEqual(
        (await q('select code from public.creator_promo_codes where code ~ $1', ['^[' + ALPHABET + ']{10}$'])),
        [],
        'no audit-shaped creator code exists',
    );
    assert.equal((await q('select count(*)::int as n from public.creator_promo_codes'))[0].n, 11);
    // ADD CONSTRAINT validates existing rows: a pre-existing audit-shaped creator code
    // fails the migration at that statement (the pre-apply check in the header), and
    // the migration re-runs cleanly once the row is gone.
    await db.exec('alter table public.creator_promo_codes drop constraint creator_code_not_web_audit_shape');
    await db.query("insert into public.creator_promo_codes(creator_id, code) select id, 'ABCDEFGHJK' from public.creator_partners limit 1");
    await assert.rejects(db.exec(migration), /creator_code_not_web_audit_shape/);
    await db.query("delete from public.creator_promo_codes where code = 'ABCDEFGHJK'");
    await db.exec(migration);
    assert.equal((await shapeConstraint())[0].n, 1);
    await assert.rejects(issue('ABCDEFGHJK'), /creator_code_not_web_audit_shape/);
    assert.equal((await q("select count(*)::int as n from cron.job where jobname = 'web-audits-purge'"))[0].n, 1);

    // ── create (service role) for an anonymous session's id ────────────────
    const made = await create(X, payload({ evil: 'x', extra: { a: 1 } }));
    assert.deepEqual(Object.keys(made).sort(), ['code', 'expires_at']);
    assert.match(made.code, CODE);
    const days = (Date.parse(made.expires_at) - Date.now()) / 86400000;
    assert.ok(days > 6.99 && days < 7.01, 'expires in 7 days, got ' + days);
    let r = await rows();
    assert.equal(r.length, 1);
    assert.equal(r[0].code, made.code);
    assert.equal(r[0].created_by, X);
    assert.equal(r[0].score, null, 'score is never written');
    assert.equal(r[0].claimed_by, null);
    assert.equal(r[0].claimed_at, null);
    // Unknown top-level keys are stripped; the five known keys (reconciliation included) survive intact.
    assert.deepEqual(r[0].payload, payload());
    assert.deepEqual(r[0].payload.reconciliation, reconciliation);
    let st = await stats();
    assert.equal(st.created, 1);
    assert.equal(st.claimed, 0);
    assert.equal((await q("select bool_and(day = (now() at time zone 'utc')::date) as ok, count(*)::int as n from public.web_audit_daily_stats"))[0].ok, true);

    // A missing key stays missing (not a JSON null); an explicit JSON null is a value and survives.
    const partial = await create(Y, { v: 1, analysis });
    let p = (await rows("where code = '" + partial.code + "'"))[0];
    assert.deepEqual(p.payload, { v: 1, analysis });
    assert.equal(p.score, null);
    const nulls = { v: 1, analysis, closing_balance: null, reconciliation: null, currency_code: 'GBP' };
    const withNulls = await create(A, nulls);   // A uses a create here; A is also the later claimer
    assert.deepEqual((await rows("where code = '" + withNulls.code + "'"))[0].payload, nulls);
    await create(B, { v: 1, analysis });
    // An unknown session id cannot create (created_by FK); a null creator is refused.
    await assert.rejects(create(id(99), payload()), /foreign key/);
    await assert.rejects(
        asService('select public.create_web_audit(null::uuid, $1::jsonb) as r', [JSON.stringify(payload())]),
        bad('web_audit_missing_creator'),
    );
    // Reset the fixture: only X's audit remains for the claim scenarios.
    await db.query('delete from public.web_audits where created_by <> $1', [X]);
    await db.query('truncate public.edge_rate_limits');
    await db.query('truncate public.web_audit_daily_stats');
    assert.equal((await rows()).length, 1);
    assert.equal((await stats()).created, 0);

    // ── get_my_web_audit: the creating session reads its own audit back ────
    let mine = await getMine(X, true);
    assert.deepEqual(Object.keys(mine).sort(), ['code', 'expires_at', 'payload', 'status']);
    assert.equal(mine.status, 'ok');
    assert.equal(mine.code, made.code);
    assert.deepEqual(mine.payload, payload());
    assert.ok(Math.abs(Date.parse(mine.expires_at) - (await rows())[0].expires_at.getTime()) <= 1, 'expires_at matches the row');
    // Anyone else, anonymous or real, has nothing of their own (holding the code is not ownership).
    assert.deepEqual(await getMine(Y, true), { status: 'none' });
    assert.deepEqual(await getMine(A, false), { status: 'none' });

    // ── claim: anonymous reads, never binds ────────────────────────────────
    let c = await claim(Y, true, made.code);
    assert.equal(c.status, 'ok');
    assert.deepEqual(c.payload, payload());
    assert.ok(Math.abs(Date.parse(c.expires_at) - (await rows())[0].expires_at.getTime()) <= 1, 'expires_at matches the row');
    r = await rows();
    assert.equal(r[0].claimed_by, null);
    assert.equal((await stats()).claimed, 0);
    assert.equal((await getMine(X, true)).code, made.code, 'an anonymous read does not take the audit from its creator');
    // The formatted, lower-case, space-padded form normalises to the same code.
    c = await claim(Y, true, '  ' + fmt(made.code).toLowerCase() + '  ');
    assert.equal(c.status, 'ok');

    // ── claim: a real user binds ───────────────────────────────────────────
    c = await claim(A, false, fmt(made.code));
    assert.equal(c.status, 'ok');
    assert.deepEqual(c.payload, payload());
    r = await rows();
    assert.equal(r[0].claimed_by, A);
    const boundAt = r[0].claimed_at;
    assert.ok(boundAt);
    assert.equal((await stats()).claimed, 1);
    // Once a real user has claimed it, the creating session gets none (and so does the claimer: not theirs).
    assert.deepEqual(await getMine(X, true), { status: 'none' }, 'claimed by a real user: none for the creator');
    assert.deepEqual(await getMine(A, false), { status: 'none' });

    // Someone else (real or anonymous) now gets not_found; the row is unchanged.
    assert.deepEqual(await claim(B, false, made.code), { status: 'not_found' });
    assert.deepEqual(await claim(Y, true, made.code), { status: 'not_found' });
    // The creating session is "someone else" too once the audit is bound.
    assert.deepEqual(await claim(X, true, made.code), { status: 'not_found' });
    assert.equal((await rows())[0].claimed_by, A);

    // Tapping twice keeps working, without re-binding or double counting.
    c = await claim(A, false, made.code);
    assert.equal(c.status, 'ok');
    assert.equal((await stats()).claimed, 1);
    assert.equal((await rows())[0].claimed_at.toISOString(), boundAt.toISOString());
    // Bad formats never reach the table.
    for (const junk of [null, '', 'short', 'AAAAAAAAAAA', 'AAAAAAAAAI', 'AAAAAAAAA0', 'AAAAAAAAAL', 'AAAAAAAAAO', 'AAAAAAAAA1', '!!!']) {
        assert.deepEqual(await claim(A, false, junk), { status: 'not_found' }, String(junk));
    }

    // ── expiry ─────────────────────────────────────────────────────────────
    await db.query("update public.web_audits set expires_at = now() - interval '1 minute'");
    assert.deepEqual(await claim(A, false, made.code), { status: 'not_found' });
    assert.deepEqual(await claim(Y, true, made.code), { status: 'not_found' });
    // The scheduled purge deletes it (run the very command pg_cron would).
    const purge = (await q("select command from cron.job where jobname = 'web-audits-purge'"))[0].command;
    await db.exec(purge);
    assert.equal((await rows()).length, 0);

    // ── create again: an UNCLAIMED audit is replaced, a CLAIMED one is immutable ──
    await db.query('truncate public.edge_rate_limits');
    // (a) Unclaimed: replaced in place, old code dead, nobody is bound.
    const first = await create(X, payload());
    const second = await create(X, payload({ v: 1 }));
    assert.notEqual(second.code, first.code);
    r = await rows();
    assert.equal(r.length, 1, 'unclaimed audit: replaced, not duplicated');
    assert.equal(r[0].code, second.code);
    assert.equal(r[0].created_by, X);
    assert.equal(r[0].claimed_by, null);
    assert.equal(r[0].claimed_at, null);
    assert.equal(r[0].score, null);
    assert.deepEqual(await claim(A, false, first.code), { status: 'not_found' }, 'the replaced code is dead');
    assert.deepEqual(await claim(Y, true, first.code), { status: 'not_found' });
    assert.equal((await rows())[0].claimed_by, null, 'claims on the dead code bound nothing');
    // get_my_web_audit follows the replacement and respects expiry.
    mine = await getMine(X, true);
    assert.equal(mine.status, 'ok');
    assert.equal(mine.code, second.code, 'the new code, not the replaced one');
    await db.query("update public.web_audits set expires_at = now() - interval '1 minute' where created_by = $1", [X]);
    assert.deepEqual(await getMine(X, true), { status: 'none' }, 'expired: none');
    await db.query("update public.web_audits set expires_at = now() + interval '7 days' where created_by = $1", [X]);
    assert.equal((await getMine(X, true)).status, 'ok');

    // (b) Claimed: a real user binds it, then the creator session creates again.
    // The claimed audit is the claimer's data and must survive untouched.
    assert.equal((await claim(A, false, second.code)).status, 'ok');
    const bound = (await rows())[0];
    assert.equal(bound.claimed_by, A);
    const analysis2 = { summary: 'second audit', itemized_transactions: [], t: 2 };
    assert.deepEqual(await getMine(X, true), { status: 'none' }, 'claimed by A: none for the creating session');
    const third = await create(X, { v: 1, analysis: analysis2, currency_code: 'EUR' });
    assert.notEqual(third.code, second.code);
    assert.match(third.code, CODE);
    r = await rows();
    assert.equal(r.length, 2, 'claimed audit kept, new audit added');
    const keptA = r.find((x) => x.code === second.code);
    const newX = r.find((x) => x.code === third.code);
    // The claimed row: same code, payload, score, expiry and binding; only created_by moved.
    assert.equal(keptA.claimed_by, A);
    assert.equal(keptA.claimed_at.toISOString(), bound.claimed_at.toISOString());
    assert.equal(keptA.created_by, null, 'detached from the creating session');
    assert.equal(keptA.score, null);
    assert.deepEqual(keptA.payload, payload());
    assert.equal(keptA.created_at.toISOString(), bound.created_at.toISOString());
    assert.equal(keptA.expires_at.toISOString(), bound.expires_at.toISOString());
    // The new audit is a separate row owned by the session, unbound, with its own payload.
    assert.equal(newX.created_by, X, 'created_by moved to the new row');
    assert.equal(newX.claimed_by, null);
    assert.equal(newX.claimed_at, null);
    assert.equal(newX.score, null);
    assert.deepEqual(newX.payload, { v: 1, analysis: analysis2, currency_code: 'EUR' });
    // The claimer can still re-claim the old code and gets the ORIGINAL payload;
    // the new code works independently; nobody else can take the claimed one.
    c = await claim(A, false, second.code);
    assert.equal(c.status, 'ok');
    assert.deepEqual(c.payload, payload());
    assert.deepEqual(await claim(B, false, second.code), { status: 'not_found' });
    assert.deepEqual(await claim(X, true, second.code), { status: 'not_found' }, 'the creating session lost its claim on the detached audit');
    c = await claim(Y, true, third.code);
    assert.equal(c.status, 'ok');
    assert.deepEqual(c.payload, { v: 1, analysis: analysis2, currency_code: 'EUR' });
    assert.equal((await rows("where code = '" + third.code + "'"))[0].claimed_by, null, 'an anonymous read does not bind');
    // The creating session now sees its NEW live audit, not the detached claimed one.
    mine = await getMine(X, true);
    assert.equal(mine.status, 'ok');
    assert.equal(mine.code, third.code);
    assert.deepEqual(mine.payload, { v: 1, analysis: analysis2, currency_code: 'EUR' });

    // (c) Again, with the second audit claimed by someone else: a chain of detached
    // claimed audits plus one live one. created_by stays unique (nulls repeat freely).
    assert.equal((await claim(B, false, third.code)).status, 'ok');
    const fourth = await create(X, payload({ currency_code: 'USD' }));
    r = await rows();
    assert.equal(r.length, 3);
    assert.equal(r.filter((x) => x.created_by === X).length, 1, 'one live audit per session');
    assert.equal(r.filter((x) => x.created_by === null).length, 2);
    assert.deepEqual(r.filter((x) => x.created_by === null).map((x) => x.claimed_by).sort(), [A, B].sort());
    assert.equal(r.find((x) => x.created_by === X).code, fourth.code);
    assert.equal(r.find((x) => x.created_by === X).claimed_by, null);
    assert.equal((await claim(A, false, second.code)).status, 'ok');
    assert.equal((await claim(B, false, third.code)).status, 'ok');
    assert.deepEqual((await claim(A, false, third.code)), { status: 'not_found' });
    await assert.rejects(
        db.query("update public.web_audits set created_by = $1 where code = $2", [X, second.code]),
        /unique/,
        'created_by is still unique',
    );
    // Only the detached claimed audits remain bound; drop them and leave X's unclaimed
    // audit as the single row the next sections expect.
    await db.query('delete from public.web_audits where code <> $1', [fourth.code]);
    assert.equal((await rows()).length, 1);

    // (d) The replacement statement on its own: a CLAIMED row it would conflict with
    // is left alone and NO row comes back (plpgsql FOUND is false), while an UNCLAIMED
    // one is replaced and FOUND is true. PGlite is one connection, so it cannot
    // interleave a real concurrent claim between the detach and the insert; this runs
    // the exact statement from the migration against both row states instead.
    const stmtStart = migration.indexOf('insert into public.web_audits as wa (code, created_by, payload)');
    const stmtEndMark = 'returning wa.expires_at into v_expires;';
    const stmtEnd = migration.indexOf(stmtEndMark, stmtStart);
    assert.ok(stmtStart > 0 && stmtEnd > stmtStart, 'replacement statement found in the migration');
    const replacement = migration.slice(stmtStart, stmtEnd + stmtEndMark.length);
    await db.exec('create table public.found_log(found boolean)');
    const runReplacement = async (uid, code) => {
        await db.exec('truncate public.found_log');
        await db.exec([
            'do $t$ declare',
            "  p_created_by uuid := '" + uid + "'; v_code text := '" + code + "'; v_clean jsonb := '{\"v\": 1, \"analysis\": {\"marker\": \"overwritten\"}}'; v_expires timestamptz;",
            'begin',
            replacement,
            '  insert into public.found_log values (found);',
            'end $t$',
        ].join('\n'));
        return (await q('select found from public.found_log')).map((x) => x.found);
    };
    await db.query("update public.web_audits set claimed_by = $1, claimed_at = now() where created_by = $2", [A, X]);
    const guardBefore = (await rows())[0];
    assert.deepEqual(await runReplacement(X, 'ZZZZZZZZZZ'), [false], 'a claimed row is not replaced and returns no row');
    const guardAfter = (await rows())[0];
    assert.deepEqual(guardAfter, guardBefore, 'the claimed row is untouched, byte for byte');
    assert.equal(guardAfter.claimed_by, A);
    await db.query('update public.web_audits set claimed_by = null, claimed_at = null where created_by = $1', [X]);
    assert.deepEqual(await runReplacement(X, 'ZZZZZZZZZZ'), [true], 'an unclaimed row is replaced and returns its row');
    const replaced = (await rows())[0];
    assert.equal(replaced.code, 'ZZZZZZZZZZ');
    assert.deepEqual(replaced.payload, { v: 1, analysis: { marker: 'overwritten' } });
    await db.exec('drop table public.found_log');
    // Put the fixture back: a fresh unclaimed audit for X.
    await db.query('delete from public.web_audits');
    await create(X, payload());
    assert.equal((await rows()).length, 1);

    // ── validation ─────────────────────────────────────────────────────────
    const before = (await stats()).created;
    await assert.rejects(create(X, payload({ analysis: { big: 'z'.repeat(70000) } })), bad('web_audit_payload_too_large'));
    for (const badPayload of [null, [], 'x', 5, {}, { v: 1 }, { v: 1, analysis: null }, { v: 1, analysis: [] }, { v: 1, analysis: 'str' }]) {
        await assert.rejects(
            asService('select public.create_web_audit($1::uuid, $2::jsonb) as r', [X, JSON.stringify(badPayload)]),
            bad('web_audit_invalid_payload'),
            JSON.stringify(badPayload),
        );
    }
    await assert.rejects(asService('select public.create_web_audit($1::uuid, null::jsonb) as r', [X]), bad('web_audit_invalid_payload'));
    assert.equal((await stats()).created, before, 'rejected creates are not counted');
    assert.equal((await rows()).length, 1);
    // Just under the cap is accepted.
    const nearCap = await create(Y, payload({ analysis: { big: 'z'.repeat(60000) } }));
    assert.match(nearCap.code, CODE);
    // The edge function's own maximum (120 rows with 60-char merchants, 40 subscriptions,
    // padded with long strings up to its text budget) must fit the table cap as jsonb.
    const maxPayload = JSON.parse(process.env.MAX_PAYLOAD_JSON);
    assert.equal(maxPayload.analysis.itemized_transactions.length, 120);
    const jsonbBytes = (await q('select pg_column_size($1::jsonb) as n', [JSON.stringify(maxPayload)]))[0].n;
    assert.ok(jsonbBytes <= 65536, 'budgeted payload is ' + jsonbBytes + ' jsonb bytes, over the cap');
    const maxMade = await create(Y, maxPayload);
    assert.match(maxMade.code, CODE);
    assert.deepEqual((await rows("where code = '" + maxMade.code + "'"))[0].payload, maxPayload);

    // ── unauthenticated callers ────────────────────────────────────────────
    await assert.rejects(as(null, false, "select public.claim_web_audit('AAAAAAAAAA') as r"), bad('web_audit_unauthenticated'));
    await assert.rejects(as(null, false, 'select public.get_my_web_audit() as r'), bad('web_audit_unauthenticated'));

    // ── privileges ─────────────────────────────────────────────────────────
    const denied = /permission denied/;
    await db.exec('set role authenticated');
    for (const t of ['public.web_audits', 'public.web_audit_daily_stats']) {
        await assert.rejects(q('select * from ' + t), denied, t);
        await assert.rejects(q('insert into ' + t + ' default values'), denied, t);
        await assert.rejects(q('delete from ' + t), denied, t);
    }
    await db.exec('reset role');
    // THE TRUST BOUNDARY: no client role can create. Not anon, not an anonymous session, not a
    // real user, and not even for their own session id with a perfectly valid payload.
    const auditsBefore = (await rows()).length;
    const createdBeforeDenied = (await stats()).created;
    for (const [uid, isAnon] of [[X, true], [Y, true], [A, false], [B, false]]) {
        await assert.rejects(
            as(uid, isAnon, 'select public.create_web_audit($1::uuid, $2::jsonb) as r', [uid, JSON.stringify(payload())]),
            denied,
            'authenticated ' + (isAnon ? 'anonymous' : 'real') + ' session must not create',
        );
    }
    // The old client-callable signature is gone too (not "denied": it does not exist).
    await assert.rejects(
        as(X, true, 'select public.create_web_audit($1::jsonb, $2::int) as r', [JSON.stringify(payload()), 50]),
        /does not exist/,
    );
    assert.equal((await rows()).length, auditsBefore, 'denied creates wrote nothing');
    assert.equal((await stats()).created, createdBeforeDenied, 'denied creates counted nothing');
    await db.exec('set role anon');
    for (const text of [
        "select public.create_web_audit(gen_random_uuid(), '{}'::jsonb)",
        "select public.claim_web_audit('AAAAAAAAAA')",
        'select public.get_my_web_audit()',
        'select * from public.web_audits',
        'select * from public.web_audit_daily_stats',
    ]) await assert.rejects(q(text), denied, text);
    await db.exec('reset role');
    // The service role (the edge function) is the one caller that can create.
    await db.query('truncate public.edge_rate_limits');
    assert.match((await create(X, payload())).code, CODE);
    // RLS is on with zero policies on both tables.
    assert.deepEqual(
        await q("select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname in ('web_audits','web_audit_daily_stats') order by 1"),
        [{ relname: 'web_audit_daily_stats', relrowsecurity: true }, { relname: 'web_audits', relrowsecurity: true }],
    );
    assert.equal((await q("select count(*)::int as n from pg_policies where tablename in ('web_audits','web_audit_daily_stats')"))[0].n, 0);
    // EXECUTE. create: service_role + owner ONLY (no authenticated, no anon, no PUBLIC).
    const aclOf = async (sig) =>
        (await q('select coalesce(proacl::text, $2) as acl from pg_proc where oid = to_regprocedure($1)', [sig, 'NULL']))[0].acl;
    const createAcl = await aclOf('public.create_web_audit(uuid,jsonb)');
    assert.ok(/service_role=X/.test(createAcl), 'create: service_role must be granted ' + createAcl);
    assert.ok(!/authenticated=/.test(createAcl), 'create: authenticated must NOT be granted ' + createAcl);
    assert.ok(!/(^|[{,])=X/.test(createAcl), 'create has a PUBLIC grant ' + createAcl);
    assert.ok(!/anon=/.test(createAcl), 'create has an anon grant ' + createAcl);
    // claim and get_my: authenticated + owner; nothing for PUBLIC or anon.
    for (const sig of ['public.claim_web_audit(text)', 'public.get_my_web_audit()']) {
        const acl = await aclOf(sig);
        assert.ok(/authenticated=X/.test(acl), sig + ' ' + acl);
        assert.ok(!/(^|[{,])=X/.test(acl), sig + ' has a PUBLIC grant ' + acl);
        assert.ok(!/anon=/.test(acl), sig + ' has an anon grant ' + acl);
    }
    // The table CHECKs are the backstop behind the RPCs.
    await assert.rejects(db.query("insert into public.web_audits(code, payload) values ('AAAAAAAAAI', '{}')"), /check constraint/);
    await assert.rejects(db.query("insert into public.web_audits(code, payload) values ('AAAAAAAAA', '{}')"), /check constraint/);
    await assert.rejects(db.query("insert into public.web_audits(code, payload, score) values ('BBBBBBBBBB', '{}', 101)"), /check constraint/);
    await assert.rejects(db.query("insert into public.web_audits(code, payload) values ('BBBBBBBBBB', jsonb_build_object('p', repeat('x', 70000)))"), /check constraint/);

    // ── rate limits ────────────────────────────────────────────────────────
    // Create: 5 per hour per session, the 6th (and every later one) is refused.
    await db.query('truncate public.edge_rate_limits');
    const S = id(20);
    await db.query('insert into auth.users(id) values ($1)', [S]);
    for (let i = 0; i < 5; i++) assert.match((await create(S, payload())).code, CODE);
    await assert.rejects(create(S, payload()), bad('web_audit_rate_limited'));
    await assert.rejects(create(S, payload()), bad('web_audit_rate_limited'));
    // Another session is not affected.
    assert.match((await create(X, payload())).code, CODE);

    // Claim: 20 per hour per caller; the 21st is rate_limited, even for a real code.
    await db.query('truncate public.edge_rate_limits');
    const live = (await rows('where created_by = \'' + X + '\''))[0].code;
    const Z = id(21);
    await db.query('insert into auth.users(id) values ($1)', [Z]);
    for (let i = 0; i < 20; i++) assert.notEqual((await claim(Z, true, 'garbage')).status, 'rate_limited');
    assert.deepEqual(await claim(Z, true, live), { status: 'rate_limited' });
    assert.equal((await claim(Y, true, live)).status, 'ok');

    // get_my_web_audit: 60 reads per hour per caller; the 61st is rate_limited, others are unaffected.
    await db.query('truncate public.edge_rate_limits');
    const M = id(22);
    await db.query('insert into auth.users(id) values ($1)', [M]);
    for (let i = 0; i < 60; i++) assert.deepEqual(await getMine(M, true), { status: 'none' });
    assert.deepEqual(await getMine(M, true), { status: 'rate_limited' });
    assert.deepEqual(await getMine(M, true), { status: 'rate_limited' });
    assert.equal((await getMine(X, true)).status, 'ok', 'another caller is not affected');

    // The global miss breaker: trip it, and only MISSES answer rate_limited.
    await db.query('truncate public.edge_rate_limits');
    const windowSql = "to_timestamp(floor(extract(epoch from now()) / 3600) * 3600)";
    for (const offset of ['0 hours', '1 hour']) {
        await db.query("insert into public.edge_rate_limits(bucket, ip, window_start, hits) values ('web_audit_claim_miss', 'global', " + windowSql + " + interval '" + offset + "', 1000)");
    }
    const unknownCode = 'ABCDEFGHJK';   // valid format, no such audit
    assert.equal((await rows("where code = '" + unknownCode + "'")).length, 0);
    assert.deepEqual(await claim(Y, true, unknownCode), { status: 'rate_limited' });
    assert.equal((await claim(Y, true, live)).status, 'ok', 'a valid claim is never blocked by the miss breaker');
    assert.deepEqual(await claim(Y, true, 'nope'), { status: 'not_found' }, 'a malformed code never charges the breaker');
    // Below the limit a miss is a plain not_found and is counted.
    await db.query('truncate public.edge_rate_limits');
    assert.deepEqual(await claim(Y, true, unknownCode), { status: 'not_found' });
    assert.deepEqual(await claim(Y, true, unknownCode), { status: 'not_found' });
    assert.equal((await q("select coalesce(sum(hits), 0)::int as n from public.edge_rate_limits where bucket = 'web_audit_claim_miss' and ip = 'global'"))[0].n, 2);
    assert.equal((await q("select coalesce(sum(hits), 0)::int as n from public.edge_rate_limits where bucket = 'web_audit_claim' and ip = $1", [Y]))[0].n, 2);

    // ── generated codes: alphabet and spread ───────────────────────────────
    await db.query('delete from public.web_audits');
    await db.query('truncate public.edge_rate_limits');
    const seen = new Set();
    const letters = new Set();
    for (let i = 0; i < 60; i++) {
        const u = id(100 + i);
        await db.query('insert into auth.users(id) values ($1)', [u]);
        const m = await create(u, { v: 1, analysis });
        assert.match(m.code, CODE);
        seen.add(m.code);
        for (const ch of m.code) letters.add(ch);
    }
    assert.equal(seen.size, 60, 'no duplicates in 60 codes');
    assert.ok(letters.size >= 20, 'codes spread over the alphabet, saw ' + letters.size);
    for (const ch of letters) assert.ok(ALPHABET.includes(ch), 'unexpected char ' + ch);

    // ── deleting users: the creator detaches, the claimer takes the audit with them
    // Deleting the anonymous CREATOR of an unclaimed audit keeps it (created_by is set null).
    const gone = id(100);
    assert.equal((await rows("where created_by = '" + gone + "'")).length, 1);
    await db.query('delete from auth.users where id = $1', [gone]);
    assert.equal((await rows("where created_by is null")).length, 1);
    // Deleting the CLAIMER deletes the audit: it is their financial data now.
    const C1 = id(300), C2 = id(301);
    for (const u of [C1, C2]) await db.query('insert into auth.users(id) values ($1)', [u]);
    const claimedCode1 = (await rows("where created_by = '" + id(101) + "'"))[0].code;
    const claimedCode2 = (await rows("where created_by = '" + id(102) + "'"))[0].code;
    assert.equal((await claim(C1, false, claimedCode1)).status, 'ok');
    assert.equal((await claim(C2, false, claimedCode2)).status, 'ok');
    assert.equal((await rows("where claimed_by = '" + C1 + "'")).length, 1);
    await db.query('delete from auth.users where id = $1', [C1]);
    assert.equal((await rows("where code = '" + claimedCode1 + "'")).length, 0, 'claimer deleted: audit deleted');
    assert.equal((await rows("where claimed_by = '" + C1 + "'")).length, 0);
    // Deleting the anonymous creator of a CLAIMED audit keeps it, still bound to the claimer.
    await db.query('delete from auth.users where id = $1', [id(102)]);
    const kept = await rows("where code = '" + claimedCode2 + "'");
    assert.equal(kept.length, 1, 'creator deleted: claimed audit kept');
    assert.equal(kept[0].created_by, null);
    assert.equal(kept[0].claimed_by, C2);
    assert.equal((await claim(C2, false, claimedCode2)).status, 'ok', 'the claimer can still re-claim it');
    // Deleting the claimer of that one now removes it too.
    await db.query('delete from auth.users where id = $1', [C2]);
    assert.equal((await rows("where code = '" + claimedCode2 + "'")).length, 0);

    // ── code collisions: retried, then a clean failure ─────────────────────
    // Swap pgcrypto for a stub that returns one fixed value a chosen number of
    // times (bytes 0..9, i.e. the code ABCDEFGHJK), then ordinary randomness.
    if (pgcrypto) await db.exec('drop extension pgcrypto cascade');
    else await db.exec('drop function extensions.gen_random_bytes(integer)');
    await db.exec('create table public.gen_ctl(fixed_left integer)');
    await db.exec('insert into public.gen_ctl values (0)');
    await db.exec([
        "create function extensions.gen_random_bytes(n integer) returns bytea language plpgsql as $f$",
        "declare v integer;",
        "begin",
        "  select fixed_left into v from public.gen_ctl;",
        "  if v > 0 then",
        "    update public.gen_ctl set fixed_left = v - 1;",
        "    return decode('00010203040506070809', 'hex');",
        "  end if;",
        "  return decode(substr(md5(random()::text || clock_timestamp()::text) || md5(random()::text), 1, n * 2), 'hex');",
        "end $f$",
    ].join('\n'));
    const fixedCode = ALPHABET.slice(0, 10);
    const P = id(200), Q = id(201), R = id(202);
    for (const u of [P, Q, R]) await db.query('insert into auth.users(id) values ($1)', [u]);
    await db.exec('update public.gen_ctl set fixed_left = 1');
    assert.equal((await create(P, { v: 1, analysis })).code, fixedCode);
    await db.exec('update public.gen_ctl set fixed_left = 3');   // Q collides 3 times, then succeeds
    const retried = await create(Q, { v: 1, analysis });
    assert.match(retried.code, CODE);
    assert.notEqual(retried.code, fixedCode);
    assert.equal((await rows("where created_by = '" + Q + "'"))[0].code, retried.code);
    const createdBefore = (await stats()).created;
    await db.exec('update public.gen_ctl set fixed_left = 100');  // R can never get a fresh code
    await assert.rejects(create(R, { v: 1, analysis }), bad('web_audit_code_generation_failed'));
    assert.equal((await rows("where created_by = '" + R + "'")).length, 0);
    assert.equal((await stats()).created, createdBefore, 'a failed create is not counted');
    // A same-session replacement that cannot get a fresh code keeps its old audit.
    await assert.rejects(create(Q, { v: 1, analysis }), bad('web_audit_code_generation_failed'));
    assert.equal((await rows("where created_by = '" + Q + "'"))[0].code, retried.code, 'old audit survives a failed replacement');

    // The same for a CLAIMED audit: a failed replacement rolls the detach back, so
    // the claimed audit keeps its session AND its claimer, and nothing is added.
    const C3 = id(302);
    await db.query('insert into auth.users(id) values ($1)', [C3]);
    assert.equal((await claim(C3, false, retried.code)).status, 'ok');
    const claimedQ = (await rows("where created_by = '" + Q + "'"))[0];
    assert.equal(claimedQ.claimed_by, C3);
    const rowsBefore = (await rows()).length;
    const createdBefore2 = (await stats()).created;
    await db.exec('update public.gen_ctl set fixed_left = 100');
    await assert.rejects(create(Q, { v: 1, analysis }), bad('web_audit_code_generation_failed'));
    assert.deepEqual((await rows("where code = '" + retried.code + "'"))[0], claimedQ, 'claimed audit untouched by a failed replacement');
    assert.equal((await rows("where created_by = '" + Q + "'")).length, 1, 'still attached to its session');
    assert.equal((await rows()).length, rowsBefore, 'a failed replacement adds nothing');
    assert.equal((await stats()).created, createdBefore2, 'a failed replacement is not counted');
    // Collisions on a claimed audit's replacement: each failed attempt rolls its detach
    // back and the next attempt detaches again, so the third attempt lands.
    await db.exec('update public.gen_ctl set fixed_left = 2');
    const landed = await create(Q, { v: 1, analysis });
    assert.match(landed.code, CODE);
    assert.notEqual(landed.code, retried.code);
    const kept3 = (await rows("where code = '" + retried.code + "'"))[0];
    assert.equal(kept3.created_by, null);
    assert.equal(kept3.claimed_by, C3);
    assert.equal(kept3.claimed_at.toISOString(), claimedQ.claimed_at.toISOString());
    assert.deepEqual(kept3.payload, claimedQ.payload);
    const liveQ = await rows("where created_by = '" + Q + "'");
    assert.equal(liveQ.length, 1);
    assert.equal(liveQ[0].code, landed.code);
    assert.equal(liveQ[0].claimed_by, null);
    assert.equal((await claim(C3, false, retried.code)).status, 'ok', 'the claimer still reaches the detached audit');

    console.log('PASS web-audits migration smoke (pgcrypto ' + (pgcrypto ? 'real' : 'stub') + ')');
} finally {
    await db.close();
}
`;

/**
 * The largest payload analyze-bank-statement will send: 120 rows with 60-char
 * merchants, 40 subscriptions with 60-char names, padded with long insight
 * strings up to its text budget, then run through the real builder. The smoke
 * proves it fits the table's 65536-byte jsonb cap.
 */
function maxBudgetPayload() {
    const rows = Array.from({ length: 200 }, (_, i) => ({
        date: `2026-09-${String(28 - (i % 28)).padStart(2, '0')}`,
        merchant: `${'M'.repeat(58)}${i % 10}${i % 7}`,
        amount: 1234.56 + i,
        type: i % 2 ? 'income' : 'expense',
        category: 'Subscriptions',
    }));
    const subscriptions = Array.from({ length: 40 }, (_, i) => ({
        name: `${'S'.repeat(58)}${i % 10}${i % 7}`,
        amount: 9.99 + i,
        frequency: 'monthly',
        last_transaction_date: '2026-09-01',
        next_due_date: '2026-10-01',
        billing_day: 1,
        monthly_amount: 9.99 + i,
        provisional: false,
        duplicate_count: 2,
    }));
    const insights: string[] = [];
    const analysis = {
        subscriptions,
        observed_spending: [{ category: 'Food', monthly_average: 210.5 }],
        monthly_income_estimate: 1800,
        monthly_spend_estimate: 1200,
        itemized_transactions: rows,
        insights,
    };
    const closing = { amount: 123.45, date: '2026-09-28' };
    const rec = { ok: true, net: -12.5, expectedNet: -12.5, delta: 0, deltaPct: 0 };
    const build = () => buildWebAuditPayload({ analysis, closingBalance: closing, reconciliation: rec, regionCode: 'GB' });
    const size = () => new TextEncoder().encode(JSON.stringify(build())).length;
    while (size() < WEB_AUDIT_MAX_PAYLOAD_BYTES - 600) insights.push('y'.repeat(300));
    const payload = build();
    expect(payload).not.toBeNull();
    expect((payload!.analysis.itemized_transactions as unknown[]).length).toBe(120);
    expect(new TextEncoder().encode(JSON.stringify(payload)).length).toBeLessThanOrEqual(WEB_AUDIT_MAX_PAYLOAD_BYTES);
    return payload!;
}

describeDb('web audits migration (PGlite smoke)', () => {
    it('executes and behaves as specified', () => {
        if (!PGLITE_MODULE) {
            throw new Error(
                'REQUIRE_SQL_SMOKE=1 but PGLITE_MODULE is not set, so the migration SQL was never executed. '
                + 'Install PGlite to a scratch dir (npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite) '
                + 'and set PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js.',
            );
        }
        const lifetime = readFileSync(RATE_LIMIT_PATH, 'utf8');
        const rateLimit = lifetime.match(/create or replace function public\.rate_limit_hit[\s\S]*?\$function\$;/);
        expect(rateLimit).not.toBeNull();
        const res = spawnSync(process.execPath, ['--input-type=module', '-e', SMOKE], {
            encoding: 'utf8',
            timeout: 120_000,
            env: {
                ...process.env,
                PGLITE_URL: pathToFileURL(PGLITE_MODULE as string).href,
                MIGRATION_PATH,
                STUB_SQL,
                RATE_LIMIT_SQL: rateLimit![0],
                CREATOR_SQL: readFileSync(CREATOR_PROMOS_PATH, 'utf8'),
                CREATOR_RESERVED_SQL: readFileSync(CREATOR_RESERVED_PATH, 'utf8'),
                MAX_PAYLOAD_JSON: JSON.stringify(maxBudgetPayload()),
            },
        });
        if (res.status !== 0) {
            // PGlite's bundle is one giant minified line that Node prints as the error's
            // source excerpt; drop it so the assertion that failed is readable.
            const readable = String(res.stderr).split('\n').filter((line) => line.length < 400).join('\n');
            throw new Error(`smoke failed (exit ${res.status})\n${res.stdout}\n${readable}`);
        }
        expect(res.stdout).toContain('PASS web-audits migration smoke');
    }, 150_000);
});
