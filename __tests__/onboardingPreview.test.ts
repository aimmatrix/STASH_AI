// Reveal-step maths — the number a stranger sees before we ask them to sign
// up. Every case pins one of the plan's invariants: honest zones over
// confident zero dates, region-neutral cadences, overdraft as cushion.

import { buildOnboardingPreview, type OnboardingPreviewInput } from '../lib/onboardingPreview';
import { buildOnboardingSteps, firstPostAuthIndex, indexOfStepId, canGoBack } from '../lib/onboardingSteps';

// lib/onboardingPreview imports buildFallbackBudget from lib/aiService, whose
// sibling generateStashBudget pulls lib/functionAuth → lib/supabase →
// expo-secure-store (the known jest load crash). Cut the chain at the same
// place aiServiceBudget.test.ts does — jest hoists the mock above the imports.
jest.mock('../lib/functionAuth', () => ({
    invokeAuthedFunction: jest.fn(),
}));

const NOW = new Date(2026, 7, 26); // 26 Aug 2026 (local)

function base(overrides: Partial<OnboardingPreviewInput>): OnboardingPreviewInput {
    return {
        currencyCode: 'GBP',
        currencySymbol: '£',
        currentBalance: 840,
        overdraftLimit: 0,
        incomeSources: [],
        payFrequency: 'Monthly',
        nextPayday: null,
        monthlyIncome: 0,
        perPeriodIncome: 0,
        lumpCadence: null,
        nextLumpDate: null,
        stretchHorizonDays: 30,
        livingSituation: 'Student Housing',
        rent: null,
        bills: [],
        primaryGoal: 'Make it last until payday',
        now: NOW,
        ...overrides,
    };
}

