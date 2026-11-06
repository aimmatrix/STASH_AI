# Budget product recommendations: live eval, 5 Nov 2026

**Update, 5 Nov (later): the server was reworked for stock, coverage and speed, but the two full live runs could not
be done because Gemini credits ran out. See "Second pass" at the end. The gates below are still the last real
measurement.**

Status: **end-to-end eval run with Gemini credits. The pipeline does NOT pass the pilot gates.** Coverage on feasible
queries is 9% (baseline 100%, but unverified), total latency p95 is 12 s, and the spot-check found wrong data
(mostly from search-excerpt evidence, which is now off). Rollout stays blocked. What works: no cap violation in any
live run, no hallucinated price, hosts that cannot be read are skipped, and the cheapest Gemini model is as good as
`gemini-2.5-flash` at lower cost.

## How it was run

- 30 UK queries (`scripts/shopping-eval/queries.json`). "Feasible" is my label, not human-confirmed: 22 feasible,
  4 infeasible, 4 unknown.
- `deno run ... scripts/shopping-eval/run.ts --mode both|new [--cached] [--excerpts]`, then
  `node scripts/shopping-eval/summarize.mjs <results.json> [--rates in,out] [--drop-excerpts]`.
- Four full 30-query runs (raw JSON in `scripts/shopping-eval/results/`):

| Run | File | Code | Gemini model | Arms |
| --- | --- | --- | --- | --- |
| R1 | `2026-11-05T02-47-24-087Z` | before changes | `gemini-3.1-flash-lite` ($0.25 / $1.50 per 1M) | new + grounded baseline |
| R2 | `2026-11-05T02-51-03-481Z` | before changes | `gemini-2.5-flash` ($0.30 / $2.50) | new |
| R3 | `2026-11-05T02-55-58-764Z` | read improvements, excerpts ON | `gemini-3.1-flash-lite` | new |
| R4 | `2026-11-05T02-58-06-883Z` | as R3 plus `--cached` (cache fallback allowed) | `gemini-3.1-flash-lite` | new |

  Smaller confirmation runs of the final code (excerpts off) on 12 and 4 queries were also done; they are not
  counted as full runs. Baseline = Gemini + Google Search grounding with the `product_discovery` prompt shape
  (`gemini-2.5-flash`), run once (R1).
- "Coverage" is the automatic proxy: at least one offer returned. Correctness is only known for the offers
  spot-checked below.

## Headline numbers

### Cheap model vs current default (same code, R1 vs R2)

| | `gemini-3.1-flash-lite` (R1) | `gemini-2.5-flash` (R2) |
| --- | --- | --- |
| Feasible queries with >=1 main-list offer | 3/22 (14%) | 2/22 (9%) |
| Statuses ok / empty / error | 4 / 15 / 11 | 4 / 21 / 5 |
| Total latency p50 / p95 | 3.7 s / 9.0 s | 4.5 s / 9.5 s |
| Gemini calls with an error | 0 | 0 |
| Gemini cost per search | $0.0020 | $0.0032 |
| Total cost per search (Parallel + Gemini) | $0.0080 | $0.0096 |

The cheap model is at least as accurate here (the difference in coverage is noise at this size) and about 35%
cheaper on Gemini. **Decision: `gemini-3.1-flash-lite` is now the code default** (`DEFAULT_SHOPPING_GEMINI_MODEL` in
`shoppingPipeline.ts`, used by `shopping-search/index.ts` and the eval; `SHOPPING_GEMINI_MODEL` still overrides;
`geminiModel.ts` untouched). Risk: it is a pinned id; the repo has already had a lite model go 404 (2.5-flash-lite,
1 Sep). `geminiJson` retries once on `fallbackModelFor` for 404/overload-type errors.

### New pipeline (final code) vs grounded baseline

New-pipeline figures are R3 re-computed with search-excerpt offers removed (`--drop-excerpts`), because excerpts are
off in the final code; the 12-query and 4-query confirmation runs of the final code returned the same offers
(totaldigitalstores, Swan, Gadcet, Poundstretcher, IKEA x2, all re-read and matching) plus one RKW trade-site offer that the new SSP/trade rule then removed. Baseline is R1.

