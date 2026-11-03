/**
 * The TypeScript rules (lib/installAttribution.ts) and the staged SQL
 * (profiles_acquisition_attribution, analytics_canonical_views) must not drift: the client sends
 * values the server validates, and both rank a touch the same way. Reads the migration text.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
    ATTRIBUTION_CONFIDENCES,
    ATTRIBUTION_METHODS,
    touchRank,
    type AttributionConfidence,
    type AttributionMethod,
} from '../lib/installAttribution';

const MIGRATIONS = path.join(__dirname, '..', 'supabase', 'migrations');
const acquisition = fs.readFileSync(path.join(MIGRATIONS, '20261010152745_profiles_acquisition_attribution.sql'), 'utf8');
const views = fs.readFileSync(path.join(MIGRATIONS, '20261010152821_analytics_canonical_views.sql'), 'utf8');
/** Applied 2 Nov 2026: adds 'self_reported'. It redefines the constraint and both functions, so it is the current rule. */
const selfReported = fs.readFileSync(path.join(MIGRATIONS, '20261102160000_acquisition_self_reported.sql'), 'utf8');

/** The SQL with comment lines removed, so a rule is checked against code, not prose. */
const code = (sql: string) => sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');

/** Everything between the first `(` after `marker` and its matching `)`. */
function listAfter(sql: string, marker: string): string[] {
    const at = sql.indexOf(marker);
    expect(at).toBeGreaterThanOrEqual(0);
    const open = sql.indexOf('(', at);
    let depth = 0;
    let end = open;
    for (; end < sql.length; end += 1) {
        if (sql[end] === '(') depth += 1;
        if (sql[end] === ')') {
            depth -= 1;
            if (depth === 0) break;
        }
    }
    return [...sql.slice(open, end).matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
}

describe('profiles_acquisition_attribution', () => {
    it('allows exactly the methods and confidences the client can send (the newest definition)', () => {
        expect(listAfter(selfReported, 'profiles_acquisition_method_check').sort()).toEqual([...ATTRIBUTION_METHODS].sort());
        expect(listAfter(acquisition, 'profiles_acquisition_confidence_check').sort()).toEqual([...ATTRIBUTION_CONFIDENCES].sort());
        // record_acquisition validates against the same lists.
        const fn = selfReported.slice(selfReported.indexOf('create or replace function public.record_acquisition'));
        expect(new Set(listAfter(fn, 'p_method not in'))).toEqual(new Set(ATTRIBUTION_METHODS));
        expect(new Set(listAfter(fn, 'p_confidence not in'))).toEqual(new Set(ATTRIBUTION_CONFIDENCES));
    });

    it('ranks every method and confidence exactly like touchRank (the newest definition)', () => {
        const rank = selfReported.slice(selfReported.indexOf('create or replace function public.acquisition_rank'), selfReported.indexOf('revoke all on function public.acquisition_rank'));
        const confidence = Object.fromEntries([...rank.matchAll(/when '(high|medium|low)' then (\d)/g)].map((m) => [m[1], Number(m[2])]));
        const method = Object.fromEntries([...rank.matchAll(/when '([a-z_]+)' then (\d)(?!\d)/g)]
            .filter((m) => !['high', 'medium', 'low'].includes(m[1]))
            .map((m) => [m[1], Number(m[2])]));
        for (const m of ATTRIBUTION_METHODS) {
            for (const c of ATTRIBUTION_CONFIDENCES) {
                const sql = m === 'unknown' || c === 'unknown' ? 0 : (confidence[c] ?? 0) * 10 + (method[m] ?? 0);
                expect({ m, c, rank: touchRank({ method: m as AttributionMethod, confidence: c as AttributionConfidence }) })
                    .toEqual({ m, c, rank: sql });
            }
        }
        expect(Object.keys(method).sort()).toEqual(ATTRIBUTION_METHODS.filter((x) => x !== 'unknown').sort());
    });

    it('is written only through record_acquisition: no column grant, anonymous refused, own row only', () => {
        expect(code(acquisition)).not.toMatch(/grant\s+update\s*\(/i);
        expect(acquisition).toContain('security definer');
        expect(acquisition).toContain("set search_path to ''");
        expect(acquisition).toContain("(auth.jwt() ->> 'is_anonymous')::boolean");
        expect(acquisition).toContain('where id = v_uid');
        expect(acquisition).toMatch(/revoke all on function public\.record_acquisition\([^)]*\) from public, anon;/);
        expect(acquisition).toMatch(/grant execute on function public\.record_acquisition\([^)]*\) to authenticated;/);
        // Never client-callable ranking helper.
        expect(acquisition).toMatch(/revoke all on function public\.acquisition_rank\(text, text\) from public, anon, authenticated;/);
    });

    it('accepts every campaign shape the client can produce (marketing id, public creator code, touch key)', () => {
        const shape = /\^\[A-Za-z0-9_:\]\{1,40\}\$/;
        expect(acquisition).toMatch(shape);
        for (const campaign of ['ng_payday_oct26', 'JSMCC', 'friend_request', 'winback_monthly:1', 'other']) {
            expect(campaign).toMatch(/^[A-Za-z0-9_:]{1,40}$/);
        }
    });

    it('the self_reported redefinition keeps every guard of the original', () => {
        for (const sql of [selfReported]) {
            expect(code(sql)).not.toMatch(/grant\s+update\s*\(/i);
            expect(sql).toContain('security definer');
            expect(sql).toContain("set search_path to ''");
            expect(sql).toContain("(auth.jwt() ->> 'is_anonymous')::boolean");
            expect(sql).toContain('where id = v_uid');
            expect(sql).toContain("if v_new_rank <= v_old_rank then");
            expect(sql).toMatch(/revoke all on function public\.record_acquisition\([^)]*\) from public, anon;/);
            expect(sql).toMatch(/grant execute on function public\.record_acquisition\([^)]*\) to authenticated;/);
            expect(sql).toMatch(/revoke all on function public\.acquisition_rank\(text, text\) from public, anon, authenticated;/);
        }
        // Recorded as applied, and says how to re-apply it by name.
        expect(selfReported).toContain('APPLIED to production');
        expect(selfReported).not.toContain('NOT APPLIED');
        expect(selfReported).toContain('never\n-- `supabase db push`');
        expect('20261102160000_acquisition_self_reported.sql' > '20261010152821_analytics_canonical_views.sql').toBe(true);
    });

    it('is recorded as applied, and says how to re-apply it by name', () => {
        expect(acquisition).toContain('APPLIED to production');
        expect(acquisition).toContain('never `supabase db push`');
        expect(views).toContain('APPLIED to production');
    });
});

