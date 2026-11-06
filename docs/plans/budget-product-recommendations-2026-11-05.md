# Budget product recommendations — revised plan

Reviewed 5 November 2026. Status: reviewed design and implementation plan; app changes and live provider evaluation are still to do.

## Outcome

Help someone find a relevant item within their stated price range, with a credible total price and a clear explanation of the effect on their money. Returning one trustworthy match, or explaining that none could be confirmed, is a successful outcome. Filling four cards is not a requirement.

Keep Parallel as the proposed discovery provider. The highest-priority improvements are enforcing the user's constraints, validating offers, and applying the app's affordability rules consistently. Changing search provider alone does not solve these problems.

## Review scope and evidence

Read the earlier proposal and checked the implementation on `origin/main` at `810cd4a3b3d612958ba47273c740e29eb50b720c`. A live `git ls-remote` check confirmed that was still remote main during this review. The shared checkout has unrelated edits and an older branch; no app files were changed. Implementation should start in a clean task worktree from a freshly verified base.

Confirmed in that source:

- `lib/gemini_v2.ts` and `app/assistant/[id].tsx` retain a single `price`, item query and label. `ProductDiscoveryParams` in `lib/productSuggestions.ts` has no explicit price-range fields. A range could survive incidentally in query text, but there is no structured end-to-end enforcement.
- `supabase/functions/gemini-proxy/index.ts`, action `product_discovery`, treats the remaining pool as ranking context and instructs the model not to return an empty list because the budget is small.
- The server normalizes invalid/non-positive prices to zero. The client also defaults unparseable prices to zero, allowing an unverified price into the display.
- The client uses the whole discretionary pool as its comfortable threshold. `lib/affordability.ts` uses a lower green threshold plus an independent balance/bills/buffer guard. Product classification does not run that guard.
- A zero pool produces an infinite outlier threshold and the comfortable tier. Contrary to its comment, `components/AffordabilityCard.tsx` renders that tier as “Fits your budget”. Zero and unknown need distinct states.
- The client takes four results before sorting. Product prices are rounded to whole amounts and rendered using the card's currency symbol, without checking the offer currency matches it.
- Successful empty searches are presented as fetch failures. The proxy still hard-codes student-specific wording.
- The eBay function and its `_shared/ebayItem.ts` normalizer provide useful provider-backed price/link validation. The current mapper does not include shipping in the price band. Its comments reference wishlist modules absent from main, so comments are not proof of an active client integration.

The earlier PostHog numbers are historical context, not a fresh analysis in this review. No deployed function, affiliate approval, production secret, or live shopping result was verified here.

## 1. Separate shopping intent from affordability

Introduce a versioned request contract shared by Atlas parsing, the app, and the server. Keep these separate:

- `intent`: find products, evaluate a specific purchase, or browse for later.
- `query`, requested model/variant, quantity, must-have requirements, and optional use case.
- `priceMin`, `priceMax`, currency, and whether each bound is inclusive. Store money in currency-aware integer minor units at validation boundaries.
- `budgetSource`: explicitly stated, suggested from affordability, or unknown.
- Country, condition preference (new by default; refurbished/used only when requested or selected), and any essential compatibility requirement.
- `purchasePrice` for “Can I buy this £50 item?”; this is not automatically a £50 search cap.

“Under £50” is an exclusive cap; “up to £50” is inclusive; “£30–£50” retains both bounds. “Around £50” is not a license to silently invent a larger maximum: show the proposed ceiling for editing. Preserve constraints when the user says “wireless”, “only new”, or “make it £40” in a later turn. Reset irrelevant constraints when the product changes.

Show a compact interpretation such as “Wireless headphones · under £50 · new · UK”, with a quiet edit action. Ask only for missing information that prevents a useful search: for example, laptop compatibility when the requested accessory depends on it. Keep optional preferences behind “Refine search”.

An explicit search cap is always enforced, including when the user's wallet could cover more. It does not prove that spending that amount is affordable. For an open-ended “what can I afford?” request, propose a visible conservative ceiling using the existing affordability engine, including its solvency guard. Do not derive a new competing formula from the wallet alone.

For a known zero spending capacity, do not recommend buying now. Offer saving for the item or explicitly browsing for later. For missing financial data, an explicit price range can still drive shopping results, but omit affordability claims and say the budget impact is unavailable.

## 2. Find offers, then verify them

Suggested flow:

