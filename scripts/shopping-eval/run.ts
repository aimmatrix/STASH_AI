// scripts/shopping-eval/run.ts
//
// Live evaluation of the shopping search pipeline against the previous
// approach (Gemini + Google Search grounding, the gemini-proxy
// `product_discovery` shape). Plan: docs/plans/budget-product-recommendations-2026-11-05.md
// ("Third slice").
//
//   set -a; . ~/.stash-secrets/parallel.env; set +a      # PARALLEL_API_KEY
//   export GEMINI_API_KEY=...                            # never print it
//   deno run --allow-net --allow-read --allow-write --allow-env \
//       scripts/shopping-eval/run.ts [--only q01,q02] [--mode both|new|baseline] [--concurrency 3]
//
// Output: scripts/shopping-eval/results/<timestamp>.json. Keys come from the
// environment only and are never written. Results keep short price snippets
// and metrics, never full page text.

import { DEFAULT_SHOPPING_GEMINI_MODEL, runShoppingPipeline, type PipelineTraceEvent } from '../../supabase/functions/_shared/shoppingPipeline.ts';
import { isSupportedMarket, moneyTokens, sanitizeShoppingRequest } from '../../supabase/functions/_shared/shoppingOffers.ts';
import { parallelExtract, parallelSearch } from '../../supabase/functions/_shared/parallelClient.ts';
import type { ShoppingOfferV1, ShoppingRequestV1 } from '../../supabase/functions/_shared/shoppingContract.ts';

// Deno global: the app's tsc config type-checks scripts/ without Deno's lib.
declare const Deno: {
    args: string[];
    env: { get(name: string): string | undefined };
    exit(code: number): never;
    readTextFile(path: string): Promise<string>;
    writeTextFile(path: string, data: string): Promise<void>;
};

const HERE = new URL('.', import.meta.url).pathname.replace(/\/$/, '');
const join = (...p: string[]) => p.join('/');
const MAX_CONCURRENCY = 3;
/** Same model the shopping-search function resolves by default. */
const NEW_MODEL = Deno.env.get('SHOPPING_GEMINI_MODEL') || DEFAULT_SHOPPING_GEMINI_MODEL;
/** --cached: let Parallel answer from its cache when a live read fails (never 'verified'). */
const ALLOW_CACHED = Deno.args.includes('--cached');
/** --excerpts: use search excerpts as evidence for unreadable pages (off in production; see the eval doc). */
const USE_EXCERPTS = Deno.args.includes('--excerpts');
/** gemini-proxy DEFAULT_GEMINI_MODEL, used by the existing product_discovery case. */
const BASELINE_MODEL = 'gemini-2.5-flash';

interface EvalQuery {
    id: string;
    tag: string;
    query: string;
    mustHaves: string[];
    condition: 'new' | 'refurbished_ok' | 'used_ok';
    priceMaxPence: number | null;
    priceMinPence: number | null;
    maxInclusive: boolean;
    expectFeasible: 'feasible' | 'infeasible' | 'unknown';
    note: string;
}

function arg(name: string, fallback: string): string {
    const i = Deno.args.indexOf(`--${name}`);
    return i >= 0 && Deno.args[i + 1] ? Deno.args[i + 1] : fallback;
}

const parallelKey = Deno.env.get('PARALLEL_API_KEY') ?? '';
const geminiKey = Deno.env.get('GEMINI_API_KEY') ?? '';
if (!parallelKey || (!geminiKey && arg('mode', 'both') !== 'parallel')) {
    console.error('Set PARALLEL_API_KEY and GEMINI_API_KEY in the environment.');
    Deno.exit(2);
}

// ── Call metering (counts + Gemini token usage, for the cost estimate) ───────

interface Meter {
    parallelSearch: number;
    /** Results returned per search call: `fast` search costs $0.001 plus $0.001 per result past 10. */
    parallelSearchResults: number[];
    parallelExtract: number;
    parallelExtractUrls: number;
    /** Eval only: the product URLs sent to Extract, so the spot-check can re-read the same pages. */
    extractedUrls: string[];
    geminiCalls: number;
    backupCalls: Record<string, { ok: number; failed: number }>;
    geminiPromptTokens: number;
    geminiOutputTokens: number;
    geminiThoughtTokens: number;
    geminiErrors: string[];
}

