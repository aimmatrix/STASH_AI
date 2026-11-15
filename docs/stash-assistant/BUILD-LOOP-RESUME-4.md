# Stash Assistant: overnight build, run 7 (written 12 Nov 2026)

Hand this file to a fresh Claude Code session (Opus) started in
`/Users/ammad/Downloads/Projects/STASH_AI-main`. That session is the
**orchestrator**. It writes no product code itself. The owner is asleep: do not
ask questions, do not wait for approval, work through the file in order.

If the session is interrupted (rate limit, restart) and the owner says
"resume": read `stash-assistant/reports/RUN7-STATE.md` in the product worktree,
`git log --oneline -15`, `git status --short`, then carry on from the first task
not marked done. A builder cut off mid-task left uncommitted edits: start a new
builder for that task and tell it to read `git diff` first.

**Read first, in this order:**
1. `docs/stash-assistant/AGENT-RULES.md` (hard rules, fail-safe rule, gates,
   review bar, verdict format). Give its path to every agent, **together with
   section 3 of this file, which changes four of its rules for this run**.
2. `docs/stash-assistant/BUILD-LOOP.md` sections 2 to 6 (the loop, gates, report format).
3. In the product worktree `/Users/ammad/Downloads/Projects/stash-wt-assistant-product`:
   `stash-assistant/reports/BUILD-SUMMARY.md`, `reports/RUN6-STATE.md`, then
   `stash-assistant/PLAN.md` sections 1, 2, 3.7, 4.1, 8 and 14.

---

## 1. What the owner asked for (12 Nov 2026)

1. Use the Parallel key so the assistant has the app's Atlas search.
2. When a repeat shop (say £15 at Tesco every other week) is hurting the budget
   or plan, ask what they bought, since the bank shows only the total. Price the
   items with a search, or read a receipt photo. Keep the items and prices for
   later, share prices so the next person who buys the same thing at Tesco gets
   an answer without a search, and tell the Clubcard price from the regular one.
