import {
    BURST_LIMIT,
    DAILY_SEARCH_CAP,
    FREE_DAILY_SEARCH_CEILING,
    MAX_PAID_REFUNDS_PER_DAY,
    admitSearch,
    refundDailySearch,
    refundFailedSearch,
} from '../supabase/functions/_shared/shoppingQuota';
import { PRO_DAILY_SEARCH_CEILING } from '../supabase/functions/_shared/shoppingOffers';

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

// ── The meters: admitSearch and the capped refund ────────────────────────────
//
// A stand-in database: rate_limit_hit with fixed windows (floor(clock / window), as the SQL does) and
// consume_free_action with its three answers (counted, Pro, no profiles row), plus the free_action_usage row
// the refund writes. `clock` is seconds; tests move it on to leave a burst window.

type Kind = 'free' | 'pro' | 'no_profile';

function db(kind: Kind = 'free', opts: { down?: string[]; throws?: string[] } = {}) {
    const state = { clock: 0, used: 0, hits: new Map<string, number>(), log: [] as string[] };
    const answer = (allowed: boolean, used: number, cap: number) => ({ data: [{ allowed, used, cap, reset_at: null }], error: null });
    const client = {
        rpc: async (fn: string, a: Record<string, any>) => {
            const name = fn === 'rate_limit_hit' ? a.p_bucket : fn;
            state.log.push(name);
            if (opts.throws?.includes(name)) throw new Error('network');
            if (opts.down?.includes(name)) return { data: null, error: { message: 'down' } };
            if (fn === 'rate_limit_hit') {
                const key = `${a.p_bucket}|${a.p_ip}|${Math.floor(state.clock / a.p_window_secs)}`;
                const n = (state.hits.get(key) ?? 0) + 1;
                state.hits.set(key, n);
                return { data: n <= a.p_limit, error: null };
            }
            // consume_free_action, as live (see 20260923100000_free_scan_allowance.sql "Style reference").
            if (kind === 'no_profile') return answer(true, 0, a.p_cap);
            if (kind === 'pro') return answer(true, 0, 2147483647);
            if (state.used >= a.p_cap) return answer(false, state.used, a.p_cap);
            state.used++;
            return answer(true, state.used, a.p_cap);
        },
        from: () => {
            let patch: { used: number } | null = null;
            const filters: Record<string, unknown> = {};
            const q: any = {
                select: () => q,
                update: (p: { used: number }) => { patch = p; return q; },
                eq: (k: string, v: unknown) => { filters[k] = v; return q; },
                maybeSingle: async () => ({ data: kind === 'free' ? { used: state.used } : null, error: null }),
                then: (done: (v: unknown) => void) => {
                    if (patch && filters.used === state.used) { state.used = patch.used; state.log.push('give_back'); }
                    done({ error: null });
                },
            };
            return q;
        },
    };
    return { client, state };
}

/** One search a minute: never a burst. */
async function searches(d: ReturnType<typeof db>, n: number) {
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
        const a = await admitSearch(d.client, 'u1');
        out.push(a.kind === 'rate_limited' ? `rate_limited:${a.limit}` : a.kind);
        d.state.clock += 60;
    }
    return out;
}

describe('admitSearch: an ordinary search is admitted exactly as before', () => {
    it('a free user: burst, free count, own ceiling, global, in that order; the count is spent', async () => {
        const d = db('free');
        await expect(admitSearch(d.client, 'u1')).resolves.toEqual({ kind: 'admitted', spentDailySearch: true });
        expect(d.state.log).toEqual(['shopping_search_burst', 'consume_free_action', 'shopping_search_user', 'shopping_search_global']);
        expect(d.state.used).toBe(1);
    });

    it('a free user still gets all 15 searches a day, and the 16th is the usual daily limit', async () => {
        const d = db('free');
        const out = await searches(d, DAILY_SEARCH_CAP + 1);
        expect(out.slice(0, DAILY_SEARCH_CAP).every((k) => k === 'admitted')).toBe(true);
        expect(out[DAILY_SEARCH_CAP]).toBe('rate_limited:daily');
    });

    it('a Pro user is not metered, and keeps 100 a day on the Pro bucket', async () => {
        const d = db('pro');
        await expect(admitSearch(d.client, 'u1')).resolves.toEqual({ kind: 'admitted', spentDailySearch: false });
        expect(d.state.log).toContain('shopping_search_pro');
        expect(d.state.log).not.toContain('shopping_search_user');
    });
});

describe('admitSearch: burst limit (3 per 60 s)', () => {
    it('the 4th search in one window is rate limited before the daily count is touched', async () => {
        const d = db('free');
        for (let i = 0; i < BURST_LIMIT; i++) expect((await admitSearch(d.client, 'u1')).kind).toBe('admitted');
        d.state.log.length = 0;
        await expect(admitSearch(d.client, 'u1')).resolves.toEqual({ kind: 'rate_limited', limit: 'burst' });
        expect(d.state.log).toEqual(['shopping_search_burst']);
        expect(d.state.used).toBe(BURST_LIMIT);
    });

    it('the next window is open again', async () => {
        const d = db('free');
        for (let i = 0; i <= BURST_LIMIT; i++) await admitSearch(d.client, 'u1');
        d.state.clock += 60;
        expect((await admitSearch(d.client, 'u1')).kind).toBe('admitted');
    });

    it('a burst bucket that cannot answer stops the search (fail closed), spending nothing', async () => {
        for (const opts of [{ down: ['shopping_search_burst'] }, { throws: ['shopping_search_burst'] }]) {
            const d = db('free', opts);
            await expect(admitSearch(d.client, 'u1')).resolves.toEqual({ kind: 'unavailable', check: 'burst' });
            expect(d.state.log).not.toContain('consume_free_action');
        }
    });
});

