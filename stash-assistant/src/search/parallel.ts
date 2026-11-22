// Ported from supabase/functions/_shared/parallelClient.ts at 1b789c56 (task 9.5). Changes from the app: Node imports, and
// postJson / parsePages / MAX_SEARCH_EXCERPT_CHARS are exported so src/search/grocery.ts can send its own allowlisted bodies.
// Response shapes re-checked live by the orchestrator on 12 Nov 2026: search returns {search_id, results:[{url, title,
// publish_date, excerpts}], warnings, usage, ...}; extract returns {extract_id, results:[{url, title, publish_date, excerpts,
// full_content, acquired_at}], errors, warnings}. Tests never call it for real (test/setup.ts makes the global fetch throw).
//
// Thin, testable client for Parallel's Search and Extract APIs. The API key and
// the fetch implementation are PARAMETERS, so tests drive it with a mock and
// no env or network is touched here.
//
// ── Request/response shapes (confirmed 2026-11-05 from docs.parallel.ai) ─────
//
//   POST https://api.parallel.ai/v1/search            header  x-api-key
//     body: { search_queries: string[] (REQUIRED, 3–6 word queries),
//             objective?: string, mode?: 'turbo'|'fast'|'basic'|'advanced',
//             max_chars_total?: int,
//             advanced_settings?: { location?: 'gb'…, max_results?: int (≤20),
//                                   excerpt_settings?, fetch_policy?, source_policy? } }
//     200:  { search_id, results: [{ url, title, publish_date: 'YYYY-MM-DD'|null,
//             excerpts: string[] }], warnings, usage, session_id }
//     Pages: docs.parallel.ai/search/search-quickstart.md,
//            docs.parallel.ai/search/advanced-search-settings.md,
//            docs.parallel.ai/api-reference/search/search.md (OpenAPI).
//
//   POST https://api.parallel.ai/v1/extract
//     body: { urls: string[] (≤20 documented; we send ≤4), objective?, search_queries?,
//             max_chars_total?,
//             advanced_settings?: { fetch_policy?: { max_age_seconds (min 600),
//                                                    timeout_seconds,
//                                                    disable_cache_fallback },
//                                   excerpt_settings?: { max_chars_per_result },
//                                   full_content?: bool|{…} } }
//     v1 bodies are strict (additionalProperties:false): v1beta top-level
//     `excerpts` / `full_content` / `fetch_policy` return 422, so they are never sent.
//     200:  { extract_id, results: [{ url, title, publish_date, excerpts, full_content? }],
//             errors: [{ url, error_type, http_status_code, content }], warnings, usage }
//     Pages: docs.parallel.ai/extract/extract-quickstart.md,
//            docs.parallel.ai/extract/advanced-extract-settings.md,
//            docs.parallel.ai/api-reference/extract/extract.md (OpenAPI).
//
// ── Assumptions (NOT in the public OpenAPI, flagged here) ────────────────────
//
//  * Error statuses: the OpenAPI documents only 422 ({type:'error', error:{ref_id,
//    message}}). 401/403 (bad key), 402 (billing/credits) and 429 (rate limit,
//    default 600 req/min per product — rate-limits.md) are mapped by convention.
//  * Page age: the public v1 extract schema has NO "fetched at" field;
//    `publish_date` is the page's PUBLISH date (date-only) and is never used as
//    price freshness. We read an optional full-timestamp `acquired_at` (seen on
//    the Parallel MCP's fetch output) if the API ever returns it; without it
//    nothing can be 'verified' (see shoppingOffers.verificationFor).
//
// ── Privacy ──────────────────────────────────────────────────────────────────
//
// The ONLY data that leaves in a payload is built by buildSearchPayload /
// buildExtractPayload from an explicit allowlist (sanitized query, must-haves,
// condition, price range, country/currency). No user id, balance or chat text
// can be added by a caller, because the builders read named fields only.