| Metric | Baseline (grounded Gemini) | New pipeline (final code) |
| --- | --- | --- |
| Coverage on feasible queries (>=1 offer) | 22/22 (100%), but no delivery, no stock, 46% of products have no link | 2/22 (9%) in the main list |
| In range | 77% of products have a stated price <= cap (item only, delivery ignored) | 100% of main-list offers within the cap incl. delivery (R1 4/4, R3 3/3 incl. excerpt ones, R4 2/2) |
| Infeasible queries that still return products | 4 of 4 (q12, q14, q28, q30) | 0 of 4 |
| Unconfirmed-delivery share of returned offers | n/a (never known) | 40% in R3 (2 of 5), 78% in R4 (7 of 9) |
| Verified (fresh) offers | 0 | 0 (Parallel `acquired_at` is midnight UTC; by design nothing is `verified`) |
| Total latency p50 / p95 / max | 10.2 s / 19.7 s / 19.9 s | 3.8 s / 12.4 s / 12.7 s (R3); no run exceeded 13.1 s |
| First accepted offer p50 / p95 | n/a | 4.1 s / 6.5 s, but only 3 queries had one |
| Cost per search | about $0.0405 (about $0.0055 tokens + $0.035 grounding) | $0.0091 in R3 ($0.0064 Parallel + $0.0027 Gemini) |

Why coverage is low: it is not the model. Of 30 queries, 12 had no in-cap priced product page among the search
results at all (cheap caps such as a 6mm yoga mat <= £15, HDMI cable <= £7 whose real cheapest listing was £7.88),
and many pages that were found are out of stock (q05: 5 of 6 air fryers, q19: 4 of 6 MacBooks; I re-read the Wilko,
Homebase, RKW, liGo and The iOutlet pages and they really are out of stock). The cap includes delivery, and small
shops charge £2 to £5. "Feasible" in my labels often ignored that. So the baseline's 100% is mostly it ignoring the
cap and returning products it cannot price.

### Page reads (the known weak spot)

| | Before (R1) | After (R3, fresh reads) | R4 (cache fallback allowed) |
| --- | --- | --- | --- |
| Pages attempted | 31 | 43 | 46 |
| Pages actually read | 11 (35%) | 29 (67%) | 44 (96%) |
| Failed or skipped | 20 | 14 (4 http error, 4 timeout then excerpt, 4 timeout, 2 blocked host) | 2 |
| Queries ending in `error` | 11 | 0 | 0 |

What changed (all in `shoppingPipeline.ts` / `parallelClient.ts` / `shoppingOffers.ts`):

1. Extract timeout 7 s -> up to 10 s, capped by the 15 s deadline minus a 2.5 s reserve for pass 2. Most failures
   were Parallel giving up at 6 s on slow Shopify-style shops.
2. Up to 6 pages read in parallel (was 4), 15 search results to the model (was 10).
3. Retailers that never read in the eval (Amazon, Tesco, Ocado, Selfridges, Argos) are not picked, so they cost no
   Extract call or slot (`READ_BLOCKED_HOSTS`).
4. Search-excerpt evidence for unreadable pages, labelled `price_found` and `evidence.source = 'search_excerpt'`.
   **Built, measured, and switched OFF by default (`useSearchExcerpts`)**: see the spot-check.
5. `disable_cache_fallback: true` kept. R4 allowed cached pages: reads rose from 67% to 96%, but coverage did not
   improve (any-list 5/22 vs 2/22 with excerpts removed, main-list the same 2/22) and latency got worse (p50 5.0 s
   vs 3.8 s), so the stale-price risk buys nothing. It stays an explicit opt-in (`allowCachedPages`, `--cached`),
   and anything read that way still can never be `verified`.
6. First-offer grace: once one complete in-range offer exists, stragglers get 2.5 s more, then the response goes
   out as `partial` and the leftover calls are aborted.

## Spot-check: 18 offers across 14 retailers, each page re-read independently

