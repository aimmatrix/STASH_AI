import {
    applySuggestion,
    budgetChange,
    draftsToLimits,
    formatDraftAmount,
    limitsToDrafts,
    parseDraft,
    sanitizeDraftInput,
    saveBudgetLimits,
    suggestionLines,
    type BudgetSaveClient,
} from '../lib/budgetDraft';

describe('budget draft fields', () => {
    test('keep a half-typed decimal and read it as the number so far', () => {
        expect(sanitizeDraftInput('£12.')).toBe('12.');
        expect(parseDraft('12.', 'GBP')).toEqual({ value: 12, invalid: false });
        expect(parseDraft('12,5', 'GBP')).toEqual({ value: 12.5, invalid: false });
        expect(parseDraft('12.50', 'GBP')).toEqual({ value: 12.5, invalid: false });
        expect(parseDraft('.5', 'GBP')).toEqual({ value: 0.5, invalid: false });
    });

    test('accept thousands separators but not a lone third decimal', () => {
        expect(parseDraft('1,250', 'GBP')).toEqual({ value: 1250, invalid: false });
        expect(parseDraft('1,234.56', 'GBP')).toEqual({ value: 1234.56, invalid: false });
        expect(parseDraft('1.234,56', 'GBP')).toEqual({ value: 1234.56, invalid: false });
        expect(parseDraft('1.234.567', 'GBP').invalid).toBe(true);
        expect(parseDraft('12.505', 'GBP').invalid).toBe(true);
    });

    test('blank and zero both mean no limit', () => {
        expect(parseDraft('', 'GBP')).toEqual({ value: 0, invalid: false });
        expect(parseDraft('   ', 'GBP')).toEqual({ value: 0, invalid: false });
        expect(parseDraft('0', 'GBP')).toEqual({ value: 0, invalid: false });
    });

    test('flag text that cannot be an amount instead of guessing', () => {
        expect(parseDraft('1.2.5', 'GBP').invalid).toBe(true);
        expect(parseDraft('.', 'GBP').invalid).toBe(true);
        expect(parseDraft('12.505', 'GBP').invalid).toBe(true);
        // A three-decimal currency allows the third digit.
        expect(parseDraft('12.505', 'OMR')).toEqual({ value: 12.505, invalid: false });
    });

    test('prefill shows whole amounts plainly and pence to two places', () => {
        expect(formatDraftAmount(200, 'GBP')).toBe('200');
        expect(formatDraftAmount(12.5, 'GBP')).toBe('12.50');
        expect(formatDraftAmount(0, 'GBP')).toBe('');
        expect(limitsToDrafts({ Food: 200 }, ['Food', 'Bills'], 'GBP')).toEqual({ Food: '200', Bills: '' });
    });

    test('collect invalid categories alongside the parsed limits', () => {
        expect(draftsToLimits({ Food: '250', Bills: '1..2', Other: '' }, 'GBP')).toEqual({
            limits: { Food: 250, Bills: 0, Other: 0 },
            invalid: ['Bills'],
        });
    });
});

describe('budgetChange', () => {
    test('a £200 → £250 category change moves both totals by £50', () => {
        const saved = { Food: 200, Housing: 900, Savings: 300 };
        const next = { Food: 250, Housing: 900, Savings: 300 };
        expect(budgetChange(saved, next)).toEqual({ changed: ['Food'], totalDelta: 50, spendableDelta: 50 });
    });

    test('a Savings change moves the total but not what there is to spend', () => {
        expect(budgetChange({ Savings: 300 }, { Savings: 250 })).toEqual({ changed: ['Savings'], totalDelta: -50, spendableDelta: 0 });
    });

    test('no change when values are equal', () => {
        expect(budgetChange({ Food: 200 }, { Food: 200, Bills: 0 }).changed).toEqual([]);
    });
});

describe('suggestions', () => {
    test('compare with the form as it is now, and apply only changed lines', () => {
        const current = { Food: 260, Bills: 50, Other: 0 };
        const suggested = { Food: 300, Bills: 50, Other: 20 };
        const lines = suggestionLines(current, suggested, ['Food', 'Bills', 'Other']);
        expect(lines).toEqual([
            { category: 'Food', from: 260, to: 300 },
            { category: 'Other', from: 0, to: 20 },
        ]);
        expect(applySuggestion({ Food: '260', Bills: '50', Other: '' }, lines, 'GBP')).toEqual({ Food: '300', Bills: '50', Other: '20' });
    });
});

describe('saveBudgetLimits', () => {
    function client(opts: { deleteError?: unknown; upsertError?: unknown } = {}) {
        const calls: string[] = [];
        const upsert = jest.fn(async () => { calls.push('upsert'); return { error: opts.upsertError ?? null }; });
        const inFn = jest.fn(async () => { calls.push('delete'); return { error: opts.deleteError ?? null }; });
        const api = {
            from: () => ({
                delete: () => ({ eq: () => ({ in: inFn }) }),
                upsert,
            }),
        } as unknown as BudgetSaveClient;
        return { api, upsert, inFn, calls };
    }

    test('prunes legacy rows first, upserts every row, then sets the spendable total', async () => {
        const c = client();
        const updateSpendableTotal = jest.fn(async () => true);
        const result = await saveBudgetLimits({
            client: c.api,
            userId: 'u1',
            limits: { Food: 250, Housing: 900, Savings: 300 },
            legacyCategoryNames: ['Rent/Mortgage'],
            updateSpendableTotal,
        });
        expect(result).toEqual({ status: 'saved' });
        expect(c.calls).toEqual(['delete', 'upsert']);
        expect(c.inFn).toHaveBeenCalledWith('category_name', ['Rent/Mortgage']);
        expect(c.upsert).toHaveBeenCalledWith([
            { user_id: 'u1', category_name: 'Food', monthly_limit: 250 },
            { user_id: 'u1', category_name: 'Housing', monthly_limit: 900 },
            { user_id: 'u1', category_name: 'Savings', monthly_limit: 300 },
        ], { onConflict: 'user_id, category_name' });
        // Savings is set aside, not spending: the headline is 1,150.
        expect(updateSpendableTotal).toHaveBeenCalledWith(1150);
    });

    test('a failed category write never touches the total and reports failure', async () => {
        const c = client({ upsertError: { message: 'offline' } });
        const updateSpendableTotal = jest.fn(async () => true);
        const result = await saveBudgetLimits({ client: c.api, userId: 'u1', limits: { Food: 250 }, legacyCategoryNames: [], updateSpendableTotal });
        expect(result.status).toBe('failed');
        expect(updateSpendableTotal).not.toHaveBeenCalled();
    });

    test('a failed legacy prune stops before the upsert', async () => {
        const c = client({ deleteError: { message: 'denied' } });
        const result = await saveBudgetLimits({ client: c.api, userId: 'u1', limits: { Food: 250 }, legacyCategoryNames: ['Old'], updateSpendableTotal: jest.fn(async () => true) });
        expect(result.status).toBe('failed');
        expect(c.upsert).not.toHaveBeenCalled();
    });

    test('limits saved but the total failing is partial, not success', async () => {
        const c = client();
        expect(await saveBudgetLimits({ client: c.api, userId: 'u1', limits: { Food: 250 }, legacyCategoryNames: [], updateSpendableTotal: async () => false }))
            .toEqual({ status: 'partial' });
        expect(await saveBudgetLimits({ client: c.api, userId: 'u1', limits: { Food: 250 }, legacyCategoryNames: [], updateSpendableTotal: async () => { throw new Error('x'); } }))
            .toEqual({ status: 'partial' });
    });
});
