/**
 * Source guards on components/onboarding/plan/PlanOnboardingFlow.tsx for the
 * v6 flow (UK activation, 23 Sep 2026). The flow is one large component wired
 * to AsyncStorage, Supabase, the photo picker and three auth providers, so
 * these pin the few orderings that broke, or would break, silently:
 *
 *  - Phase 0.5: onboarding_step_viewed used to fire from goTo() with index 0,
 *    so only Back was counted. It now fires from ONE effect keyed on the
 *    draft's screen.
 *  - handleBeforeAuth persists autoSaveOnSignIn, so the plan saves after
 *    Apple/Google sign-in even if the navigator remounted in between.
 *  - The spend scan mints its session BEFORE the picker opens.
 *  - A statement scan refused as pro_required never opens a paywall before
 *    there is an account.
 *  - runSave hands savePlan every spend id ever sent, so a retry can delete
 *    rows the student removed after a failed first save.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const source = readFileSync(join(__dirname, '../components/onboarding/plan/PlanOnboardingFlow.tsx'), 'utf8');

/** The text of a `const name = useCallback(...)` block up to the next top-level const. */
function block(name: string): string {
    const start = source.indexOf(`const ${name} = useCallback`);
    expect(start).toBeGreaterThan(-1);
    const rest = source.slice(start);
    const end = rest.indexOf('\n    const ', 1);
    return end === -1 ? rest : rest.slice(0, end);
}

describe('PlanOnboardingFlow wiring', () => {
    it('counts screens from one effect keyed on the draft screen, never from goTo', () => {
        expect(block('goTo')).not.toMatch(/Analytics\./);
        expect(source).toMatch(/Analytics\.onboardingStepViewed\(\{\s*step: s,\s*index: PLAN_SCREEN_ORDER\.indexOf\(s\)/);
        expect(source).toMatch(/\}, \[draft\?\.screen\]\);/);
        // Only the one call site: a second one would double-count.
        expect(source.match(/Analytics\.onboardingStepViewed\(/g)).toHaveLength(1);
    });

    it('persists autoSaveOnSignIn before opening sign-in, and the auto-save effect honours it', () => {
        const beforeAuth = block('handleBeforeAuth');
        expect(beforeAuth).toMatch(/writePlanDraft\(\{\s*\.\.\.draft,\s*screen: 'save',\s*autoSaveOnSignIn: true\s*\}\)/);
        expect(beforeAuth).toContain('patch({ autoSaveOnSignIn: true })');
        expect(source).toContain('!draft.autoSaveOnSignIn && !pendingAutoSave.current) return;');
    });

    it('mints the scan session before the picker opens', () => {
        const scan = block('runSpendScan');
        const prepare = scan.indexOf('prepareSpendScan()');
        const pick = scan.indexOf('pickSpendScreenshots()');
        expect(prepare).toBeGreaterThan(-1);
        expect(pick).toBeGreaterThan(prepare);
        // …and the draft is on disk before either, in case the app is killed behind the picker.
        expect(scan.indexOf('writePlanDraft(draft)')).toBeLessThan(prepare);
    });

    it('never opens a paywall for a pre-account statement scan', () => {
        const scan = block('runScan');
        const branch = scan.slice(scan.indexOf("case 'pro_required'"), scan.indexOf("case 'busy'"));
        expect(branch).toMatch(/is_anonymous === true/);
        expect(branch.indexOf('if (anon)')).toBeGreaterThan(-1);
        expect(branch.indexOf('if (anon)')).toBeLessThan(branch.indexOf('openGlobalPaywall'));
        // `isAnonymous` is declared below runScan; naming it in the deps would be a TDZ crash.
        expect(scan).not.toMatch(/isAnonymous/);
        expect(scan).toMatch(/\}, \[draft, today, session\]\);/);
    });

    it('hands savePlan every spend id ever sent', () => {
        const save = block('runSave');
        expect(save).toContain('spendIdsSent: sent');
        expect(save).toMatch(/savePlan\(userId, toSave,/);
        expect(save).not.toMatch(/savePlan\(userId, draft,/);
    });

    it('never pays a referrer from onboarding spends (D11)', () => {
        expect(source).not.toMatch(/claimReferrerRewardOnce/);
    });

    it('keeps the order other guards slice on', () => {
        expect(source.indexOf('const handleLogIn')).toBeLessThan(source.indexOf('const handleBeforeAuth'));
        expect(source).toContain('const runSave = useCallback');
    });
});
