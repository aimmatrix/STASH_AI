// __tests__/scanParsing.test.ts
//
// Pure-logic tests for the screenshot transaction scanner. lib/scanParsing has
// no RN/expo imports, so no native-module mocking is needed.

import {
    duplicateFetchSinceISO,
    flagDuplicates,
    looksLikeSubscription,
    normalizeMerchant,
    parseScanResult,
    totalOutgoing,
    type RecentTransactionLike,
} from '../lib/scanParsing';

const TODAY = '2026-06-10';

describe('parseScanResult', () => {
    it('parses a well-formed {"transactions":[...]} payload', () => {
        const raw = JSON.stringify({
            transactions: [
                { merchant: 'Tesco', amount: 12.5, currency: 'GBP', date: '2026-06-09', direction: 'expense', category: 'Food', confidence: 0.95 },
                { merchant: 'Payroll Ltd', amount: 2100, currency: 'GBP', date: '2026-06-08', direction: 'income', category: 'Other', confidence: 0.9 },
            ],
        });
        const rows = parseScanResult(raw, TODAY);
        expect(rows).toHaveLength(2);
        expect(rows[0]).toMatchObject({ merchant: 'Tesco', amount: 12.5, direction: 'expense', dateISO: '2026-06-09', category: 'Food', duplicate: false });
        expect(rows[1]).toMatchObject({ merchant: 'Payroll Ltd', amount: 2100, direction: 'income' });
    });

    it('tolerates markdown fences and a bare array', () => {
        const raw = '```json\n[{"merchant":"Uber","amount":8.4,"date":"2026-06-10","direction":"expense","category":"Transport","confidence":1}]\n```';
        const rows = parseScanResult(raw, TODAY);
        expect(rows).toHaveLength(1);
        expect(rows[0].merchant).toBe('Uber');
    });

    it('salvages JSON when prose leaks around it', () => {
        const raw = 'Here you go: {"transactions":[{"merchant":"Boots","amount":4,"date":null,"direction":"expense","category":"Health","confidence":0.8}]} hope that helps';
        const rows = parseScanResult(raw, TODAY);
        expect(rows).toHaveLength(1);
        expect(rows[0].dateISO).toBe(TODAY); // null date → today
    });

    it('drops rows with invalid amounts or missing merchants', () => {
        const raw = JSON.stringify({
            transactions: [
                { merchant: 'Free thing', amount: 0, date: TODAY, direction: 'expense', category: 'Other' },
                { merchant: '', amount: 5, date: TODAY, direction: 'expense', category: 'Other' },
                { merchant: 'Way too big', amount: 99_999_999, date: TODAY, direction: 'expense', category: 'Other' },
                { merchant: 'Valid', amount: 5, date: TODAY, direction: 'expense', category: 'Other' },
            ],
        });
        const rows = parseScanResult(raw, TODAY);
        expect(rows).toHaveLength(1);
        expect(rows[0].merchant).toBe('Valid');
    });

    it('normalizes negative amounts, bad categories, and future/ancient dates', () => {
        const raw = JSON.stringify({
            transactions: [
                { merchant: 'Refundy', amount: -9.99, date: '2030-01-01', direction: 'expense', category: 'Crypto Gambling', confidence: 3 },
                { merchant: 'Old Shop', amount: 3, date: '2019-01-01', direction: 'expense', category: 'Food', confidence: -1 },
            ],
        });
        const rows = parseScanResult(raw, TODAY);
        expect(rows[0]).toMatchObject({ amount: 9.99, dateISO: TODAY, category: 'Other', confidence: 1 });
        expect(rows[1]).toMatchObject({ dateISO: TODAY, confidence: 0 });
    });

    it('flags exact in-batch repeats (overlapping screenshots) as duplicates', () => {
        const raw = JSON.stringify({
            transactions: [
                { merchant: 'Pret', amount: 4.5, date: TODAY, direction: 'expense', category: 'Food' },
                { merchant: 'Pret', amount: 4.5, date: TODAY, direction: 'expense', category: 'Food' },
            ],
        });
        const rows = parseScanResult(raw, TODAY);
        expect(rows).toHaveLength(2);
        expect(rows[0].duplicate).toBe(false);
        expect(rows[1]).toMatchObject({ duplicate: true, duplicateReason: 'batch' });
    });

    it('returns [] for garbage input', () => {
        expect(parseScanResult('', TODAY)).toEqual([]);
        expect(parseScanResult('total nonsense', TODAY)).toEqual([]);
        expect(parseScanResult('{"transactions": "nope"}', TODAY)).toEqual([]);
    });
});

