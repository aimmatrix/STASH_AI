// Currency conversion for a DESTINATION nearby search ("sushi for £20pp in Paris").
//
// The asker types a budget in their own currency; the venues Google returns are
// priced in the destination's. Filtering the raw number against foreign prices
// silently compares £20 to ¥20, so the cap is converted BEFORE it filters.
//
// Contract rules (same principle as the budget block in nearby.ts):
//  - The fx block is resolved ONCE here and echoed verbatim in places_data. The
//    card renders it as-is and never recomputes a rate or a converted figure.
//  - The cap that filters venues is fx.converted_amount — the SAME rounded
//    number the card shows — so the card can never disagree with its own list.
//  - Fail-soft: no rate, unknown destination currency, or a failed fetch means
//    fx is null and the search still runs (unconverted). FX never blocks venues.
//
// PORTED to lib/nearbyFx.ts for the client — __tests__/nearbyFx.test.ts locks
// the shared contract (the "splitMath parity" pattern). Change one, change both.
// Only the pure helpers are mirrored; fetchNearbyFxRate is server-only.

export interface NearbyFx {
    /** ISO 4217 of the currency the asker typed their budget in. */
    from_currency: string;
    /** ISO 4217 of the destination's currency. */
    to_currency: string;
    /** Units of to_currency per unit of from_currency, as fetched. */
    rate: number;
    /** The per-person cap the asker stated, in from_currency. */
    original_amount: number;
    /** original_amount × rate, rounded — and the figure venues were filtered by. */
    converted_amount: number;
}

/**
 * Round a converted budget to something a human would say out loud: whole units
 * from 10 up ("€23"), one decimal below ("¥8.4" never happens, but "€8.4" does).
 * Deliberately NOT minor-unit exact — this is a spend cap, not a ledger amount.
 */
export function roundConvertedAmount(n: number): number {
    if (!Number.isFinite(n) || n <= 0) return 0;
    return n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
}

/**
 * Last-resort destination → ISO 4217 guess, used ONLY when not one venue in the
 * Places response reported a priceRange currency. Google's own currency is
 * always preferred; this list just stops a well-known destination from losing
 * its conversion because the venues happened to have no price data.
 *
 * Ordered — the first word-boundary match wins, so multi-word and city names
 * that would be shadowed by a country ("Hong Kong" vs "China") come first.
 */
const DESTINATION_CURRENCIES: readonly (readonly [string, string])[] = [
    ['hong kong', 'HKD'],
    ['new zealand', 'NZD'],
    ['south korea', 'KRW'],
    ['south africa', 'ZAR'],
    ['united kingdom', 'GBP'],
    ['united states', 'USD'],
    ['czech republic', 'CZK'],
    ['saudi arabia', 'SAR'],
    ['japan', 'JPY'], ['tokyo', 'JPY'], ['osaka', 'JPY'], ['kyoto', 'JPY'],
    ['france', 'EUR'], ['paris', 'EUR'], ['lyon', 'EUR'], ['marseille', 'EUR'],
    ['spain', 'EUR'], ['madrid', 'EUR'], ['barcelona', 'EUR'], ['seville', 'EUR'],
    ['italy', 'EUR'], ['rome', 'EUR'], ['milan', 'EUR'], ['venice', 'EUR'], ['florence', 'EUR'],
    ['germany', 'EUR'], ['berlin', 'EUR'], ['munich', 'EUR'], ['hamburg', 'EUR'],
    ['netherlands', 'EUR'], ['amsterdam', 'EUR'],
    ['portugal', 'EUR'], ['lisbon', 'EUR'], ['porto', 'EUR'],
    ['ireland', 'EUR'], ['dublin', 'EUR'],
    ['greece', 'EUR'], ['athens', 'EUR'],
    ['austria', 'EUR'], ['vienna', 'EUR'],
    ['belgium', 'EUR'], ['brussels', 'EUR'],
    ['finland', 'EUR'], ['helsinki', 'EUR'],
    ['england', 'GBP'], ['scotland', 'GBP'], ['wales', 'GBP'],
    ['london', 'GBP'], ['edinburgh', 'GBP'], ['manchester', 'GBP'], ['glasgow', 'GBP'],
    ['new york', 'USD'], ['nyc', 'USD'], ['los angeles', 'USD'], ['san francisco', 'USD'],
    ['chicago', 'USD'], ['miami', 'USD'], ['las vegas', 'USD'], ['boston', 'USD'], ['usa', 'USD'],
    ['canada', 'CAD'], ['toronto', 'CAD'], ['vancouver', 'CAD'], ['montreal', 'CAD'],
    ['australia', 'AUD'], ['sydney', 'AUD'], ['melbourne', 'AUD'], ['brisbane', 'AUD'],
    ['auckland', 'NZD'],
    ['switzerland', 'CHF'], ['zurich', 'CHF'], ['geneva', 'CHF'],
    ['sweden', 'SEK'], ['stockholm', 'SEK'],
    ['norway', 'NOK'], ['oslo', 'NOK'],
    ['denmark', 'DKK'], ['copenhagen', 'DKK'],
    ['poland', 'PLN'], ['warsaw', 'PLN'], ['krakow', 'PLN'],
    ['turkey', 'TRY'], ['istanbul', 'TRY'],
    ['dubai', 'AED'], ['abu dhabi', 'AED'], ['uae', 'AED'],
    ['india', 'INR'], ['mumbai', 'INR'], ['delhi', 'INR'], ['bangalore', 'INR'],
    ['china', 'CNY'], ['shanghai', 'CNY'], ['beijing', 'CNY'],
    ['singapore', 'SGD'],
    ['thailand', 'THB'], ['bangkok', 'THB'], ['phuket', 'THB'],
    ['seoul', 'KRW'],
    ['mexico', 'MXN'], ['cancun', 'MXN'],
    ['brazil', 'BRL'], ['rio de janeiro', 'BRL'], ['sao paulo', 'BRL'],
    ['cape town', 'ZAR'], ['johannesburg', 'ZAR'],
    ['morocco', 'MAD'], ['marrakech', 'MAD'],
    ['egypt', 'EGP'], ['cairo', 'EGP'],
    ['indonesia', 'IDR'], ['bali', 'IDR'], ['jakarta', 'IDR'],
    ['vietnam', 'VND'], ['hanoi', 'VND'],
    ['malaysia', 'MYR'], ['kuala lumpur', 'MYR'],
    ['philippines', 'PHP'], ['manila', 'PHP'],
    ['prague', 'CZK'],
    ['hungary', 'HUF'], ['budapest', 'HUF'],
    ['iceland', 'ISK'], ['reykjavik', 'ISK'],
    ['israel', 'ILS'], ['tel aviv', 'ILS'],
    ['riyadh', 'SAR'],
    ['qatar', 'QAR'], ['doha', 'QAR'],
];