Method: re-read each product URL with `curl` (where the site allows it) or Parallel `web_fetch` (live), and compared
title, price, delivery and stock to what the pipeline returned. The pages were read minutes after the runs.

| Result | Count | Offers |
| --- | --- | --- |
| Title, price, delivery and stock all match | 11 | totaldigitalstores JBL, Gadcet Quest (black), Swan Windsor kettle, Poundstretcher Bistro Chef, IKEA Billy x2, Amazon Logitech G305, END. Nike AF1 (price; page was cached from September), Ellington West, EE DualSense, Torch Direct cable |
| Wrong or unusable | 7 | below |

The 7, strictly:

1. **Skinny Food Co air fryer: price mismatch.** Returned £29.99, page shows £24.99. Source: search excerpt (stale).
   *False price.*
2. **The Range desk lamp: delivery and stock.** Counted "Delivery to: B97 from £4.99" as a complete £4.99 delivery,
   and the page says PRE ORDER / "currently unavailable" while the offer said in stock. Source: search excerpt.
3. **Amazon "Core Balance yoga mat": not a product.** The URL was an Amazon search page (`/s?k=`). Source: excerpt.
   *False match.*
4. **RKW Ltd "Presto kettle": trade site.** £13.99 is the "SSP" beside "Log In for Trade Price"; a consumer cannot buy
   at that price. *False price.*
5. **EE Sony WH-CH520: stock.** Returned in stock; live page says "Out of stock, gone for now" for the colour shown.
6. **Gadcet Quest kettle (grey): stock.** Price and delivery match; the page shows "New Out of stock" with no
   in-stock line (the black page has both labels). Stock is unreliable on this page layout.
7. **Argos DualSense: stock unverifiable.** Price £59.99 matches; the page only offers "Check stock". Source: excerpt.

Of the 18 offers, 6 came from search excerpts (4 of those 6 were wrong) and 12 from page reads (3 had a problem).

Fixes made (all with tests): search-excerpt evidence off by default (it caused 1, 2, 3 and 7: four of the six
excerpt-sourced offers were wrong); listing/search/category URLs never picked, and Amazon needs `/dp/`;
delivery quoted as "from / up to / estimated" is unconfirmed, not a total; prices labelled RRP / SSP / trade /
wholesale are rejected; pass-2 prompt now maps pre-order / unavailable / "email when back in stock" to out of
stock and "both or neither" to unknown. **Not fixed**: 5 and 6 (conflicting stock text on page-read offers). A
re-spot-check of the final code is not done beyond the offers it returned in the confirmation runs: 6 matched, the 7th was RKW,
which the trade/SSP rule now rejects (the next run of q02 no longer returned it). Final-config accuracy on page-read offers: 11 of 12 checked had the right price (the RKW miss is fixed
and covered by a test); 10 of 12 had the right stock.

## Gates (plan, third slice)

| Gate | Result |
| --- | --- |
| >=90% of feasible queries have >=1 correct match | **FAILED.** 9% (2/22) main list; baseline 100% but unverifiable. Dominated by search recall, out-of-stock pages and delivery pushing items over the cap, not by the model. |
| Zero known cap violations | **Passed on the data we have.** Every main-list offer in every run was inside the range including delivery (about 16 offers) and 0 of 4 infeasible queries returned an offer. Unit tests cover over-cap, delivery over cap, unknown delivery. Small sample. |
| p95 first result <= 8 s | **FAILED as the user sees it**: total response p95 12.4 s (R3), p50 3.8 s. First accepted offer p95 6.5 s, but on only 3 queries. |
| 15 s overall deadline | **Passed.** Longest response in any run 13.1 s; deadline abort and straggler cancel covered by tests. |
| Every displayed offer's price and link tied to the same page | **FAILED before the fixes** (7 of 18 had a problem, 3 with a wrong price or a non-product page), **not re-proven after**: the confirmation runs of the final code returned 6 matching offers and the RKW one now rejected, but 5 and 6 above are open. |
| Verified-offer freshness | **Fails by construction**: nothing is `verified`; the UI must say "Price found". |