describe('admitSearch: hard per-user ceiling for everyone', () => {
    it('a user with no profiles row (allowed, never counted) is stopped at the free ceiling', async () => {
        const d = db('no_profile');
        const out = await searches(d, FREE_DAILY_SEARCH_CEILING + 5);
        expect(out.filter((k) => k === 'admitted')).toHaveLength(FREE_DAILY_SEARCH_CEILING);
        expect(out.slice(FREE_DAILY_SEARCH_CEILING).every((k) => k === 'rate_limited:user_ceiling')).toBe(true);
    });

    it('the free ceiling sits above the free count plus every refund a day can give', () => {
        expect(FREE_DAILY_SEARCH_CEILING).toBeGreaterThanOrEqual(DAILY_SEARCH_CAP + MAX_PAID_REFUNDS_PER_DAY);
    });

    it('a Pro user is stopped at 100', async () => {
        const d = db('pro');
        const out = await searches(d, PRO_DAILY_SEARCH_CEILING + 1);
        expect(out.filter((k) => k === 'admitted')).toHaveLength(PRO_DAILY_SEARCH_CEILING);
        expect(out[PRO_DAILY_SEARCH_CEILING]).toBe('rate_limited:user_ceiling');
    });

    it('a free user stopped by the ceiling gets the count back (nothing was sent to Parallel)', async () => {
        const d = db('free');
        d.state.hits.set('shopping_search_user|u1|0', FREE_DAILY_SEARCH_CEILING);
        await expect(admitSearch(d.client, 'u1')).resolves.toEqual({ kind: 'rate_limited', limit: 'user_ceiling' });
        expect(d.state.used).toBe(0);
    });

    it('a ceiling that cannot answer is fail-closed, and the count goes back', async () => {
        const d = db('free', { down: ['shopping_search_user'] });
        await expect(admitSearch(d.client, 'u1')).resolves.toEqual({ kind: 'unavailable', check: 'user_ceiling' });
        expect(d.state.used).toBe(0);
    });
});

describe('admitSearch: the free count and the global ceiling', () => {
    it('a failed free-count check is fail-closed', async () => {
        for (const opts of [{ down: ['consume_free_action'] }, { throws: ['consume_free_action'] }]) {
            const d = db('free', opts);
            await expect(admitSearch(d.client, 'u1')).resolves.toEqual({ kind: 'unavailable', check: 'daily' });
        }
    });

    it('the global ceiling full is "service full", and the user keeps their count', async () => {
        const d = db('free');
        d.state.hits.set('shopping_search_global|global|0', 2_000);
        await expect(admitSearch(d.client, 'u1')).resolves.toEqual({ kind: 'service_full' });
        expect(d.state.used).toBe(0);
    });
});

describe('refundFailedSearch: at most 3 paid refunds a day', () => {
    it('a search that sent nothing to Parallel is given back every time, and not counted', async () => {
        const d = db('free');
        d.state.used = 10;
        for (let i = 0; i < 6; i++) await expect(refundFailedSearch(d.client, 'u1', 0)).resolves.toBe('refunded');
        expect(d.state.used).toBe(4);
        expect(d.state.log).not.toContain('shopping_search_refund');
    });

    it('a search that sent Parallel requests: 3 are given back, the 4th is not', async () => {
        const d = db('free');
        d.state.used = 10;
        const out = [];
        for (let i = 0; i < MAX_PAID_REFUNDS_PER_DAY + 2; i++) out.push(await refundFailedSearch(d.client, 'u1', 22));
        expect(out).toEqual(['refunded', 'refunded', 'refunded', 'refund_limit', 'refund_limit']);
        expect(d.state.used).toBe(10 - MAX_PAID_REFUNDS_PER_DAY);
    });

    it('the refund is saved in its bucket BEFORE the count is given back', async () => {
        const d = db('free');
        d.state.used = 5;
        await refundFailedSearch(d.client, 'u1', 1);
        expect(d.state.log).toEqual(['shopping_search_refund', 'give_back']);
    });

    it('a refund bucket that cannot be read or saved means no refund', async () => {
        for (const opts of [{ down: ['shopping_search_refund'] }, { throws: ['shopping_search_refund'] }]) {
            const d = db('free', opts);
            d.state.used = 5;
            await expect(refundFailedSearch(d.client, 'u1', 3)).resolves.toBe('unavailable');
            expect(d.state.used).toBe(5);
        }
    });

    it('the cap is per user', async () => {
        const d = db('free');
        d.state.used = 10;
        for (let i = 0; i < MAX_PAID_REFUNDS_PER_DAY; i++) await refundFailedSearch(d.client, 'u1', 1);
        await expect(refundFailedSearch(d.client, 'u2', 1)).resolves.toBe('refunded');
    });
});