describe('buildOnboardingPreview', () => {
    it('termly lump: £/week until the instalment, rent off the top first', () => {
        const preview = buildOnboardingPreview(base({
            incomeSources: ['student_loan'],
            lumpCadence: 'termly',
            nextLumpDate: new Date(2026, 8, 25), // 25 Sep
            rent: { amount: 720, dueDay: 12, frequency: 'monthly' }, // 12 Sep < 25 Sep
        }));
        expect(preview.framing).toBe('per_week_until_instalment');
        expect(preview.unit).toBe('per_week');
        expect(preview.days).toBe(30);
        // £840 − £720 rent = £120 spendable over 30 days → £4/day → £28/wk
        expect(preview.spendable).toBe(120);
        expect(preview.amount).toBeCloseTo(28, 5);
        expect(preview.committedBeforeTarget).toBe(720);
    });

    it('monthly lump (SAAS/BAföG shape) frames as a payday, never termly', () => {
        const preview = buildOnboardingPreview(base({
            incomeSources: ['student_loan'],
            lumpCadence: 'monthly',
            nextLumpDate: new Date(2026, 8, 7),
        }));
        expect(preview.framing).toBe('per_day_until_payday');
        expect(preview.unit).toBe('per_day');
    });

    it('hourly worker: £/day until payday', () => {
        const preview = buildOnboardingPreview(base({
            incomeSources: ['job'],
            payFrequency: 'Bi-Weekly',
            nextPayday: new Date(2026, 8, 5), // 5 Sep → 10 days
            monthlyIncome: 1200,
            perPeriodIncome: 554,
            currentBalance: 160,
        }));
        expect(preview.framing).toBe('per_day_until_payday');
        expect(preview.days).toBe(10);
        expect(preview.amount).toBeCloseTo(16, 5);
    });

    it('"varies" (family transfers, no schedule): Runway shape, no fake countdown', () => {
        const preview = buildOnboardingPreview(base({
            currencyCode: 'NGN',
            currencySymbol: '₦',
            currentBalance: 102000,
            incomeSources: ['student_loan', 'gifts'],
            lumpCadence: 'varies',
            stretchHorizonDays: 30,
        }));
        expect(preview.framing).toBe('per_day_for_horizon');
        expect(preview.targetDate).toBeNull();
        expect(preview.amount).toBeCloseTo(3400, 5);
    });

    it('never shows a confident zero date: income is expected, so a zone forms', () => {
        // Balance runs out before payday; payday income would rescue the
        // expected track but not the guaranteed one → zoneStart < zoneEnd
        // (or zeroEnd null = "could stretch past the horizon").
        const preview = buildOnboardingPreview(base({
            incomeSources: ['job'],
            payFrequency: 'Monthly',
            nextPayday: new Date(2026, 8, 25),
            monthlyIncome: 2000,
            perPeriodIncome: 2000,
            currentBalance: 60, // £2/day for 30 days — tight
            rent: { amount: 55, dueDay: 10, frequency: 'monthly' },
        }));
        expect(preview.zeroStart).not.toBeNull();
        // The optimistic crossing must never be EARLIER than the pessimistic one.
        if (preview.zeroEnd) {
            expect(preview.zeroEnd.getTime()).toBeGreaterThanOrEqual(preview.zeroStart!.getTime());
        }
        // Tracks differ because payday income is expected-only.
        expect(preview.guaranteedSeries).not.toBeNull();
    });

    it('rent crunch fires when rent eats ≥80% of the balance before the lump', () => {
        const preview = buildOnboardingPreview(base({
            incomeSources: ['student_loan'],
            lumpCadence: 'termly',
            nextLumpDate: new Date(2026, 8, 25),
            currentBalance: 840,
            rent: { amount: 720, dueDay: 12, frequency: 'monthly' },
        }));
        expect(preview.rentCrunch).not.toBeNull();
        expect(preview.rentCrunch!.amount).toBe(720);
    });

    it('overdraft is a cushion, never balance: series starts at the raw balance', () => {
        const preview = buildOnboardingPreview(base({
            currentBalance: 100,
            overdraftLimit: 500,
            incomeSources: ['job'],
            payFrequency: 'Monthly',
            nextPayday: new Date(2026, 8, 25),
            monthlyIncome: 900,
            perPeriodIncome: 900,
        }));
        expect(preview.expectedSeries[0]).toBeLessThanOrEqual(100);
        expect(preview.overdraftNote).toEqual({ limit: 500, extraDays: expect.any(Number) });
        expect(preview.overdraftNote!.extraDays).toBeGreaterThan(0);
    });

    it('termly rent lands once, not monthly-cycled', () => {
        const a = buildOnboardingPreview(base({
            incomeSources: ['student_loan'],
            lumpCadence: 'termly',
            nextLumpDate: new Date(2026, 9, 30), // ~65 days out
            rent: { amount: 400, dueDay: 12, frequency: 'termly' },
            currentBalance: 2000,
        }));
        // One termly rent hit of 400 before the target — never 2×400.
        expect(a.committedBeforeTarget).toBe(400);
    });
});

