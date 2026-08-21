/**
 * __tests__/aiServiceBudget.test.ts
 *
 * Regression coverage for generateStashBudget's error handling
 * (lib/aiService.ts). The gemini-proxy `budget` action is Pro-gated
 * server-side (402 from requireProUser), so for free accounts — i.e. every
 * fresh onboarding user — the call is EXPECTED to fail and fall back to the
 * local 50/30/20 plan. That path must not log a console error (it spammed
 * the dev overlay with "[AI Service] Error generating budget" on every free
 * onboarding before this was classified).
 *
 *   - 402 from the proxy → fallback budget, NO console.error
 *   - other failures (e.g. 500) → fallback budget, console.error fires
 *   - happy path: proxy JSON is parsed through markdown fences
 */

jest.mock('../lib/functionAuth', () => ({
    invokeAuthedFunction: jest.fn(),
}));

import {
    generateStashBudget,
    StashBudgetRequest,
    validateAndNormalizeBudgetResponse,
} from '../lib/aiService';
import { invokeAuthedFunction } from '../lib/functionAuth';

const invokeMock = invokeAuthedFunction as jest.Mock;

const profile: StashBudgetRequest = {
    age: 28,
    occupation: '',
    income: 2000,
    living_situation: 'renting',
    currency_symbol: '£',
    primary_goal: 'save',
    dependents: false,
};

/** FunctionsHttpError-like shape: `context` is the raw Response. */
function httpError(status: number, body?: unknown) {
    return {
        message: 'Edge Function returned a non-2xx status code',
        context: {
            status,
            clone: () => ({ json: () => Promise.resolve(body) }),
        },
    };
}

describe('generateStashBudget', () => {
    let errorSpy: jest.SpyInstance;
    let logSpy: jest.SpyInstance;

    beforeEach(() => {
        invokeMock.mockReset();
        errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        errorSpy.mockRestore();
        logSpy.mockRestore();
    });

    it('falls back quietly on 402 (free account, Pro-gated action) without console.error', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(402, { error: 'Pro subscription required' }) });

        const budget = await generateStashBudget(profile);

        // 50/30/20 fallback of £2000 income
        expect(budget.needs.amount).toBe(1000);
        expect(budget.wants.amount).toBe(600);
        expect(budget.savings.amount).toBe(400);
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('falls back AND logs console.error on non-402 failures', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(500, { error: 'kaboom' }) });

        const budget = await generateStashBudget(profile);

        expect(budget.needs.amount).toBe(1000);
        expect(errorSpy).toHaveBeenCalled();
    });

    it('parses a successful proxy response and canonicalizes categories', async () => {
        const aiBudget = {
            needs: { amount: 900, percentage: 45, breakdown: [{ category: 'Rent', amount: 900 }] },
            wants: { amount: 700, percentage: 35, breakdown: [{ category: 'Food', amount: 700 }] },
            savings: { amount: 400, percentage: 20, breakdown: [{ category: 'Savings', amount: 400 }] },
            advice: 'Looking good.',
        };
        invokeMock.mockResolvedValue({
            data: { result: '```json\n' + JSON.stringify(aiBudget) + '\n```' },
            error: null,
        });

        const budget = await generateStashBudget(profile);

        expect(budget).toEqual({
            ...aiBudget,
            needs: {
                ...aiBudget.needs,
                breakdown: [{ category: 'Housing', amount: 900 }],
            },
        });
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('falls back deterministically when model arithmetic is invalid', async () => {
        const invalidBudget = {
            needs: { amount: 900, percentage: 45, breakdown: [{ category: 'Rent', amount: 100 }] },
            wants: { amount: 700, percentage: 35, breakdown: [{ category: 'Food', amount: 700 }] },
            savings: { amount: 400, percentage: 20, breakdown: [{ category: 'Savings', amount: 400 }] },
            advice: 'Trust the headline, not the lines.',
        };
        invokeMock.mockResolvedValue({ data: { result: JSON.stringify(invalidBudget) }, error: null });

        const budget = await generateStashBudget(profile);

        expect(budget.needs.amount).toBe(1000);
        expect(budget.wants.amount).toBe(600);
        expect(budget.savings.amount).toBe(400);
    });
});

describe('validateAndNormalizeBudgetResponse', () => {
    const valid = () => ({
        needs: {
            amount: 1000,
            percentage: 50,
            breakdown: [
                { category: 'Rent/Mortgage', amount: 800 },
                { category: 'Utilities', amount: 200 },
            ],
        },
        wants: {
            amount: 600,
            percentage: 30,
            breakdown: [
                { category: 'Dining Out', amount: 200 },
                { category: 'Groceries', amount: 100 },
                { category: 'Entertainment', amount: 300 },
            ],
        },
        savings: {
            amount: 400,
            percentage: 20,
            breakdown: [{ category: 'Emergency Fund', amount: 400 }],
        },
        advice: 'A balanced plan.',
    });

    it('folds free-form and duplicate labels into canonical categories', () => {
        const result = validateAndNormalizeBudgetResponse(valid(), profile);

        expect(result).not.toBeNull();
        expect(result?.needs.breakdown).toEqual([
            { category: 'Housing', amount: 800 },
            { category: 'Bills', amount: 200 },
        ]);
        expect(result?.wants.breakdown).toEqual([
            { category: 'Food', amount: 300 },
            { category: 'Entertainment', amount: 300 },
        ]);
        expect(result?.savings.breakdown).toEqual([{ category: 'Savings', amount: 400 }]);
    });

    it.each([
        ['numeric string', (v: any) => { v.needs.amount = '1000'; }],
        ['negative line', (v: any) => { v.needs.breakdown[0].amount = -1; }],
        ['non-finite line', (v: any) => { v.wants.breakdown[0].amount = Number.NaN; }],
        ['empty breakdown', (v: any) => { v.savings.breakdown = []; }],
        ['blank category', (v: any) => { v.needs.breakdown[0].category = '  '; }],
        ['inconsistent section total', (v: any) => { v.needs.amount = 900; }],
        ['inconsistent percentage', (v: any) => { v.wants.percentage = 10; }],
        ['over-allocated income', (v: any) => {
            v.wants.amount = 700;
            v.wants.percentage = 35;
            v.wants.breakdown[2].amount = 400;
        }],
        ['missing advice', (v: any) => { v.advice = ''; }],
    ])('rejects %s', (_label, mutate) => {
        const candidate = valid();
        mutate(candidate);
        expect(validateAndNormalizeBudgetResponse(candidate, profile)).toBeNull();
    });
});
