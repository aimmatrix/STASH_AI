import {
    AGE_BANDS,
    DEFAULT_AGE_BAND,
    ONBOARDING_STEPS,
    TOTAL_ONBOARDING_STEPS,
} from '../lib/onboardingSteps';
import { scoreBand, scoreBandColor, scoreWord } from '../lib/scoreBands';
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

describe('onboarding v4 — auth-first step order', () => {
    it('runs fully authenticated: no signup gate step exists', () => {
        expect(ONBOARDING_STEPS.some((s) => s.type === 'signup_gate')).toBe(false);
    });

    it('keeps the approved order: prefilled → identity → financials → cards → scan finale', () => {
        expect(ONBOARDING_STEPS.map((s) => s.id)).toEqual([
            'welcome_name',
            'age',
            'primary_goal',
            'living_situation',
            'identity_finish',
            'income_details',
            'your_cards',
            'statement_scan',
        ]);
    });

    it('total step count derives from the array, never a hardcoded guess', () => {
        expect(TOTAL_ONBOARDING_STEPS).toBe(ONBOARDING_STEPS.length);
    });
});

describe('Spending Score — canonical band scale (U7 / Batch 2 Part 1)', () => {
    it('breaks at 80 / 65 / 45 — the one scale, replacing 75/50 and 80/60/40', () => {
        expect(scoreBand(100)).toBe('excellent');
        expect(scoreBand(80)).toBe('excellent');
        expect(scoreBand(79)).toBe('solid');
        expect(scoreBand(65)).toBe('solid');
        expect(scoreBand(64)).toBe('mixed');
        expect(scoreBand(45)).toBe('mixed');
        expect(scoreBand(44)).toBe('rebuild');
        expect(scoreBand(0)).toBe('rebuild');
    });

    it('maps each band to its word', () => {
        expect(scoreWord(84)).toBe('Excellent');
        expect(scoreWord(70)).toBe('Solid');
        // 62 sits in 45–64, so it is "Needs attention" — the Batch 2 mock
        // labels its 62 frame "Solid", which contradicts the canonical table
        // in the same document. The table wins.
        expect(scoreWord(62)).toBe('Needs attention');
        expect(scoreWord(52)).toBe('Needs attention');
        // "Under pressure" describes the money, not the person (was "At risk").
        expect(scoreWord(31)).toBe('Under pressure');
    });

    it('never renders red in onboarding, and only below 45 in-app', () => {
        expect(scoreBandColor('rebuild', false)).toBe('#f59e0b');
        expect(scoreBandColor('rebuild', true)).toBe('#ef4444');
        // Every other band is colour-identical on both surfaces.
        for (const band of ['excellent', 'solid', 'mixed'] as const) {
            expect(scoreBandColor(band, true)).toBe(scoreBandColor(band, false));
        }
    });

    it('agrees with the statement score band it is derived from', () => {
        // 62 used to render an amber ring (75/50), the word "Solid" (80/60/40)
        // and an internal band of "mixed" (80/65/45) — three scales, one
        // number. Now the word, the colour and the band all come from `band`.
        expect(scoreBand(62)).toBe('mixed');
        expect(scoreBandColor(scoreBand(62), false)).toBe('#fbbf24');
        expect(scoreBand(70)).toBe('solid');
        expect(scoreBandColor(scoreBand(70), false)).toBe('#10b981');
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