describe('analytics_canonical_views', () => {
    it('is read-only: views and one helper, nothing written, nothing granted to clients', () => {
        expect(code(views)).not.toMatch(/\b(insert\s+into|update\s+public|delete\s+from|truncate|drop\s+table)\b/i);
        expect(code(views)).not.toMatch(/grant [^;]*\bto\b[^;]*\b(authenticated|anon|public)\b/i);
        expect(views).toContain('revoke all on schema analytics from public, anon, authenticated;');
        expect((views.match(/with \(security_invoker = true\)/g) ?? []).length).toBeGreaterThanOrEqual(8);
    });

    it('reconciles 263 and 268 in its header and never excludes by geography', () => {
        expect(views).toContain('263');
        expect(views).toContain('268');
        expect(views).toContain('registered_no_profile');
        expect(views).toMatch(/Nobody is dropped for geography/);
        // market is selected as a label only: no where clause on it.
        expect(code(views)).not.toMatch(/where[^;]*\bmarket\w*\s*(=|<>|!=|in\b)/i);
    });

    it('applies after the acquisition migration', () => {
        expect('20261010152821_analytics_canonical_views.sql' > '20261010152745_profiles_acquisition_attribution.sql').toBe(true);
        expect(views).toContain('public.acquisition_rank(');
    });
});

describe('the app wires the attribution block', () => {
    const layout = fs.readFileSync(path.join(__dirname, '..', 'app', '_layout.tsx'), 'utf8');

    it('reads the install source once the app is interactive, and no longer starts AppsFlyer', () => {
        expect(layout).toContain('void initInstallAttribution()');
        expect(layout.toLowerCase()).not.toContain('appsflyer');
    });

    it('records a campaign deep link, a web hand-off, and syncs the record for a real account once per launch', () => {
        expect(layout).toContain('recordDeepLinkTouch(attribution)');
        expect(layout).toContain("recordCodeTouch('web_handoff')");
        expect(layout).toMatch(/syncAnalyticsTraits\(userId\)\.catch\(\(\) => \{\}\);[\s\S]{0,250}syncAttributionToProfile\(\)\.catch/);
    });

    it('records codes where they are redeemed', () => {
        const referral = fs.readFileSync(path.join(__dirname, '..', 'lib', 'referral.ts'), 'utf8');
        expect((referral.match(/recordCodeTouch\('referral'\)/g) ?? []).length).toBe(2);
        const card = fs.readFileSync(path.join(__dirname, '..', 'components', 'CreatorPromoCard.tsx'), 'utf8');
        expect(card).toContain("recordCodeTouch('creator', code)");
    });
});
