/**
 * __tests__/statementResponse.test.ts
 *
 * The Money Scan processes an analyze-bank-statement response through ONE pure
 * function (lib/statementResponse.processStatementResponse), so that the same
 * statement can never read as a different budget or score: not on a second run
 * of the processing, and not when the result is brought back from the device
 * after the user left the screen ("it gave me a completely different budget").
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadLastScan, saveLastScan } from '../lib/statementScanStore';
import { monthsCoveredFromAnalysis, auditFromAnalysis } from '../lib/statementAnalysis';
import {
    processStatementResponse,
    readRowsSource,
    readServerCoverage,
    type StatementProfile,
} from '../lib/statementResponse';

const NOW = new Date('2026-10-05T12:00:00Z');
const PROFILE: StatementProfile = { monthly_income: 2400, income_sources: ['salary'], living_situation: 'Renting' };
const CTX = { profile: PROFILE, currencyCode: 'GBP', currencySymbol: '£', now: NOW };

function response(extra: Record<string, unknown> = {}, top: Record<string, unknown> = {}) {
    return {
        analysis: {
            subscriptions: [
                { name: 'Netflix', amount: 10.99, frequency: 'monthly', last_transaction_date: '2026-09-20' },
                { name: 'Gym', amount: 360, frequency: 'yearly', provisional: true },
            ],
            suggested_budget: {
                needs: { total: 1200, categories: { Housing: 900, Food: 300 } },
                wants: { total: 500, categories: { Entertainment: 200, Shopping: 300 } },
                savings: { total: 300, categories: { Savings: 300 } },
            },
            observed_spending: [
                { category: 'Housing', monthly_average: 900 },
                { category: 'Food', monthly_average: 340 },
                { category: 'Entertainment', monthly_average: 180 },
                { category: 'Shopping', monthly_average: 260 },
            ],
            itemized_transactions: [],
            insights: ['You spend most on housing.'],
            warnings: [],
            monthly_income_estimate: 2300,
            months_covered: 2.5,
            transaction_count: 214,
            ...extra,
        },
        ...top,
    };
}

describe('processStatementResponse is pure', () => {
    it('gives a deep-equal view for the same input, twice', () => {
        const data = response();
        expect(processStatementResponse(data, CTX)).toEqual(processStatementResponse(data, CTX));
    });

    it('does not mutate the payload it reads', () => {
        const data = response();
        const before = JSON.stringify(data);
        processStatementResponse(data, CTX);
        expect(JSON.stringify(data)).toBe(before);
    });

    it('builds a budget and a score from the payload', () => {
        const view = processStatementResponse(response(), CTX);
        expect(view.budget).not.toBeNull();
        expect(view.score).not.toBeNull();
        expect(view.subs.map((s) => s.name)).toEqual(['Netflix', 'Gym']);
        // The unconfirmed match is opt-in.
        expect(view.subs.find((s) => s.name === 'Gym')?.keep).toBe(false);
        expect(view.scoreEvidence).toEqual({ monthsCovered: 2.5, transactionCount: 214, accountCount: null });
    });

    it('the profile income, not the AI estimate, drives the score when it is set', () => {
        const own = processStatementResponse(response(), CTX);
        const noProfile = processStatementResponse(response(), { ...CTX, profile: null });
        expect(own.monthlyIncomeEstimate).toBe(2400);
        expect(noProfile.monthlyIncomeEstimate).toBe(2300);
    });
});

describe('a result restored from the device reads exactly as the fresh one did', () => {
    beforeEach(async () => { await AsyncStorage.clear(); });

    it('fresh vs restored payload: deep-equal view (budget, score, bills, everything)', async () => {
        const data = response(
            {
                itemized_transactions: Array.from({ length: 6 }, (_, i) => ({
                    date: `2026-09-0${i + 1}`, merchant: `Shop ${i}`, amount: 10 + i, type: 'expense', category: 'Food',
                })),
                coverage: { from: '2026-06-03', to: '2026-08-30', days: 89, months: 2.9, transaction_count: 214 },
                rows_source: 'parsed',
            },
            { reconciliation: { ok: true, net: -100, expectedNet: -100, delta: 0, deltaPct: 0 }, cached: false },
        );
        const fresh = processStatementResponse(data, CTX);

        expect(await saveLastScan('u1', { data, profile: PROFILE, currencyCode: 'GBP', seen: true }, NOW)).toBe(true);
        const saved = await loadLastScan('u1', NOW);
        expect(saved).not.toBeNull();
        const restored = processStatementResponse(saved!.data, {
            profile: saved!.profile,
            currencyCode: saved!.currencyCode,
            currencySymbol: '£',
            now: NOW,
        });

        expect(restored).toEqual(fresh);
        expect(restored.budget).toEqual(fresh.budget);
        expect(restored.score?.score).toBe(fresh.score?.score);
    });

    it('the saved profile snapshot is what keeps the budget stable when the live profile has since changed', async () => {
        const data = response();
        const fresh = processStatementResponse(data, CTX);
        await saveLastScan('u1', { data, profile: PROFILE, currencyCode: 'GBP', seen: true }, NOW);
        const saved = (await loadLastScan('u1', NOW))!;

        const afterRaise = processStatementResponse(saved.data, {
            profile: { ...PROFILE, monthly_income: 5000 },
            currencyCode: 'GBP',
            currencySymbol: '£',
            now: NOW,
        });
        const withSnapshot = processStatementResponse(saved.data, {
            profile: saved.profile,
            currencyCode: 'GBP',
            currencySymbol: '£',
            now: NOW,
        });
        expect(withSnapshot.budget).toEqual(fresh.budget);
        expect(afterRaise.budget).not.toEqual(fresh.budget);
    });
});

describe('the additive server fields', () => {
    it('an older server (no coverage, no rows_source) reads as absent, and nothing else changes', () => {
        const view = processStatementResponse(response(), CTX);
        expect(view.serverCoverage).toBeNull();
        expect(view.rowsSource).toBeNull();
    });

    it('reads coverage and rows_source', () => {
        const view = processStatementResponse(
            response({
                coverage: { from: '2026-06-03', to: '2026-08-30', days: 89, months: 2.93, transaction_count: 214 },
                rows_source: 'extracted',
            }),
            CTX,
        );
        expect(view.serverCoverage).toEqual({
            from: '2026-06-03', to: '2026-08-30', days: 89, months: 2.93, transactionCount: 214,
        });
        expect(view.rowsSource).toBe('extracted');
    });

    it('treats null dates and junk as absent rather than guessing', () => {
        expect(readServerCoverage({ from: null, to: 'soon', days: null, months: 1, transaction_count: 'x' }))
            .toEqual({ from: null, to: null, days: null, months: 1, transactionCount: null });
        expect(readServerCoverage(undefined)).toBeNull();
        expect(readServerCoverage('nope')).toBeNull();
        expect(readRowsSource('none')).toBe('none');
        expect(readRowsSource('guess')).toBeNull();
    });

    it("rows_source 'none' is carried through (the figures are an estimate)", () => {
        expect(processStatementResponse(response({ rows_source: 'none' }), CTX).rowsSource).toBe('none');
    });
});

describe('months covered keeps fractions, with a floor of 1', () => {
    it.each([
        [1.97, 1.97],
        [2.5, 2.5],
        [1.4, 1.4],
        [0.5, 1],
        [0, 1],
        [undefined, 1],
        [null, 1],
        ['abc', 1],
        [Infinity, 1],
    ])('months_covered %p -> %p', (input, expected) => {
        expect(monthsCoveredFromAnalysis({ months_covered: input as any })).toBe(expected);
        expect(auditFromAnalysis(
            { months_covered: input as any, observed_spending: [{ category: 'Food', monthly_average: 100 }] },
            { currencySymbol: '£' },
        ).monthsCovered).toBe(expected);
    });

    it('missing analysis reads as 1', () => {
        expect(monthsCoveredFromAnalysis(null)).toBe(1);
        expect(monthsCoveredFromAnalysis(undefined)).toBe(1);
    });
});
