/* eslint-disable import/first */
/**
 * Regression: Atlas/Gemini net-worth context payload — server currency,
 * FX withholding, and availability flags (mirrors text-chat behaviour).
 *
 * Mirrors the stub pattern in __tests__/proGatedAiErrors.test.ts so loading
 * gemini_v2 does not pull expo-secure-store via financialPersonality/supabase.
 */
jest.mock('../lib/functionAuth', () => ({
    invokeAuthedFunction: jest.fn(),
}));
jest.mock('../lib/financialPersonality', () => ({
    getAtlasPersonalityContext: jest.fn().mockResolvedValue(null),
}));
jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: jest.fn() }, from: jest.fn() },
}));
jest.mock('@supabase/supabase-js', () => ({
    FunctionsHttpError: class FunctionsHttpError extends Error {},
}));
// Real formatBalance (ISO minor units) — same approach as chatNetWorthContext.
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({
    openAuthSessionAsync: jest.fn(),
    maybeCompleteAuthSession: jest.fn(),
}));

import { buildAtlasNetWorthContextPayload } from '../lib/gemini_v2';

describe('buildAtlasNetWorthContextPayload', () => {
    it('denominates in the SERVER currency, not the profile code (EUR vs GBP)', () => {
        const payload = buildAtlasNetWorthContextPayload({
            currency_code: 'GBP',
            net_worth_minor: 123456,
            net_worth_liquid_minor: 200000,
            net_worth_debt_minor: 76544,
            net_worth_currency: 'EUR',
            net_worth_fx_converted: true,
        });

        expect(payload.available).toBe(true);
        expect(payload.currency).toBe('EUR');
        expect(payload.net_worth).toContain('1,234.56');
        expect(payload.net_worth).not.toContain('£');
    });

    it('scales by ISO minor units for 3dp currencies (OMR)', () => {
        const payload = buildAtlasNetWorthContextPayload({
            currency_code: 'OMR',
            net_worth_minor: 1_234_567,
            net_worth_liquid_minor: 1_234_567,
            net_worth_debt_minor: 0,
            net_worth_currency: 'OMR',
            net_worth_fx_converted: true,
        });

        expect(payload.net_worth).toContain('1,234.567');
        expect(payload.net_worth).not.toContain('12,345.67');
    });

    it('withholds the figure when fx_converted is explicitly false', () => {
        const payload = buildAtlasNetWorthContextPayload({
            currency_code: 'GBP',
            net_worth_minor: 150000,
            net_worth_liquid_minor: 150000,
            net_worth_debt_minor: 0,
            net_worth_currency: 'EUR',
            net_worth_fx_converted: false,
        });

        expect(payload.available).toBe(false);
        expect(payload.unavailable_reason).toBe('fx_unconverted');
        expect(payload.net_worth).toBeNull();
        expect(payload.liquid).toBeNull();
        expect(payload.debt).toBeNull();
        expect(payload.change_30d).toBeNull();
    });

    it('still reports normally when fx_converted is absent (legacy)', () => {
        const payload = buildAtlasNetWorthContextPayload({
            currency_code: 'GBP',
            net_worth_minor: 500000,
            net_worth_liquid_minor: 500000,
            net_worth_debt_minor: 0,
            net_worth_currency: 'GBP',
            net_worth_fx_converted: null,
        });

        expect(payload.available).toBe(true);
        expect(payload.net_worth).toContain('5,000.00');
        expect(payload.unavailable_reason).toBeNull();
    });

    it('marks unavailable when amounts are absent (zero-account withhold path)', () => {
        const payload = buildAtlasNetWorthContextPayload({
            currency_code: 'GBP',
            net_worth_minor: null,
            net_worth_currency: 'GBP',
            net_worth_fx_converted: true,
        });

        expect(payload.available).toBe(false);
        expect(payload.unavailable_reason).toBe('not_available');
        expect(payload.net_worth).toBeNull();
    });
});
