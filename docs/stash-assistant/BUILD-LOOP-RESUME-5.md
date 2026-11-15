# Stash Assistant: run 8 brief (the owner's answers to questions 118 to 183)

Written 12 Nov 2026. This is the brief for the next unattended build. It turns
the owner's answers of 12 Nov into tasks. Read it with
`BUILD-LOOP-RESUME-4.md` (run 7's brief: the rules, the roles and the review
loop are the same unless this file says otherwise).

- Worktree: `/Users/ammad/Downloads/Projects/stash-wt-assistant-product`
- Branch: `feat/stash-assistant-product`, local only
- Base for this run: `7ae26dc1` (run 7's end; gates: typecheck 0, vitest 6,458
  passed 2 skipped, e2e 0, `out/` identical to `ed0e0ec5`)
- State file to create: `stash-assistant/reports/RUN8-STATE.md`
- Reports to write: `reports/PHASE-15.md` to `PHASE-19.md`, and a Run 8 block
  at the top of `reports/BUILD-SUMMARY.md`

## 0. Start here (for the session that runs this)

You are the orchestrator. The owner answered run 7's questions on 12 Nov 2026
and asked for this to be built by a fresh session. Nothing in this file is
built yet.

1. Read, in this order: this file; `BUILD-LOOP-RESUME-4.md` sections 3 and 4
   (rules and roles); `stash-assistant/reports/BUILD-SUMMARY.md` (the Run 7
   block); `stash-assistant/PLAN.md` section 15; `~/.claude/stash-ai-workflow.md`
   and the worktree's `AGENTS.md`.
2. In the worktree, check `git status` is clean and the tip is `7ae26dc1`.
   If it is not, stop and tell the owner what you found.
3. Run the baseline gates from a scratch copy (`git archive HEAD | tar -x -C
   <scratch>`, `npm ci`, no keys in the environment): `npm run typecheck`,
   `npx vitest run`, `npm run e2e`, then compare `out/` with `ed0e0ec5`'s.
   Read each command's own exit code, never a pipe's. Expected: typecheck 0;
   vitest 129 files, 6,458 passed, 2 skipped; e2e 0.
4. Known flake: `test/sqliteStore.spec.ts` "three processes opening at once"
   can fail under full-suite load and passes alone. Re-run it alone before
   calling it a failure.
5. Create `reports/RUN8-STATE.md` (same table as `RUN7-STATE.md`) and keep it
   current after every task, so a later session can resume from it.
6. Work through sections 6 to 10 in the order section 5 gives. Do not ask the
   owner anything during the run; section 11 lists what waits for them.

## 1. Rules for this run

Run 7's rules 1 to 6 (section 3 of `BUILD-LOOP-RESUME-4.md`) apply unchanged,
with these differences:

1. Ports 4421 and up. Servers on 4400 and 4401 are never touched.
2. Live calls: the orchestrator only, in task 19.2. Cap for the whole run:
   **150 Parallel requests**, counted in `RUN8-STATE.md`. No message to any
   phone.
   - Parallel key: `~/.stash-secrets/parallel-assistant.env` (as run 7).
   - Model key: the owner said to reuse an existing OpenAI key. Use
     `OPENAI_API_KEY` from `/Users/ammad/Downloads/Projects/STASH_AI-main/.env.bench`
     (ignored by git; checked on 12 Nov 2026: the key works). That file also
     holds an ElevenLabs key: do not load it. Pass only the two keys needed
     into the one shell that runs the live check (`env -i` with just those
     variables, as run 7 did). Never print a key, never copy one into the
     worktree, a report, a brief, a commit or Railway.
   - If the OpenAI key is refused, skip 19.2 and report it as skipped.
3. New switches, all off unless the value is exactly `'1'`:
   `BANK_REQUIRED`, `OWE_ENABLED`, `PLAN_AUTO_ENABLED`, `RUNWAY_ENABLED`,
   `URGENT_NOTES_ENABLED`. One new setting with a value:
   `BANK_PROVIDER_GB` (`truelayer`, the default, or `plaid`).
   With every switch unset the service must behave exactly as at `7ae26dc1`
   (every existing test passes untouched, `out/` byte-identical), except
   where a task below says a default changes for everyone; those tasks are
   marked **changes a default**.
   `SHARE_SEARCH_PRICES` is different: the owner wants sharing **on**. It is
   on whenever `SEARCH_ENABLED=1`, and `SHARE_SEARCH_PRICES=0` turns it off
   (the off switch is for the day Parallel says no).
