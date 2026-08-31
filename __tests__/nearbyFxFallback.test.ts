/**
 * nearbyFxFallback.test.ts
 *
 * The rate FETCH behind a destination Nearby search ("dinner for £25 each in
 * Dubai"). Unlike the pure helpers in nearbyFx.test.ts, this exercises the real
 * Deno-side function directly: supabase/functions/gemini-proxy/nearbyFx.ts has
 * no imports and no Deno globals, so jest can load it as-is — the same trick
 * minorUnitsServerParity.test.ts uses. Nothing here touches the network; global
 * fetch is mocked per case.
 *
 * What it locks:
 *  - Frankfurter stays PRIMARY (ECB is the source of truth where it has a pair).
 *  - open.er-api.com is consulted ONLY when the primary yields no usable rate —
 *    which is the entire reason Dubai/Riyadh/Doha/Marrakech/Cairo/Hanoi can
 *    convert at all, since ECB publishes no AED/SAR/QAR/MAD/EGP/VND.
 *  - Fail-soft is absolute: every failure shape resolves to null (never throws,
 *    never a partial rate), because the caller turns null into an unconverted
 *    search plus fx_unavailable rather than a blocked one.
 */

import {
    fetchNearbyFxRate,
    parseErApiRate,
    parseFrankfurterRate,
    resetFxRateCacheForTests,
} from '../supabase/functions/gemini-proxy/nearbyFx';

const FRANKFURTER = 'api.frankfurter.app';
const ER_API = 'open.er-api.com';

/** A fetch stub that answers by hostname, so call ORDER isn't baked into it. */
function mockFetchByHost(handlers: {
    frankfurter?: () => Promise<any> | any;
    erApi?: () => Promise<any> | any;
}) {
    const calls: string[] = [];
    const fn = jest.fn(async (url: string) => {
        calls.push(String(url));
        if (String(url).includes(FRANKFURTER)) {
            if (!handlers.frankfurter) throw new Error('unexpected frankfurter call');
            return await handlers.frankfurter();
        }
        if (String(url).includes(ER_API)) {
            if (!handlers.erApi) throw new Error('unexpected er-api call');
            return await handlers.erApi();
        }
        throw new Error(`unexpected host: ${url}`);
    });
    (global as any).fetch = fn;
    return { fn, calls };
}

const ok = (body: any) => ({ ok: true, status: 200, json: async () => body });
const httpError = (status: number) => ({ ok: false, status, json: async () => ({}) });

let warnSpy: jest.SpyInstance;

beforeEach(() => {
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    // The module caches fetched rates for 6h (fxRateCache). Every case here
    // asserts on COLD-cache behaviour — which provider gets called, what a
    // dual failure returns — so each starts from an empty cache.
    resetFxRateCacheForTests();
});

afterEach(() => {
    warnSpy.mockRestore();
    delete (global as any).fetch;
});

describe('parseFrankfurterRate', () => {
    it('reads the requested pair', () => {
        expect(parseFrankfurterRate({ rates: { EUR: 1.17 } }, 'EUR')).toBe(1.17);
    });

    it('returns null when the pair is absent — ECB simply has no AED', () => {
        expect(parseFrankfurterRate({ rates: { EUR: 1.17 } }, 'AED')).toBeNull();
        expect(parseFrankfurterRate({}, 'EUR')).toBeNull();
        expect(parseFrankfurterRate(null, 'EUR')).toBeNull();
    });

    it('rejects unusable numbers rather than passing them into money maths', () => {
        expect(parseFrankfurterRate({ rates: { EUR: 0 } }, 'EUR')).toBeNull();
        expect(parseFrankfurterRate({ rates: { EUR: -2 } }, 'EUR')).toBeNull();
        expect(parseFrankfurterRate({ rates: { EUR: Number.NaN } }, 'EUR')).toBeNull();
        expect(parseFrankfurterRate({ rates: { EUR: Infinity } }, 'EUR')).toBeNull();
        expect(parseFrankfurterRate({ rates: { EUR: '1.17' } }, 'EUR')).toBeNull();
    });
});

describe('parseErApiRate', () => {
    it('reads the pair from a success envelope', () => {
        expect(parseErApiRate({ result: 'success', rates: { AED: 4.67 } }, 'AED')).toBe(4.67);
    });

    it('discards a non-success envelope even when it carries rates', () => {
        expect(parseErApiRate({ result: 'error', rates: { AED: 4.67 } }, 'AED')).toBeNull();
        expect(parseErApiRate({ rates: { AED: 4.67 } }, 'AED')).toBeNull();
    });

    it('returns null for a missing or unusable pair', () => {
        expect(parseErApiRate({ result: 'success', rates: { EUR: 1.17 } }, 'AED')).toBeNull();
        expect(parseErApiRate({ result: 'success', rates: { AED: 0 } }, 'AED')).toBeNull();
        expect(parseErApiRate(null, 'AED')).toBeNull();
    });
});

