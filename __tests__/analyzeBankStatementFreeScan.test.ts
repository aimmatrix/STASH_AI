/**
 * analyze-bank-statement free scan (owner rule 2026-09-28): ONE free scan per
 * user id, anonymous or not, and a scan that reads nothing is refunded —
 * bounded, failing closed. Pins supabase/functions/analyze-bank-statement/
 * freeScan.ts and the wiring in its index.ts.
 */
import fs from 'fs';
import path from 'path';
import {
    FREE_SCAN_REFUND_BOUND,
    FREE_STATEMENT_SCANS,
    isUsableStatementAnalysis,
    refundFreeStatementScan,
    refundedScanCount,
} from '../supabase/functions/analyze-bank-statement/freeScan';

const INDEX = fs.readFileSync(
    path.join(__dirname, '..', 'supabase', 'functions', 'analyze-bank-statement', 'index.ts'),
    'utf8',
);

type RpcResult = { data: unknown; error: unknown };

function fakeClient(opts: {
    rpc?: RpcResult | (() => never);
    update?: RpcResult | (() => never);
}) {
    const calls = {
        rpc: [] as { fn: string; args: Record<string, unknown> }[],
        update: [] as Record<string, unknown>[],
        eq: [] as [string, unknown][],
    };
    const client = {
        rpc: (fn: string, args: Record<string, unknown>) => {
            calls.rpc.push({ fn, args });
            const r = opts.rpc;
            if (typeof r === 'function') return r();
            return Promise.resolve(r ?? { data: true, error: null });
        },
        from: (_table: string) => {
            const chain = {
                update: (patch: Record<string, unknown>) => {
                    calls.update.push(patch);
                    return chain;
                },
                eq: (col: string, val: unknown) => {
                    calls.eq.push([col, val]);
                    return chain;
                },
                select: () => {
                    const r = opts.update;
                    if (typeof r === 'function') return r();
                    return Promise.resolve(r ?? { data: [{ id: 'u1' }], error: null });
                },
            };
            return chain;
        },
    };
    return { client, calls };
}

beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('free statement scan allowance', () => {
    it('is one scan per user id (mirrored by SQL get_free_tries)', () => {
        expect(FREE_STATEMENT_SCANS).toBe(1);
    });

    it('index.ts uses the single constant for anonymous and real accounts', () => {
        expect(INDEX).not.toMatch(/ONBOARDING_FREE_SCANS|ANON_FREE_SCANS/);
        expect(INDEX).toMatch(/scansUsed < FREE_STATEMENT_SCANS/);
    });

    it('index.ts checks Pro before touching the counter', () => {
        const pro = INDEX.indexOf('reconcileProEntitlement(serviceClient, userId)');
        const counter = INDEX.indexOf(".select('onboarding_scan_count')");
        expect(pro).toBeGreaterThan(-1);
        expect(counter).toBeGreaterThan(pro);
    });

    it('index.ts refunds on the 502, the outer catch and an empty success', () => {
        expect(INDEX).toMatch(/refundFreeScan\?\.\('invalid_provider_response'\)/);
        expect(INDEX).toMatch(/!isUsableStatementAnalysis\(analysis\)[\s\S]{0,80}refundFreeScan\?\.\('empty_analysis'\)/);
        const outerCatch = INDEX.slice(INDEX.lastIndexOf('} catch (err: any) {'));
        expect(outerCatch).toMatch(/await refundFreeScan\?\.\(/);
    });
});

describe('isUsableStatementAnalysis', () => {
    it.each([
        ['null', null],
        ['empty object', {}],
        ['all-empty arrays', { subscriptions: [], observed_spending: [], itemized_transactions: [] }],
        ['zero-valued spending', {
            observed_spending: [{ category: 'Food', monthly_average: 0 }],
            monthly_income_estimate: 0,
            monthly_spend_estimate: 0,
        }],
        ['non-numeric estimates', { monthly_income_estimate: 'n/a', monthly_spend_estimate: NaN }],
    ])('%s → not usable (refund)', (_label, analysis) => {
        expect(isUsableStatementAnalysis(analysis)).toBe(false);
    });

    it.each([
        ['an itemized row', { itemized_transactions: [{ date: '2026-09-01', merchant: 'Tesco', amount: -4 }] }],
        ['a subscription', { subscriptions: [{ name: 'Netflix', amount: 10.99 }] }],
        ['spending with an amount', { observed_spending: [{ category: 'Food', monthly_average: 41.2 }] }],
        ['an income estimate only', { monthly_income_estimate: 1200 }],
        ['a spend estimate only', { monthly_spend_estimate: 300 }],
    ])('%s → usable (scan stays spent)', (_label, analysis) => {
        expect(isUsableStatementAnalysis(analysis)).toBe(true);
    });
});

describe('refundedScanCount', () => {
    it('decrements by one and never goes below 0', () => {
        expect(refundedScanCount(1)).toBe(0);
        expect(refundedScanCount(3)).toBe(2);
    });
    it('has nothing to refund at 0, negative or non-finite counts', () => {
        expect(refundedScanCount(0)).toBeNull();
        expect(refundedScanCount(-1)).toBeNull();
        expect(refundedScanCount(NaN)).toBeNull();
    });
});

describe('refundFreeStatementScan', () => {
    it('checks the monthly refund bound per user id, then CAS-decrements', async () => {
        const { client, calls } = fakeClient({});
        await expect(refundFreeStatementScan(client, 'u1', 1, 'empty_analysis')).resolves.toBe('refunded');
        expect(FREE_SCAN_REFUND_BOUND).toEqual({ bucket: 'ai:statement:free:month', limit: 5, windowSecs: 2592000 });
        expect(calls.rpc).toEqual([{
            fn: 'rate_limit_hit',
            args: { p_bucket: 'ai:statement:free:month', p_ip: 'u1', p_limit: 5, p_window_secs: 2592000 },
        }]);
        expect(calls.update).toEqual([{ onboarding_scan_count: 0 }]);
        expect(calls.eq).toEqual([['id', 'u1'], ['onboarding_scan_count', 1]]);
    });

    it('keeps the scan spent once the bound is reached', async () => {
        const { client, calls } = fakeClient({ rpc: { data: false, error: null } });
        await expect(refundFreeStatementScan(client, 'u1', 1, 'x')).resolves.toBe('bound_reached');
        expect(calls.update).toEqual([]);
    });

    it('fails closed (no refund) when the limiter errors', async () => {
        const { client, calls } = fakeClient({ rpc: { data: null, error: { message: 'down' } } });
        await expect(refundFreeStatementScan(client, 'u1', 1, 'x')).resolves.toBe('limiter_error');
        expect(calls.update).toEqual([]);
    });

    it('fails closed (no refund) when the limiter throws', async () => {
        const { client, calls } = fakeClient({ rpc: () => { throw new Error('network'); } });
        await expect(refundFreeStatementScan(client, 'u1', 1, 'x')).resolves.toBe('limiter_error');
        expect(calls.update).toEqual([]);
    });

    it('writes nothing when the counter moved since the gate (CAS miss)', async () => {
        const { client } = fakeClient({ update: { data: [], error: null } });
        await expect(refundFreeStatementScan(client, 'u1', 1, 'x')).resolves.toBe('cas_miss');
    });

    it('swallows update errors and throws', async () => {
        const errored = fakeClient({ update: { data: null, error: { message: 'boom' } } });
        await expect(refundFreeStatementScan(errored.client, 'u1', 1, 'x')).resolves.toBe('error');
        const threw = fakeClient({ update: () => { throw new Error('boom'); } });
        await expect(refundFreeStatementScan(threw.client, 'u1', 1, 'x')).resolves.toBe('error');
    });

    it('does not touch the limiter or the counter when nothing was spent', async () => {
        const { client, calls } = fakeClient({});
        await expect(refundFreeStatementScan(client, 'u1', 0, 'x')).resolves.toBe('nothing_to_refund');
        expect(calls.rpc).toEqual([]);
        expect(calls.update).toEqual([]);
    });
});
