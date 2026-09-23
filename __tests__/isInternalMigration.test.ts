/**
 * Static guards for the staged is_internal migration (W8, 20260923100200).
 * The SQL is applied by name through MCP, never from this repo, so this pins
 * the contract the analytics scripts, the metric SQL and the backlog cohort
 * rely on: a flag clients can read but never set, and a seed that covers every
 * account the old email filter and the adhoc-email internal list covered.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const lib = require('../scripts/posthog/lib.cjs') as { INTERNAL_EMAIL_REGEX: string };

const raw = readFileSync(
    join(__dirname, '../supabase/migrations/20260923100200_profiles_is_internal.sql'),
    'utf8',
);
// Executable SQL only: the header quotes the live bodies and a count query.
const sql = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .map((line) => line.replace(/\s--\s.*$/, ''))
    .join('\n');
const lower = sql.toLowerCase();

function fnBody(name: string): string {
    const start = lower.indexOf(`create or replace function public.${name}()`);
    expect(start).toBeGreaterThan(-1);
    const end = lower.indexOf('$function$;', start);
    expect(end).toBeGreaterThan(start);
    return lower.slice(start, end);
}

/** The body between the role check and its `end if;`. */
function roleCheckBlock(body: string): string {
    const start = body.indexOf("if current_user in ('authenticated', 'anon') then");
    expect(start).toBeGreaterThan(-1);
    const end = body.indexOf('end if;', start);
    expect(end).toBeGreaterThan(start);
    return body.slice(start, end);
}

describe('profiles.is_internal migration', () => {
    it('adds a non-null boolean defaulting to false', () => {
        expect(lower).toContain(
            'alter table public.profiles\n  add column if not exists is_internal boolean not null default false;',
        );
    });

    it('never grants clients a write on is_internal', () => {
        expect(lower).not.toMatch(/\bgrant\b[^;]*is_internal/);
        expect(lower).not.toMatch(/\bgrant\s+update\b/);
        expect(lower).not.toMatch(/\bgrant\s+(insert|all)\b/);
    });

    it('the insert guard forces is_internal to false inside its role check', () => {
        const block = roleCheckBlock(fnBody('guard_profile_insert_columns'));
        expect(block).toContain('new.is_internal := false;');
        // The live assignments are all kept.
        expect(block).toContain('new.is_pro := false;');
        expect(block).toContain('new.referral_code := public.gen_referral_code();');
        expect(block).toContain('new.pro_plan := null;');
        expect(block.match(/new\.\w+ :=/g)).toHaveLength(21);
    });

    it('the update guard keeps the old is_internal inside its role check', () => {
        const block = roleCheckBlock(fnBody('guard_profile_entitlement_columns'));
        expect(block).toContain('new.is_internal := old.is_internal;');
        expect(block).toContain('new.is_pro := old.is_pro;');
        expect(block).toContain('new.pro_plan := old.pro_plan;');
        expect(block.match(/new\.\w+ := old\.\w+;/g)).toHaveLength(21);
    });

    it('keeps both guards on the live search_path and out of security definer', () => {
        for (const name of ['guard_profile_insert_columns', 'guard_profile_entitlement_columns']) {
            const body = fnBody(name);
            expect(body).toContain("set search_path to 'public', 'pg_temp'");
            expect(body).toContain('returns trigger');
            expect(body).not.toContain('security definer');
        }
    });

    describe('seed', () => {
        const seedStart = lower.indexOf('update public.profiles p');
        const seed = sql.slice(seedStart);

        it('is a single idempotent update that only ever sets the flag', () => {
            expect(seedStart).toBeGreaterThan(-1);
            expect(seed).toMatch(/set is_internal = true\s+from auth\.users u\s+where u\.id = p\.id\s+and not p\.is_internal/);
            expect(lower.match(/\bupdate public\.profiles\b/g)).toHaveLength(1);
            expect(lower).not.toMatch(/\bdelete\b/);
        });

        it('includes the PostHog internal email rule verbatim', () => {
            expect(seed).toContain(`lower(u.email) ~ '${lib.INTERNAL_EMAIL_REGEX}'`);
        });

        it('includes the QA and company-domain rules', () => {
            expect(seed).toContain(
                "lower(u.email) ~ '(@example\\.com$|@stashai-qa\\.test$|^simverify|^aimmatrix)'",
            );
            expect(seed).toContain("lower(u.email) ~ '@(stashai|astraai)\\.co\\.uk$'");
        });

        it('includes the 5 internal ids from adhoc-email', () => {
            const adhoc = readFileSync(
                join(__dirname, '../supabase/functions/adhoc-email/index.ts'),
                'utf8',
            );
            const block = adhoc.match(/const INTERNAL_USER_IDS = new Set\(\[([\s\S]*?)\]\);/);
            expect(block).not.toBeNull();
            const ids = [...block![1].matchAll(/'([0-9a-f-]{36})'/g)].map((m) => m[1]);
            expect(ids).toHaveLength(5);
            for (const id of ids) expect(seed).toContain(`'${id}'`);
        });
    });
});