Plainly: the pilot gates are not met. Do not enable the flag.

## What would move coverage (not done)

- A stock/price-aware search step: ask Parallel for several more results and re-search when pass 1 finds nothing in
  range (one retry is about $0.005).
- Treat in-store-only and "from" delivery as separate sections rather than dropping them.
- Better store-level stock reading; the two stock misses are page layouts with several stock labels.
- Human-confirmed feasibility labels; mine are a guess and overstate how many queries have a real answer.

## Cost

Spend this session (list rates, estimate): about $2.6. The four full runs cost $0.24 + $0.29 + $0.27 + $0.28 for the
new pipeline, plus about $1.2 for 30 grounded baseline searches, plus confirmation runs, debug searches and the
spot-check fetches. Gemini tokens in R3: 221k in, 17k out over 69 calls.

## Earlier findings still true (from the first, Parallel-only pass)

- Extract page text was being cut at 2,500 characters; now 6,000 (fixed earlier, tests in `parallelClient.test.ts`).
- `acquired_at` is always midnight UTC, so no offer is ever `verified`.
- About a third of each page is `[text](url)` markdown; stripping it was not attempted.
- Search latency is 0.85 s p50 / 1.33 s p95 for 10 results.

## Verification run

- `npx jest` on `shoppingOffers`, `parallelClient`, `shoppingPipeline`, `shoppingIntent`, `productSuggestionsShopping`,
  `affordabilityCardShopping`, `affordabilityResultCardShopping`; eslint on changed files; `npx tsc --noEmit -p .`;
  `deno check` on `shopping-search/index.ts` and `scripts/shopping-eval/run.ts`. Results are in the commit message
  and the PR.

## Second pass, 5 Nov 2026 (later): stock, coverage, speed

**Read this first: there is no new end-to-end result.** Gemini returned `402 Your prepayment credits are depleted` on
both `gemini-3.1-flash-lite` and `gemini-2.5-flash` from the first attempt, and was still 402 at the end of the work. So
the required two full 30-query runs were NOT done, and no coverage, accuracy, Gemini cost or spot-check number below
comes from the real pipeline. The gates table above still stands. Do not enable the flag.

### What could be measured instead

The real pipeline code ran against live Parallel with Gemini replaced by a crude stand-in (a scratch script, not in the
repo; the raw files were left in `/tmp`, not in `results/`). It waits the measured Gemini delays (pass 1 1.7 to 1.9 s,
pass 2 1.0 to 1.15 s), takes the first £ amount after the page title as the price, matches titles by shared words,
reads delivery with one regex, and ALWAYS claims `in_stock`, so every stock decision shown comes from the code.

This is good evidence for timing, retailer reach, read rate and the stock check. **It is not evidence of coverage or
correctness.** The stand-in has no judgement about variants or delivery: its "offers" are unchecked and it let
q14 and q30 (infeasible) through as unconfirmed, which real Gemini may or may not do. The offer counts below are only
there to show the plumbing delivers offers.

| Stand-in pass, 30 queries | A: first build | B: lists rebuilt, slots released | C: final code |
| --- | --- | --- | --- |
| Pages read / attempted | 91 / 201 (45%) | 163 / 218 (75%) | 131 / 211 (62%) |
| Pages attempted per search | 6.7 | 7.3 | 7.0 |
| Total latency p50 / p95 / max | 10.9 / 11.7 / 12.1 s | 7.5 / 11.3 / 11.5 s | 10.0 / 11.6 / 12.1 s |
| First complete offer p50 / p95 | 7.2 / 11.1 s (3 queries) | 4.1 / 5.0 s (6 queries) | 5.1 / 8.7 s (4 queries) |
| Parallel cost per search | $0.0097 | $0.0103 | $0.0101 |
| Over-cap main-list offers | 0 of 3 | 0 of 9 | 0 of 5 |
| Unconfirmed offers with item price over cap | 0 | 0 | 0 |
| Plumbing only: any list, 22 feasible / all 30 | 13 / 17 | 15 / 21 | 13 / 19 |
| Plumbing only: main list, 22 feasible / all 30 | 3 / 3 | 5 / 6 | 3 / 4 |