4. Rule B changes (section 2). Rules A and C do not change.
5. No push, no pull request, no merge, no deploy, no Railway, no Supabase, no
   EAS. The privacy policy is drafted in the worktree only; the live policy
   and the website are not edited. One outward step is allowed, because the
   owner asked for it on 12 Nov 2026: task 19.6 submits three WhatsApp
   templates for approval, through Codex with computer use, under the limits
   written in that task.
6. A database change makes the schema v3. The code on Railway (`d52e688c`)
   already refuses v2; say in the phase report that a backup is needed before
   any deploy.
7. After every builder: `git diff 7ae26dc1 -- stash-assistant/package.json
   stash-assistant/package-lock.json` must show no dependency change.
8. Builders and reviewers may read public documentation on the web (Plaid,
   Twilio, Meta, OpenAI). They make no call to any service with a key.

## 2. The rules, as they now stand

- **Rule A (unchanged).** A price from outside is evidence, never a figure in
  the plan. Code checks the amount appears in the page text before it is shown
  or stored.
- **Rule B (changed by the owner, question 151).** A price Parallel finds is
  stored and reused for other people whenever search is on. Parallel's
  Customer Terms 2(b)(i) forbid this as we read them. The owner knows, has
  chosen to have it on for now, and will talk to Parallel.
  `SHARE_SEARCH_PRICES=0` goes back to run 7's behaviour (a searched price
  belongs to the person who asked and is not stored for reuse) and must stop
  both reading and writing stored searched prices at once, with no code
  change.
  What is stored never includes the person's words, name, phone or user key:
  only the item key, shop, price, loyalty flag, page address, and the day seen.
- **Rule C (unchanged).** Stash never moves or holds money. "I owe Jay" and
  every reminder only tell the person; they pay in their own bank app.

## 3. The owner's answers (record these first, task 15.0)

"No change" means the run 7 default is confirmed.

| Q | Answer | What changes |
|---|---|---|
| 118 | Separate shops when prices differ | Task 15.4 |
| 119 | Yes | No change |
| 120 | Tighter | Task 15.4 |
| 121 | Add "you can ask about Tesco again" | Task 15.1 |
| 122 | Yes, with a confirmation that says what goes | Task 15.1 |
| 123 | Reset the ignore count after an answer | Task 15.1 |
| 124 | Stored as "has a Clubcard" | No change |
| 125 | Add sites only if accuracy needs it | Measured in 19.2 |
| 126 | UK only | No change |
| 127 | Send the price cap if it helps | Task 15.2, measured in 19.2 |
| 128 | Add a note about the photo | Task 15.1 |
| 129 | Enough | No change |
| 130 | Block weapons, vapes, alcohol, gambling | Task 15.2 |
| 131 | Yes | No change |
| 132 | Offer "add as tax" | Task 15.4 |
| 133, 134, 135 | Yes | No change |
| 136 | Wait longer for pages | Task 15.2 |
| 137 | Add a model key if it pays for itself; reuse an OpenAI key we have | Task 19.2, key in `.env.bench` |
| 138 | Keep | No change |
| 139 | STOP ends open request pages | Task 17.2 |
| 140 | Yes | No change |
| 141 | Pay links per country; naira is bank transfer only (confirmed: "whatever works best") | Task 17.2 |
| 142 | Keep | No change |
| 143 | Recognise "mum" | Task 17.2 |
| 144 | Stash Assistant only works once a bank is linked; Plaid is the provider the owner wants, TrueLayer is the test one today | Tasks 18.1, 18.3 |
| 145 | Build "I owe Jay £20" with a reminder | Task 17.3 |
| 146 | Check the bank: amount and name match marks paid; amount only asks | Task 17.1 |
| 147 | Important messages go at once; Codex submits the templates with computer use | Tasks 17.1, 19.6 |
| 148 | Yes | No change |
| 149 | Show the account name too | Task 17.2 |
| 150 | Yes | No change |
| 151 | Store searched prices and reuse them; on for now | Tasks 16.1, 16.2 |
| 152, 153 | Yes | No change |
| 157 | Yes; policy says the photo is read and not kept (provider: OpenAI) | Task 19.1 |
| 161 | Hold until bank linking with Plaid | Nothing built |
| 165 | Small changes may be automatic, with a notice | Task 18.2 |
| 173 | At least 6 weeks | Task 15.3 (also settles 169) |

"Large one-off payments should trigger Solon" (in the answer to 173) is parked
by the owner: record it as a new open question, build nothing.

## 4. Decided by the orchestrator (the owner said: do what makes sense)

