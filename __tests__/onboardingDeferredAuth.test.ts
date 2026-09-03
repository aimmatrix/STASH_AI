/**
 * __tests__/onboardingDeferredAuth.test.ts
 *
 * Contracts of the v5 deferred-auth onboarding (signup moved to the END of
 * the flow, 2026-08-26). Three families of regression, each of which failed
 * loudly in planning and would fail silently in production:
 *
 *   1. DRAFT SAFETY — anonymous answers must never leak across accounts,
 *      and a stale v2 blob must never place anyone on a wrong step.
 *   2. NO EVICTION / NO CROSS-WALL WRITES — source assertions in the house
 *      style (onboardingStatementAllowance.test.ts) pinning the guards that
 *      keep a returning user's profile untouched and the flow unmounted-safe.
 *   3. OFFLINE PHASE A — the pre-signup steps must not import anything that
 *      can touch the network.
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    claimDraft,
    clearDraft,
    migrateV2Draft,
    readDraft,
    writeDraft,
} from '../lib/onboardingDraft';
import { buildOnboardingSteps, questionProgress } from '../lib/onboardingSteps';
import { coachIntensityFromOnboardingOption } from '../lib/coachIntensity';

const read = (...segments: string[]) =>
    readFileSync(join(__dirname, '..', ...segments), 'utf8');

describe('onboarding draft (v3 envelope)', () => {
    beforeEach(async () => {
        await AsyncStorage.clear();
    });

    const envelope = (overrides: Record<string, unknown> = {}) => ({
        version: 3 as const,
        ownerUserId: null as string | null,
        stepId: 'standing',
        updatedAt: '2026-08-26T12:00:00.000Z',
        data: { current_balance: '840' },
        ...overrides,
    });

    it('anonymous draft is readable and claimable by the signing-up user', async () => {
        await writeDraft(envelope());
        expect(await readDraft(null)).not.toBeNull();
        await claimDraft('user-a');
        const claimed = await readDraft('user-a');
        expect(claimed?.ownerUserId).toBe('user-a');
    });

    it("a DIFFERENT user never reads someone else's draft (user A abandons, user B signs in)", async () => {
        await writeDraft(envelope({ ownerUserId: 'user-a' }));
        expect(await readDraft('user-b')).toBeNull();
        // …and B cannot steal it by claiming either.
        await claimDraft('user-b');
        const stillA = JSON.parse((await AsyncStorage.getItem('onboarding_draft_v3'))!);
        expect(stillA.ownerUserId).toBe('user-a');
    });

    it('v2 blobs are DELETED, never translated — a raw stepIndex is meaningless in v5', async () => {
        await AsyncStorage.setItem(
            'onboarding_saved_state_v2',
            JSON.stringify({ stepIndex: 7, savedFormData: { age: '19' } }),
        );
        await migrateV2Draft();
        expect(await AsyncStorage.getItem('onboarding_saved_state_v2')).toBeNull();
        expect(await readDraft(null)).toBeNull();
    });

    it('corrupt or non-v3 payloads read as null instead of throwing', async () => {
        await AsyncStorage.setItem('onboarding_draft_v3', '{not json');
        expect(await readDraft(null)).toBeNull();
        await AsyncStorage.setItem('onboarding_draft_v3', JSON.stringify({ version: 2, stepId: 'x' }));
        expect(await readDraft(null)).toBeNull();
    });

    it('clearDraft is the discard rule — nothing survives it', async () => {
        await writeDraft(envelope());
        await clearDraft();
        expect(await readDraft(null)).toBeNull();
    });
});

describe('cross-wall write guards (source assertions)', () => {
    const flow = read('components', 'onboarding', 'OnboardingFlow.tsx');

    it('handleFinalSave re-checks has_completed_onboarding server-side before any write', () => {
        const save = flow.slice(
            flow.indexOf('const handleFinalSave = async () =>'),
            flow.indexOf('// ── Payday same-day check'),
        );
        expect(save).toContain("select('has_completed_onboarding')");
        expect(save).toContain('router.replace');
        // The guard must run BEFORE the username RPCs and the balance insert.
        expect(flow.indexOf("select('has_completed_onboarding')"))
            .toBeLessThan(flow.indexOf("rpc('set_nickname'"));
        expect(flow.indexOf("select('has_completed_onboarding')"))
            .toBeLessThan(flow.indexOf("from('transactions')"));
    });

    it('exactly one Starting Balance transactions insert exists (idempotence of the terminal save)', () => {
        const inserts = flow.match(/from\('transactions'\)/g) ?? [];
        expect(inserts).toHaveLength(1);
    });

    it('set_username / set_nickname appear only in the terminal save, after the guard', () => {
        const guardIdx = flow.indexOf("select('has_completed_onboarding')");
        expect(guardIdx).toBeGreaterThan(-1);
        for (const rpc of ["rpc('set_nickname'", "rpc('set_username'"]) {
            const first = flow.indexOf(rpc);
            expect(first).toBeGreaterThan(guardIdx);
            // No second call site.
            expect(flow.indexOf(rpc, first + 1)).toBe(-1);
        }
    });

    it('the signup step renders IN PLACE — the flow never pushes a signup route', () => {
        expect(flow).not.toContain("push('/(auth)/signup')");
        expect(flow).not.toContain("replace('/(auth)/signup')");
    });

    it('useProtectedRoute never evicts a user standing on the onboarding screen', () => {
        const auth = read('context', 'AuthContext.tsx');
        const completedBranch = auth.slice(
            auth.indexOf('hasCompletedOnboarding === true'),
            auth.indexOf("router.replace('/(tabs)')", auth.indexOf('hasCompletedOnboarding === true')),
        );
        expect(completedBranch).toContain('!inOnboarding');
    });
});

describe('phase A stays offline', () => {
    const NETWORK_MARKERS = ["lib/supabase", "functionAuth", "generateStashBudget"];

    it.each([
        ['lib/onboardingPreview.ts', ['lib/supabase', 'functionAuth', 'generateStashBudget']],
        ['components/onboarding/steps/OnboardingStandingStep.tsx', NETWORK_MARKERS],
        ['components/onboarding/steps/OnboardingScoreIntroStep.tsx', NETWORK_MARKERS],
        ['components/onboarding/steps/OnboardingRevealStep.tsx', NETWORK_MARKERS],
    ])('%s imports no network module', (file, markers) => {
        const src = read(...file.split('/'));
        for (const marker of markers) {
            // Import-path check, not word check: buildFallbackBudget comes FROM
            // aiService but the preview must never import the authed generator.
            expect(src).not.toContain(`${marker}'`);
        }
    });

    it('the preview module imports buildFallbackBudget, never the AI call', () => {
        const src = read('lib', 'onboardingPreview.ts');
        expect(src).toContain('buildFallbackBudget');
        expect(src).not.toContain('generateStashBudget');
    });
});

// ---------------------------------------------------------------------------
// 4. NEXT-STEP CLARITY (2026-09-01) — every step names its own CTA and the
//    "N of M" counter only ever counts the steps that ask a question, so the
//    language step's "Six quick questions" promise stays true.
// ---------------------------------------------------------------------------
describe('next-step clarity contract', () => {
    const steps = buildOnboardingSteps({ incomeSources: [], hasSession: false });
    const qp = questionProgress;

    it('counts exactly six question steps, in order', () => {
        const questions = steps.filter((s) => s.question).map((s) => s.id);
        expect(questions).toEqual(['focus', 'coach_style', 'nickname', 'money_sources', 'income_details', 'standing']);
        expect(steps[0].subtitle).toMatch(/^Six quick questions/);
    });

    it('questionProgress is null on hook/reveal/wall steps and 1-based on questions', () => {
        const idx = (id: string) => steps.findIndex((s) => s.id === id);
        expect(qp(steps, idx('language'))).toBeNull();
        expect(qp(steps, idx('score_intro'))).toBeNull();
        expect(qp(steps, idx('reveal'))).toBeNull();
        expect(qp(steps, idx('signup'))).toBeNull();
        expect(qp(steps, idx('focus'))).toEqual({ current: 1, total: 6 });
        expect(qp(steps, idx('standing'))).toEqual({ current: 6, total: 6 });
    });

    it('coach_style sits immediately after focus, pre-auth, and round-trips through coachIntensityFromOnboardingOption', () => {
        const idx = (id: string) => steps.findIndex((s) => s.id === id);
        const coachStyle = steps[idx('coach_style')];
        expect(idx('coach_style')).toBe(idx('focus') + 1);
        expect(coachStyle.phase).toBe('pre_auth');
        expect(coachStyle.type).toBe('card_selection');
        expect(coachStyle.question).toBe(true);
        expect(coachStyle.field).toBe('coach_intensity');
        const mapped = (coachStyle.options ?? []).map((o) => coachIntensityFromOnboardingOption(o));
        expect(mapped).toEqual(['gentle', 'balanced', 'direct']);
    });

    it('the steps that lead somewhere surprising name the destination', () => {
        const cta = (id: string) => steps.find((s) => s.id === id)?.cta;
        expect(cta('standing')).toBe('Show my number');
        expect(cta('score_tease')).toBe('Save my plan');
        expect(cta('identity')).toBe('Build my plan');
    });
});

// ---------------------------------------------------------------------------
// 5. STATEMENT-FIRST (2026-09-02) — the bank statement is asked for ONCE,
//    pre-wall, right before "what's already spoken for?", so importing
//    replaces typing bills rather than duplicating it. Attaching one shrinks
//    the standing step; the locked Money Score and the wall come after.
// ---------------------------------------------------------------------------
describe('statement-first contract', () => {
    const without = buildOnboardingSteps({ incomeSources: [], hasSession: false });
    const withStatement = buildOnboardingSteps({ incomeSources: [], hasSession: false, hasStatement: true });
    const idx = (steps: typeof without, id: string) => steps.findIndex((s) => s.id === id);

    it('the statement step sits pre-wall, after income and directly before standing', () => {
        const s = without[idx(without, 'statement')];
        expect(s).toBeDefined();
        expect(s.phase).toBe('pre_auth');
        expect(s.type).toBe('statement_upload');
        expect(idx(without, 'statement')).toBe(idx(without, 'income_details') + 1);
        expect(idx(without, 'standing')).toBe(idx(without, 'statement') + 1);
    });

    it('upload → locked score → wall, and the wall is the last pre-auth step; identity is the only step after it', () => {
        expect(without.filter((s) => s.phase === 'post_auth').map((s) => s.id)).toEqual(['identity']);
        expect(idx(without, 'statement')).toBeLessThan(idx(without, 'score_tease'));
        expect(idx(without, 'score_tease')).toBeLessThan(idx(without, 'signup'));
        const lastPreAuth = [...without].reverse().find((s) => s.phase === 'pre_auth');
        expect(lastPreAuth?.id).toBe('signup');
    });

    it('is optional: it is not a counted question and its CTA is "Skip for now"', () => {
        const s = without[idx(without, 'statement')];
        expect(s.question).toBeUndefined();
        expect(s.cta).toBe('Skip for now');
        expect(questionProgress(without, idx(without, 'statement'))).toBeNull();
        // Still six questions — the language step's "Six quick questions"
        // promise now undercounts by one; that copy is a follow-up, not this
        // step list (coach_style added 2026-09-03).
        expect(without.filter((q) => q.question)).toHaveLength(6);
    });

    it('with a statement attached the standing step only asks for living situation and rent', () => {
        expect(withStatement[idx(withStatement, 'standing')].subtitle).toMatch(/^Just where you live/);
        expect(without[idx(without, 'standing')].subtitle).toMatch(/^Rent is the one/);
        // The step list itself is otherwise identical — only copy changes.
        expect(withStatement.map((s) => s.id)).toEqual(without.map((s) => s.id));
    });

    it('the pre-wall pick never analyses: the scan starts in the background once the wall opens', () => {
        const flow = read('components', 'onboarding', 'OnboardingFlow.tsx');
        const pickRender = flow.slice(flow.indexOf("case 'statement_upload':"), flow.indexOf("case 'identity':"));
        expect(pickRender).not.toContain('onAnalyse');
        // The seed effect keys off the draft's pending files on the first post-auth step.
        expect(flow).toContain("if (STEPS[currentStepIndex]?.phase !== 'post_auth') return;");
        expect(flow).toContain('void handleSmartImportAnalyse(seeded);');
    });

    it('the score renders once: no in-place results screen, only the plan review', () => {
        const flow = read('components', 'onboarding', 'OnboardingFlow.tsx');
        expect(flow).not.toContain('renderSmartImportResults');
        expect(flow).not.toContain('smart_import_upsell');
        expect((flow.match(/renderScanScoreSection\(\)/g) ?? []).length).toBe(1);
    });

    it('the standing step no longer owns a statement picker', () => {
        const standing = read('components', 'onboarding', 'steps', 'OnboardingStandingStep.tsx');
        expect(standing).not.toContain('onAddStatementFile');
        expect(standing).toContain('statementAttached');
    });
});