B and C differ by little code (C skips the model on pages already known to be out of stock, and uses slightly longer
stand-in delays), so the 75% against 62% read rate, and p50 7.5 s against 10.0 s, is mostly Parallel and the retailers
varying from run to run. Read rate is not stable. Expect that range, not one number.

The p50 of 10 s in C is the "only unconfirmed offers" wait, and the stand-in reads delivery badly, so far more queries
sit in that wait than should. Queries with a complete offer finished at p50 7.6 s, worst 9.0 s in pass C. So "about 8 s"
is close but was overshot by a second. Real timing needs a real run.

### What changed

**Stock (deterministic, `stockSignals` + `reconcileAvailability` in `shoppingOffers.ts`).** Extract now also returns the
whole page (`full_content`, same price per URL), because excerpts are chosen by relevance and can drop the one line that
matters. It is scanned by code and never sent to Gemini whole. `in_stock` needs the model to claim it, the page to
positively say it, and nothing to contradict it. Worded negative with no worded positive is `out_of_stock`, even with a
leftover button. Bare label with no positive at all is `out_of_stock`. Both is `unknown`. Nothing on the page is
`unknown`. Unknown-stock offers stay, and always rank after in-stock ones.

Every rule comes from a page seen live. GAME prints "Add to bag" and "Out of stock" together on items it sells. EE's
"This is out of stock right now" sits ABOVE the product title. Wilko's template has "How pre-order works" and
"Unavailable for Click & Collect" on in-stock items. Scan has "Notify Me" for price changes. John Lewis lists options as
"+ 8-9 years currently unavailable". Other-product sections, reviews, filters, size lines and store stock are ignored.

I reviewed the lines the check matched on the 91 pages of pass A and the out-of-stock calls of pass C. This was a read of
the matched lines, not a re-check of each live page. The lines for EE, John Lewis ("No longer available online",
"Currently out of stock online", "Email me when available" on a `?size=9` link), B&Q, Box, Cooksmill ("discontinued"),
Superdrug, The iOutlet and Cash Converters all read as real. Three false hits were found and fixed (the John Lewis option
line, a GAME "Coming Soon" banner, "Unavailable for international delivery"). The same review has not been repeated
across a full run, so more false hits are likely.

Spot-check failures 5 and 6: **EE is fixed and seen live** (rejected in pass C on the real page). **Gadcet grey is fixed
on its real wording in a test only**: the live page also has "In Stock – Ready to Dispatch", so it comes out `unknown`, and
the live read of that page timed out in pass C.

A button alone ("Add to basket", no negative) still counts as positive. 53 of the 131 pages in pass C were in that
position. It is the weakest part of `in_stock`, because a basket button can belong to another product on the page.

**Coverage.** The open web's top 10 is mostly small shops, so three searches now run at once: the open web and two lists
of major UK retailers (`RETAILER_DOMAINS`). Results that cannot be product pages or cannot be read are dropped before the
model sees them. A product result with no price in its excerpt may now be read; every shown price must still be proven on
the page. Reads run as a pool: 6 at once, up to 10 in all, stopping at 2 complete offers. A page that fails frees its slot,
and a read still going after 3.5 s frees its slot and keeps running. Delivery and stock lines the excerpts missed are added
to the page text for pass 2, and quotes are still checked against it. Unconfirmed delivery still holds up to 2 offers with
the item price in range (test added). A price marked ex VAT is now rejected, and `business.` shops are never read.

A retry search was NOT built: with three scopes pass 1 rarely came back empty in these passes, so it needs real data first.

**Latency.** With a complete offer the response goes out by 8 s (an offer landing later still gets 0.3 s). With only
unconfirmed offers, by 10 s. Reads are capped at 9 s (Parallel told 8 s). **The 15 s hard deadline is unchanged**; the
client timeout is 25 s (`lib/productSuggestions.ts`), so it has room.