| Q | Decision | What changes |
|---|---|---|
| 154 | Keep: one basket question a week, same shop every 14 days | No change |
| 155 | Keep, and pass "its category is over target" into `habitMatters` | Task 15.3 |
| 156 | Photos are never kept | No change |
| 158 | Keep 5 finds, 20 lookups a person a day, 500 requests a day | No change |
| 159 | No affiliate links | No change (section 11) |
| 160 | Keep 900 characters for a find | No change |
| 162 | Follows 141 | Task 17.2 |
| 163 | Keep the split limits | No change |
| 164 | Item-by-item splitting not built | No change |
| 166 | Money question, then suggestion, then leftover offer, always | Task 15.3 |
| 167 | Runway gets its own switch `RUNWAY_ENABLED`; still stores nothing | Task 15.3 |
| 168 | Keep rolling to next month, and say the full date in the answer | Task 15.3 |
| 169 | 6 weeks (the owner's answer to 173) | Task 15.3 |
| 170 | "drinks" is Entertainment; "gym" is Health if that category exists, else Other | Task 15.3 |
| 171, 182, 183 | Screenshots stay built but switched off: with 144 every person has a linked bank | No change |
| 172 | Only "money arrived", "is this from Max?" and an owed reminder may be templates; the basket question and plan suggestions stay inside the 24-hour window | Task 17.1 |
| 174 | Keep 5% | No change |
| 175 | Suggest building a plan, once | Task 15.3 |
| 176 | Keep asking which Wednesday | No change |
| 177 | Save income and bills with the plan | Task 15.3 |
| 178 | Keep £5 / ₦10,000 and 5% | No change |
| 179 | An ignored suggestion is snoozed 14 days | Task 15.3 |
| 180 | Variable income: suggest a rebuild only when the 4-week average moved 10% | Task 15.3 |
| 181 | Keep counting the end day | No change |

Two run 7 decisions the owner's answers reverse:
- Run 7 fix N3 ("only a `STASH-XXXX` reference is sure; a name asks") is
  replaced by 146.
- The 24-hour wait after "I've paid" (`SPLIT_CLAIM_WAIT_HOURS`) becomes a
  fallback only (17.1).

## 5. Who does what

As run 7: an orchestrator, one builder per task (Opus; Sonnet where marked),
a fresh Opus reviewer per task working from a `git archive` scratch copy, at
most 3 rework rounds, then a Sonnet end-to-end test and a Fable final review.
Builders do not commit; the orchestrator commits by path as `wip(...)`.
Give every builder: this file's sections 1 to 4, its own task, and the names
of the files it may edit.

Order and what may run at the same time:
- 15.0 first, alone.
- 15.1, 15.2, 15.3, 15.4 together (they touch different files; 15.1 and 15.3
  both touch `router.ts`, so 15.3 starts when 15.1 is committed).
- 16.1 then 16.2.
- 17.1 then 17.2 and 17.3 together.
- 18.1 and 18.2 together, after phase 17; 18.3 after 18.1.
- 19.1 any time; 19.2 after 15.2 and 16.2; 19.3, 19.4, 19.5 in order; 19.6
  last of all, after the final review has passed.

How to run each task (the same loop as run 7):
1. Give the builder its task, sections 1 to 4 of this file, and the files it
   may edit. The builder runs the three gates itself and reports exit codes.
2. Check `git diff` on `package.json` and `package-lock.json` (rule 7), then
   commit the builder's files by path as `wip(run8 <task>): …`. Never
   `git add -A`.
3. Give a fresh reviewer a `git archive` scratch copy and the task text only
   (not the builder's summary). It runs the gates, probes the behaviour, and
   answers VERDICT PASS or CHANGES with numbered findings.
4. On CHANGES, send the findings to the same builder, commit the rework,
   review again with a fresh reviewer. At most 3 rounds; after that, write
   what is still open in the phase report and move on.
5. Update `RUN8-STATE.md`.

## 6. Phase 15: record the answers, and the small changes

### 15.0 Record the answers (Sonnet)
- In `reports/OWNER-QUESTIONS.md`: mark 118 to 183 with the answer and the
  date (12 Nov 2026), using the tables in sections 3 and 4. Mark which were
  the owner's and which the orchestrator's. Add the new open questions from
  section 11. Fix the count in the closing paragraph.
- In `PLAN.md` section 15: replace rule B with the text in section 2.
- No code. Reviewer checks ten rows against this file.

### 15.1 Memory and chat (Opus)
Files: `src/brain/knowledge.ts`, `src/brain/memoryTurn.ts`, `src/copy/*`,
`src/brain/inbound.ts`, `src/brain/router.ts`.
- 121: "you can ask about Tesco again" (and "ask me about Tesco again",
  "start asking about Tesco") clears the stop for that shop. One line back:
  "OK, I'll ask about Tesco again."
- 122: "forget everything" no longer acts at once. It answers with what will
  go, in one message: what Stash has remembered, saved baskets, and saved
  bank details and pay links for splits. "Reply yes to forget all of it."
  Only an exact yes within the open-question time does it. Anything else
  leaves everything in place.
- 123: an answer to a question family sets its ignore count back to 0
  (`IGNORES_TO_STOP` stays 2).
- 128: a photo that could not be read, in a message that also has words: the
  words are answered as today, with one extra line: "I couldn't read the
  photo. Try a clearer one?" Never two messages.
- Tests: sentence tables for each; "forget everything" then a spend sentence
  forgets nothing; flags off unchanged.

### 15.2 Search settings (Opus) — **changes a default** under `SEARCH_ENABLED`
Files: `src/search/*`, `src/brain/findTurn.ts`, `src/copy/find.ts`.
- 130: `BLOCKED_FIND_RE` also blocks weapons (knives sold as weapons, guns,
  airsoft, crossbows, pepper spray), vapes and tobacco, alcohol, and gambling
  products. Same refusal line as adult items. Kitchen knives and "wine glass"
  must still be found: test both sides with a table of at least 40 phrases.
  In a basket, an alcohol or vape line is kept and shown but never searched
  ("No price yet").
- 136: page reads for a find may take up to 25 s and the whole find up to
  40 s (name the constants; today about 10 s and 15 s). The reply already
  comes as a second message. Grocery lookups keep today's limits.
- 127: "around £50" / "under £50" is added to what is sent to Parallel
  ("under £50"), behind one constant `SEND_CAP_TO_SEARCH` (true). It is still
  enforced in code on the results. 19.2 measures with and without.
- Tests: timeouts with fake timers; the cap text never carries a name or a
  phone; blocked table.

### 15.3 Plan settings (Opus) — **changes a default** under `CATEGORY_PLAN_ENABLED`
Files: `src/engine/categoryPlan.ts`, `src/engine/planSuggest.ts`,
`src/brain/planTurn.ts`, `src/brain/runwayTurn.ts`, `src/copy/plan.ts`,
`src/copy/runway.ts`, `src/features.ts`, `src/engine/habits.ts`,
`scripts/eval-plan.ts`, `src/brain/router.ts`.
- 169/173: `PLAN_MIN_WEEKS` 4 → 6. With fewer, the answer says how many more
  weeks are needed. `eval:plan` adds a 6-week horizon next to 4 and 20, and
  the report prints all three.
- 155: the basket question's caller passes "its category is over target"
  into `habitMatters`.
- 166: the Sunday order holds even when no suggestion is due.
- 167: `RUNWAY_ENABLED` switches runway on by itself; `CATEGORY_PLAN_ENABLED`
  alone no longer does. (Document this in `.env.example`.)
- 168: every runway answer names the full date it used ("until Sat 5 Dec").
- 170: add "drinks" (Entertainment) and "gym" to `CATEGORY_WORDS`.
- 175: with no plan saved, "how's food" is answered as before plus one
  offer through the ask-once ledger: "Want a budget built from your
  spending?" Asked once.
- 177: save the income and bills figures with the plan; the rebuild reason
  compares like with like, so a new goal alone never triggers it.
- 179: a suggestion shown and not answered by the next Sunday is snoozed 14
  days; ignored twice, 28.
- 180: for a person whose weekly figure has swung 10% or more in 3 of the
  last 6 weeks, the rebuild suggestion compares 4-week averages.
- Tests: each rule with a fixture history; `npm run eval:plan` still exits 0.

### 15.4 Price book and receipts (Opus) — schema may change
Files: `src/prices/book.ts`, `src/prices/lookup.ts`, `src/receipts/receipt.ts`,
`src/brain/receiptTurn.ts`, `src/copy/receipt.ts`, store files if needed.
- 118: small-format shops get their own key: Tesco Express, Sainsbury's
  Local, Morrisons Daily, Asda Express, Co-op stays one. A receipt or bank
  line that names the format uses that key. A lookup at a small-format shop
  reads its own rows first; when it falls back to the main shop's price it
  says so ("Tesco price; Express can be higher"). A searched online price is
  always the main shop's.
- 120: before a typed label can be shared, strip "for <name>" tails and
  person-shaped names; refuse the label if a name is left. The person's own
  basket keeps their words.
- 132: a receipt whose lines fall short of the total by a tax-shaped gap is
  no longer refused: "The items come to £13.20 and the total is £15.20. Add
  the £2.00 as tax?" Yes keeps the receipt with one tax line; no refuses it
  as today. The tax line is never shared to the price book.
- Tests: existing receipt and price-book specs stay green; new tables.

## 7. Phase 16: remember searched prices (question 151)

Sharing is on whenever `SEARCH_ENABLED=1` (the owner's choice, rule B). With
`SHARE_SEARCH_PRICES=0` nothing is stored or read back and run 7's behaviour
holds exactly; every task here tests both.

### 16.1 Searched grocery prices in the price book (Opus) — schema v3 if needed
Files: `src/prices/book.ts`, `src/prices/lookup.ts`, `src/search/grocery.ts`,
`src/search/service.ts`, store files.
- When a grocery lookup returns a price that passed rule A's page check,
  write it to the price book as source `search`: item key, shop key, price,
  loyalty flag (regular or Clubcard/Nectar and so on, never mixed), the page
  address, the day seen, and the offer's end date when the page gives one.
  No user key, no query text.
- The price ladder becomes: typed → the person's own receipts → shared book
  (receipt, then typed by 2 people, then searched) → Parallel → "No price
  yet". A receipt price always beats a searched one for the same item, shop
  and loyalty flag.
- How long a searched price is used without a new search:
  `SEARCH_PRICE_FRESH_DAYS` = 7; a loyalty price until its end date, or 7
  days when none was read. Older than that: search again and replace the
  row. Shown as "about £1.45 at Tesco (seen 9 Nov)".
- A lookup answered from the book uses no Parallel request and does not
  count against the person's 20 a day.
- Deleting an account changes nothing here (rows hold nothing about a
  person); say so in a test.
- Tests: `SHARE_SEARCH_PRICES=0` = byte-identical to run 7; two people, the second gets
  the stored price with no request; stale row triggers a search; an expired
  Clubcard price is never shown; a receipt price wins.

### 16.2 Finds answered from memory (Opus)
Files: `src/search/service.ts`, `src/search/pipeline.ts`,
`src/brain/findTurn.ts`, store files.
- A find ("headphones under £40") is stored under a key made from the
  product words, the cap and the scope, never the raw sentence: the checked
  options (title, shop, price, page address) and the time.
- The same key within `FIND_REUSE_HOURS` (24) is answered from the store,
  for any person, with "prices checked yesterday" when older than 12 hours.
  The "would leave you" line is still worked out fresh for each person.
- Names and anything personal are removed before the key is built (the
  existing query cleaning), and a key that still holds a person-shaped word
  is not stored.
- Tests: reuse across two people; no reuse after 24 hours; a blocked or
  personal query is never stored; switch off = today.

## 8. Phase 17: split a bill, and money you owe

### 17.1 Did they pay, the owner's way (Opus) — **changes a default** under `SPLIT_ENABLED`
Files: `src/engine/splitMatch.ts`, `src/brain/splitPaid.ts`,
`src/copy/splitPaid.ts`, `src/engine/scheduler.ts`, `src/brain/events.ts`,
`src/brain/knowledge.ts`, `docs/whatsapp-templates.md`.
- 146, checked at every bank sync, no tap needed. A credit marks a share
  paid with no question when either:
  1. the share's reference is in the payment text; or
  2. the amount equals exactly one open share, the payer looks like a person
     (`payerShape`), and the payer's name agrees with the friend's first name
     as a whole word (`nameAgreement` full), or with a name remembered for
     that friend (below).
- Amount matches one open share but the name does not agree, or the payer is
  a business, or two open shares fit: ask once. "£30 came in from A SMITH.
  Is this from Max? I'll mark it paid." Yes marks it paid and remembers
  "Max pays as A SMITH" so next time is rule 2. No leaves the share open and
  never asks about that credit again.
- Name agrees but the amount is less: the existing part-payment question.
- `SPLIT_CLAIM_WAIT_HOURS` (24) is now only this: someone tapped "I've paid"
  and no matching credit has appeared after 24 hours, so ask "Has it
  arrived?".
- Keep every run 7 protection: a negative or wrong-direction reply never
  marks paid; a credit is netted once; a repayment is never income; closed
  weeks untouched.
- 147, behind `URGENT_NOTES_ENABLED`: three kinds of message no longer wait
  to ride another message: "Max paid £30 for dinner.", the "is this from
  Max?" question, and an owed reminder (17.3). Inside the 24-hour window they
  go at once as their own message. In quiet hours they go when quiet hours
  end. Outside the window they need an approved template: add `split_paid`,
  `split_check` and `owe_reminder` drafts to `docs/whatsapp-templates.md`,
  and until a template id is set they go first thing the next time the
  window opens. They are never dropped (`SPLIT_NOTE_DAYS` is removed for
  them). At most 3 such messages a person a day; the rest wait a day.
- A yes or no to "is this from Max?" is accepted for 24 hours or until Stash
  sends its next question, whichever is first (this kind only; the general
  30-minute rule does not change).
- Tests: the sure/unsure table rewritten for the new rule, including the run
  7 defect cases (business name, unlisted business, wrong direction, two
  shares the same); the alias memory; urgent sending with fake clocks.

### 17.2 Request pages, pay links, names (Opus)
Files: `src/split/rails.ts`, `src/split/page.ts`, `src/server/splitRoutes.ts`,
`src/brain/splitTurn.ts`, `src/brain/payeeTurn.ts`, `src/copy/split.ts`,
`src/copy/payee.ts`, `src/brain/stop.ts`.
- 139: STOP makes every open request page of that person show the same dead
  page as any dead link. Starting again does not bring them back.
- 141/162: pay links by the person's currency. Pounds: Monzo, PayPal,
  Revolut, Wise. Naira: none; bank transfer only, and a naira user who sends
  a pay link is told "For naira, send me your account details instead."
  Cash App is offered only to a dollar account. Paystack and Flutterwave are
  removed from `PAY_LINK_HOSTS`. An already saved link of a removed kind is
  kept but not shown; the person is asked for bank details next time.
- 143: family words are names for a split: "mum", "mom", "dad", "my
  brother", "my sister", "nan", "grandad", and so on become "Mum", "Dad",
  "Brother"... The split is saved. Bank matching uses the amount and the
  remembered payer name (17.1), so the first payment asks and later ones do
  not.
- 149: the read-back shows the account name and the last four digits ("A
  KHAN, account ending 4821"). The name still never reaches a model, a log
  or an event.
- Tests: dead pages after STOP; rails table per currency; family words
  table; markers prove the account name reaches no sink.

### 17.3 "I owe Jay £20" (Opus) — new, behind `OWE_ENABLED`
Files: new `src/engine/owe.ts`, `src/brain/oweTurn.ts`, `src/copy/owe.ts`;
`src/brain/router.ts`, `src/engine/scheduler.ts`, `src/types.ts`, store.
- "I owe Jay £20", "I need to pay Jay back £20 for dinner": read back, then
  one question: "When does Jay need it? Today, this week, or no rush?"
- Stash then says the best day, from the bank balance, bills still to come
  and the weekly figure (engine figures only, no model):
  - today, if paying leaves this week's money at or above zero: "You can pay
    Jay £20 today and still have £41 for the week."
  - otherwise the first day it fits, usually payday: "Paying today puts you
    £12 over this week. Friday (payday) is better. Remind you then?"
  - "today" always wins when the person says it is urgent; Stash says what
    it does to the week.
- A reminder goes on the chosen day (an urgent note under 17.1).
- "Paid Jay" closes it. A bank payment out to a matching name and amount
  asks "Looks like you paid Jay £20. Mark it done?" It is never marked done
  without a yes.
- "What do I owe" lists them. Cancel and undo as for splits. Limits: 10
  open, the split maximum per item. Paying is counted as money out when the
  bank shows it, once. Stash never pays anyone (rule C).
- Tests: sentence tables; day choice over fixture weeks; never double
  counted; flags off unchanged.

## 9. Phase 18: bank required, small automatic changes, Plaid

### 18.1 The assistant works only with a linked bank (Opus) — behind `BANK_REQUIRED`
Files: `src/brain/linking.ts`, `src/brain/router.ts`, `src/copy/linking.ts`,
`src/features.ts`.
- First, list every way a person can use Stash today with no linked bank
  (typed logging, the split paths marked "no linked bank", screenshots) and
  put the list in the phase report.
- With `BANK_REQUIRED=1`: until a bank is linked, every message gets the
  link step and nothing else works, except STOP, delete, help and paying.
- The grace period, for a bank link that stops working after it was linked
  (the bank asks the person to approve again, which UK banks do about every
  90 days; the person changed their password; the bank or the provider is
  down). From the first failed read:
  - days 1 to 7 (`RELINK_GRACE_DAYS`): Stash keeps answering, from the last
    figures it read plus anything the person types, and says the figures'
    date when it gives one ("as of Tuesday"). One line a day asks them to
    link again, with the link.
  - after day 7: only the re-link step, STOP, delete, help and paying.
  - a successful re-link at any point ends it and catches up on the missed
    days.
  - a failure that is the provider's or the bank's own outage (not the
    person's consent) does not start the clock.
  Where the provider warns before a link expires, Stash asks for the
  re-approval then, so most people never reach the grace period.
  A paying person is told plainly and is never charged for a period they
  could not use (say what the code does about billing; if it does nothing,
  raise it as an owner question, do not build billing changes).
- `SCREENSHOT_ENABLED` code stays, off.
- Tests: every feature's entry sentence is refused before linking; the
  grace period with fake clocks; flag off = today.

### 18.2 Small plan changes without asking (Opus) — behind `PLAN_AUTO_ENABLED`
Files: `src/engine/planSuggest.ts`, `src/brain/planTurn.ts`,
`src/copy/plan.ts`, `src/engine/scheduler.ts`.
- A suggestion is "small" when it only moves money between categories (the
  weekly total does not change) and the amount is at most the larger of 10%
  of the week or £10 / ₦20,000 (`AUTO_MAX_CHANGE`). Anything that changes
  the weekly total, and every rebuild, still asks.
- A small one is applied at the Sunday review and said in it, in one line:
  "I moved £6 a week from Entertainment to Food, to match what you spend.
  Say undo to put it back."
- At most one automatic change a week. "Undo" within 7 days restores the
  plan exactly and stops automatic changes to those categories for 28 days.
  "Stop changing my budget" turns it off for that person for good; "you can
  change my budget" turns it back on.
- Tests: totals never change; undo is exact; the off phrases; flag off =
  every change still asks.

### 18.3 Plaid as the UK bank provider (Opus) — behind `BANK_PROVIDER_GB=plaid`
The owner wants to move UK bank linking to Plaid; TrueLayer is what is used
for testing today and stays the default. Mono stays for Nigeria. This task
adds Plaid beside them. There are no Plaid keys yet, so it is built from
Plaid's published documentation and proven on fixtures only; say so in the
report, as run 7 did for TrueLayer and Mono.
Files: new `src/bank/plaid.ts`; `src/bank/index.ts`, `src/bank/types.ts`,
`src/server/linkRoutes.ts`, `.env.example` (`PLAID_CLIENT_ID`,
`PLAID_SECRET`, `PLAID_ENV`, all empty).
- Read Plaid's current docs first and write down the pages used. Implement
  the existing `BankProvider` interface, nothing wider:
  - start: a link the person opens from the chat (Plaid's hosted Link), for
    the UK, transactions and account details;
  - finish: exchange for an access token, stored in the existing vault;
  - sync: balances and transactions, mapped to the existing `Txn` shape
    (money in and out signs, pending rows, dates in the person's time zone);
  - the account number and sort code for "how to pay me" (11.2), sealed as
    today;
  - the "needs approving again" and "expires soon" signals, mapped to the
    grace period in 18.1;
  - removal on STOP and delete.
- Webhooks, if used, are verified as Plaid documents; an unverified one is
  ignored.
- No new dependency: plain `fetch`.
- Tests: recorded-shape fixtures for each call; a failed or expired link;
  no token or account number in any log; `BANK_PROVIDER_GB` unset is
  byte-identical to today.
- Cut this task first if the night is short.

## 10. Phase 19: paperwork, the live check, the tests

### 19.1 Privacy policy additions, as a draft (Sonnet, reviewed by Opus)
File: new `stash-assistant/docs/privacy-additions.md`. Nothing live is edited.
Plain words, each claim checked against the code by the reviewer:
- Photos: Stash reads the shop, the day, the total and the items from a
  photo and does not keep the photo. The photo is sent to the AI provider
  (OpenAI, through its API) to be read. Write what OpenAI keeps and for how
  long only from OpenAI's own published API data terms, with the link; if it
  is not clear, leave a marked gap for the owner. Do not write "deleted" about a copy Stash does
  not control.
- Search: what is sent to Parallel (the product or item words; never a
  name, a phone number or a bank detail) and that found prices are stored
  without anything about the person.
- Bank details and pay links for splits: stored encrypted, shown on the
  page the person shares, removed by "forget".
- Request pages: what a friend sees, how long a page lives.
- Money owed and remembered payer names.

### 19.2 Live check (orchestrator only)
Uses the Parallel key and the OpenAI key named in rule 2. If either is
refused, skip and say so.
- Re-run `npm run eval:search` in full: 12 finds and 20 grocery items, with
  prices extracted. Report: prices that passed the page check, Clubcard
  prices read out of 10, pages lost to timeouts with the new limits.
- Run the finds twice, with and without the cap sent (127), and keep
  `SEND_CAP_TO_SEARCH` only if it is no worse.
- 125: if fewer than 15 of 20 grocery prices are read, try the items again
  with one more comparison site added and report the difference; do not
  change the default without a clear gain.
- Run 5 items a second time and confirm they are answered from stored
  prices with no Parallel request; then once more with
  `SHARE_SEARCH_PRICES=0` and confirm a request is made and nothing is read
  from the store.
- Cost note for the owner: requests used, model tokens used, and the
  estimated cost of one priced basket with and without stored prices.

### 19.3 Documents (Sonnet)
`PLAN.md` section 15, `REPORT.md`, `.env.example` (every new switch, empty),
`docs/whatsapp-templates.md`, the phase reports, the Run 8 block in
`BUILD-SUMMARY.md`.

### 19.4 Sonnet end-to-end test
As run 7: a Sonnet tester writes `test/run8-e2e.spec.ts` from this brief
only (not from the code), covering every task with all switches on, then all
off. Every failure is a defect to fix and re-test until it passes.

### 19.5 Final review (Fable, at most 3 rounds)
The whole diff from `7ae26dc1`. Must check: every switch off is
byte-identical; rule A on stored prices; nothing personal in the price or
find stores; no account name, bank detail or request link reaches a model or
a log; a share is never marked paid on a business name; `SHARE_SEARCH_PRICES=0`
stops stored prices being read or written; no Plaid token or account number
in any log; no dependency change.

### 19.6 Submit the WhatsApp templates (Codex, with computer use)
The owner asked for this on 12 Nov 2026. It is the only outward step in the
run, and it runs last, after 19.5 has passed.
- What: the three new templates from 17.1 (`split_paid`, `split_check`,
  `owe_reminder`), with the exact words in `docs/whatsapp-templates.md`.
  Nothing else: the older templates in section 4 of that document stay
  unsubmitted unless the owner says otherwise.
- Before handing over: a Sonnet agent checks the three drafts against
  Meta's current template rules and the current Twilio Content docs (the
  document marks these **[check]**) and fixes the wording. Category utility,
  language English (UK), variables numbered with a sample value each, the
  STOP footer the document requires.
- Hand it to Codex: call `orchestrator_capabilities`, then `delegate_task`
  with the Codex provider, telling it to use its computer-use tool on this
  Mac. If T3's delegate is not available, use the `codex:codex-rescue`
  agent. If Codex or computer use is not available, skip this task and
  report it; do not submit by any other route.
- The brief for Codex must say, in these words or stronger:
  - open the console the sender uses (Twilio's Content Template Builder; if
    the account sends through Meta's WhatsApp Manager instead, use that) in
    the browser profile that is already signed in;
  - if a sign-in, a password, a code or a payment page appears, stop and
    report; never type a password or a code;
  - create the three templates with the given names and words, and submit
    each for WhatsApp approval;
  - change nothing else: no edit or delete of an existing template, no
    sender, number, billing or account setting;
  - save a screenshot of each submitted template to
    `stash-assistant/reports/run8-templates/` and report each template's
    name, id and status.
- Afterwards: write the ids into the report and add the setting names to
  `.env.example` with empty values. Approval can take a day or more; do not
  wait for it.

## 11. What needs the owner (also listed in the final report)

Nothing here blocks the run.

1. **151, Parallel.** Sharing is on, against Parallel's terms as we read
   them. The owner is talking to them. Draft the email in the report. If the
   answer is no, set `SHARE_SEARCH_PRICES=0`.
2. **The OpenAI key for real use.** The run uses the benchmark key for the
   live check only. The key the deployed assistant will use is the owner's
   to set on the host.
3. **Privacy policy.** Drafted in 19.1; the owner publishes it.
4. **Plaid.** Sandbox and production keys, and Plaid's approval for UK
   data, are the owner's to get. Until then 18.3 is unproven against the
   real service.
5. **Templates.** Submitted by 19.6; Meta's approval is awaited. The older
   templates in section 4 of `docs/whatsapp-templates.md` are still not
   submitted: say if they should be.
6. **173, large one-off payments.** "Should trigger Solon" is parked: what
   should Stash say, and when?
7. **159, affiliate links.** Left off. A revenue choice, not a technical one.
8. **Billing while a bank link is broken** (from 18.1), if the code does
   nothing about it.

## 12. If the night is short

Cut in this order, first to go first: 18.3, 18.2, 16.2, 17.3, 15.4's
small-format shops.
Never cut 15.0, 17.1, 19.4 or 19.5. If 19.5 has not passed, do not run 19.6.

## 13. Finish

Gates on the last commit from a scratch copy with keys unset: typecheck,
`npx vitest run`, `npm run e2e`, `out/` compared with `ed0e0ec5`. Write
`RUN8-STATE.md`'s RUN END row, confirm ports 4400 and 4401 untouched, and
report to the owner in plain words: what was built, what was not, what was
measured live, what 19.6 submitted (or why it was skipped), and the list in
section 11.
