# Budget product recommendations: live eval, 5 Nov 2026

Status: **the end-to-end comparison could not be run. Every Gemini call returned HTTP 402.** Only the Parallel half
was measured live. No pilot gate is proven; two are already at risk (see "Gates").

## What blocked the run

`GEMINI_API_KEY` from the main checkout `.env` returns `402 Payment Required: "Your prepayment credits are depleted"`
for every model (`gemini-2.5-flash`, `-flash-lite`, `gemini-flash-latest`), on a one-word prompt. The new pipeline
needs Gemini for pass 1 and pass 2, and the baseline (grounded `product_discovery`) needs it too, so neither could be
measured. Nothing was billed to Gemini.

- The error is account-level. It is not specific to this code.
- I could not tell whether this key is the same one the deployed `gemini-proxy` / `shopping-search` use. **If it is,
  production AI features are failing right now.** The owner should check the AI Studio billing page before anything else.
- What was verified without credits: Gemini validates `responseSchema` before it checks billing (a deliberately invalid
  schema returns 400, the valid ones return 402). `PASS1_SCHEMA` and `PASS2_SCHEMA` are therefore accepted by
  `gemini-2.5-flash`. That is the only Gemini-side evidence.

To finish: top up credits, then run
`deno run --allow-net --allow-read --allow-write --allow-env scripts/shopping-eval/run.ts` (both arms, 3 workers). It
writes `scripts/shopping-eval/results/<timestamp>.json` with status, offers, unconfirmed, rejectedCounts, elapsedMs,
stage timings, a page-level trace, Parallel call counts and Gemini token usage per query. Step 4 (spot-check at least
15 offers by re-reading each page) still has to be done on that output.

## Method (what exists now)

- `supabase/functions/_shared/shoppingPipeline.ts` `runShoppingPipeline(request, deps)`: the validate, search, extract,
  verify, select flow moved out of `shopping-search/index.ts` with no behaviour change. Keys, fetch, clock, model id,
  start time and deadline are injected, plus an optional coarse `trace` hook (no page text, no query). `index.ts` keeps
  auth, quota, kill switch, market check and CORS and calls it.
- `scripts/shopping-eval/queries.json`: 30 UK queries. 4 caps that should be feasible, 4 infeasible, 4 min+max ranges,
  2 exact models, 4 accessory traps (case vs phone, screen protector), 3 new-vs-refurbished, 3 cheap shipping-sensitive
  (<£10), and everyday student items (kettle, desk lamp, backpack, air fryer, coat, calculator, trainers, textbook,
  bookcase, bottle, yoga mat). `expectFeasible` is my label, not human-confirmed; four are marked `unknown`.
- `scripts/shopping-eval/run.ts`: modes `both` (new and baseline started together per query, so they see the same web),
  `new`, `baseline`, and `parallel` (no Gemini). Concurrency capped at 3. Baseline is Gemini + `googleSearch` with the
  `product_discovery` prompt shape (persona boilerplate omitted), `gemini-2.5-flash`, temperature 0.3.
- The `parallel` mode is what ran: for each query, the real `parallelSearch`, then up to 3 pages on distinct hosts
  whose search excerpt shows a £ price (a stand-in for pass 1), each fetched with the real `parallelExtract` payload
  (fresh fetch, `disable_cache_fallback: true`). Regexes then measure what evidence the pages contain. Raw output:
  `scripts/shopping-eval/results/2026-11-05T02-19-58-015Z.json` (30 queries, 30 searches, 78 extracts).

## Results

### Baseline vs new

| Metric | Baseline (grounded Gemini) | New pipeline |
| --- | --- | --- |
| Coverage on feasible queries | not measured | not measured |
| In-range rate | not measured | not measured |
| Spot-check accuracy (>=15 offers) | not measured | not measured |
| Unconfirmed-delivery rate | n/a | not measured (ceiling below) |
| p50 / p95 latency | not measured | not measured (lower bound below) |
| Cost per search | not measured | provider ~$0.005 (plan rate); Gemini tokens not measured |

### Parallel half, measured live (30 queries)

| Measure | Value |
| --- | --- |
| Search latency p50 / p95 / max | 0.85 s / 1.33 s / 1.86 s. Always 10 results (9 for two queries). |
| Search results whose excerpt shows a £ price | 86% (257 of 298) |
| Search results with a category, collection or compare path | 25 of 298 (8%), so pass 1 must keep filtering them |
| Queries with no £-priced search result to probe | 1 (q09 textbook); q17 laptop had only 1 |
| Extract calls that returned page text | **37 of 78 (47%)** |
| Extract failures | 29 `timeout` (Parallel gave up at our 6 s fetch limit), 12 `http_error` (retailers blocking, e.g. Selfridges, Tesco, Amazon) |
| Queries where none of the probed pages could be read | 6 of 30 (q03, q11, q17, q21, q25, q26) |
| Extract latency, successful calls p50 / p95 | 2.5 s / 7.3 s |
| Readable pages showing a delivery amount or "free delivery" | 21 of 37 (57%); 16 show an amount, 16 a free-delivery phrase, some both |
| Readable pages with a stock cue | 27 of 37 (73%) |
| `acquired_at` returned | always midnight UTC (a date, not a time) |
| Markdown link syntax as a share of page text | 32% on average |
| First-result lower bound (search + fastest readable extract, **no Gemini time**) | p50 2.9 s, **p95 8.1 s**, max 8.2 s (23 queries that had a readable page) |