**Pro ceiling.** `consume_free_action` returns early for Pro, so it cannot cap them. `rate_limit_hit` can, with no
migration: the RPC already exists, takes a text key and a window, and other functions call it from a service client. Pro
is now 100 searches per UTC day, failing closed like the free cap. Not exercised live; only the Pro detection has a test.

### Retailers: what can really be read (Parallel only, 5 Nov)

| Result | Retailers |
| --- | --- |
| Read nearly every time, usually under 6 s | B&Q (`diy.com`), Wickes, Toolstation, B&M, Wayfair, Robert Dyas, Box, Overclockers, Laptops Direct, Appliances Direct, Mobile Phones Direct, Decathlon (`/p/` pages), Morrisons |
| Mixed | John Lewis (about 2 in 3), Scan, Wilko, Dunelm, Mountain Warehouse, Ebuyer, GAME, Halfords and Matalan (1 of 1 each, so unproven) |
| Worked, then stopped | **Currys** (3 of 3 first, then 1 of 32: 403s and timeouts), **Superdrug** (3 of 3, then 0 of 4), Sports Direct (many 404s from old URLs) |
| Read last (timed out) | Very, Next, Back Market, Smyths, JD Sports, Screwfix, Boots |
| Never read (blocked list) | **eBay UK (1 of 22)**, Argos, Amazon, Tesco, Ocado, Selfridges, Ryman, Waterstones, musicMagpie, HMV, Blacks, Go Outdoors, Foyles, Chemist Direct |

So several names on the wanted list are reached by search but cannot be read reliably: Currys, Very, Boots, Superdrug,
Smyths, Screwfix, eBay. Parallel has no fix for these here; `disable_cache_fallback` stays on. eBay needs its own API.

### Cost

Parallel's pricing page says `fast` search is $0.001 plus $0.001 per result past 10, and Extract is $0.001 per URL. The
old summary's flat $0.005 per search was wrong; a 15-result search was really $0.006. Three 10-result searches are $0.003,
cheaper than the old single call. `summarize.mjs` now meters this per call.

Parallel measured $0.010 per search. **Gemini is an estimate, not a measurement**: 4.8 model calls per search, at the
R3 token rates and a bigger pass 1, is about $0.007, so about **$0.017 per search in total**. It could land near the $0.02
target. Confirm from a real run. Spend this session: about $1.3 of Parallel, $0 of Gemini.

### Still failing or unknown

- **Every gate is unproven.** Needs Gemini credits, then two full runs and a new spot-check.
- The pass-1 and pass-2 prompts and the pass-1 schema changed (nullable price) and have **never run against real Gemini**.
- Main-list coverage depends on Gemini reading delivery, which is exactly what could not be tested.
- Read rate swings between 62% and 75%, and top retailers come and go.
- Button-only `in_stock`, as above.
- When Gemini returns 402, a search returns `error`. The OpenAI failover from PR #218 is not used here.

### To finish, once credits are back

Run `scripts/shopping-eval/run.ts --mode new` twice a few minutes apart, then `summarize.mjs` on each, and re-spot-check.

## Third pass: OpenAI failover runs (5 Nov, about 15:15 UTC)

