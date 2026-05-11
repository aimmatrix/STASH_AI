// Tests for the credit-card helpers exported by `lib/banking/trueLayer.ts`.
// `isCreditCard(account)` is true iff `account_type === 'CREDIT_CARD'`.
// `creditUtilization(balanceMinor, limitMinor)` returns
// `{ ratio, percent, barColor }`. The ratio is clamped to [0, 1], the
// percent is `round(ratio * 100)`, and the bar colour steps through
// emerald → amber → rose as usage approaches the limit.
//
// balance_minor for credit cards is DEBT (positive = owed), so the ratio
// is the fraction of the limit currently used.

// trueLayer.ts pulls in expo-linking + expo-web-browser at module-load,
// which need shims in the jest environment.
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

import { creditUtilization, isCreditCard } from '../lib/banking/trueLayer';

describe('isCreditCard', () => {
    it('returns true for CREDIT_CARD account_type', () => {
        expect(isCreditCard({ account_type: 'CREDIT_CARD' })).toBe(true);
    });

    it('returns false for current/savings accounts', () => {
        expect(isCreditCard({ account_type: 'TRANSACTION' })).toBe(false);
        expect(isCreditCard({ account_type: 'SAVINGS' })).toBe(false);
        expect(isCreditCard({ account_type: 'CURRENT' })).toBe(false);
    });

    it('returns false when account_type is null', () => {
        expect(isCreditCard({ account_type: null })).toBe(false);
    });
});

describe('creditUtilization', () => {
    it('returns a 30% ratio and emerald colour at low usage', () => {
        const r = creditUtilization(30000, 100000);
        expect(r.ratio).toBeCloseTo(0.3, 5);
        expect(r.percent).toBe(30);
        expect(r.barColor).toBe('#10B981');
    });

    it('returns emerald at zero usage', () => {
        const r = creditUtilization(0, 100000);
        expect(r.ratio).toBe(0);
        expect(r.percent).toBe(0);
        expect(r.barColor).toBe('#10B981');
    });

    it('returns amber once usage crosses 70%', () => {
        const r = creditUtilization(70000, 100000);
        expect(r.percent).toBe(70);
        expect(r.barColor).toBe('#F59E0B');
    });

    it('returns rose once usage crosses 90%', () => {
        const r = creditUtilization(95000, 100000);
        expect(r.percent).toBe(95);
        expect(r.barColor).toBe('#EF4444');
    });

    it('clamps an over-limit balance to ratio 1', () => {
        const r = creditUtilization(150000, 100000);
        expect(r.ratio).toBe(1);
        expect(r.percent).toBe(100);
        expect(r.barColor).toBe('#EF4444');
    });

    it('returns zero / emerald when limit is null (no limit set)', () => {
        const r = creditUtilization(5000, null);
        expect(r.ratio).toBe(0);
        expect(r.percent).toBe(0);
        expect(r.barColor).toBe('#10B981');
    });

    it('returns zero / emerald when limit is 0', () => {
        const r = creditUtilization(5000, 0);
        expect(r.ratio).toBe(0);
        expect(r.percent).toBe(0);
    });

    it('treats a null balance as 0', () => {
        const r = creditUtilization(null, 100000);
        expect(r.ratio).toBe(0);
        expect(r.percent).toBe(0);
    });
});