describe('onboardingSteps', () => {
    const steps = buildOnboardingSteps({ incomeSources: [], hasSession: false });

    it('signup is the last pre-auth step, directly before the wall', () => {
        expect(indexOfStepId(steps, 'signup')).toBe(firstPostAuthIndex(steps) - 1);
    });

    it('every pre-auth step precedes every post-auth step', () => {
        const boundary = firstPostAuthIndex(steps);
        steps.forEach((s, i) => {
            expect(s.phase).toBe(i < boundary ? 'pre_auth' : 'post_auth');
        });
    });

    it('focus writes to primary_goal (renamed id keeps the persisted field)', () => {
        const focus = steps[indexOfStepId(steps, 'focus')];
        expect(focus.field).toBe('primary_goal');
    });

    it('back never crosses the wall once a session exists', () => {
        const identityIdx = indexOfStepId(steps, 'identity');
        expect(identityIdx).toBe(firstPostAuthIndex(steps)); // first (and only) step past the wall
        expect(canGoBack(steps, identityIdx, true)).toBe(false);
        expect(canGoBack(steps, 2, false)).toBe(true);
        expect(canGoBack(steps, 0, false)).toBe(false);
    });

    it('no post-wall statement step: identity is the only post-auth step (scan runs behind it, 2026-09-02)', () => {
        expect(indexOfStepId(steps, 'smart_import')).toBe(-1);
        expect(steps.filter((s) => s.phase === 'post_auth').map((s) => s.id)).toEqual(['identity']);
    });

    it('score_intro hooks right after language, before the first question', () => {
        expect(indexOfStepId(steps, 'score_intro')).toBe(indexOfStepId(steps, 'language') + 1);
        expect(indexOfStepId(steps, 'score_intro')).toBeLessThan(indexOfStepId(steps, 'focus'));
    });

    it('no step names a UK funding body (region-neutral contract)', () => {
        const text = JSON.stringify(steps).toLowerCase();
        for (const banned of ['slc', 'saas', 'bafög', 'student finance england', 'scotland']) {
            expect(text).not.toContain(banned);
        }
    });
});

// ---------------------------------------------------------------------------
// Savings-first headline (owner call 2026-09-02): the number must never be
// "empty the account by payday". The plan on income caps it; the surplus
// stays in the bank and is reported.
// ---------------------------------------------------------------------------
describe('savings-first safe-to-spend', () => {
    it('£2,000 in the bank and four days to payday is NOT £500 a day', () => {
        const preview = buildOnboardingPreview(base({
            incomeSources: ['job'],
            payFrequency: 'Monthly',
            nextPayday: new Date(2026, 7, 30), // 30 Aug → 4 days
            monthlyIncome: 2000,
            perPeriodIncome: 2000,
            currentBalance: 2000,
            rent: { amount: 650, dueDay: 2, frequency: 'monthly' }, // lands after payday
        }));
        expect(preview.days).toBe(4);
        expect(preview.basis).toBe('budget');
        // Roughly (needs + wants − rent) / 30: tens of pounds, not hundreds.
        expect(preview.amount).toBeGreaterThan(15);
        expect(preview.amount).toBeLessThan(80);
        expect(preview.budgetPerDay).toBeCloseTo(preview.amount, 5);
        // Almost everything stays in the bank on payday.
        expect(preview.keptAtTarget).toBeGreaterThan(1600);
        expect(preview.keptAtTarget).toBeCloseTo(2000 - preview.amount * 4, 5);
    });

    it('a thin balance still binds — the plan never hands out money that is not there', () => {
        const preview = buildOnboardingPreview(base({
            incomeSources: ['job'],
            payFrequency: 'Bi-Weekly',
            nextPayday: new Date(2026, 8, 5), // 10 days
            monthlyIncome: 1200,
            perPeriodIncome: 554,
            currentBalance: 160,
        }));
        expect(preview.basis).toBe('balance');
        expect(preview.amount).toBeCloseTo(16, 5);
        expect(preview.keptAtTarget).toBeCloseTo(0, 5);
    });

    it('no income known → no plan to cap with, the balance is all we have', () => {
        const preview = buildOnboardingPreview(base({ currentBalance: 900, monthlyIncome: 0 }));
        expect(preview.budgetPerDay).toBeNull();
        expect(preview.basis).toBe('balance');
    });

    it('the plan cap carries into the weekly framing for lump-funded students', () => {
        const preview = buildOnboardingPreview(base({
            incomeSources: ['student_loan'],
            lumpCadence: 'termly',
            nextLumpDate: new Date(2026, 8, 25),
            monthlyIncome: 1500,
            perPeriodIncome: 4500,
            currentBalance: 4000,
        }));
        expect(preview.unit).toBe('per_week');
        expect(preview.basis).toBe('budget');
        expect(preview.amount).toBeCloseTo((preview.budgetPerDay as number) * 7, 5);
    });
});