/** Escape for use inside a RegExp — destination text is model-supplied. */
function escapeRe(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Best-effort ISO 4217 for a destination label. Word-boundary matched so
 * "Fukuoka" can't resolve as "uk" and "Nice" can't hide inside "Venice".
 * Returns null for anything not in the list — the caller then skips conversion
 * rather than guessing.
 */
export function currencyForDestination(destination: string | null | undefined): string | null {
    if (typeof destination !== 'string' || !destination.trim()) return null;
    const hay = destination.toLowerCase();
    for (const [pattern, code] of DESTINATION_CURRENCIES) {
        if (new RegExp(`(^|[^a-z])${escapeRe(pattern)}([^a-z]|$)`).test(hay)) return code;
    }
    return null;
}

/**
 * Assemble the echoed fx block. Returns null — meaning "no conversion happened,
 * render the card exactly as before" — whenever anything needed is missing, the
 * two currencies are the same, or the rate is unusable.
 */
export function buildNearbyFx(params: {
    fromCurrency: string | null | undefined;
    toCurrency: string | null | undefined;
    rate: number | null | undefined;
    originalAmount: number | null | undefined;
}): NearbyFx | null {
    const from = typeof params.fromCurrency === 'string' ? params.fromCurrency.trim().toUpperCase() : '';
    const to = typeof params.toCurrency === 'string' ? params.toCurrency.trim().toUpperCase() : '';
    if (from.length !== 3 || to.length !== 3) return null;
    if (from === to) return null;

    const rate = params.rate;
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) return null;

    const original = params.originalAmount;
    if (typeof original !== 'number' || !Number.isFinite(original) || original <= 0) return null;

    const converted = roundConvertedAmount(original * rate);
    if (converted <= 0) return null;

    return {
        from_currency: from,
        to_currency: to,
        rate,
        original_amount: original,
        converted_amount: converted,
    };
}

const FX_TIMEOUT_MS = 6000;

/**
 * Live rate via Frankfurter — the SAME provider the `fetch_exchange_rate`
 * action already uses, deliberately not the client's open.er-api.com (client
 * for display, server for server maths). Never throws: any failure returns null
 * and the caller falls back to an unconverted search.
 */
export async function fetchNearbyFxRate(from: string, to: string): Promise<number | null> {
    const f = from.trim().toUpperCase();
    const t = to.trim().toUpperCase();
    if (f.length !== 3 || t.length !== 3 || f === t) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FX_TIMEOUT_MS);
    try {
        const res = await fetch(`https://api.frankfurter.app/latest?from=${f}&to=${t}`, {
            signal: controller.signal,
        });
        if (!res.ok) {
            console.warn('[gemini-proxy] nearby fx rate HTTP error', { status: res.status, from: f, to: t });
            return null;
        }
        const data = await res.json();
        const rate = data?.rates?.[t];
        return typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : null;
    } catch (e) {
        console.warn('[gemini-proxy] nearby fx rate fetch failed', {
            message: e instanceof Error ? e.message : String(e),
        });
        return null;
    } finally {
        clearTimeout(timer);
    }
}
