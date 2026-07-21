// Unit tests for the persisted FX rate cache in lib/exchangeRates.
//
// These guard the fix for the "Total Balance flash": the dashboard used to
// publish a total that blended foreign balances at par (1:1) and correct it a
// render later. The fix depends on two contracts held here —
//   1. an unknown rate reads as null, NEVER as 1 (otherwise the par blend is
//      silently reintroduced through the back door);
//   2. rates survive a cold start, so the first render after launch can convert
//      exactly instead of approximating.

import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_STORAGE_KEY = 'fx_rate_cache_v1';

// Fresh module registry per test so the in-memory cache and the one-shot
// `hydrated` latch start clean.
async function freshModule() {
    let mod: typeof import('../lib/exchangeRates');
    jest.isolateModules(() => {
        mod = require('../lib/exchangeRates');
    });
    return mod!;
}

beforeEach(async () => {
    await AsyncStorage.clear();
});

describe('peekExchangeRate — synchronous reads never guess', () => {
    it('returns 1 only for a currency against itself', async () => {
        const { peekExchangeRate } = await freshModule();
        expect(peekExchangeRate('GBP', 'GBP')).toBe(1);
        expect(peekExchangeRate('gbp', 'GBP')).toBe(1);
    });

    it('returns null for an unknown pair rather than falling back to 1', async () => {
        const { peekExchangeRate } = await freshModule();
        // The whole bug was foreign money counted at par. A null here is what
        // lets computeBankNetWorth flag fullyConverted:false instead of lying.
        expect(peekExchangeRate('EUR', 'GBP')).toBeNull();
    });

    it('returns null for empty/malformed currency codes', async () => {
        const { peekExchangeRate } = await freshModule();
        expect(peekExchangeRate('', 'GBP')).toBeNull();
        expect(peekExchangeRate('EUR', '')).toBeNull();
    });
});

describe('hydrateRateCache — rates survive a cold start', () => {
    it('loads a persisted, unexpired rate so the first render can convert', async () => {
        await AsyncStorage.setItem(
            CACHE_STORAGE_KEY,
            JSON.stringify({ 'EUR->GBP': { rate: 0.86, expiresAt: Date.now() + 60_000 } }),
        );

        const { hydrateRateCache, peekExchangeRate } = await freshModule();
        expect(peekExchangeRate('EUR', 'GBP')).toBeNull(); // not yet hydrated
        await hydrateRateCache();
        expect(peekExchangeRate('EUR', 'GBP')).toBe(0.86);
    });

    it('ignores expired persisted rates', async () => {
        await AsyncStorage.setItem(
            CACHE_STORAGE_KEY,
            JSON.stringify({ 'EUR->GBP': { rate: 0.86, expiresAt: Date.now() - 1 } }),
        );

        const { hydrateRateCache, peekExchangeRate } = await freshModule();
        await hydrateRateCache();
        expect(peekExchangeRate('EUR', 'GBP')).toBeNull();
    });

    it('ignores structurally invalid persisted entries', async () => {
        await AsyncStorage.setItem(
            CACHE_STORAGE_KEY,
            JSON.stringify({
                'EUR->GBP': { rate: 'nope', expiresAt: Date.now() + 60_000 },
                'USD->GBP': { rate: Number.NaN, expiresAt: Date.now() + 60_000 },
                'JPY->GBP': null,
            }),
        );

        const { hydrateRateCache, peekExchangeRate } = await freshModule();
        await hydrateRateCache();
        expect(peekExchangeRate('EUR', 'GBP')).toBeNull();
        expect(peekExchangeRate('USD', 'GBP')).toBeNull();
        expect(peekExchangeRate('JPY', 'GBP')).toBeNull();
    });

    it('resolves without throwing when storage holds unparseable junk', async () => {
        await AsyncStorage.setItem(CACHE_STORAGE_KEY, '{not json');
        const { hydrateRateCache, peekExchangeRate } = await freshModule();
        await expect(hydrateRateCache()).resolves.toBeUndefined();
        expect(peekExchangeRate('EUR', 'GBP')).toBeNull();
    });

    it('is idempotent across repeated calls', async () => {
        await AsyncStorage.setItem(
            CACHE_STORAGE_KEY,
            JSON.stringify({ 'EUR->GBP': { rate: 0.86, expiresAt: Date.now() + 60_000 } }),
        );
        const { hydrateRateCache, peekExchangeRate } = await freshModule();
        await Promise.all([hydrateRateCache(), hydrateRateCache(), hydrateRateCache()]);
        expect(peekExchangeRate('EUR', 'GBP')).toBe(0.86);
    });
});

describe('peekRates — partial maps are honest', () => {
    it('includes known rates and omits unknown ones', async () => {
        await AsyncStorage.setItem(
            CACHE_STORAGE_KEY,
            JSON.stringify({ 'EUR->GBP': { rate: 0.86, expiresAt: Date.now() + 60_000 } }),
        );
        const { hydrateRateCache, peekRates } = await freshModule();
        await hydrateRateCache();

        const rates = peekRates(['EUR', 'USD', 'GBP'], 'GBP');
        expect(rates.get('EUR')).toBe(0.86);
        expect(rates.get('GBP')).toBe(1);
        // USD absent — computeBankNetWorth will flag fullyConverted:false and
        // the dashboard will hold its last exact figure instead of blending.
        expect(rates.has('USD')).toBe(false);
    });

    it('returns an empty map when nothing is known', async () => {
        const { peekRates } = await freshModule();
        expect(peekRates(['EUR', 'USD'], 'GBP').size).toBe(0);
    });
});