Gemini still returned 402 after the owner's top-up, polled for 20 minutes to 15:17 UTC. The owner asked to use OpenAI, so
every model call below ran on `gpt-4o-mini` through the failover, with the key in `.env.bench` (not production's key).
**These are failover results, not Gemini results.** The summary's "gemini" token and cost lines are 0 because OpenAI use
is not metered by the eval. Commit 26b52628 gave failover its own time budget; before it, every search failed.

| Metric | Run 1 `15-13-48` | Run 2 `15-15-30` |
| --- | --- | --- |
| Feasible queries, main list | 14% (3/22) | 9% (2/22) |
| Feasible queries, main or unconfirmed | 64% (14/22) | 45% (10/22) |
| Queries with status `error` | 6 | 7 |
| Infeasible queries returning an offer | 0 | 0 |
| Offers over the cap | 0 | 0 |
| Total response p50 / p95 / max | 10.0 / 11.9 / 13.0 s | 8.2 / 11.6 / 12.8 s |
| Page reads succeeded | 48% | 78% |

Causes seen: `gpt-4o-mini` pass 1 hit the 8 s cap on 1 and 3 queries; pass 2 calls were aborted by the reply window; two
pass 1 calls failed with `fetch failed`; most offers had no confirmed delivery (76% and 89%).

Independent spot-check of all 29 unique offers against the live pages (an AI agent, not a person): 23 correct, 0 wrong
prices, 0 wrong delivery. Six had problems: 4 links went to listing pages (q06, q11, q22 kenable, q29; q11 and q29 were
main-list offers, so 2 of 6), 1 wrong product (q22 extension cable), 1 missed out-of-stock (q05 Dunelm, shown as unknown).

Gates: coverage fails, p95 fails, and the "price and link tied to one product page" gate fails. Do not enable the flag.

## Fourth pass: Groq then OpenAI failover (5 Nov, about 16:30 UTC)

Gemini was still 402 at 16:31 UTC. Chain: Gemini, Groq (`qwen/qwen3.8-27b`, a free-tier key, not production's key), then
`gpt-4o-mini`. Two runs on `4fdc6c38`, which also fixed a real bug: `gpt-4o-mini` often wrapped replies in the schema's
`{"type":"OBJECT","properties":...}`, so products it found read as none found.

| Metric | Run 1 `16-28-15` | Run 2 `16-29-46` |
| --- | --- | --- |
| Feasible queries, main list | 9% (2/22) | 14% (3/22) |
| Feasible queries, main or unconfirmed | 41% (9/22) | 50% (11/22) |
| Queries with status `error` | 3 | 6 |
| Infeasible queries returning an offer | 0 | 0 |
| Offers over the cap | 0 | 0 |
| Total response p50 / p95 / max | 9.6 / 11.6 / 11.8 s | 9.8 / 11.8 / 12.7 s |
| Groq calls ok / failed | 6 / 70 | 6 / 77 |

Groq failed on most calls because this key allows about 7,000 input tokens a minute; the errors seen in isolation were 413
and 429. So these runs are close to OpenAI only. OpenAI answered every call that reached it, apart from timeouts.

Independent spot-check of all 28 unique offers (an AI agent): 26 correct, 0 wrong prices, 0 bad links, 0 wrong delivery.
One wrong product (q03, an outdoor light) and one out-of-stock shown as unknown (q05 Dunelm again).

Gates: coverage and p95 still fail. Zero cap violations and the 15 s deadline pass. Do not enable the flag.

## 2026-11-05 evening: broad searches and cached reads

Device test: "Can I afford £60 shoes" came back empty three times. Search mostly returned category pages (dropped by design), no retailer list covered clothes or shoes, and live page reads timed out.

Changes: a `retail_fashion` scope (only shops Parallel could read); category pages read for product links, which then go through the normal read and checks (a category page is never evidence); reads start as soon as links arrive rather than after pass 1; a 3 s live attempt then Parallel's cached copy; the response leaves once three delivery-unconfirmed offers are in.

| Run (30 queries, OpenAI failover) | Main list, feasible | Main or unconfirmed, feasible | Offers shown | Page reads OK | Latency p50 / p95 | First offer p50 |
|---|---|---|---|---|---|---|
| Before (16:28 / 16:29) | 9% / 14% | 41% / 50% | 15 / 19 | 68% / 74% | 9.6 / 11.6 s, 9.8 / 11.8 s | 9.6 / 9.3 s |
| Harvest, live reads only (19:37) | 9% | 41% | 12 | 37% | 11.5 / 14.2 s | 8.1 s |
| Harvest, cached fallback (19:41) | 9% | 55% | 27 | 78% | 9.9 / 13.6 s | 5.0 s |

Price check on the 19:41 run: all 27 offers re-read live with a 25 s limit, 27 of 27 prices still on the page (the script's one mismatch was IKEA printing `£ 35`). The 20:56 run below found one that was not, so `Price found` stays the most the card may claim.

Still failing: delivery is unconfirmed on 89% of offers, so the main list is far below the plan's 90% gate. This eval leans on exact models and accessory traps; it has no broad one-word query, which is where this work helps most.

## 2026-11-05 20:56: more than one option

Device test on build 156: one option. The search stopped at the 10 s limit with 1 of 11 pages finished; pass 1 took 5.8 s, so its picks could not finish in time.

Changes: the response waits for three offers from two shops, up to 13 s; each shop's first link is read before any shop's second; a shop's third offer sits behind every other shop's.

| Run (30 queries, cached fallback, OpenAI failover) | Options | No option | 2+ options | 2+ shops | Feasible with an option | Latency p50 / p95 |
|---|---|---|---|---|---|---|
| 19:41 | 27 | 16 | 7 | 5 | 55% | 10.0 / 13.6 s |
| 20:56 | 36 | 13 | 11 | 8 | 64% | 11.4 / 13.0 s |

Five broad live searches gave 4-5 options from 2-3 shops in 7-13 s.

Price check on all 36: 31 matched, 3 could not be re-read, 2 differed.
- Sony WH-1000XM5 at John Lewis: shown at £199 under a £200 limit, live £229.99. A stale price most likely from a cached copy (the live re-read has since refreshed Parallel's copy, so this cannot be proved). It should not have passed the limit.
- Skinny Food air fryer: shown at £24.99, re-read £31.24, but that read landed on the shop's `/en-us/` page, so this is the re-read's fault, not a wrong offer.

Across both runs: 1 stale price in 60 that could be re-read, and it is the harmful kind, passing a limit it should have failed. Parallel returns a date with no time for every read, so a cached read cannot be told from a live one.

## 2026-11-05 22:30: the right thing, not just a thing

Device test: "I want to buy my girlfriend a new bag" searched for "Girlfriend" and showed a Girlfriend Collective bra and a blow-up doll. Two faults: `extractItem` took the recipient as the item, and no rule asked whether an offer was what was wanted.

Now: rules first, then points. An offer is out if the model does not say it is the wanted kind of item (`isWantedItem`), if it is an adult product (model flag and a code list), or on the existing price, stock and page rules. Survivors are ranked by `OFFER_SCORE_POINTS` (100 in all). A query naming only a person or "gift" is not searched.

`scripts/shopping-eval/relevance.ts` runs real messages end to end and scores the words searched and every option shown.

| Relevance test (11 messages) | Result |
|---|---|
| Item read correctly | 9 of 9 |
| No search when no product named | 2 of 2 |
| Options of the right kind | 31 of 33 by word list; the 2 misses are trainers with "Lace" in the name and walking pumps, both shoes |
| Product messages with an option | 9 of 9 |
| 3+ options from 2+ shops | 8 of 9 |
| Latency p50 / max | 8.7 / 13.0 s |

30-query eval, 22:39: feasible with an option 68% (was 64%), with a full total 18% (was 9%), p50 9.7 s.

These ran with `extractPurchase` from this branch. The item fix only reaches the app through `gemini-proxy`.

## 2026-11-06: no old prices

Owner decision: an out-of-date price must not be shown. Forcing Parallel's fallback on 48 product pages showed `acquired_at` is the real date of the copy, including one from 14 Sep, so the stale Sony price was not a fluke.

Product pages now use `max_age_seconds: 86400` with `disable_cache_fallback: true`, and the pipeline refuses any copy dated more than a day old. Category pages still may use any copy: they only supply links.

| Limit | Run | Options | 3+ options from 2+ shops | Prices matched live | p50 |
|---|---|---|---|---|---|
| 1 hour | 9 usual messages, first run | 21 | 4 of 9 | not checked | 11.8 s |
| 24 hours | same messages, straight after | 35 | 9 of 9 | not checked; warmed by the run above | 6.2 s |
| 24 hours | 9 untouched items | 20 | 4 of 9 | 20 of 20 | 11.4 s |

The third row is the fair one for a first-time search. Every search found something and no price was wrong, at the cost of fewer options on items nobody has searched recently. A price can still change within the 24 hours.
