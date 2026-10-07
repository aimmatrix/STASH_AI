/**
 * __tests__/planSpend.test.ts
 *
 * The onboarding spend step's pure rules: what a valid spend is, which scanned
 * rows the student reviews, how reviewed/typed rows become spends, and the
 * reveal's "You spent £X today / since yesterday" summary.
 */

import {
    MAX_PLAN_SPENDS,
    defaultIncluded,
    isValidPlanSpend,
    mergeSpends,
    scannedToSpends,
    spendRowsForReview,
    spendSummary,
    spendsTotal,
    typedSpend,
} from '../lib/plan/planSpend';
import type { PlanSpend } from '../components/onboarding/plan/types';
import type { ScannedTransaction } from '../lib/scanParsing';

const TODAY = '2026-09-23';
const YESTERDAY = '2026-09-22';

const spend = (over: Partial<PlanSpend> = {}): PlanSpend => ({
    id: 'local:aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
    merchant: 'Tesco',
    amount: 4.5,
    category: 'Food',
    dateISO: TODAY,
    source: 'scan',
    ...over,
});

const scanned = (over: Partial<ScannedTransaction> = {}): ScannedTransaction => ({
    id: 'scan-0',
    merchant: 'Pret',
    amount: 3.2,
    direction: 'expense',
    dateISO: TODAY,
    category: 'Food',
    confidence: 0.9,
    duplicate: false,
    duplicateReason: null,
    similarTo: null,
    isSubscription: false,
    suggestedCycle: null,
    ...over,
});

describe('isValidPlanSpend', () => {
    it('accepts a well-formed scanned or typed spend', () => {
        expect(isValidPlanSpend(spend())).toBe(true);
        expect(isValidPlanSpend(spend({ source: 'typed', merchant: 'Food & groceries' }), TODAY)).toBe(true);
        expect(isValidPlanSpend(spend({ amount: 10_000_000 }))).toBe(true);
        expect(isValidPlanSpend(spend({ merchant: 'x'.repeat(120) }))).toBe(true);
        expect(isValidPlanSpend(spend({ merchant: '  Pret  ' }))).toBe(true);
    });

    it.each([
        ['null', null],
        ['a string', 'local:1'],
        ['an array', []],
        ['a non-local id', spend({ id: 'scan-0' })],
        ['a bare prefix id', spend({ id: 'local:' })],
        ['an over-long id', spend({ id: `local:${'a'.repeat(80)}` })],
        ['a blank merchant', spend({ merchant: '   ' })],
        ['an over-long merchant', spend({ merchant: 'x'.repeat(121) })],
        ['a Starting Balance merchant', spend({ merchant: 'Starting Balance' })],
        ['a starting balance merchant in any case', spend({ merchant: ' starting BALANCE ' })],
        ['a zero amount', spend({ amount: 0 })],
        ['a negative amount', spend({ amount: -1 })],
        ['a non-finite amount', spend({ amount: Number.POSITIVE_INFINITY })],
        ['an amount over the ceiling', spend({ amount: 10_000_000.01 })],
        ['a string amount', { ...spend(), amount: '4.50' }],
        ['an Initial Setup category', spend({ category: 'Initial Setup' })],
        ['an unknown category', spend({ category: 'Groceries' })],
        ['an impossible date', spend({ dateISO: '2026-02-31' })],
        ['a timestamp date', spend({ dateISO: '2026-09-23T10:00:00Z' })],
        ['an unknown source', { ...spend(), source: 'bank' }],
    ])('rejects %s', (_label, value) => {
        expect(isValidPlanSpend(value)).toBe(false);
    });

    it('rejects a future date only when today is given', () => {
        const tomorrow = spend({ dateISO: '2026-09-24' });
        expect(isValidPlanSpend(tomorrow)).toBe(true);
        expect(isValidPlanSpend(tomorrow, TODAY)).toBe(false);
        expect(isValidPlanSpend(spend({ dateISO: '2026-09-20' }), TODAY)).toBe(true);
    });
});

describe('spendRowsForReview', () => {
    it("keeps only yesterday's and today's expenses", () => {
        const rows = [
            scanned({ id: 'a' }),
            scanned({ id: 'b', dateISO: YESTERDAY }),
            scanned({ id: 'c', dateISO: '2026-09-21' }),
            scanned({ id: 'd', direction: 'income' }),
            scanned({ id: 'e', dateISO: '2026-09-24' }),
        ];
        expect(spendRowsForReview(rows, TODAY).map(r => r.id)).toEqual(['a', 'b']);
    });

    it('crosses a month boundary', () => {
        expect(spendRowsForReview([scanned({ dateISO: '2026-09-30' })], '2026-10-01')).toHaveLength(1);
    });
});

test('defaultIncluded leaves repeats unticked', () => {
    expect(defaultIncluded(scanned())).toBe(true);
    expect(defaultIncluded(scanned({ duplicate: true, duplicateReason: 'history' }))).toBe(false);
});

