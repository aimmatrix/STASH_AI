// Statement-scan subscription detection — the rules that stop repeated
// discretionary spending (Deliveroo orders, Uber rides, supermarket shops)
// being reported as subscriptions, while keeping genuine fixed-price
// recurring charges.
//
// Trigger for this suite (2026-08-13): a user's onboarding statement scan
// listed "Deliveroo" as a subscription because they ordered takeaway several
// times in one month. The old rule accepted any two charges within 20% of
// each other with any gap between 5 and 40 days.

import {
    amountsAreStable,
    classifyRecurringMerchant,
    detectFrequency,
    gapsInDays,
    hasStableCadence,
    isDiscretionaryMerchant,
    shouldKeepAiSubscription,
    type ChargeRow,
} from '../supabase/functions/_shared/subscriptionDetection';

const d = (iso: string) => new Date(`${iso}T12:00:00`);
const rows = (entries: [string, number][]): ChargeRow[] =>
    entries.map(([iso, amount]) => ({ date: d(iso), amount }));

describe('isDiscretionaryMerchant', () => {
    it('flags order-based merchants', () => {
        expect(isDiscretionaryMerchant('deliveroo')).toBe(true);
        expect(isDiscretionaryMerchant('Uber Eats')).toBe(true);
        expect(isDiscretionaryMerchant('JUST EAT LONDON')).toBe(true);
        expect(isDiscretionaryMerchant('tesco stores')).toBe(true);
        expect(isDiscretionaryMerchant('uber trip')).toBe(true);
    });

    it('membership products are exempt', () => {
        expect(isDiscretionaryMerchant('Deliveroo Plus')).toBe(false);
        expect(isDiscretionaryMerchant('Uber One')).toBe(false);
        expect(isDiscretionaryMerchant('Amazon Prime')).toBe(false);
        expect(isDiscretionaryMerchant('Tesco Clubcard Plus')).toBe(false);
    });

    it('non-discretionary merchants are not flagged', () => {
        expect(isDiscretionaryMerchant('Netflix')).toBe(false);
        expect(isDiscretionaryMerchant('British Gas')).toBe(false);
    });
});

describe('hasStableCadence', () => {
    it('rejects the old any-gap-5-to-40 behaviour', () => {
        // Two takeaway orders 11 days apart — previously "regular".
        expect(hasStableCadence([d('2026-07-03'), d('2026-07-14')])).toBe(false);
        // 20 days apart — fits no billing cycle.
        expect(hasStableCadence([d('2026-07-01'), d('2026-07-21')])).toBe(false);
    });

    it('accepts clean cycles from two charges', () => {
        expect(hasStableCadence([d('2026-06-15'), d('2026-07-15')])).toBe(true); // monthly
        expect(hasStableCadence([d('2026-07-01'), d('2026-07-08')])).toBe(true); // weekly
        expect(hasStableCadence([d('2026-07-01'), d('2026-07-15')])).toBe(true); // biweekly
    });

    it('rejects irregular multi-charge patterns even when the median looks weekly', () => {
        // Takeaway habit: gaps of 4, 7 and 12 days.
        expect(hasStableCadence([
            d('2026-07-01'), d('2026-07-05'), d('2026-07-12'), d('2026-07-24'),
        ])).toBe(false);
    });

    it('accepts direct-debit drift on a monthly cycle', () => {
        // Gaps of 31, 28, 33 days — a monthly bill crossing month lengths.
        expect(hasStableCadence([
            d('2026-04-01'), d('2026-05-02'), d('2026-05-30'), d('2026-07-02'),
        ])).toBe(true);
    });

    it('needs at least two dates', () => {
        expect(hasStableCadence([])).toBe(false);
        expect(hasStableCadence([d('2026-07-01')])).toBe(false);
    });
});

describe('amountsAreStable', () => {
    it('tight tolerance rejects takeaway-order drift', () => {
        // £22.50 vs £24.99 — passed the old 20% rule.
        expect(amountsAreStable([22.5, 24.99], 0.1, 1)).toBe(false);
    });
    it('accepts identical prices and sign-insensitive input', () => {
        expect(amountsAreStable([-15.99, 15.99], 0.01, 0.5)).toBe(true);
    });
});

