// lib/exchangeRates.ts
//
// Minimal FX helper used by multi-currency goal contributions.
// Uses the public free API at open.er-api.com (no key required) and
// caches in-memory for 15 minutes per (from -> to) pair so screens
// that ask repeatedly don't hammer the network.
//
// Both helpers return null on any failure so the UI can show a
// graceful fallback instead of crashing.

const CACHE_TTL_MS = 15 * 60 * 1000;
const cache = new Map<string, { rate: number; expiresAt: number }>();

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