describe('scannedToSpends', () => {
    it('turns ticked rows into scan spends with fresh local ids', () => {
        const rows = [
            scanned({ id: 'a', merchant: '  Pret A Manger  ' }),
            scanned({ id: 'b', merchant: 'Uber', category: 'Transport', dateISO: YESTERDAY, amount: 7.891 }),
            scanned({ id: 'c', merchant: 'Skipped' }),
        ];
        const out = scannedToSpends(rows, new Set(['a', 'b']), TODAY);
        expect(out).toHaveLength(2);
        expect(out[0]).toMatchObject({ merchant: 'Pret A Manger', amount: 3.2, category: 'Food', dateISO: TODAY, source: 'scan' });
        expect(out[1]).toMatchObject({ merchant: 'Uber', amount: 7.89, category: 'Transport', dateISO: YESTERDAY });
        for (const s of out) {
            expect(s.id).toMatch(/^local:/);
            expect(isValidPlanSpend(s, TODAY)).toBe(true);
        }
        expect(out[0].id).not.toBe(out[1].id);
    });

    it("files a category outside the scanner's list under Other and clamps the merchant", () => {
        const [s] = scannedToSpends([scanned({ category: 'Groceries', merchant: 'y'.repeat(200) })], new Set(['scan-0']), TODAY);
        expect(s.category).toBe('Other');
        expect(s.merchant).toHaveLength(120);
    });

    it('drops invalid rows instead of failing', () => {
        const rows = [
            scanned({ id: 'a', merchant: 'Starting Balance' }),
            scanned({ id: 'b', merchant: '   ' }),
            scanned({ id: 'c', dateISO: '2026-09-24' }),
            scanned({ id: 'd' }),
        ];
        expect(scannedToSpends(rows, new Set(['a', 'b', 'c', 'd']), TODAY)).toHaveLength(1);
    });

    it('caps at 60 rows', () => {
        const rows = Array.from({ length: 70 }, (_, i) => scanned({ id: `r${i}` }));
        const out = scannedToSpends(rows, new Set(rows.map(r => r.id)), TODAY);
        expect(out).toHaveLength(MAX_PLAN_SPENDS);
    });
});

test('typedSpend stores the English chip label, today and a local id', () => {
    const s = typedSpend({ amount: 4.5, category: 'Food', label: 'Food & groceries', today: TODAY });
    expect(s).toMatchObject({ merchant: 'Food & groceries', amount: 4.5, category: 'Food', dateISO: TODAY, source: 'typed' });
    expect(s.id).toMatch(/^local:/);
    expect(isValidPlanSpend(s, TODAY)).toBe(true);
    expect(typedSpend({ amount: 4.5, category: 'Food', label: 'Food & groceries', today: TODAY }).id).not.toBe(s.id);
});

test('spendsTotal adds in pennies', () => {
    expect(spendsTotal([])).toBe(0);
    expect(spendsTotal([spend({ amount: 0.1 }), spend({ amount: 0.2 })])).toBe(0.3);
    expect(spendsTotal([spend({ amount: 4.5 }), spend({ amount: 12.35 })])).toBe(16.85);
});

describe('spendSummary', () => {
    it("says 'today' when every counted spend is today's", () => {
        expect(spendSummary([spend({ amount: 4.5 }), spend({ amount: 2 })], TODAY)).toEqual({ total: 6.5, label: 'today' });
    });

    it("says 'since_yesterday' when any counted spend was yesterday", () => {
        expect(spendSummary([spend({ amount: 4.5 }), spend({ amount: 3, dateISO: YESTERDAY })], TODAY))
            .toEqual({ total: 7.5, label: 'since_yesterday' });
    });

    it('ignores older rows and is null when there is nothing to say', () => {
        expect(spendSummary([], TODAY)).toBeNull();
        expect(spendSummary([spend({ dateISO: '2026-09-20' })], TODAY)).toBeNull();
        expect(spendSummary([spend({ dateISO: '2026-09-20', amount: 9 }), spend({ amount: 1 })], TODAY))
            .toEqual({ total: 1, label: 'today' });
    });
});

describe('mergeSpends', () => {
    const typed = spend({ id: 'local:t1', source: 'typed', merchant: 'Food & groceries' });
    const oldScan = spend({ id: 'local:s1' });
    const newScan = spend({ id: 'local:s2', merchant: 'Pret' });

    it('replace_scanned drops the previous scan but keeps typed rows', () => {
        expect(mergeSpends([typed, oldScan], [newScan], 'replace_scanned').map(s => s.id)).toEqual(['local:t1', 'local:s2']);
    });

    it('append keeps everything, once per id', () => {
        const extra = spend({ id: 'local:t2', source: 'typed' });
        expect(mergeSpends([typed, oldScan], [extra, typed], 'append').map(s => s.id))
            .toEqual(['local:t1', 'local:s1', 'local:t2']);
    });

    it('never grows past 60', () => {
        const existing = Array.from({ length: 59 }, (_, i) => spend({ id: `local:e${i}`, source: 'typed' }));
        const incoming = [spend({ id: 'local:n1' }), spend({ id: 'local:n2' })];
        const out = mergeSpends(existing, incoming, 'append');
        expect(out).toHaveLength(MAX_PLAN_SPENDS);
        expect(out[MAX_PLAN_SPENDS - 1].id).toBe('local:n1');
    });
});
