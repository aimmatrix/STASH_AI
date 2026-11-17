// supabase/functions/_shared/parallelClient.ts
//
// Thin, testable client for Parallel's Search and Extract APIs. The API key and
// the fetch implementation are PARAMETERS, so jest can drive it with a mock and
// no Deno globals, env or network are touched here.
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

import { minorUnitFactor } from './minorUnits.ts';
import { currencyDecimals, formatMoney } from './moneyFormat.ts';
import {
    MAX_MUST_HAVES,
    looksLikeInstruction,
    mustHaveWords,
    parseProviderTimestamp,
    queryWords,
    validateOfferUrl,
} from './shoppingOffers.ts';
import type { ConditionPreference, PriceBound } from './shoppingContract.ts';

export const PARALLEL_BASE_URL = 'https://api.parallel.ai';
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
const MAX_SEARCH_EXCERPT_CHARS = 2500;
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

/** Re-read ONLY the allowed fields, cleaning text down to product words (the query is quoted in the
 *  objective, so a quote mark must never reach it). An instruction-like must-have is dropped; an
 *  instruction-like query is refused by the public calls below. Extra keys are never looked at. */
function cleanInput(input: ParallelQueryInput): CleanInput {
    const mustHaves: string[] = [];
    if (Array.isArray(input.mustHaves)) {
        for (const m of input.mustHaves) {
            const clean = looksLikeInstruction(m) ? '' : mustHaveWords(m);
            if (clean) mustHaves.push(clean);
            if (mustHaves.length >= MAX_MUST_HAVES) break;
        }
    }
    const condition: ConditionPreference =
        input.condition === 'refurbished_ok' || input.condition === 'used_ok' ? input.condition : 'new';
    const currency = typeof input.currency === 'string' ? input.currency.trim().toUpperCase() : '';
    const country = typeof input.country === 'string' ? input.country.trim().toUpperCase() : '';
    return {
        query: looksLikeInstruction(input.query) ? '' : queryWords(input.query),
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

function rangeText(i: CleanInput): string {
    const parts: string[] = [];
    if (i.priceMin) parts.push(`${i.priceMin.inclusive ? 'at least' : 'more than'} ${minorToText(i.priceMin.minor, i.currency)}`);
    if (i.priceMax) parts.push(`${i.priceMax.inclusive ? 'up to' : 'under'} ${minorToText(i.priceMax.minor, i.currency)}`);
    return parts.join(' and ');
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
        source_policy?: { include_domains: string[] };
    };
}

export function buildSearchPayload(input: ParallelQueryInput, scope: SearchScope = 'open'): ParallelSearchPayload {
    const i = cleanInput(input);
    const must = i.mustHaves.join(' ');
    const base = `${i.query} ${must}`.trim();
    const queries = [base, `${i.query} buy ${i.country === 'GB' ? 'UK' : i.country}`.trim()]
        .map((q) => q.replace(/\s+/g, ' ').trim())
        .filter((q, idx, all) => q && all.indexOf(q) === idx);

    const range = rangeText(i);
    const objective = [
        `Find individual retailer product pages where I can buy ${CONDITION_WORDS[i.condition]} "${i.query}"`,
        i.country ? ` in ${i.country}` : '',
        i.currency ? `, priced in ${i.currency}` : '',
        range ? `, total ${range} including delivery` : '',
        i.mustHaves.length ? `. Must have: ${i.mustHaves.join('; ')}` : '',
        '. Prefer pages that show the price, delivery cost and stock. Skip reviews, news, comparison and category pages.',
    ].join('');

    const advanced: ParallelSearchPayload['advanced_settings'] = { max_results: MAX_SEARCH_RESULTS };
    // Documented: lowercase ISO 3166-1 alpha-2 ("gb", not "uk"). Geo-targeting
    // is a hint, not proof of local pricing; offers are validated independently.
    if (i.country) advanced.location = i.country.toLowerCase();
    if (scope !== 'open') advanced.source_policy = { include_domains: [...RETAILER_DOMAINS[scope]] };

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
    baseUrl?: string;
    /** Called once per request actually sent, just before the fetch (shopping-search counts what a search cost). */
    onRequest?: () => void;
}

export interface CallOptions {
    timeoutMs: number;
    /** Aborting this (e.g. the overall deadline) aborts the call too. */
    signal?: AbortSignal;
}

/** Largest response body read from Parallel. A search answer is ~15 KB and an extract ~50 KB; anything
 *  near this is not an answer we asked for, and reading it unbounded could exhaust the function's memory. */
export const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

/**
 * The response body as text, never more than `maxBytes`. A larger declared Content-Length is refused
 * before reading; a streamed body is cancelled (and the call aborted) the moment it passes the cap.
 * Over the cap is invalid_response: a failed call, never a partial parse.
 */
async function readBoundedText(res: Response, maxBytes: number, controller: AbortController): Promise<string> {
    const tooLarge = () => new ParallelError('invalid_response', res.status);
    const declared = Number(res.headers?.get?.('content-length') ?? NaN);
    if (Number.isFinite(declared) && declared > maxBytes) {
        controller.abort();
        throw tooLarge();
    }
    const body = res.body;
    if (body && typeof body.getReader === 'function') {
        const reader = body.getReader();
        const decoder = new TextDecoder();
        let bytes = 0;
        let text = '';
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            bytes += value.byteLength;
            if (bytes > maxBytes) {
                await reader.cancel().catch(() => {});
                controller.abort();
                throw tooLarge();
            }
            text += decoder.decode(value, { stream: true });
        }
        return text + decoder.decode();
    }
    // No stream (an empty body): text() is bounded by the body it does not have, but check anyway.
    if (typeof res.text !== 'function') throw tooLarge();
    const text = await res.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) throw tooLarge();
    return text;
}

