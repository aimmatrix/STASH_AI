// scripts/shopping-eval/relevance.ts
//
// Are the options the right THING? Each case is a real message, taken the whole
// way: extractPurchase reads the item, then the live pipeline searches for it.
// run.ts measures how often a search finds something; this measures whether it
// found what was asked for.
//
//   set -a; . ~/.stash-secrets/parallel.env; set +a    # plus a model key
//   deno run --no-lock --no-check --allow-net --allow-read --allow-write --allow-env scripts/shopping-eval/relevance.ts
//
// ALL_SCOPES=1 searches every shop list, the baseline for keyword routing.
//
// Scores (higher is better):
//   item read     the words searched contain what `want` expects
//   relevance     options matching `want` and not `never`, of all options shown
//   coverage      product cases with at least one option
//   choice        product cases with 3+ options from 2+ shops

import { extractPurchase } from '../../supabase/functions/_shared/purchaseCheck.ts';
import { DEFAULT_SHOPPING_GEMINI_MODEL, SEARCH_SCOPES, runShoppingPipeline } from '../../supabase/functions/_shared/shoppingPipeline.ts';
import { scopesForQuery } from '../../supabase/functions/_shared/shoppingKeywords.ts';
import { MIN_SAVED_OPTIONS, savedUntil } from '../../supabase/functions/_shared/shoppingSaved.ts';
import { sanitizeShoppingRequest } from '../../supabase/functions/_shared/shoppingOffers.ts';
import { isSearchableQuery } from '../../supabase/functions/_shared/shoppingContract.ts';

declare const Deno: {
    env: { get(name: string): string | undefined };
    readTextFile(path: string): Promise<string>;
    writeTextFile(path: string, data: string): Promise<void>;
};

interface Case { id: string; message: string; cap: number; want?: string; never?: string; noSearch?: boolean }

const here = new URL('.', import.meta.url).pathname;
const { cases } = JSON.parse(await Deno.readTextFile(Deno.env.get('RELEVANCE_CASES') ?? `${here}relevance-cases.json`)) as { cases: Case[] };
const parallelKey = Deno.env.get('PARALLEL_API_KEY') ?? '';
const geminiKey = Deno.env.get('GEMINI_API_KEY') ?? 'unset';

let itemsRead = 0, itemCases = 0, shown = 0, relevant = 0, covered = 0, choice = 0, products = 0;
let noSearchRight = 0, noSearchCases = 0, searchCalls = 0, pageReads = 0, savable = 0;
const allScopes = Deno.env.get('ALL_SCOPES') === '1';
const times: number[] = [];
const rows: unknown[] = [];

for (const c of cases) {
    const item = extractPurchase(c.message, 'GBP', '2026-11-05')?.item ?? '';
    if (c.noSearch) {
        noSearchCases++;
        const ok = !isSearchableQuery(item);
        if (ok) noSearchRight++;
        console.log(`${c.id} ${ok ? 'no search, right' : `SEARCHED "${item}"`}`);
        rows.push({ id: c.id, item, ok });
        continue;
    }
    products++;
    itemCases++;
    const want = new RegExp(c.want ?? '.', 'i');
    const never = c.never ? new RegExp(c.never, 'i') : null;
    if (want.test(item)) itemsRead++;
    const parsed = sanitizeShoppingRequest({
        v: 1, intent: 'find', query: item, mustHaves: [], condition: 'new', quantity: 1, country: 'GB', currency: 'GBP',
        priceMin: null, priceMax: { minor: c.cap, inclusive: true }, budgetSource: 'stated',
    });
    if (!parsed.ok) { console.log(`${c.id} bad request for "${item}"`); continue; }
    const started = Date.now();
    const r = await runShoppingPipeline(parsed.request, { parallelKey, geminiKey, geminiModel: DEFAULT_SHOPPING_GEMINI_MODEL, pageMaxAgeSeconds: Number(Deno.env.get('PAGE_MAX_AGE_SECONDS') ?? 86_400), searchScopes: allScopes ? SEARCH_SCOPES : undefined });
    const ms = Date.now() - started;
    times.push(ms);
    const options = [...r.offers, ...r.unconfirmedDelivery];
    const shops = new Set(options.map((o) => new URL(o.url).hostname)).size;
    const good = options.filter((o) => want.test(o.title) && !(never?.test(o.title)));
    shown += options.length;
    relevant += good.length;
    if (options.length > 0) covered++;
    if (options.length >= 3 && shops >= 2) choice++;
    searchCalls += allScopes ? SEARCH_SCOPES.length : scopesForQuery(item, SEARCH_SCOPES).length;
    pageReads += r.counts.pagesRead + r.counts.pagesFailed + r.counts.listingsRead;
    if (options.length >= MIN_SAVED_OPTIONS && savedUntil(options, Date.now()) !== null) savable++;
    console.log(`${c.id} "${item}" ${r.status} ${ms}ms options=${options.length} shops=${shops} right=${good.length} rejected=${JSON.stringify(r.rejectedCounts)}`);
    for (const o of options) console.log(`   ${good.includes(o) ? ' ' : 'X'} £${(o.itemPriceMinor / 100).toFixed(2)} ${o.merchant} | ${o.title.slice(0, 60)} | copy ${o.evidence.copyDay ?? 'undated'}`);
    rows.push({ id: c.id, item, status: r.status, ms, shops, options: options.map((o) => ({ title: o.title, merchant: o.merchant, minor: o.itemPriceMinor, url: o.url })) });
}

const pct = (a: number, b: number) => `${b === 0 ? 0 : Math.round((a / b) * 100)}% (${a}/${b})`;
times.sort((a, b) => a - b);
const summary = {
    itemRead: pct(itemsRead, itemCases),
    noSearchRight: pct(noSearchRight, noSearchCases),
    relevance: pct(relevant, shown),
    coverage: pct(covered, products),
    choice: pct(choice, products),
    latencyP50Ms: times[Math.floor(times.length / 2)],
    latencyMaxMs: times[times.length - 1],
    searchCalls,
    pageReads,
    savable: pct(savable, products),
};
console.log(JSON.stringify(summary, null, 2));
await Deno.writeTextFile(`${here}results/relevance-age${Deno.env.get('PAGE_MAX_AGE_SECONDS') ?? 86_400}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, JSON.stringify({ summary, rows }, null, 2));