describe('parseScanResult — subscription signal', () => {
    it("carries the model's isSubscription flag and cycle", () => {
        const raw = JSON.stringify({
            transactions: [
                { merchant: 'Netflix', amount: 9.99, date: TODAY, direction: 'expense', category: 'Entertainment', confidence: 1, isSubscription: true, cycle: 'monthly' },
            ],
        });
        const [row] = parseScanResult(raw, TODAY);
        expect(row.isSubscription).toBe(true);
        expect(row.suggestedCycle).toBe('monthly');
    });

    it('falls back to the Subscriptions category when the model omits the flag', () => {
        const raw = JSON.stringify({
            transactions: [
                { merchant: 'Some SaaS', amount: 5, date: TODAY, direction: 'expense', category: 'Subscriptions', confidence: 1 },
            ],
        });
        const [row] = parseScanResult(raw, TODAY);
        expect(row.isSubscription).toBe(true);
        expect(row.suggestedCycle).toBeNull();
    });

    it('falls back to a known-merchant keyword match when the model omits the flag', () => {
        const raw = JSON.stringify({
            transactions: [
                { merchant: 'PureGym Manchester', amount: 24.99, date: TODAY, direction: 'expense', category: 'Health', confidence: 1 },
            ],
        });
        expect(parseScanResult(raw, TODAY)[0].isSubscription).toBe(true);
    });

    it('respects an explicit model isSubscription:false even for keyword merchants', () => {
        const raw = JSON.stringify({
            transactions: [
                { merchant: 'Microsoft Store', amount: 9.99, date: TODAY, direction: 'expense', category: 'Shopping', isSubscription: false },
                { merchant: 'Random Shop', amount: 3, date: TODAY, direction: 'expense', category: 'Subscriptions', isSubscription: false },
            ],
        });
        const rows = parseScanResult(raw, TODAY);
        expect(rows[0].isSubscription).toBe(false);
        expect(rows[1].isSubscription).toBe(false);
    });

    it('leaves one-off purchases unflagged, and never flags income', () => {
        const raw = JSON.stringify({
            transactions: [
                { merchant: 'Tesco', amount: 12, date: TODAY, direction: 'expense', category: 'Food', confidence: 1 },
                { merchant: 'Netflix', amount: 9.99, date: TODAY, direction: 'income', category: 'Subscriptions', confidence: 1, isSubscription: true },
            ],
        });
        const rows = parseScanResult(raw, TODAY);
        expect(rows[0].isSubscription).toBe(false);
        expect(rows[1].isSubscription).toBe(false); // income can't be a subscription
    });

    it('ignores an invalid cycle value', () => {
        const raw = JSON.stringify({
            transactions: [
                { merchant: 'Spotify', amount: 11.99, date: TODAY, direction: 'expense', category: 'Subscriptions', isSubscription: true, cycle: 'fortnightly' },
            ],
        });
        expect(parseScanResult(raw, TODAY)[0].suggestedCycle).toBeNull();
    });
});

describe('looksLikeSubscription', () => {
    it('is true for a known recurring merchant', () => {
        expect(looksLikeSubscription('Spotify UK', 'Entertainment')).toBe(true);
        expect(looksLikeSubscription('O2 Mobile', 'Bills')).toBe(true);
        expect(looksLikeSubscription('Youtube Premium', 'Entertainment')).toBe(true);
    });
    it('is false for ambiguous or one-off merchants', () => {
        expect(looksLikeSubscription('Whatever', 'Food')).toBe(false);
        expect(looksLikeSubscription('Tesco', 'Food')).toBe(false);
        expect(looksLikeSubscription('Shell', 'Transport')).toBe(false);
        expect(looksLikeSubscription('Microsoft Store', 'Shopping')).toBe(false);
        expect(looksLikeSubscription('Sky TV', 'Bills')).toBe(false);
        expect(looksLikeSubscription('Youtube', 'Entertainment')).toBe(false);
    });
});