import { homeMarket } from '../bank/markets';
import { currencyDecimals, formatMoney, minorUnitFactor } from './money';
import {
    MAX_MUST_HAVES,
    MAX_MUST_HAVE_CHARS,
    MAX_QUERY_CHARS,
    parseProviderTimestamp,
    sanitizeFreeText,
    validateOfferUrl,
} from './offers';
import type { ConditionPreference, PriceBound } from './contract';
import { MAX_MUST_HAVE_WORDS, MAX_QUERY_WORDS, looksLikeInstruction, productWords } from './queryGuard';

/** The only place a Parallel request goes. Fixed in code: no option, environment value or chat text can change it (A5). */
export const PARALLEL_BASE_URL = 'https://api.parallel.ai';
/** The only paths a request may name. */
const PARALLEL_PATHS: ReadonlySet<string> = new Set(['/v1/search', '/v1/extract']);
/** Results per search call. `fast` mode is $0.001 for the first 10 results and
 *  $0.001 for EACH result after that, so three 10-result calls with different
 *  scopes ($0.003) find more, and cost less, than one 15-result call ($0.006). */
export const MAX_SEARCH_RESULTS = 10;
export const MAX_EXTRACT_URLS = 4;
/** Documented minimum for fetch_policy.max_age_seconds is 600 (10 minutes). */
export const EXTRACT_MAX_AGE_SECONDS = 600;

/** Whole-page text kept for the deterministic stock check. Excerpts are chosen by
 *  relevance to the objective, so they can leave out the one line that says a
 *  product is out of stock. Same price per URL; never sent to Gemini whole. */
export const EXTRACT_FULL_CONTENT_CHARS = 30000;

/**
 * Where a search looks. 'open' is the whole web. The other two are restricted to
 * major UK retailers: the open web's top 10 is mostly small shops (live eval
 * 2026-11-05), and this is what brings Currys, B&Q, Decathlon and friends in.
 * The split keeps one big catalogue from taking all ten results. Chosen by whether
 * Extract can really read them (see the eval doc), so eBay, Argos and Amazon are
 * not here. Public retailer names, not user data: nothing about the user is added.
 */
export type SearchScope = 'open' | 'retail_tech_home' | 'retail_general' | 'retail_fashion';

export const RETAILER_DOMAINS: Readonly<Record<Exclude<SearchScope, 'open'>, readonly string[]>> = {
    retail_tech_home: [
        'box.co.uk', 'scan.co.uk', 'overclockers.co.uk', 'laptopsdirect.co.uk', 'appliancesdirect.co.uk',
        'ebuyer.com', 'game.co.uk', 'mobilephonesdirect.co.uk', 'currys.co.uk', 'johnlewis.com', 'ao.com',
        'robertdyas.co.uk',
    ],
    retail_general: [
        'diy.com', 'wickes.co.uk', 'toolstation.com', 'bmstores.co.uk', 'wayfair.co.uk', 'dunelm.com',
        'decathlon.co.uk', 'halfords.com', 'matalan.co.uk', 'mountainwarehouse.com', 'groceries.morrisons.com',
        'superdrug.com', 'boots.com', 'wilko.com', 'sportsdirect.com',
    ],
    // Clothes and shoes had no list at all, so "shoes" went looking at Box and Screwfix's
    // neighbours. Only shops whose pages Parallel read live, 2026-11-05: Schuh and Hotter
    // answer 403; Office, ASOS, New Look, TK Maxx, Footasylum and adidas time out.
    retail_fashion: [
        'clarks.com', 'pavers.co.uk', 'skechers.co.uk', 'matalan.co.uk', 'marksandspencer.com',
        'decathlon.co.uk', 'mountainwarehouse.com', 'shoezone.com',
    ],
};

const MAX_EXCERPTS_PER_RESULT = 6;
/** Search excerpts are short snippets (~1.3k chars live). */
export const MAX_SEARCH_EXCERPT_CHARS = 2500;
/** Extract excerpts are the page body. Live 2026-11-05: Parallel returned 4.5k-8k
 *  chars per page for max_chars_per_result 4500-12000, and delivery / stock
 *  lines sit towards the END, so cutting at the search limit (2500) threw away
 *  the evidence pass 2 needs. Keep what we asked for; the pipeline still caps
 *  what it sends to Gemini (shoppingPipeline MAX_PAGE_CHARS). */
