# Phase 10 report: Atlas search, the basket question, receipts
Branch and commit: feat/stash-assistant-product @ a58c7022 (last Phase 10 code commit)
Gates on a58c7022 (scratch copy, keys unset): typecheck exit 0; vitest exit 0, 112 files, 5,793 passed, 1 skipped; e2e exit 0, every persona 0 problems, `out/` byte-identical to the base.

## Tasks
| Task | Commits | Rounds | Verdict |
|---|---|---|---|
| 10.1 Atlas search in the chat | 85604dcd, 6cc268b1, follow-up 6369256e | 1 | PASS after rework. `findTurn` (rules only; the model can never start a search), "Looking now." then the result as a second reply sent outside the person's turn, every shown price re-checked against its page text, own and contacts' first names removed from the query, "Want me to find some?" after an afford answer through the ledger. Rework: the "would leave you" line uses the state at send time; amounts and phones stripped from shown titles (an option is dropped if a price-shaped figure is left). |
| 10.2 repeat shop + basket question | d1e7b3d1, 1b870973, 9a64bc59 | 1 | PASS after rework. `detectHabits` ported from the app's `atlasCheckinDetect`, `habitMatters`, a queued basket question that rides other messages under the daily rules. Rework: "stop asking about Tesco" closes a queued question at once; a basket question is never sent as its own message after an answer; a typed spend while it is open is kept as the answer or asked about, never double-counted. |
| 10.3 reading a receipt | f0e3f447, 449f6794 | 1 | PASS after rework. Ported `resolveAddedTax`, `detectMissingTax`, `reconcileReceipt`; a receipt counts only when it adds up; kept as a basket; product lines shared to the price book; linked to its bank payment or asked "Add this £15.20 to today's spending?". Rework: a cash log links only at the same shop (else asked); a second spend in the caption gets one line; personal receipt lines (masked card numbers, customer/served-by/ref lines, person-shaped names) never shared; exact confirmation. |
| 10.4 pricing a basket | a58c7022 | 0 | PASS round 1. Price ladder typed → own receipts → shared book → Parallel → "No price yet"; a second reply built in code (no model writes a price); Clubcard beside regular; "about £X of your £15.20"; one insight; "Do you have a Clubcard?" asked once; searched prices on the person's basket only (rule B); own-basket labels keep real two-word brands. |

## 10.5 live check (orchestrator, 12 Nov 2026)
Run once from a scratch copy of HEAD with only `PARALLEL_API_KEY` in the environment (`env -i`); no model key exists for the assistant, so the script ran its Parallel-only half: one search and one page read per case, no price extraction. **60 Parallel requests used** (cap 60 for this run; 60 of the run's 150).

Find half (12 product finds):
- A result page was found and read for 3 of 12 (headphones, kettle, bluetooth speaker); the other 9 page reads hit the ~10 s read limit ("page not read").
- No prices were extracted (no model), so nothing here proves a shown price.

Grocery half (20 items, 10 with a known Tesco Clubcard offer):
- A page was found and read for 15 of 20 (2 skipped at the request cap: Lidl eggs, Waitrose sourdough); none for Coca-Cola Zero 8-pack, free-range eggs 12, loose bananas.
- No prices extracted (no model), so the Clubcard column reads 0 of 10: this measures nothing about Clubcard reading.

What this means: Parallel's search reaches the right retailers, grocery pages read reliably, product pages for finds often take longer than the 10 s read limit. The price and Clubcard checks are proven only offline against fixture pages. A full run needs a model key in `stash-assistant/.env` (owner) and about 60 more requests.

## Not done or not verified
- No price was extracted live (no model key). The 10 s page-read limit loses most product-find pages; raising it trades against the 15 s search deadline (owner question).
- `MEDIA_ENABLED`: photos are read only through mocked vision; no real model has read a receipt.

## Dependency changes
None. package.json gained two scripts (`eval:search`, and `eval:plan` from 12.1); package-lock.json unchanged.

## Questions for the owner (continuing from 129)
130. Find results: adult items are blocked; weapons, vapes, alcohol and gambling products are searched like any other. Block more? (10.1)
131. The basket question lives for the visit day and the next (`BASKET_QUEUE_DAYS` 2); the naira habit floor is ₦16,000. Right? (10.2)
132. A receipt whose lines fall short of the total by a tax-shaped gap is refused; the app offered "add as tax". Same here? (10.3)
133. Receipts need only `MEDIA_ENABLED`; reconciled receipt prices are shared at once. Right? (10.3)
134. A typed price shows "(you said)" rather than "about". Right? (10.4)
135. Up to 6 items searched per basket; "cheaper elsewhere" needs £1 / ₦2,000 and 15%. Right? (10.4)
136. Find page reads time out at about 10 s, which lost 9 of 12 live product pages. Allow longer (the reply already comes as a second message)? (10.5)
137. Add a model key for the assistant so the live price check can run in full (about 60 Parallel requests)? (10.5)

## Risks the next phase should know about
- Late replies (find results, priced baskets) are sent outside the person's turn and re-read state first; any new late reply must do the same.
- The free-text answer flow and the basket flows now sit in `router.ts` beside find and receipts; the order in `route` matters (paused → receipt → undo/correct → yes/no splits → find → basket spend check → memory → flow → dispatch).
