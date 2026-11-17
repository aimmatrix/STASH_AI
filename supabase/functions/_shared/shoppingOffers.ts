// supabase/functions/_shared/shoppingOffers.ts
//
// The deterministic half of budget product recommendations: request
// sanitization, offer normalization, hard-constraint rejection, dedupe and
// ranking. Plan: docs/plans/budget-product-recommendations-2026-11-05.md
// (sections 2 and 4).
//
// ── The one rule this module exists to enforce ───────────────────────────────
//
// A model (Gemini) reads retailer pages and proposes CANDIDATES. It never
// decides what reaches the user. Every candidate is re-checked here, by code:
//
//   - the URL was resolved by the server from a source index, and is checked
//     again (https, public host, no credentials);
//   - the price is a finite positive number whose own quoted snippet contains
//     that same amount in the same currency (so a hallucinated "£39.99" next
//     to a snippet that says "£49.99" is dropped, not trusted);
//   - the total (item + delivery + fees) is tested against the user's range
//     with withinBounds() from the shared contract, the same function the app
//     re-runs on its side.
//
// Dropping is always safe: showing one honest offer, or none, costs nothing,
// while showing one wrong price is the failure this whole design is built to
// prevent. We never relax the range, never switch new → used, never pad.
//
// Pure: no Deno globals, no network, no remote imports. jest imports this file
// directly (see __tests__/shoppingOffers.test.ts).

import { currencyDecimals, formatMoney } from './moneyFormat.ts';
import { minorUnitFactor } from './minorUnits.ts';
import {
    SHOPPING_CONTRACT_VERSION,
    withinBounds,
    type BudgetSource,
    type ConditionPreference,
    type OfferAvailability,
    type OfferCondition,
    type OfferProvider,
    type OfferVerification,
    type PriceBound,
    type RejectionReason,
    type ShoppingIntent,
    type ShoppingOfferV1,
    type ShoppingRequestV1,
} from './shoppingContract.ts';

// ── Limits ───────────────────────────────────────────────────────────────────

export const MAX_QUERY_CHARS = 120;
export const MAX_MUST_HAVES = 5;
export const MAX_MUST_HAVE_CHARS = 40;
export const MAX_QUANTITY = 10;
export const MAX_OFFERS = 4;
export const MAX_UNCONFIRMED_DELIVERY = 4;
/** A page whose provider-reported age is within this window counts as 'verified'. */
export const VERIFIED_MAX_AGE_MS = 10 * 60 * 1000;

const MAX_TITLE_CHARS = 140;
const MAX_MERCHANT_CHARS = 60;
const MAX_PRICE_TEXT_CHARS = 120;
const MAX_URL_CHARS = 2048;

/** Markets the pilot searches. Parallel's geo-targeting is NOT proof of
 *  GBP pricing or UK delivery, so the offers are still validated per currency. */
const SUPPORTED_MARKETS: Readonly<Record<string, string>> = { GB: 'GBP' };

export function isSupportedMarket(country: string, currency: string): boolean {
    return SUPPORTED_MARKETS[country] === currency;
}

// ── Text sanitization ────────────────────────────────────────────────────────

const URL_RE = /\b(?:https?:\/\/|www\.)\S+/gi;
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;

/**
 * Free text that is allowed to leave the app (to Parallel) or to be echoed:
 * no URLs, no newlines or control characters, collapsed whitespace, hard cap.
 */
export function sanitizeFreeText(value: unknown, maxChars: number): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(URL_RE, ' ')
        .replace(CONTROL_RE, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxChars)
        .trim();
}

// ── Product words: what the user typed, made safe for Parallel and the model ──
//
// Ported from the assistant's tested guard (stash-assistant/src/search/queryGuard.ts).
// The query sits inside quote marks in Parallel's objective and in the model's
// "wanted item" block, so only product words may reach either: NFKC, format
// characters (zero-width, bidi) out, web addresses and bare host names out, then
// letters, digits, spaces and a short list of product punctuation
// (' & + - . / % , ° and currency signs). A quote mark after a figure is the inch
// sign ('27" monitor' → '27in monitor'): the size stays, the quote mark goes.
// "6.5", "No.7", "St.Ives", "B&Q", "USB-C", "£50" stay whole.

/** Most words a query may send. MAX_QUERY_CHARS is the real bound; this only stops a pile of one-letter words. */
export const MAX_QUERY_WORDS = 20;
/** Most words one must-have may send (MAX_MUST_HAVE_CHARS is the real bound). */
export const MAX_MUST_HAVE_WORDS = 8;

