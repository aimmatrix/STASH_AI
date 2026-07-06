// Tests for `formatBalance` in lib/banking/trueLayer.ts — converts a minor-unit
// balance into a formatted currency string. Must scale by the currency's own
// minor-unit factor (x100 for GBP/USD/etc., x1000 for OMR/baisa) rather than
// a hardcoded 100, and render OMR's 3 decimal places instead of 2.

// trueLayer.ts pulls in expo-linking + expo-web-browser at module-load,
// which need shims in the jest environment (see __tests__/creditCard.test.ts).
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({
    openAuthSessionAsync: jest.fn(),
    maybeCompleteAuthSession: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({
    supabase: {
        functions: { invoke: jest.fn() },
        from: jest.fn(() => ({
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockReturnThis(),
            single: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
        })),
        auth: { getUser: jest.fn() },
    },
}));

import { formatBalance } from '../lib/banking/trueLayer';
import { parseMajorToMinor } from '../lib/manualBankAccounts';

describe('formatBalance', () => {
    it('returns an em dash for null', () => {
        expect(formatBalance(null, 'GBP')).toBe('—');
    });

    it('scales GBP at x100 (2 decimal places)', () => {
        expect(formatBalance(150, 'GBP')).toBe('£1.50');
        expect(formatBalance(0, 'GBP')).toBe('£0.00');
    });

    it('scales OMR at x1000 (3 decimal places), not x100', () => {
        expect(formatBalance(1500, 'OMR')).toBe('OMR 1.500');
    });

    it('falls back to GBP scale when currency is falsy', () => {
        expect(formatBalance(150, '')).toBe('£1.50');
    });

    it('round-trips parse -> format for GBP', () => {
        const minor = parseMajorToMinor('42.50', 'GBP')!;
        expect(formatBalance(minor, 'GBP')).toBe('£42.50');
    });

    it('round-trips parse -> format for OMR without a 10x scale error', () => {
        const minor = parseMajorToMinor('42.500', 'OMR')!;
        expect(minor).toBe(42500);
        expect(formatBalance(minor, 'OMR')).toBe('OMR 42.500');
    });
});
