import {
    AGE_BANDS,
    DEFAULT_AGE_BAND,
    STEPS_PRE,
    STEPS_POST,
    TOTAL_ONBOARDING_STEPS,
    SIGNUP_GATE_PROGRESS_PCT,
    scoreGrade,
} from '../lib/onboardingSteps';
import { ONBOARDING_BANKS, regionForOnboardingCurrency, getBanksForCurrency } from '../constants/onboardingBanks';
import { isProRequiredError } from '../lib/functionsErrorInfo';

describe('onboarding v3 — age bands (U2)', () => {
    it('preselects the 25–34 band', () => {
        expect(DEFAULT_AGE_BAND).toEqual({ label: '25–34', mid: 29 });
    });

    it('every band midpoint passes the profiles.age validity range (13–120)', () => {
        for (const band of AGE_BANDS) {
            expect(band.mid).toBeGreaterThanOrEqual(13);
            expect(band.mid).toBeLessThanOrEqual(120);
        }
    });

    it('has exactly 5 non-overlapping bands in ascending order', () => {
        expect(AGE_BANDS).toHaveLength(5);
        const mids = AGE_BANDS.map((b) => b.mid);
        expect(mids).toEqual([...mids].sort((a, b) => a - b));
    });
});

describe('onboarding v3 — signup gate progress (U4/U5)', () => {
    it('derives from the real step counts, never a hardcoded guess', () => {
        const expected = Math.round(Math.max(0.12, STEPS_PRE.length / TOTAL_ONBOARDING_STEPS) * 100);
        expect(SIGNUP_GATE_PROGRESS_PCT).toBe(expected);
        expect(TOTAL_ONBOARDING_STEPS).toBe(STEPS_PRE.length + STEPS_POST.length + 1);
    });

    it('is a sane percentage', () => {
        expect(SIGNUP_GATE_PROGRESS_PCT).toBeGreaterThan(0);
        expect(SIGNUP_GATE_PROGRESS_PCT).toBeLessThanOrEqual(100);
    });
});

describe('onboarding v3 — Spending Score grade (U7)', () => {
    it('maps score bands to the correct grade key', () => {
        expect(scoreGrade(100)).toBe('Excellent');
        expect(scoreGrade(80)).toBe('Excellent');
        expect(scoreGrade(79)).toBe('Solid');
        expect(scoreGrade(60)).toBe('Solid');
        expect(scoreGrade(59)).toBe('Needs attention');
        expect(scoreGrade(40)).toBe('Needs attention');
        expect(scoreGrade(39)).toBe('At risk');
        expect(scoreGrade(0)).toBe('At risk');
    });
});

describe('onboarding v3 — bank region selection (U6)', () => {
    it('maps known currencies to their region', () => {
        expect(regionForOnboardingCurrency('GBP')).toBe('GB');
        expect(regionForOnboardingCurrency('USD')).toBe('US');
        expect(regionForOnboardingCurrency('EUR')).toBe('EU');
    });

    it('falls back to GENERIC for an unlisted or missing currency', () => {
        expect(regionForOnboardingCurrency('JPY')).toBe('GENERIC');
        expect(regionForOnboardingCurrency(null)).toBe('GENERIC');
        expect(regionForOnboardingCurrency(undefined)).toBe('GENERIC');
    });

    it('every region list ends with a free-text "Other" fallback', () => {
        for (const list of Object.values(ONBOARDING_BANKS)) {
            expect(list[list.length - 1]).toBe('Other');
        }
    });

    it('getBanksForCurrency resolves the same list the region function would', () => {
        expect(getBanksForCurrency('GBP')).toBe(ONBOARDING_BANKS.GB);
        expect(getBanksForCurrency('USD')).toBe(ONBOARDING_BANKS.US);
        expect(getBanksForCurrency('EUR')).toBe(ONBOARDING_BANKS.EU);
        expect(getBanksForCurrency('XYZ')).toBe(ONBOARDING_BANKS.GENERIC);
    });
});

// V6 fallback (no in-simulator file injection available): pins the exact
// error-classification path statement_scan's analyse handler relies on to
// show the Pro-upsell state instead of an error alert. analyze-bank-statement
// (supabase/functions/analyze-bank-statement/index.ts:978) throws
// `FunctionHttpError(402, 'Pro subscription required', 'PRO_REQUIRED')` —
// uppercase code, unlike the lowercase 'pro_required' some other functions
// use — so this must be caught via the 402 status, not the code string.
describe('onboarding v3 — statement_scan 402/PRO_REQUIRED path (U7, V6 fallback)', () => {
    function fakeHttpErrorResponse(status: number, body?: unknown) {
        return { status, clone: () => ({ json: () => Promise.resolve(body) }) };
    }

    it('classifies the real analyze-bank-statement 402 shape as Pro-required', async () => {
        const rawError = { context: fakeHttpErrorResponse(402, { error: 'Pro subscription required', code: 'PRO_REQUIRED' }) };
        expect(await isProRequiredError(rawError)).toBe(true);
    });

    it('does not misclassify an unrelated server error as Pro-required', async () => {
        const rawError = { context: fakeHttpErrorResponse(500, { error: 'Atlas could not read this statement' }) };
        expect(await isProRequiredError(rawError)).toBe(false);
    });
});