1. Validate the request and retain its constraints in structured form.
2. Search for retailer product pages using Parallel. For requests allowing used/refurbished items, add the existing eBay adapter once its delivery/condition handling is extended and tested.
3. Use Gemini structured extraction to identify candidate offers from those sources. Require a source ID and evidence for each factual field. The server resolves IDs to URLs; the model never supplies the final purchase URL.
4. Inspect a bounded shortlist of product pages for exact variant, full price, availability, delivery and condition. Prefer structured retailer/API offer fields when available; an LLM can normalize page evidence but cannot invent missing facts.
5. Apply deterministic validation and all hard constraints, deduplicate, rank, then take up to four.
6. Evaluate each accepted total through the same affordability engine used by the purchase check. Generate budget-impact language from that result.

A URL appearing in search results is insufficient: it may be a review, category page, accessory, different variant or unavailable listing. Joining a price and URL by merchant name is also insufficient. Keep the product identity, price, currency and link tied to the same offer.

Minimum normalized offer fields:

- Provider/source ID, canonical retailer URL, merchant, product/variant ID where available, title, condition and quantity.
- Item price, currency, delivery cost, known mandatory fees, total cost, and whether that total is complete.
- Stock/availability status; supported delivery country; relevant delivery/collection conditions.
- Price evidence, source observation time if supplied, retrieval time, verification status and rejection reasons.
- Affiliate URL and attribution state as separate optional fields, added after ranking.

Reject non-finite, negative, zero-as-missing, installment-only, auction-bid and incompatible-currency prices. Reject wrong variants, accessories masquerading as the product, and unavailable offers. Member discounts, trade-ins and conditional vouchers do not count as the ordinary payable price unless eligibility and conditions are explicit.

Include delivery and mandatory charges in the upper-budget test. Unknown shipping is not free shipping: an offer can appear in a clearly separate “Delivery cost not confirmed” disclosure, but cannot carry a confirmed within-budget label. Collection-only prices need an explicit collection condition and must not silently replace delivered prices. Cross-border duties or unknown taxes make the total incomplete.

Every item in the main results must pass the stated range. Never automatically increase the budget, change new to used, or show a stretch purchase to fill an empty result set. Offer a clearly named refinement instead.

## 3. Make the financial explanation consistent

Reuse `evaluateAffordability` and reconcile it with `_shared/purchaseCheck.ts` before introducing any new thresholds. Test parity for the inputs this flow uses; do not rewrite the budget engine as part of the search integration.

Evaluate the full payable amount using fresh account context. Preserve committed bills, buffer, goal holds, overspending and the correct budget/runway/stretch horizon. Unknown data yields an unknown assessment, not green. Use the same calculation for the card badge and its explanation; do not ask a model to decide affordability.

Separate “Within your £50 limit” from the financial impact. Show remaining spending money or allowance after purchase when it can be calculated reliably. A product inside the search range can still require saving first. Lead with financially suitable results when available; explicitly requested browse-for-later results remain distinguishable from a buy-now recommendation.

Recalculate impact when the financial context changes or the user opens an older result. Old chat results must not retain a reassuring badge after the user's balance has fallen. A stale price refresh that fails must lose its freshness claim.

## 4. Rank for usefulness

Hard requirements come before ranking: category/variant, condition, currency, region, complete total and requested range.

Among eligible offers, rank by suitability for the stated use, affordability assessment, strength/freshness of evidence, and total cost. Deduplicate identical variants across sellers while retaining the best usable offer. Avoid pretending that the cheapest item is always best; unsupported battery-life, durability, ratings or warranty claims must not appear in “why this fits”.

Show one lead match and up to three meaningful alternatives, each with a short evidence-backed reason or tradeoff. Affiliate commission must not affect order or exclude a better non-affiliate result. Apply Amazon/Skimlinks/eBay attribution only to validated retailer URLs with the appropriate active program and marketplace; fall back to the same direct product URL if attribution is unavailable. Never replace an exact product link with a search page while preserving an exact-price claim.

## 5. Use Parallel with explicit freshness and latency limits