describe('classifyRecurringMerchant', () => {
    it('THE bug: several Deliveroo orders in a month are not a subscription', () => {
        const deliveroo = rows([
            ['2026-07-02', -18.4],
            ['2026-07-09', -24.1],
            ['2026-07-13', -21.75],
            ['2026-07-27', -19.9],
        ]);
        expect(classifyRecurringMerchant('deliveroo', deliveroo).isSubscription).toBe(false);
    });

    it('even same-priced Deliveroo orders at irregular gaps stay out', () => {
        const deliveroo = rows([
            ['2026-07-02', -19.99],
            ['2026-07-13', -19.99],
        ]);
        expect(classifyRecurringMerchant('deliveroo', deliveroo).isSubscription).toBe(false);
    });

    it('Deliveroo Plus (fixed price, monthly) IS a subscription', () => {
        const plus = rows([
            ['2026-06-07', -3.49],
            ['2026-07-07', -3.49],
        ]);
        const result = classifyRecurringMerchant('deliveroo plus', plus);
        expect(result.isSubscription).toBe(true);
        expect(result.frequency).toBe('monthly');
    });

    it('known brands count even from a single charge', () => {
        expect(classifyRecurringMerchant('netflix', rows([['2026-07-15', -15.99]])).isSubscription).toBe(true);
    });

    it('known brands tolerate usage drift (phone bills)', () => {
        const o2 = rows([
            ['2026-06-14', -32.5],
            ['2026-07-14', -35.8],
        ]);
        expect(classifyRecurringMerchant('o2', o2).isSubscription).toBe(true);
    });

    it('unknown merchant with fixed price on a monthly cycle is a subscription', () => {
        const saas = rows([
            ['2026-05-04', -9.0],
            ['2026-06-04', -9.0],
            ['2026-07-04', -9.0],
        ]);
        const result = classifyRecurringMerchant('somesaas ltd', saas);
        expect(result.isSubscription).toBe(true);
        expect(result.frequency).toBe('monthly');
    });

    it('unknown merchant with varying amounts is not', () => {
        const shop = rows([
            ['2026-06-04', -42.1],
            ['2026-07-04', -57.3],
        ]);
        expect(classifyRecurringMerchant('corner shop', shop).isSubscription).toBe(false);
    });

    it('weekly cleaner at a fixed price is a weekly subscription', () => {
        const cleaner = rows([
            ['2026-07-03', -25],
            ['2026-07-10', -25],
            ['2026-07-17', -25],
            ['2026-07-24', -25],
        ]);
        const result = classifyRecurringMerchant('sparkle cleaning', cleaner);
        expect(result.isSubscription).toBe(true);
        expect(result.frequency).toBe('weekly');
    });
});

describe('shouldKeepAiSubscription (post-Gemini backstop)', () => {
    it('drops a discretionary claim with no supporting rows (PDF-only run)', () => {
        expect(shouldKeepAiSubscription('Deliveroo', null)).toBe(false);
    });

    it('drops a discretionary claim whose rows are irregular orders', () => {
        const orders = rows([
            ['2026-07-02', -18.4],
            ['2026-07-09', -24.1],
            ['2026-07-13', -21.75],
        ]);
        expect(shouldKeepAiSubscription('Deliveroo', orders)).toBe(false);
    });

    it('keeps a discretionary-named claim whose rows show a membership signature', () => {
        const plus = rows([
            ['2026-06-07', -3.49],
            ['2026-07-07', -3.49],
        ]);
        expect(shouldKeepAiSubscription('Deliveroo', plus)).toBe(true);
    });

    it('never second-guesses non-discretionary claims', () => {
        expect(shouldKeepAiSubscription('Netflix', null)).toBe(true);
        expect(shouldKeepAiSubscription('British Gas', rows([['2026-07-01', -80]]))).toBe(true);
    });

    it('membership-token names bypass the discretionary gate entirely', () => {
        expect(shouldKeepAiSubscription('Uber One', null)).toBe(true);
        expect(shouldKeepAiSubscription('Amazon Prime', null)).toBe(true);
    });
});

describe('detectFrequency / gapsInDays (moved from the edge function)', () => {
    it('keeps the historical median-gap behaviour', () => {
        expect(detectFrequency([d('2026-06-15'), d('2026-07-15')])).toBe('monthly');
        expect(detectFrequency([d('2026-07-01'), d('2026-07-08'), d('2026-07-15')])).toBe('weekly');
        expect(detectFrequency([d('2025-07-01'), d('2026-07-01')])).toBe('yearly');
        expect(detectFrequency([d('2026-07-01')])).toBe('monthly');
    });

    it('computes gaps oldest-to-newest regardless of input order', () => {
        expect(gapsInDays([d('2026-07-15'), d('2026-07-01'), d('2026-07-08')])).toEqual([7, 7]);
    });
});