async function postJson(
    opts: ParallelClientOptions,
    path: string,
    body: unknown,
    call: CallOptions,
): Promise<unknown> {
    if (!opts.apiKey) throw new ParallelError('auth');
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
            opts.onRequest?.();
            res = await doFetch(`${opts.baseUrl ?? PARALLEL_BASE_URL}${path}`, {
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
        let text: string;
        try {
            text = await readBoundedText(res, MAX_RESPONSE_BYTES, controller);
        } catch (e) {
            if (e instanceof ParallelError) throw e;
            // The body can stall after headers; that is still our timeout.
            throw new ParallelError(timedOut || controller.signal.aborted ? 'timeout' : 'invalid_response', res.status);
        }
        try {
            return JSON.parse(text);
        } catch {
            throw new ParallelError('invalid_response', res.status);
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

function parsePages(raw: unknown, maxExcerptChars: number): ParallelPage[] {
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
}

export async function parallelSearch(
    opts: ParallelClientOptions,
    input: ParallelQueryInput,
    call: SearchCallOptions,
): Promise<ParallelPage[]> {
    const payload = buildSearchPayload(input, call.scope ?? 'open');
    if (!payload.search_queries.length || !cleanInput(input).query) throw new ParallelError('bad_request');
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
    if (!cleanInput(input).query) throw new ParallelError('bad_request');
    const raw = await postJson(opts, '/v1/extract', payload, call);
    const body = asRecord(raw);
    const failures: ParallelExtractFailure[] = [];
    for (const e of Array.isArray(body?.errors) ? (body!.errors as unknown[]) : []) {
        const r = asRecord(e);
        if (!r) continue;
        failures.push({
            url: typeof r.url === 'string' ? r.url : '',
            errorType: typeof r.error_type === 'string' ? r.error_type : 'unknown',
            httpStatus: typeof r.http_status_code === 'number' ? r.http_status_code : null,
        });
    }
    return { pages: parsePages(raw, EXTRACT_EXCERPT_CHARS), failures };
}
