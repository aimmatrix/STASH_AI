import {
    isForeignCurrencyRow,
    monthlyAmountOf,
    monthlyTotalInDisplayCurrency,
} from '../lib/subscriptionMath';

describe('monthlyAmountOf', () => {
    it('normalizes each billing cycle to an average month', () => {
        expect(monthlyAmountOf({ amount: 10, cycle: 'weekly' })).toBeCloseTo(43.3);
        expect(monthlyAmountOf({ amount: 10, cycle: 'biweekly' })).toBeCloseTo(21.7);
        expect(monthlyAmountOf({ amount: 10, cycle: 'monthly' })).toBe(10);
        expect(monthlyAmountOf({ amount: 120, cycle: 'yearly' })).toBe(10);
    });

    it('treats unknown/missing cycles as monthly and bad amounts as 0', () => {
        expect(monthlyAmountOf({ amount: 10 })).toBe(10);
        expect(monthlyAmountOf({ amount: 10, cycle: null })).toBe(10);
        expect(monthlyAmountOf({ amount: null, cycle: 'monthly' })).toBe(0);
        expect(monthlyAmountOf({ amount: 'abc', cycle: 'monthly' })).toBe(0);
    });

    it('accepts numeric strings (Postgres numeric columns)', () => {
        expect(monthlyAmountOf({ amount: '120', cycle: 'yearly' })).toBe(10);
    });
});

describe('isForeignCurrencyRow', () => {
    it('flags rows priced in another currency, case-insensitively', () => {
        expect(isForeignCurrencyRow({ amount: 1, currency_code: 'NGN' }, 'GBP')).toBe(true);
        expect(isForeignCurrencyRow({ amount: 1, currency_code: 'gbp' }, 'GBP')).toBe(false);
        expect(isForeignCurrencyRow({ amount: 1, currency_code: null }, 'GBP')).toBe(false);
        expect(isForeignCurrencyRow({ amount: 1 }, 'GBP')).toBe(false);
    });
});

describe('monthlyTotalInDisplayCurrency', () => {
    it('sums cycle-normalized amounts and excludes foreign-currency rows', () => {
        const subs = [
            { amount: 10, cycle: 'monthly' },                          // 10
            { amount: 120, cycle: 'yearly' },                          // 10
            { amount: 10, cycle: 'weekly' },                           // 43.3
            { amount: 9900, cycle: 'monthly', currency_code: 'NGN' },  // excluded
        ];
        expect(monthlyTotalInDisplayCurrency(subs, 'GBP')).toBeCloseTo(63.3);
    });

    it('returns 0 for an empty list', () => {
        expect(monthlyTotalInDisplayCurrency([], 'GBP')).toBe(0);
    });
});
