// lib/exchangeRates.ts
//
// Minimal FX helper used by multi-currency goal contributions.
// Uses the public free API at open.er-api.com (no key required) and
// caches in-memory for 15 minutes per (from -> to) pair so screens
// that ask repeatedly don't hammer the network.
//
// Both helpers return null on any failure so the UI can show a
// graceful fallback instead of crashing.

import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_TTL_MS = 15 * 60 * 1000;
const CACHE_STORAGE_KEY = 'fx_rate_cache_v1';
const cache = new Map<string, { rate: number; expiresAt: number }>();

// The in-memory cache is empty on every cold start, which forced the dashboard
// to publish an unconverted "par blend" total (foreign balances counted 1:1)
// and correct it a render later — the visible Total Balance flash. Persisting
// the cache lets the first render convert correctly, and `peekRates` lets
// synchronous callers use what's already known instead of guessing.
let hydrated = false;
let hydrating: Promise<void> | null = null;

/** Load persisted rates into the in-memory cache. Idempotent and best-effort. */
export function hydrateRateCache(): Promise<void> {
    if (hydrated) return Promise.resolve();
    if (hydrating) return hydrating;
    hydrating = (async () => {
        try {
            const raw = await AsyncStorage.getItem(CACHE_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw) as Record<string, { rate: number; expiresAt: number }>;
                const now = Date.now();
                for (const [key, entry] of Object.entries(parsed)) {
                    // Never clobber an in-memory rate: it was fetched this
                    // session and is at least as fresh as anything on disk.
                    if (
                        entry &&
                        typeof entry.rate === 'number' && Number.isFinite(entry.rate) &&
                        typeof entry.expiresAt === 'number' && entry.expiresAt > now &&
                        !cache.has(key)
                    ) {
                        cache.set(key, entry);
                    }
                }
            }
        } catch { /* best-effort — a miss just means we fetch */ }
        hydrated = true;
        hydrating = null;
    })();
    return hydrating;
}

function persistCache(): void {
    const now = Date.now();
    const out: Record<string, { rate: number; expiresAt: number }> = {};
    for (const [key, entry] of cache) {
        if (entry.expiresAt > now) out[key] = entry;
    }
    AsyncStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(out)).catch(() => {});
}

/**
 * Synchronous read of an already-known rate. Returns null when the rate is
 * absent or stale — callers must treat null as "don't know yet", never as 1.
 */
export function peekExchangeRate(from: string, to: string): number | null {
    const f = (from || '').toUpperCase();
    const t = (to || '').toUpperCase();
    if (!f || !t) return null;
    if (f === t) return 1;
    const cached = cache.get(`${f}->${t}`);
    if (cached && cached.expiresAt > Date.now()) return cached.rate;
    return null;
}

/**
 * Synchronous `from → base` map for the rates we already hold. Unknown
 * currencies are simply absent, which is exactly what computeBankNetWorth
 * expects (it flags `fullyConverted: false` for anything it can't convert).
 */
export function peekRates(fromCurrencies: string[], to: string): Map<string, number> {
    const out = new Map<string, number>();
    for (const code of fromCurrencies) {
        const rate = peekExchangeRate(code, to);
        if (rate != null) out.set((code || '').toUpperCase(), rate);
    }
    return out;
}

interface ApiResponse {
    result?: string;
    base_code?: string;
    rates?: Record<string, number>;
}

async function fetchRate(from: string, to: string): Promise<number | null> {
    if (from === to) return 1;
    const cacheKey = `${from}->${to}`;
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.rate;

    try {
        const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`);
        if (!res.ok) return null;
        const json = (await res.json()) as ApiResponse;
        if (json.result !== 'success' || !json.rates) return null;
        const rate = json.rates[to];
        if (typeof rate !== 'number' || !Number.isFinite(rate)) return null;
        cache.set(cacheKey, { rate, expiresAt: Date.now() + CACHE_TTL_MS });
        persistCache();
        return rate;
    } catch {
        return null;
    }
}

export async function getExchangeRate(from: string, to: string): Promise<number | null> {
    return fetchRate(from, to);
}

export async function convertAmount(
    amount: number,
    from: string,
    to: string,
): Promise<{ converted: number; rate: number } | null> {
    const rate = await fetchRate(from, to);
    if (rate === null) return null;
    return { converted: amount * rate, rate };
}