A second check on 15 URLs, four extract variants each: current settings 11 of 15 readable (73%); allowing cached
fallback 14 of 15 (93%, p50 0.35 s); 15 s fetch timeout 13 of 15 (but 13.6 s worst case); full content instead of
excerpts 12 of 15. The 47% and 73% rates differ, so extract reliability is noisy. I did not change
`disable_cache_fallback`, because it is what stops a stale cached price being shown. It is the main coverage cost of
that rule, and the owner should decide it with the real end-to-end numbers.

## Bugs found and fixed

1. **Extract page text was cut at 2,500 characters** (`parallelClient.parsePages`, one limit for search and extract).
   Live extracts return 4.5k to 8k characters per page, and delivery and stock lines sit towards the end, so Gemini
   pass 2 never saw them and most offers would have landed in "delivery not confirmed". Extract now keeps up to
   `EXTRACT_EXCERPT_CHARS` (6,000, also what we ask Parallel for; `max_chars_total` raised to 12,000). Search snippets
   stay at 2,500. The pipeline still caps what goes to Gemini at 6,000. Tests added in `parallelClient.test.ts`.
   *Effect not yet measured end to end.*
2. Eval-only: `run.ts` declares the `Deno` global so the app's `tsc` stays clean.

No other defect could be confirmed without Gemini. I changed no hard rule: range, delivery included in the cap,
server-resolved URLs and "unknown price is not £0" are untouched.

## Problems found, not fixed

- **No offer can ever be `verified`.** Parallel's `acquired_at` is a date at 00:00:00Z, which
  `parseProviderTimestamp` correctly refuses as a freshness time. Every offer will be `price_found` and the UI must say
  "Price found", never "checked just now". This is the plan's expected fallback, now confirmed live.
- **Extract coverage is the weak link** (47% in the full run). Selfridges, Tesco, Ocado and Amazon pages were never
  readable; many small retailers time out at 6 s. With the 7 s extract timeout and 4 s pass 2 inside a 15 s deadline,
  a slow page also eats the first-result budget.
- **Delivery will often be unconfirmed.** 43% of readable pages show no delivery amount or free phrase at all, and
  "free over £40" style text is correctly not treated as free. Expect a large share of results in the
  "delivery not confirmed" list on cheap items.
- **Link noise**: about a third of each page is `[text](url)` markup. Stripping it before pass 2 would give Gemini more
  real content within the 6,000-character cap. Not done: it changes the text that quoted snippets are checked against,
  and I could not test that without Gemini.
- Retailer blocking and timeouts mean "feasible" queries such as the desk lamp, yoga mat and water bottle (q03, q25, q26)
  may return empty or error purely because no page could be read.

## Gates (plan, third slice)

| Gate | Result |
| --- | --- |
| >=90% of human-confirmed feasible queries have >=1 correct verified match | **Not measured.** Extract readability of 47% makes this unlikely to pass as configured. |
| Zero known cap violations | **Not measured live.** Deterministic tests pass (`shoppingOffers`, `shoppingPipeline`: over-cap, delivery pushing over cap, unknown delivery kept out of the main list, hallucinated price quote dropped, model-typed URL ignored). |
| p95 first result <= 8 s | **Likely fails.** The lower bound without any Gemini call is already 8.1 s at p95. |
| 15 s overall deadline | Mechanism tested (a hung page is abandoned and the verified one returns as `partial` at 2 s in the test). Live p95 not measured. |
| Every displayed offer's price and link tied to the same page | Enforced in code and tests; no live spot-check done (step 4 not possible). |
| Verified-offer freshness | **Fails by construction**: nothing is `verified` (see above). |

Plainly: the pilot gates are **not met and not proven**. Rollout stays blocked until the end-to-end run is done.

## Cost

Spent this session: about 40 Parallel searches and about 150 extracts (probe runs plus variant tests), roughly $0.30 at
list rates, an upper bound. Gemini: $0 (all calls rejected). Estimated cost per search from the plan: about $0.005 of
Parallel for one search and four extracts, plus Gemini (1 pass-1 call and up to 4 pass-2 calls, not yet measured). The
eval records token usage per query so the next run gives a real figure, including empty searches.

## Verification run

- `npx jest __tests__/shoppingOffers.test.ts __tests__/parallelClient.test.ts __tests__/shoppingPipeline.test.ts`:
  3 suites, 110 tests, all pass (99 existing, plus 1 new parallelClient test, plus 10 new pipeline tests).
- eslint on all touched files: clean. `npx tsc --noEmit -p .`: exit 0. `deno check` on `shopping-search/index.ts` and
  `scripts/shopping-eval/run.ts`: clean.