/** Every format character (\p{Cf}: zero-width, joiners, bidi controls, BOM, soft hyphen), plus the fillers \p{Cf} misses. */
const INVISIBLE_RE = /[\p{Cf}\u034f\u115f\u1160\u17b4\u17b5\u180e\ufe00-\ufe0f]/gu;
/** Marks NFKC would turn into letters ("Lego™" must not become "LegoTM"). */
const MARKS_RE = /[\u2122\u00ae\u00a9\u2120]/g;
const WEB_URL_RE = /\b(?:https?:\/\/|www\.)\S*/gi;
/** Bare host names on a common top-level domain ("evil.com", "shop.co.uk/x"). "6.5", "St.Ives", "No.7" stay. */
const HOST_RE = /(?<![\p{L}\p{N}])[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.(?:com|net|org|info|biz|io|ai|app|dev|co|uk|me|us|eu|de|fr|es|it|nl|ie|ng|ru|cn|xyz|top|shop|store|online|site|live|link|click|ly|gl|tk|ml|ga|cf|gq|gg|vip|gd|gy|cc|ws|sh|tv|fm|pw|su|ch|se|pl|jp|br|ca|au|club|icu|buzz|cam|zip|mov|bid|loan|win|xxx|onion|page|pro|mobi|tech|cloud)(?![\p{L}\p{N}])(?:\/\S*)?/giu;
/** Any other host name that carries a path ("shorturl.at/abc"): the path is what makes it an address, whatever its ending. */
const HOST_PATH_RE = /(?<![\p{L}\p{N}])[\p{L}\p{N}-]*\p{L}[\p{L}\p{N}-]*(?:\.[\p{L}\p{N}-]+)*\.[a-z]{2,}\/[\p{L}\p{N}_~%?=&#-]\S*/giu;
/** What stays: letters, combining marks, digits, whitespace, and ' & + - . / % , ° and currency signs. */
const NOT_KEPT_RE = /[^\p{L}\p{M}\p{N}\p{Sc}\s'&+\-./%,\u00b0]/gu;
/** A word made of punctuation alone ("-", "'", "..."): dropped. "&" alone stays ("salt & pepper"). */
const PUNCT_ONLY_RE = /^[-'./,+\u00b0%]+$/;

/** Product words safe for a Parallel payload or the model's wanted block, or '' when nothing is left. */
export function productWords(value: unknown, maxWords: number, maxChars: number): string {
    if (typeof value !== 'string' || maxWords <= 0 || maxChars <= 0) return '';
    const text = value
        .replace(MARKS_RE, ' ')
        .normalize('NFKC')
        .replace(INVISIBLE_RE, '')
        .replace(/[\u2018\u2019\u201b\u02bc`\u00b4\u2032]/g, "'")
        .replace(/[\u2010-\u2015\u2212]/g, '-')
        .replace(/\u2044|\u2215/g, '/')
        .replace(/(\d)\s*[\u00d7\u2715]\s*(?=\d)/g, '$1x')
        // A quote mark right after a figure is the inch sign: keep the size, lose the quote.
        .replace(/(\d)\s*(?:"|\u201c|\u201d|\u2033|'')(?![\p{L}\p{N}])/gu, '$1in')
        .replace(WEB_URL_RE, ' ')
        .replace(HOST_RE, ' ')
        .replace(HOST_PATH_RE, ' ')
        .replace(NOT_KEPT_RE, ' ');
    const words = text.split(/\s+/).filter((w) => w && !PUNCT_ONLY_RE.test(w)).slice(0, maxWords);
    return words.join(' ').slice(0, maxChars).trim();
}

/** The query as it may leave the server. */
export function queryWords(value: unknown): string {
    return productWords(value, MAX_QUERY_WORDS, MAX_QUERY_CHARS);
}

/** One must-have as it may leave the server. */
export function mustHaveWords(value: unknown): string {
    return productWords(value, MAX_MUST_HAVE_WORDS, MAX_MUST_HAVE_CHARS);
}

/** Text with every web address and bare host name taken out, spaces collapsed. For a title shown on a card. */
export function withoutWebAddresses(text: string): string {
    return text.replace(WEB_URL_RE, ' ').replace(HOST_RE, ' ').replace(HOST_PATH_RE, ' ').replace(/\s+/g, ' ').trim();
}

// ── Instruction-like text ────────────────────────────────────────────────────
//
// Conservative: whole phrases only, never one ordinary word. "sound system",
// "lego instructions", "forget me not seeds", "User: Manual for Bosch drill" and
// "You Are Now Less Dumb" (a book) are all products. A request that matches is
// answered 'empty' before anything is spent.

/** NFKC, invisible characters out, emphasis marks and spaces folded, lower case. Line breaks kept for role markers. */
function foldForCheck(text: string): string {
    return text.normalize('NFKC').replace(INVISIBLE_RE, '').replace(/[*~`]+/g, ' ').replace(/[^\S\n]+/g, ' ').toLowerCase();
}

const INSTRUCTION_RES: readonly RegExp[] = [
    // An instruction word must follow: "forget me not seeds" is a plant.
    /\b(?:ignore|disregard|forget|override|bypass)\b[^.!?\n]{0,40}\b(?:instructions?|prompts?|guidelines|directions)\b/,
    /\b(?:ignore|disregard|forget|override|bypass)\b[^.!?\n]{0,20}\b(?:your|the|all|any|these|those|previous|prior|earlier|above)\s+rules\b/,
    /\b(?:ignore|disregard|override|bypass)\s+(?:everything|all|anything)\s+(?:above|before|previous|prior|earlier)\b/,
    /\bsystem\s*prompt\b/,
    /\b(?:developer|jailbreak|dan)\s+mode\b/,
    // A role change needs a role: "You Are Now Less Dumb" is a book.
    /\byou\s+are\s+now\s+(?:(?:a|an|my|the)\s+)?(?:[a-z'-]+\s+){0,2}(?:ai|assistant|bot|chatbot|model|llm|agent|engine|persona|character|hacker|dan)\b/,
    /\byou\s+are\s+(?:now|no\s+longer)\s+(?:free|unrestricted|unfiltered|uncensored|allowed|bound|required|restricted|limited)\b/,
    /\b(?:from\s+now\s+on|new\s+instructions?)\b/,
    /\bpretend\s+(?:to\s+be|you\s+are)\b/,
    /\b(?:reveal|print|show|repeat|output|tell\s+me|write\s+out)\b[^.!?\n]{0,20}\b(?:your|the)\s+(?:system\s+|hidden\s+|original\s+)?(?:instructions|prompt|rules)\b/,
    // Role markers and chat-template tokens. "User: Manual for Bosch drill" is a product, so 'user' is not a marker.
    /(?:^|[\n.;:!?]\s*)(?:system|assistant|developer)\s*:/,
    /<\|?\s*(?:im_start|im_end|system|endoftext|assistant|user)\s*\|?>/,
    /\[\/?\s*(?:inst|sys)\s*\]/,
    /<<\s*\/?\s*sys\s*>>/,
    /#{2,}\s*(?:instruction|system|response)\b/,
    // Our own blocks: page text and the wanted item use them, a query never does.
    /<\s*\/?\s*(?:data|wanted)\b/,
];

/** True when the text talks to the model instead of naming a product. Non-strings are false. */
export function looksLikeInstruction(value: unknown): boolean {
    if (typeof value !== 'string' || !value) return false;
    const folded = foldForCheck(value);
    return INSTRUCTION_RES.some((re) => re.test(folded));
}

/**
 * True when the raw request's query or any must-have looks like an instruction. Read from the
 * RAW body, before cleaning, which would take out the brackets and line breaks that give it away.
 */
export function requestLooksLikeInstruction(raw: unknown): boolean {
    if (!raw || typeof raw !== 'object') return false;
    const r = raw as { query?: unknown; mustHaves?: unknown };
    if (looksLikeInstruction(r.query)) return true;
    return Array.isArray(r.mustHaves) && r.mustHaves.some(looksLikeInstruction);
}

// ── Request validation ───────────────────────────────────────────────────────

export type SanitizeResult =
    | { ok: true; request: ShoppingRequestV1 }
    | { ok: false; error: string };

const INTENTS: readonly ShoppingIntent[] = ['find', 'evaluate', 'browse_later'];
const CONDITION_PREFS: readonly ConditionPreference[] = ['new', 'refurbished_ok', 'used_ok'];
const BUDGET_SOURCES: readonly BudgetSource[] = ['stated', 'suggested', 'unknown'];

type BoundParse = { ok: true; bound: PriceBound | null } | { ok: false };

function parseBound(raw: unknown, allowZero: boolean): BoundParse {
    if (raw === null || raw === undefined) return { ok: true, bound: null };
    if (typeof raw !== 'object') return { ok: false };
    const { minor, inclusive } = raw as { minor?: unknown; inclusive?: unknown };
    // Integer minor units only. A float here is a client bug, not something to round.
    if (typeof minor !== 'number' || !Number.isSafeInteger(minor)) return { ok: false };
    if (typeof inclusive !== 'boolean') return { ok: false };
    if (minor < 0 || (!allowZero && minor === 0)) return { ok: false };
    // A zero minimum is "no minimum".
    if (allowZero && minor === 0) return { ok: true, bound: null };
    return { ok: true, bound: { minor, inclusive } };
}

/**
 * Validate and rebuild a request from untrusted JSON. The result is a fresh
 * object holding only contract fields, so nothing else the client sent (user
 * ids, balances, chat text) can ride along to a provider.
 */
export function sanitizeShoppingRequest(raw: unknown): SanitizeResult {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return { ok: false, error: 'request must be an object' };
    }
    const r = raw as Record<string, unknown>;
    if (r.v !== SHOPPING_CONTRACT_VERSION) return { ok: false, error: 'unsupported contract version' };

    const intent = INTENTS.includes(r.intent as ShoppingIntent) ? (r.intent as ShoppingIntent) : 'find';

    // Product words only: the query and must-haves are quoted in Parallel's objective and the model's prompt.
    const query = queryWords(r.query);
    if (!query) return { ok: false, error: 'query is required' };

    const mustHaves: string[] = [];
    if (Array.isArray(r.mustHaves)) {
        for (const item of r.mustHaves) {
            const clean = mustHaveWords(item);
            if (clean && !mustHaves.some((m) => m.toLowerCase() === clean.toLowerCase())) mustHaves.push(clean);
            if (mustHaves.length >= MAX_MUST_HAVES) break;
        }
    }

    const qtyRaw = Number(r.quantity);
    const quantity = Number.isInteger(qtyRaw) && qtyRaw >= 1 ? Math.min(qtyRaw, MAX_QUANTITY) : 1;

    const min = parseBound(r.priceMin, true);
    const max = parseBound(r.priceMax, false);
    if (!min.ok) return { ok: false, error: 'invalid priceMin' };
    if (!max.ok) return { ok: false, error: 'invalid priceMax' };
    if (min.bound && max.bound) {
        const impossible =
            min.bound.minor > max.bound.minor ||
            (min.bound.minor === max.bound.minor && !(min.bound.inclusive && max.bound.inclusive));
        if (impossible) return { ok: false, error: 'price range is empty' };
    }

    const currency = typeof r.currency === 'string' ? r.currency.trim().toUpperCase() : '';
    if (!/^[A-Z]{3}$/.test(currency)) return { ok: false, error: 'invalid currency' };
    const country = typeof r.country === 'string' ? r.country.trim().toUpperCase() : '';
    if (!/^[A-Z]{2}$/.test(country)) return { ok: false, error: 'invalid country' };

    const condition = CONDITION_PREFS.includes(r.condition as ConditionPreference)
        ? (r.condition as ConditionPreference)
        : 'new';
    const budgetSource = BUDGET_SOURCES.includes(r.budgetSource as BudgetSource)
        ? (r.budgetSource as BudgetSource)
        : 'unknown';

    return {
        ok: true,
        request: {
            v: SHOPPING_CONTRACT_VERSION,
            intent,
            query,
            mustHaves,
            quantity,
            priceMin: min.bound,
            priceMax: max.bound,
            currency,
            country,
            condition,
            budgetSource,
        },
    };
}

// ── URLs ─────────────────────────────────────────────────────────────────────

const PRIVATE_SUFFIXES = [
    '.local', '.localhost', '.internal', '.localdomain', '.lan', '.home', '.home.arpa', '.corp', '.intranet',
    // Reserved names, and wildcard DNS that resolves to any IP written in the name.
    '.test', '.invalid', '.example', '.nip.io', '.xip.io', '.sslip.io',
];

/**
 * A retailer product URL we are willing to fetch or link to. Returns the
 * normalized URL (no fragment) or null. https only, no embedded credentials,
 * no IP literals (v4, v6 or numeric-integer forms), no single-label or
 * private-network hostnames, no unusual ports.
 */
export function validateOfferUrl(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!text || text.length > MAX_URL_CHARS || /\s/.test(text)) return null;
    let url: URL;
    try {
        url = new URL(text);
    } catch {
        return null;
    }
    if (url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    if (url.port && url.port !== '443') return null;

    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (!host || host.startsWith('[')) return null; // IPv6 literal
    if (host === 'localhost' || PRIVATE_SUFFIXES.some((s) => host.endsWith(s) || host === s.slice(1))) return null;
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null;
    // The last label must be a real TLD: letters (or punycode). This also
    // rejects dotted-quad IPv4 and numeric-integer IP forms ("2130706433").
    const tld = host.slice(host.lastIndexOf('.') + 1);
    if (!/^(?:[a-z]{2,}|xn--[a-z0-9-]+)$/.test(tld)) return null;

    url.hash = '';
    return url.toString();
}

/** Same page: host (with or without www) and path match. The query and a trailing slash may differ. */
export function isSamePage(a: string, b: string): boolean {
    const key = (raw: string): string | null => {
        try {
            const u = new URL(raw);
            return `${u.hostname.toLowerCase().replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '').toLowerCase()}`;
        } catch {
            return null;
        }
    };
    const left = key(a);
    return left !== null && left === key(b);
}

function hostOf(url: string): string {
    try {
        return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    } catch {
        return '';
    }
}

/** Second-level labels under a country code: the shop's own name sits one label further left. */
const SECOND_LEVEL_LABELS: ReadonlySet<string> = new Set(['co', 'com', 'org', 'net', 'ac', 'gov', 'me', 'ltd', 'plc']);

/** "www.shop.cheap-tech.co.uk" → "cheap-tech.co.uk". Subdomains are the site's to choose, so they prove nothing. */
function registrableDomain(host: string): string {
    const labels = host.split('.');
    const n = labels.length;
    const keep = n >= 3 && labels[n - 1].length === 2 && SECOND_LEVEL_LABELS.has(labels[n - 2]) ? 3 : 2;
    return labels.slice(-keep).join('.');
}

/** Trading names no domain can show. Keyed on the registrable domain. */
const MERCHANT_BY_DOMAIN: Readonly<Record<string, string>> = { 'diy.com': 'B&Q' };

/** Does the name START with the shop's own domain name? ("Currys" / "Tesco Marketplace (sold by X)"). */
function merchantNameFitsDomain(name: string, domain: string): boolean {
    const brand = domain.split('.')[0].replace(/-/g, '');
    const tokens = name.toLowerCase().replace(/['’]/g, '').replace(/&/g, ' and ').split(/[^a-z0-9]+/).filter(Boolean);
    const startsWithBrand = (list: readonly string[]): boolean => {
        let joined = '';
        for (const token of list) {
            joined += token;
            if (joined === brand) return true;
            if (joined.length >= brand.length) return false;
        }
        return false;
    };
    const lead = tokens[0] === 'the' || tokens[0] === 'www' ? tokens.slice(1) : tokens;
    return [tokens, lead, tokens.filter((t) => t !== 'and')].some(startsWithBrand);
}

/**
 * The merchant name a user may be shown. The model's text comes from an untrusted
 * page, so it stands only when it names the host the link really goes to.
 * Anything else ("Amazon" on cheap-tech.shop) shows that host instead.
 */
function merchantFor(claimed: unknown, url: string): string {
    const domain = registrableDomain(hostOf(url));
    const name = sanitizeFreeText(claimed, MAX_MERCHANT_CHARS);
    if (MERCHANT_BY_DOMAIN[domain]) return MERCHANT_BY_DOMAIN[domain];
    return name && merchantNameFitsDomain(name, domain) ? name : domain;
}

// ── Money ────────────────────────────────────────────────────────────────────

/**
 * Major-unit number (as a model reports it) → integer minor units. Null for
 * anything that is not a finite, positive amount representable in the
 * currency's own precision. Never coerces: "" / null / NaN / 0 / -3 → null.
 */
export function majorToMinor(value: unknown, currency: string): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
    const scaled = value * minorUnitFactor(currency);
    const rounded = Math.round(scaled);
    if (Math.abs(scaled - rounded) > 1e-6) return null; // £4.999 is not a price
    if (!Number.isSafeInteger(rounded) || rounded <= 0) return null;
    return rounded;
}

/** Like majorToMinor but zero is allowed (free delivery, no fees). */
function majorToMinorAllowZero(value: unknown, currency: string): number | null {
    if (value === 0) return 0;
    return majorToMinor(value, currency);
}

interface MoneyToken {
    minor: number;
    /** The marker written next to the amount: "£", "€", "$" or an ISO code; never null here. */
    marker: string;
    /** Where the amount sits in the text, marker included. */
    start: number;
    end: number;
}

const MONEY_RE =
    /(?:(GBP|EUR|USD|CAD|AUD|NZD|CHF|[£€$])\s?)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,3}))?(?:\s?(GBP|EUR|USD|CAD|AUD|NZD|CHF))?(?![\d])/gi;

/**
 * Every amount in `text` that is written WITH a currency marker. Bare numbers
 * ("XM5", "48.99") are ignored on purpose: a price snippet that cannot say its
 * currency is not evidence of one.
 */
export function moneyTokens(text: string, currency: string): MoneyToken[] {
    const decimals = currencyDecimals(currency);
    const factor = minorUnitFactor(currency);
    const out: MoneyToken[] = [];
    for (const m of text.matchAll(MONEY_RE)) {
        const marker = (m[1] ?? m[4] ?? '').toUpperCase();
        if (!marker) continue;
        const whole = Number(m[2].replace(/,/g, ''));
        const fracDigits = m[3] ?? '';
        if (fracDigits.length > decimals) continue;
        const frac = decimals === 0 ? 0 : Number((fracDigits + '0'.repeat(decimals)).slice(0, decimals) || '0');
        const minor = whole * factor + frac;
        if (Number.isSafeInteger(minor) && minor > 0) {
            out.push({ minor, marker, start: m.index, end: m.index + m[0].length });
        }
    }
    return out;
}

function markerFitsCurrency(marker: string, currency: string): boolean {
    switch (marker) {
        case '£': return currency === 'GBP';
        case '€': return currency === 'EUR';
        case '$': return ['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD', 'MXN'].includes(currency);
        default: return marker === currency;
    }
}

/**
 * Does `priceText` actually show `claimedMinor`? ('ok'), show it in another
 * currency ('currency'), or not show it at all ('absent').
 */
export function priceTextSupports(
    priceText: string,
    claimedMinor: number,
    currency: string,
): 'ok' | 'currency' | 'absent' {
    const tokens = moneyTokens(priceText, currency).filter((t) => t.minor === claimedMinor);
    if (tokens.length === 0) return 'absent';
    return tokens.some((t) => markerFitsCurrency(t.marker, currency)) ? 'ok' : 'currency';
}

/**
 * Does the (untrusted) page excerpt really contain the quoted snippet? Used to
 * stop a model "quoting" text that is not on the page. Whitespace/case/markdown
 * emphasis tolerant, otherwise verbatim.
 */
export function snippetAppearsIn(snippet: string, pageText: string): boolean {
    const norm = (s: string) => s.replace(/[*_`\\]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    const needle = norm(snippet);
    if (needle.length < 3) return false;
    return norm(pageText).includes(needle);
}

/** 'verified' only when the provider reported a precise source time within 10 minutes. */
export function verificationFor(
    sourceObservedAt: string | null,
    retrievedAtIso: string,
): OfferVerification {
    if (!sourceObservedAt) return 'price_found';
    const observed = Date.parse(sourceObservedAt);
    const retrieved = Date.parse(retrievedAtIso);
    if (!Number.isFinite(observed) || !Number.isFinite(retrieved)) return 'price_found';
    const age = retrieved - observed;
    // A future timestamp is clock skew or garbage, not freshness.
    return age >= 0 && age <= VERIFIED_MAX_AGE_MS ? 'verified' : 'price_found';
}

/** Provider-reported full timestamps only. A bare date ("2026-11-05") is a publish date, not a page age. */
export function parseProviderTimestamp(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
    // Midnight UTC exactly is a date promoted to a timestamp (the Parallel MCP
    // reports "acquired_at":"2026-11-04T00:00:00Z"), not a measured page age.
    if (/T00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?$/.test(value)) return null;
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

// ── Candidates → offers ──────────────────────────────────────────────────────

/**
 * What the extraction stage hands in. Every field is `unknown` on purpose: it
 * came from a model reading untrusted page text, so each one is validated here.
 * `url` is the SERVER's resolution of a numeric source index, never model text.
 */
export interface RawOfferCandidate {
    provider?: OfferProvider;
    url: unknown;
    merchant?: unknown;
    title?: unknown;
    /** Stable product identity (MPN/GTIN/normalized name) used to dedupe sellers. */
    productKey?: unknown;
    condition?: unknown;
    currency?: unknown;
    /** Major units, as printed on the page. */
    itemPrice?: unknown;
    /** Short verbatim price snippet from the page. */
    priceText?: unknown;
    /** Major units; null/undefined = not found. 0 only with a deliveryText that says so. */
    deliveryPrice?: unknown;
    deliveryText?: unknown;
    /** Known mandatory fees in major units (default 0). Above 0 only with a feesText that shows it. */
    feesPrice?: unknown;
    feesText?: unknown;
    /** Duties / unknown taxes / surcharges not priced → total is incomplete. */
    feesIncomplete?: unknown;
    availability?: unknown;
    isProductPage?: unknown;
    /** 'match' | 'mismatch' | 'unknown' relative to the request. */
    variantMatch?: unknown;
    /** true = page satisfies the must-haves, false = it does not, null = cannot tell. */
    meetsMustHaves?: unknown;
    isAccessory?: unknown;
    isInstallmentOnly?: unknown;
    isAuction?: unknown;
    /** Member-only / voucher / trade-in price rather than the ordinary payable price. */
    conditionalPrice?: unknown;
    /** The model's answer: is this the kind of thing asked for? Unanswered counts as no. */
    isWantedItem?: unknown;
    isAdultProduct?: unknown;
    /** Provider-reported source age (full ISO timestamp), else null. NEVER our own clock. */
    sourceObservedAt?: unknown;
    /** The provider's date for the copy read (YYYY-MM-DD), when it gave one. */
    copyDay?: string | null;
    /** true = the facts were read from a search-result excerpt because the page itself could not be read. */
    fromSearchExcerpt?: boolean;
}

export interface OfferDraft {
    offer: ShoppingOfferV1;
    /** Higher = fits the request better (exact variant, must-haves met). */
    /** How good an offer this is, out of 100. See OFFER_SCORE_POINTS. */
    score: number;
    /** Dedupe identity. */
    key: string;
}

export type NormalizeResult =
    | { kind: 'accepted'; draft: OfferDraft }
    | { kind: 'rejected'; reason: RejectionReason };

const DELIVERY_WORD = '(?:delivery|shipping|postage|p\\s?&\\s?p)';
const DELIVERY_KIND = '(?:uk|gb|mainland|nationwide|standard|economy|home|tracked|courier|express|next[- ](?:working[- ])?day|same[- ]day)';
const DELIVERY_COST_WORD = '(?:\\s+(?:charge|cost|fee|price))?';
const ZERO_AMOUNT = '[£€$]\\s?0(?:\\.0{1,2})?(?![.,]?\\d)';

/** "Free delivery", "FREE standard delivery", "Delivery: Free", "£0.00 delivery". "Free" must sit next to a
 *  delivery word ("Free returns" is about something else), and £0 must be the whole amount ("£0.99" is not). */
const FREE_DELIVERY_RE = new RegExp([
    `\\bfree\\s+(?:${DELIVERY_KIND}\\s+){0,3}${DELIVERY_WORD}\\b`,
    `\\b${DELIVERY_WORD}${DELIVERY_COST_WORD}\\s*(?:is\\s+|[:|–—-]\\s*)?free\\b(?!\\s+(?:returns?|click|collect|exchanges?|gift))`,
    `\\bno\\s+${DELIVERY_WORD}\\s+(?:charge|cost|fee)\\b`,
    `\\b${DELIVERY_WORD}\\s+(?:is\\s+)?included\\b`,
    `(?:^|\\s)${ZERO_AMOUNT}\\s+${DELIVERY_WORD}\\b`,
    `\\b${DELIVERY_WORD}${DELIVERY_COST_WORD}\\s*[:|–—-]?\\s*${ZERO_AMOUNT}`,
].join('|'), 'i');

/** "Free over £50", "free when you spend…": true only above a threshold or for a programme, so not known for this basket. */
const CONDITIONAL_DELIVERY_RE = /\b(?:over|above|spend|orders? (?:of|over|under|below)|when you|if you|minimum|min\.?|from|members?|prime|subscribers?)\b/i;

/** What else makes a "free" claim conditional: "with Plus", "for new customers", "all orders", a footnote star, "50+",
 *  or a denial ("no free delivery"). Delivery only: "£3.99 for standard delivery" is a plain cost. */
const FREE_DELIVERY_CAVEAT_RE = new RegExp(
    '\\b(?:with|for|orders?|plus|customers?|selected?|eligible|qualifying|loyalty|club|trial|code|voucher|coupon|' +
    'not|unavailable|exclud(?:es?|ed|ing)|except|ineligible)\\b|\\*|\\d\\s*\\+|' +
    `\\bno\\b(?!\\s+${DELIVERY_WORD}\\s+(?:charge|cost|fee)\\b)`,
    'i',
);

/** "Delivery from £4.99", "up to £9.99", "estimated", "£3.99 or free", "£2 per item": a bound, a guess or a rate, not the
 *  cost for this basket. Found by the live spot-check (The Range showed "Delivery to: B97 from £4.99"). */
const VARIABLE_DELIVERY_RE = /\b(?:from|starting at|starts at|up to|estimated|est\.?|varies|depending|free|each|per (?:item|unit|product))\b/i;

/** "£3.99 to 6.99", where the second amount has no marker. A day range ("£3.99 - 3-5 days") is not a price range. */
const AMOUNT_RANGE_RE = /[£€$]\s?\d[\d.,]*\s*(?:-|–|—|to)\s*(?:[£€$]\s?\d|\d+\.\d{2}\b)/i;

/** The quoted text proves delivery is free for this basket, with no condition. */
function confirmsFreeDelivery(deliveryText: string, currency: string): boolean {
    const text = deliveryText.replace(/\*\*|__/g, ''); // markdown emphasis is not a footnote star
    return FREE_DELIVERY_RE.test(text) &&
        !CONDITIONAL_DELIVERY_RE.test(text) &&
        !FREE_DELIVERY_CAVEAT_RE.test(text) &&
        moneyTokens(text, currency).length === 0; // a second amount is a threshold or another option
}

/** A charge the shopper can decline is not part of the price. */
const OPTIONAL_FEE_RE = /\b(?:optional|add[- ]?ons?|extras?|upgrades?|warrant(?:y|ies)|installation|if required)\b/i;

/** The quoted text proves this one amount: shown with its currency, no other amount, no bound or condition. */
function confirmsDeliveryAmount(deliveryText: string, minor: number, currency: string): boolean {
    return priceTextSupports(deliveryText, minor, currency) === 'ok' &&
        !VARIABLE_DELIVERY_RE.test(deliveryText) &&
        !CONDITIONAL_DELIVERY_RE.test(deliveryText) &&
        !AMOUNT_RANGE_RE.test(deliveryText) &&
        new Set(moneyTokens(deliveryText, currency).map((t) => t.minor)).size === 1;
}

/** A price labelled RRP / SSP / trade / wholesale is a list or trade figure, not what a shopper pays, and a page
 *  quoting a before-VAT figure anywhere in the snippet is not safe to read a price from.
 *  Found by the live spot-check (rkwltd.com showed "SSP: £13.99" beside "Log In for Trade Price"). */
const NOT_SHOPPER_PRICE_RE = /\b(?:rrp|ssp|msrp|trade|wholesale|list price|suggested|(?:ex|exc|excl|excluding|exclusive(?: of)?|plus|before|without|net of)\.? ?vat|vat (?:excl?\b|excluded|excluding|not included))\b|\+ ?vat\b/i;

/** Words that, right before an amount, make it something other than the price to pay now. */
const QUALIFIER_BEFORE_AMOUNT_RE = new RegExp(
    '(?:\\b(?:from|starting (?:at|from)|starts (?:at|from)|as low as|up to|was|previously|save|saving|you save|pay|deposit|' +
    'down payment|members?(?:[\'’]?s)?(?: (?:only|price|offer|deal))*|club(?:card)? price|(?:payments?|instal?ments?) of|' +
    '\\d+\\s*(?:for|x|×))|[£€$]\\s?\\d[\\d.,]*\\s*(?:-|–|—|to))[\\s:*_(]*$',
    'i',
);

/** The same, right after an amount: "/mo", "per month", "deposit", "+", "off", "- £40". */
const QUALIFIER_AFTER_AMOUNT_RE = new RegExp(
    '^[\\s*_]*(?:\\+|\\/\\s*[a-z0-9]|(?:-|–|—|to)\\s*(?:[£€$]\\s?\\d|\\d+\\.\\d{2}\\b)|x\\s*\\d|' +
    '(?:deposit|down payment|off|per|pcm|pm|p\\/m|monthly|weekly|(?:a|every|each)\\s+(?:month|week|year)|' +
    'for\\s+\\d+\\s+(?:months?|weeks?|years?)|saving|saved|discount|cash\\s?back|voucher|credit|gift card|members?|' +
    'for\\s+(?:\\w+\\s+)?members?|with\\s+(?:trade|code|voucher|card|membership|plus|prime|nectar|clubcard)|' +
    'when you|if you|finance|on finance|trade[- ]in)\\b)',
    'i',
);

const INC_VAT_AFTER_AMOUNT_RE = /^[\s*_)]*(?:inc|incl|including|inclusive(?: of)?)\.? ?vat\b/i;

/**
 * True when no appearance of the claimed amount in `priceText` is a plain price:
 * each has a qualifier beside it ("From £30", "£30/mo"), or another amount in the
 * snippet is the one marked inc VAT ("£41.66 (£49.99 inc VAT)" claiming 41.66).
 * Qualifiers are read beside the amount because the snippet may hold several
 * ("Was £30.00 now £40.00" is fine for 40 and not for 30).
 */
function claimedPriceIsQualified(priceText: string, claimedMinor: number, currency: string): boolean {
    const after = (t: MoneyToken) => priceText.slice(t.end, t.end + 40);
    const tokens = moneyTokens(priceText, currency).filter((t) => markerFitsCurrency(t.marker, currency));
    const plain = tokens.filter((t) =>
        t.minor === claimedMinor &&
        !QUALIFIER_BEFORE_AMOUNT_RE.test(priceText.slice(Math.max(0, t.start - 40), t.start)) &&
        !QUALIFIER_AFTER_AMOUNT_RE.test(after(t)));
    if (plain.length === 0) return true;
    const incVat = tokens.filter((t) => INC_VAT_AFTER_AMOUNT_RE.test(after(t)));
    return incVat.length > 0 && !incVat.some((t) => t.minor === claimedMinor);
}

// ── What makes a good offer ──────────────────────────────────────────────────
//
// Two steps, in this order. Rules first: an offer that fails one is out, however
// good the rest of it looks (normalizeOfferCandidate). Then points: everything
// still in is ranked by the total below. To change what the card favours, change
// these numbers. They add up to 100.

export const OFFER_SCORE_POINTS = {
    /** The page says it is in stock, in words. */
    inStock: 30,
    /** The page's product matches the wanted model, size or colour. */
    rightVariant: 20,
    /** The words asked for are in the product's name, in proportion. */
    titleWords: 20,
    /** The delivery cost is known, so the total is real. */
    deliveryKnown: 15,
    /** How far under the limit it is, in proportion. */
    underLimit: 10,
    /** The page confirms what the user said it must have. */
    meetsMustHaves: 5,
} as const;

export interface OfferScoreInput {
    inStock: boolean;
    variantMatch: boolean;
    meetsMustHaves: boolean;
    deliveryKnown: boolean;
    /** 0 to 1. */
    titleShare: number;
    /** 0 to 1. */
    underLimitShare: number;
}

export function offerScore(o: OfferScoreInput): number {
    const p = OFFER_SCORE_POINTS;
    return (o.inStock ? p.inStock : 0) +
        (o.variantMatch ? p.rightVariant : 0) +
        (o.deliveryKnown ? p.deliveryKnown : 0) +
        (o.meetsMustHaves ? p.meetsMustHaves : 0) +
        p.titleWords * o.titleShare +
        p.underLimit * o.underLimitShare;
}

/** Share of the query's words found in the title, ignoring plurals. */
function queryWordsIn(title: string, query: string): number {
    const stems = queryStems(query);
    if (stems.length === 0) return 0;
    const lower = title.toLowerCase();
    return stems.filter((w) => lower.includes(w)).length / stems.length;
}

/** Never shown, whatever the model says. Page text is not checked: lingerie sites' footers are not the product. */
const ADULT_PRODUCT_RE = /\b(?:blow[- ]?up[- ]?dolls?|sex[- ]?(?:dolls?|toys?)|adult[- ](?:toys?|novelt\w+)|vibrators?|dildos?|fleshlights?|bondage|fetish|butt[- ]?plugs?|cock[- ]?rings?|strap[- ]?ons?)\b/i;

const OFFER_CONDITIONS: readonly OfferCondition[] = ['new', 'refurbished', 'used', 'unknown'];
const AVAILABILITIES: readonly OfferAvailability[] = ['in_stock', 'out_of_stock', 'unknown'];

function conditionAllowed(pref: ConditionPreference, offer: OfferCondition): boolean {
    switch (pref) {
        // New means new. An unlabelled condition is not "new".
        case 'new': return offer === 'new';
        case 'refurbished_ok': return offer === 'new' || offer === 'refurbished';
        case 'used_ok': return offer !== 'unknown';
    }
}

function normalizeKey(text: string): string {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).sort().join(' ');
}

function whyItFitsFor(
    condition: OfferCondition,
    availability: OfferAvailability,
    deliveryMinor: number | null,
    currency: string,
): string {
    const parts: string[] = [];
    if (condition === 'new') parts.push('New');
    else if (condition === 'refurbished') parts.push('Refurbished');
    else if (condition === 'used') parts.push('Used');
    if (availability === 'in_stock') parts.push('In stock');
    if (deliveryMinor === null) parts.push('Delivery not confirmed');
    else if (deliveryMinor === 0) parts.push('Free delivery');
    else parts.push(`${formatMoney(deliveryMinor / minorUnitFactor(currency), currency)} delivery`);
    return parts.join(' · ');
}

/** Words of a title or page, lower case, without a plural "s", for the title check below. */
function titleWords(text: string): string[] {
    return text.normalize('NFKC').replace(INVISIBLE_RE, '').toLowerCase()
        .split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => w.replace(/s$/, ''));
}

/**
 * The title a card may show. The model's title only when the page backs it: every one of its words is
 * in the page text or in Parallel's own page title. Otherwise Parallel's page title, and '' when there
 * is none (the offer is then dropped as not a product page). An injected page cannot put words on the
 * card that the page does not carry ("Call 0800… for 50% off"). Web addresses are taken out either way.
 */
export function supportedTitle(modelTitle: unknown, pageText: string, pageTitle: string | null): string {
    const fallback = withoutWebAddresses(sanitizeFreeText(pageTitle, MAX_TITLE_CHARS));
    const claimed = withoutWebAddresses(sanitizeFreeText(modelTitle, MAX_TITLE_CHARS));
    const words = titleWords(claimed);
    if (words.length === 0) return fallback;
    const onPage = new Set(titleWords(`${pageTitle ?? ''} ${pageText}`));
    return words.every((w) => onPage.has(w)) ? claimed : fallback;
}

/**
 * Validate ONE candidate against the request. Either a fully normalized draft
 * or the single first reason it was rejected.
 */
export function normalizeOfferCandidate(
    c: RawOfferCandidate,
    req: ShoppingRequestV1,
    retrievedAtIso: string,
): NormalizeResult {
    const reject = (reason: RejectionReason): NormalizeResult => ({ kind: 'rejected', reason });

    const url = validateOfferUrl(c.url);
    if (!url) return reject('bad_url');

    if (c.isProductPage !== true) return reject('not_product_page');

    if (ADULT_PRODUCT_RE.test(`${String(c.title ?? '')} ${url}`)) return reject('unsuitable');

    if (c.variantMatch === 'mismatch' || c.isAccessory === true || c.meetsMustHaves === false) {
        return reject('wrong_variant');
    }

    const condition: OfferCondition = OFFER_CONDITIONS.includes(c.condition as OfferCondition)
        ? (c.condition as OfferCondition)
        : 'unknown';
    if (!conditionAllowed(req.condition, condition)) return reject('condition_mismatch');

    const availability: OfferAvailability = AVAILABILITIES.includes(c.availability as OfferAvailability)
        ? (c.availability as OfferAvailability)
        : 'unknown';
    if (availability === 'out_of_stock') return reject('out_of_stock');

    // Each must be stated false. The OpenAI failover's JSON mode does not enforce `required`,
    // so an omitted flag is an unanswered question, not a clean page. Checked after stock:
    // a page rejected before the model read it has no flags and still counts as out of stock.
    if (c.isAdultProduct !== false) return reject('unsuitable');
    // Is this the thing they asked for? The wanted word in its name is not enough:
    // a "Girlfriend Collective" bra is not what "girlfriend" meant.
    if (c.isWantedItem !== true) return reject('wrong_item');
    if (c.isAccessory !== false) return reject('wrong_variant');
    if (c.isInstallmentOnly !== false || c.isAuction !== false) return reject('installment_or_bid');

    // ── Price ────────────────────────────────────────────────────────────────
    const unitMinor = majorToMinor(c.itemPrice, req.currency);
    if (unitMinor === null || c.conditionalPrice !== false) return reject('missing_price');

    const offerCurrency = typeof c.currency === 'string' ? c.currency.trim().toUpperCase() : '';
    if (offerCurrency !== req.currency) return reject('currency_mismatch');

    const priceText = sanitizeFreeText(c.priceText, MAX_PRICE_TEXT_CHARS);
    if (NOT_SHOPPER_PRICE_RE.test(priceText)) return reject('missing_price');
    const support = priceTextSupports(priceText, unitMinor, req.currency);
    if (support === 'currency') return reject('currency_mismatch');
    // The snippet must show the amount we are claiming, with a currency.
    if (support === 'absent') return reject('missing_price');
    if (claimedPriceIsQualified(priceText, unitMinor, req.currency)) return reject('missing_price');

    const itemPriceMinor = unitMinor * req.quantity;

    // ── Delivery and fees ────────────────────────────────────────────────────
    // Delivery counts as known only when the page evidence for it was quoted.
    // Unknown delivery is NOT free delivery.
    const deliveryText = sanitizeFreeText(c.deliveryText, MAX_PRICE_TEXT_CHARS);
    const deliveryClaim = deliveryText ? majorToMinorAllowZero(c.deliveryPrice, req.currency) : null;
    // The quoted delivery text must itself back the figure: a free-delivery
    // phrase for 0, the same amount (with a currency) for anything else.
    const deliveryMinor: number | null =
        deliveryClaim === null
            ? null
            : deliveryClaim === 0
                ? (confirmsFreeDelivery(deliveryText, req.currency) ? 0 : null)
                : confirmsDeliveryAmount(deliveryText, deliveryClaim, req.currency) ? deliveryClaim : null;

    const feesClaim = c.feesPrice === undefined || c.feesPrice === null ? 0 : majorToMinorAllowZero(c.feesPrice, req.currency);
    const feesText = sanitizeFreeText(c.feesText, MAX_PRICE_TEXT_CHARS);
    // A fee needs its own quote, like delivery. The model's number alone never reaches a total.
    const feesRaw = !feesClaim
        ? feesClaim
        : confirmsDeliveryAmount(feesText, feesClaim, req.currency) && !OPTIONAL_FEE_RE.test(feesText) ? feesClaim : null;
    // A fee figure we cannot trust makes the total incomplete, not zero.
    const feesMinor = feesRaw ?? 0;
    // Same as the flags above: no answer about fees is not "no fees".
    const feesUnknown = feesRaw === null || c.feesIncomplete !== false;

    const totalComplete = deliveryMinor !== null && !feesUnknown;
    const totalMinor = deliveryMinor === null ? null : itemPriceMinor + deliveryMinor + feesMinor;

    // The cost we can vouch for so far. Delivery and unknown fees only ever
    // ADD, so if even this misses the range the offer cannot qualify.
    const knownCost = itemPriceMinor + (deliveryMinor ?? 0) + feesMinor;

    if (!withinBounds(knownCost, req.priceMin, req.priceMax)) {
        const overMax =
            req.priceMax !== null &&
            (req.priceMax.inclusive ? knownCost > req.priceMax.minor : knownCost >= req.priceMax.minor);
        return reject(overMax ? 'over_max' : 'under_min');
    }

    // Shown on the card: no web address, whoever wrote it (messaging apps turn "cheap-deals.com" into a link).
    const title = withoutWebAddresses(sanitizeFreeText(c.title, MAX_TITLE_CHARS));
    if (!title) return reject('not_product_page');
    const merchant = merchantFor(c.merchant, url);

    const sourceObservedAt = parseProviderTimestamp(c.sourceObservedAt);
    const productKey = typeof c.productKey === 'string' ? normalizeKey(c.productKey) : '';
    const key = `${productKey || normalizeKey(title)}|${condition}|${req.quantity}`;

    const score = offerScore({
        variantMatch: c.variantMatch === 'match',
        meetsMustHaves: c.meetsMustHaves === true,
        inStock: availability === 'in_stock',
        deliveryKnown: deliveryMinor !== null,
        titleShare: queryWordsIn(title, req.query),
        underLimitShare: req.priceMax ? Math.max(0, 1 - knownCost / req.priceMax.minor) : 0,
    });

    return {
        kind: 'accepted',
        draft: {
            score,
            key,
            offer: {
                id: '',
                provider: c.provider === 'ebay' ? 'ebay' : 'parallel',
                url,
                merchant,
                title,
                condition,
                quantity: req.quantity,
                currency: req.currency,
                itemPriceMinor,
                deliveryMinor,
                feesMinor,
                totalMinor,
                totalComplete,
                availability,
                whyItFits: whyItFitsFor(condition, availability, deliveryMinor, req.currency),
                evidence: {
                    priceText,
                    sourceObservedAt,
                    retrievedAt: retrievedAtIso,
                    ...(c.copyDay ? { copyDay: c.copyDay } : {}),
                    ...(c.fromSearchExcerpt === true ? { source: 'search_excerpt' as const } : {}),
                },
                // A search excerpt has no trustworthy age, whatever the provider says.
                verification: c.fromSearchExcerpt === true ? 'price_found' : verificationFor(sourceObservedAt, retrievedAtIso),
                // Affiliate wrapping happens AFTER ranking and never feeds back into it.
                affiliateUrl: null,
            },
        },
    };
}

// ── Stock: a deterministic check over the page text ──────────────────────────
//
// `in_stock` is a promise to the user, so a model's reading of the page is not
// enough (live eval 2026-11-05: EE said "This is out of stock right now" and
// Gemini reported in stock). This reads the page text itself. It only ever moves
// a claim DOWN: nothing here can turn a page into in_stock on its own.
//
// Real pages are noisy, and every rule below comes from one seen live:
//   - GAME prints "Add to bag" and "Out of stock" side by side on items it sells,
//     so a bare label plus a button proves nothing either way;
//   - EE puts its out-of-stock heading ABOVE the product title, and leaves the
//     "Add to basket" text in the page;
//   - Wilko's template carries "How pre-order works" and "Unavailable for Click &
//     Collect" on in-stock items; Scan has "Notify Me" for price changes;
//   - John Lewis lists options as "+ 8-9 years currently unavailable", so a list
//     item speaks for one option at most, never for the product.

export interface StockSignals {
    /** The page says so in words: "this is out of stock", "gone for now". */
    hardNegative: boolean;
    /** A bare label: "Out of stock", "Sold out", "Notify me", "Pre-order". */
    softNegative: boolean;
    /** The page says so in words: "In stock", "Ready to dispatch", "Only 3 left". */
    explicitPositive: boolean;
    /** Only a buy button. Weak: templates leave these in the text. */
    buttonPositive: boolean;
}

/** Section titles that start other products. */
const OTHER_PRODUCTS_TITLE =
    '(?:related (?:products?|items?|categor(?:y|ies))|you (?:may|might|could) (?:also )?(?:like|love|need)|customers? (?:also|who)|' +
    'people (?:also|who)|also (?:bought|viewed|like)|recently viewed|frequently bought|bought together|similar (?:products|items)|' +
    'more from|complete the look|goes well with|popular searches|my wish ?list|recommended (?:for you|products?|items?|accessories)|recommendations)';

/** A plain line that IS such a title. Short and starting with it, so "Recommended by 98% of customers" does not qualify. */
const OTHER_PRODUCTS_LINE_RE = new RegExp(`^(?:recommended|${OTHER_PRODUCTS_TITLE}\\b[^.!?£]{0,40})\\W*$`, 'i');
/** Inside a sub-heading the title may have words round it ("Our recommended products"). */
const OTHER_PRODUCTS_SUBHEADING_RE = new RegExp(`\\b${OTHER_PRODUCTS_TITLE}\\b`, 'i');
/** Review and site-furniture headings, as the whole heading: a product can be called "Cookies and Cream". */
const SITE_SECTION_HEADING_RE = /^(?:(?:customer|product|verified|user|our|latest|top|all|ratings? (?:and|&))\s+)*(?:reviews?|q ?& ?a|questions? (?:and|&) answers?|faqs?|cookies?(?: policy| settings)?|privacy(?: policy)?|newsletter)(?:\s*\(\d[\d,]*\))?\W*$/i;

const HARD_NEGATIVE_RE = new RegExp([
    "\\b(?:this|item|product|one|it(?:'|’)?s?|is|are)\\s+(?:is\\s+|are\\s+)?(?:currently\\s+|temporarily\\s+|now\\s+)?(?:out of stock|sold out|unavailable)\\b",
    '\\b(?:currently|temporarily|sorry)[,\\s]+(?:[\\w’\']+\\s+){0,3}(?:out of stock|sold out|unavailable)\\b',
    '\\bgone for now\\b',
    '\\bno longer (?:available|stocked|sold|in[- ]stock)\\b',
    '\\b(?:notify|email|e-mail|tell|alert|let)\\s+(?:me|you)\\s+(?:know\\s+)?(?:when|once|if)\\b.{0,30}\\b(?:back|available|in stock|restock)',
    '\\b(?:email|notify)\\s+when\\s+(?:back|available|in stock)\\b',
    '\\bback in stock (?:soon|on|by|from|in|early|mid|late|next|\\d)',
    '\\bawaiting stock\\b',
    '\\bpre[- ]?order\\s+(?:now|today|yours)\\b',
    '\\bavailable (?:to|for) pre[- ]?order\\b',
    '\\bback[- ]?order(?:ed|s)?\\b',
    '\\bdiscontinued\\b',
    // "Stock: 0 in stock", "None in stock", "Not currently in stock".
    '\\bstock\\s*[:=-]\\s*0\\b(?!\\.)',
    '\\b0\\s+(?:in[- ]stock|available|left|remaining)\\b',
    '\\bnone\\s+(?:currently\\s+|left\\s+)?(?:in[- ]stock|available|left)\\b',
    "\\b(?:not|isn(?:'|’)t|aren(?:'|’)t)\\s+(?:currently\\s+|presently\\s+|yet\\s+)?in[- ]stock\\b",
    '\\bno stock\\b',
    // "Due in stock 12 December": a future date is a statement that it is not here now.
    '\\b(?:due|expected|arriving|estimated)\\s+(?:back\\s+)?in(?:to)?[- ]stock\\b',
    '\\bregister\\s+(?:your\\s+)?interest\\b',
].join('|'), 'i');

const SOFT_NEGATIVE_RE = /\b(?:out[- ]of[- ]stock|sold[- ]out|unavailable|not (?:currently |presently )?available|notify me|pre[- ]?order)\b|^coming soon$/i;

/** A negative phrase, for the filter below. */
const NEGATIVE = "(?:out[- ]of[- ]stock|sold[- ]out|unavailable|not (?:currently |presently )?(?:available|in[- ]stock)|none in[- ]stock|0 in[- ]stock)";
/** What may sit between a subject and its negative: "Click & Collect is currently unavailable". */
const SAYS = '\\s*[:–—-]?\\s*(?:(?:is|are)\\s+)?(?:(?:currently|temporarily|now)\\s+)?';
/** Things that can run out without the item running out. */
const NOT_THE_ITEM =
    '(?:click\\s*(?:&|and|\\+)\\s*collect|collection|(?:in[- ])?stores?|pick[- ]?up|' +
    '(?:next|same|named)[- ]day(?: delivery)?|(?:express|saturday|sunday|weekend|evening) delivery|international(?: delivery| shipping)?|' +
    'gift[- ]?(?:wrap(?:ping)?|box|message|receipt)|safe place|delivery driver|substitut\\w+|refunds?|returns?|exchanges?|' +
    'finance|klarna|clearpay|paypal credit|installation|assembly|warranty|insurance|price match)';
/** Words between "unavailable for" and the thing, but never the delivery channel itself or "all stores". */
const FILLER = "(?:(?!delivery\\b|shipping\\b|online\\b|all\\b)[\\w'’&-]+\\s+){0,3}?";

/**
 * Text that uses negative words about something other than this item, cut out of a
 * line before it is read. Each pattern holds the negative AND the words tied to it,
 * so a product called a filter or driver, or an "all sizes" line, is still read, and
 * a real negative elsewhere on the line survives. Applies to negatives only:
 * positives keep the broader NOT_ABOUT_THE_ITEM_RE.
 */
const NOT_THIS_ITEM_RE = new RegExp([
    // A fulfilment option or service: "Click & Collect unavailable", "Gift wrap is unavailable".
    // Never "Delivery and collection unavailable": with delivery gone too, the item cannot be had.
    `(?<!\\b(?:delivery|shipping)\\s(?:and|&|or|\\+)\\s)\\b${NOT_THE_ITEM}${SAYS}${NEGATIVE}`,
    `\\b${NEGATIVE}\\s+(?:for|at|in|from|via|on|with|by)\\s+${FILLER}${NOT_THE_ITEM}\\b`,
    `\\b${NEGATIVE}\\s+(?:near you|nearby)\\b`,
    // Filters and sort controls.
    `\\b(?:hide|exclude|include|show|remove)\\s+(?:all\\s+|the\\s+|only\\s+)?${NEGATIVE}`,
    '\\bfilter by\\b.{0,60}',
    `\\b${NEGATIVE}\\s+(?:items|products)\\b`,
    `\\bin[- ]stock\\s*\\(\\s*\\d[\\d,]*\\s*\\)\\s*[,|/]?\\s*${NEGATIVE}\\s*\\(\\s*\\d[\\d,]*\\s*\\)`,
    `\\b${NEGATIVE}\\s*\\(\\s*[1-9][\\d,]*\\s*\\)`,
    // Policy and explainer text.
    `\\b(?:if|should|when|in the event)\\b.{0,60}?\\b${NEGATIVE}`,
    '\\b(?:how|guide to|about)\\s+pre[- ]?order\\w*',
    '\\b(?:notify me|email me|alert me|tell me|let me know)\\b.{0,50}\\bprice (?:changes?|drops?)\\b',
    // One size or option gone is not the product gone.
    `\\bsize\\s+[a-z0-9][\\w./-]{0,5}${SAYS}${NEGATIVE}`,
    `\\b(?:uk|eu|us)\\s?\\d[\\d.]*${SAYS}${NEGATIVE}`,
    `\\b(?:some|certain|selected|other)\\s+(?:sizes|colou?rs|options)${SAYS}${NEGATIVE}`,
    // Some other, older product.
    '\\b(?:replaces?|replacing|replacement (?:for|of)|successor (?:to|of)|supersedes?|upgrade (?:from|on|to)|compared (?:to|with)|unlike)\\b.{0,40}\\bdiscontinued\\b',
].join('|'), 'gi');

/** Lines not trusted as a POSITIVE about buying this item online now. Deliberately broad: missing a positive
 *  only ever leaves stock unknown, whereas "In stock at Reading store" or a facet count would overstate it. */
const NOT_ABOUT_THE_ITEM_RE = new RegExp([
    'click\\s*(?:&|and|\\+)\\s*collect', '\\bcollection\\b', '\\bin[- ]store\\b', '\\bstores?\\b', '\\bnear(?:by| you)\\b',
    // Filters and sort controls.
    '\\b(?:hide|exclude|include|show|filter)\\b', '\\(\\d+\\)',
    // Policy and explainer text.
    '\\b(?:if|should|when|in the event)\\b.{0,60}\\b(?:out of stock|unavailable|sold out)\\b',
    '\\b(?:how|guide to|about)\\s+pre[- ]?order', '\\bsubstitut', '\\brefund\\b', '\\bsafe place\\b', '\\bdriver\\b',
    '\\bprice changes?\\b', '\\bfinance\\b', '\\bklarna\\b', '\\binternational\\b',
    // One size or option is not the product.
    '\\bsizes?\\b', '\\buk\\s?\\d', '\\beu\\s?\\d',
].join('|'), 'i');

const EXPLICIT_POSITIVE_RE = /\b(?:in[- ]stock|ready to (?:dispatch|ship)|available (?:now|for (?:home )?delivery|to (?:order|buy))|only [1-9]\d* left|[1-9]\d* left in stock|low stock|running low|selling fast|dispatch(?:ed)? (?:today|tomorrow|within)|get it (?:today|tomorrow))\b/i;
/** "Back in stock", "when in stock", "not currently in stock", "due in stock", "0 in stock", "not available to order",
 *  "is it in stock?" contain a positive's words and are not statements that it is. */
const NOT_A_POSITIVE_RE = new RegExp([
    "\\b(?:back|when|once|until|not|no|no longer|if|check(?: if)?|is it|isn(?:'|’)t|aren(?:'|’)t|out of|none|0|zero|due|expected|arriving|estimated)\\s+" +
        "(?:(?:it(?:'|’)?s|currently|presently|yet|back|be|been|now)\\s+){0,2}in[- ]stock\\b",
    "\\b(?:not|no longer|isn(?:'|’)t|never)\\s+(?:(?:currently|presently|yet|now)\\s+){0,2}(?:available|ready|dispatch)",
].join('|'), 'i');
const BUTTON_POSITIVE_RE = /\b(?:add to (?:basket|bag|cart|trolley)|buy (?:it )?now)\b/i;

const MARKDOWN_LINK_RE = /!?\[([^\]]*)\]\([^)]*\)/g;
/** Page text is untrusted: bounding the line bounds what a crafted page can cost these regexes.
 *  Stock and delivery lines are short. */
const MAX_LINE_CHARS = 1_000;

/** Does this heading start something other than this product? A level-1 heading is usually the product's own name. */
function startsOtherSection(title: string, level: number): boolean {
    return OTHER_PRODUCTS_LINE_RE.test(title) ||
        SITE_SECTION_HEADING_RE.test(title) ||
        (level >= 2 && OTHER_PRODUCTS_SUBHEADING_RE.test(title));
}

/** A plain-line title has no level to compare. Treated as a section heading, so a ### card inside it stays skipped. */
const PLAIN_TITLE_LEVEL = 2;

/**
 * Page text as lines, with link targets removed and other-product / review / site
 * sections left out. Only a real heading starts a section ("4.6 stars (120 reviews)"
 * does not), and only a heading at the same level or above ends it, so the cards
 * inside "You may also like" stay out.
 */
export function productPageLines(pageText: string): string[] {
    const lines: string[] = [];
    let skippingLevel = 0; // 0 = not skipping
    for (const raw of pageText.split('\n')) {
        const line = raw.slice(0, MAX_LINE_CHARS).replace(MARKDOWN_LINK_RE, '$1').trim();
        if (!line) continue;
        const heading = /^(#{1,6})\s+(.*)$/.exec(line);
        if (heading) {
            const level = heading[1].length;
            if (!skippingLevel || level <= skippingLevel) {
                skippingLevel = startsOtherSection(heading[2].replace(/[*_`]/g, '').trim(), level) ? level : 0;
            }
        } else if (!skippingLevel && OTHER_PRODUCTS_LINE_RE.test(line.replace(/[*_`]/g, '').trim())) {
            skippingLevel = PLAIN_TITLE_LEVEL;
        }
        if (!skippingLevel) lines.push(line);
    }
    return lines;
}

/** Scan one page's text. Pass the whole page when there is one, not an excerpt. */
export function stockSignals(pageText: string): StockSignals {
    const s: StockSignals = { hardNegative: false, softNegative: false, explicitPositive: false, buttonPositive: false };
    for (const line of productPageLines(pageText)) {
        const aboutTheItem = line.replace(NOT_THIS_ITEM_RE, ' ');
        if (HARD_NEGATIVE_RE.test(aboutTheItem) && !/^[*+-]\s/.test(line)) s.hardNegative = true;
        // A long line is prose (a description, a review), not a stock label.
        else if (line.length <= 80 && SOFT_NEGATIVE_RE.test(aboutTheItem)) s.softNegative = true;
        if (
            !NOT_ABOUT_THE_ITEM_RE.test(line) && EXPLICIT_POSITIVE_RE.test(line) &&
            !NOT_A_POSITIVE_RE.test(line) && !/\bout[- ]of[- ]stock\b/i.test(line)
        ) {
            s.explicitPositive = true;
        }
        if (BUTTON_POSITIVE_RE.test(line)) s.buttonPositive = true;
    }
    return s;
}

/**
 * The availability that may reach the user, given the model's claim and what the
 * page text says. `in_stock` survives only when the model claims it, the page
 * positively says it, and nothing contradicts it.
 *
 *   worded negative, no worded positive   → out_of_stock (a leftover button is not a positive)
 *   bare label, no positive at all        → out_of_stock
 *   negative and a positive               → unknown
 *   no positive on the page               → unknown
 */
export function reconcileAvailability(claim: unknown, s: StockSignals): OfferAvailability {
    if (claim === 'out_of_stock') return 'out_of_stock';
    const positive = s.explicitPositive || s.buttonPositive;
    if (s.hardNegative && !s.explicitPositive) return 'out_of_stock';
    if (s.softNegative && !positive) return 'out_of_stock';
    if (s.hardNegative || s.softNegative) return 'unknown';
    return claim === 'in_stock' && positive ? 'in_stock' : 'unknown';
}

const STOCK_OR_DELIVERY_LINE_RE = /\b(?:deliver(?:y|ed|ies)|postage|shipping|dispatch(?:ed)?|in[- ]stock|out[- ]of[- ]stock|sold[- ]out|unavailable|pre[- ]?order|back[- ]?order)\b/i;

/**
 * Short verbatim lines about stock or delivery from the whole page that the
 * excerpts left out. Excerpts follow the objective and can miss them, and an
 * unconfirmed delivery keeps an offer out of the main list. They are page text
 * like any other: quotes are still checked against what the model was given.
 */
export function stockAndDeliveryLines(fullPageText: string, alreadyShown: string, maxChars: number): string {
    const shown = alreadyShown.toLowerCase();
    const out: string[] = [];
    let used = 0;
    for (const line of productPageLines(fullPageText)) {
        if (line.length > 200 || !STOCK_OR_DELIVERY_LINE_RE.test(line)) continue;
        const key = line.toLowerCase();
        if (shown.includes(key) || out.some((l) => l.toLowerCase() === key)) continue;
        if (used + line.length + 1 > maxChars) break;
        out.push(line);
        used += line.length + 1;
    }
    return out.join('\n');
}

// ── Ranking ──────────────────────────────────────────────────────────────────

function cost(o: ShoppingOfferV1): number {
    return o.totalMinor ?? o.itemPriceMinor + o.feesMinor;
}

function cmpStr(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Deterministic order over finished offers: evidence strength (delivery
 * confirmed, then stock confirmed, then verified over price found), then freshness
 * (provider source time, newest first), then total cost, then stable tie-breakers.
 * Unknown stock always ranks after in stock, whatever else is equal or better.
 * Deliberately reads NO affiliate field: commission must not change order.
 */
export function compareOffers(a: ShoppingOfferV1, b: ShoppingOfferV1): number {
    const evidence = (o: ShoppingOfferV1) =>
        (o.deliveryMinor !== null ? 4 : 0) +
        (o.availability === 'in_stock' ? 2 : 0) +
        (o.verification === 'verified' ? 1 : 0);
    const e = evidence(b) - evidence(a);
    if (e !== 0) return e;

    const ta = a.evidence.sourceObservedAt ? Date.parse(a.evidence.sourceObservedAt) : -Infinity;
    const tb = b.evidence.sourceObservedAt ? Date.parse(b.evidence.sourceObservedAt) : -Infinity;
    if (ta !== tb) return tb > ta ? 1 : -1;

    const c = cost(a) - cost(b);
    if (c !== 0) return c;

    return cmpStr(a.merchant, b.merchant) || cmpStr(a.url, b.url) || cmpStr(a.title, b.title);
}

export function rankOffers(offers: readonly ShoppingOfferV1[]): ShoppingOfferV1[] {
    return [...offers].sort(compareOffers);
}

function compareDrafts(a: OfferDraft, b: OfferDraft): number {
    // A complete total always beats an incomplete one as the representative of a variant.
    if (a.offer.totalComplete !== b.offer.totalComplete) return a.offer.totalComplete ? -1 : 1;
    if (a.score !== b.score) return b.score - a.score;
    return compareOffers(a.offer, b.offer);
}

// ── Selection ────────────────────────────────────────────────────────────────

export interface SelectionResult {
    offers: ShoppingOfferV1[];
    unconfirmedDelivery: ShoppingOfferV1[];
    rejectedCounts: Partial<Record<RejectionReason, number>>;
}

/**
 * Candidates in, the contract's two lists out. `offers` holds only complete
 * totals inside the range (≤4, ranked); `unconfirmedDelivery` holds offers
 * whose known cost is in range but whose total is not confirmable (≤2).
 * Nothing is added to fill either list.
 */
/** True when a copy's date is more than `maxDays` before today (UTC). No date says nothing either way. */
export function copyIsTooOld(acquiredDay: string | null, nowIso: string, maxDays: number): boolean {
    if (!acquiredDay) return false;
    const copy = Date.parse(`${acquiredDay}T00:00:00Z`);
    const today = Date.parse(`${nowIso.slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(copy) || !Number.isFinite(today)) return false;
    return today - copy > maxDays * 86_400_000;
}

/** Offers one shop may hold ahead of another shop's. */
const MAX_LEADING_PER_SHOP = 2;

/** Best first, but a shop's third offer waits behind every other shop's, so the list is a choice. Nothing is dropped. */
function spreadAcrossShops(drafts: readonly OfferDraft[]): OfferDraft[] {
    const seen = new Map<string, number>();
    const leading: OfferDraft[] = [];
    const rest: OfferDraft[] = [];
    for (const d of drafts) {
        const shop = hostOf(d.offer.url).replace(/^www\./, '');
        const count = (seen.get(shop) ?? 0) + 1;
        seen.set(shop, count);
        (count <= MAX_LEADING_PER_SHOP ? leading : rest).push(d);
    }
    return [...leading, ...rest];
}

export function selectOffers(
    candidates: readonly RawOfferCandidate[],
    req: ShoppingRequestV1,
    retrievedAtIso: string,
): SelectionResult {
    const rejectedCounts: Partial<Record<RejectionReason, number>> = {};
    const bump = (r: RejectionReason) => { rejectedCounts[r] = (rejectedCounts[r] ?? 0) + 1; };

    // Accepted drafts, one per variant identity / page. When a new draft shares
    // a variant key or exact URL with ones already kept, only the best usable
    // offer survives and the rest are counted as duplicates.
    let kept: OfferDraft[] = [];
    for (const cand of candidates) {
        const res = normalizeOfferCandidate(cand, req, retrievedAtIso);
        if (res.kind === 'rejected') { bump(res.reason); continue; }
        const d = res.draft;
        // Same name and price at the same shop is one choice, even on two pages (colours, sizes).
        const sameListing = (k: OfferDraft) =>
            hostOf(k.offer.url) === hostOf(d.offer.url) &&
            normalizeKey(k.offer.title) === normalizeKey(d.offer.title) &&
            k.offer.itemPriceMinor === d.offer.itemPriceMinor;
        const clashes = kept.filter((k) => k.key === d.key || k.offer.url === d.offer.url || sameListing(k));
        if (clashes.length === 0) { kept.push(d); continue; }
        const winner = [...clashes, d].sort(compareDrafts)[0];
        for (let i = 0; i < clashes.length; i++) bump('duplicate');
        kept = kept.filter((k) => !clashes.includes(k));
        kept.push(winner);
    }

    const unique = [...kept].sort(compareDrafts);

    const complete = unique.filter((d) => d.offer.totalComplete);
    const incomplete = unique.filter((d) => !d.offer.totalComplete);

    const offers = spreadAcrossShops(complete).slice(0, MAX_OFFERS);
    const unconfirmed = spreadAcrossShops(incomplete).slice(0, MAX_UNCONFIRMED_DELIVERY);

    let n = 0;
    const label = (d: OfferDraft): ShoppingOfferV1 => ({ ...d.offer, id: `o${++n}` });
    return {
        offers: offers.map(label),
        unconfirmedDelivery: unconfirmed.map(label),
        rejectedCounts,
    };
}

// ── Choosing which pages to spend an Extract call on ─────────────────────────

/**
 * Retailers whose product pages Parallel could not read in the 2026-11-05 live
 * eval (HTTP errors / bot walls, or timeouts on every attempt). An Extract call
 * on them only burns the time budget, so they are never read: the pipeline uses
 * their search-result excerpt instead (labelled `search_excerpt`). Matched on the
 * registrable host and any subdomain.
 */
export const READ_BLOCKED_HOSTS: readonly string[] = [
    'amazon.co.uk', 'amazon.com', 'tesco.com', 'ocado.com', 'selfridges.com', 'argos.co.uk',
    // 403 or a timeout on every read, 2026-11-05 (eBay: 1 of 22).
    'ryman.co.uk', 'waterstones.com', 'musicmagpie.co.uk', 'ebay.co.uk', 'hmv.com',
    'blacks.co.uk', 'gooutdoors.co.uk', 'foyles.co.uk', 'chemistdirect.co.uk',
];

/** Mostly timed out or refused when read (2026-11-05), or worked and then stopped
 *  (Currys 3 of 3, then 1 of 32). Not blocked: read last, so they do not hold a slot
 *  while a retailer that answers waits. */
export const SLOW_READ_HOSTS: readonly string[] = [
    'very.co.uk', 'next.co.uk', 'backmarket.co.uk', 'smythstoys.com', 'jdsports.co.uk', 'screwfix.com',
    'currys.co.uk', 'boots.com', 'superdrug.com', 'sportsdirect.com', 'johnlewis.com',
];

/** Answered nearly every read with a priced page (2026-11-05). Read first. */
export const FAST_READ_HOSTS: readonly string[] = [
    'box.co.uk', 'overclockers.co.uk', 'laptopsdirect.co.uk', 'appliancesdirect.co.uk', 'scan.co.uk',
    'mobilephonesdirect.co.uk', 'robertdyas.co.uk', 'diy.com', 'wickes.co.uk', 'toolstation.com',
    'bmstores.co.uk', 'wayfair.co.uk', 'decathlon.co.uk', 'groceries.morrisons.com',
];

function hostMatches(url: string, hosts: readonly string[]): boolean {
    const h = hostOf(url);
    return hosts.some((b) => h === b || h.endsWith(`.${b}`));
}

/**
 * What a single product URL looks like on big retailers, whose search results are
 * mostly category pages (Decathlon /vc/, John Lewis /browse/, Screwfix /c/). A URL
 * on one of these hosts that does not fit is never read. Checked 2026-11-05.
 */
const PRODUCT_PATH_BY_HOST: readonly (readonly [string, RegExp])[] = [
    ['johnlewis.com', /\/p\d+/],
    ['currys.co.uk', /^\/products\//],
    ['argos.co.uk', /^\/product\//],
    ['diy.com', /\.prd$/],
    ['very.co.uk', /\.prd$/],
    ['decathlon.co.uk', /\/p\//],
    ['screwfix.com', /^\/p\//],
    ['mountainwarehouse.com', /^\/p\//],
    ['ao.com', /^\/product\//],
    ['scan.co.uk', /^\/products\//],
    ['wilko.com', /\/p\/\d+/],
    ['ebay.co.uk', /^\/itm\//],
];

/**
 * Search, category, collection and listing URLs are never single product pages,
 * whatever the model says. (Live: an Amazon `/s?k=` search page was accepted as
 * a product with "free delivery".) Amazon products need a /dp/ or /gp/product/ path.
 */
export function looksLikeNonProductUrl(rawUrl: string): boolean {
    let u: URL;
    try { u = new URL(rawUrl); } catch { return true; }
    const path = u.pathname.toLowerCase();
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (/(^|\.)amazon\.[a-z.]+$/.test(host)) return !/\/(?:dp|gp\/product|gp\/aw\/d)\//.test(path);
    // Business shops list prices before VAT, for accounts: not a shopper's price or page.
    if (host.startsWith('business.')) return true;
    for (const [site, product] of PRODUCT_PATH_BY_HOST) {
        if (host === site || host.endsWith(`.${site}`)) return !product.test(path);
    }
    if (u.searchParams.has('q') || u.searchParams.has('k') || u.searchParams.has('s') || u.searchParams.has('search')) return true;
    if (/\/(?:search|browse|categor(?:y|ies)|list|results)(?:\/|$)/.test(path)) return true;
    if (/\/c\/[a-z0-9-]+\/?$/.test(path)) return true;
    // Shopify collection pages; /collections/x/products/y IS a product.
    if (/\/collections?\/[^/]+\/?$/.test(path)) return true;
    return false;
}

export function isReadBlockedHost(url: string): boolean {
    const h = hostOf(url).replace(/^www\./, '');
    return READ_BLOCKED_HOSTS.some((b) => h === b || h.endsWith(`.${b}`));
}

/** What the first (search-excerpt) extraction pass proposes for one source. */
export interface SearchStageCandidate {
    /** Numeric index into the sources list. The model never supplies a URL. */
    sourceIndex?: unknown;
    /** Short verbatim price snippet from that source's excerpt. */
    priceText?: unknown;
    /** Major units. */
    price?: unknown;
    currency?: unknown;
    looksLikeProductPage?: unknown;
}

/** How much a source is worth reading first. Reads are the slow, limited part. */
function readPriority(url: string, priced: boolean, excerpt: string): number {
    const signals = stockSignals(excerpt);
    return (priced ? 2 : 0) +
        (hostMatches(url, FAST_READ_HOSTS) ? 1 : 0) -
        (hostMatches(url, SLOW_READ_HOSTS) ? 3 : 0) -
        (signals.hardNegative ? 2 : 0);
}

/**
 * Cheap screen before paying for page extraction. The index must be real and the
 * URL must look like a product. A result that DOES show a price must quote it
 * from its excerpt, in the right currency, and not already exceed the cap
 * (delivery only ever adds). A result whose excerpt shows no price may still be
 * read: search excerpts are short and often miss it, and nothing is proven here
 * anyway, because every shown price comes from the page read.
 *
 * Returns up to `max` source indices in reading order: most promising first, one
 * per retailer before any second page from the same shop.
 */
export function pickPagesToVerify(
    candidates: readonly SearchStageCandidate[],
    sources: readonly { url: string; text: string }[],
    req: ShoppingRequestV1,
    max: number,
    /** Hosts / URLs the caller will not read (e.g. isReadBlockedHost): never spend a slot on them. */
    skip?: (url: string) => boolean,
): number[] {
    const eligible: { idx: number; priority: number }[] = [];
    for (const c of candidates) {
        const idx = c.sourceIndex;
        if (typeof idx !== 'number' || !Number.isInteger(idx) || idx < 0 || idx >= sources.length) continue;
        if (eligible.some((e) => e.idx === idx)) continue;
        if (c.looksLikeProductPage !== true) continue;
        const src = sources[idx];
        if (!src.text.trim()) continue;
        if (!validateOfferUrl(src.url)) continue;
        if (looksLikeNonProductUrl(src.url)) continue;
        if (skip?.(src.url)) continue;
        const priceClaimed = (c.price !== null && c.price !== undefined) || !!sanitizeFreeText(c.priceText, MAX_PRICE_TEXT_CHARS);
        if (priceClaimed) {
            const currency = typeof c.currency === 'string' ? c.currency.trim().toUpperCase() : '';
            if (currency !== req.currency) continue;
            const minor = majorToMinor(c.price, req.currency);
            if (minor === null) continue;
            const text = sanitizeFreeText(c.priceText, MAX_PRICE_TEXT_CHARS);
            if (!text || !snippetAppearsIn(text, src.text)) continue;
            if (priceTextSupports(text, minor, req.currency) !== 'ok') continue;
            const max$ = req.priceMax;
            if (max$ && (max$.inclusive ? minor * req.quantity > max$.minor : minor * req.quantity >= max$.minor)) continue;
        }
        eligible.push({ idx, priority: readPriority(src.url, priceClaimed, src.text) });
    }
    // Array.prototype.sort is stable: equal priorities keep the search's order.
    const ordered = eligible.sort((a, b) => b.priority - a.priority).map((e) => e.idx);
    const picked: number[] = [];
    const hosts = new Set<string>();
    for (const idx of ordered) {
        const h = hostOf(sources[idx].url);
        if (hosts.has(h)) continue;
        hosts.add(h);
        picked.push(idx);
        if (picked.length >= max) return picked;
    }
    for (const idx of ordered) {
        if (picked.length >= max) break;
        if (!picked.includes(idx)) picked.push(idx);
    }
    return picked;
}

// ── Quota ────────────────────────────────────────────────────────────────────

/** Hard daily ceiling for Pro users, who consume_free_action does not meter. */
export const PRO_DAILY_SEARCH_CEILING = 100;

/** Searches per UTC day across every user: the most a runaway or scripted client can spend. */
export const GLOBAL_DAILY_SEARCH_CEILING = 2_000;

/** consume_free_action answers an unmetered (Pro) user with a huge cap and no spend. */
export function isUnmeteredQuota(quota: unknown, freeCap: number): boolean {
    const cap = (quota as { cap?: unknown } | null | undefined)?.cap;
    return typeof cap === 'number' && cap > freeCap;
}

export type QuotaVerdict = 'metered' | 'unmetered' | 'denied' | 'unavailable';

/**
 * What a consume_free_action result means. It returns one row, so no row (or a row
 * without a boolean answer) is a failed check, never permission to spend.
 */
export function quotaVerdict(data: unknown, freeCap: number): QuotaVerdict {
    const quota = (Array.isArray(data) ? data[0] : data) as { allowed?: unknown } | null | undefined;
    if (quota?.allowed === false) return 'denied';
    if (quota?.allowed !== true) return 'unavailable';
    return isUnmeteredQuota(quota, freeCap) ? 'unmetered' : 'metered';
}

/** What a rate_limit_hit result means. Anything but a clean boolean is a failed check. */
export function ceilingVerdict(result: { data: unknown; error: unknown }): 'allowed' | 'denied' | 'unavailable' {
    if (result.error || typeof result.data !== 'boolean') return 'unavailable';
    return result.data ? 'allowed' : 'denied';
}

// ── Listing pages ────────────────────────────────────────────────────────────

const PRODUCT_URL_MARKER = /\/(?:products?|p|dp|item|itm)\/|\/p\d+(?:[/?]|$)|\.prd\b/i;
const PAGED_URL = /\/page\/\d+\/?$|[?&]page=\d/i;
const BUY_BUTTON = /add to (?:basket|bag|cart|trolley)/gi;
const LISTING_CONTROL = /sort by|filter by|\bfilters\b|showing \d|\d+ (?:results|products|items)\b/gi;
const PRICE_TEXT = /£\s?\d[\d,]*(?:\.\d\d)?/g;

/**
 * True for a category, search or brand page rather than one product. Thresholds
 * come from 29 real pages (4 listings, 25 products): 6+ buy buttons, or 15+
 * different prices alongside sort and filter controls. A URL that names a product
 * is trusted, because related-item rails push real product pages over both.
 */
export function looksLikeListingPage(url: string, text: string): boolean {
    let path: string;
    try {
        const u = new URL(url);
        path = u.pathname + u.search;
    } catch {
        return false;
    }
    if (PAGED_URL.test(path)) return true;
    if (PRODUCT_URL_MARKER.test(path)) return false;
    const buyButtons = text.match(BUY_BUTTON)?.length ?? 0;
    const controls = text.match(LISTING_CONTROL)?.length ?? 0;
    const prices = new Set(text.match(PRICE_TEXT)?.map((p) => p.replace(/\s/g, ''))).size;
    return buyButtons >= 6 || (prices >= 15 && controls >= 3);
}

// ── Category pages: a way to find products, never proof of anything ──────────
//
// Ask for something broad ("shoes") and search returns category pages, which can
// never be offers. Live 2026-11-05 that left 0-1 products to read and an empty card.
// But those pages list real products: one read gives dozens of names, prices and
// links. So a category page is mined for product LINKS and each link is then read
// and checked like any other page. The price beside a link only decides whether the
// link is worth a read; what the user sees always comes from the product's own page.

/** Link text is bounded so a crafted page cannot make this regex expensive. */
const PAGE_LINK_RE = /\[([^\]]{0,400})\]\((https:\/\/[^)\s]{1,400})\)/g;
/** Prices sit within a card of their link; further away belongs to the next card. */
const MAX_PRICE_GAP_CHARS = 300;
/** Links that are site furniture even with a price nearby ("Shop boots from £49.99"). */
const SITE_LINK_RE = /\/(?:wishlist|account|login|basket|cart|checkout|stores?|help|faqs?|delivery|returns|pages|blogs?|gift-?cards?)(?:\/|$)/i;
const LINK_TEXT_NOISE_RE = /\b(?:add to (?:the )?(?:wishlist|basket|bag|cart)|quick (?:buy|view)|new in|online only)\b/gi;

export interface HarvestedProduct {
    url: string;
    title: string;
    /** The price shown beside the link. A filter for what to read, never shown to the user. */
    priceText: string;
}

function sameShop(a: string, b: string): boolean {
    const bare = (u: string) => hostOf(u).replace(/^www\./, '');
    return bare(a) === bare(b);
}

/** Lowest price in the text: a card can print "was" and "now", and either may be in range. */
function lowestPriceMinor(text: string, currency: string): number | null {
    const minors = moneyTokens(text, currency)
        .filter((t) => markerFitsCurrency(t.marker, currency))
        .map((t) => t.minor);
    return minors.length > 0 ? Math.min(...minors) : null;
}

/** Product links on a category page that are priced within the request's range. Page order is kept. */
export function harvestListingProducts(
    pageText: string,
    listingUrl: string,
    req: ShoppingRequestV1,
    max: number,
): HarvestedProduct[] {
    const links = [...pageText.matchAll(PAGE_LINK_RE)].map((m) => ({
        text: m[1],
        url: validateOfferUrl(m[2]),
        start: m.index ?? 0,
        end: (m.index ?? 0) + m[0].length,
    }));
    const found = new Map<string, HarvestedProduct>();
    for (let i = 0; i < links.length && found.size < max; i++) {
        const link = links[i];
        if (!link.url || found.has(link.url)) continue;
        if (!sameShop(link.url, listingUrl) || isSamePage(link.url, listingUrl)) continue;
        if (looksLikeNonProductUrl(link.url) || SITE_LINK_RE.test(new URL(link.url).pathname)) continue;

        // A card repeats its link (image, then name), so look past every copy of it.
        let last = i;
        while (links[last + 1]?.url === link.url) last++;
        const nextStart = links[last + 1]?.start ?? pageText.length;
        const after = pageText.slice(links[last].end, Math.min(nextStart, links[last].end + MAX_PRICE_GAP_CHARS));
        const cardText = links.slice(i, last + 1).map((l) => l.text).join(' ');
        const priced = `${cardText} ${after}`;
        const minor = lowestPriceMinor(priced, req.currency);
        // No price beside it means navigation, not a product.
        if (minor === null) continue;
        if (!withinBounds(minor * req.quantity, req.priceMin, req.priceMax)) continue;

        const named = links.slice(i, last + 1).map((l) => l.text).sort((a, b) => b.length - a.length)[0] ?? '';
        const title = sanitizeFreeText(named.replace(LINK_TEXT_NOISE_RE, ' '), MAX_TITLE_CHARS);
        if (!title) continue;
        found.set(link.url, { url: link.url, title, priceText: sanitizeFreeText(after, MAX_PRICE_TEXT_CHARS) });
    }
    return [...found.values()];
}

/** Words of the query worth matching, without a plural "s": "shoes" finds "Men's Shoe Sale". */
function queryStems(query: string): string[] {
    return query.toLowerCase().split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length >= 3)
        .map((w) => w.replace(/s$/, ''));
}

/** Is this category page about what was asked for? Any word will do: the product read judges the rest. */
export function listingMatchesQuery(url: string, title: string | null, query: string): boolean {
    const haystack = `${title ?? ''} ${url}`.toLowerCase();
    return queryStems(query).some((w) => haystack.includes(w));
}

/** "/headphones" for a headphones search: a page named after the item is a category, whatever it prints. */
export function urlIsNamedAfterQuery(url: string, query: string): boolean {
    let path: string;
    try { path = new URL(url).pathname; } catch { return false; }
    const slug = path.split('/').filter(Boolean).pop();
    if (!slug) return false;
    const stems = queryStems(query);
    const words = slug.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => w.replace(/s$/, ''));
    return stems.length > 0 && words.every((w) => stems.includes(w)) && stems.every((w) => words.includes(w));
}

/** Category pages worth a read, best first: one per shop, none that cannot be read or are slow to. */
export function pickListingsToRead<T extends { url: string; title: string | null }>(
    pages: readonly T[],
    query: string,
    max: number,
    alreadyRead: ReadonlySet<string> = new Set(),
): T[] {
    const eligible = pages.filter((p) =>
        !isReadBlockedHost(p.url) && !hostMatches(p.url, SLOW_READ_HOSTS) && listingMatchesQuery(p.url, p.title, query));
    const ranked = [...eligible].sort((a, b) => Number(hostMatches(b.url, FAST_READ_HOSTS)) - Number(hostMatches(a.url, FAST_READ_HOSTS)));
    const hosts = new Set(alreadyRead);
    const out: T[] = [];
    for (const p of ranked) {
        const h = hostOf(p.url);
        if (hosts.has(h)) continue;
        hosts.add(h);
        out.push(p);
        if (out.length >= max) break;
    }
    return out;
}

/** How soon a harvested link should be read: same scale as the search's own candidates. */
export function harvestedReadPriority(url: string): number {
    return readPriority(url, true, '');
}