export const EXTRACT_EXCERPT_CHARS = 6000;

// ── Payload builders (allowlist) ─────────────────────────────────────────────

/** The only fields a Parallel payload may be derived from. */
export interface ParallelQueryInput {
    query: string;
    mustHaves: readonly string[];
    condition: ConditionPreference;
    priceMin: PriceBound | null;
    priceMax: PriceBound | null;
    currency: string;
    country: string;
}

interface CleanInput {
    query: string;
    mustHaves: string[];
    condition: ConditionPreference;
    priceMin: PriceBound | null;
    priceMax: PriceBound | null;
    currency: string;
    country: string;
}

function cleanBound(b: unknown): PriceBound | null {
    if (!b || typeof b !== 'object') return null;
    const { minor, inclusive } = b as { minor?: unknown; inclusive?: unknown };
    if (typeof minor !== 'number' || !Number.isSafeInteger(minor) || minor <= 0) return null;
    return { minor, inclusive: inclusive === true };
}

/**
 * Security run A1: product words only (queryGuard.productWords), whatever the caller did. Text that looks like an instruction to the
 * model is '' (never sent). SAFE DIRECTION: '' means nothing of it leaves.
 */
export function payloadWords(value: unknown, maxChars: number, maxWords: number): string {
    const text = sanitizeFreeText(value, maxChars);
    if (!text || looksLikeInstruction(value)) return '';
    return productWords(text, maxWords, maxChars);
}

/** Re-read ONLY the allowed fields, re-sanitizing text. Extra keys are never looked at. */
function cleanInput(input: ParallelQueryInput): CleanInput {
    const mustHaves: string[] = [];
    if (Array.isArray(input.mustHaves)) {
        for (const m of input.mustHaves) {
            const clean = payloadWords(m, MAX_MUST_HAVE_CHARS, MAX_MUST_HAVE_WORDS);
            if (clean) mustHaves.push(clean);
            if (mustHaves.length >= MAX_MUST_HAVES) break;
        }
    }
    const condition: ConditionPreference =
        input.condition === 'refurbished_ok' || input.condition === 'used_ok' ? input.condition : 'new';
    const currency = typeof input.currency === 'string' ? input.currency.trim().toUpperCase() : '';
    const country = typeof input.country === 'string' ? input.country.trim().toUpperCase() : '';
    return {
        query: payloadWords(input.query, MAX_QUERY_CHARS, MAX_QUERY_WORDS),
        mustHaves,
        condition,
        priceMin: cleanBound(input.priceMin),
        priceMax: cleanBound(input.priceMax),
        currency: /^[A-Z]{3}$/.test(currency) ? currency : '',
        country: /^[A-Z]{2}$/.test(country) ? country : '',
    };
}

function minorToText(minor: number, currency: string): string {
    return formatMoney(minor / minorUnitFactor(currency), currency) || `${(minor / minorUnitFactor(currency)).toFixed(currencyDecimals(currency))} ${currency}`;
}

function rangeText(i: Pick<CleanInput, 'priceMin' | 'priceMax' | 'currency'>): string {
    const parts: string[] = [];
    if (i.priceMin) parts.push(`${i.priceMin.inclusive ? 'at least' : 'more than'} ${minorToText(i.priceMin.minor, i.currency)}`);
    if (i.priceMax) parts.push(`${i.priceMax.inclusive ? 'up to' : 'under'} ${minorToText(i.priceMax.minor, i.currency)}`);
    return parts.join(' and ');
}

/** The cap words a search's objective carries ("under £50", "at least £20 and up to £60"), '' for none. Built from the amounts
 *  alone, exactly as buildSearchPayload builds them (task 15.2: the pipeline checks these words before a cap is sent). */
