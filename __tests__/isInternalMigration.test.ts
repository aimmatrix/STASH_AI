/**
 * Static guards for the staged is_internal migration (W8, 20260923100200).
 * The SQL is applied by name through MCP, never from this repo, so this pins
 * the contract the analytics scripts, the metric SQL and the backlog cohort
 * rely on: a flag clients can read but never set, a seed that covers every
 * account the old email filter and the adhoc-email internal list covered, and a
 * trigger that flags accounts created (or given an email) after the seed.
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

/** From `create …function public.<name>(` to its closing `$function$;`. */
function fnDef(name: string): string {
    const start = lower.indexOf(`create or replace function public.${name}(`);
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

    describe('email rule', () => {
        const rule = () => fnDef('is_internal_email');

        it('includes the PostHog internal email rule verbatim', () => {
            expect(sql).toContain(`lower(p_email) ~ '${lib.INTERNAL_EMAIL_REGEX}'`);
            expect(rule()).toContain('lower(p_email) ~');
        });

        it('includes the QA and company-domain rules, and a missing email is not internal', () => {
            expect(rule()).toContain("lower(p_email) ~ '(@example\\.com$|@stashai-qa\\.test$|^simverify|^aimmatrix)'");
            expect(rule()).toContain("lower(p_email) ~ '@(stashai|astraai)\\.co\\.uk$'");
            expect(rule()).toMatch(/select coalesce\(/);
            expect(rule()).toMatch(/,\s*false\);/);
        });

        it('is a pure function clients cannot call (it names owner addresses)', () => {
            expect(rule()).toContain('returns boolean');
            expect(rule()).toContain('immutable');
            expect(rule()).toContain("set search_path to ''");
            expect(rule()).not.toContain('security definer');
            expect(lower).toContain('revoke all on function public.is_internal_email(text) from public, anon, authenticated;');
        });
    });

    describe('trigger for accounts created after the seed', () => {
        const fn = () => fnDef('mark_internal_account');

        it('fires on sign-up and whenever an account gets or changes its email', () => {
            expect(lower).toMatch(
                /create trigger trg_mark_internal_account\s+after insert or update of email on auth\.users\s+for each row execute function public\.mark_internal_account\(\);/,
            );
            expect(lower).toContain('drop trigger if exists trg_mark_internal_account on auth.users;');
            // AFTER triggers fire in name order: after handle_new_user has inserted the profile row.
            expect('trg_mark_internal_account' > 'on_auth_user_created').toBe(true);
        });

        it('applies the same email rule and only ever sets the flag, on that account only', () => {
            expect(fn()).toContain('if public.is_internal_email(new.email) then');
            expect(fn()).toMatch(/update public\.profiles set is_internal = true\s+where id = new\.id and not is_internal;/);
            expect(fn()).not.toMatch(/is_internal = false/);
        });

        it('runs as the owner past the client-role guards, and never fails the auth write', () => {
            expect(fn()).toContain('returns trigger');
            expect(fn()).toContain('security definer');
            expect(fn()).toContain("set search_path to ''");
            expect(fn()).toMatch(/exception when others then\s+raise warning [^;]+;\s+return null;/);
            expect(lower).toContain('revoke all on function public.mark_internal_account() from public, anon, authenticated;');
        });
    });

    describe('seed', () => {
        const seedStart = lower.indexOf('update public.profiles p');
        const seed = sql.slice(seedStart);

        it('is a single idempotent update that only ever sets the flag, and runs last', () => {
            expect(seedStart).toBeGreaterThan(-1);
            expect(seed).toMatch(/set is_internal = true\s+from auth\.users u\s+where u\.id = p\.id\s+and not p\.is_internal/);
            // The seed plus the trigger's own single-row update; nothing else writes profiles.
            expect(lower.match(/\bupdate public\.profiles\b/g)).toHaveLength(2);
            expect(seed.match(/\bupdate public\.profiles\b/gi)).toHaveLength(1);
            expect(lower).not.toMatch(/\bdelete\b/);
            // After the trigger exists, so no sign-up can fall between the two.
            expect(seedStart).toBeGreaterThan(lower.indexOf('create trigger trg_mark_internal_account'));
        });

        it('uses the one email rule', () => {
            expect(seed).toContain('public.is_internal_email(u.email)');
            expect(seed).not.toMatch(/lower\(u\.email\)/);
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
