// Pins the adhoc-push campaigns: the plan (once-guard, tokens, limit), the copy
// and tap target, and that the edge function and migration are wired the way the
// runbook says. adhoc-push itself is Deno (not importable here), so the last
// block reads its source.

import { readFileSync } from 'fs';
import { join } from 'path';

import {
    ADHOC_PUSH_CAMPAIGNS,
    ADHOC_PUSH_MAX_RECIPIENTS,
    isAdhocPushCampaignId,
    planAdhocPush,
} from '../supabase/functions/_shared/adhocPush';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('planAdhocPush', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];

    it('sends to token holders who have not been sent this campaign', () => {
        const plan = planAdhocPush({
            cohortUserIds: ids,
            sentUserIds: new Set(['b']),
            tokenUserIds: new Set(['a', 'b', 'c', 'e']),
        });
        expect(plan.sendTo).toEqual(['a', 'c', 'e']);
        expect(plan.alreadySent).toEqual(['b']);
        expect(plan.noToken).toEqual(['d']);
    });

    it('lists a duplicated id once', () => {
        const plan = planAdhocPush({
            cohortUserIds: ['a', 'a', 'b'],
            sentUserIds: new Set(),
            tokenUserIds: new Set(['a', 'b']),
        });
        expect(plan.sendTo).toEqual(['a', 'b']);
    });

    it('caps a run at limit and never above the hard maximum', () => {
        const tokenUserIds = new Set(ids);
        expect(planAdhocPush({ cohortUserIds: ids, sentUserIds: new Set(), tokenUserIds, limit: 2 }).sendTo).toEqual(['a', 'b']);
        const many = Array.from({ length: ADHOC_PUSH_MAX_RECIPIENTS + 20 }, (_, i) => `u${i}`);
        const plan = planAdhocPush({ cohortUserIds: many, sentUserIds: new Set(), tokenUserIds: new Set(many) });
        expect(plan.sendTo).toHaveLength(ADHOC_PUSH_MAX_RECIPIENTS);
    });
});

describe('campaign catalogue', () => {
    it('recognises only the two campaigns', () => {
        expect(isAdhocPushCampaignId('no_log')).toBe(true);
        expect(isAdhocPushCampaignId('stuck_onboarding')).toBe(true);
        expect(isAdhocPushCampaignId('toString')).toBe(false);
        expect(isAdhocPushCampaignId(undefined)).toBe(false);
    });

    it('gives each campaign its own touch key, and taps land where the client routes them', () => {
        const [a, b] = Object.values(ADHOC_PUSH_CAMPAIGNS);
        expect(a.touchKey).not.toBe(b.touchKey);
        const layout = read('app/_layout.tsx');
        for (const c of [a, b]) {
            expect(['log', 'dashboard']).toContain(c.target);
            expect(layout).toContain(c.target === 'log' ? "target === 'log'" : "'dashboard'");
        }
    });

    it('keeps copy short enough for a lock screen and never says "yesterday"', () => {
        for (const c of Object.values(ADHOC_PUSH_CAMPAIGNS)) {
            expect(c.title.length).toBeLessThanOrEqual(40);
            expect(c.body.length).toBeLessThanOrEqual(90);
            expect(`${c.title} ${c.body}`.toLowerCase()).not.toContain('yesterday');
            expect(`${c.title} ${c.body}`).not.toMatch(/[–—]/);
        }
    });
});

describe('adhoc-push wiring', () => {
    const fn = read('supabase/functions/adhoc-push/index.ts');
    const migration = read('supabase/migrations/20261008090000_adhoc_push_cohorts.sql');

    it('uses the function-scoped cron bearer', () => {
        expect(fn).toContain("assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', FN_NAME)");
        expect(fn).toContain("const FN_NAME = 'adhoc-push'");
    });

    it('claims each send before it goes out and releases the claims on total failure', () => {
        expect(fn.indexOf(".insert({ user_id: userId, touch_key: campaign.touchKey, channel: 'push' })"))
            .toBeLessThan(fn.indexOf('sendPushAndReconcile('));
        expect(fn).toMatch(/okCount === 0 && result\.errorCount > 0/);
    });

    it('a dry run returns before anything is claimed, and only real sends wait for quiet hours', () => {
        expect(fn.indexOf('if (dryRun) return')).toBeLessThan(fn.indexOf(".insert({ user_id: userId"));
        expect(fn).toContain('!dryRun && !isPushSendableHour');
    });

    it('reads a cohort function that exists in the migration, service_role only', () => {
        for (const c of Object.values(ADHOC_PUSH_CAMPAIGNS)) {
            expect(migration).toContain(`FUNCTION public.${c.cohortRpc}(p_now timestamptz)`);
            expect(migration).toContain(`REVOKE ALL ON FUNCTION public.${c.cohortRpc}(timestamptz) FROM PUBLIC, anon, authenticated;`);
            expect(migration).toContain(`GRANT EXECUTE ON FUNCTION public.${c.cohortRpc}(timestamptz) TO service_role;`);
        }
    });

    it('both cohorts skip internal accounts, opt-outs, denied notifications and a recent push', () => {
        expect((migration.match(/NOT p\.is_internal/g) ?? []).length).toBe(2);
        expect((migration.match(/coalesce\(np\.notify_lifecycle, true\)/g) ?? []).length).toBe(2);
        expect((migration.match(/notification_state, ''\) <> 'denied'/g) ?? []).length).toBe(2);
        expect((migration.match(/interval '72 hours'/g) ?? []).length).toBe(2);
    });

    it('is registered with verify_jwt off like the other cron-bearer functions', () => {
        expect(read('supabase/config.toml')).toMatch(/\[functions\.adhoc-push\]\nenabled = true\nverify_jwt = false/);
    });
});
