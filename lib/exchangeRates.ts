import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CurrencyCode } from '../constants/Currencies';

// Free public API; same one CurrencyContext was using inline. No API key required.
const RATES_BASE_URL = 'https://open.er-api.com/v6/latest';

// Rates are stable enough day-to-day that we cache for 12h. The cache key is
// per-from-currency because the API returns ALL targets in one response, so a
// single fetch for "GBP" answers any GBP->X conversion in the cache window.
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const CACHE_KEY_PREFIX = '@stashai:exchange_rates:';

const FETCH_TIMEOUT_MS = 8000;

interface CachedRates {
    base: string;
    rates: Record<string, number>;
    fetchedAt: number;
}

// In-memory mirror of AsyncStorage so repeated lookups during a single render
// pass don't hit storage. Keyed by base currency.
const memoryCache: Map<string, CachedRates> = new Map();

// In-flight requests per base — dedupes parallel calls during a render burst
// (e.g. several goal cards mounting at once all asking for GBP rates).
const inFlight: Map<string, Promise<CachedRates | null>> = new Map();

function isFresh(entry: CachedRates | null | undefined): entry is CachedRates {
    return !!entry && Date.now() - entry.fetchedAt < CACHE_TTL_MS;
}

async function readCache(base: string): Promise<CachedRates | null> {
    const mem = memoryCache.get(base);
    if (mem) return mem;

    try {
        const raw = await AsyncStorage.getItem(CACHE_KEY_PREFIX + base);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CachedRates;
        memoryCache.set(base, parsed);
        return parsed;
    } catch {
        return null;
    }
}

async function writeCache(entry: CachedRates): Promise<void> {
    memoryCache.set(entry.base, entry);
    try {
        await AsyncStorage.setItem(CACHE_KEY_PREFIX + entry.base, JSON.stringify(entry));
    } catch {
        // AsyncStorage failure is non-fatal — memory cache still serves the request.
    }
}

async function fetchRatesFromNetwork(base: string): Promise<CachedRates | null> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const res = await fetch(`${RATES_BASE_URL}/${base}`, { signal: controller.signal });
        clearTimeout(timeoutId);
        if (!res.ok) return null;
        const json = await res.json();
        if (!json?.rates || typeof json.rates !== 'object') return null;
        const entry: CachedRates = {
            base,
            rates: json.rates,
            fetchedAt: Date.now(),
        };
        await writeCache(entry);
        return entry;
    } catch {
        clearTimeout(timeoutId);
        return null;
    }
}

async function loadRates(base: string): Promise<CachedRates | null> {
    const cached = await readCache(base);
    if (isFresh(cached)) return cached;

    const existing = inFlight.get(base);
    if (existing) return existing;

    const pending = (async () => {
        const fresh = await fetchRatesFromNetwork(base);
        if (fresh) return fresh;
        // Network failed — fall back to stale cache rather than nothing. Better
        // to convert with yesterday's rate than to refuse the contribution.
        return cached ?? null;
    })().finally(() => {
        inFlight.delete(base);
    });

    inFlight.set(base, pending);
    return pending;
}

/**
 * Get the conversion rate from `from` to `to`.
 *
 * Returns 1 when from === to. Returns null if no rate is available (network
 * failure on first ever call AND nothing cached). Callers should treat null as
 * "show an error / disable the action" — never silently default to 1.
 */
export async function getExchangeRate(
    from: CurrencyCode | string,
    to: CurrencyCode | string,
): Promise<number | null> {
    const fromCode = (from || '').toUpperCase();
    const toCode = (to || '').toUpperCase();
    if (!fromCode || !toCode) return null;
    if (fromCode === toCode) return 1;

    const entry = await loadRates(fromCode);
    if (!entry) return null;
    const rate = entry.rates[toCode];
    return typeof rate === 'number' && rate > 0 ? rate : null;
}

/**
 * Convenience wrapper: convert `amount` from `from` to `to`.
 * Returns null when the rate is unavailable so the caller can degrade gracefully.
 */
export async function convertAmount(
    amount: number,
    from: CurrencyCode | string,
    to: CurrencyCode | string,
): Promise<{ converted: number; rate: number } | null> {
    const rate = await getExchangeRate(from, to);
    if (rate === null) return null;
    // Round to 2 decimal places — matches how every other money value in the
    // app is stored / displayed.
    const converted = Math.round(amount * rate * 100) / 100;
    return { converted, rate };
}

/**
 * Test-only helper to wipe both the in-memory and on-disk caches.
 * Not exported publicly via index — import directly if you need it in a test.
 */
export async function _resetCacheForTests(): Promise<void> {
    memoryCache.clear();
    inFlight.clear();
    try {
        const keys = await AsyncStorage.getAllKeys();
        const ratesKeys = keys.filter((k) => k.startsWith(CACHE_KEY_PREFIX));
        if (ratesKeys.length) await AsyncStorage.multiRemove(ratesKeys);
    } catch {
        // Ignore storage errors during tests
    }
}