Use server-side `/v1/search`, starting with `mode: fast` and `advanced_settings.location: gb` for the UK pilot. Geo-targeting is not proof of GBP pricing or UK delivery. Validate returned offers independently. The current Search and Extract request shapes differ from older beta examples. [Search API](https://docs.parallel.ai/search/search-quickstart), [advanced settings](https://docs.parallel.ai/search/advanced-search-settings).

Extract is not guaranteed to read a retailer live on every call. Configure `advanced_settings.fetch_policy` deliberately: `max_age_seconds: 86400` and `disable_cache_fallback: true` for product pages (changed 2026-11-06, see the eval doc): a copy up to a day old may be used, anything older needs a live read or there is no offer. Category pages, which only supply links, may use any copy. The documented minimum age is ten minutes. Preserve the actual source age where available; retrieval time alone cannot justify “Price checked just now”. Use “Price found…” when freshness cannot be established. A fresh page is still not a checkout guarantee. [Extract settings](https://docs.parallel.ai/extract/advanced-extract-settings).

The previous sub-second claim applies, at best, to one search operation. Extraction and model calls add time. Proposed pilot targets: first verified result within eight seconds at p95 and a fifteen-second overall deadline. These are targets to measure, not provider guarantees. Return already-verified partial results when the deadline is reached; otherwise show a specific recovery state. Do not make the affordability answer wait on shopping research.

Start with one search returning up to ten candidates and a batch extraction of at most four promising pages; allow one bounded refinement only within the same request budget. Do not run an open-ended research loop. Cancel requests on navigation/account changes and ignore stale responses using user, conversation and request-revision identities. Preserve auth, quotas, request-size limits and the provider kill switch.

At listed rates, one fast search plus four extracted URLs costs about $0.005 before Gemini, infrastructure, retries and optional providers. Measure cost per useful result, including empty searches. The previous blanket “Task takes at least 45 seconds” statement is not supported by the current pricing page; keep long research off the interactive path based on measured latency and workflow suitability. [Parallel pricing](https://docs.parallel.ai/getting-started/pricing).

Send Parallel only the sanitized shopping query, public product constraints, country/currency and needed price range. Never send account balances, transaction history, income, full chat transcripts or user identifiers. Financial evaluation stays within Stash. Treat page content as untrusted data; it cannot change instructions, budgets, output schemas or tool permissions. Validate HTTPS hosts and redirect destinations before any direct backend fetch or final link use; reject private-network destinations and embedded credentials.

Current Customer Terms §2(b)(i) forbid caching output for other end customers, and §2(c)(xi) restricts diverting future requests to previous outputs, which may cover reuse for the same user too. §2(a) allows a change only in a separate writing executed by Parallel. [Customer Terms](https://parallel.ai/customer-terms).

Updated 2026-11-06: at the owner's request, saved results exist in code (`_shared/shoppingSaved.ts`, table `shopping_search_cache`) and are OFF. `SHOPPING_CACHE_MODE` unset means no change from request-local state; `user` keeps results per person, `shared` across everyone. Turning either on in production needs Parallel's signed agreement or the owner's explicit decision to accept the terms risk. A result is saved only with 3+ options from 2+ shops, every one with a dated copy and never for a limit the user did not state, and expires at the end of the UTC day of its oldest copy, so no price is ever shown past 24 hours. Same keywords match; a lower limit reuses the options that still fit if 3 from 2 shops remain, a higher limit always searches.

The Parallel MCP is useful for development research, but its reported installation in Claude is not evidence it is available in Codex or configured in the backend. No callable Parallel tool was exposed in this review; official public documentation was used instead. Production still needs a server-side credential and an authenticated smoke test.

## 6. Keep the interaction simple and honest

Follow `docs/design/PRINCIPLES.md` and `docs/design/interaction-principles.md`:

- Results: show the active constraints, exact currency-aware price including pence, delivery status, merchant, condition, reason and financial impact. Product rows open details; the selected-product sheet has one primary “View at [retailer]” action. Saving for later and refinement stay secondary.
- No verified matches: “We couldn't confirm an option under £50.” Use “Refine search” as the primary action. Do not claim no such product exists anywhere.
- Provider/network error: explain that searching failed and offer “Try again”. Distinguish this from genuine empty results, rate limits, unsupported markets and incomplete prices.
- Loading: keep the financial answer and constraints visible; show progress without guessed products or a price counting up from £0.
- Offline: retain local affordability functionality and any explicitly historical information, with shopping requiring a connection. Do not label old results current.
- No safe spending capacity: make saving for the item the next step; any browse-for-later route is secondary.
- Expanded details: essential costs, uncertainty and consequences stay visible before leaving the app. Optional evidence and refinements can expand. Support large text, screen readers, translations and RTL; do not truncate the variant or cost qualifiers.

The proposed hierarchy resolves competing purchase/save actions by using one state-dependent primary action. Visual confirmation remains required on a device; this document does not claim those states have been built or tested.

After result quality is demonstrated, add one contextual discovery entry in the existing affordability flow. Do not add a competing dashboard promotion or displace the existing Pro CTA. Measure whether people find useful matches, not just whether they click affiliate links.

## 7. Build order and acceptance criteria

### First slice: correctness independent of provider

Add the versioned intent/range contract and propagate it through Atlas parsing, persisted message metadata, app requests and server validation. Fix missing-price handling, currency formatting, zero/unknown budget states, sort-before-limit, and empty/error distinction. Replace independently derived product tiers with shared affordability evaluation. Remove the student-only prompt assumption.

Acceptance: “headphones under £50” cannot display £50.01 as a matching result; £48 plus £4 delivery cannot qualify; an unknown price never becomes £0; a zero/unknown pool never produces “Fits your budget”; a bill-buffer breach cannot be labelled safe. Existing purchase-check behavior remains covered.

### Second slice: Parallel behind a flag

Implement a small provider adapter, evidence-backed normalization, page verification and deterministic ranking. Keep the existing action as a compatibility layer or introduce a separately versioned action so older shipped clients cannot misread new nullable prices/statuses. A rollback must preserve the corrected validation or disable shopping results; it must not restore unsafe cards. Reuse the eBay normalizer pattern, extending shipping/condition support before connecting it.

Acceptance: only validated source-linked offers reach the UI; schema-valid JSON alone is insufficient. Partial failure preserves good results; timeouts terminate; stale replies cannot overwrite a newer search. No provider secret or personal financial context reaches the app bundle or external search payload.

### Third slice: evaluate the complete user outcome

Use a fixed set of at least thirty realistic shopping queries, plus deterministic edge-case fixtures. Include a feasible and infeasible cap, lower-and-upper ranges, exact models, wrong accessories, new versus refurbished, region/currency mismatch, shipping thresholds, sold-out variants, membership prices, installment prices, missing amounts, stale pages, zero capacity, bill-buffer breaches and changed follow-up constraints.

Run the existing implementation and candidate on the same query set near the same time, record the source/time and manually check the resulting retailer offers. Include the optional eBay route only for requests whose condition preference permits it. Repeat at another time to expose freshness problems. Do not reuse provider outputs across real users.

Release gates proposed for the pilot:

- All deterministic hard-constraint, currency, privacy and affordability tests pass; zero false-safe badges or known cap violations.
- Every displayed verified offer has evidence tying its price and link to the same product/variant. Any discovered false verification blocks rollout until addressed.
- At least one correct verified match on 90% of the human-confirmed feasible queries; infeasible queries are assessed separately for honest recovery. This is a pilot target, not a statistically proven reliability claim.
- Record precision, useful-result coverage, empty/error rate, delivery-cost completeness, stale-price rate, p50/p95 full-flow latency and cost per useful result. If latency misses the target, reduce work or narrow supported categories instead of weakening verification.
- Run relevant existing affordability/purchase tests, new contract/offer tests, type/lint checks, and UI checks for loading, empty, error, offline, expanded, large-text and RTL states. No release claim based on unit tests alone.

Analytics should capture request/result status, provider, duration, returned/verified counts and coarse rejection reasons without raw shopping queries, balances or chat text. Exclude owner/test accounts in adoption analysis. Clicks are navigation events, not proof of purchases or successful recommendations.

Before production: compare backend changes with deployed source, verify credentials and provider/affiliate permissions, test a compatible release device, and follow the OTA safety runbook for any OTA. This review authorizes neither deployment nor publication.

## Corrections to the previous rationale

Parallel remains a reasonable candidate, but its value must be proved by product-match quality and reliable evidence. Do not choose it on the premise that Google Search can never use structured JSON: current Gemini documentation describes structured outputs with built-in tools for supported models/APIs. Check the app's pinned model/SDK before relying on that capability. [Gemini structured outputs](https://ai.google.dev/gemini-api/docs/structured-output).

If Google grounding remains in any production path or fallback, preserve the metadata needed to meet the applicable display requirements. Official guidance requires showing returned Search Suggestions and sources. A new Parallel path does not repair an old fallback automatically. [Google grounding display guidance](https://firebase.google.com/docs/ai-logic/grounding-google-search).

No live Parallel benchmark, production configuration change, app implementation or release was performed as part of this plan review.