export function capPhrase(input: Pick<ParallelQueryInput, 'priceMin' | 'priceMax' | 'currency'>): string {
    const currency = typeof input.currency === 'string' ? input.currency.trim().toUpperCase() : '';
    return rangeText({ priceMin: cleanBound(input.priceMin), priceMax: cleanBound(input.priceMax), currency: /^[A-Z]{3}$/.test(currency) ? currency : '' });
}

const CONDITION_WORDS: Record<ConditionPreference, string> = {
    new: 'new',
    refurbished_ok: 'new or refurbished',
    used_ok: 'new, refurbished or used',
};

export interface ParallelSearchPayload {
    search_queries: string[];
    objective: string;
    mode: 'fast';
    max_chars_total: number;
    advanced_settings: {
        location?: string;
        max_results: number;
        /** One of the two, never both. */
        source_policy?: { include_domains?: string[]; exclude_domains?: string[] };
    };
}

/** Most shop domains one search may leave out (shops refusing page reads, search/hostHealth.ts). */
export const MAX_EXCLUDED_DOMAINS = 8;
const DOMAIN_RE = /^(?=.{4,100}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** Shop domains as a search may carry them: lower-case hostnames without "www.", well formed, deduplicated, at most MAX_EXCLUDED_DOMAINS. */
export function cleanDomains(domains: readonly string[] | undefined): string[] {
    const out: string[] = [];
    for (const d of domains ?? []) {
        const h = typeof d === 'string' ? d.trim().toLowerCase().replace(/^www\./, '') : '';
        if (DOMAIN_RE.test(h) && !out.includes(h)) out.push(h);
        if (out.length >= MAX_EXCLUDED_DOMAINS) break;
    }
    return out;
}

const onAnyDomain = (domain: string, list: readonly string[]) => list.some((d) => domain === d || domain.endsWith(`.${d}`));

/**
 * The UK retailer lists apply to a UK search only (and to one with no country, as before). Every other market searches the open web:
 * HOME_COUNTRY_ENABLED=1 markets (search/offers.ts WIDE_MARKETS) never get UK shops.
 */
export function retailerListsApply(country: string): boolean {
    const c = typeof country === 'string' ? country.trim().toUpperCase() : '';
    return c === 'GB' || !/^[A-Z]{2}$/.test(c);
}

/**
 * How the country reads in a search ("buy UK", "in GB" exactly as before for the UK; "buy Canada", "in the US" elsewhere: the market
 * table's name, bank/markets.ts). A code not in the table reads as the code, as before.
 */
function placeWords(country: string): { buy: string; in: string } {
    if (country === 'GB') return { buy: 'UK', in: 'GB' };
    const name = homeMarket(country)?.name;
    return name ? { buy: name.replace(/^the /i, ''), in: name } : { buy: country, in: country };
}

export function buildSearchPayload(
    input: ParallelQueryInput,
    scope: SearchScope = 'open',
    /** Shops to leave out (they refuse page reads): public shop domains only, never anything about the person. */
    excludeDomains: readonly string[] = [],
): ParallelSearchPayload {
    const i = cleanInput(input);
    const must = i.mustHaves.join(' ');
    const base = `${i.query} ${must}`.trim();
    const place = placeWords(i.country);
    const queries = [base, `${i.query} buy ${place.buy}`.trim()]
        .map((q) => q.replace(/\s+/g, ' ').trim())
        .filter((q, idx, all) => q && all.indexOf(q) === idx);

    const range = rangeText(i);
    const objective = [
        `Find individual retailer product pages where I can buy ${CONDITION_WORDS[i.condition]} "${i.query}"`,
        i.country ? ` in ${place.in}` : '',
        i.currency ? `, priced in ${i.currency}` : '',
        range ? `, total ${range} including delivery` : '',
        i.mustHaves.length ? `. Must have: ${i.mustHaves.join('; ')}` : '',
        '. Prefer pages that show the price, delivery cost and stock. Skip reviews, news, comparison and category pages.',
    ].join('');

    const advanced: ParallelSearchPayload['advanced_settings'] = { max_results: MAX_SEARCH_RESULTS };
    // Documented: lowercase ISO 3166-1 alpha-2 ("gb", not "uk"). Geo-targeting
    // is a hint, not proof of local pricing; offers are validated independently.
    if (i.country) advanced.location = i.country.toLowerCase();
    const exclude = cleanDomains(excludeDomains);
    if (scope !== 'open' && retailerListsApply(i.country)) {
        advanced.source_policy = { include_domains: RETAILER_DOMAINS[scope].filter((d) => !onAnyDomain(d, exclude)) };
    } else if (exclude.length) {
        advanced.source_policy = { exclude_domains: exclude };
    }

    return {
        search_queries: queries,
        objective,
        mode: 'fast',
        max_chars_total: 14000,
        advanced_settings: advanced,
    };
}

export interface ParallelExtractPayload {
    urls: string[];
    objective: string;
    max_chars_total: number;
    advanced_settings: {
        fetch_policy: { max_age_seconds: number; disable_cache_fallback: boolean; timeout_seconds: number };
        excerpt_settings: { max_chars_per_result: number };
        full_content: { max_chars_per_result: number };
    };
}

export function buildExtractPayload(
    urls: readonly string[],
    input: ParallelQueryInput,
    timeoutSeconds: number,
    /** Default false: never fall back to an older cached copy of a price. */
    allowCacheFallback = false,
    /** Oldest copy Parallel may answer from. Older than this it must read the page live, or fail. */
    maxAgeSeconds = EXTRACT_MAX_AGE_SECONDS,
): ParallelExtractPayload {
    const i = cleanInput(input);
    const safe: string[] = [];
    for (const u of urls) {
        const ok = validateOfferUrl(u);
        if (ok && !safe.includes(ok)) safe.push(ok);
        if (safe.length >= MAX_EXTRACT_URLS) break;
    }
    return {
        urls: safe,
        objective:
            `Read this product page for "${i.query}". Report the exact product name and variant, the item price and currency, ` +
            'whether it is new/refurbished/used, and any mandatory fees. Quote the page\'s exact words for stock ' +
            '(in stock, out of stock, sold out, unavailable, notify me, pre-order, add to basket) and for delivery ' +
            '(the standard delivery charge, free delivery and any minimum spend).',
        max_chars_total: 12000,
        advanced_settings: {
            fetch_policy: {
                max_age_seconds: Math.max(EXTRACT_MAX_AGE_SECONDS, Math.round(maxAgeSeconds)),
                // Never silently fall back to an older cached copy of a price,
                // unless the caller explicitly opted in (then nothing read this
                // way may be presented as fresh: the pipeline never verifies it).
                disable_cache_fallback: !allowCacheFallback,
                timeout_seconds: Math.max(1, Math.min(60, Math.round(timeoutSeconds))),
            },
            excerpt_settings: { max_chars_per_result: EXTRACT_EXCERPT_CHARS },
            full_content: { max_chars_per_result: EXTRACT_FULL_CONTENT_CHARS },
        },
    };
}

// ── Errors ───────────────────────────────────────────────────────────────────

export type ParallelErrorKind =
    | 'auth'
    | 'payment_required'
    | 'rate_limited'
    | 'timeout'
    | 'bad_request'
    | 'server'
    | 'network'
    | 'invalid_response';

/** Carries a status and a kind, never a response body (it can echo the query). */
export class ParallelError extends Error {
    constructor(public kind: ParallelErrorKind, public status: number | null = null) {
        super(`parallel ${kind}${status ? ` (${status})` : ''}`);
        this.name = 'ParallelError';
    }
}

function kindForStatus(status: number): ParallelErrorKind {
    if (status === 401 || status === 403) return 'auth';
    if (status === 402) return 'payment_required';
    if (status === 429) return 'rate_limited';
    if (status === 408 || status === 504) return 'timeout';
    if (status >= 500) return 'server';
    return 'bad_request';
}

// ── Transport ────────────────────────────────────────────────────────────────

export interface ParallelClientOptions {
    apiKey: string;
    /** Injected for tests; defaults to the global fetch. */
    fetchImpl?: typeof fetch;
    /**
     * Ignored (security run A5): every request goes to PARALLEL_BASE_URL. Kept so an older caller still type-checks; nothing set it.
     * @deprecated
     */
    baseUrl?: string;
}

// ── Payload bounds (security run A2) ─────────────────────────────────────────
// Every body that leaves goes through postJson, which checks it against these first. A body outside them is 'bad_request' and is
// never sent. Each bound sits at or above what the builders make today, so only a broken or bypassed builder can meet one.

/** search_queries per search: buildSearchPayload and buildGrocerySearchPayload both make at most two. */
export const MAX_SEARCH_QUERIES = 2;
/** Characters in one search query: the longest a builder makes is the query (120) + 5 must-haves (40 each) + spaces = 325. */
export const MAX_SEARCH_QUERY_CHARS = 400;
/** Characters in an objective: the longest a builder makes is about 650 (a 120-character query, five must-haves, a cap). */
export const MAX_OBJECTIVE_CHARS = 1000;
/** max_chars_total as the builders set it today: 14000 for a search (8000 for grocery), 12000 for an extract. */
export const MAX_SEARCH_CHARS_TOTAL = 14000;
export const MAX_EXTRACT_CHARS_TOTAL = 12000;

const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

function boundedText(v: unknown, max: number): boolean {
    return typeof v === 'string' && v.length <= max && !CONTROL_CHAR_RE.test(v);
}

/** True when a body for `path` is inside the bounds above. Only the bounded fields are read; nothing is logged. */
export function payloadWithinBounds(path: string, body: unknown): boolean {
    const b = asRecord(body);
    if (!b || !boundedText(b.objective, MAX_OBJECTIVE_CHARS)) return false;
    const adv = asRecord(b.advanced_settings);
    const total = b.max_chars_total;
    if (path === '/v1/search') {
        const queries = b.search_queries;
        if (!Array.isArray(queries) || queries.length < 1 || queries.length > MAX_SEARCH_QUERIES) return false;
        if (!queries.every((q) => boundedText(q, MAX_SEARCH_QUERY_CHARS) && (q as string).trim() !== '')) return false;
        if (b.mode !== 'fast') return false;
        if (typeof total !== 'number' || !(total > 0 && total <= MAX_SEARCH_CHARS_TOTAL)) return false;
        const maxResults = adv?.max_results;
        const exclude = asRecord(adv?.source_policy)?.exclude_domains;
        if (exclude !== undefined && !(Array.isArray(exclude) && exclude.length <= MAX_EXCLUDED_DOMAINS && exclude.every((d) => typeof d === 'string' && DOMAIN_RE.test(d)))) return false;
        return typeof maxResults === 'number' && Number.isInteger(maxResults) && maxResults >= 1 && maxResults <= MAX_SEARCH_RESULTS;
    }
    if (path === '/v1/extract') {
        const urls = b.urls;
        if (!Array.isArray(urls) || urls.length < 1 || urls.length > MAX_EXTRACT_URLS) return false;
        if (!urls.every((u) => typeof u === 'string' && validateOfferUrl(u) === u)) return false;
        return typeof total === 'number' && total > 0 && total <= MAX_EXTRACT_CHARS_TOTAL;
    }
    return false;
}

/**
 * Most bytes of a Parallel answer that are read (security run A5). An extract of four pages asks for at most 4 x 30000 characters of
 * page text plus 12000 of excerpts; JSON escaping can grow that a few times over. Above this the answer is 'invalid_response'.
 */
export const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

/** The answer's JSON, read at most MAX_RESPONSE_BYTES. A body with no stream (a test's fake) is read as it is. */
async function readBoundedJson(res: Response): Promise<unknown> {
    const declared = Number(res.headers?.get?.('content-length') ?? NaN);
    if (Number.isFinite(declared) && declared > MAX_RESPONSE_BYTES) throw new ParallelError('invalid_response', res.status);
    const stream = res.body as ReadableStream<Uint8Array> | null | undefined;
    if (!stream || typeof stream.getReader !== 'function') return res.json();
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_RESPONSE_BYTES) {
            void reader.cancel().catch(() => {});
            throw new ParallelError('invalid_response', res.status);
        }
        chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export interface CallOptions {
    timeoutMs: number;
    /** Aborting this (e.g. the overall deadline) aborts the call too. */
    signal?: AbortSignal;
}

export async function postJson(
    opts: ParallelClientOptions,
    path: string,
    body: unknown,
    call: CallOptions,
): Promise<unknown> {
    if (!opts.apiKey) throw new ParallelError('auth');
    // A2 / A5: a known path and a body inside the bounds, or nothing is sent.
    if (!PARALLEL_PATHS.has(path) || !payloadWithinBounds(path, body)) throw new ParallelError('bad_request');
    const doFetch = opts.fetchImpl ?? fetch;
    const controller = new AbortController();
    const onParentAbort = () => controller.abort();
    if (call.signal) {
        // The overall deadline already passed: do not start the call at all.
        if (call.signal.aborted) throw new ParallelError('timeout');
        call.signal.addEventListener('abort', onParentAbort, { once: true });
    }
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, Math.max(1, call.timeoutMs));
    try {
        let res: Response;
        try {
            res = await doFetch(`${PARALLEL_BASE_URL}${path}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-api-key': opts.apiKey },
                body: JSON.stringify(body),
                signal: controller.signal,
            });
        } catch (e) {
            if (timedOut || controller.signal.aborted || (e as { name?: string })?.name === 'AbortError') {
                throw new ParallelError('timeout');
            }
            throw new ParallelError('network');
        }
        if (!res.ok) throw new ParallelError(kindForStatus(res.status), res.status);
        try {
            return await readBoundedJson(res);
        } catch {
            // The body can stall after headers; that is still our timeout. Too big or not JSON is an invalid answer.
            throw new ParallelError(timedOut || controller.signal.aborted ? 'timeout' : 'invalid_response', res.status);
        }
    } finally {
        clearTimeout(timer);
        call.signal?.removeEventListener('abort', onParentAbort);
    }
}

// ── Response parsing (defensive) ─────────────────────────────────────────────

export interface ParallelPage {
    url: string;
    title: string | null;
    /** Page PUBLISH date (date-only). Never evidence of price freshness. */
    publishDate: string | null;
    excerpts: string[];
    /** Provider-reported full timestamp for when the content was read, if any. */
    sourceObservedAt: string | null;
    /** Provider-reported day this copy was read, 'YYYY-MM-DD'. The real age of a saved copy. */
    acquiredDay: string | null;
    /** Whole page as markdown when asked for (Extract only). Untrusted, like excerpts. */
    fullContent: string | null;
}

export interface ParallelExtractFailure {
    url: string;
    errorType: string;
    httpStatus: number | null;
}

function asRecord(v: unknown): Record<string, unknown> | null {
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

export function parsePages(raw: unknown, maxExcerptChars: number): ParallelPage[] {
    const body = asRecord(raw);
    if (!body || !Array.isArray(body.results)) throw new ParallelError('invalid_response');
    const pages: ParallelPage[] = [];
    for (const item of body.results) {
        const r = asRecord(item);
        if (!r || typeof r.url !== 'string') continue;
        const url = validateOfferUrl(r.url);
        if (!url) continue; // never carry a non-https / private / credentialed URL forward
        const excerpts = (Array.isArray(r.excerpts) ? r.excerpts : [])
            .filter((e): e is string => typeof e === 'string')
            .slice(0, MAX_EXCERPTS_PER_RESULT)
            .map((e) => e.slice(0, maxExcerptChars));
        pages.push({
            url,
            title: typeof r.title === 'string' ? r.title.slice(0, 200) : null,
            publishDate: typeof r.publish_date === 'string' ? r.publish_date : null,
            excerpts,
            sourceObservedAt: parseProviderTimestamp(r.acquired_at),
            acquiredDay: typeof r.acquired_at === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r.acquired_at) ? r.acquired_at.slice(0, 10) : null,
            fullContent: typeof r.full_content === 'string' && r.full_content
                ? r.full_content.slice(0, EXTRACT_FULL_CONTENT_CHARS)
                : null,
        });
    }
    return pages;
}

// ── Public calls ─────────────────────────────────────────────────────────────

export interface SearchCallOptions extends CallOptions {
    /** Default 'open' (the whole web). */
    scope?: SearchScope;
    /** Shop domains to leave out (cleanDomains). A list scope just drops them from its list. */
    excludeDomains?: readonly string[];
}

export async function parallelSearch(
    opts: ParallelClientOptions,
    input: ParallelQueryInput,
    call: SearchCallOptions,
): Promise<ParallelPage[]> {
    const payload = buildSearchPayload(input, call.scope ?? 'open', call.excludeDomains);
    // A list scope whose every shop is left out has nothing to search: nothing is sent.
    const policy = payload.advanced_settings.source_policy;
    if (policy?.include_domains && policy.include_domains.length === 0) return [];
    // The CLEANED query (A1): words that clean to nothing, or that read as an instruction, are never searched.
    if (!payload.search_queries.length || !payloadWords(input.query, MAX_QUERY_CHARS, MAX_QUERY_WORDS)) throw new ParallelError('bad_request');
    const raw = await postJson(opts, '/v1/search', payload, call);
    return parsePages(raw, MAX_SEARCH_EXCERPT_CHARS).slice(0, MAX_SEARCH_RESULTS);
}

export interface ExtractCallOptions extends CallOptions {
    /** Allow Parallel to answer from its cache when the live fetch fails. Default false. */
    allowCacheFallback?: boolean;
    /** Oldest copy Parallel may answer from, in seconds. Default EXTRACT_MAX_AGE_SECONDS. */
    maxAgeSeconds?: number;
}

export interface ParallelExtractResult {
    pages: ParallelPage[];
    failures: ParallelExtractFailure[];
}

export async function parallelExtract(
    opts: ParallelClientOptions,
    urls: readonly string[],
    input: ParallelQueryInput,
    call: ExtractCallOptions,
): Promise<ParallelExtractResult> {
    // The live fetch can take up to the call budget; tell Parallel to give up first.
    const payload = buildExtractPayload(
        urls, input, Math.max(1, Math.floor(call.timeoutMs / 1000) - 1), call.allowCacheFallback === true, call.maxAgeSeconds,
    );
    if (payload.urls.length === 0) return { pages: [], failures: [] };
    // A1: the objective names the product; words that clean to nothing (or read as an instruction) are never sent.
    if (!payloadWords(input.query, MAX_QUERY_CHARS, MAX_QUERY_WORDS)) throw new ParallelError('bad_request');
    const raw = await postJson(opts, '/v1/extract', payload, call);
    const body = asRecord(raw);
    const failures: ParallelExtractFailure[] = [];
    for (const e of Array.isArray(body?.errors) ? (body!.errors as unknown[]) : []) {
        const r = asRecord(e);
        if (!r) continue;
        failures.push({
            url: typeof r.url === 'string' ? r.url : '',
            // A5: the provider's own words; only a short code-like value is kept (it can reach a trace), never free text.
            errorType: typeof r.error_type === 'string' && /^[a-z][a-z0-9_.-]{0,39}$/i.test(r.error_type) ? r.error_type : 'unknown',
            httpStatus: typeof r.http_status_code === 'number' ? r.http_status_code : null,
        });
    }
    return { pages: parsePages(raw, EXTRACT_EXCERPT_CHARS), failures };
}
