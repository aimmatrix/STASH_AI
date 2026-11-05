// scripts/shopping-eval/summarize.mjs
//
//   node scripts/shopping-eval/summarize.mjs results/<run>.json [--rates in,out]
//
// Headline numbers for one eval run (see run.ts). No network, no secrets.
// "Coverage" here is the automatic proxy: the query returned at least one offer
// in the main list (complete total inside the range). Whether those offers are
// CORRECT is the manual spot-check; this script cannot tell.

import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) { console.error('usage: summarize.mjs <results.json> [--rates in,out]'); process.exit(2); }
const rIdx = process.argv.indexOf('--rates');
const [rateIn, rateOut] = (rIdx > 0 ? process.argv[rIdx + 1] : '0.25,1.50').split(',').map(Number);
const run = JSON.parse(readFileSync(file, 'utf8'));
// --drop-excerpts: project the run as if search-excerpt evidence were off (the shipped default).
if (process.argv.includes('--drop-excerpts')) {
    for (const r of run.results) {
        if (!r.new || r.new.crashed) continue;
        r.new.offers = r.new.offers.filter((o) => !o.fromExcerpt);
        r.new.unconfirmed = r.new.unconfirmed.filter((o) => !o.fromExcerpt);
    }
}

const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}% (${n}/${d})` : 'n/a');
const sorted = (a) => [...a].sort((x, y) => x - y);
const q = (a, p) => { const s = sorted(a); return s.length ? s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)] : null; };
const sec = (ms) => (ms === null || ms === undefined ? 'n/a' : `${(ms / 1000).toFixed(1)}s`);

const rows = run.results;
const feasible = rows.filter((r) => r.expectFeasible === 'feasible');
const infeasible = rows.filter((r) => r.expectFeasible === 'infeasible');
const news = rows.filter((r) => r.new && !r.new.crashed);

console.log(`run ${run.runStartedAt}  model(new)=${run.newModel}  queries=${rows.length}`);

if (news.length) {
    const hasMain = (r) => r.new.offers.length > 0;
    const hasAny = (r) => r.new.offers.length + r.new.unconfirmed.length > 0;
    console.log('\nNEW PIPELINE');
    console.log(' statuses:', JSON.stringify(news.reduce((m, r) => ((m[r.new.status] = (m[r.new.status] ?? 0) + 1), m), {})));
    console.log(' coverage, feasible, main list >=1 offer:', pct(feasible.filter(hasMain).length, feasible.length));
    console.log(' coverage, feasible, main or unconfirmed:', pct(feasible.filter(hasAny).length, feasible.length));
    console.log(' coverage, all queries, main list >=1 offer:', pct(rows.filter((r) => r.new && !r.new.crashed && hasMain(r)).length, rows.length));
    console.log(' coverage, all queries, main or unconfirmed:', pct(rows.filter((r) => r.new && !r.new.crashed && hasAny(r)).length, rows.length));
    console.log(' infeasible queries returning an unconfirmed offer:', infeasible.filter((r) => r.new.unconfirmed.length > 0).map((r) => r.id).join(',') || 'none');
    console.log(' infeasible queries returning a main-list offer (should be 0):', infeasible.filter(hasMain).map((r) => r.id).join(',') || 'none');
    const all = news.flatMap((r) => r.new.offers.map((o) => ({ ...o, _r: r })));
    const inRange = all.filter((o) => {
        const r = o._r;
        return (r.priceMaxPence == null || o.totalMinor <= r.priceMaxPence) && (r.priceMinPence == null || o.totalMinor >= r.priceMinPence);
    });
    console.log(' main-list offers in range (total incl. delivery):', pct(inRange.length, all.length));
    const unc = news.reduce((n, r) => n + r.new.unconfirmed.length, 0);
    console.log(' unconfirmed-delivery share of all returned offers:', pct(unc, unc + all.length));
    console.log(' verified offers:', all.filter((o) => o.verification === 'verified').length);
    const shown = news.flatMap((r) => [...r.new.offers, ...r.new.unconfirmed]);
    console.log(` offers shown: ${all.length} main + ${unc} unconfirmed; stock:`, JSON.stringify(shown.reduce((m, o) => ((m[o.availability] = (m[o.availability] ?? 0) + 1), m), {})));
    const uncOut = news.flatMap((r) => r.new.unconfirmed.filter((o) => r.priceMaxPence != null && o.itemPriceMinor > r.priceMaxPence));
    console.log(' unconfirmed offers whose item price is over the cap (should be 0):', uncOut.length);

    const el = news.map((r) => r.new.elapsedMs);
    const first = news.map((r) => r.new.timings?.firstAcceptedMs).filter((x) => typeof x === 'number');
    console.log(` latency total p50/p95/max: ${sec(q(el, 0.5))} / ${sec(q(el, 0.95))} / ${sec(Math.max(...el))}`);
    console.log(` first accepted offer p50/p95 (${first.length} queries): ${sec(q(first, 0.5))} / ${sec(q(first, 0.95))}`);

    const pageEv = news.flatMap((r) => r.new.trace.filter((e) => e.stage === 'page'));
    const failed = pageEv.filter((e) => e.outcome === 'failed');
    const viaExcerpt = pageEv.filter((e) => e.source === 'search_excerpt');
    console.log(` page reads: ${pageEv.length} attempted (${(pageEv.length / news.length).toFixed(1)} per search), ${pageEv.length - failed.length} read (${pct(pageEv.length - failed.length, pageEv.length)}), ${failed.length} failed; ${viaExcerpt.length} used the search excerpt (extract failed)`);
    const changes = {};
    for (const e of pageEv) if (e.stockChange) changes[e.stockChange] = (changes[e.stockChange] ?? 0) + 1;
    console.log(' stock claims overruled by the page check:', JSON.stringify(changes));
    const backups = {};
    for (const r of news) for (const [k, v] of Object.entries(r.new.meter?.backupCalls ?? {})) {
        backups[k] ??= { ok: 0, failed: 0 };
        backups[k].ok += v.ok;
        backups[k].failed += v.failed;
    }
    console.log(' backup model calls:', JSON.stringify(backups));
    const rejected = news.reduce((m, r) => { for (const [k, v] of Object.entries(r.new.rejectedCounts ?? {})) m[k] = (m[k] ?? 0) + v; return m; }, {});
    console.log(' rejected:', JSON.stringify(rejected));
    const byHost = {};
    for (const e of pageEv) {
        const h = (byHost[e.host.replace(/^www\./, '')] ??= { tried: 0, read: 0, offers: 0 });
        h.tried++;
        if (e.outcome !== 'failed') h.read++;
    }
    for (const r of news) for (const o of [...r.new.offers, ...r.new.unconfirmed]) {
        const h = new URL(o.url).hostname.replace(/^www\./, '');
        if (byHost[h]) byHost[h].offers++;
    }
    console.log(' retailers (tried/read/offers):', Object.entries(byHost).sort((a, b) => b[1].tried - a[1].tried).map(([h, v]) => `${h} ${v.tried}/${v.read}/${v.offers}`).join(', '));
    console.log(' main+unconfirmed offers from excerpt fallback:',
        news.reduce((n, r) => n + [...r.new.offers, ...r.new.unconfirmed].filter((o) => o.fromExcerpt).length, 0));
    const reasons = {};
    for (const e of failed) { const k = String(e.reason ?? '').replace(/\d+/g, 'n').slice(0, 50); reasons[k] = (reasons[k] ?? 0) + 1; }
    console.log(' failure reasons:', JSON.stringify(reasons));

    const m = news.reduce((a, r) => {
        const x = r.new.meter;
        a.s += x.parallelSearch; a.sc += (x.parallelSearchResults ?? []).reduce((n, c) => n + 0.001 + 0.001 * Math.max(0, c - 10), 0);
        a.e += x.parallelExtractUrls; a.gi += x.geminiPromptTokens;
        a.go += x.geminiOutputTokens + x.geminiThoughtTokens; a.gc += x.geminiCalls; a.err += x.geminiErrors.length;
        return a;
    }, { s: 0, sc: 0, e: 0, gi: 0, go: 0, gc: 0, err: 0 });
    // Parallel list rates (docs, 2026-11-05): `fast` search $0.001 + $0.001 per result past 10;
    // Extract $0.001 per URL. Runs before the per-call meter are charged the old flat $0.005.
    const par = (m.sc || m.s * 0.005) + m.e * 0.001;
    const gem = (m.gi * rateIn + m.go * rateOut) / 1e6;
    console.log(` calls: ${m.s} searches, ${m.e} extract URLs, ${m.gc} gemini calls (${m.err} errors), tokens in/out ${m.gi}/${m.go}`);
    console.log(` cost per search: parallel ~$${(par / news.length).toFixed(4)} + gemini $${(gem / news.length).toFixed(4)} = $${((par + gem) / news.length).toFixed(4)}  (run total $${(par + gem).toFixed(2)})`);
}

const bases = rows.filter((r) => r.baseline);
if (bases.length) {
    console.log('\nBASELINE (grounded Gemini)');
    console.log(' statuses:', JSON.stringify(bases.reduce((m, r) => ((m[r.baseline.status] = (m[r.baseline.status] ?? 0) + 1), m), {})));
    const withProducts = (r) => r.baseline.products.length > 0;
    console.log(' coverage, feasible, >=1 product:', pct(feasible.filter(withProducts).length, feasible.length));
    const prods = bases.flatMap((r) => r.baseline.products.map((p) => ({ ...p, _r: r })));
    const capped = prods.filter((p) => p._r.priceMaxPence != null);
    const within = capped.filter((p) => p.estPrice !== null && p.estPrice * 100 <= p._r.priceMaxPence);
    console.log(' products with est_price <= cap (item only, no delivery):', pct(within.length, capped.length));
    console.log(' products with a grounded link:', pct(prods.filter((p) => p.groundedUrl).length, prods.length));
    console.log(' infeasible queries where baseline still returned products:', infeasible.filter(withProducts).map((r) => r.id).join(',') || 'none');
    const el = bases.map((r) => r.baseline.elapsedMs);
    console.log(` latency p50/p95/max: ${sec(q(el, 0.5))} / ${sec(q(el, 0.95))} / ${sec(Math.max(...el))}`);
    const gi = bases.reduce((n, r) => n + r.baseline.meter.geminiPromptTokens, 0);
    const go = bases.reduce((n, r) => n + r.baseline.meter.geminiOutputTokens + r.baseline.meter.geminiThoughtTokens, 0);
    const [bIn, bOut] = [0.30, 2.50];
    const grounding = 0.035; // $35 per 1,000 grounded prompts (list rate; free allowance ignored)
    const per = (gi * bIn + go * bOut) / 1e6 / bases.length + grounding;
    console.log(` cost per search: tokens ${gi}/${go} => ~$${per.toFixed(4)} incl. $0.035 grounding`);
}
