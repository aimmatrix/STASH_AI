import { refundDailySearch } from '../supabase/functions/_shared/shoppingQuota';

/** A stand-in for free_action_usage that honours the .eq() filters. */
function table(row: { used: number } | null, opts: { readError?: boolean; throws?: boolean } = {}) {
    const updates: number[] = [];
    const client = {
        from: () => {
            if (opts.throws) throw new Error('down');
            let patch: { used: number } | null = null;
            const filters: Record<string, unknown> = {};
            const q: any = {
                select: () => q,
                update: (p: { used: number }) => { patch = p; return q; },
                eq: (k: string, v: unknown) => { filters[k] = v; return q; },
                maybeSingle: async () => ({ data: row, error: opts.readError ? { message: 'x' } : null }),
                then: (done: (v: unknown) => void) => {
                    if (patch && row && filters.used === row.used) { row.used = patch.used; updates.push(patch.used); }
                    done({ error: null });
                },
            };
            return q;
        },
    };
    return { client, updates };
}

describe('refundDailySearch', () => {
    it('gives one search back', async () => {
        const { client, updates } = table({ used: 3 });
        await expect(refundDailySearch(client, 'u1', 'shopping_search')).resolves.toBe(true);
        expect(updates).toEqual([2]);
    });

    it('never goes below zero', async () => {
        const { client, updates } = table({ used: 0 });
        await expect(refundDailySearch(client, 'u1', 'shopping_search')).resolves.toBe(false);
        expect(updates).toEqual([]);
    });

    it('does nothing with no row, and never throws', async () => {
        await expect(refundDailySearch(table(null).client, 'u1', 'a')).resolves.toBe(false);
        await expect(refundDailySearch(table({ used: 2 }, { readError: true }).client, 'u1', 'a')).resolves.toBe(false);
        await expect(refundDailySearch(table({ used: 2 }, { throws: true }).client, 'u1', 'a')).resolves.toBe(false);
    });
});