3. Split a bill: the person gives their bank details (or we use the linked
   bank's, or they add a pay link), Stash makes a link they send to whoever owes
   them, Stash checks the money arrived, and asks when it is not sure.
4. Memory: keep what the person has told us so we do not ask twice.
5. "Build from my spending": a stronger, more accurate budget from real
   spending, with automatic suggestions to change it.
6. Bring over the other useful features of the Stash app.

This is about 22 tasks. Run 5 finished 9 tasks in a night, so expect **two to
three nights**. The phases are ordered so that each one ends complete, green
and committed; stopping after any phase leaves a working branch.

## 2. Where things stand

- Product worktree `/Users/ammad/Downloads/Projects/stash-wt-assistant-product`,
  branch `feat/stash-assistant-product`, **local only**, tip `ed0e0ec5`, clean
  on 12 Nov. Last recorded gates (RUN6-STATE): typecheck 0; vitest 0, 86 files,
  4,654 passed, 1 skipped; e2e 0. Run the three gates before starting and write
  the result at the top of `reports/RUN7-STATE.md`.
- Railway runs service code `d52e688c` in waitlist mode with every provider
  off. **Nothing in this run deploys or touches it.**
- Servers on this Mac that are not ours: 4400 (PID 79226) and 4401 (PID 79149),
  the old iMessage code; 4410 (PID 20267), a stray from the product worktree.
  Leave all three. Use ports 4411 and up.
- Facts about the code this plan relies on (checked 12 Nov):
  - No inbound media: `src/server/routes.ts` drops a message with an empty body
    (about line 719) and never reads `NumMedia`/`MediaUrl*`; LoopMessage reads
    only `text`.
  - No web search, no tool calling, no image input in `src/brain/{openai,gemini,claude}.ts`.
  - The store is one sealed JSON blob per person (`UserState`) in SQLite table
    `users`; new per-person data is added as optional `UserState` fields. There
    is no table per feature and no migration framework (`SCHEMA_VERSION = 1` in
    `src/store/sqlite.ts`).
  - The engine has one weekly figure and no per-category budget
    (`src/engine/budget.ts`); `spending.ts` has an 8-week profile per category.
  - Everyday card spending is never a bill (`recurring.ts`), and nothing
    detects a repeat everyday shop.
  - TrueLayer's account typing has no account number or sort code; Mono's has
    `account_number` unused. Nothing stores a person's own bank details.
  - Stripe is used for subscriptions only: no Connect, no transfers.
  - A webhook waits at most 10 s for the reply (`webhookWaitMs` in `routes.ts`).
- App code to port from is read **only** with
  `git show 1b789c56:<path>` (origin/main on 12 Nov; the same repository, so it
  works from the product worktree). Never read or edit the
  `STASH_AI-main` working tree: it is stale and shared. Every ported file starts
  with a comment naming its source path and `1b789c56`.

## 3. Rules for this run (these replace the matching lines of AGENT-RULES.md)

1. **Run brief** is this file, not `BUILD-LOOP-RESUME-3.md`. Ports 4411 and up.
2. **Live calls.** Gates, tests and builders make none, as before (`test/setup.ts`
   makes global fetch throw). One exception, for the orchestrator only: the live
   check in task 10.5, using the Parallel key and, if one is present, a model
   key. (`npm run eval:plan` in 12.1 is offline, fixtures only.) Hard caps for the whole run: **150 Parallel requests** and no
   message to any phone. Count requests in `RUN7-STATE.md`.
3. **The Parallel key** is in `~/.stash-secrets/parallel-assistant.env`
   (`PARALLEL_API_KEY=…`, owner-only file, outside git). Load it with
   `set -a; . ~/.stash-secrets/parallel-assistant.env; set +a` in the one shell
   that runs a live check. Never print it, never copy it into the worktree, a
   report, a brief, a commit or Railway. `.env.example` gets the name with an
   empty value. (`~/.stash-secrets/parallel.env` is an older, different key for
   the app: do not use it.)
4. **Every new feature is behind a flag that is off by default**
   (`SEARCH_ENABLED`, `MEDIA_ENABLED`, `BASKETS_ENABLED`, `SPLIT_ENABLED`,
   `CATEGORY_PLAN_ENABLED`, `SCREENSHOT_ENABLED`; on only when the value is `'1'`,
   the existing convention). With every flag unset the service behaves exactly
   as at `ed0e0ec5`: every existing test passes untouched and `out/` stays
   byte-identical. Reviewers check this on every task.
5. **Dependencies.** None should be needed (fetch, `node:crypto`, `node:sqlite`).
   No image library: image bytes go to the model as received.
6. Unchanged and worth repeating: work only inside `stash-assistant/`; commit
   by path to the local branch only; **no push, no pull request, no merge, no
   deploy, no Railway, no Supabase, no EAS**; never `git add -A`, reset, stash
   or clean; agents do not commit (the orchestrator does).

### Three rules this run adds to PLAN.md section 1.2 (give them to every agent)

**A. An outside price is evidence, never a plan figure.** A price Stash shows
for an item comes from exactly one of: the person's own receipt, a price the
person typed, the shared price book, or a page read in the last 24 hours where
that exact amount stands in the page text beside the product. A model may pick
which product and quote the text; **code** checks the amount is in that text
(the app's `priceTextSupports` rule). Every shown price carries where it came
from ("about", "Clubcard", "seen 3 Nov"). No outside price changes the week,
the day or a logged spend. The bank's amount is the truth for a total. A model
reply may repeat a checked price only because it was put in the context's
allowed figures with its meaning; the number guard otherwise stays as it is.

**B. Prices found by Parallel are for the person who asked.** Parallel's
Customer Terms (read 12 Nov 2026) section 2(b)(i): output from one query is for
one end customer and must not be "copied, cached, stored, or made available to
other End Customers"; 2(c)(xi) forbids steering later requests away from the
service with earlier outputs. So:
- the **shared price book holds only prices from receipts and prices people
  typed**, never a searched price;
- a searched price is kept in that person's basket record (what they were
  told) and is **not reused** to skip a later search, for anyone;
- two named constants hold this: `SHARE_SEARCH_PRICES = false` and
  `SEARCH_REUSE = 'off'` (`'user'` is the only other value built). They change
  only after Parallel agrees in writing (owner question).

**C. Stash never moves or holds money** (already true). A "pay link" in this
run is a Stash page that shows how to pay the person: their bank details or
their own pay link. Nothing here takes a payment.

Privacy lines that follow from these (hold them in tests):
- To Parallel: the item words, a price range the person typed, the shop and
  the country. Never a name, a phone, a figure from the plan, bank text, or a
  cap the person did not type (the app's `budgetSource: 'suggested'` rule).
  Run the query through `maskAccountLike` and the app's `sanitizeShoppingQuery`.
- To a model: an image only when `MEDIA_ENABLED=1`; never payee bank details,
  never a contact's surname, never the price book's contributor keys.
- Image bytes are never written to disk, the database or a log.

## 4. Who does what

| Role | Model | Used for |
|---|---|---|
| Orchestrator | this session (Opus) | Briefs, gates, commits by path, state file, reports, the live check (10.5). No product code. |
| Builder, complex | `model: "opus"` | Anything touching money, sending, the router, the store, privacy. Marked (Opus) below. |
| Builder, simple | `model: "sonnet"` | Marked (Sonnet) below. |
| Reviewer | `model: "opus"`, fresh, did not build the task | Every task. The same reviewer re-checks reworks. |
| Fixer | `model: "opus"`, fresh | A task still failing after two rework rounds; then a fresh Opus reviewer. |
| Final reviewer | `model: "fable"` | The whole run, at the end (Phase 14). |

Working method, kept from runs 4 to 6:
- Agent tool, `run_in_background: false`. Reworks go to the same agent with
  SendMessage. Reviewers get the task text and the diff, never the builder's summary.
- **At most two agents at once, only on disjoint files.** Before a wave, ask
  each builder's brief to list the files it may write. If two lists share a
  file (most often `src/brain/router.ts`, `src/types.ts`, `src/brain/rules.ts`,
  `src/scheduler/scheduler.ts`, `src/transport/templates.ts`), run those two
  one after the other. The waves below are a suggestion built on that rule.
- Parallel builders run only `npm run typecheck` and their own spec files. The
  orchestrator alone runs the three full gates, one at a time, no pipe, keys
  unset, then commits by path as `wip(stash-assistant): task N.M … (before review)`.
- After every commit update `reports/RUN7-STATE.md` (task, commit, gate counts,
  round, next step, Parallel requests used) and commit it with the next change.
- `git diff <base> -- stash-assistant/package.json stash-assistant/package-lock.json`
  after every builder: empty apart from new `scripts` entries.
- Keep briefs tight. The account hit its 5-hour limit twice in run 4.

To keep builders off each other's files, every feature is one module with one
entry the router calls, in the shape of `memoryTurn`:
`xTurn(state, raw, ctx): TurnResult | null` in its own file, plus copy in its
own `src/copy/<feature>.ts`. Wiring a hook into `route` is one line.

**Stop rule** (unchanged): review bar from AGENT-RULES.md; two rework rounds,
then fixer and a fresh reviewer, one follow-up, a confirmation; still failing →
commit as `wip(...)` with the open defects, list under "Failed, parked", gates
green (revert commit if needed, never a reset), carry on. Stop the run only
when gates cannot be made clean, a hard rule would have to be broken, the
servers on 4400/4401 are found changed or down, or three tasks are parked.
An owner question never stops the run: build the default in section 12.

Reports: `reports/PHASE-9.md` … `PHASE-14.md` in the BUILD-LOOP.md section 6
format, committed when each phase ends. If the run stops early, still write
`RUN7-STATE.md` and add a "Run 7" block to `reports/BUILD-SUMMARY.md`.

---

## 5. Phase 9: foundations

Goal: the shared pieces every later phase needs, each proven on its own.
Waves: **9.1 alone → 9.2 + 9.4 → 9.3 + 9.5.**

### 9.1 Contracts and flags (Opus)
One builder adds every shared name now, so later builders rarely touch
`src/types.ts`:
- `src/features.ts`: `featureOn(env, name)` for the six flags in rule 3.4, and
  one test that every flag is off when unset.
- `src/types.ts`: optional `UserState` fields `knowledge`, `asked`, `baskets`,
  `splits`, `payee`, `categoryPlan`, `searchUse`; `InboundMessage.media?:
  { url: string; contentType: string }[]`; the types `KnowledgeItem`, `AskedEntry`,
  `Basket`, `BasketItem`, `PriceEvidence` (`amountMinor`, `loyaltyMinor?`,
  `loyaltyScheme?`, `source: 'receipt'|'typed'|'book'|'search'`, `seenDay`,
  `shop`, `url?`), `SplitBill`, `SplitPerson`, `PayeeDetails`, `CategoryPlan`,
  `PlanSuggestion`; new `Intent` members `find`, `basket_items`, `split_new`,
  `split_list`, `split_paid`, `split_cancel`, `plan_build`, `category_status`,
  `suggestions`, `runway`; new `FlowState` types `basket`, `split`, `payee`,
  `plan_build`, `plan_suggest`, `receipt_log`, `screenshot`; new `QuestionKind`s
  `basket`, `split_paid`; new `OutboundKind`s `basket_ask`, `split_nudge`,
  `plan_suggest`, each with a `KIND_RULES` entry in `src/transport/templates.ts`
  as `window_only` (a test fails for a kind with none).
- `LlmClient` gains two optional methods, declared only: `structured(system,
  user): Promise<unknown | null>` and `vision(images, system): Promise<unknown | null>`.
- `.env.example`: the flags, `PARALLEL_API_KEY=`, and the limits of 9.5.
Acceptance: typecheck clean; every existing test passes untouched; `out/`
unchanged; nothing new is reachable (no behaviour change at all).

### 9.2 The shared price book (Opus)
The one new shared table. Files: `src/store/sqlite.ts`, `src/store/store.ts`,
`src/store/backup.ts`, new `src/prices/book.ts`, tests.
- `SCHEMA_VERSION` 1 → 2. Opening a version-1 database adds the table and sets
  the version, inside one transaction; a version-2 database opens as is; a newer
  one is still refused. Table `price_book`: `country`, `shop_key`, `item_key`,
  `label`, `size`, `price_minor`, `loyalty_minor` (null when none),
  `loyalty_scheme`, `seen_day`, `source` (`receipt` | `typed`), `contributors`
  (keyed HMACs of user ids, the same keying as `users.id_key`), primary key
  (`country`, `shop_key`, `item_key`, `seen_day`, `price_minor`). No user id, no
  phone, no free text beyond the item label. The JSON store (tests, demo) gets
  the same API in memory.
- `Store.prices`: `add(observation, userId)`, `find({ country, shopKey?, itemKey,
  onOrAfterDay })`, `forgetUser(userId)`.
- Sharing rule (`src/prices/book.ts`): a receipt line from a receipt that
  reconciles (task 10.3) is readable by everyone at once; a typed price only
  once `TYPED_PRICE_MIN_PEOPLE` (2) different people gave the same amount for
  the same key in the same country within `PRICE_FRESH_DAYS` (30). A price older
  than `PRICE_FRESH_DAYS` is returned marked stale and is shown only as "last
  seen". `add` refuses `source: 'search'` unless `SHARE_SEARCH_PRICES` is true.
- Keys lean specific (the fail-safe rule): `shopKey` from `normaliseKey`/
  `merchantName`; `itemKey` = lower-cased words with the size kept ("semi
  skimmed milk 1.13l"). A key that is too specific costs a search; too broad
  shows the wrong product's price.
- Delete: `forgetUser` removes the person's key from every row and deletes a
  row left with no contributor. Wire it into the existing delete path beside
  the category library's `forgetUser`. The table is part of `npm run backup`.
Acceptance: v1 → v2 open test on a real-shaped file; kill mid-migration loses
nothing; a typed price is invisible to a second person until the second
matching vote; a search-sourced add is refused; delete leaves no trace of the
person; a stale price is never returned as current.

### 9.3 Knowledge and the ask-once ledger (Opus)
Files: new `src/brain/knowledge.ts`, `src/copy/knowledge.ts`, small edits to
`memoryTurn.ts`, `context.ts`/`prompt.ts` (what a model sees), tests. Rules only,
no model call, the same style as `memory.ts`.
- `KnowledgeItem { id, kind, key, value, source: 'said'|'answer'|'receipt'|'bank',
  at, status }`. Kinds: `loyalty` (Clubcard, Nectar, More, Lidl Plus, Asda
  Rewards: has / has not), `usual_shop`, `usual_basket` (shop → item list),
  `contact` (first name → last split), `no_ask` (a shop or topic the person
  told Stash to stop asking about), `household` ("just me", "two of us", "family
  of four"). Nothing about health, religion, diet or relationships has a pattern
  (PLAN.md 8.4 rule stays).
- The ledger: `asked: { key, at, outcome: 'answered'|'declined'|'ignored' }[]`
  with `shouldAsk(state, key, now)` and `recordAsk(...)`. **Every new question
  in this run goes through it**, so nothing is asked twice once answered or
  declined, and a question ignored `IGNORES_TO_STOP` (2) times stops.
- Capture: "I've got a Clubcard", "I don't have a Nectar card", "I usually shop
  at Aldi", "stop asking about Tesco", "it's just me". Add a sentence table: at
  least 12 that save and 12 that do not (questions, other people, the past,
  hedges, negations of something else).
- "what do you remember" lists memories and knowledge together inside the 600
  character limit (bank details shown only as "your bank details ending 4821");
  "forget my Clubcard", "forget Tesco", "forget my bank details" remove one.
- A model sees only loyalty schemes, usual shops and household, as
  `knownAboutUser` lines under the existing cap of 8; never contacts or payee.
Acceptance: the sentence table as a test; an answered or declined ask is never
asked again; two ignores stop it; delete removes everything; the masked-context
test proves contacts and payee details never reach a prompt.

### 9.4 Photos in (Opus)
Files: `src/server/routes.ts`, `src/server/inbound.ts`, `src/transport/twilio.ts`,
`src/transport/loopmessage.ts`, `src/transport/simulator.ts`, new
`src/media/fetch.ts`, `src/media/read.ts`, the three model clients, tests.
All behind `MEDIA_ENABLED`; unset, a media-only message is dropped as today.
- Twilio: read `NumMedia`, `MediaUrl0..2`, `MediaContentType0..2`; fetch with the
  account's basic auth. LoopMessage: read its attachment URLs (mark **not
  verified** in the code, as the other provider guesses are). Simulator:
  `/api/sim/inbound` accepts a base64 image so tests and the panel can send one.
- `fetchMedia`: https only; host must be on a per-provider allow-list (no
  redirect to any other host is followed); at most `MAX_IMAGES` (3) per message,
  `MAX_IMAGE_BYTES` (5 MB) each, 10 s limit; JPEG, PNG, WebP only. Anything else
  (HEIC, video, voice note, PDF) gets one written line saying what Stash can
  read. Bytes stay in memory.
- `vision(images, system)` implemented for OpenAI, Gemini and Claude in their
  existing call style (JSON out, any failure returns null, same timeouts plus
  `VISION_TIMEOUT_MS` 20 s); `structured(system, user)` likewise. `chainLlm`
  and `FakeLlm` support both.
- `readImage(images, llm)` → `{ kind: 'receipt'|'bank_screenshot'|'other', … }`
  from one vision call (the receipt schema is the app's `scan_receipt_items`
  prompt, about line 4117 of `supabase/functions/gemini-proxy/index.ts`, plus
  `loyalty_scheme` and a per-line `loyalty_discount`). With no model key or a
  null answer: one written line, nothing saved. This task only classifies and
  returns; 10.3 and 13.1 act on the result.
- A photo that takes longer than the webhook wait is answered by the normal
  sender when ready, as a reply (not a proactive message).
Acceptance: Twilio and LoopMessage fixtures with media reach the brain with
`media` set; a URL on another host, an oversized file and a redirect are
refused with a test each; no image byte is written anywhere (test the store,
the outbox and the log sink); flag off = today's behaviour; no key = one line.

### 9.5 Parallel client and the search core (Opus)
Files: new `src/search/` only (`parallel.ts`, `contract.ts`, `offers.ts`,
`pipeline.ts`, `intent.ts`, `quota.ts`), tests with a mocked `fetch`.
Port, do not rewrite, from `1b789c56`:
`supabase/functions/_shared/parallelClient.ts`, `shoppingContract.ts`,
`shoppingOffers.ts`, `shoppingPipeline.ts`, and `lib/shoppingIntent.ts`.
Replace the Gemini call with `LlmClient.structured`; drop `shoppingSaved.ts`
(rule B). Keep every safety rule the app learned the hard way: prices only
from a page copy at most 1 day old (`MAX_COPY_AGE_DAYS`), `priceTextSupports`,
the adult and wrong-item gates, recipient-aware item extraction ("a bag for my
girlfriend" searches "bag"), category pages never used as price evidence, the
15 s deadline, typed caps only.
- Parallel calls: `POST https://api.parallel.ai/v1/search` and `/v1/extract`,
  header `x-api-key`, bodies as `buildSearchPayload` / `buildExtractPayload`.
- New here, for groceries: `groceryPrice({ item, shop, country })` → at most
  one `PriceEvidence` with the regular price and, separately, the loyalty price
  and scheme when the page shows one ("£2.00 Clubcard Price", "Nectar Price").
  A loyalty offer whose printed end date has passed is ignored. Sources in
  order: the shop's own product page, then a comparison page that names the
  shop beside the price. Multibuy and meal-deal offers are not a unit price:
  return the regular price only. No evidence → no price (never a guess).
- `quota.ts`: `SEARCH_PER_PERSON_DAY` (5 finds), `PRICE_LOOKUPS_PER_PERSON_DAY`
  (20 items), `PARALLEL_DAILY_CEILING` (500 requests, env override), counted in
  `UserState.searchUse` and store meta. `SEARCH_ENABLED` unset or no key →
  every entry returns `disabled`. Auth or payment errors switch search off for
  an hour and log one operator line with no query text.
Acceptance: the app's own unit cases for the ported files pass here (port the
tests with the code); request-body tests prove what leaves (rule B privacy
lines); a price not present in the page text is rejected; an expired Clubcard
offer is ignored; quotas hold across a restart; disabled paths make no fetch.

Phase 9 ends: three gates clean, `reports/PHASE-9.md` committed.

---

## 6. Phase 10: Atlas search, the basket question, receipts

Waves: **10.1 + 10.2 → 10.3 → 10.4 → 10.5 (orchestrator).**

### 10.1 Atlas search in the chat (Opus)
Files: new `src/brain/findTurn.ts`, `src/copy/find.ts`, the `find` intent in
`rules.ts`/`intents.ts`/`prompt.ts`, one hook in `router.ts`, tests.
- Reads "find me running shoes under £60", "where's cheapest for an air fryer",
  "any good headphones up to £40". After a "can I afford it" answer where the
  item fits, the written answer may end with "Want me to find some?" (through
  the ask-once ledger per item, and only when no other question is open).
- Stash answers at once with one short line ("Looking now."), then sends the
  result as a second reply when the search returns. That is two messages in a
  row, the existing limit. If nothing passes the checks: one line and one
  suggestion (a higher cap or a plainer name), never a made-up option.
- The result: up to 3 options, one per line (name, price, shop, link), then the
  engine's own line on what that leaves this week when it fits. New limit
  `LIMITS.find` (900 characters). No affiliate wrapping in this run.
- The item not fitting the week still never reaches a model (rule 2 stays);
  search runs only on the item words.
Acceptance: fixture searches end to end in the simulator with mocked Parallel
and model; every price in the reply is in the fixture page text; STOP, pause,
an ended free week and a blocked item (adult, advice) all stop a search before
any fetch; quota exhausted gives one line; flag off = today's reply.

### 10.2 The repeat-shop detector and the basket question (Opus)
Files: new `src/engine/habits.ts`, `src/brain/basketAsk.ts`, edits to
`src/engine/questions.ts`, `src/brain/events.ts`, `src/copy/`, tests.
- Port `supabase/functions/_shared/atlasCheckinDetect.ts` (`detectAtlasCheckins`,
  `habitCadence`) as `detectHabits`: 90 days back, at least 4 visits, weekly /
  fortnightly / monthly from the median gap, amounts within 25% of the mean,
  subscriptions and bills excluded, ranked by monthly cost. Per-currency floor
  for the mean (`THRESHOLDS`, not a bare 8).
- "Hurting the budget or plan" is `habitMatters`, true when any holds: the
  habit's weekly cost is at least `HABIT_SHARE_MIN` (10%) of the weekly figure;
  the visit took the day over; the week is tight or over; or (after Phase 12)
  its category is over its target.
- When a new payment from such a shop lands (`afterNewTxns`) and it matters,
  add one question of kind `basket`: "You were at Tesco again, £15.20. What did
  you get? A quick list or a photo of the receipt works." It is a queued
  question: it rides a reply or that day's message under the existing rules (one
  question per message, one open at a time, one queued question a day). It never
  becomes its own extra message.
- Limits, each a named constant, all through the ask-once ledger: one basket
  question a week (`BASKET_ASKS_PER_WEEK`), the same shop at most every 14 days
  (`BASKET_ASK_GAP_DAYS`), stop for a shop after 2 ignored asks, "stop asking
  about Tesco" stops it for good, never while a money question is waiting
  (money questions rank first).
- Once two baskets at a shop share most items, the question becomes "Tesco
  again, £15.20. Same as usual (milk, bread, chicken)?" and a yes answers it.
- This task stores the answer text on the question; 10.4 prices it.
Acceptance: fixture histories: the fortnightly £15 shop is found, a one-off
£60 shop and a Netflix payment are not; no question when the habit does not
matter; never two questions in one message or two basket asks in a week;
silence twice stops it; nothing sent in quiet hours; a habit never becomes a
bill or changes a figure.

### 10.3 Reading a receipt (Opus)
Files: new `src/receipts/receipt.ts`, `src/brain/receiptTurn.ts`,
`src/copy/receipt.ts`, one hook in `router.ts`, tests with image fixtures
mocked at the `vision` boundary.
- Port the pure parts of `lib/receiptScan.ts` (`resolveAddedTax`,
  `detectMissingTax`) and `lib/splitMath.ts` `reconcileReceipt`.
- A receipt counts only if it **reconciles**: lines, less discounts, plus added
  tax and service, equal the printed total within the app's tolerance. If not:
  one line asking for a flatter photo or a typed list; nothing is saved.
- A reconciled receipt becomes a `Basket` (shop, day, total, lines with price
  and, where the receipt shows it, the loyalty saving), kept in the person's
  state (`MAX_BASKETS_KEPT` 60, oldest dropped), and each line goes to the price
  book as `source: 'receipt'` with the regular and the loyalty price apart.
- Linking: a bank payment at the same shop for the same total within 3 days is
  linked silently; a matching cash log likewise. With neither, Stash asks once
  "Add this £15.20 to today's spending?" and a yes logs it through the existing
  log path (so undo and the same-payment check apply). Nothing is logged
  without the yes.
- A receipt photo answers an open basket question.
Acceptance: fixtures for a Tesco receipt with Clubcard savings, a VAT-printed
receipt, a blurry one (rejected), a receipt in the other currency (refused with
the existing line); no double count when the bank payment arrives later; the
price book gets exactly the reconciled lines; no image byte stored.

### 10.4 Pricing a basket and the reply (Opus)
Files: new `src/brain/basketTurn.ts`, `src/prices/lookup.ts`, `src/copy/basket.ts`,
one hook in `router.ts`, context/guard additions for allowed evidence figures, tests.
- `parseBasketText`: "milk, bread, 2 pizzas and chicken"; quantities; a typed
  price ("chicken 5.50") is used and saved as `typed`. Rules read amounts; a
  model may only tidy item names, and its amounts must be the typed ones.
- Price ladder per item, stopping at the first hit: the person's own receipts at
  that shop inside `PRICE_FRESH_DAYS` → the shared price book → `groceryPrice`
  (Parallel), within quota → unknown. Searched prices are saved on the basket
  only (rule B).
- The reply, inside 600 characters, kind words: the lines it could price, each
  marked "about" unless it came from the person's own receipt; the Clubcard
  price beside the regular one when both are known, led by the one the person
  pays (knowledge `loyalty`); what share of the bank total that covers ("about
  £12.40 of your £15.20"). Never a total that claims to be the bank's.
- If the loyalty card is unknown and a loyalty price was found, the reply's one
  question is "Do you have a Clubcard?" (asked once, saved).
- One insight at most, only when the evidence supports it: the biggest line,
  or the same item at least 15% and £1 cheaper at another shop in the price
  book or the person's own receipts (per-currency thresholds).
- The lookups run after the webhook returns, like 10.1.
Acceptance: a typed list priced from each rung of the ladder; an item with no
evidence is listed as unknown, never estimated; the guard passes the reply only
because the prices are in the allowed figures, and rejects a reply that alters
one; week and day figures identical before and after; one `?` at most.

### 10.5 Live check (orchestrator, not an agent)
A new script `scripts/eval-search.ts` (built in 10.1/10.4, run only here):
12 product finds and 20 grocery items (10 with a known Clubcard offer). Prints,
per case: found or not, shop, price, loyalty price, the page date, seconds.
Run it once with the Parallel key (and a model key if `stash-assistant/.env` has
one; with none, run the Parallel-only half that checks the search and page read
and report the extraction as "not run"). Stay inside the caps of rule 3.2.
Put the table in `reports/PHASE-10.md` with honest counts. A poor hit rate is a
finding for the owner, not a reason to loosen a check.

---

## 7. Phase 11: split a bill

Waves: **11.1 + 11.3 → 11.2 → 11.4.**

### 11.1 Split maths and the chat flow (Opus)
Files: new `src/engine/split.ts`, `src/brain/splitTurn.ts`, `src/copy/split.ts`,
intents, one hook in `router.ts`, tests.
- Port `lib/splitBreakdown.ts` `evenShares` and `lib/splitMath.ts`
  `computeSplit` (the odd penny stays with the person). Minor units throughout.
- Reads "split £60 dinner with Jay and Priya" (three ways, the person
  included), "split 45 between me and Sam", "Jay owes me 25 for the gig", "split
  that with Jay" straight after a logged spend or a receipt. Replies with each
  share in one line and asks to confirm; a yes saves a `SplitBill`
  (`people[{ name, owedMinor, status: 'open'|'claimed'|'paid'|'cancelled', ref }]`,
  page token, created day, the spend it belongs to when known).
- "who owes me", "Jay paid me", "Jay paid 10" (part paid: says what is left),
  "cancel the dinner split", and undo for each.
- Limits: `SPLITS_PER_DAY` (5), `SPLIT_MAX_PEOPLE` (10), `SPLIT_MAX_MINOR`
  (£2,000 / ₦2,000,000), a share of zero or more than the total is refused.
- The person's own share is their spending. The whole bank payment stays
  counted as spending until money comes back (rule 1: money in is not counted
  until it is sure).
- "I owe Jay £20" is out of scope: one line, nothing saved (owner question).
Acceptance: shares always sum to the total to the penny; a sentence table of
at least 15 split sentences and 15 look-alikes that must not start a split
("split shift", "we split up", "banana split £4"); undo restores exactly.

### 11.2 How to pay me: bank details and pay links (Opus)
Files: new `src/brain/payeeTurn.ts`, `src/split/rails.ts`, `src/copy/payee.ts`,
small typed additions in `src/bank/truelayer.ts` and `mono.ts`, tests.
- Port `lib/settleRails.ts` (`buildRailLink`, `bankFieldsForCountry`,
  `validateBankFields`, `paymentReference`).
- When a split is confirmed and no details are saved, Stash asks once: a pay
  link, or the account details. If the bank is linked and the provider gave the
  account's own number, it offers that first: "Use your Monzo account ending
  4821?" (TrueLayer `account_number.number` / `sort_code`, Mono `account_number`;
  both **not verified** against the real provider: list in the report).
- Captured by rules only, in their own step, never sent to a model, never
  logged: GB sort code (6 digits, any spacing) and account number (8 digits) and
  the account name; NG bank name, NUBAN (10 digits) and account name. A pay link
  must be https on an allow-list (`monzo.me`, `paypal.me`, `revolut.me`,
  `wise.com/pay`, `cash.app`, `paystack.com/pay`, `flutterwave.com/pay`);
  anything else is refused in one line.
- Stash reads the details back, masked to the last four, and uses them only
  after a yes. "change my bank details", "forget my bank details" work at any
  time; delete removes them.
Acceptance: a mistyped sort code or NUBAN is refused; details never appear in
a prompt, a log line, an analytics event or the guard log (test each sink); a
link on another host is refused; a typed amount inside the details is never
read as a spend.

### 11.3 The request page (Opus)
Files: `src/server/linkRoutes.ts` (or a new `src/server/splitRoutes.ts`),
`web/split.html`, `web/split.js`, tests. Follow the existing `/pay/:token` page
pattern (unguessable token, rate limit, no index).
- `GET /s/:token`: what it is for, who asked (first name only), and each
  person's name and amount. Tapping a name shows that person how to pay: the
  account name, sort code and account number (or bank and NUBAN) with copy
  buttons and their own reference (`STASH-XXXX`), or one button to the pay link
  with the amount filled in where the rail allows. One "I've paid" button marks
  that person `claimed`.
- The page says, in plain words: "Only pay people you know. Stash does not
  handle the money." It never shows a phone, an email, a surname the person did
  not type as the account name, or any other split.
- Tokens are 128-bit, end after `SPLIT_LINK_DAYS` (60), on cancel, or when
  everyone has paid. Read docs/design/PRINCIPLES.md: one main action per view,
  works at large text and on a small phone.
- The chat gives the person one message to forward: "Dinner, £20 each. Pay
  Sam here: <link>". Stash never messages the people who owe.
Acceptance: a wrong, expired or cancelled token shows nothing about anyone;
"I've paid" twice changes nothing; the page works with no script errors in the
DOM tests; a per-IP rate limit; nothing on the page without `SPLIT_ENABLED`.

### 11.4 Did they pay (Opus)
Files: new `src/engine/splitMatch.ts`, edits to `src/brain/events.ts`,
`src/engine/questions.ts`, `src/engine/refunds.ts` or beside it,
`src/scheduler/scheduler.ts`, copy, tests.
- For each new credit, look at open shares made in the last
  `SPLIT_MATCH_DAYS` (30). **Sure** only when the credit's text carries that
  share's reference, or when exactly one open share has that exact amount and
  the payer's bank name agrees with the share's name. Then: mark paid, tell the
  person in the next message that goes out anyway ("Jay's £20 for dinner came
  in."), do not count it as income, and net it against the original spend the
  way a refund is (the existing week-closed rules apply).
- **Not sure** (same amount but two candidates, a name that does not agree, a
  part amount, a reference with the wrong amount): one question of kind
  `split_paid`, "£20 came in from J OKAFOR. Is that Jay's £20 for dinner?" A
  yes does the same as sure; a no leaves the share open and the credit to the
  normal money-in rules. Amount alone never marks anything paid: wrongly telling
  someone they were paid is the unsafe direction.
- A remembered answer here is for that one credit, never "credits from J
  OKAFOR are always repayments".
- "I've paid" on the page with no bank match, or no linked bank: a queued
  question "Jay says they've paid the £20. Has it arrived?".
- Nudges, ported from `_shared/splitReminderLogic.ts`: an open share gets a
  queued question after 3 days, then every 7, at most 3 times ("Has Jay paid the
  £20 for dinner?"), with a ready-to-forward reminder when the answer is no.
  They ride messages under the daily rules; none is its own message.
Acceptance: fixtures for each sure and each unsure case; two £20 shares and one
£20 credit asks, never guesses; a matched repayment is not income and reduces
that spend once; the nudge count never passes 3; nothing in quiet hours; a
person with no linked bank still closes a split by answering.

---

## 8. Phase 12: a budget built from real spending, and suggestions

Waves: **12.1 (may run beside any Phase 11 task) → 12.2 → 12.3.**

### 12.1 The category plan engine and its accuracy check (Opus)
Files: new `src/engine/categoryPlan.ts`, `scripts/eval-plan.ts`, tests. Pure.
Read first, at `1b789c56`: `lib/spendingAudit.ts`, `lib/budgetPlan.ts`,
`supabase/functions/_shared/spendingForecast.ts`. Port their rules to weeks:
- Per category, a weekly baseline from the last 8 to 12 full weeks of everyday
  spending: the median, not the mean; refunds netted; bills, moves and
  repayments out; a week with no data is unknown, not £0; a part week scaled by
  at most 2.5; a one-off spike (one payment at least 80% of the category and at
  least 3 times its usual payment) set aside, not built in.
- A fortnightly or monthly habit (from `habits.ts`) is spread across its weeks
  so a big shop every other week does not look like one calm and one bad week.
- Choose level, trend or seasonal per category by its own backtest error, as
  `forecastMonthlySpending` does; default to level.
- Fit to the weekly figure the engine already makes (it does not change):
  under it, the spare is named; over it, flexible categories (Entertainment,
  Shopping, Other, then Food and Transport, never below their 25th percentile)
  are trimmed by at most 25% in one step; still over → status `over`, said
  plainly, nothing invented. Targets always sum to the weekly figure exactly;
  a category with under 4 weeks or under 3 payments goes into "Everything else".
- Status `no_history | need_more_history | ready | over`.
- `backtestPlan`: build from the weeks before each of the last 4 weeks, compare
  with what happened; report the median error and the share of category-weeks
  within 20%.
- `npm run eval:plan` prints that for the four demo people and for new fixture
  histories (a lumpy fortnightly shopper, a gig worker, a thin 3-week history),
  beside the naive "mean of all weeks" plan.
Acceptance: the engine's median error is no worse than the naive plan on every
fixture and better on the lumpy one (the test holds the numbers); deterministic;
targets sum exactly; no category target below zero; the orchestrator pastes the
eval table into `reports/PHASE-12.md`.

### 12.2 Using it in the chat (Opus)
Files: new `src/brain/planTurn.ts`, `src/copy/plan.ts`, intents, one hook in
`router.ts`, small edits to `week.ts`/`copy` for the review line, tests.
- "build my budget from my spending", "budget by category", "where should my
  money go" → the top three categories and "everything else", one line each,
  then "Use this?" A yes saves `categoryPlan` (targets, built day, basis). Not
  enough history → one line saying how many more weeks.
- "how's food", "what's left for going out" → that category against its target
  this week. The weekly and daily figures stay the answer to "what can I spend".
- The Sunday review's category line compares with the target when a plan is on;
  the over-the-day alert may name the category that tipped it. No new message.
- Undo removes or restores the plan.
Acceptance: every figure in every reply comes from the engine (guard tests);
the review stays inside 700 characters; with no plan saved every existing
message is byte-identical.

### 12.3 Automatic suggestions (Opus)
Files: new `src/engine/planSuggest.ts`, edits to `src/scheduler/scheduler.ts`
(the review's prompt), `planTurn.ts`, copy, tests. Port the ideas of
`lib/budgetRestructure.ts` and `lib/budgetRebalanceSnooze.ts`.
- Checked when the Sunday review is built. Reasons: a category over its target
  by at least 15% in 3 of the last 4 weeks (raise it, and say which category
  that has run under pays for it; if none, say it comes out of everything else);
  a category under by 25% for 4 weeks (lower it, offer the spare to a goal); the
  weekly income or the bills changed by 10% or more (rebuild); a repeat shop
  that now costs more than `HABIT_SHARE_MIN`.
- Only when it matters: the total change is at least the larger of 5% of the
  weekly figure and the per-currency floor. One suggestion a week at most.
- It is the review's one prompt. Order when several want that place: a waiting
  money question, then a plan suggestion, then the leftover offer.
- "Yes" applies it and says old and new in one line; undo works; "no" snoozes
  suggestions for 14 days, a yes for 28 (`SUGGEST_SNOOZE_*`). "any suggestions"
  asks for one on demand. **Stash never changes the plan without a yes.**
Acceptance: fixture runs of 6 simulated weeks for each reason; no suggestion
on a steady persona; never two prompts in one review; a no is respected for 14
days; applying keeps the sum equal to the weekly figure.

---

## 9. Phase 13: the rest worth bringing over from the app

Already in the assistant in some form, so **not** ported: safe to spend, plan a
bigger day, weekly recap, goals, bill heads-up, duplicate subscriptions,
affordability. Three that add something:

### 13.1 Bank-app screenshots for people with no linked bank (Opus)
Files: new `src/brain/screenshotTurn.ts`, `src/receipts/screenshot.ts`, copy,
one hook, tests. Uses 9.4. Port `lib/scanParsing.ts` (`parseScanResult`,
`flagDuplicates`, `normalizeMerchant`) and the `scan_transactions` prompt.
- A photo classed `bank_screenshot` → Stash replies with what it read in one
  line ("I read 6 payments, £84.20, Mon to Wed. Add them?"). A yes adds them as
  logged spends; rows that look like ones already logged (same shop and amount
  within 3 days) are left out and counted in the line. Money in on the
  screenshot is never added (held, as always). Nothing is added without the yes.
- Only when the person has no linked bank; a linked person gets one line saying
  their bank already sends these.
Acceptance: no double count against existing logs; undo removes the batch; a
screenshot in the other currency is refused; an unreadable one adds nothing.

### 13.2 "This has to last until…" (Sonnet)
Files: new `src/engine/runway.ts` (port `_shared/runwayMath.ts`
`runwayDailyFigure`), a `runway` intent, copy, tests.
- "I've got £120 until the 15th" / "£80 has to last till Friday" → one line with
  the daily amount, from the engine. An answer only: it does not replace the
  week (owner question).
Acceptance: dates across a month end and a clock change; an amount with no
date, or a date in the past, asks.

### 13.3 One pattern line in the Sunday review (Sonnet, only if time allows)
Port `_shared/personality.ts` `detectTriggers` (weekend, payday week, category
creep). At most one line, only when no suggestion is in that review, inside the
700 limit. Skip this task without penalty if the night is short.

---

## 10. Phase 14: the plan, the paperwork, the final review

### 14.1 Documents (Sonnet, then an Opus reviewer checks ten claims against the code)
- `PLAN.md`: rules A, B, C into 1.2; what leaves for Parallel and what an image
  sends to a model into 1.3; new sections for search, baskets and receipts, the
  price book, splitting, the category plan and suggestions; 8.1 (the order a
  text is read in) with the new hooks; 8.4 with knowledge; 12.5 settings;
  14.1 to 14.4.
- `REPORT.md` known limits; `.env.example`; `docs/whatsapp-templates.md` with
  the template texts for `basket_ask`, `split_nudge` and `plan_suggest` (not
  submitted; variables are engine figures and names only);
  `reports/OWNER-QUESTIONS.md` with the new questions numbered from 118.
- `reports/BUILD-SUMMARY.md`: a "Run 7" block: one line per phase, gates, what
  is parked, what is needed before real users (section 13 below).

### 14.2 Final review (`model: "fable"`, at most 3 rounds)
The whole run against this file. Cross-task probes it must try:
(a) every flag off = `ed0e0ec5` behaviour, `out/` identical;
(b) no path writes a searched price to the shared book or reuses one;
(c) no outside price reaches the week, the day or a logged amount;
(d) bank details, contacts and image bytes in no prompt, log, event or guard log;
(e) never two questions in a message, never a second proactive message from a
    new feature, nothing new in quiet hours;
(f) a credit is never marked as a repayment on amount alone;
(g) delete leaves nothing: knowledge, baskets, splits, payee, price-book keys,
    open page tokens;
(h) STOP, pause and an ended free week stop every new flow before any fetch.

---

## 11. If the night is short

Finish phases in order; never start a phase you cannot finish a task of. The
order is by dependency first, then by what the owner asked for first: 9, 10,
11, 12, 13, 14. If the run must stop early, do a cut-down 14.1 for what was
built (the BUILD-SUMMARY block and the owner questions at least).

## 12. Defaults for open owner questions

Build the default, make it one named constant or function, list the question
(numbered from 118) in the phase report.

| Question | Default built |
|---|---|
| May searched prices be shared or reused? Parallel's terms say no. | No: `SHARE_SEARCH_PRICES = false`, `SEARCH_REUSE = 'off'`. Receipts and typed prices are shared. Ask Parallel in writing, with the data agreement still owed. |
| Should a deleted person's receipt prices leave the shared book? | Their key is removed; a row with no contributor left is deleted. |
| How many people must agree before a typed price is shared? | 2 (`TYPED_PRICE_MIN_PEOPLE`). A reconciled receipt is shared at once. |
| How long is a price current? | 30 days (`PRICE_FRESH_DAYS`); older shows as "last seen". Searched page copies: 1 day. |
| How often may Stash ask what was bought? | Once a week, same shop every 14 days, stop after 2 ignores. |
| What makes a repeat shop "hurting the budget"? | 10% of the week, or it took the day over, or the week is tight, or its category is over target. |
| Keep receipt photos? | No. Only the items and prices. |
| Is sending receipt and bank-screenshot photos to the AI provider acceptable under the privacy policy? | Built, flag off. Needs the policy updated before it is switched on. |
| Search limits | 5 finds and 20 item lookups a person a day; 500 Parallel requests a day in total. |
| Affiliate links on search results? | None in this run. |
| Search results longer than 600 characters? | Yes, up to 900 for a find only. |
| A real pay-by-bank link (money moved by a provider)? | Not built. The link is a page showing how to pay. A true payment link needs a regulated provider and an owner decision. |
| Use the linked bank's account number for splits? | Offered, used only after a yes; not verified against TrueLayer or Mono. |
| Which pay links are allowed? | The seven hosts in 11.2. |
| Split limits | 5 a day, 10 people, £2,000 / ₦2,000,000. |
| Splitting a receipt item by item on the page? | Not built: equal or typed amounts only. |
| "I owe Jay £20" (money the person owes)? | Not built. |
| May Stash change the plan by itself for small changes? | No. Every change needs a yes. |
| Which goes first in the Sunday review: money question, suggestion, leftover offer? | In that order. |
| Should "£120 until the 15th" become the budget? | No, an answer only. |
| Should a supermarket payment be spread across categories once its items are known? | No. The category stays as the bank payment's. |

## 13. Needed before any of this is switched on for real users

List these in `BUILD-SUMMARY.md` (none is work for this run):
- `PARALLEL_API_KEY` set on the host by the owner; the Parallel data agreement
  and UK addendum; a written answer on sharing and reuse.
- Privacy policy and terms for the assistant: photos sent to an AI provider,
  Parallel as a processor, bank details stored for splits, shared prices.
- Real-provider checks: Twilio media download, LoopMessage attachments,
  TrueLayer and Mono account numbers, vision on each model in use.
- WhatsApp templates for the three new kinds submitted and approved; until then
  they go only inside the 24-hour window.
- A database backup before the first deploy of this code: it moves the schema
  from version 1 to 2, and the code now on Railway refuses a version-2 file.
- The flags, switched on one at a time.

## 14. Finish

End with: branch, last commit, the three gate results with counts, tasks done
and parked, Parallel requests used, and the report paths. No push, no deploy.