function newMeter(): Meter {
    return {
        parallelSearch: 0, parallelSearchResults: [], parallelExtract: 0, parallelExtractUrls: 0, extractedUrls: [],
        backupCalls: {}, geminiCalls: 0, geminiPromptTokens: 0, geminiOutputTokens: 0, geminiThoughtTokens: 0, geminiErrors: [],
    };
}

function meteredFetch(meter: Meter): typeof fetch {
    return async (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
        if (url.includes('api.parallel.ai/v1/search')) meter.parallelSearch++;
        if (url.includes('api.parallel.ai/v1/extract')) {
            meter.parallelExtract++;
            try {
                const body = JSON.parse(String(init?.body ?? '{}'));
                meter.parallelExtractUrls += Array.isArray(body.urls) ? body.urls.length : 0;
                if (Array.isArray(body.urls)) meter.extractedUrls.push(...body.urls.map(String));
            } catch { /* ignore */ }
        }
        const res = await fetch(input, init);
        if (url.includes('api.parallel.ai/v1/search') && res.ok) {
            try {
                const results = (await res.clone().json())?.results;
                meter.parallelSearchResults.push(Array.isArray(results) ? results.length : 0);
            } catch { /* ignore */ }
        }
        const backup = url.includes('api.groq.com') ? 'groq' : url.includes('api.openai.com') ? 'openai' : null;
        if (backup) {
            const c = (meter.backupCalls[backup] ??= { ok: 0, failed: 0 });
            if (res.ok) c.ok++; else c.failed++;
        }
        if (url.includes('generativelanguage.googleapis.com')) {
            meter.geminiCalls++;
            if (!res.ok) {
                // Status line + API message only. Never the request body or headers.
                const msg = await res.clone().text().then((t) => {
                    try { return String(JSON.parse(t)?.error?.message ?? '').slice(0, 300); } catch { return ''; }
                }).catch(() => '');
                meter.geminiErrors.push(`${res.status} ${msg}`);
            } else {
                try {
                    const u = (await res.clone().json())?.usageMetadata;
                    meter.geminiPromptTokens += Number(u?.promptTokenCount) || 0;
                    meter.geminiOutputTokens += Number(u?.candidatesTokenCount) || 0;
                    meter.geminiThoughtTokens += Number(u?.thoughtsTokenCount) || 0;
                } catch { /* ignore */ }
            }
        }
        return res;
    };
}

// ── Request building ─────────────────────────────────────────────────────────

function buildRequest(q: EvalQuery): ShoppingRequestV1 {
    const parsed = sanitizeShoppingRequest({
        v: 1,
        intent: 'find',
        query: q.query,
        mustHaves: q.mustHaves,
        quantity: 1,
        priceMin: q.priceMinPence ? { minor: q.priceMinPence, inclusive: true } : null,
        priceMax: q.priceMaxPence ? { minor: q.priceMaxPence, inclusive: q.maxInclusive } : null,
        currency: 'GBP',
        country: 'GB',
        condition: q.condition,
        budgetSource: 'stated',
    });
    if (!parsed.ok) throw new Error(`bad eval request ${q.id}: ${parsed.error}`);
    if (!isSupportedMarket(parsed.request.country, parsed.request.currency)) throw new Error('unsupported market');
    return parsed.request;
}

// ── New pipeline ─────────────────────────────────────────────────────────────

