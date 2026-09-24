import { persistLearningBaselines } from '../supabase/functions/_shared/personalityBaselineStore';

const NOW = '2026-09-20T12:00:00Z';

it('preserves prior usable baselines when a forecast write fails before migration', async () => {
    const previous = [{ category: 'Food', mean_monthly: 450 }];
    let persisted = previous;
    const store = {
        upsert: jest.fn(async () => ({ error: { message: 'forecast column does not exist' } })),
        pruneBefore: jest.fn(async () => { persisted = []; return { error: null }; }),
    };
    await expect(persistLearningBaselines([{ category: 'Food', forecast: {} }], NOW, store)).rejects.toThrow('forecast column');
    expect(persisted).toBe(previous);
    expect(store.pruneBefore).not.toHaveBeenCalled();
});

it('writes replacement rows before pruning and retains newer concurrent rows', async () => {
    let persisted: Record<string, unknown>[] = [
        { category: 'Food', computed_at: '2026-09-01T00:00:00Z' },
        { category: 'Old category', computed_at: '2026-09-01T00:00:00Z' },
        { category: 'New concurrent category', computed_at: '2026-09-21T00:00:00Z' },
    ];
    const food = { category: 'Food', computed_at: NOW, forecast: { expected_amount: 750 } };
    await persistLearningBaselines([food], NOW, {
        upsert: async rows => {
            persisted = [...persisted.filter(existing => !rows.some(row => row.category === existing.category)), ...rows];
            return { error: null };
        },
        pruneBefore: async before => {
            expect(persisted).toContain(food);
            persisted = persisted.filter(row => String(row.computed_at) >= before);
            return { error: null };
        },
    });
    expect(persisted.map(row => row.category)).toEqual(['New concurrent category', 'Food']);
});

it('surfaces cleanup failure instead of claiming every stale category was removed', async () => {
    await expect(persistLearningBaselines([], NOW, {
        upsert: jest.fn(),
        pruneBefore: async () => ({ error: { message: 'Database unavailable' } }),
    })).rejects.toThrow('stale baselines cleanup failed');
});