describe('flagDuplicates', () => {
    const scanned = parseScanResult(JSON.stringify({
        transactions: [
            { merchant: 'Tesco Stores 3492', amount: 12.5, date: '2026-06-09', direction: 'expense', category: 'Food' },
            { merchant: 'Netflix', amount: 9.99, date: '2026-06-09', direction: 'expense', category: 'Subscriptions' },
        ],
    }), TODAY);

    it('flags rows matching a recent transaction (amount + similar merchant + ±3 days)', () => {
        const recent: RecentTransactionLike[] = [
            { merchant: 'Tesco', amount: -12.5, created_at: '2026-06-09T18:30:00Z' },
        ];
        const flagged = flagDuplicates(scanned, recent);
        expect(flagged[0]).toMatchObject({ duplicate: true, duplicateReason: 'history' });
        expect(flagged[1].duplicate).toBe(false);
    });

    it('does not flag when the amount differs or the date is far away', () => {
        const recent: RecentTransactionLike[] = [
            { merchant: 'Tesco', amount: -11.5, created_at: '2026-06-09T18:30:00Z' },
            { merchant: 'Netflix', amount: -9.99, created_at: '2026-05-20T10:00:00Z' },
        ];
        const flagged = flagDuplicates(scanned, recent);
        expect(flagged[0].duplicate).toBe(false);
        expect(flagged[1].duplicate).toBe(false);
    });

    it('does not cross-match an income row against a logged expense (and vice versa)', () => {
        const refund = parseScanResult(JSON.stringify({
            transactions: [
                { merchant: 'Amazon', amount: 50, date: '2026-06-09', direction: 'income', category: 'Shopping' },
            ],
        }), TODAY);
        // Same merchant + amount + day, but the logged row is an expense.
        const recent: RecentTransactionLike[] = [
            { merchant: 'Amazon', amount: -50, type: 'expense', created_at: '2026-06-09T18:30:00Z' },
        ];
        expect(flagDuplicates(refund, recent)[0].duplicate).toBe(false);
        // Matching direction still flags.
        const recentIncome: RecentTransactionLike[] = [
            { merchant: 'Amazon', amount: 50, type: 'income', created_at: '2026-06-09T18:30:00Z' },
        ];
        expect(flagDuplicates(refund, recentIncome)[0]).toMatchObject({ duplicate: true, duplicateReason: 'history' });
    });

    it('rows with missing/other type match either direction (legacy behavior)', () => {
        const recent: RecentTransactionLike[] = [
            { merchant: 'Tesco', amount: -12.5, type: null, created_at: '2026-06-09T18:30:00Z' },
        ];
        expect(flagDuplicates(scanned, recent)[0].duplicate).toBe(true);
    });

    it('does not mutate the input rows', () => {
        const recent: RecentTransactionLike[] = [
            { merchant: 'Tesco', amount: -12.5, created_at: '2026-06-09T18:30:00Z' },
        ];
        flagDuplicates(scanned, recent);
        expect(scanned[0].duplicate).toBe(false);
    });
});

describe('duplicateFetchSinceISO', () => {
    it('starts at the earliest scanned date minus the duplicate window', () => {
        const since = duplicateFetchSinceISO([
            { dateISO: '2026-06-09' },
            { dateISO: '2026-05-20' },
            { dateISO: '2026-06-01' },
        ]);
        expect(since).toBe(new Date('2026-05-17T00:00:00.000Z').toISOString());
    });
});

describe('normalizeMerchant', () => {
    it('strips punctuation, case, and collapses whitespace', () => {
        expect(normalizeMerchant('  TESCO-Stores #3492 ')).toBe('tesco stores 3492');
        expect(normalizeMerchant("McDonald's")).toBe('mcdonald s');
    });
});

describe('totalOutgoing', () => {
    it('nets expenses against income, rounded to pennies', () => {
        expect(totalOutgoing([
            { amount: 10.1, direction: 'expense' },
            { amount: 0.2, direction: 'expense' },
            { amount: 5, direction: 'income' },
        ])).toBe(5.3);
    });
});
