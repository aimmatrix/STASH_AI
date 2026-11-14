# Phase 9 report: foundations
Branch and commit: feat/stash-assistant-product @ 318f3612 (last Phase 9 code commit)
Gates on 318f3612 (scratch copy, keys unset): typecheck exit 0; vitest 99 files, 5,504 passed, 1 skipped, 1 failed = the known `test/sqliteStore.spec.ts` "three processes opening at once" load flake (passes alone 34/34; the reviewer re-ran it alone too); e2e exit 0, every persona 0 problems, `out/` byte-identical to the base.
Start of phase: ed0e0ec5, 86 files, 4,654 passed.

## Tasks
| Task | Commits | Rounds | Verdict |
|---|---|---|---|
| 9.1 contracts and flags | 2a1d56e9 | 0 | PASS round 1. New: `src/features.ts` (`featureOn`, `searchLimits`), the shared types, no-op cases, 3 new outbound kinds `window_only`. |
| 9.2 shared price book | 4eb210cb, b915e997 | 1 | PASS after rework. Schema v1→v2 with a transactional upgrade, `price_book` table, `store.prices` on both stores, sharing rule (receipt at once, typed after 2 people), search source refused. Rework: a Clubcard price only from a reconciled receipt and rebuilt from remaining contributors on delete; future-day and postcode guards. |
| 9.4 photos in | da2117a9 | 0 | PASS round 1. `src/media/` (fetch with host allow-list, manual redirects, streamed size cap, magic-byte check), `vision`/`structured` on OpenAI, Gemini, Claude, `readImage`, inbound path, `withMediaGate`. |
| 9.3 knowledge + ask-once ledger | a8fb1d8f, c2b6b741 | 1 | PASS after rework. `src/brain/knowledge.ts`, sentence table, ledger families, masked context. Rework: "forget all that, I spent £10" no longer swallows the spend. |
| 9.5 Parallel client + search core | 72999fa2, 318f3612 | 1 (+1 logs fix before review) | PASS after rework. `src/search/` ported from the app at 1b789c56 (445 app cases ported), new `groceryPrice` with regular and loyalty prices apart, quotas, hour pause on 401/402/403. Rework: names never sent to Parallel; unreadable or ranged offer dates drop the loyalty price; loyalty line must sit within 3 lines of the product's price; one `SHARE_SEARCH_PRICES` constant; `SEARCH_REUSE` read at the one reuse point. |

## Acceptance checklist
All items of 9.1 to 9.5 met, each proven by the tests named in the task reports and the reviewers' probes. Flags off = no behaviour change, proven by every reviewer with `out/` diffs and side-by-side runs against the commit before the task.

## Not done or not verified
- Nothing reached a real provider. Twilio media redirect host, LoopMessage attachment field, the three vision request shapes and TrueLayer/Mono account numbers are written from documents (marked NOT VERIFIED in the code).
- With `MEDIA_ENABLED=1` and a vision model, a photo-only message gets no reply until 10.3/13.1 wire `readImage` (accepted; flag must stay off until then).

## Dependency changes
None. `git diff ed0e0ec5 -- stash-assistant/package.json stash-assistant/package-lock.json` is empty.

## Questions for the owner (numbered from 118)
118. Tesco Express and Tesco Extra share one shop key (TESCO). Separate keys? (9.2)
119. Two different receipt Clubcard prices for one item: the higher is shown, so a saving is never overstated. Right? (9.2)
120. Personal words in a typed item label ("Milk for Sarah") are allowed (phones, emails, links, account numbers and postcodes are refused); a typed label is only shared once two people type the same key. Tighter? (9.2)
121. "forget Tesco" and "forget everything" keep "stop asking about Tesco"; there is no "you can ask about Tesco again". Add one? (9.3)
122. "forget everything" also removes saved bank details. Right? (9.3)
123. Ignores count across a question's family for good (two ever). Reset after an answer? (9.3)
124. "I have a clubcard but it's my mum's" saves has-Clubcard. Acceptable? (9.3)
125. Comparison sites for grocery prices: only trolley.co.uk. Others? (9.5)
126. Grocery prices are UK only (11 grocers). A Nigerian grocer list? (9.5)
127. "around £50" is a suggested cap: enforced on results, never sent to Parallel. Send it? (9.5)
128. When a photo cannot be read but the message has words, only the words get a reply. Add a note about the photo? (9.4)
129. A bare first name with no cue ("find jake headphones") can still reach Parallel; 10.1 removes the person's own and their contacts' first names. Enough? (9.5)

## Risks the next phase should know about
- `spendPerson` writes `searchUse` to the store directly: callers must re-read state after a search before writing it back.
- `SearchDeps.log` is required; pass the router's `deps.log`.
- `store.prices.add` needs `today`; `find` needs `today`.
- The sqliteStore three-process test flakes under load; re-run alone before treating it as a failure.
- Code on Railway (d52e688c) refuses a schema-v2 database: back up before deploying this branch.