async function runNew(q: EvalQuery, request: ShoppingRequestV1) {
    const meter = newMeter();
    const events: PipelineTraceEvent[] = [];
    const startedAt = Date.now();
    const result = await runShoppingPipeline(request, {
        parallelKey, geminiKey, geminiModel: NEW_MODEL, allowCachedPages: ALLOW_CACHED, useSearchExcerpts: USE_EXCERPTS,
        fetchImpl: meteredFetch(meter),
        startedAt,
        trace: (e) => events.push(e),
    });
    const elapsedMs = Date.now() - startedAt;
    const slim = (o: ShoppingOfferV1) => ({
        url: o.url, merchant: o.merchant, title: o.title, condition: o.condition,
        itemPriceMinor: o.itemPriceMinor, deliveryMinor: o.deliveryMinor, totalMinor: o.totalMinor,
        totalComplete: o.totalComplete, availability: o.availability, verification: o.verification,
        priceText: o.evidence.priceText, sourceObservedAt: o.evidence.sourceObservedAt,
        fromExcerpt: o.evidence.source === 'search_excerpt',
    });
    return {
        status: result.status,
        elapsedMs,
        offers: result.offers.map(slim),
        unconfirmed: result.unconfirmedDelivery.map(slim),
        rejectedCounts: result.rejectedCounts,
        timings: result.timings,
        counts: result.counts,
        extra: result.extra,
        trace: events,
        meter,
    };
}

// ── Baseline: Gemini + googleSearch grounding, product_discovery prompt shape ─

function baselinePrompt(q: EvalQuery): string {
    // Same shape as gemini-proxy `product_discovery` (persona boilerplate omitted).
    // The old app passes greenCeiling/amberCeiling as budget CONTEXT, never a filter.
    const maxGbp = q.priceMaxPence ? q.priceMaxPence / 100 : 0;
    const budgetLine = maxGbp > 0
        ? `About ${maxGbp} GBP is comfortable for the user; ${maxGbp} GBP is a stretch. Use this to ORDER and describe the options, not to exclude real ones.`
        : 'No budget figure available — cover a realistic spread of prices for this item.';
    const queryText = q.mustHaves.length ? `${q.query} ${q.mustHaves.join(' ')}` : q.query;
    return `You are Atlas, a practical UK money coach. For this task you are researching real products the user could actually buy. Use Google Search to find 3–4 REAL products that are on sale right now and match the request.

USER REQUEST: ${queryText.replace(/[\r\n]+/g, ' ').slice(0, 200)}
REGION: GB
CURRENCY: GBP
BUDGET CONTEXT: ${budgetLine}

Rules:
- Search before answering. Every product must be one you found listed by a real retailer, at a price you actually saw on that listing.
- Lead with options at or under the comfortable figure that the user can actually buy this week (high-street, own-brand, or a reputable used/refurb listing for electronics). If this item genuinely costs more than that, still include the real cheaper end of the market plus one better option — never invent a cheap product that does not exist.
- Skip luxury, "investment pieces", and anything that needs credit or BNPL to be affordable.
- est_price: a plain number in GBP. No symbols, no ranges, no text.
- merchant: the retailer's display name. merchant_domain: its bare domain (e.g. boots.com). Do NOT write product URLs — links are attached from the search results, and any URL you type will be discarded.
- Exclude ANY financial product (loans, credit, BNPL, insurance).
- why_it_fits: 15 words or fewer, concrete (lasts the term, own-brand, cheaper per use).

Return ONLY a JSON object — no markdown fences, no commentary before or after:
{"products":[{"name":string,"merchant":string,"merchant_domain":string,"est_price":number,"currency":"GBP","why_it_fits":string}]}`;
}