describe('fetchNearbyFxRate — provider order', () => {
    it('uses Frankfurter and never calls the fallback when the pair exists', async () => {
        const { calls } = mockFetchByHost({ frankfurter: () => ok({ rates: { EUR: 1.17 } }) });

        await expect(fetchNearbyFxRate('GBP', 'EUR')).resolves.toBe(1.17);
        expect(calls).toHaveLength(1);
        expect(calls[0]).toContain(FRANKFURTER);
    });

    it('falls back when Frankfurter has no such pair — the Dubai case', async () => {
        const { calls } = mockFetchByHost({
            // ECB answers fine, just without AED in it.
            frankfurter: () => ok({ rates: { EUR: 1.17 } }),
            erApi: () => ok({ result: 'success', rates: { AED: 4.67 } }),
        });

        await expect(fetchNearbyFxRate('GBP', 'AED')).resolves.toBe(4.67);
        expect(calls).toHaveLength(2);
        expect(calls[1]).toContain('/v6/latest/GBP');
    });

    it('falls back when Frankfurter returns an HTTP error', async () => {
        mockFetchByHost({
            frankfurter: () => httpError(503),
            erApi: () => ok({ result: 'success', rates: { AED: 4.67 } }),
        });

        await expect(fetchNearbyFxRate('GBP', 'AED')).resolves.toBe(4.67);
    });

    it('falls back when Frankfurter throws or aborts', async () => {
        mockFetchByHost({
            frankfurter: () => { throw new Error('aborted'); },
            erApi: () => ok({ result: 'success', rates: { SAR: 4.9 } }),
        });

        await expect(fetchNearbyFxRate('GBP', 'SAR')).resolves.toBe(4.9);
    });

    it('falls back when Frankfurter returns unparseable JSON', async () => {
        mockFetchByHost({
            frankfurter: () => ({ ok: true, status: 200, json: async () => { throw new Error('bad json'); } }),
            erApi: () => ok({ result: 'success', rates: { QAR: 4.6 } }),
        });

        await expect(fetchNearbyFxRate('GBP', 'QAR')).resolves.toBe(4.6);
    });
});

describe('fetchNearbyFxRate — fail-soft', () => {
    it('returns null when BOTH providers fail, rather than throwing', async () => {
        mockFetchByHost({
            frankfurter: () => httpError(500),
            erApi: () => { throw new Error('network down'); },
        });

        await expect(fetchNearbyFxRate('GBP', 'AED')).resolves.toBeNull();
    });

    it('returns null when the fallback answers with a non-success envelope', async () => {
        mockFetchByHost({
            frankfurter: () => ok({ rates: {} }),
            erApi: () => ok({ result: 'error', 'error-type': 'unsupported-code' }),
        });

        await expect(fetchNearbyFxRate('GBP', 'ZZZ')).resolves.toBeNull();
    });

    it('never lets a provider failure escape as a rejection', async () => {
        mockFetchByHost({
            frankfurter: () => { throw new Error('boom'); },
            erApi: () => { throw new Error('boom'); },
        });

        // The caller has no try/catch — a rejection here would take down the
        // whole venue search that FX is only meant to decorate.
        await expect(fetchNearbyFxRate('GBP', 'AED')).resolves.toBeNull();
    });
});

describe('fetchNearbyFxRate — input guarding', () => {
    it('does not hit the network at all for a same-currency or malformed pair', async () => {
        const { calls } = mockFetchByHost({});

        await expect(fetchNearbyFxRate('GBP', 'GBP')).resolves.toBeNull();
        await expect(fetchNearbyFxRate('GBP', 'EU')).resolves.toBeNull();
        await expect(fetchNearbyFxRate('', 'EUR')).resolves.toBeNull();
        expect(calls).toHaveLength(0);
    });

    it('rejects a non-alphabetic code — "../" is exactly three characters', async () => {
        const { calls } = mockFetchByHost({});

        // `to` can come from Google's own priceRange.currency, and the fallback
        // interpolates the code into a URL path segment.
        await expect(fetchNearbyFxRate('GBP', '../')).resolves.toBeNull();
        await expect(fetchNearbyFxRate('../', 'EUR')).resolves.toBeNull();
        await expect(fetchNearbyFxRate('GBP', 'E U')).resolves.toBeNull();
        expect(calls).toHaveLength(0);
    });

    it('normalises casing and surrounding whitespace before asking', async () => {
        const { calls } = mockFetchByHost({ frankfurter: () => ok({ rates: { EUR: 1.17 } }) });

        await expect(fetchNearbyFxRate(' gbp ', 'eur')).resolves.toBe(1.17);
        expect(calls[0]).toContain('from=GBP&to=EUR');
    });
});

describe('fetchNearbyFxRate — in-isolate cache', () => {
    it('serves a repeat pair from cache without touching the network again', async () => {
        const { calls } = mockFetchByHost({ frankfurter: () => ok({ rates: { EUR: 1.17 } }) });

        await expect(fetchNearbyFxRate('GBP', 'EUR')).resolves.toBe(1.17);
        await expect(fetchNearbyFxRate('GBP', 'EUR')).resolves.toBe(1.17);
        // The second search of the same conversation is the whole point of the
        // cache — one billed-latency fetch, not two.
        expect(calls).toHaveLength(1);
    });

    it('never caches a failure — the next search retries the providers', async () => {
        let attempts = 0;
        mockFetchByHost({
            frankfurter: () => { attempts++; return httpError(500); },
            erApi: () => { attempts++; throw new Error('down'); },
        });

        await expect(fetchNearbyFxRate('GBP', 'AED')).resolves.toBeNull();
        await expect(fetchNearbyFxRate('GBP', 'AED')).resolves.toBeNull();
        // 2 providers x 2 calls: a transient outage must not stick for 6 hours.
        expect(attempts).toBe(4);
    });
});
