// lib/nearbyFx.ts
//
// CLIENT PORT of supabase/functions/gemini-proxy/nearbyFx.ts — the destination
// currency conversion for a Nearby search ("sushi for £20pp in Paris").
//
// The server owns the live derivation (it fetches the rate and it's what
// actually filters venues). This copy exists so __tests__/nearbyFx.test.ts can
// lock the contract both sides must satisfy — same arrangement as
// lib/groupNearbyBudget.ts ↔ nearby.ts::resolveNearbyBudget and
// lib/splitMath.ts ↔ _shared/splitMath.ts. Change one, change the other.
//
// Only the PURE helpers are mirrored. Rate FETCHING is server-only on purpose —
// the client never sources a rate for a Nearby budget, it renders the one the
// server echoed. (The server tries Frankfurter first, then open.er-api.com,
// which has the Gulf/North-African pairs ECB doesn't publish.)
//
// describeNearbyFx is client-only — it turns the server's echoed figures into
// the card's conversion line and never recomputes a rate or an amount.

import { SUPPORTED_CURRENCIES, type CurrencyCode } from '../constants/Currencies';
import { formatIsolatedAmount } from './currencyBidi';
import { translateUiString } from './i18n/translationStore';
import type { NearbyFx, NearbyPlacesData } from './nearbyTypes';

/**
 * Round a converted budget to something a human would say out loud: whole units
 * from 10 up ("€23"), one decimal below ("€8.4").
 */
export function roundConvertedAmount(n: number): number {
    if (!Number.isFinite(n) || n <= 0) return 0;
    return n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
}

/**
 * Ordered destination → ISO 4217 fallback list. Mirrors the server's
 * DESTINATION_CURRENCIES exactly — see the note there on ordering (specific
 * cities and multi-word names first so "Hong Kong" isn't shadowed by "China").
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
    ['egypt', 'EGP'], ['gambia', 'GMD'], ['banjul', 'GMD'], ['cairo', 'EGP'],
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
 * Assemble the fx block. Returns null — "no conversion, render as before" —
 * whenever anything needed is missing, the currencies match, or the rate is
 * unusable. Mirrors the server so a client-side dry run of the same inputs
 * lands on the same figures.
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

/** Best-effort symbol for an ISO 4217 code, falling back to the code itself. */
function symbolFor(currencyCode: string): string {
    const known = SUPPORTED_CURRENCIES[currencyCode as CurrencyCode];
    return known ? known.symbol : `${currencyCode} `;
}

/** Trim to at most 2dp with no trailing zeros — "23", "8.4", "16.67". */
function trimAmount(n: number): string {
    return n % 1 === 0 ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

/**
 * The card's conversion line — "£20 ≈ €23 · Paris", or just "Paris" when the
 * search was in a destination but no conversion happened (same currency, or the
 * rate lookup failed). null when there's nothing to say, so an ordinary
 * near-me card renders byte-identically to before this feature existed.
 *
 * Reads ONLY what the server echoed. Never converts anything itself.
 */
export function describeNearbyFx(
    data: Pick<NearbyPlacesData, 'fx' | 'destination_label'>,
    /** The asker's own symbol (the card already resolves this for the budget chip). */
    fallbackFromSymbol: string,
): string | null {
    const { fx, destination_label: destination } = data;
    if (!fx) return destination ? destination : null;

    const fromSym = fx.from_currency && SUPPORTED_CURRENCIES[fx.from_currency as CurrencyCode]
        ? symbolFor(fx.from_currency)
        : fallbackFromSymbol;
    // Each side isolated: a destination with an Arabic symbol (Dubai's AED)
    // otherwise renders the whole line inside out — "122د.إ ≈ £25 · Dubai"
    // instead of "£25 ≈ د.إ122 · Dubai". See lib/currencyBidi.ts.
    const left = formatIsolatedAmount(fromSym, trimAmount(fx.original_amount));
    const right = formatIsolatedAmount(symbolFor(fx.to_currency), trimAmount(fx.converted_amount));
    const conversion = `${left} ≈ ${right}`;
    return destination ? `${conversion} · ${destination}` : conversion;
}

/**
 * Line shown when a conversion was NEEDED but the rate lookup failed — the
 * server's explicit `fx_unavailable` flag, not "fx is null". Those are different
 * things: fx is also null when the destination shares the asker's currency, and
 * that case needs no apology.
 */
export function nearbyFxUnavailableNote(
    data: Pick<NearbyPlacesData, 'fx_unavailable'>,
): string | null {
    if (!data.fx_unavailable) return null;
    return translateUiString('Live exchange rate unavailable — budget shown as you typed it.');
}