async function runBaseline(q: EvalQuery) {
    const meter = newMeter();
    const f = meteredFetch(meter);
    const startedAt = Date.now();
    let status = 'ok';
    let products: { name: string; merchant: string; domain: string; estPrice: number | null; groundedUrl: string | null }[] = [];
    let groundingChunks = 0;
    try {
        const res = await f(`https://generativelanguage.googleapis.com/v1beta/models/${BASELINE_MODEL}:generateContent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
            body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: baselinePrompt(q) }] }],
                tools: [{ googleSearch: {} }],
                generationConfig: { temperature: 0.3, maxOutputTokens: 4096 },
            }),
            signal: AbortSignal.timeout(45_000),
        });
        if (!res.ok) {
            status = `http_${res.status}`;
        } else {
            const json = await res.json();
            const cand = json?.candidates?.[0];
            const text = (cand?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('').trim();
            const chunks: { web?: { uri?: string; title?: string } }[] = cand?.groundingMetadata?.groundingChunks ?? [];
            groundingChunks = chunks.length;
            let raw = text.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
            const a = raw.indexOf('{');
            const b = raw.lastIndexOf('}');
            if (a !== -1 && b > a) raw = raw.slice(a, b + 1);
            let parsed: { products?: unknown[] } | null = null;
            try { parsed = JSON.parse(raw); } catch { parsed = null; }
            if (!parsed) status = 'unparseable';
            products = (Array.isArray(parsed?.products) ? parsed!.products! : []).slice(0, 6).map((it) => {
                const o = it as Record<string, unknown>;
                const est = Number(o.est_price);
                const domain = String(o.merchant_domain ?? '').toLowerCase();
                // Mirror gemini-proxy's link attachment: a grounded chunk on the merchant's domain.
                const chunk = domain ? chunks.find((c) => (c.web?.title ?? '').toLowerCase().includes(domain.replace(/^www\./, ''))) : undefined;
                return {
                    name: String(o.name ?? '').slice(0, 120),
                    merchant: String(o.merchant ?? '').slice(0, 60),
                    domain,
                    estPrice: Number.isFinite(est) && est > 0 ? est : null,
                    groundedUrl: chunk?.web?.uri ? 'grounded-redirect' : null,
                };
            });
        }
    } catch (e) {
        status = e instanceof Error && e.name === 'TimeoutError' ? 'timeout' : 'error';
    }
    return { status, elapsedMs: Date.now() - startedAt, products, groundingChunks, meter };
}


// ── Parallel-only probe (no Gemini): what do search and extract really return? ─

async function runParallelProbe(q: EvalQuery, request: ShoppingRequestV1) {
    const meter = newMeter();
    const f = meteredFetch(meter);
    const parallel = { apiKey: parallelKey, fetchImpl: f };
    const input = {
        query: request.query, mustHaves: request.mustHaves, condition: request.condition,
        priceMin: request.priceMin, priceMax: request.priceMax, currency: request.currency, country: request.country,
    };
    const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return '?'; } };
    const gbp = (t: string) => moneyTokens(t, 'GBP').filter((m) => m.marker === '£' || m.marker === 'GBP').map((m) => m.minor);
    let t = Date.now();
    let results: Record<string, unknown>[] = [];
    let searchError: string | null = null;
    let pages: Awaited<ReturnType<typeof parallelSearch>> = [];
    try {
        pages = await parallelSearch(parallel, input, { timeoutMs: 15_000 });
        results = pages.map((p) => {
            const text = p.excerpts.join('\n');
            return {
                host: hostOf(p.url), path: new URL(p.url).pathname.slice(0, 80), title: (p.title ?? '').slice(0, 90),
                excerptChars: text.length, gbpPrices: gbp(text).slice(0, 6),
            };
        });
    } catch (e) { searchError = String((e as Error)?.message ?? e); }
    const searchMs = Date.now() - t;

    // Stand-in for pass 1: up to 3 pages on distinct hosts whose excerpt shows a GBP price.
    const seen = new Set<string>();
    const picks = pages.filter((p) => {
        const h = hostOf(p.url);
        if (seen.has(h) || gbp(p.excerpts.join('\n')).length === 0) return false;
        seen.add(h);
        return true;
    }).slice(0, 3);
    const extracts: Record<string, unknown>[] = [];
    for (const p of picks) {
        t = Date.now();
        try {
            const r = await parallelExtract(parallel, [p.url], input, { timeoutMs: 8_000 });
            const page = r.pages.find((x) => x.url === p.url) ?? r.pages[0];
            const text = page ? page.excerpts.join('\n') : '';
            extracts.push({
                host: hostOf(p.url), ms: Date.now() - t, ok: !!page, failures: r.failures,
                excerptChars: text.length, gbpPrices: gbp(text).slice(0, 8),
                mentionsDelivery: /deliver|shipping|postage/i.test(text),
                deliveryAmountShown: /(deliver|shipping|postage)[^\n]{0,80}£\s?\d/i.test(text) || /£\s?\d[^\n]{0,40}(deliver|shipping|postage)/i.test(text),
                freeDeliveryShown: /free (uk |standard |next[- ]day )?(delivery|shipping|postage)/i.test(text),
                linkNoiseShare: Number(((text.match(/\]\(https?:[^)]*\)/g) ?? []).join('').length / Math.max(1, text.length)).toFixed(2)), mentionsStock: /in stock|out of stock|add to (basket|bag|cart)|unavailable/i.test(text),
                sourceObservedAt: page?.sourceObservedAt ?? null, publishDate: page?.publishDate ?? null,
            });
        } catch (e) {
            extracts.push({ host: hostOf(p.url), ms: Date.now() - t, ok: false, error: String((e as Error)?.message ?? e).slice(0, 120) });
        }
    }
    return { searchMs, searchError, resultCount: results.length, results, extracts, meter };
}

// ── Orchestration ────────────────────────────────────────────────────────────

const mode = arg('mode', 'both');
const only = arg('only', '').split(',').map((s) => s.trim()).filter(Boolean);
const concurrency = Math.max(1, Math.min(MAX_CONCURRENCY, Number(arg('concurrency', '3')) || 1));

const file = JSON.parse(await Deno.readTextFile(join(HERE, 'queries.json')));
const queries: EvalQuery[] = (file.queries as EvalQuery[]).filter((q) => only.length === 0 || only.includes(q.id));

const runStartedAt = new Date().toISOString();
const out: Record<string, unknown>[] = new Array(queries.length);
let next = 0;

async function worker() {
    while (true) {
        const i = next++;
        if (i >= queries.length) return;
        const q = queries[i];
        const request = buildRequest(q);
        // New and baseline start together, so they see the same web at the same time.
        if (mode === 'parallel') {
            const probe = await runParallelProbe(q, request);
            out[i] = { id: q.id, tag: q.tag, query: q.query, expectFeasible: q.expectFeasible, probe };
            console.log(`${q.id} search=${probe.resultCount} results ${probe.searchMs}ms extracts=${probe.extracts.length} ok=${probe.extracts.filter((e) => e.ok).length}`);
            continue;
        }
        const [fresh, base] = await Promise.all([
            mode === 'baseline' ? null : runNew(q, request).catch((e) => ({ crashed: String(e?.message ?? e).slice(0, 200) })),
            mode === 'new' ? null : runBaseline(q),
        ]);
        out[i] = {
            id: q.id, tag: q.tag, query: q.query, mustHaves: q.mustHaves, condition: q.condition,
            priceMinPence: q.priceMinPence, priceMaxPence: q.priceMaxPence, maxInclusive: q.maxInclusive,
            expectFeasible: q.expectFeasible, note: q.note,
            new: fresh, baseline: base,
        };
        const nr = fresh as { status?: string; offers?: unknown[]; unconfirmed?: unknown[]; elapsedMs?: number } | null;
        console.log(
            `${q.id} ${q.tag.padEnd(14)} new=${nr?.status ?? '-'}(${nr?.offers?.length ?? 0}+${nr?.unconfirmed?.length ?? 0}) ${nr?.elapsedMs ?? 0}ms` +
            ` | base=${(base as { status?: string } | null)?.status ?? '-'}(${(base as { products?: unknown[] } | null)?.products?.length ?? 0}) ${(base as { elapsedMs?: number } | null)?.elapsedMs ?? 0}ms`,
        );
    }
}

await Promise.all(Array.from({ length: concurrency }, worker));

const stamp = runStartedAt.replace(/[:.]/g, '-');
const path = join(HERE, 'results', `${stamp}.json`);
await Deno.writeTextFile(path, JSON.stringify({
    runStartedAt, runEndedAt: new Date().toISOString(), mode, concurrency,
    newModel: NEW_MODEL, allowCachedPages: ALLOW_CACHED, useSearchExcerpts: USE_EXCERPTS, baselineModel: BASELINE_MODEL, country: file.country, currency: file.currency,
    results: out,
}, null, 1));
console.log(`saved ${path}`);
