# Stash Assistant: how it works now

This file describes the local run 8 implementation through `6e78de3b`, plus the validation preparation recorded in `reports/PHASE-19.md`. Final review is deferred until implementation and checks are complete. Nothing in this continuation has been deployed. Feature switches are off unless exactly `1`, including shared searched prices, which (since run 9, task 20.2) need both `SEARCH_ENABLED=1` and `SHARE_SEARCH_PRICES=1`. The database uses schema v3; back up before deploying.
It is the product description, not a build plan. Where a phase report and the code disagree, the code is right and
this file says what the code does. The history (what was built, in what order, what was reviewed) stays in
`reports/PHASE-0.md` to `PHASE-11.md` (and later), `reports/BUILD-SUMMARY.md` and `REPORT.md`.

How to read it. Names in `code font` are files, functions or settings; the value at this commit is in brackets,
for example `OPEN_QUESTION_MS` (30 minutes). "Owner question" means a decision only the owner can make; every one
is listed once in section 14. "Not verified" means the code is written from a provider's documents and has never
met the real provider.

Sections:
1. What Stash is, and the product rules
2. How the figures are made
3. Running in real time
4. The two channels
5. Sign-up, the free week, the first chat, and waitlist holding mode
6. Bank linking and sync
7. Per-country behaviour
8. Understanding people
9. Billing
10. Stopping, and your data
11. Lock-down
12. Running it
13. What is measured
14. What is still open
15. Current features (run 7 and run 8)
16. Run 10: photos with context, Plaid transfers, follow-ups
17. Security run: switches, constants and the order to turn them on

---

## 1. What Stash is, and the product rules

### 1.1 What it is

Stash is an assistant you text instead of an app you open. A person signs up on a web form (the marketing site posts it to
`POST /api/signup`), links their bank (read-only), and then talks to Stash on WhatsApp or iMessage. Stash works out what they can spend this week and
about how much a day, sends a recap every Sunday, warns when a day goes over, and answers short questions
("what can I spend today?", "spent 12 on lunch", "undo"). When it is not sure what a payment is, it asks. It
never moves money without the person's approval at their bank: the bank link only reads, and with `SEND_MONEY_ENABLED=1` (run 10,
owner answer 192) Stash can set a payment up when asked in chat, which the person approves in their own bank's app (section 17).

It is one Node 22 process (Fastify web server, one SQLite file, one timer) in `stash-assistant/`. Nothing in it
imports the app. A model (OpenAI, Claude or Gemini) is optional and only helps with free-text questions; with no
key the rules and the written templates answer everything.

| Folder | What lives there |
|---|---|
| `src/engine/` | The money maths. Pure: no clock, no network. Detects pay, bills and moves; builds the week and the day. |
| `src/brain/` | Understands a text: rules first, a model only when unsure, the number guard, memory, undo, STOP, the free week. |
| `src/scheduler/` | The five daily moments, the one-message-a-day rule, the 60-second ticker, the demo buttons. |
| `src/bank/` | TrueLayer (UK) and Mono (Nigeria), sealed credentials, the daily sync, the demo bank. |
| `src/billing/` | The price per country, Stripe events, who has access, founders and the launch date, the pause of a founder's subscription, the one payment-provider interface. |
| `src/transport/` | Twilio (WhatsApp) and LoopMessage (iMessage) sending, the "texted first" rule, the allow-lists, the 24-hour window and the WhatsApp templates. |
| `src/server/` | Web routes (including the public sign-up), webhooks, who may come in, link and pay pages, locks, health, the founders-list refresh. |
| `src/store/` | SQLite store (the server), JSON store (tests and demo only), backup and migration. |
| `src/copy/` | Every word Stash sends. Figures are passed in, never made here. |
| `src/waitlist/` | Waitlist holding mode: one holding reply per number, one welcome per paid-waitlist buyer, and "delete my data" in that mode (section 5.6). |
| `src/search/`, `src/prices/`, `src/media/`, `src/receipts/`, `src/split/` | Run 7 (section 15): the Parallel search core, the shared price book and the basket price ladder, photos in and the vision read, receipts and bank-app screenshots, the split request page and pay rails. |
| `src/fixtures/`, `web/`, `scripts/` | Four demo people (Sam, Priya, Jay, Alex), the pages, the command-line tools. |
| `docs/whatsapp-templates.md` | The 34 WhatsApp template texts (33 the sender uses outside the 24-hour window, plus the waitlist welcome), none submitted yet; must match `src/transport/templates.ts` (a test compares them). |

### 1.2 The rules

These are the rules the code holds. Each says where.

1. **Ask, don't assume.** Anything Stash is unsure of becomes a question, never a quiet guess. Where a rule reads a bank
   description or a person's sentence, it falls the safe way (each such rule says so in a comment):
   - money out Stash cannot place counts as spending while the question waits, and is put right when it is answered;
   - money in Stash cannot place is held (not income) until it is answered. Both are one function:
     `provisionalTreatment` in `src/engine/uncertain.ts` (out = count, in = hold);
   - a sentence Stash cannot read logs nothing and gets one short line or one question;
   - a remembered answer whose key is too specific costs one more question (safe); too broad, it would apply to another payee (unsafe), so keys lean specific.
2. **The engine makes every figure.** No model call produces or changes a number.
   - A model's guess at what a text means is only used if the amount it names is the amount the person typed (`verifyLlm` in `src/brain/router.ts`).
   - A model's reply goes through the number guard (`src/brain/guard.ts`, section 8.5) and is thrown away if it contains any figure, date, day or meaning the engine did not give.
   - "Can I afford it?" when the item does not fit never reaches a model; the written answer goes out (`handleTopic` in `router.ts`).
3. **One question per message, one open at a time.** A message may hold at most one `?` (`checkMessage` in `src/copy/format.ts`; the guard and `composeProactive` enforce it too). A new question is only sent when none is already waiting. At most one *queued* question a day is added to a message that was going out anyway (`flags.lastQueuedQuestionDay`; `withQuestion` in `scheduler.ts`).
4. **One proactive message a day.** A proactive message is one Stash starts itself. The rule lives in one place (`src/scheduler/proactive.ts`, section 3.7). The exceptions, and only these:
   - the over-budget alert (it does not use up the day; it never goes in quiet hours, it waits until 08:00);
   - the opt-in morning reminder, but only when it carries something important (`CAP_EXEMPT` = only `reminder`, and the part must also be marked important by `reminderImportance`, section 3.7). A reminder with nothing important in it is that day's one message;
   - replies to something the person just texted, the sign-up chat, and the answers to STOP, START, HELP and DELETE (they are conversation, not proactive).
5. **Quiet hours are 21:30 to 08:00 local.** Nothing proactive goes in them (`isQuietHours` in `src/clock.ts`: 21:30 or later, or before 08:00; 08:00 itself is allowed). "Local" is the person's own zone (section 3.6). A reply to a text the person has just sent is not held back, and sign-up messages that were held are released at the moment of the person's first text, even in quiet hours.
6. **Short.** This is held partly by rule and partly by intention:
   - a model reply is rejected if it has more than 3 sentences (`MAX_REPLY_SENTENCES`), more than 600 characters (`MAX_REPLY_CHARS`) or more than one `?`; whole sentences beyond 40 words are cut (`MAX_REPLY_WORDS`);
   - each written message has a length limit: 600 characters, 700 for the Sunday review, 1,000 for the demo welcome (`LIMITS` in `format.ts`);
   - every first-chat message is at most two short sentences and Stash sends at most two messages in a row (held by `test/onboardingTrim.spec.ts`);
   - the product aim is "one or two short sentences", and the model's own instruction says 1 to 2 short sentences under 35 words (`SYSTEM_PROMPT`); the guard allows three (question 7 in section 14).
7. **Kind, plain words.** `BANNED_WORDS` in `format.ts` lists shame and jargon words ("overspent", "failed", "obligation", "shortfall", "provisional" and so on). Tests run the written copy through it, `composeProactive` and `withQuestion` check it when they join messages, and the number guard checks model replies against it. "You went £14 over today", not "you overspent".
8. **An outside price is evidence, never a plan figure** (run 7 rule A; section 15.3 to 15.5). A price Stash shows for an item comes from exactly one of: the person's own receipt, a price the person typed, the shared price book, or a page read in the last 24 hours where that exact amount stands in the page text beside the product (`MAX_COPY_AGE_DAYS` = 1, `priceTextSupports` in `src/search/offers.ts`). A model may pick which product and quote the text; code checks the amount is in that text. Every shown price says where it came from ("about", "(you said)", "your receipt, 3 Nov", "seen 5 Nov"). No outside price changes the week, the day or a logged spend, and the bank's amount is the truth for a total ("about £12.40 of your £15.20", never a total that claims to be the bank's). The find and basket replies are written in code from the checked evidence, so no model writes a price; no price is put in a model's context, and the number guard (8.5) is unchanged (a model reply could repeat a checked price only if it were added to the context's allowed figures with its meaning, and none is).
9. **A price Parallel finds is stored and reused only while sharing is switched on** (rule B, changed by the owner on 12 Nov 2026, question 151; made opt-in in run 9, task 20.2, question 184). A price Parallel finds is stored and reused for other people only when `SEARCH_ENABLED=1` and `SHARE_SEARCH_PRICES=1` (exactly `1`). Parallel's Customer Terms 2(b)(i) forbid this as we read them and Parallel has not agreed, so it is off by default. Anything else (unset, `0`, `true`, `yes`) is run 7's behaviour (a searched price belongs to the person who asked and is not stored for reuse) and stops both reading and writing stored searched prices at once, with no code change. What is stored never includes the person's words, name, phone or user key: only the item key, shop, price, loyalty flag, page address, and the day seen. Tasks 16.1 and 16.2 implement this in schema v3.
10. **Stash never moves or holds money** (run 7 rule C; already true). A "pay link" in section 15.6 is a Stash page that shows how to pay the person: their bank details or their own pay link. Nothing in Stash takes a payment, and Stash never messages the people who owe.

### 1.3 Where the words come from, and what a model sees

All wording is in `src/copy/`. The model's system prompt is one shared text in `src/brain/prompt.ts`, sent unchanged to
OpenAI, Claude and Gemini (`test/llm-selection.spec.ts` holds that). Which model is used: with `LLM_PROVIDERS` unset,
exactly one, the first of OpenAI (`gpt-4o-mini`), Claude (`claude-opus-5-5`, effort low, 15 s limit) or Gemini
(`gemini-2.5-flash`, 8 s limit) that has a key, with no fallback. With `LLM_PROVIDERS` set (for example `openai,gemini`),
every listed provider with a key is tried in that order (`src/brain/llm.ts`).

What leaves for a model provider (task 8.4; `src/brain/prompt.ts`, `src/brain/context.ts`, `src/engine/categoryLibrary.ts`). Goal: less cost and
less personal data, with replies at least as good.
- **Order and size.** The stable text (the rules, or the classify or categorise instructions) goes first and the CONTEXT block last, and inside CONTEXT what
  changes least comes first (name, what Stash remembers, goals, the week) and what changes every message last (today, the figures, the thread), so a
  provider's prompt cache can reuse the longest start (no cache markers are set for Claude). Each call gets only the fields its topic needs (`PromptTopic`,
  `contextForPrompt`, `classifyContextForPrompt`, `THREAD_TURNS`):
  - **open question** (any other question the rules do not answer): the first name only; what Stash remembers (`knownAboutUser`, section 8.4); goal names
    and amounts; this week's figures and bill labels; money in per week; the question waiting (its words and options, never its id); today's figures;
    every figure with its meaning; the allowed days; the last 8 messages (`THREAD_TURNS.open`, the ceiling).
  - **can I afford it** (only when the item fits; one that does not fit never reaches a model): the same without money in, the waiting question and the
    history figures (category averages, usual week, income and bill amounts), and the last 4 messages. "Afford" replies therefore no longer see money in
    or the waiting question.
  - **classify** (the rules were unsure what a text meant): no figures at all: today's date, the waiting question, goal names, what Stash remembers, the
    last 4 messages (2 when the text has an amount in it, which is most likely a spend log).
  - **no call** (`rulesHaveTheAnswer`): the text holds two amounts that disagree and no doing word says which, so the rules already offer both and a model
    could only pick one.
- **Privacy.** Never their phone number, email or full name. In every piece of free text (the thread, the waiting question, bill and goal names, the
  person's own message) emails, phones, account numbers, NUBANs, card numbers and sort codes are masked (`maskAccountLike`: `[email]`, `[phone]`,
  `[number]`; money and dates are kept), and the bank names of people they pay or are paid by are replaced by "someone" (`namesToRedact`; a shop that only
  looks like a name is replaced too, so a reply is then a little less specific). The number guard (section 8.5) still reads the full context, not this
  smaller one.
- **Labelling shops** (`categoriseWithLibrary`): one batched call (up to 40 descriptions), never repeated for wording the person's own rules or the library
  already answer. `mayLabelWithAi` decides what may be sent, and when unsure it is not: nothing with an email, phone, account number, NUBAN, card number or
  sort code; nothing to or from a person, own-account or transfer wording, family words or digits; a person-shaped key only for a provider-proven card
  payment (`AI_PERSON_SHAPED_CARD_EXEMPTION`, on, owner decision 6, question 93), and then as the cleaned key, never the raw bank text;
  a transfer, standing order, bacs or an unproven card payment (Mono's plain debit) only under a company word or a known merchant; a direct debit or a proven
  card payment under a name that is not person-shaped goes. What is not sent stays with the question system and counts as spending (an "unknown shop"
  question), exactly as with no model.
- **Measuring.** `npm run eval:replies` (`scripts/eval-replies.ts`) builds 12 fixed contexts (the four demo people x classify, afford, open), prints the
  CONTEXT size before task 8.4 and now, and with a model key set asks one model once per context (12 calls) and prints each reply and whether the guard passes
  it. No key: no call, exit 0. Tests run the same fixture offline with mocked replies (`test/aiContext.spec.ts`).

**Run 7: what leaves for Parallel, and what a picture sends to a model** (all off unless the flag is `1`; sections 15.2 and 15.3).
- **To Parallel** (`SEARCH_ENABLED=1` and `PARALLEL_API_KEY`): `POST https://api.parallel.ai/v1/search` and `/v1/extract` with the header `x-api-key`. A body is built from a named allow-list (`buildSearchPayload` and `buildExtractPayload` in `src/search/parallel.ts`, and the grocery bodies in `src/search/grocery.ts`): the cleaned item words (`maskForSearch` calls `maskAccountLike`, then `sanitizeShoppingQuery`), must-haves, the condition, a price range only when the person typed one (no cap is ever borrowed from their budget: the app's `budgetSource: 'suggested'` step is left out; a loose "around £50" is enforced on the results and not sent, question 127), the country and currency, the shop name for a grocery lookup, and page addresses to read. Never a name (the person's own first name and their contacts' first names are taken out of the item words first), a phone, a figure from the plan, bank text, or a cap the person did not type. A page is read with a copy no older than a day and no fall-back to an older cached copy.
- **To a model, for search**: the wanted item and shop and the page text Parallel returned, through `LlmClient.structured`. The model picks which product the page is about and quotes the text; code checks the price is in that text.
- **To a model, for a picture** (`MEDIA_ENABLED=1`; `withMediaGate` in `src/brain/llm.ts` removes `vision` from the client when the flag is off): one `vision` request per message, up to 3 pictures as received (JPEG, PNG or WebP; OpenAI gets a `data:` URL in `image_url`, Gemini `inlineData`, Claude a base64 image source), with the reading prompt, the account's currency and today's date. A receipt or a banking screen can show names, card digits and balances, and the model sees whatever is in the picture. Image bytes are held in memory for that one call and are never written to the store, the inbox or outbox, an event or a log. What Stash keeps from a receipt is the shop, the day, the total and the product lines; from a screenshot, the rows it offers (day, amount, a tidy label) until the person says yes.
- **Bank details never reach a model, in any flag state** (`hasBankDetails`, `scrubForModel` in `src/brain/prompt.ts`). A message holding a sort code beside an account number, or a NUBAN (a run of exactly 10 digits, or runs of 6 or more digits adding up to 14 or more; money, ISO dates and phone numbers are not counted), reaches a model as `[bank details]` whole (the account name typed beside the numbers goes with it) or not at all: `dispatch` does not call the classifier for it, `llmOrTemplate` answers it with the written template instead of a model reply, and the "not sure" line replaces a "did you mean". Any other text is sent with its account-like numbers masked (`userTextForModel`). The thread a model sees (`recentTurns`, the last 8 turns) is scrubbed the same way, so a detail the person typed earlier or Stash said back is `[bank details]` there too. A logged spend's label never keeps bank details (`spendLabel`, `src/brain/router.ts`: with details in the message the label is only the spend words after "on", else none; any other label loses runs of 6 or more digits); the amount is untouched and still counted. A doubt counts as details, which costs only a plainer reply.
- **Never to a model**: payee bank details or a pay link (read by rules only, and the person's own message holding them is replaced in the inbox by a placeholder once read), contacts and the payee in `knownAboutUser` (only loyalty schemes, usual shops and household go: `knowledgeLinesForPrompt`, section 8.4), the price book's contributor keys. **A split page link and a payment reference are masked in everything sent to a model**: `maskSplitLinks` (`src/brain/prompt.ts`) turns `<base>/s/<token>` (with or without the scheme and a person's ref) into `[split link]` and `STASH-XXXX` into `[reference]`, before any digit masking, in the message, the thread (so the forward message Stash gave the person is masked there too) and `knownAboutUser`. The token opens a page that shows the person's bank details, so it never leaves.

---

## 2. How the figures are made

All of this is in `src/engine/`, pure and deterministic. A week is Monday to Sunday in the person's own zone.

**What counts as pay (`income.ts`, `cadence.ts`).** Each group of credits gets a rhythm (weekly 6 to 8 days apart,
fortnightly 13 to 15, four-weekly 27 to 29 with a drifting day of month, monthly, quarterly 85 to 97, yearly 350 to
380, termly for student loan) and a confidence from 0 to 1:
`0.35 × regularity + 0.25 × amount stability + 0.2 × min(1, sightings ÷ 4) + 0.2 × recency (+0.1 for a known merchant)`,
capped at 1; payments to or from a person are capped at 0.6 so they always ask (`confidenceScore` in `cadence.ts`).
- Confidence 0.8 or more: counted. Below it: not counted and asked about, except gig and wages pay, which is counted at its low estimate so a gig worker does not get zero.
- Weekly estimate: fixed pay = typical × times a year ÷ 52; variable pay = the 25th-percentile payment, turned into a week the same way; pay with no rhythm and no fixed size (salary, wages, other) = a quiet calendar month, taken from the last 6 full months: the lowest of 3 or 4, the second lowest of 5 or 6, half the lowest of 1 or 2 (`irregularMonthlyPlan`); it is not counted until answered if there are fewer than 3 full months or its credits do not say they are pay. Gig pay uses 0.9 × the median of the last 12 weekly totals.
- Pay due on a rule (last Friday, last working day, the 1st moved early) is read as monthly (`monthlyAnchorFor`). One pay seen once is kept and asked about, never assumed to repeat.

**What counts as a bill (`recurring.ts`).** Direct debits, standing orders, payments to a person and card payments at a known bill, subscription, rent, debt or savings merchant. Everyday card spending never becomes a bill, however regular. A bill-like item below 0.8 confidence is asked about but still set aside; a stopped one (no payment for more than 1.5 intervals, at least interval plus 5 days) is not counted and gets a question. A month written in the reference ("RENT MAR") is not part of the bill's name, so six months of rent are one bill (`MONTH_WORD_RULE` in `normalise.ts`).

**The week (`budget.ts`).**
```
income      = sum of the weekly estimates of counted pay
set aside   = sum of the weekly equivalents of counted bills
goals       = sum of the weekly amounts of active goals
buffer      = round(5% of income)
budget      = max(0, floor to a whole £ (or ₦) of income - set aside - goals - buffer)
shortfall   = set aside + goals > income  (budget is then 0)
```
A person who joins part-way through the week gets `budget × days left ÷ 7` (`prorated`). `tight` means the budget is under 60% of their usual spending week. At sign-up a shortfall week is said plainly ("I've set your week at £0 for now") and Stash asks once "Is there money I'm missing?" (`shortfallQuestion`).

**The day (`day.ts`).** `allowance today = floor((available - spent before today) ÷ days left including today)`; the day is over when spent today is more than that; the week is over when all spending is more than `available`; `tomorrow` = what each remaining day gets. Spending is net of refunds, day by day, and never below zero. Bill payments are not spending. Cash a person logs by text counts.

**Questions (`questions.ts`).** Eleven kinds: money in or out with a person (`p2p_in`, `p2p_out`), a recurring amount that changed by more than 15%, a credit that may be a refund (merchant paid in the last 60 days), pay that changes a lot (`variable_income`), only two sightings of a cycle, an expected payment that did not come, likely duplicate subscriptions, an unknown merchant above 5% of spending, a one-off above 25% of monthly pay in the last 90 days, and a transfer out Stash cannot place (`own_or_spend`). They are ranked by how far the answer could move the week. An answer is stored as a rule ("credits from J SMITH = paying me back") so the same thing is never asked twice. A question asked and unanswered for more than 24 hours is marked skipped the next time Stash is about to ask a new one (`releaseStaleQuestion`) and is never asked again.

**Goals (`goals.ts`).** Weekly amount = `ceil((target - saved) ÷ weeks to the date)`; with no date, the larger of the minimum (`goal_min_weekly`: £1, ₦2,000) and 10% of the budget. Stash says if it would take the budget under half the usual week. Each Sunday review adds that week's goal amount to the goal.

**The Sunday review (`week.ts`, `copy.weeklyReview`).** Spent against the week, the streak, the biggest category against usual, next week's figure, what is due, and at most one prompt (a leftover offer, or a queued question). At most 700 characters.

**Categories.** Ten: Food, Transport, Housing, Bills, Shopping, Entertainment, Health, Subscriptions, Savings, Other (`CATEGORIES`). Section 8.6 says how a shop is labelled.

---

## 3. Running in real time

### 3.1 Two clocks

`CLOCK_MODE` unset or `virtual` (the default) is the simulator clock: it moves only when the control panel or a test moves it, and **a server on it sends nothing on its own**. Exactly `real` is wall time, and then the ticker runs. Any other value counts as virtual and logs one warning (`clockModeFrom` in `src/clock.ts`). On the real clock the panel's "set clock" and "advance" calls are refused with a 400 (`createRealClock`). A live server must set `CLOCK_MODE=real`; a live server (no `SIMULATOR=1`) on the virtual clock logs one warning at start (`liveClockWarning`), and `/api/health` shows the clock as `real` or `virtual`.

### 3.2 The ticker

`src/scheduler/ticker.ts`. When the server starts it runs one tick at once, then one every `TICK_INTERVAL_MS` (60 seconds). Ticks never overlap: a tick still running makes the next one skip itself. Stopping the server waits for a tick in flight. One person failing in a tick never stops the others (`tickAll`). A tick is also where a founder's live subscription is paused at Stripe when that is due (section 9.8): asked once per subscription, so every other tick makes no Stripe call.

### 3.3 The five moments in a person's day

`src/scheduler/slots.ts`, each in the person's own zone:

| Time | What happens |
|---|---|
| 08:00 | An over-budget alert held overnight goes out (unless daily reminders are on, then 08:30 carries it). Anything still owed from yesterday goes now, unless it will ride on a promised message later today. A held alert is kept with its own figures until a send really goes, tried each morning for `HELD_OVER_DAYS` (2) days after the day it was about, then dropped with a log line. |
| 08:30 | The opt-in daily reminder (`daily on` / `daily off`), with bills due today or tomorrow. It is that day's one message unless it carries something important, and then its first sentence says why (section 3.7). |
| 13:00 | The bank feed: a linked bank is read (`syncBank`); a demo person's day of made-up transactions lands. |
| 18:00 | The evening message (`EVENING`): whatever is due, as one message. Sunday: the weekly review. Also the free-week messages, a plan promised for tomorrow, a subscription reminder, bill heads-ups. |
| 20:30 | The end-of-day rebalance (not on Sunday), sent only if the person went over today or has daily reminders on, plus anything still owed. |

A paused person is sent nothing proactive (their bank feed still lands, silently). Someone who is still linking their bank, or whose free week ended unpaid, is sent only the free-week and billing notes that are due; no reviews, reminders or alerts.

### 3.4 Slot keys: never twice

Before a slot does anything, the tick saves a key `userId|kind|local date` in `flags.slotsFired` (the newest `KEEP_KEYS` = 60 are kept). The save is committed first, then the message is sent. So a restart or a second tick never repeats a slot. The cost: a crash between the save and the send loses that one message. The key and the queued message are not one database transaction; the order is the guarantee (`test/sqliteStore.spec.ts` proves it across a restart).

### 3.5 No backlog after downtime

- A message slot may still go up to `SLOT_GRACE_MINUTES` (45) after its time, never inside quiet hours. Past that it is dropped for good, not replayed (`missedSlotAction`). So the 20:30 message can go until 21:15, clear of quiet hours.
- The 13:00 bank feed is data, not a message: it lands whenever it is first seen on its own day.
- The first time a person is seen by a tick (a stored user from before the ticker, or a new one) every slot already past today is dropped, so the first start sends no flood; today's bank feed still lands, silently (`firstSight` in `tickUser`).
- After downtime, a demo person's missed feed days land silently (`catchUpFeeds`); a real bank catches up at its next sync, which reads everything since the last good day.
- At most one message slot sends per tick; once one has, the rest due that tick are dropped.
- Promises are not dropped with a stale slot. If a message slot was skipped and nothing went out this tick, what is still owed (a free-week or billing notice, the review, an event text, a subscription reminder, a held pay-landed text, the re-link text) goes as one message, built by the same rule as any other (3.7), at the first tick outside quiet hours (`runCatchUp`).

### 3.6 Time zone per person

`timeZoneFor` in `src/bank/countries.ts` decides, strongest first: the country they bank in, their currency, their phone prefix (+44 or +234), a zone already stored, else `Europe/London`. There are two zones: `Europe/London` and `Africa/Lagos`. It drives every slot, quiet hours, "today", the day words in replies, and the end of the free week. The zone is worked out again whenever the person is loaded, so a zone chosen by hand would be overwritten (question 3). Clock changes are handled by `Intl`, not by adding hours (`localAt` in `clock.ts`); the control panel's own header clock shows London time only.

### 3.7 The daily rule in detail (`src/scheduler/proactive.ts`)

Everything due on a day is handed to `composeProactive`, which makes the day's one message:
- The first part due in `PART_ORDER` leads: `reminder, review, eod, trial, event, sub_reminder, heads_up, income`. Two more rank after those: `relink` and `billing`.
- The others ride as extra lines, in that order, unless they would push past the length limit of the leading kind, add a second question, or trip the banned-word check.
- **Promised parts are never dropped for room**: `PROMISED` = review, trial (free-week notice or pay link), event (a plan the person told Stash about), `sub_reminder`. The lead is shortened to make room if it can be. A promised part that still does not fit stays owed and goes at the next allowed time. A late Sunday review is worded "Last week / This week" and is kept for two days; a held pay-landed text for two days.
- A text that is not promised (a pay-landed note at 13:00, a morning text for an owed event) waits when a promised message is due later that day, so it cannot use up the day first (`promisedLater` in `src/brain/promised.ts`).
- `proactiveAllowed`: not in quiet hours, and no proactive message already sent that local day. Sending sets `flags.lastProactiveDay`. Only an important opt-in reminder skips the day check (`capExempt`), and a plain reminder never gets a second message of its own.
- The over-budget alert is sent straight away by `afterNewTxns` (`src/brain/events.ts`): once a day, and again only if the whole week flips to over; after "you've gone past this week" there is no more until Sunday. In quiet hours it is held to 08:00 (`flags.heldOverAlert`). A cash log gets no separate alert; its own reply says it. Outside the WhatsApp window it goes as a `stash_over_*` template, but not when a promised message is due later that day (the alert would take the day's one template: it waits for 08:00). An alert that certainly did not go (no window and no template, no SID, today's template used, a provider's no) is NOT marked told: it stays held with its own figures (`flags.heldOverInfo`) and is tried each morning for two days (`HELD_OVER_DAYS`), naming the day once it is 2 or more days old (`stash_over_on_day`; inside the window the same words go as free text); a timeout counts as told, so it never goes twice.
- A pay-landed note ("your Deliveroo pay came in £X lower than I planned on") goes only for pay that is not fixed and differs by more than 20% from what Stash planned on (`INCOME_DIFFERENCE`). When the day's one message has already gone (a plain morning reminder uses it at 08:30), a promised message is due later, or the send certainly did not go, the note is held, never dropped (`flags.heldPay`, up to 3): it rides on the next allowed message or on the next morning's reminder, for two days at most, and is removed only when it is really sent. Outside the window it goes as `stash_pay_landed`. A bill heads-up goes two days ahead for a counted bill that is at least 25% of the week's budget (`HEADS_UP_SHARE`), at most 3 in a message (`MAX_HEADS_UPS`).
- A message that certainly did not go does NOT use up the day (task 8.1): the sender refused it (a number that has not texted first, one that has stopped), did not try (WhatsApp outside the 24-hour window with no template, no approved template id, today's template already gone), or the provider answered no (a 4xx). The day is claimed before the send and given back (`claimDayAndSend`), so the next allowed message that day can still go. The parts it carried stay marked as told (their `done` runs before the send): a refused part is dropped, never sent later, so it cannot go twice. A timeout or no answer still uses the day (it may have gone), and a send the provider accepts and then fails is not retried (section 4.5). The `review_sent` count ignores all of these.
- WhatsApp outside the 24-hour window (section 4.1): the day's message is one approved template, the lead part's only (`templateLead`: the first part in `PART_ORDER` that has one); the other parts stay owed or wait. With no part that has a template, today's template already gone, or no SID for the lead's, nothing goes, every part stays owed and the day is not used. The opt-in morning text does not take the template when a promised message is due later that day. The weekly review goes as `stash_weekly_recap` (the headline and next week's amount); its full text (the category, bills, goals and the leftover offer) is kept (`flags.heldReview`) and goes as free text at the next allowed time inside the window, after the person replies, never as a second template. The template day (`flags.lastTemplateDay`) is claimed before Twilio is asked and given back only on a provider's no (a 4xx); a timeout or no answer keeps it, so a timed-out template send uses the day.
- **The morning reminder** (task 8.5, owner decision 9, assumption E). `reminderImportance` (`proactive.ts`) is the one function that says whether today's reminder is important, and why. Checked in this order, the first that applies is the reason:
  1. a counted bill goes out today or tomorrow (the soonest, then the biggest);
  2. the week is already over (nothing or less is left of it);
  3. the week is about to be over: what is left is more than nothing and at most `WEEK_NEARLY_GONE_SHARE` (0.1, a share so it reads the same in £ and ₦) of the week's amount;
  4. pay landed yesterday or today from a payer Stash has not counted;
  5. the free period (a free week, or a founder's months) ends today or tomorrow, unpaid and with a price;
  6. a plan they told Stash about is today and its promised text is still owed.
  Anything else, or a missing or odd fact, is not important (a week whose amount is nothing is never "over"). An important reminder skips the day's cap, so it can be a second message, and says why in its first sentence (`reminderWhy`, `copy/messages.ts`). A reminder that is not important is that day's one message: it uses up the day, and when the day is already used it does not go; what it would have carried (an owed plan or subscription line, a held pay-landed text, the re-link text) then goes as it would for someone without reminders, and a held over-alert goes on its own. A promised part (the review, a free-period notice or link, a plan text, a subscription reminder) is never blocked by a plain reminder: it may still go later that day as the day's second message, once (`promisedAfterPlainReminder`, `flags.plainReminderDay`), never in quiet hours. So on predictable days (Sundays, free-period steps) a plain reminder and a promised message can be two messages; that is looser than assumption E (question 95). Outside the window an important reminder is `stash_daily_morning_why`; with no approved SID for it nothing goes (question 97).

---

## 4. The two channels

### 4.1 WhatsApp (Twilio)

- Plain REST, no SDK (`src/transport/twilio.ts`). Needs `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`. A number is only ever texted if `ALLOWED_WHATSAPP_NUMBERS` admits it: a list of numbers, or the single entry `*` for everyone who has signed up (section 4.6).
- Inbound: `POST /webhooks/twilio`. Each step refuses by changing nothing, in this order (`src/server/routes.ts`): the signature (`X-Twilio-Signature`, HMAC-SHA1 over `PUBLIC_BASE_URL` + path + the sorted form fields, constant-time; a bad or missing one, or no `PUBLIC_BASE_URL` on a live server, is a 403); the door (`admitInbound`, section 4.6: a number not let in is ignored with an empty 200, or gets at most one short line a day; with `WAITLIST_MODE=1` every number goes to the holding path, section 5.6); an empty body; the replay check (`MessageSid`); the per-sender limit (`INBOUND_PER_SENDER` = 30 a minute, extra texts dropped with no reply); then the brain (or the holding path). The webhook waits at most 10 seconds (`webhookWaitMs`) for the brain, then answers an empty reply; Stash's own replies go out through the REST API, not the webhook answer.
- WhatsApp only lets a business send free text within 24 hours of the person's last message (`flags.lastInboundAt`; `windowOpen` in `src/transport/templates.ts`: no time, an odd time, or exactly 24 hours counts as closed). Inside it Stash sends free text. Outside it only an approved template goes (Twilio Content API, `ContentSid` + `ContentVariables`, the SID from `WA_TEMPLATE_<NAME>_<LANG>`; `en_GB`, or `en` for `+234` numbers), at most `MAX_TEMPLATES_A_DAY` (1) a day, and only for the kinds `KIND_RULES` allows; variables are engine figures only. Otherwise nothing is sent and the message is recorded as `no_window`, `no_template` or `template_cap`. `docs/whatsapp-templates.md` holds the texts and must match the code (a test compares them). None is submitted yet, so until the SIDs are set nothing goes outside the window.
- What goes outside the window is one table, `KIND_RULES` (`src/transport/templates.ts`): every `OutboundKind` is either a template (the kinds the scheduler or a webhook starts: the weekly recap, the morning figure, the over alerts, the evening rebalance, bill heads-ups, pay landed, subscription and plan texts, the free-week, founder and billing notes, the re-link texts, the "linked again" text) or "only inside the window" (everything that answers a text or is part of the linking chat: welcome, questions, answers, goals, the sign-up link, digest, budget, STOP/START/HELP/DELETE answers, paused notices). A test fails when a kind has no entry. Each template is built from engine figures only (amounts, days, counts, their name as stored, a label the engine read from the bank, a token); a plan's own label never goes in because it can come from a model. A variable that is empty, has a new line, a tab or four spaces, or is over `MAX_VAR_CHARS` (120) makes the whole template null, and the message then waits for the window. Twilio gets `ContentSid` and `ContentVariables` and no `Body` (`sendWhatsAppTemplate`); a URL button's token is the variable after the body's.
- Defaults the owner has not confirmed, each one named constant in `templates.ts` (questions 75 to 79): at most one template a day carrying the lead part only (`MAX_TEMPLATES_A_DAY`, `OUTSIDE_WINDOW_CARRIES`); a template whose button opens the pay page is submitted as MARKETING and the rest as UTILITY (`PAY_LINK_CATEGORY`; seven templates at this commit); an `en_GB` set and an `en` set for Nigerian numbers (`TEMPLATE_LANGUAGES`, `EN_PREFIXES`).
- With no SID for the lead's template, the message is recorded as `no_template` at each slot that tries it (an accepted limit) and everything it carried stays owed.

### 4.2 iMessage (LoopMessage)

- Plain REST (`src/transport/loopmessage.ts`). Needs `LOOPMESSAGE_API_KEY`; numbers in `ALLOWED_IMESSAGE_NUMBERS`.
- Inbound: `POST /webhooks/loopmessage`. The `Authorization` header must equal `LOOPMESSAGE_WEBHOOK_SECRET` (constant-time; with no secret set every request is a 403). **That scheme is not verified against LoopMessage's current documents.** Only one-to-one texts from a phone number (and voice notes LoopMessage has already turned into text) count; groups, reactions and email addresses are ignored with a 200. Replays are dropped by `webhook_id` and by the text's `message_id`. A `message_failed` event marks that message undelivered.
- Replies to someone who texted in the last 24 hours go at once. Messages to someone quieter are queued and spaced `IMESSAGE_COLD_GAP_MS` (2 minutes) apart, so the scheduler never waits on them.
- iMessage cannot be texted first, so Stash holds its first messages (next section).

### 4.3 Which app a person is on

`flags.channel` is the app they last texted on (set by every real inbound text in `recordInbound`); it starts as the one chosen on the sign-up form, WhatsApp if none. Stash answers on that app. Every message is also mirrored into the simulator thread.

### 4.4 Trusted only after the person texts first

Anyone can type anyone's number into a form, so a sign-up never lets Stash text that number. A number is trusted on an app only once it has sent an inbound text on that app (`hasTextedFirst`, `src/transport/trust.ts`).
- Until then, the sign-up messages (`welcome`, `question`, `intro`, `link`: `SIGN_UP_KINDS`) are **held**. Every other kind is recorded as `unverified` and never sent.
- The first text ("Hi Stash") releases the held messages, once, in order (`flushHeld`). They are claimed (`sending`) before the first await, and a person's inbound texts are handled one at a time in order (`src/server/inbound.ts`), so two first texts at once cannot send the welcome twice. If this process stops after the claim and before the send, that message is lost rather than repeated.
- A held bank-link text whose link has gone stale (24 hours) gets a new link when it is released.
- STOP, "delete my data", and anything from a stopped person never release held messages; STOP drops them.
- The sign-up page tells the person: `Text Stash "Hi Stash" first: I can only reply once you have messaged me.` (`TEXT_FIRST_LINE`).

### 4.5 Sending safely

- Every send passes one last gate right before the provider is asked (`blocked` in `src/transport/index.ts`): a person who has since texted STOP, or was deleted, gets nothing; only the `optout` kind passes a stopped number.
- Each Twilio or LoopMessage call is given up after `SEND_TIMEOUT_MS` (10 seconds); a timed-out send is recorded as failed and not re-sent, with one exception since 20 Nov 2026: a timed-out iMessage goes once more when LoopMessage's own reports (which echo the tag each send carries) are proven to arrive on this server and none came for it within 20 seconds, so LoopMessage never got it (`transport/loopConfirm.ts`; unsure means not re-sent). A provider's answer of no (an HTTP 4xx, or LoopMessage's `success: false`) is marked `refused` (`SendResult.refused`): the message certainly did not go, so the scheduler leaves the day free. A 5xx, a timeout or no answer is not `refused` (it may have gone), so the day stays used.
- Duplicate inbound texts are dropped by the provider's message id. Ids are kept in the store for `SEEN_ID_TTL_MS` (7 days) and `MAX_SEEN_IDS` (5,000), recorded before the work is done, only after the signature has passed. A restart does not forget them.

### 4.6 Who may come in: the allow-lists and the admission rule

`ALLOWED_WHATSAPP_NUMBERS` and `ALLOWED_IMESSAGE_NUMBERS` are comma lists of E.164 numbers, or the single entry `*` (alone or among numbers; `**`, `all` or an empty value is not `*`, and unset means nobody, as before). Task 8.2 chose the `*` entry rather than a separate `ALLOW_ALL_NUMBERS` setting. A number written in the list by hand is always admitted and skips the beta gate (the owner's own pick). With `*`, anyone who has an account may text and be texted: from `LAUNCH_DATE` on, anyone; while the beta is on (`betaOpen`), only a founder (section 9.8, matched by phone). Nothing else about sending changes: an account must exist, the number must have texted first, and STOP, quiet hours and the daily rule all apply.

One function, `allowListAdmits` (`src/transport/trust.ts`), decides both directions, so a number inbound would not let in is never texted proactively either (only the `optout` kind goes to such a number). The door for a text from a whole E.164 number (`admitInbound`, `src/server/inbound.ts`):
- `WAITLIST_MODE=1`: the holding path for everyone (section 5.6).
- Listed by hand: the brain. List without `*`: ignored (empty 200), exactly as before.
- With `*` and an account that is admitted: the brain. An account that is not admitted (in the beta, a non-founder) is ignored if it has stopped, else gets the waitlist line; STOP, START after a STOP and "delete my data" with its DELETE still reach the brain, so opting out is never swallowed.
- With `*` and no account: a founder (or anyone after launch) gets the sign-up line, anyone else the waitlist line. No account is created either way.

The two lines (`signUpFirst`, `waitlistFirst`, `src/copy/replies.ts`) go straight to the provider, because there is no account to send through, and nothing is recorded about the number. At most one a day per number (`DOOR_LINE_PER_PHONE`) and 500 a day in all (`DOOR_LINES_PER_DAY`), counted in memory (reset on restart; an accepted limit). None goes when the text is STOP or "delete my data", when the app is not set up, or when the address is missing: the sign-up line needs `SIGNUP_PAGE_URL`; the waitlist line needs `WAITLIST_PAGE_URL`, else `PUBLIC_BASE_URL` + `/waitlist`. A beta text from a founder who has not signed up gets the sign-up line, not an account.

---

## 5. Sign-up, the free week, the first chat, and waitlist holding mode

### 5.1 Where sign-up comes in

There are two ways to create a person.

**The public sign-up, `POST /api/signup`** (task 8.2). It is registered on every server, with or without `SIMULATOR=1`, and needs no admin secret; the marketing site's form posts to it (this folder has no page for it). Body: `name`, `phone`, `email` (required here), `app` (`whatsapp` or `imessage`), `country` (`GB` or `NG`) and `consent` (must be `true`); any other key (a user id, a persona) is dropped. A name is tidied and at most 40 letters. A phone written nationally ("07700 900123", "0803 123 4567") takes the chosen country's code; one written with `+` or `00` is kept; anything that is not then a whole international number is refused. The form's country only normalises the number (question 89). Limits: the body is capped at `SIGNUP_BODY_LIMIT` (4 KB), 10 an hour per address and 3 an hour per phone number (`SIGNUP_PER_IP`, `SIGNUP_PER_PHONE`), and an origin check for browsers: a request with no `Origin` header passes, a browser page must come from `SIGNUP_ALLOWED_ORIGINS` (a comma list, e.g. `https://stashai.co.uk`) or `PUBLIC_BASE_URL`'s own origin, else 403; `*` is not accepted as an origin.
- It creates a **pending** account, through the bank-in-chat flow (5.2), only when the app's allow-list lets the number in: written in the list by hand, or `*` and either launch has begun or the number is a founder (section 4.6; in the beta a founder is matched by this phone, not by email, 9.8). Nobody else gets an account, and nothing is sent: the text-first rule stays.
- The answer is the same for everyone who gets past the checks that read only the request: `{ ok: true, textFirst: <TEXT_FIRST_LINE>, chat: <a link that opens a chat with Stash's number on that app, or null if the app is not set up> }`, plus, while the beta is on, one fixed note (`betaSignupNote`: Stash is open to early-access members until launch; text from the number you joined with; the waitlist address). It never returns a user id or a token, and never says whether the number has an account or whether the number or email is on the waitlist. The account is made after the answer has gone, so how long the answer takes says nothing either. A founder simply finds that Stash answers when they text from their own phone.
- Safe direction: when unsure, create nothing and send nothing. With the allow-list unset the form still answers the same and makes nothing.
- **In waitlist holding mode** (`WAITLIST_MODE=1`, section 5.6; owner decision of 11 Nov 2026) the form makes no account and sends nothing, for anyone: a founder, a number written in the list by hand, a number that already has an account, before or after `LAUNCH_DATE`. Onboarding is never called and nothing is looked up or written about the number or the email. The answer keeps its shape, `{ ok: true, textFirst, chat, beta }`, and `beta` (the field the beta note uses, so the sign-up page shows it with no change) carries one fixed note (`waitlistSignupNote`, `src/copy/waitlist.ts`): "Stash isn't open yet. If you're on the waitlist, we'll message you as soon as it opens.", plus "Not on it yet? Join the waitlist: <address>" when a waitlist address is set. The form checks, the origin check, the body cap and both rate limits still apply. With `WAITLIST_MODE` off nothing changes.

**The admin sign-up, `POST /api/onboard`** (page `/`, `web/onboard.js`), unchanged: it exists only with `SIMULATOR=1`, behind `ADMIN_SECRET`. It needs a name (up to 40 characters), a phone number with country code (`+` then 8 to 15 digits), an email (required for the real-bank flow, optional for demo banks), a ticked consent box, the app, and a bank: `bank` (`BANK_IN_CHAT`) for the real flow, or the id of one of the four demo people. Same per-address and per-phone limits.

A number that already has an account is never replaced, reset or re-welcomed, and no second free week starts (anyone can type anyone's number). If that number has texted Stash, they get one line, "You're already set up. Just text me anytime." (`alreadySetUp`), not in their quiet hours, not while paused, not twice in 24 hours; nothing else changes. If it has never texted, the consent time and the chosen app are updated and nothing is sent; and if the new sign-up gives a different name or email, both are cleared (`CLEAR_DISPUTED_SIGN_UP`, on; question 87): either person could be the number's owner, so neither is believed. That is done only on an account with nothing at stake (no payment, no subscription, no linked bank); anyone else keeps the stored name and email, because receipts, the CANCEL portal and the bank link rely on them. A cleared account's held welcome greets "Hey there" and no email goes to Stripe or the bank provider. A squatter's name stays if the real owner never signs up themselves (an accepted limit).

User ids are `u_` plus 128 random bits (`newUserId`); phone lookups go through `store.findByPhone`. Accounts from before that keep their old phone-built ids (credentials are sealed to the id).

### 5.2 The real-bank flow, in order

At most two messages from Stash in a row; each at most two short sentences (lists and links are not counted).
1. `intro` (owner, 21 Nov 2026): "Hey Sam 👋 Thank you for joining Stash, I'm so glad you're here." then "Here's what I can do when you text me:" and a list of what this person can use (`introFeatures`, `src/copy/linking.ts`): send money by text (UK bank, `SEND_MONEY_ENABLED`), manage money and schedule payments (`SEND_LATER_ENABLED`), weekly budgets with daily insights and a Sunday recap, goals, and a payment link or request (`REQUESTS_ENABLED`); then "You get 7 days free, no card needed." A founder (a paid-waitlist buyer, 9.8) is free for months, not 7 days, so their second sentence is their own (`introFounderLine`, owner decision of 11 Nov 2026): in the beta "You have early access, so Stash is free until three months after launch, no card needed." (no end date is named); once `LAUNCH_DATE` is set "You have early access, so Stash is free until 15 April 2027, no card needed." (their last free day). A founder whose own free week ends on or after that day gets the normal line, because 7 days is then what they really have (`founderIntro`, `src/billing/founders.ts`). Then `link`: the bank link and, if the phone number guessed the country, a one-tap way to switch. With an unknown prefix Stash asks "Which country do you bank in? 1 The UK 2 Nigeria".
2. The person taps the link, logs in at their bank (the link page is `/link/<token>`; the token lives `LINK_TTL_MS` = 24 hours, and any text after that gets a fresh link).
3. `bank_linked` ("✅ Monzo approved the link, and I can see 2 accounts. Reading your last few months now…"), then (owner, 21 Nov 2026, `REQUESTS_ENABLED=1` only) the payment profile: when the bank gave the account's own number (Plaid Auth, TrueLayer, Mono) "Let's set up your payment profile, so people can pay you from your link. Shall I use your Monzo account ending 4821, in the name Sam Rivers?" (the name only when the sign-up name is a full name; one yes saves it), otherwise the sort code, account number and name are asked for, or "skip" (`signupPayeeAsk`, `src/brain/payeeTurn.ts`; test/signupWelcome.spec.ts). Then `digest` (the last 30 days: what went out and the top categories, what came in, subscriptions) ending "Is there something you're saving for?".
4. A goal starts the goal flow; "skip" goes straight on. Then `budget`: "you can spend about £230 this week, roughly £32 a day", what is already set aside, and any goal. If a goal was started and then called off, the same message says "No goal for now".
5. `subscriptions` with their next dates, asking "Want a reminder the day before each one? Reply yes or no." (`flags.subReminders`; "reminders on/off" any time).
6. The first question, if there is one. At most `FIRST_QUESTIONS` / `ONBOARDING_QUESTIONS` (3) are asked in the first chat, one per message, each after the last is answered. If the week is set to nothing because bills and goals come to more than the money Stash can see, the first question is the shortfall question instead.

The demo-bank flow (simulator only) sends `welcome` instead of steps 1 to 5: two sentences, "you've got £230 to spend this week, about £32 a day" plus one line (money not counted yet, or the week is tight, or "text me anytime"), then the first question or the shortfall question. The income, bills and goal detail moved into the "how did you work that out" reply (`copy.explain`).

### 5.3 The free week

`TRIAL_DAYS` = 7 (`src/copy/linking.ts`). `trialEndsAt` is the sign-up instant plus 7 × 24 hours; the days that follow are counted as local dates (`trialPhase` in `src/brain/trial.ts`). Only real-bank sign-ups have one; demo people never see any of this. There is no card at sign-up; payment starts when the person pays on the pay page (section 9).

| When (local) | Message |
|---|---|
| The first Sunday after sign-up day and before the last day | The pay link, riding on that Sunday's review (so it is part of that day's one message). Only if the person has texted first on their app. |
| Day 6, 18:00 | "Your free week ends tomorrow" (says "use the link I sent on Sunday" if it went). If the link rides on day 6 (a Sunday), it is also the notice. |
| Day 7 (last day), 18:00 | The pay link, if it has not gone yet. |
| Day 8, 18:00 | "Did the payment go through OK?" with the link; or, if no link ever went (downtime), the link itself ("link late"). |
| From day 9, unpaid | Updates stop (`updatesStopped`). Any text gets the pay link ("Your free week has ended, so I've stopped your updates"); `HELP` gets support. STOP, START, delete and CANCEL still work first. |

Only the 18:00 messages above are the free week's own; they go through the daily rule like everything else. A person who has ever paid never gets them (`everPaid`). The day-6 notice is not re-sent if it cannot go at all that day; the last-day link still goes.

No country is unpriced by default any more (Nigeria is ₦6,000, section 7). A country with no price at all (none exists; the path is kept for one added before its price is decided) has a free week that never ends: one "price coming soon" line on day 6, no link, updates carry on. When a price is later set for someone whose trial end has passed, or for someone the old rules had marked unpriced (a Nigerian before ₦6,000), the end restarts (today, or tomorrow after 21:30) so a pay link always goes before access ends (`settleTrialPrice`).

**Founders have no free week.** A paid-waitlist buyer, or anyone who paid before subscriptions were tracked, is on the founder clock instead (section 9.8): free through the beta and for three calendar months after `LAUNCH_DATE`, then the same steps in founder words (never "free week"), never earlier than their last free day.

### 5.4 The merged pay question

Two or more pay streams that change a lot used to be one question each. In the chat they are one: "Your pay from Deliveroo and Uber changes a lot, so I'll plan on £180 a week for Deliveroo and £140 for Uber (your quieter weeks). OK?" "Yes" settles each at its own figure; "No, ask me one by one" brings the single questions back. A typed amount does not split a total; it goes one by one. Skipping the merged question skips every pay in it; they stay counted at their quieter-week figures (`mergeVariableIncome` in `src/engine/questions.ts`, switched on only from `src/brain/context.ts`).

### 5.5 Names

A name is kept as typed with spaces tidied. Only a name typed all in lower case gets capitals: "mary-jane smith" becomes "Mary-Jane Smith"; "McDonald", "DJ" and "AMMAD" are left alone (`displayName` in `src/copy/format.ts`, applied once at sign-up).

### 5.6 Waitlist holding mode (task 8.9)

For the time the system is live but the beta is not open. Owner decision, which supersedes the text-first rule for one message only: every paid-waitlist buyer gets ONE welcome from Stash, and anyone who texts Stash gets ONE holding reply, ever, then nothing. It keeps people informed at almost no cost: no model, no account, no further replies. The words are in `src/copy/waitlist.ts` (`WAITLIST_WELCOME`, `WAITLIST_HOLDING`; the owner may edit them; the WhatsApp template body is the welcome word for word, so changing one means changing the other and submitting the template again).

**The switch.** `WAITLIST_MODE=1` (anything else, unset included, is off and nothing changes). On, `admitInbound` gives every whole E.164 number the door `holding`, whatever the allow-lists or the beta gate say, and the webhook hands the text to `src/waitlist/holding.ts` and answers 200 at once. Never the brain: no model call, no onboarding, no account, no category labelling, no flush of held sign-up messages. The public sign-up makes no account in this mode either (section 5.1): it answers with one fixed note and creates nothing.

**The holding reply.** The first text from a number gets `WAITLIST_HOLDING` as free text on the same app (it answers a text that has just arrived, so the WhatsApp window is open and the iMessage number has just texted). The same line goes to everyone, buyer or not, so it never shows whether a number is on the waitlist. Every later text from that number is dropped silently, with no send and no model. The reply is claimed in the ledger (`holdingRepliedAt`) before the provider is asked, with no await in between, so two texts at once get one reply. A provider's no (4xx) gives the claim back (their next text may get the line); a timeout, a 5xx or no answer keeps it (`unsure`: a second message is worse than a lost one). STOP gets nothing back and marks the number opted out (`optedOutAt`); a later text, START included, gets nothing too (question 103). An account made before holding mode that texts STOP is also stopped, without the confirmation (and a "delete my data" still waiting for its DELETE is ended, as in the brain).

**"Delete my data" is actioned in this mode** (owner decision of 11 Nov 2026; `src/waitlist/holding.ts`). A number that asks is opted out of holding texts from that moment, whatever happens next, so it never gets a holding reply or a welcome afterwards.
- *A number with an account* (made before holding mode, or by hand): the normal delete flow of section 10.2 and 10.3, and only that. The holding path hands exactly these texts ("delete my data", and any text while its DELETE answer is awaited) to the delete step of the brain (`receiveHoldingDelete` in `src/server/inbound.ts`, `handleDeleteOnly` in `src/brain/stop.ts`): the same ask, DELETE within `DELETE_CONFIRM_WINDOW_MS`, the bank link ended, the Stripe subscription cancelled, `removeUser`, the one confirmation; a plain no says "Okay, nothing was deleted". Nothing else of the brain runs and no model is called (the model is switched off for that call). Any other text while the answer is awaited ends the request and gets nothing. The replies go straight to the provider on the app the text came in on, as the holding reply does (holding mode does not read the allow-lists, and the number has just texted), and are recorded in the person's thread. A stopped account can still delete. When the account is gone, its ledger entry is cut down as below.
- *A number with no account*: the ledger holds its messaging history in this mode. Its entry is cut down to the minimum needed never to text it again, the hashed key and `optedOutAt` (`scrubEntry`: the holding reply's and the welcome's times and results go), and ONE short confirmation goes as free text (`WAITLIST_DELETED`: "I've cleared your messaging history and won't message you again. For payment or waitlist records, email support@stashai.co.uk."). The cut-down entry is saved before the provider is asked and is itself the claim: two texts at once get one confirmation, and it is never retried, whatever the provider answers. After it every text from the number gets nothing, as after STOP. A number whose entry is already only the opt-out (it texted STOP and nothing else is held) has nothing left to delete and gets nothing (question 115). A holding reply still at the provider when the request arrives writes nothing back into the entry. A ledger that cannot be saved sends nothing: a deletion that did not happen is never confirmed.
- A server built without the account delete handler (`AppHandlers.holdingDelete`; `src/server/index.ts` always wires it) falls back to the old behaviour for accounts: the number is opted out and nothing is sent.

**The ledger.** One entry per number in the store's meta (`StoreMeta.waitlist`, sealed with the rest of the meta in the SQLite store, so it is in the backup), keyed by an unsalted SHA-256 of the E.164 number (`numberKey`; question 107), never the number itself. It holds `holdingRepliedAt`, `welcomedAt`, the last result of each and `optedOutAt`; after a "delete my data", only `optedOutAt`.

**The welcome broadcast.** `npm run waitlist:welcome` is a dry run: it prints who would get what (numbers masked), sends nothing and saves nothing. `npm run waitlist:welcome -- --send` sends. Buyers come straight from Stripe (`src/server/earlyAccessBuyers.ts`, read-only `STRIPE_SECRET_KEY`); the buyer list is the allow-list for this script, so `ALLOWED_*` is not read. Skipped: refunded buyers, buyers with no phone and opted-out numbers (and a number listed twice gets one welcome). The app is the buyer's `app`, else WhatsApp. Once ever per number: `welcomedAt` is claimed before the provider is asked; a provider's no records `failed` and leaves the number retryable; a timeout or no answer records `unsure` and is never retried (it may have arrived); a re-run sends only to buyers not yet welcomed. Nothing goes in the number's quiet hours (21:30 to 08:00; recorded `quiet_hours`, a re-run later sends it).
- WhatsApp: Stash texts first, so the welcome can only be the approved template `waitlist_welcome` (UTILITY, no variables, `en_GB` and `en` sets, SIDs `WA_TEMPLATE_WAITLIST_WELCOME_EN_GB` / `_EN`). No SID: nothing is sent and `no_template` is recorded.
- iMessage: LoopMessage cannot start a conversation without its paid "init conversations" option. The welcome goes only when `LOOPMESSAGE_CAN_INITIATE=1`, through the existing 2-minute pacer (`IMESSAGE_COLD_GAP_MS`); otherwise `cannot_initiate` is recorded.
- The run ends with a count per result (`sent`, `already`, `no_template`, `cannot_initiate`, `failed`, `unsure`, `quiet_hours`, `skipped`; the last three are additions to the owner's list, question 102) and writes `data/waitlist-unreached.csv` (gitignored; email and reason, never a number) for the buyers who were not reached (`no_template`, `cannot_initiate`, `failed`, or no phone), so the owner can email them. Opted-out buyers are left out of it (question 104).
- The ledger lives in the server's database, which only one process may open, so the server must be stopped while the script runs (question 101).

Safe direction: when unsure, send nothing. Never two welcomes, never two holding replies, never a holding reply or a welcome to a number that asked for deletion, never a confirmation of a deletion that did not happen, never a model call in this mode.

---

## 6. Bank linking and sync

### 6.1 Providers

UK: TrueLayer (`src/bank/truelayer.ts`; scopes `info accounts balance cards transactions offline_access`; 365 days of history at link). Nigeria: Mono (`src/bank/mono.ts`; the hosted link returns no code, so the account is found by listing the customer's accounts, and only the customer this link started). `BANK_PROVIDER_<GB|NG>` can pick `truelayer`, `mono`, `plaid` (a stub that says "isn't set up yet") or `demo`. The demo bank (the four made-up people) works only with `SIMULATOR=1`; otherwise it refuses to start or finish, so `?demo=1` on a link can never load made-up money into a real person's account. A callback whose `state` is not this link's token changes nothing.

### 6.2 Sealed credentials

TrueLayer's refresh token (or Mono's account id) is kept encrypted with AES-256-GCM (`src/bank/vault.ts`), key `BANK_TOKEN_KEY` (32 random bytes as 64 hex characters or base64), a fresh random nonce each time, the user's id bound in so a sealed value cannot be moved to another record. Wrong key, wrong user or damaged: a clear error, never garbage. With no key, nothing is stored and the bank is read once at link time; the server warns at start. Plain, marked values are allowed only with `SIMULATOR=1`, `NODE_ENV=test` or under the test runner (`mayStorePlain`): never set those on a live server. A rotated refresh token is saved as soon as the refresh succeeds, and a stale sync never overwrites a newer token. A lost or changed key pauses those users' sync and logs one operator line per process; nobody is texted (question 20).

### 6.3 Syncing

`syncBank` (`src/bank/sync.ts`) is the one place a linked bank is read again.
- **Daily**, at the 13:00 slot, and **on demand** when the person asks "what did I spend today" or for the week; on demand is not more often than `ON_DEMAND_MIN_MINUTES` (10) and the reply waits at most `ON_DEMAND_WAIT_MS` (4 seconds) before answering from what it has.
- It asks for everything since the last good day plus `SYNC_OVERLAP_DAYS` (7) of overlap, never further back than `MAX_SYNC_WINDOW_DAYS` (90). Each call to the bank times out at `PROVIDER_TIMEOUT_MS` (20 s); a whole sync at `SYNC_DEADLINE_MS` (60 s); a sync that has been "running" for `SYNC_STALE_MS` (90 s) no longer blocks the next. One sync per person at a time.
- Days before today land silently. Only a payment dated today goes through the live rules (the over-budget alert, a pay-landed note, a question).
- One account the bank cannot read never stops the others; the last good day only moves on when every account was read.
- A sync saves nothing if the person was deleted or the record replaced while it was out at the bank.

### 6.4 De-duplication

- A payment already stored (the provider's own id) is never added twice.
- A pending payment and its booked copy are one payment when the provider links them, or when the pending list was complete, the hold has left it, and the merchant and amount match within `PENDING_MATCH_WINDOW_DAYS` (5). A changed amount counts only for fuel, hotels, car hire and Airbnb (`PRE_AUTH_MERCHANTS`; booked between 20% and 130% of the hold). A hold still listed next to a booked payment is two payments. A stored pending payment the bank no longer lists is dropped when its pending list was read in full; when it was not, only one older than `PENDING_MAX_DAYS` (7) is dropped. A settled payment keeps the day it was spent, with `bookedOn` beside it.
- A cash log ("spent 12 on lunch") merges into the bank payment of the same amount within `MANUAL_MERGE_WINDOW_DAYS` (3) either way, but only when exactly one pairing is possible. With two candidates both are kept and counted (never assumed). If the log comes after the bank payment, one message asks "Got it, £12 on lunch. Is that the £12 Pret A Manger from your bank?"; yes counts it once, no keeps both. That question ends at the person's local day end or when a newer question is asked.
- Cash logs survive linking and re-linking.

### 6.5 When the bank ends the link

A bank saying the consent has ended (TrueLayer `invalid_grant` or 401, Mono "reauthorisation required"), or "not found" for every account on syncs `ACCOUNTS_GONE_DAYS` (3) apart, marks the person `needs_relink` and stops syncing. One re-link text is owed (`relinkOwed`); it goes through the daily rule and is never repeated. The link in it lives `RELINK_TTL_MS` (7 days). Linking again keeps every stored payment once (matched by id and, for a new connection, by day, amount and wording), keeps cash logs, restarts syncing from today, and clears the flag. A different currency is refused. People who linked before live sync existed are owed one "link your bank once more" text (`adoptEarlyLink`). STOP clears an owed re-link text, so after START a person whose bank needs re-linking is not told (accepted limit).

### 6.6 How a feed is read

These rules run first in `analyse()` and decide what each payment is.
- **Own moves** (`src/engine/moves.ts`, `src/bank/own.ts`). Money between a person's own accounts is neither spending nor income. A payment out and a payment in for the same amount within `OWN_PAIR_WINDOW_DAYS` (3), each the only partner of the other, both looking like an own-account move (transfer wording or a sort code or account number, no shop, no person's name), are one move. Obvious own-savings wording (pot, saver, savings, ISA, round up, their own name) is an own move with no question. Any other transfer out that nothing pairs with, to no shop, company, bill, lender, card company or person, gets one `own_or_spend` question and counts as spending while it waits. A transfer to a named person counts as spending.
- **Credit cards.** A payment to a card company when a card of that company is linked is the card being paid off (the card's own purchases are what count). It waits uncounted for the card's credit for `CARD_PAYMENT_WINDOW_DAYS` (7), then counts on its own day. A credit up to `CARD_CREDIT_LATE_DAYS` (14) late still pairs, and the payment stops counting; the closest pairs are made first. With no matching card linked it counts at once. A bank's own mortgage, loan or insurance never waits. Card companies never get `own_or_spend`.
- **Refunds.** A credit is a refund only with refund words (`REFUND_WORDS`), a refund category, or as a credit on a card account (`src/engine/refunds.ts`). It lowers spending only when matched to a purchase at the same merchant in the last `REFUND_LOOKBACK_DAYS` (90) that is big enough; several refunds may share one purchase. An unmatched refund is neither spending nor income. A gig platform's payout ("UBER EATS PAYOUT", "AMAZON FLEX", "ETSY PAYOUT") is read as pay, not as a refund.
- **People.** A faster payment or standing order to or from what looks like a person ("J SMITH", "MUM") is never silently counted as pay; money in is held and asked about, money out on a cycle is asked about. A name that contains a shop word ("LEON SMITH", "R COSTA") is still a person.
- **Month-word bills.** A month at the end of a bill reference, or beside a year, is dropped from the key so six months of "RENT MAR … RENT AUG" are one bill (`MONTH_WORD_RULE`); a month before a name stays ("SARAH MAY", "TO APRIL CHASE" are people and banks). Beside SALARY, WAGES or PAYROLL a month is dropped too.
- **Pay edge cases** (`income.ts`). A credit counts as pay without a question only if it says it is pay (SALARY, WAGES or PAYROLL; or PAY/SAL beside a company marker such as LTD) and the payer is not a money firm. Credits from Wise, PayPal, Coinbase, Revolut, investment firms and Nigerian wallets, and anything marked EXPENSES, are held with one question unless the rest of the name is an employer (a company marker after a word that is not the firm's own). A bank's or card company's own credit is not pay (`namesInstitution`).
- **The conservative rule.** Everywhere above: uncertain money out counts as spending; uncertain money in does not count as income until answered.

---

## 7. Per-country behaviour

Two countries, UK (`GB`) and Nigeria (`NG`), in `COUNTRIES` (`src/bank/countries.ts`).

| | UK | Nigeria |
|---|---|---|
| Currency, sign | GBP, £ | NGN, ₦ |
| Zone | `Europe/London` | `Africa/Lagos` |
| Bank provider | TrueLayer | Mono |
| Phone prefix | +44 | +234 |
| Price per month | £4.99 (`GB_MONTHLY_PENCE` = 499) | ₦6,000 (`NG_MONTHLY_DEFAULT_KOBO` = 600,000 kobo; `PRICE_NG_MONTHLY` in kobo overrides it) |

The country is the phone prefix by default and is changed in the chat ("reply 2"). The currency follows the bank account. Money is whole minor units everywhere (pence, kobo).

**Currency follows the account.** A ₦ amount typed on a £ Stash (or £ on a ₦ one) is never logged, saved as a goal or shown back with the wrong sign. Stash says "Your Stash is in pounds, so I can't add ₦500,000. Send it in £?" (`currencyMismatch`) and logs nothing (question 34). A bare number uses the account's currency. A single amount above `amount_cap` (£1,000,000; ₦2,000,000,000; see the table) is refused with one line, for a spend, a goal or a goal top-up.

**Reading amounts** (`src/money.ts`, `MONEY_SOURCE`, one reader for everything; task 8.6). `₦1.5m`, `₦1.5 million`, `₦5 thousand`, `₦2 billion`, `£3 grand`, `£1.5m`, `1.5m naira`, `NGN 500000`, `NGN500,000`, `₦ 500 000`, `500 000 naira`, `£1 500` and `1 500 quid` are read whole. A scale word is k, thousand or grand (x1,000), m, mn or million (x1,000,000), bn or billion (x1,000,000,000); `m` and `bn` need a sign or a currency word (`m` alone could be minutes). A space may group thousands only in groups of exactly three digits and only when a currency word, a joining word ("on", "for") or the end follows: for naira straight after the sign or before a naira word; for pounds only when the digits touch the sign (`£1 500`) or come before a pound word (`1 500 quid`). **A figure is read whole or not at all** (fail-safe: a user's sentence we are unsure of logs nothing, the router then gives the not-sure line, and no model is asked to guess a figure): anything that cannot be read whole ("₦1500 000", "£ 1 500 on rent", "£1.5 m", "₦5 thousands", "£1'500", "£12M&S", "£12.505", "£5,10"), a range or a choice ("£10-15", "£10 to £15", "between £10 and £15") is `hasUnclearMoney`, never a smaller figure. A shop's "M&S" or "£5 m and s" is not a scale. Not read: "N500" (question 38).

**Thresholds.** Every money cut-off is written once per currency in `THRESHOLDS` (`src/money.ts`), in minor units; the naira value is about 2,000 times the pound one rounded to a clean figure. A new cut-off is added there, never as a bare number elsewhere.

| Name | What it controls | £ | ₦ |
|---|---|---|---|
| `amount_cap` | Largest single amount a person can type | £1,000,000 | ₦2,000,000,000 |
| `round_step` | Daily and weekly figures are rounded to this | £1 | ₦1 |
| `show_minor_below` | Under this, pence/kobo are shown ("£4.50") | £10 | ₦10 |
| `bill_exact_below` | A bill under this shows its pence | £20 | ₦40,000 |
| `whole_figure_from` | From this up the weekly review rounds to whole units | £10 | ₦20,000 |
| `about_usual_band` | Review says "about usual" within this | £3 | ₦6,000 |
| `second_bill_min` | Review names a second bill only above this | £20 | ₦40,000 |
| `event_pool_min` | Less left than this: no event figure | £1 | ₦1 |
| `event_stretch_min` | Event day's one-off stretch shown only if it beats the usual day by this | £5 | ₦10,000 |
| `goal_min_weekly` | Smallest weekly goal amount suggested | £1 | ₦2,000 |
| `leftover_min` | Less left at week end: no "put the rest in a goal" offer | £1 | ₦2,000 |
| `scenario_unit` | Size of the demo buttons' scripted spends | £1 | ₦2,000 |

**Nigerian banks and wallets.** Eighteen banks are known by name (`INSTITUTIONS` in `src/engine/moves.ts`): GTBank, Access, Zenith, First Bank, UBA, Fidelity, Union, Sterling, Stanbic, Ecobank, FCMB, Wema/ALAT, Polaris, Keystone, Providus, Jaiz, Heritage, Unity. Words that are also ordinary words (Access, First, Union, Unity, Heritage, Sterling, Polaris, Keystone, Fidelity) count as a bank only with its bank wording ("ACCESS BANK", "FIRSTBANK"), so "ACCESS STORAGE" is not a bank. OPay, Kuda, PalmPay and Moniepoint credits are treated as money firms: held with one question (an accepted limit: "O-PAY" and "OPAY TECHNOLOGY LTD" credits still count as pay).

**Transfer keys.** What a person's answer to "your own account, or spending?" is remembered against (`transferKey`): the payee, never the month or a changing reference; a sort code or account number is kept; a 10-digit Nigerian account number (NUBAN) is kept, so two accounts at one bank are two payees; Mono's instant-transfer narration `NIP/GTB/JOHN DOE/TRF FOR RENT` is keyed on the counterparty (that narration shape is not verified). Plain bank wording with nothing else ("FASTER PAYMENT 2045 100") carries the amount in the key, so the answer covers that amount only.

**Price.** `priceFor` (`src/billing/price.ts`): UK is £4.99 fixed. Nigeria is ₦6,000 a month by default (owner decision 3 and assumption A, confirmed by the owner on 11 Nov 2026), charged through Stripe in NGN (Paystack comes later, section 9.1). `PRICE_NG_MONTHLY` (in kobo, a plain whole number from 1 up to 100,000,000 = ₦1,000,000) overrides it; anything else (a typo, "3000.50", "free", 0, a negative, a number so large it must be a slip) is ignored and the default is used: a malformed override falls back to the default, never to "no price", so every Nigerian has a payable price. Every text, the pay page and the Stripe Checkout show ₦6,000, from the one function that gives the price shown in texts, on the pay page, and charged by Stripe. "No price at all" (`DEFAULT_MONTHLY_MINOR[country]` null) is kept for a country added before its price is decided: such a country gets no price shown, no pay link, a pay page that says the price is coming soon, a free week that never ends, and one "price coming soon" line the day before it would. No country is in that state now.

---

## 8. Understanding people

### 8.1 The order a text is read in

`handleInbound` in `src/brain/router.ts`. Each step either handles the text or passes it on.
1. STOP, START, HELP-while-stopped, "delete my data" (`handleOptOut`). Before everything, in every state. A stopped person's other texts end here with no reply.
2. CANCEL and BILLING (whole message only).
3. The ended free week: any text gets the pay link.
4. An amount in the other currency: one line, nothing logged.
5. Bank linking in the chat, the reminders switch, "link" when a re-link is owed.
6. `route`: paused (only RESUME gets through; one "I'm paused" notice), then undo and correct, then a "yes, and…" to a waiting question, then memory, then an open flow, then rules, then (if unsure) the model, then "did you mean".

**Run 7 hooks** (each is one line in `routeAll` or `route`, and each returns before reading anything when its flag is off; the order below is the order in the code, and section 15 says what each does). In `routeAll`, after the ended free week and before the other-currency check: `payeeTurn` (a bank detail or pay link is read here by rules alone, so nothing later can read its digits as a spend). In `route`, after "paused": the picture hook `receiptTurn` (which hands a bank-app screen to `screenshotTurn`); then undo and correct (which also reads "undo the dinner split"); then, when a `split_paid` question waits, a reply about that one share; then "yes, and…"; then `splitTurn`, then `findTurn`, then the check for a typed spend while a basket question is open; then memory (which now also reads knowledge, 15.4); then an open flow (the basket, receipt, split, payee, plan and screenshot flows are answered here); then `runwayTurn`, `planTurn` and `planSuggestTurn` ("any suggestions"); then rules, the model and "did you mean" as before. STOP, START and "delete my data" still come first of all, a paused person (and one still signing up) is left alone by `payeeTurn`, and the other-currency line still comes before every other step that reads an amount.

Rules decide first. A rules reading of `RULES_SURE` (0.7) or more is acted on. Below it, advice and "can I afford" questions are recognised by rules (`detectTopic`); otherwise the model (if any) classifies the text, and its answer is used only if it is more confident and its amount is the typed amount. From `ACT_ABOVE` (0.6) up Stash acts on the best reading. Below that, or "unknown", Stash does not act: with no model and nothing specific found, it says what it can do ("I'm not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today"."); otherwise it offers the two likeliest meanings as a numbered "did you mean" and acts on none. Advice (investing, loans, tax, pensions) is refused with a fixed line and never goes to a model.

### 8.2 What counts as a spend

`readAmount` and `notSpendKind` in `src/brain/rules.ts` (the one decision table is a comment above `readAmount`; `src/money.ts` reads the figure). Task 8.6 reads each sentence by meaning, and every rule fails safe: when unsure, log nothing and ask (one short line or one "did you mean").
- A spend needs a doing word ("spent", "paid", "bought", "cost me"…) or a signed amount; a bare "8.30" says nothing.
- **The figure is whole or not read** (section 7): "£1 500", "£5 000", "₦5 thousand", "£3 grand", "₦2 billion" are the full amount; anything that cannot be read whole ("£ 1 500", "£1.5 m") and any range or choice ("£10-15", "£10 or £15") logs nothing and gets the not-sure line, never a model's guess at the figure.
- **One amount spent.** Planned amounts never log ("might buy a £50 jacket", "I'll pay £30 tomorrow", "dinner tomorrow £30"), nor clock times ("caught the 7.45 train"). A unit price is never the amount: "3 coffees at £2.50 each" or "£3 coffee x2" offers the total first and the price second; "tickets £40 each", or a count that is not clear, asks; "bought 4 for £12" asks. Two amounts that are both spent ("a £2 coffee and a £3 cake", "£20 on lunch and £5 on parking") offer the sum first and, second, the amount the spending verb owns (the first amount when no verb says), and log nothing until one is chosen ("£50 jacket, paid £30 in the sale" offers £80 or £30, never £50 alone); with "change" or "off" after one ("paid £20, £5 change") it asks. Two amounts that disagree and no doing word says which: log nothing and offer both. An amount glued to an ampersand ("spent £20&£10 on lunch") still logs the first amount, as before (`GLUED_AMPERSAND_RULE`; question 99).
- **Not spends**, each read by meaning at the amount itself so "spent £12, saved £5" still logs the £12, and each gets one line saying why and logs nothing (question 11): money in ("got paid £500", "got £20 from mum", "Sam sent £15 for the pizza", a refund, "sold my bike for £100", "won £50", "found £10", tips; "got £20 for my phone" counts as money in only when an occasion or a thing sold ends the phrase ("for my birthday", "for my old phone"), anything longer such as "got £8 for my lunch" asks: question 100); money owed ("she owes me £30"); regular costs ("£650 is my rent", "my rent went up to £700"); savings ("I saved £50", "put £20 aside"); money they have ("my balance is £340", "I've got £50 in cash", "£20 left"); cash taken out ("took out £50 cash", "withdrew £100"; a withdrawal fee is a spend); a price quoted ("the tickets are £40 each", "a pint is £6 here"); plans; and things from another day.
- **A not-spend reason never drops a spend** (task 8.6 fixer, `IN1` and the spend signal in the table above `readAmount`). When a not-spend reason fires (money in, a refund, won, sold, a balance, cash taken out, a saving) but the text also has a spend signal at an amount (a spending verb before it, or a word beside it that is not on the neutral list: "taxi £12", "£6 bus"), Stash logs the spend when the amount picked is the one spent, and otherwise asks; it never says "haven't counted". "won £5 but spent £10 on tickets" logs £10; "got £20 from mum, lunch £8" logs £8; "spent £10 on lunch and got £5 back" asks. Money coming in or held ("won £5", "£20 left", "balance is £300") is never added into a spend total or picked as the amount. A word beside an amount is not a spend signal when money in follows within two words (`INCOME_NEAR`: "£12 uber refund", "£500 christmas bonus", "there's £80 in my account"): those keep their money-in or balance reading and are not logged. ("£30 lunch money" is no signal either, but nothing says it is money in, so on its own it still logs as lunch money.) "haven't counted" stays for a text with no spend signal at all. A missed money in costs one question (accepted); money out dropped with "haven't counted" does not.
- **Yesterday.** "spent £20 on lunch yesterday" or "last night" is dated yesterday when yesterday is a counted day of this budget week (not before the week's first counted day or the join day, not on or before the last Sunday review) and says so ("Got it, £20 on lunch yesterday."); otherwise nothing is logged and one line says Stash only adds what is spent today. The same line answers "the day before yesterday", "the night before" (before what? question 98) and any other day; a sentence naming yesterday and today together gets the not-sure line. Nothing is ever filed under today. "Yesterday" dates the spend only when it is the time of the spending: a comparison keeps it on today ("same as", "like", "unlike", "cheaper than yesterday"), while "since", "from" or "more than yesterday" asks. A model's log is held to the same rule: its day always comes from the rules.
- A question Stash just asked is answered by "£650" or "650 rent"; it is never a spend.
- **Answer window.** A bare "1", "2", "yes" or "no" answers only the latest question Stash asked within `OPEN_QUESTION_MS` (30 minutes); an older menu or goal question is dropped and the reply is just noted. A sentence in the person's own words ("it's my mum paying me back") answers the latest question for as long as it stays asked (up to the 24-hour skip). A question asked after a flow's own question closes that flow. Only the newest question is ever open.
- Still logged wrongly or not at all (accepted limits, `REPORT.md`): a bare "spent 250000" with no sign, "£5 thou", "yday" and "last nite" (log today), deposits, "into savings" and invoices (log as spends).

### 8.3 Undo and corrections

`UNDO_WINDOW_MS` (24 hours); `UNDO_KEEP` (6) changes are remembered. "undo", "take that back" remove the newest change only, in one line ("Removed: £12 on lunch."); "undo the one before" goes further; "undo the £12 lunch" or "undo my answer" names the change. "that's wrong" undoes and asks "What should it be?". "make that £15", "that was rent, not spending", "the £12 was food, not transport", "that was yesterday" change the most recent matching item and say old and new. Stash acts directly only when nothing has happened since; otherwise it names the likely item and changes nothing. A bank payment can be re-categorised or marked "not spending" but its amount and day are the bank's. Nothing older than the window, or from before the last Sunday review, is touched; a goal that has had money put into it since cannot be removed. Rules only, no model.

### 8.4 Memory

`src/brain/memory.ts`, no model. Plans: an event needs both a day phrase and an occasion word in the person's own message ("going out for drinks on Friday"); questions, habits ("every Friday"), the past, other people's plans, hedges ("might"), negations and cooking or hosting at home save nothing. The evening before (18:00, their zone) Stash texts what that day can take with a one-off stretch (`eventRoom`; the other days keep at least `KEEP_SHARE` = 60% of a normal day). A plan Stash replies "I'll text you Thu evening" to is promised; one saved quietly is not (`MemoryItem.promised`). Facts: a short fixed list, and the labels that can exist are exactly "University student", "Student", "Works shifts", "Has a job", "Drives", "Has a pet", "Lives at home" and "Rents" (`FACTS` in `memory.ts`); nothing about health, religion or relationships has a pattern. "what do you remember" lists them; "forget the drinks" removes one; a bare "forget it" is "never mind" and deletes nothing; "no drinks for me Friday" calls off that plan. Facts stay active until the person says "forget", and every active plan and fact (up to 8) is sent to the model with every reply and classify call (`memoryLinesForPrompt`; sent as `knownAboutUser`), with plan days in words ("Fri"), not dates.

Run 7 adds what Stash knows about the person beyond plans and facts (loyalty cards, usual shops, a usual basket, the people they split with, what they asked Stash to stop asking about, who is at home) and an ask-once ledger; they follow the same rules (a whole clause or nothing, no pattern for health, religion, diet or relationships). See 15.4.

### 8.5 The number guard

`src/brain/guard.ts`. When a model writes a reply, it may repeat only what the engine gave it in the context. The guard rejects the whole reply (the written template goes instead) if anything is not sure:
- any figure, count, date, day or time not supplied by the engine, including spelled-out numbers, half/double, Unicode digits and fractions, and "£12:50", "12 pounds 50", "12 quid" forms; a number never passes because it is small;
- the wrong currency (₦ against £, or any foreign sign or word);
- a figure whose meaning is flipped ("£14 left" for "£14 over", under/ahead, saved/spent, can/can't afford, negated or hedged claims);
- more than 3 sentences, 600 characters or one `?`; a first sentence over 40 words; talk of investing, crypto, loans, credit cards, mortgage or tax advice, pensions, shares;
- a banned word or broken formatting (`checkMessage`), and anything it cannot read at all.
A rejected reply is kept in `state.guardLog`; the live server logs only a safe line, and writes the reply text to `out/guard.log` only with `SIMULATOR=1`. Known gaps: a right value attached to the wrong thing passes when both come from the engine (scope swaps like "£32 left this week" for today's £32), "today"/"tonight" are always allowed, day phrases without a date ("this weekend") are not checked, and rare foreign currency words ("230 livres") are not caught (known limits).

### 8.6 The category library

`src/engine/categoryLibrary.ts`. A shop description is labelled by, in order: the person's own answers, the merchant table and keyword rules, the shared library, then a model (one batch of up to 40 descriptions a call). Entries are kept per country.
- A person's own answer applies to them at once (their own rules) and is never read by anyone else.
- **Promotion rule.** An answer reaches other people only when `PROMOTION_MIN_USERS` (3) distinct people in the same country gave the same category for the same key, and the latest vote on that key agrees. A later disagreement withdraws it. Votes are kept with the person's id so `forgetUser` can take them back on delete.
- A model's label is shared per country, only at or above `MIN_AI_CONFIDENCE` (0.6), only for a merchant or bank fee, only from a card payment or direct debit, and never over a promoted answer.
- Never shared, whatever the source: person names, family words, account numbers, sort codes, NUBANs, phones, emails, transfer wording, `own` answers, keys longer than 60 characters. A two-word person-shaped name is shared from a model label only on a provider-proven card payment (`AI_PERSON_SHAPED_CARD_EXEMPTION` = on; question 93). One-word, four-word or prefixed names ("TOLU", "USSD ADA OBI") are not caught by the name check.
- The library is the file `data/category-library.json` (version 2): not encrypted, and not part of the database or its backups.

### 8.7 Other things a text can do

- `daily on` / `daily off` (morning reminder), `reminders on` / `reminders off` (subscription reminders), `pause` / `mute` and `resume` (a quiet pause, not STOP; the bank feed keeps landing), `help`, "how did you work that out", "what's coming out this week", `goals`.
- Goals in chat: "save £400 for a holiday by March" starts a flow (name, amount, date), shows what it does to the week, and asks to confirm; "add £20 to holiday" tops one up.
- The Sunday leftover offer ("move the £47 into Holiday?") and the shortfall question are one-question flows.

---

## 9. Billing

### 9.1 What people pay and how

Stripe Checkout, mode `subscription`, monthly, in the price from `priceFor` (section 7), built in code: no `STRIPE_PRICE_*` setting exists, so the amount Stripe charges is always the amount Stash shows (`createSubscriptionCheckout` in `src/server/stripe.ts`). The pay page is `/pay/<token>`; the token lives `PAY_TOKEN_TTL_MS` (14 days) and a text always carries one with at least `PAY_TOKEN_MIN_LIFE_MS` (7 days) left. The Stripe return page asks Stripe directly, so a missed webhook never loses a payment. There is no trial period in Stripe: the free week is Stash's own.
- **One payment provider seam** (task 8.3). Checkout, the return check, the customer portal, cancelling a subscription and the refund lookup all go through one small interface, `PaymentProvider` (`src/billing/provider.ts`: `createCheckout`, `checkoutSession`, `portalUrl`, `cancelSubscription`, `invoiceOfPayment`, and `pauseCollection` / `resumeCollection` for a founder's subscription, 9.8). Stripe is the only implementation (`createBilling`, `src/billing/portal.ts`; none without `STRIPE_SECRET_KEY`), so Paystack can be added later without touching the callers. No Paystack code exists.
- **Every Stripe call has a timeout**: `STRIPE_TIMEOUT_MS` (8 seconds, `AbortSignal.timeout` through `stripeSignal()`), including the early-access buyers reads (the founders-list refresh, 9.7) and the pause and resume of a founder's subscription (9.8). A hung Stripe never holds a pay page, a CANCEL reply, a delete or a webhook open; a timeout fails like any other Stripe failure (no grant, access kept, the operator line on a cancel or a pause, the last good founders list kept).

### 9.2 Events handled

The webhook is `POST /webhooks/stripe` (`Stripe-Signature`, HMAC-SHA256 over `t.rawBody`, 5-minute tolerance; no signing secret = 503; a bad signature = 400; a repeated event id = 200 and nothing). Handled (`src/billing/stripeEvents.ts`): `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `.updated`, `.deleted`, `invoice.payment_failed`, `invoice.paid`, `invoice.payment_succeeded`, `charge.refunded`. Anything else is not ours.
- Access is only granted when the session is complete, paid (or no payment required), equal to `priceFor(person)` in amount and currency, and names exactly one person we know. Otherwise nothing changes. A founder's free months are not "another live subscription": a founder who pays is granted and thanked like anyone.
- A payer is never cut off by an event that cannot be placed (unknown customer, unreadable status, a stale event, a refund of an older invoice). A subscription deleted before it was seen is never granted later.
- A person deleted while an event is being handled is not brought back.

### 9.3 Access rules

One function: `accessOf` (`src/billing/subscription.ts`): the subscription first (`subscriptionAccess`), then a founder's free period.
- `active` or `trialing`: access; with cancel-at-period-end, access until the paid period ends.
- `past_due`: access continues; one note asks them to update their card (one per invoice, the day's message, never in quiet hours).
- `unpaid`, `canceled`, `incomplete_expired` (and a deleted subscription): access until the paid period ends, then one "your subscription has ended" line.
- A full refund of the current payment ends access at once, with one line, and cancels the subscription (9.6); a partial refund or a refund of an older invoice changes nothing. The current payment is placed by stored ids, the charge's invoice, or by asking Stripe which invoice the payment belongs to (not verified: the `invoice_payments` lookup).
- When the subscription gives no access, a **founder** has access while their free period runs (state `founder`, 9.8). This replaces the old rule that a person with only `paidAt` kept access for ever ("legacy"): such a person is now a founder, free until three months after `LAUNCH_DATE`, then on the normal end-of-free flow.
- An ended subscriber who texts gets the way to restart; the free-week messages never apply to someone who has paid.

### 9.4 CANCEL and BILLING

`src/brain/billingText.ts`. The whole message only: "cancel", "billing", "cancel my subscription", "manage my subscription", "how do I cancel" (a bare "cancel" yields to an open goal flow). Stash replies with one line and a fresh Stripe customer-portal link (`createPortalSession`; the portal must be switched on once in the Stripe dashboard). The link in the text is `/billing/<token>`, which opens a fresh portal session when tapped. A founder with no subscription, inside their free period, is told there is nothing to cancel, that they are on founder access, and when it ends ("free until 15 April 2027", or "until three months after Stash launches" in the beta); once it is over they are answered like anyone who never subscribed. Other people who have paid but have no stored Stripe customer (the simulator, or a record from before customers were kept) are told to email support; people who never paid are told there is nothing to cancel (plus the pay link after the free week). CANCEL never deletes data and never opts anyone out; STOP and "delete my data" are separate (question 44). In the simulator, with no Stripe key, a "Pretend I paid" button exists, behind the admin secret.

### 9.5 When the pay link goes

Section 5.3: with the first Sunday review inside the free week, otherwise on the last day. A founder's link goes on their last free day only, never earlier (9.8). Never to a number that has not texted first.

### 9.6 Refunds and cancelling at once

Owner decision 4 and assumption D: a full refund of the current payment cancels the Stripe subscription at once, so it cannot charge again (`cancelNow(…, 'refund')`, `src/billing/provider.ts`, called from `onRefund`). It calls `DELETE /v1/subscriptions/{id}` (`cancelSubscriptionNow`): no proration and no extra refund is asked for, and a subscription Stripe says it does not have (404) counts as already cancelled (not verified: question 84 and section 14.2). A simulator's made-up subscription (`sub_sim_…`) and one already over (`canceled`, `incomplete_expired`) have nothing to cancel.
- **Cancel worked:** the record becomes `canceled` (an older "still active" event cannot revive it) and the refund line carries the restart link.
- **Cancel failed** (no payments set up, a Stripe error, a time-out): the refund is still recorded and access still ends, but ONE operator line says billing needs a manual cancel, naming the Stripe subscription id (the only handle left once a record is gone; never a secret, a phone, an email or Stripe's own words), the refund line carries no restart link ("email support@stashai.co.uk", `stash_refund_ended_no_restart`), and the pay page answers 409 with the same advice, until the cancel went through (`restartAllowed`). Never invite a second live subscription.
- A founder with a live subscription is not charged during the founder period: collection on it is paused (9.8).

### 9.7 The early-access page (separate)

`/waitlist` sells paid early access (£4.99 one-off, `EARLY_ACCESS_PENCE`) through Stripe Checkout in payment mode. It is public, rate limited (10 an hour per address, 5 an hour per phone), and keeps a file `data/waitlist.json`. The paid buyers of the early-access Payment Link are read from Stripe (`src/server/earlyAccessBuyers.ts`; read-only) and written to `data/early-access-buyers.csv` (or `EARLY_ACCESS_BUYERS_FILE`), refunded buyers left out. That CSV, not `data/waitlist.json`, is what founders are matched against (9.8; question 80). The page shares the Stripe webhook route with the subscription events, and the delete flow does not touch it (question 47).

**The founders list refreshes itself** (owner decision of 11 Nov 2026; `src/server/foundersRefresh.ts`). With `STRIPE_SECRET_KEY` set, the running server reads the buyers from Stripe itself, once at start and then every `FOUNDERS_REFRESH_MS` (10 minutes), with the same reader and the Stripe timeout on every call, and writes the CSV atomically (a temp file beside it, then a rename; mode 600), so the "re-read when the modification time changes" path of 9.8 picks it up within a minute. A new buyer is therefore a founder about ten minutes after paying, with no one running anything.
- A refresh that fails (a Stripe error, a time-out, an answer that cannot be read, a file that cannot be written) changes nothing: the last good list stays, and one line is logged (the error's name only). The same line twice in a row is written once, so a day-long outage is one line.
- A refresh that comes back with no buyers while the file holds some is treated as an error too and keeps the last good list (`kept_empty`; question 113): a founder is never dropped by an error. With no file yet, an empty answer writes the empty list.
- It never blocks start-up or a request: the first refresh is started, not awaited; refreshes never overlap; stopping the server waits for one in flight. The same list again does not touch the file.
- No `STRIPE_SECRET_KEY`: nothing runs and the file is whatever was last written by hand, as before. `npx tsx scripts/early-access-buyers.ts` still works by hand, through the same atomic writer and to the same file, and is the only thing that writes an empty list over a list that has buyers.

### 9.8 Founders, the beta and the launch date (task 8.3)

A **founder** is (`isFounder`, `src/billing/founders.ts`): a paid-waitlist buyer matched EXACTLY by phone (normalised to E.164) against the buyers CSV (`data/early-access-buyers.csv`, or `EARLY_ACCESS_BUYERS_FILE`; re-read when its modification time changes, looked at once a minute, and a file that cannot be read keeps the last list that could, so a founder is never dropped by an error); or someone with `paidAt` and no subscription record, i.e. who paid before subscriptions were tracked (an `incomplete` record counts as none). The CSV is refreshed from Stripe by the running server (9.7). Matching is by **phone only** (the owner's decision of 11 Nov 2026: phone works better and is safer): matching by email exists but is switched off, `FOUNDER_MATCH_BY_EMAIL` is `false`, because Stash never verifies an email (anyone who knew a founder's address could sign up their own phone with it and get founder access), while a phone is proven when its owner texts. The one constant governs admission at sign-up and inbound, `isFounder`, `accessOf` and the free period's end.
- **The beta** is on while `betaOpen(now)` is true: `LAUNCH_DATE` (an ISO day such as `2027-01-15`, read as London midnight) is unset, is not a real day (a typo counts as unset: nobody's clock starts on a typo), or has not begun. In the beta founders are free and no end date is ever named to them: no notice, no link, no follow-up; the pay page says "Nothing to pay yet".
- **After launch**, a founder is free until the local day `FOUNDER_FREE_MONTHS` (3) calendar months after `LAUNCH_DATE` (`founderEndDay`; assumption B, confirmed by the owner on 11 Nov 2026; a day the target month lacks rolls LATER to the first of the next month, never earlier). That is their last free day. The end-of-free flow then runs like the free week's, in founder words (never "free week"): the notice the day before, the pay link that day (never earlier: no Sunday link, and the pay page takes no payment before it), the follow-up the day after, updates stop the day after that; all through the daily rule, and outside the window as the `stash_founder_*` templates. Then they pay the normal price for their country (₦6,000 in Nigeria). `settleTrialPrice` puts the end on their record the first time the scheduler sees them after the date is set; the end used is the LATEST of the launch-date end, their own free week's end, and tomorrow (the day after tomorrow from 21:30), so a notice and a payable link always go before access ends. A founder who signs up so late that their own free week ends after the founder end therefore gets founder words for their own week's end (question 83).
- **A founder with a live subscription is not charged during the founder period** (owner decision of 11 Nov 2026; `src/billing/founderPause.ts`). The waitlist payment is one-off, so a founder normally has no subscription; but a person who subscribed before the founders list held their number is a founder with a subscription that would keep charging. For them Stash asks Stripe to pause collection on it (`pauseCollection` on the provider seam: `POST /v1/subscriptions/{id}` with `pause_collection[behavior]=void`, so invoices made in the period are voided), with `pause_collection[resumes_at]` = the end of their last free day in their own zone (`founderPauseEnd`); in the beta (no `LAUNCH_DATE`) with no `resumes_at`, and the date is added the first time the scheduler sees them after the launch date is known. Not verified against real Stripe (14.2).
  - It runs from the real clock's tick (`tickUser`), once per subscription, and is remembered on the record (`SubscriptionRecord.founderPause`: `pausedAt`, `resumesAt`, `resumedAt`, `failedAt`), so a tick that finds it done makes no Stripe call. `founderPausePlan` decides and is pure; nothing is awaited unless a step is due.
  - Only a subscription that would still charge is paused (`billingRuns`: active, trialing or past due, and not set to cancel at period end, not refunded). A simulator's made-up subscription (`sub_sim_…`), one already over, and a founder whose founder period has already ended have nothing to pause. A subscription Stripe does not have (404) counts as done.
  - A failure (no payments set up, a Stripe error, a time-out) changes nothing for the person: the subscription record and access are untouched, ONE operator line is written per failed try ("billing could not pause a founder's subscription: subscription sub_…", the subscription id only, never a secret, a phone, an email or Stripe's own words), and the next try waits `FOUNDER_PAUSE_RETRY_MS` (6 hours).
  - The person keeps access throughout (the subscription stays `active`), and nothing is messaged to them about it (question 111).
  - A pause is never left on for ever. One set with an end resumes by itself at Stripe (Stash notes it, with no call). One set with no end gets its end when the launch date is known, and is resumed by Stash (`resumeCollection`: `pause_collection=`) if the founder period is already over by then. A person who is positively no longer a founder (the buyers list holds other people and not them: a refund took them off it) is resumed. An EMPTY buyers list (no file, a fresh disk) is "unsure", not "no longer a founder": nobody is resumed on it, because resuming a real founder would charge them early; such a pause stays until the list is back (question 112). A launch date moved so that the period is already over leaves the pause to end at the time Stripe was given (later, never earlier).
- **Safe direction:** never charge or cut off a founder early, never resume a paused founder on an unsure list, never end access without a payable link first, and never leave a deleted person's subscription live without the operator line (10.3).

---

## 10. Stopping, and your data

### 10.1 STOP and START

`src/brain/stop.ts`, first step of every inbound text, any state (pending, mid-link, mid-question, paused, free week, ended, paid). A text is STOP only when it is the whole message: stop, stopall, unsubscribe, optout, "opt out", quit, end, "leave me alone", "stop texting me", with filler like "please" or "now" allowed after. "stop sending me daily texts" and "I can't stop spending" are not STOP. STOP sets `stopped` and `paused`, clears everything owed (held messages, held review, held pay text, owed subscription reminders, a re-link text, billing notes) so nothing replays, sends one confirmation, and from then on Stash sends nothing but the answers to START, HELP and DELETE (the sender refuses every other kind to a stopped number). STOP is about messages only: the free-week dates and payment are untouched, and a stopped person's bank feed still syncs (data kept, nothing sent). START turns it back on with one line and no backlog.

### 10.2 "Delete my data"

"delete my data" (also account, everything, info; "erase my data"; "wipe everything"), whole message only, asks once: "This deletes everything Stash knows about you and can't be undone. Reply DELETE to confirm." For someone with a live subscription the ask says it is cancelled too: "This deletes everything Stash knows about you, cancels your subscription, and can't be undone. Reply DELETE to confirm." (`deleteAskSubscribed`). It never points to BILLING, which stops working once the person is gone. Only DELETE within `DELETE_CONFIRM_WINDOW_MS` (10 minutes) deletes; a plain no says "Okay, nothing was deleted"; anything else cancels the request and is read as normal. Works from every state, a stopped one included. In waitlist holding mode the same flow runs for a number with an account, and a number with no account has its holding-ledger entry cut down and gets one confirmation (section 5.6).

### 10.3 What delete removes

The bank link is ended at the provider first (best effort; if it fails, the confirmation says "please remove Stash in your banking app too"). **Then the Stripe subscription is cancelled at once** (task 8.3, owner decision 4, assumption D: `DELETE /v1/subscriptions/{id}`, no proration or refund; section 9.6). If that cannot be done (no payments set up, a Stripe error, a time-out) the delete still completes and ONE operator line says billing needs a manual cancel, naming the Stripe subscription id, the only handle left once the record is gone. A subscription Stripe does not have (404) counts as cancelled. The one confirmation is sent while the number is still known, with a line about the subscription ("Your subscription is cancelled, so you won't be charged again.", or "We'll cancel your subscription for you; if you're charged again, email support@stashai.co.uk."; nothing when there was none), then `removeUser` removes: the whole record (name, phone, email, every message, transactions, cash logs, goals, memories, rules, undo records, tokens, the sealed bank credential, the rejected-reply log) and the person's votes in the shared category library. The record goes in one database transaction (the library votes are taken back from their file straight after), and a bank link, re-link, scheduler slot or webhook that finishes after it saves nothing and sends nothing (it checks the stored record is still the same one). In waitlist holding mode the same steps run through `handleDeleteOnly`, and the number's holding-ledger entry is then cut down to its opt-out (5.6).

### 10.4 What delete does not remove

- **Stripe's own records.** The Stripe customer and its payment history stay (receipts and tax records); the subscription is cancelled (10.3). When the cancel failed, a manual one is still owed from the operator line.
- **The waitlist holding ledger's opt-out** (section 5.6). A "delete my data" in holding mode removes everything the ledger holds about the number except the hashed key and `optedOutAt`, which are the minimum needed never to text it again. A delete OUTSIDE holding mode (the normal flow) does not touch the ledger: an entry made in an earlier holding period (what was sent to the number, and whether it opted out) stays under the hash (question 116).
- **Analytics events.** Earlier events stay under a keyed hash that nothing maps back to the person (question 64). A `deleted` event is added.
- **The early-access and waitlist files** (`data/waitlist.json`, and the buyer list that is pulled from Stripe, which the server now re-reads every ten minutes: a buyer stays on it until refunded), in holding mode too (question 47).
- **The shared category library's other entries.** The person's own votes are withdrawn, and a promoted answer is recomputed from the votes that are left, so it disappears if it falls below 3 people. A model's label for a shop wording stays; it holds a cleaned merchant wording and no user id.
- **Backups made earlier** (`npm run backup`) and older sealed copies of the record that may sit in the database's write-ahead log until the next checkpoint (`secure_delete` is on).
- **Logs** that carry a random user id (which means nothing without the database).

---

## 11. Lock-down

- **Public routes.** `POST /api/signup` (and its `OPTIONS`) is public on every server: no admin secret, a 4 KB body cap, per-address and per-phone limits, an allowed-origin list for browsers, the same answer for everyone, never a user id (section 5.1). `/api/health`, the webhooks (signature first), the link and pay pages (the token is the key) and the waitlist page are the others.
- **Admin routes.** The control panel (`/chat`), the admin sign-up page (`/`) and every admin `/api/*` route (`/api/onboard`, `/api/sim/inbound`, `/api/scenario`, `/api/reset`, `/api/users…`, `/api/clock`, `/api/stream`, `/api/start-links`, `/api/personas`, `/api/scenarios`) are not registered unless `SIMULATOR` is exactly `1` (404 for every method). With it, every one needs `ADMIN_SECRET` (at least `ADMIN_SECRET_MIN_LENGTH` = 16 characters) as `x-admin-secret` or `Authorization: Bearer`, or the panel cookie `stash_admin` (HttpOnly, SameSite=Strict, an HMAC of the secret, `ADMIN_COOKIE_MAX_AGE_S` = 8 hours, Secure when `PUBLIC_BASE_URL` is https). The secret is never accepted in a URL. Compared in constant time. 10 wrong tries a minute from one address gives a 429 (`ADMIN_FAILURES_PER_IP`). `SIMULATOR=1` without a long enough `ADMIN_SECRET` makes the server refuse to start. The panel's own scripts are admin-only too. "Pretend I paid" exists only with `SIMULATOR=1` (and `ALLOW_TEST_PAY` not 0) and only when there is no Stripe key.
- **Webhooks.** Section 4 and 9.2: provider signature first; a bad one changes nothing.
- **Tokens.** User ids, link tokens, re-link tokens and pay tokens are 128 random bits (`src/brain/identity.ts`); nothing is built from a phone number. Lifetimes: link `LINK_TTL_MS` 24 hours, re-link `RELINK_TTL_MS` 7 days, pay `PAY_TOKEN_TTL_MS` 14 days. A token with no issue time or an unreadable one counts as expired. Tokens are claimed before the bank is asked, so a reused or raced link attaches nothing. A text that carries a link replaces a token that is nearly out (`PAY_TOKEN_MIN_LIFE_MS` 7 days, `RELINK_MIN_LIFE_MS` 1 day).
- **Rate limits** (`src/server/rateLimit.ts`; per process, reset on restart): sign-up (public and admin) 10 an hour per address and 3 an hour per phone; waitlist 10 an hour per address and 5 an hour per phone; inbound 30 a minute per sender (dropped with no reply); the one-line answer to a number that is not let in 1 a day per number and 500 a day in all (`DOOR_LINE_PER_PHONE`, `DOOR_LINES_PER_DAY`; with `*` this is in memory); admin wrong secrets 10 a minute per address; the link, re-link, pay and billing pages 600 a minute per address together (`LINK_PAGE_PER_IP`, security audit 16 Nov). An IPv6 address is counted by its /64 (`addressKey`). Behind a proxy, `TRUST_PROXY` is a hop count (1 to 5; `true` = 1; anything else = none) so the limits see the caller's real address and a forged `X-Forwarded-For` cannot dodge them.
- **Logs** (`src/log.ts`). Every line is one JSON object `{time, level, area, user?, msg}` on stdout. Phone numbers, emails, link and pay tokens, keys and `Bearer` headers are masked; phone-built user ids are masked (`u_•••123`) and random ids are shown as they are (they mean nothing without the database); error lines carry the error name, code or HTTP status only, never Stripe's own text, session ids, amounts, message bodies, model replies, bank descriptions or tokens. A line is capped at `LINE_MAX` (300). The `LLM_PROVIDERS` warning echoes only plain names of up to 20 characters. A live server never writes `out/guard.log`.
- **Other.** Mono never falls back to "the newest account of any customer" when the customer id is missing. The request body limit is 256 KB.
- **Security run additions (16 Nov 2026; section 17 has every switch).** Always on: every bank adapter refuses, before any network call, a path, product or scope that is not on its read-only allow-list (`PLAID_ALLOWED_PATHS`, `PLAID_ALLOWED_PRODUCTS`, `TRUELAYER_ALLOWED_SCOPES`, `MONO_ALLOWED_ENDPOINTS`); the one named exception is `src/bank/plaidPayments.ts` (send money, owner answer 192), whose own list `PLAID_PAYMENT_PATHS` is refused in full unless `SEND_MONEY_ENABLED=1` and can only set a payment up for the person to approve at their bank (section 17); Plaid's Auth (account number and sort code) is asked for only with `SPLIT_ENABLED=1`; `SIMULATOR=1` beside any live setting (`PLAID_ENV` or `TRUELAYER_ENV` not sandbox, a Stripe or Mono key that is not a test key) refuses to start (`src/server/liveGuard.ts`); every model request passes one choke point that masks token links, secrets, account-like numbers and dotted sort codes (`src/brain/modelSafe.ts`); every HTML page gets one header set (`src/server/pageHeaders.ts`: `no-store`, `noindex, nofollow`, `nosniff`, a per-page CSP with `frame-ancestors 'none'`, HSTS on https, `no-referrer` on token pages). With `PASSKEY_ENABLED=1`: `/verify/<token>` (128-bit, single use, `VERIFY_LINK_TTL_MS` 10 minutes, dead after `VERIFY_MAX_FAILS` 5 failed checks, one identical 404 for every dead token, JSON POSTs same-origin only, `VERIFY_PAGE_PER_IP` 30 a minute per address). Emergency tools (CLI, do nothing until run): `npm run lockdown` and `npm run rekey` (`docs/security-runbook.md`). With `SECURITY_WATCH_ENABLED=1`: in-memory counters, operator lines with fixed words and counts, and plain counts under `security` in `/api/health`.

---

## 12. Running it

### 12.1 Start-up and refusal to start

`npm start` (or `npm run dev` for watch) runs `scripts/run.sh`, which loads this folder's `.env` and, if `GEMINI_API_KEY` is not set, takes only that one key from the repo-root `.env`. The server refuses to start, with one plain line and nothing changed, when:
- `SIMULATOR=1` and `ADMIN_SECRET` is missing or short;
- `STORE_KEY` is missing (except with `SIMULATOR=1` or in tests) or is not 32 bytes;
- the database cannot be opened, fails its integrity check, or holds a row it cannot read (wrong key, damaged) — it is never started empty;
- another process already has the database open;
- this Node has no `node:sqlite` (needs Node 22.5 or newer; `package.json` `engines.node` says `>=22.5`).

With `STRIPE_SECRET_KEY` set, start-up also begins the founders-list refresh (section 9.7). It is started, never awaited, so a slow or failing Stripe cannot hold the server back; one start-up line says whether it runs.

### 12.2 The store

One SQLite file, `DATA_DB` (default `data/stash.sqlite`), through Node's built-in `node:sqlite` (no dependency). WAL and `synchronous=FULL`: once a save has returned it survives a kill and a power cut. Every person's whole record is one AES-256-GCM value keyed by `STORE_KEY` (32 random bytes, 64 hex characters or base64; the row's identity is bound in). The only things in the clear are keyed hashes: the user id and the normalised phone are HMAC-SHA256 values, so the file holds no number, name, email or text. All people are loaded into memory at start; `get` returns that object, which the "is this still the same record" checks rely on. A change nobody saved is written by a flush about every 60 seconds and at shutdown (lost on a kill; it was never acknowledged). One writer: a separate `<db>.lock` file held for the store's life, released by the system if the process dies. A plain (simulator) database opened with a key is re-encrypted in place, then vacuumed. `STORE_KEY` has no rotation command; **if it is lost the data cannot be read** (question 61).

**Schema version 2 (run 7).** `SCHEMA_VERSION` is 2 (`PRAGMA user_version`). Opening a version-1 file adds the shared `price_book` table and sets the version in one transaction (after the key check and every row have been read); a version-2 file opens as is; a file from a newer Stash is still refused. This happens on first open of the new code whatever the flags are. The code now on Railway (`d52e688c`) refuses a version-2 file, so **take a backup before the first deploy of this code** (12.3, 14.3). The JSON store gets the same price-book API in memory.

The JSON store (`state.json`) is for tests and the demo only. The old `data/state.json` is moved into the database once, on the first start with an empty database, and renamed `state.json.migrated` (never deleted); `npm run migrate:json -- <state.json> <db>` does it by hand, safely twice; a database that already holds other data refuses.

### 12.3 Backup

`npm run backup -- <dest>` writes a consistent copy with SQLite's `VACUUM INTO`, while the server runs, checks the copy's integrity, refuses to overwrite a file, and sets mode 600. The copy is still encrypted: restoring it needs the same `STORE_KEY`. `data/category-library.json`, `data/waitlist.json`, `data/early-access-buyers.csv` and `data/waitlist-unreached.csv` are not in it (the waitlist holding ledger is in the database, so it is). The shared price book is a table in the database, so it is in the backup (`backup.ts` checks the copy can read it from version 2). The buyers CSV needs no backup when `STRIPE_SECRET_KEY` is set: the server rewrites it from Stripe at start and every ten minutes (9.7).

### 12.4 Health and logs

`GET /api/health` is public and holds nothing about anyone: status `ok` or `degraded`, version (`GIT_SHA`, `SOURCE_VERSION` or `COMMIT_SHA` when a hex hash, else the package version), uptime, the clock (`real` or `virtual`), whether the store answers (`SELECT 1`), the ticker's last-run age, and yes/no for each provider being configured. It answers 503 when the store fails or the ticker has not finished a tick for `STALE_TICKS` (5) intervals. It never calls a provider.

### 12.5 Settings

Everything is in `.env.example`; with nothing set the server runs on the local simulator with the rule-based brain.

| Need | Settings |
|---|---|
| Always on a live server | `CLOCK_MODE=real`, `STORE_KEY`, `PUBLIC_BASE_URL` (Twilio signatures and every link), `TRUST_PROXY` (the real proxy count), `HOST` (default `127.0.0.1`; put a proxy in front), `PORT` (default 4400), `DATA_DB` |
| WhatsApp | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, `ALLOWED_WHATSAPP_NUMBERS` (numbers, or `*` for everyone signed up), optional `TWILIO_WHATSAPP_JOIN_TEXT` |
| WhatsApp templates | `WA_TEMPLATE_<NAME>_<EN_GB or EN>`: one Content SID per template and language (33 templates x 2, plus `WA_TEMPLATE_WAITLIST_WELCOME_EN_GB` and `_EN`: 68 settings). Names are in `docs/whatsapp-templates.md` and `.env.example`. |
| iMessage | `LOOPMESSAGE_API_KEY`, `LOOPMESSAGE_WEBHOOK_SECRET`, `LOOPMESSAGE_HANDLE`, `ALLOWED_IMESSAGE_NUMBERS` (numbers, or `*`), optional `LOOPMESSAGE_SENDER`, `LOOPMESSAGE_CAN_INITIATE` (1 = the sender has the paid "init conversations" option) |
| Public sign-up | `SIGNUP_ALLOWED_ORIGINS` (the marketing site's origin), `SIGNUP_PAGE_URL`, `WAITLIST_PAGE_URL` (else `PUBLIC_BASE_URL` + `/waitlist`) |
| Banks | `BANK_TOKEN_KEY`, `TRUELAYER_CLIENT_ID`, `TRUELAYER_CLIENT_SECRET`, `TRUELAYER_REDIRECT_URI`, `TRUELAYER_ENV` (`live` for real banks), `MONO_SECRET_KEY`, optional `BANK_PROVIDER_<GB|NG>` |
| Billing | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PORTAL_RETURN_URL` (optional), `PRICE_NG_MONTHLY` (optional now: the default is ₦6,000), `LAUNCH_DATE` (an ISO day; unset = the beta), `EARLY_ACCESS_BUYERS_FILE` (optional; where the founders' buyers CSV is). With `STRIPE_SECRET_KEY` the server also refreshes that CSV from Stripe every 10 minutes (`FOUNDERS_REFRESH_MS`, a constant, not a setting) and pauses a founder's live subscription, so the key needs read access to Payment Links, Checkout Sessions and Charges and write access to Subscriptions. |
| Before the beta opens | `WAITLIST_MODE=1` (holding mode, section 5.6: one holding reply per number, no accounts from the public sign-up, "delete my data" actioned) |
| A model | `OPENAI_API_KEY` (`OPENAI_MODEL`, `OPENAI_REASONING_EFFORT`), `ANTHROPIC_API_KEY` (`ANTHROPIC_MODEL`, `ANTHROPIC_EFFORT`), `GEMINI_API_KEY` (`GEMINI_MODEL`), `LLM_PROVIDERS` |
| Run 7 features (all off unless exactly `1`; section 15.1) | `SEARCH_ENABLED`, `MEDIA_ENABLED`, `BASKETS_ENABLED`, `SPLIT_ENABLED`, `CATEGORY_PLAN_ENABLED`, `SCREENSHOT_ENABLED`; `PARALLEL_API_KEY` (set only in the host's own environment, never in a file in git); the search limits `SEARCH_PER_PERSON_DAY` (5), `PRICE_LOOKUPS_PER_PERSON_DAY` (20) and `PARALLEL_DAILY_CEILING` (500): a plain whole number overrides the default, `0` turns that kind off, anything else keeps the default (`searchLimits`, `src/features.ts`). `EVAL_SEARCH_MAX_REQUESTS` is read only by `npm run eval:search`, not by the server. |
| Analytics and health | `ANALYTICS_KEY` (16 or more characters; else derived from `STORE_KEY`), `GIT_SHA` (or `SOURCE_VERSION` or `COMMIT_SHA`) |
| Demo and panel only | `SIMULATOR=1`, `ADMIN_SECRET`, `ALLOW_TEST_PAY`, `START_AT` (virtual clock start) |

`.env` is git-ignored. Never print or commit it.

### 12.6 Commands

`npm run typecheck`, `npm test` (vitest), `npm run e2e` (the scripted-week demo; rewrites `out/demo-*.md` and `out/guard.log`), `npm run migrate:json`, `npm run backup`, `npm run metrics`, `npm run eval:replies` (the reply-quality check, section 1.3; with a model key it makes 12 model calls), `npm run eval:search` (run 7: the live search check, `scripts/eval-search.ts`: 12 product finds and 20 grocery items, at most `EVAL_SEARCH_MAX_REQUESTS` Parallel requests, default 60 and never above 150; it makes real calls, so run it only on purpose), `npm run eval:plan` (run 7: offline; the category plan against the naive plan for the demo people and fixture histories), `npm run waitlist:welcome` (section 5.6; a dry run unless `-- --send`; stop the server first), `npx tsx scripts/early-access-buyers.ts` (writes the founders' buyers CSV from Stripe by hand, section 9.7; the running server does the same by itself), `npm run tunnel` (cloudflared). `scripts/run-sandbox.sh` runs the server on port 3000 with the TrueLayer and Mono sandbox keys and refuses to run with anything that is not a sandbox key.

---

## 13. What is measured

### 13.1 Events

`src/analytics.ts`: one function, `track`. Twelve events: `signed_up` (flow: `bank` or `demo`), `bank_linked` (provider), `first_budget_sent`, `question_answered` (kind), `inbound_message`, `review_sent`, `trial_ended`, `paid` (whole days from sign-up), `cancelled` (at period end or not), `stopped`, `started`, `deleted`. Each carries a pseudonymous key (HMAC of the user id; `ANALYTICS_KEY` or derived from `STORE_KEY`), country, app and time, plus only the properties listed in `EVENT_PROPS`, each a plain word, whole number or boolean. Never a message, amount, name, number, email, token, bank or merchant name, or provider id. Once-only keys (hashed) stop a retry, a replay, a duplicate webhook or a restart counting twice. An analytics failure is caught and never changes what the person sees. Events are kept in the database's `events` table (in memory for the JSON store).

Counted where recorded: `review_sent` also counts a review that later fails at Twilio or in the iMessage pacer (a send that certainly did not go is excluded: stopped, unverified, `no_window`, `no_template`, `template_cap` or a provider's no, `refused`; section 3.7, `wasRefused`); `inbound_message` counts every inbound text; a full refund does not count as `cancelled` (question 65).

### 13.2 The two metrics

`npm run metrics` (`src/metrics.ts`, `scripts/metrics.ts`) reads the events only (no user record, no key, no lock) and prints:
- **Activation**: of bank-flow sign-ups whose `ACTIVATION_DAYS` (7) have closed, the share who linked a bank (`bank_linked`) and were sent their first budget (`first_budget_sent`) within those days. People still inside the window are not counted as failures.
- **Week-2 reply rate**: of people who texted Stash in days 0 to 6 after sign-up, the share who texted in days 7 to 13. Only people whose second week has closed count. "Active" means "sent at least one text" (question 63).

---

## 14. What is still open

### 14.1 Owner questions

The numbered run-7 questions below retain their original wording as history. Answers from 12 November and current unresolved decisions are recorded in `reports/OWNER-QUESTIONS.md`; implemented run-8 behavior is described in section 15.10.

Every open question, once. The numbers are stable because other files cite them: a question dropped as settled leaves its number unused (section 14.5), the questions found in Phase 8 are 69 to 107, the final review's are 108 to 110, and the ones raised by building the owner's decisions of 11 Nov 2026 are 111 to 117, and run 7's (12 Nov 2026) are 118 to 183 (R7 below is run 7, with the task that raised it). The tag at the end says where it came from: P0, P1, P3, P4, P5, P6 are the question number in that phase's report; Phase 2 has three lists, P2a (run 1), P2b (run 2) and P2c (run 4, "new in run 4"); P8 is Phase 8 (run 5), with the task that raised it (8.1 to 8.9) or A to F for the assumptions built from the owner's nine answers (`docs/stash-assistant/BUILD-LOOP-RESUME-3.md`); D11 is the build of the owner's decisions of 11 Nov 2026. Defaults are what the code does today; each is one named constant or function, so a change is small.

**Messages and the daily rule**
1. Daily-cap defaults (P0 4 to 7, P1 3): the free-week notice, the Sunday review, a promised event text and the subscription reminder share the day's one message as in 3.7 (the review carries the free-week line on Sundays; a promised event line rides on that evening's message, or goes first thing next morning). Confirm?
3. Time zone: the banking country beats the phone prefix, and the zone is re-derived on every load, so a zone chosen by hand would be overwritten (`timeZoneFor`; P1 2). Fine while there is no zone setting?
4. An event saved quietly after 18:00 for tomorrow now gets a 20:30 line that nothing used to send (P1 5). Keep?
5. Grace window 45 minutes (`SLOT_GRACE_MINUTES`; P1 6). Longer for free-week messages?
6. Late pay-link wording `trialLinkLate` (P1 4).
7. Reply length: product aim one or two sentences, guard allows 3 (`MAX_REPLY_SENTENCES`; P4 9).
8. Answer window `OPEN_QUESTION_MS` 30 minutes (P4 1).
9. Undo window `UNDO_WINDOW_MS` 24 hours; bank rows dated yesterday cannot be corrected by text (P4 4).
10. "that's income not spending" only takes the item out of spending; ask what it was? (P4 5)
11. "Not a spend" replies log nothing; offer to note a bill instead? (P4 3)
12. The shortfall question repeats the welcome's first sentence; should "1 Yes" ask for an amount? (`shortfallQuestion`; P4 2)
13. When an item does not fit, the reply names only what is left, not the price or the amount over (P4 8). Reword?
14. Memory: "hosting a party" and "probably going out friday" save nothing (P4 6); "no drinks for me saturday" after a plain "going out saturday" keeps the plan (P4 7). Right?
15. The welcome no longer lists which pay is counted or each bill (still in "how did you work that out"); the goal's "Done, it's on" and "you can set one anytime" are no longer sent while linking (P6 8, P6 10). OK?
16. Two or more variable pay streams: "yes, or one by one" rather than splitting a typed total (P6 9). Right?
17. Wording to confirm: "You're already set up. Just text me anytime." and whether to send it at all (`alreadySetUp`; P3 6, P5 11), the text-first line (`TEXT_FIRST_LINE`; P3 5), the opt-out and back-on lines, the delete ask, "price coming soon" (P5 11; now only for a country with no price at all, and none is in that state), and the one-time "link your bank once more" text (P2a 7).

**Models**
18. Should a failed OpenAI reply fall back to another model? Today no: one provider unless `LLM_PROVIDERS` is set (P0 1).
19. Is `claude-opus-5-5`, effort low, 15 s, the model you want for short replies (P0 2)?

**Bank data and money**
20. A lost or changed `BANK_TOKEN_KEY` pauses those users and logs one operator line; should they eventually count as consent ended and get the re-link text? (P2a 1)
21. Two lookalike payments for one cash log: Stash stays silent and keeps both. Ask about the nearest one? (P2a 2)
22. An unanswered "is that the £12 Pret from your bank?" leaves the person not told that day that it put them over (P2a 3). OK?
23. The "no" reply to that question runs to three sentences when the week goes over (P2a 4). OK?
24. `SIMULATOR=1` may store a `plain.`-prefixed credential when the key is empty (P2a 5). OK?
25. `ACCOUNTS_GONE_DAYS` = 3 and the 90-day read cap (`MAX_SYNC_WINDOW_DAYS`) (P2a 6).
26. A payment that only says "CREDIT CARD", or names an issuer Stash does not know, waits for a credit (counted late, never a false alert); a card payment whose credit never comes lands in a week whose review has already gone out (P2a 9).
27. Two different "J SMITH"s share one remembered answer (P2a 10).
28. The conservative rule: uncertain money out counts as spending, uncertain money in does not count until answered (P2a 11). Confirm?
29. Bank and card-brand employers with no SALARY wording wait for an answer (P2b 1). Keep?
30. "REVOLUT LTD SALARY" and "COINBASE UK LTD PAYROLL" count at once (the firm's own LTD meets the company-marker rule) (P2b 2). OK?
31. Freelance estimate: second-lowest of the last 6 full months, lowest with 3 or 4 (P2b 3). OK?
32. A yearly bill seen only once stays ignored; detecting it needs a new question (P2b 4). Wanted?
33. Several one-off pay credits within 45 days each get their own question, one at a time (P2b 5). OK?
34. A ₦ amount from a £ person (or £ from ₦): log nothing and ask them to resend, or offer to convert? (`currencyMismatch`; P2c 1)
35. Naira thresholds (`THRESHOLDS`, about 2,000 times the pound value) (P2c 2).
36. Naira rounding: whole naira today; round to ₦100 or ₦500? (P2c 3)
37. Amounts under ₦10 still show kobo ("₦4.50"; pinned by `test/linking.spec.ts`). Whole naira? (P2c 4)
38. Should "N500" mean naira for a naira person? (P2c 5)
39. OPay, Kuda, PalmPay and Moniepoint credits held with one question (P2c 6). OK?
40. Fidelity, Keystone and Polaris matched only with "BANK" after them (P2c 7). OK?
41. `amount_cap` refuses spends and goals above £1,000,000, which were accepted before (P2c 9). OK?
42. `PROMOTION_MIN_USERS` = 3; should a bank-verified person count for more? (P2c 10)

**Billing, stopping, data**
44. CANCEL is the billing word, not an opt-out; the STOP list is stop, stopall, unsubscribe, quit, end, "opt out", "stop texting me", "leave me alone" (P5 1). OK?
45. `DELETE_CONFIRM_WINDOW_MS` = 10 minutes (P5 2).
47. Should delete also clear the paid-waitlist and early-access buyer files (P5 4)?
50. The pay link rides the first Sunday review inside the free week (a Saturday sign-up gets it 6 days before the end) (P5 7). Confirm?
52. A subscription cancelled at once in Stripe keeps access until the period end it carries. Cut off at once? (P5 9)
54. Rate limits (sign-up 3 an hour per phone, waitlist 5, inbound 30 a minute) (P3 3); token lifetimes (link 24 h, re-link 7 days, pay 14 days) (P3 7); send timeout 10 s, not 15 (P3 10).
55. A bad Stripe signature returns 400 (Stripe's convention), not 401 or 403 (P3 4). Keep?
56. Local dev now needs `SIMULATOR=1` and `ADMIN_SECRET` to see the panel (P3 2). OK?
57. Should a re-sign-up be allowed to fix a mistyped name or email on a pending (never-texted) account? Today it cannot (since task 8.2 a re-sign-up with a different name or email clears both on an account with nothing at stake, question 87), and a typed email goes to Stripe and Mono (P3 8).
58. WhatsApp users from before the trust rule who never texted Stash get nothing until they text (P3 9). OK?
59. Live logs now go to stdout. Right for the host? (P3 11)

**Storage, measuring, templates**
60. An unreadable or corrupt database (or `state.json`) makes the server refuse to start; the old JSON store set it aside and started empty (P6 1). OK?
61. Where is `STORE_KEY` backed up? Losing it makes the database unreadable (P6 2).
62. The 60-second flush for changes not followed by a save (P6 3).
63. `ACTIVATION_DAYS` = 7, and "active in week 1" read as "sent at least one text" (P6 4).
64. After a delete, the person's earlier analytics events stay under a key nothing maps back to. Wipe them instead? (P6 5)
65. Should a full refund count as `cancelled`? Today it does not (P6 6).

68. What still leaves for a model provider (section 1.3, after task 8.4): the first name; the plans and facts Stash remembers (listed in 8.4; sent with every reply and classify call); goal and bill names; the last 8 messages (4 for afford and classify, 2 for a likely spend log) with emails, phones and account-like numbers masked and the bank names of people replaced; and, for a new shop that may go to the labelling call (a company, a direct debit or a proven card payment), its raw bank text, or for a person-shaped card payment its cleaned name. Payments to or from a person and anything with an account number never go. Is that acceptable under the privacy policy? (Found while writing this file; partly settled by owner decision 5 and task 8.4.)

**Phase 8: the assumptions built from the owner's answers** (each is one named constant or function; the decisions are in `BUILD-LOOP-RESUME-3.md`)
73. E (P8): the morning reminder is a second message that day only when it carries something important, otherwise it is that day's one message (`reminderImportance`, `CAP_EXEMPT`, `capExempt`, section 3.7). Right?
74. F (P8): "automatic access" means a founder is let in the moment they sign up or text from their phone; Stash never messages them first, except the one welcome of `npm run waitlist:welcome`. Should Stash also email buyers an invite when the beta opens?

**Phase 8, task 8.1: WhatsApp window and templates** (each default is a named constant in `src/transport/templates.ts`)
75. P8 8.1: outside the window at most one template a day, carrying the lead part only (`MAX_TEMPLATES_A_DAY` = 1, `OUTSIDE_WINDOW_CARRIES`); a promised event or subscription text can then wait a day. Keep?
76. P8 8.1: every template whose button opens the pay page is submitted as MARKETING (`PAY_LINK_CATEGORY`; seven at this commit: `stash_trial_pay_link`, `stash_trial_ended_link`, `stash_founder_pay_link`, `stash_founder_ended_link`, `stash_payment_check`, `stash_subscription_ended`, `stash_refund_ended`), everything else UTILITY. Or submit them as UTILITY and accept Meta's re-categorisation?
77. P8 8.1: the weekly recap template carries the headline and next week's amount, ending "Reply to this message for the full recap."; the full review follows once they reply. Right wording?
78. P8 8.1: an `en_GB` set and an `en` set for `+234` numbers (`TEMPLATE_LANGUAGES`, `EN_PREFIXES`), or one set for everyone?
79. P8 8.1: a template send that times out uses the day's template and the day's message (it may have gone; only a provider's no gives them back). Keep?

**Phase 8, task 8.3: billing, founders, launch**
80. P8 8.3: founders are read only from the buyers CSV of the early-access Payment Link (`data/early-access-buyers.csv`, which the server refreshes from Stripe, 9.7) and `paidAt`-only records. Should paid entries in `data/waitlist.json` (the `/waitlist` page's own file) count as founders too?
81. P8 8.3: the manual-cancel operator line carries the Stripe subscription id (the only handle left after a delete). Fine in the logs?
83. P8 8.3: a founder who joins so late that their own free week ends after the founder end is told "free founder months end tomorrow" about what is really their own free week (`founderClock`, `lc.founderEndsTomorrow`). Reword for them?
84. P8 8.3: a Stripe 404 on cancel counts as already cancelled (`cancelSubscriptionNow`). Right?

**Phase 8, task 8.2: public sign-up and the open allow-list**
87. P8 8.2: `CLEAR_DISPUTED_SIGN_UP` = true clears the name and email when a second sign-up for a never-texted number disagrees, only when nothing is at stake (no payment, subscription or linked bank). Keep?
88. P8 8.2: the wording of the new lines: `signUpFirst`, `waitlistFirst` (`src/copy/replies.ts`) and `betaSignupNote`, and the waitlist and holding lines in 5.6 (the lines added on 11 Nov 2026 are questions 114, 115 and 117).
89. P8 8.2: the form's `country` only normalises the phone number (`signupPhone`); it does not set the bank country. Fine?
90. P8 8.2: `SIGNUP_PAGE_URL` unset means a number with no account gets no line at all (and `WAITLIST_PAGE_URL` unset, with no `PUBLIC_BASE_URL`, the same for the waitlist line). Right?

**Phase 8, task 8.4: what goes to the AI service**
91. P8 8.4: "can I afford it" replies no longer get money in or the waiting question, and only the last 4 messages (`contextForPrompt`, `THREAD_TURNS` in `src/brain/prompt.ts`). Is the quality still right?
92. P8 8.4: no Claude prompt-cache markers are set (the order of the prompt allows caching; nothing asks for it). Add them if Claude is the main model?
93. P8 8.4: owner decision 6 is kept (`AI_PERSON_SHAPED_CARD_EXEMPTION` = on): a two-word name on a proven card payment is shared in the library and may be sent, as its cleaned name, to the labelling call (replaces question 43).

**Phase 8, task 8.5: the morning reminder**
94. P8 8.5: `WEEK_NEARLY_GONE_SHARE` = 0.1: "about to be over" means at most a tenth of the week's amount is left. Right share?
95. P8 8.5: a plain reminder plus a promised part can make two messages on predictable days (Sundays, free-period steps: `promisedAfterPlainReminder`), which is looser than assumption E. Keep, or make the promised message wait a day?
96. P8 8.5: a pay-landed text that cannot go that day waits for the next morning's reminder (`heldPayParts`, two days at most). Fine?
97. P8 8.5: `stash_daily_morning_why` takes a whole sentence as one variable (`reminderWhy`), which Meta may refuse; until it is approved an important reminder outside the window does not go. Submit it, or one template per reason?

**Phase 8, task 8.6: spend sentences**
98. P8 8.6: "the night before" (and other days) are another day: nothing is logged and one line says so, rather than asking which day.
99. P8 8.6: `GLUED_AMPERSAND_RULE`: "£20&£10" still logs £20, not asks like "£20 and £10". Keep?
100. P8 8.6: "got £20 for my phone" counts as money in (an occasion or a thing sold ending the phrase); longer phrases ask. Keep?

**Phase 8, task 8.9: waitlist holding mode**
101. P8 8.9: `npm run waitlist:welcome` needs the server stopped (the database allows one process). Acceptable, or a route on the running server?
102. P8 8.9: the welcome run has two outcomes beyond the owner's list, `unsure` (no answer: never retried) and `quiet_hours` (a re-run later sends it).
103. P8 8.9: START stays silent in holding mode (any text after STOP gets nothing).
104. P8 8.9: buyers who opted out are left out of `data/waitlist-unreached.csv` (so the owner does not email them).
107. P8 8.9: the ledger key is an unsalted SHA-256 of the number (`numberKey`), so a leaked ledger could be checked against a list of numbers. Add a secret salt?

108. P8 final review: a plain morning reminder followed by a promised part (Sunday review, free-period step, plan text, subscription reminder) makes two messages that day, looser than assumption E ("otherwise it is that day's one message"). `promisedAfterPlainReminder` / `plainReminderDay` in `src/scheduler/scheduler.ts`. Keep, or hold the reminder when the promise is already known at 08:30?
110. P8 final review: names of other people the person types themselves ("lent John Okafor £20") reach the model as typed (only phones, emails, account-like numbers and bank-text names are masked). Mask typed names too, at some cost to reply quality?

**The owner's decisions of 11 Nov 2026: what building them left open** (each default is one named constant or function)
111. D11: nothing is messaged to a founder whose subscription Stash pauses for the founder period, or when it resumes (`settleFounderPause`). Should Stash tell them, and in what words?
112. D11: a paused founder is resumed only when positively no longer a founder (the buyers list holds other people and not them); on an EMPTY buyers list nobody is resumed and the pause stays (`founderPausePlan`). And the pause voids the period's invoices rather than crediting them (`pause_collection[behavior]=void`), retried every 6 hours on failure (`FOUNDER_PAUSE_RETRY_MS`). Right?
113. D11: the founders list is refreshed every 10 minutes (`FOUNDERS_REFRESH_MS`), so a new buyer can wait about that long; and an empty answer from Stripe never replaces a list that has buyers (`refreshFounders`, `kept_empty`), so "every buyer refunded" needs the by-hand script. Right?
114. D11: the holding-mode sign-up note (`waitlistSignupNote`) goes in the answer's `beta` field and adds the waitlist address when one is set; the answer also carries a generic `holding` state and waitlist URL. The website shows the holding note with **Join the waitlist**, hiding the chat instruction. Keep the note's words?
115. D11: holding-mode delete, a number with no account: the words of `WAITLIST_DELETED`; a number whose ledger entry is already only the opt-out gets no confirmation; a confirmation the provider refuses is not tried again. And a number with an account that asks and then says no is still opted out of holding texts. Right?
116. D11: a delete OUTSIDE holding mode leaves the number's holding-ledger entry (10.4), and no delete touches `data/waitlist.json` or the buyers list (question 47). Cut the ledger entry down there too?
117. D11: the founder's first-message line (`introFounderLine`: "You have early access, so Stash is free until three months after launch, no card needed." / "…free until 15 April 2027…"), and that a founder whose own free week ends on or after the founder end gets the normal "7 days free" line (`founderIntro`). Right words?

**Run 7 (12 Nov 2026), Phase 9: foundations** (R7 is run 7; the number after it is the task; each default is one named constant or function)
118. R7 9.2: Tesco Express and Tesco Extra share one shop key (`TESCO`). Separate keys?
119. R7 9.2: Two different receipt Clubcard prices for one item: the higher is shown, so a saving is never overstated. Right?
120. R7 9.2: Personal words in a typed item label ("Milk for Sarah") are allowed (phones, emails, links, account numbers and postcodes are refused); a typed label is only shared once two people type the same key. Tighter?
121. R7 9.3: "forget Tesco" and "forget everything" keep "stop asking about Tesco"; there is no "you can ask about Tesco again". Add one?
122. R7 9.3: "forget everything" also removes saved bank details. Right?
123. R7 9.3: Ignores count across a question's family for good (two ever). Reset after an answer?
124. R7 9.3: "I have a clubcard but it's my mum's" saves has-Clubcard. Acceptable?
125. R7 9.5: Comparison sites for grocery prices: only trolley.co.uk (`GROCERY_COMPARISON_DOMAINS`). Others?
126. R7 9.5: Grocery prices are UK only (11 grocers, `GROCERY_SHOPS`). A Nigerian grocer list?
127. R7 9.5: "around £50" is a suggested cap: enforced on results, never sent to Parallel. Send it?
128. R7 9.4: When a photo cannot be read but the message has words, only the words get a reply. Add a note about the photo?
129. R7 9.5: A bare first name with no cue ("find jake headphones") can still reach Parallel; the person's own and their contacts' first names are removed from the query. Enough?

**Run 7, Phase 10: search, the basket question, receipts**
130. R7 10.1: Find results: adult items are blocked; weapons, vapes, alcohol and gambling products are searched like any other. Block more?
131. R7 10.2: The basket question lives for the visit day and the next (`BASKET_QUEUE_DAYS` 2); the naira habit floor is ₦16,000. Right?
132. R7 10.3: A receipt whose lines fall short of the total by a tax-shaped gap is refused; the app offered "add as tax". Same here?
133. R7 10.3: Receipts need only `MEDIA_ENABLED`; reconciled receipt prices are shared at once. Right?
134. R7 10.4: A typed price shows "(you said)" rather than "about". Right?
135. R7 10.4: Up to 6 items searched per basket (`BASKET_SEARCH_MAX`); "cheaper elsewhere" needs £1 / ₦2,000 and 15%. Right?
136. R7 10.5: Find page reads time out at about 10 s, which lost 9 of 12 live product pages. Allow longer (the reply already comes as a second message)?
137. R7 10.5: Add a model key for the assistant so the live price check can run in full (about 60 Parallel requests)?

**Run 7, Phase 11: split a bill**
138. R7 11.3: Anyone holding the group link can tap "I've paid" for any name; a claim is never money in. Keep?
139. R7 11.3: If the person texts STOP, should their open request pages stop working? Today they keep working until cancel, 60 days, or all paid.
140. R7 11.3: `SPLIT_PAGE_PER_IP` 30 a minute. Right?
141. R7 11.3: Should Cash App (a dollar rail) be on the allow-list for pound and naira users?
142. R7 11.1: The 10-person limit includes the person; friends' shares round down, the person carries up to n-1 pence; naira splits in whole naira. Right?
143. R7 11.1: Family words ("split £60 with mum") are never read as names, so such a split is not saved. Right?
144. R7 11.1, 11.4: For a person with no linked bank, "Jay paid me" only marks the share paid; their spending is unchanged. Right?
145. R7 11.1: "I owe Jay £20" (money the person owes) is not built. Wanted?
146. R7 11.4: With a linked bank, Stash waits 24 hours after "I've paid" before asking "Has it arrived?" (`SPLIT_CLAIM_WAIT_HOURS`). Right?
147. R7 11.4: A "came in" note waits at most 7 days for a message going out anyway, then is dropped (`SPLIT_NOTE_DAYS`). Right?
148. R7 11.2: The bank's full account number is kept sealed from link time until the person says yes to using it. Acceptable?
149. R7 11.2: The read-back shows only "the account ending 4821", not the account name. Show the name too?
150. R7 11.2: After a "no" to using the bank's account, a re-link offers it again. Right?

**Run 7: the defaults the brief fixed, and what the code comments marked as owner questions** (151 to 172 from the brief and the code comments; 173 to 183 are what the Phase 12 and 13 reports raised that was not already asked here, renumbered; questions the reports repeated are merged into 166 to 171)
151. R7 brief: May searched (Parallel) prices be shared or reused? Parallel's Customer Terms 2(b)(i) say no. Default: no (`SHARE_SEARCH_PRICES` = `false`, `SEARCH_REUSE` = `'off'`); receipts and typed prices are shared. Ask Parallel in writing, with the data agreement and UK addendum still owed.
152. R7 9.2: Should a deleted person's receipt prices leave the shared book? Default: their key is removed from every row, a loyalty price is rebuilt from who is left, and a row with no contributor left is deleted (`forgetUser`).
153. R7 9.2: How many people must agree before a typed price is shared, and how long is a price current? Default: 2 (`TYPED_PRICE_MIN_PEOPLE`), 30 days (`PRICE_FRESH_DAYS`; older shows as "last seen"); a reconciled receipt is shared at once; a searched page copy counts only if at most 1 day old (`MAX_COPY_AGE_DAYS`).
154. R7 10.2: How often may Stash ask what was bought? Default: one basket question a week for all shops (`BASKET_ASKS_PER_WEEK`), the same shop at most every 14 days (`BASKET_ASK_GAP_DAYS`), stopped after 2 ignored asks.
155. R7 10.2: What makes a repeat shop "hurting the budget"? Default (`habitMatters`): its weekly cost is at least 10% of the week (`HABIT_SHARE_MIN`), or the visit took the day over, or the week is over or tight. "Its category is over target" is built but not yet passed in by the question's caller.
156. R7 9.4: Keep receipt photos? Default: no. Only the shop, day, total and items are kept; bytes live in memory for one call.
157. R7 9.4: Is sending receipt and bank-screenshot photos to the AI provider acceptable under the privacy policy? Built, flag off (`MEDIA_ENABLED`); the policy needs updating before it is switched on.
158. R7 9.5: Search limits. Default: 5 finds and 20 item lookups a person a day, 500 Parallel requests a day in all (`SEARCH_PER_PERSON_DAY`, `PRICE_LOOKUPS_PER_PERSON_DAY`, `PARALLEL_DAILY_CEILING`).
159. R7 10.1: Affiliate links on search results? Default: none.
160. R7 10.1: Search results longer than 600 characters? Default: yes, up to 900 for a find only (`FIND_LIMIT`).
161. R7 11.2: A real pay-by-bank link (money moved by a provider)? Not built: the link is a page that shows how to pay. A true payment link needs a regulated provider and an owner decision.
162. R7 11.2: Which pay links are allowed? Default: the seven hosts in `PAY_LINK_HOSTS` (`monzo.me`, `paypal.me`, `revolut.me`, `wise.com/pay`, `cash.app`, `paystack.com/pay`, `flutterwave.com/pay`).
163. R7 11.1: Split limits. Default: 5 a day, 10 people, £2,000 / ₦2,000,000 (`SPLITS_PER_DAY`, `SPLIT_MAX_PEOPLE`, `SPLIT_MAX_MINOR`).
164. R7 11.1: Splitting a receipt item by item on the page? Not built: equal or typed amounts only (the maths is ported).
165. R7 12.3: May Stash change the plan by itself for small changes? Default: no, every change needs a yes.
166. R7 12.3: Which goes first in the Sunday review: money question, suggestion, leftover offer? Default: in that order. Should that order also hold when no suggestion is due? (12.3)
167. R7 13.2: Should "£120 until the 15th" become the budget? Default: no, an answer only (`runwayTurn` stores nothing). It runs under `CATEGORY_PLAN_ENABLED` and has no flag of its own; should it?
168. R7 13.2: "Until the 5th" said on the 10th means the 5th of next month (`ROLL_PAST_ORDINAL_TO_NEXT_MONTH`), and a month and day within 92 days is next year (`NEXT_YEAR_WITHIN_DAYS`). Confirm, or ask?
169. R7 12.1: A budget by category needs 4 full weeks of history (`PLAN_MIN_WEEKS`; the brief said 8 to 12 weeks) and reads the latest 12 (`PLAN_WEEKS`). 4 or 8 as the minimum? (12.1)
170. R7 12.2: The words read as categories ("going out", "groceries", "takeaway", "fuel"; `CATEGORY_WORDS`). Add drinks, gym? Is "drinks" Food or Entertainment, and where does "gym" go? (12.2)
171. R7 13.1: A screenshot row is added only at confidence 0.5 or more (`MIN_ROW_CONFIDENCE`), and a bill, subscription, rent or savings row is left out (the plan already sets bills aside). Right?
172. R7 doc: Should `basket_ask`, `split_nudge` or `plan_suggest` ever go outside the 24-hour window as WhatsApp templates? Default: no, inside the window only (`KIND_RULES`); draft texts are in `docs/whatsapp-templates.md` section 7.
173. R7 12.1: Accuracy bar. Across 50 draws the category plan is at parity with the plain long-run average over 20 weeks (median ratio 1.00, range 0.85 to 1.13), and better for a lumpy shopper over the next 4 weeks and on a one-off spike; the original bar "never worse than naive over 4 weeks" was replaced because 4 weeks of synthetic data is noise. Is that the bar you want?
174. R7 12.1: `EARN_MARGIN` 0.95: a noisier forecasting method must beat the steadier one by 5% to be used. Right?
175. R7 12.2: With no plan saved, "how's food" is answered as before. Suggest building a plan instead?
176. R7 12.2, 13.2: A bare "£120 until Wednesday" said on a Wednesday asks which Wednesday instead of logging a spend. OK?
177. R7 12.3: Save income and bills with the plan, so a new goal does not trigger a rebuild suggestion (today the rebuild reason reads the weekly figure)?
178. R7 12.3: The suggestion floor is £5 / ₦10,000 (`SUGGEST_MIN_CHANGE`), with 5% of the week (`MATTERS_SHARE`). Right?
179. R7 12.3: Should an ignored suggestion be snoozed, rather than coming back every Sunday? (Only a no or a yes snoozes today.)
180. R7 12.3: A gig worker whose weekly figure swings gets a rebuild suggestion most fortnights. Suppress it for variable income?
181. R7 13.2: Runway counts the end day (a lower daily figure, so Stash never promises more than the money allows). Count to the day before instead?
182. R7 13.1: Screenshots add only today's and yesterday's rows (yesterday when it is a counted day). Allow earlier counted days of this week?
183. R7 13.1: A typed log of the same amount within 3 days that names no shop leaves a screenshot row out as "may already be counted", so a real second spend can be lost unless typed. Ask instead?

**Security run (16 Nov 2026).** Numbered from 203: 184 to 191 are already used in `reports/OWNER-QUESTIONS.md` (run 8) and 192 to 202 hold the owner's run 10 answers there. The security branch numbered these 192 to 223; each moved up by 11 when it was merged with run 10 (16 Nov 2026). Brief: `docs/stash-assistant/SECURITY-BUILD-BRIEF.md` section 5 (letters in brackets). The default is what is built.

203. S A1: Parallel's standard terms let it train on search words that are not linked to a person. Keep search with honest wording ("your messages and bank data are never used to train AI"), or hold search until Parallel signs a no-training agreement? Default: keep, with that wording.
204. S A2: Which providers go on `CONFIRMED_PROVIDERS`? The brief's default is `xai` only (`parallel` only after 203). In code the list is EMPTY until you set it: with `PROVIDER_GUARD=1` and nothing set, no model and no search is called (replies come from rules and templates). Set `CONFIRMED_PROVIDERS=xai` before turning the guard on.
205. S B1: Move the keys to a key service later? Needs a cloud account and one approved dependency. Default: not built.
206. S B2: Where do off-server backups go? Today they stay on the server's disk for 30 days unless copied by hand. Default: unchanged; the runbook says to copy them.
207. S C1: The wording of the safety replies (S6.2), the scam line (S6.3), the change notices (S6.4), the Face ID, private-mode and quiet-number lines (`src/copy/security.ts`). Default: the brief's wording.
208. S D2: A quiet number with no Face ID and no bank is offered a fresh start, and YES removes the old record. Built: the YES must come within 10 minutes (`DORMANT_FRESH_START_MS`), and the offer is never made to anyone with billing (a payment on file, a subscription record or founder months: they get "try again later" and the record is kept). Right?
209. S D3: Add an email sender so notices also go to a second channel? Default: no.
210. S D4: Pay for SIM-swap checks on quiet numbers? Default: no.
211. S D5: Is the risky list right (`RISKY_ACTIONS`: replacing payback details, export, removing Face ID, private mode off, a quiet number coming back)? Balances stay in chat unless the person turns private mode on. Default: yes.
212. S D6: The "Protect your account with Face ID" button on the bank-link page, with "Not now". Right place and wording? Default: yes.
213. S D7 (deferred by the owner, not open): the final web address must be settled before `WAITLIST_MODE` is turned off, because passkeys are tied to it (`docs/security-runbook.md` section 10). Built and tested on the demo address with `PASSKEY_ALLOW_TEMP_DOMAIN=1`; the refusal on temporary addresses stays.
214. S E1: Keeping times: message words 30 days, bank rows 400 days, lapsed people 90 days (`MESSAGE_TEXT_KEEP_DAYS`, `BANK_ROW_KEEP_DAYS`, `LAPSED_DELETE_DAYS`). Confirm each.
215. S E2: Should `STOP_BANK_ENABLED` become the only behaviour (a stopped person's bank is never read)? Default: left as a switch.
216. S4.5: Plaid and TrueLayer may give the same bank account a new id after a new consent, so a quiet number proving itself by signing in to its bank again can stay quiet (the safe direction: refused, nothing shown). Accept the same sort code and account number as proof? Default: no, the account id must match one the record holds.
217. S2.2: A secret and a spend in one message ("pin is 4821, spent 12 on lunch") gets two lines: the fixed "don't send me that" line and the spend reply. The spend is still logged. Right?
218. S2.2: "code" followed by digits counts as a secret, so a voucher or discount code typed with its number gets the fixed line and is not kept. Right? (Fail-safe direction.)
219. S2.2: A receipt line with an unknown capitalised word (which might be a person's name) is not shared to the price book, so fewer shared prices. Right?
220. S5.5: `npm audit --omit=dev` shows 3 moderate findings through `@fastify/static` 10.1.6 (glob GHSA-3g3m-2fjr-6pw4, minimatch GHSA-g3hv-75wg-m249). 10.1.11 clears them. Not bumped (no version bumps in this run). Bump?
221. S5.3: `WAITLIST_NOINDEX` (true) hides the waitlist page from search engines, as the brief puts `noindex` on every page. The waitlist page is the public landing page: should search engines see it? Default: hidden.
222. S1.3: With `SIMULATOR=1`, every bank and Stripe value must be a sandbox or test value or the server refuses to start. The Railway demo must keep sandbox/test values (it does today). OK?
223. S6.4: The first bank link at sign-up and a re-link get no change notice (only a second bank added or a bank removed, with `MULTI_BANK_ENABLED=1`). Add one?
224. S6.3: Scam line false alarms, accepted by default: "I moved my savings to a secure account at Monzo", "my nan asked me to buy gift cards for the grandkids", "the amazon driver asked for my code", "my bank told me to move my money into a fixed saver", "the police called about the burglary and I need to pay for a new lock" all get the line. Ordinary sentences with the words alone ("I keep my savings in a safe account", "I bought a gift card", "the shop asked for my discount code") do not. Narrow any pattern?
225. S6.1: `EXPORTS_PER_DAY` is 2 in a rolling 24 hours, counted at the ask and again at delivery. Right?
226. S4.3/S6.1: The export fallback for phones without passkeys (the bank re-link step, or the single-use link alone when no bank is linked) is not built: without Face ID there is no export. Build it?
227. Pre-existing bug, not fixed in this run: "show my transactions" throws in `spendListReply` (`src/brain/openChat.ts` near line 482, it destructures a null). It fails the same way at the base (44ac324c). Fix in a later run?
228. S5.4: Alert thresholds: `PASSKEY_ALERT_PER_HOUR` 20 failed Face ID checks across everyone, `DORMANT_FAIL_ALERT` 5 per quiet number, `WEBHOOK_SIG_ALERT_PER_HOUR` 20, `DEAD_TOKEN_ALERT_PER_ADDRESS` 30. Right?
229. S7.1 (found writing the runbook): there is no support tool on the live server. A person who lost Face ID while private mode is on can only "delete my data" and start again; a quiet number whose bank gives a new account id and who has billing can never prove itself. Build a support reset (owner-run, logged)? Default: not built.
230. S2.3 (provider terms read 16 Nov 2026): xAI's data processing addendum says personal data may only be sent through its zero-data-retention API. Is ZDR switched on for our xAI team? If not, either switch it on before real people, or the "xAI keeps 30 days" wording stays and we are outside xAI's DPA. Default: wording unchanged, flagged in docs/privacy-additions.md.
231. S2.3: Plaid's own end-user policy lists training AI systems and Plaid acts as an independent controller. The training promise is therefore worded "we never use your messages or bank data to train AI, and the AI service we send them to does not either" (not "nobody does"). Ask Plaid in the contract for a no-training term? Default: honest wording, no contract change.
232. S2.3: LoopMessage publishes no training statement and no self-serve DPA (US hosting). Ask LoopMessage for a DPA before iMessage goes to real people? Default: yes, an owner action.
233. S7.3 final review: the brief let "adding Face ID on the verify page" count as the check for someone who chose "Not now". Anyone who sees the link (a forwarded chat, another device) could then redirect payback details or export at once. Built instead (safe direction): a payback change or export needs an EXISTING passkey; a passkey added from chat or a risky link only counts after PAYEE_CHANGE_HOLD_MS (12 h), while one added on the bank-link success page (the bank sign-in proved the person) counts at once. Cost: someone without Face ID waits out the 12-hour hold for a payback change and cannot export the same day. Right?
234. S7.3: in private mode every question about a payment (including basket questions and split checks) becomes "Quick one about one of your payments. See it here, then reply in this chat: <link>", and "Got it" drops its note naming the payee. Right, or should some kinds stay plain? Default: all locked (src/lock/privateMode.ts).
235. S P3 (after owner answer 192, sending money): With Face ID on (`PASSKEY_ENABLED=1`), should a payment to a NEW payee need a Face ID check before the approval link is sent? Default built: no; the bank's own approval is the check.
236. S P4 (sending money, private mode): with private mode on, send money's own chat replies (the read-back of a saved payee: the account holder's name and last 4 digits; the approval link) go in clear, so whoever holds the phone can read them by starting a send and saying no. Should they go behind the Face ID link like other locked answers? Default built: no (they go in clear); the background "Sent: ..." status lines ARE hidden in private mode and for a quiet number.
237. S P4 (sending money, a new payee): built with `PASSKEY_ENABLED=1` and `SEND_MONEY_ENABLED=1`: saving a new person to pay adds one notice line ("A new person to pay was saved. Not you? Reply NOT ME."), NOT ME removes people to pay saved in the last 12 hours, and a name that looks like a saved one (or mixes alphabets in one word) is refused. Is that right, and is the cost acceptable (the phone holder can also strip a payee the owner saved in the last 12 hours; the owner cannot save "Mùm" beside "Mum")?
238. S5.2 (sending money): the emergency stop now clears every saved person to pay and any send waiting for its YES, so people type them again afterwards (a planted payee is the classic fraud after a break-in). Keep that? Default built: yes, cleared and counted.
239. S3 (sending money): payments set up from chat are kept as the last 20 per person, with no age limit, and there is no "forget payee" or "my payees" command. Add an age limit and those commands? Default built: neither.

The security run adds 37 questions (203 to 239), of which 213 is a deferred decision, not an open one. (Written as "27 questions (192 to 218)" before 219 to 223 were added at the final review and before the renumbering.)

Up to number 183, that is 164 open questions: 59 from before Phase 8 (58 from the reports and one found while writing this file, number 68), 30 from Phase 8 (73 to 107, less 82, 85, 86, 105 and 106), 2 from the final review (108 and 110), 7 from building the owner's decisions of 11 Nov 2026 (111 to 117) and 66 from run 7 (118 to 183). Ten questions (69, 70, 71, 72, 82, 85, 86, 105, 106 and 109) were settled by the owner on 11 Nov 2026, nine from before Phase 8 (2, 43, 46, 48, 49, 51, 53, 66 and 67) were dropped as settled by the owner's earlier answers, and eleven earlier ones before that (section 14.5).

### 14.2 Not verified against the real providers

No live call to Twilio, LoopMessage, TrueLayer, Mono, Stripe or any model was ever made (rule of the build); the one exception is run 7's Parallel check of 12 Nov 2026 (60 requests, search and page read only, item 22). Written from documents, marked in the code:
1. LoopMessage's webhook sends the dashboard's webhook value back as the `Authorization` header, and the inbound `message_id` field (`src/transport/loopmessage.ts`, `routes.ts`, `.env.example`).
2. Mono's date format for the transactions call, `DD-MM-YYYY` (`monoDate`, `src/bank/mono.ts`).
3. Mono's "reauthorisation required" signal, in an error body or in a 200 body (`monoNeedsReauth`).
4. Mono's unlink call for delete, `POST /v2/accounts/{id}/unlink` (`revoke` in `mono.ts`).
5. TrueLayer's `to` date being exclusive, so the next day is asked for (`trueLayerTo`).
6. TrueLayer's delete-the-credential call (`revoke` in `truelayer.ts`).
7. Mono's instant-transfer narration shapes (`NIP/GTB/JOHN DOE/TRF FOR RENT` and the others used in `test/naira.spec.ts`; `NIP_NARRATION` in `src/engine/moves.ts`).
8. Whether Mono's redirect adds a `state` parameter (the code accepts a callback with no `state`, and refuses one with another link's).
9. Stripe's `invoice_payments` lookup used to place a refund (`invoiceOfPayment` in `src/server/stripe.ts`).
10. Meta's WhatsApp rules as written in `docs/whatsapp-templates.md` (every line marked `[check]`), and the Claude (`claude-opus-5-5`, a beta header) and OpenAI reasoning-model paths, proven only against mocked transports.
11. A power cut mid-write (a kill is tested; `synchronous=FULL` is set), a production-sized database, and a long real run of the ticker (proved with fake timers and process probes, not real days).
12. Twilio's Content API as built (task 8.1, `sendWhatsAppTemplate`, `templateSid`): `ContentSid` and `ContentVariables` with no `Body`, a URL button's token as the variable after the body's, the SID shape `HX` + 32 hex characters, and an HTTP 4xx meaning the message certainly was not sent (so the day is left free).
13. Stripe's subscription cancel (task 8.3, `cancelSubscriptionNow`): `DELETE /v1/subscriptions/{id}` ends billing at once with no proration, a 404 means it is already gone, and the key in use may delete subscriptions (a restricted key needs that right); and that this Stripe account can charge a Checkout subscription in NGN.
14. LoopMessage's "init conversations" option (task 8.9, `LOOPMESSAGE_CAN_INITIATE`): that a sender with it can text a number that has never texted first through the ordinary send call, and that its 4xx or `success: false` answer means not sent.
15. Stripe's pause of collection (the owner's decision of 11 Nov 2026, `pauseSubscriptionCollection` and `resumeSubscriptionCollection` in `src/server/stripe.ts`): that `POST /v1/subscriptions/{id}` with `pause_collection[behavior]=void` stops every charge while it is set and leaves the subscription `active`; that `pause_collection[resumes_at]` (Unix seconds) makes Stripe resume by itself, with the next charge at the next period boundary after it and nothing owed for the paused time; that sending it again with a new time replaces the pause; that `pause_collection=` (empty) ends it; that a 404 means there is nothing to pause; that a past-due invoice already open is not retried while paused; and that the key in use may update subscriptions.
16. The founders-list refresh against a live account (the same read-only reader the by-hand script uses, now run by the server every ten minutes): that the server's key may list Payment Links, Checkout Sessions and Charges, and that Stripe's rate limits are no concern at that pace.
**Run 7 (nothing in it has met a real provider; each is marked NOT VERIFIED in the code):**
17. Twilio's media redirect host: the media URL is on `api.twilio.com` and is assumed to redirect to `media.twiliocdn.com` or `mms.twiliocdn.com` (`MEDIA_HOSTS`, `src/media/fetch.ts`). If a live message redirects elsewhere every Twilio photo is refused (the safe direction) until that host is added.
18. LoopMessage's attachments: that the webhook carries an `attachments` list of URLs (a string, or an object with `url` and `mime_type` or `content_type`), that the host is under `loopmessage.com`, and that the URLs open without the API key, which is never sent with them (`loopAttachments`, `src/transport/loopmessage.ts`; `src/server/routes.ts`).
19. The three vision request shapes: OpenAI `image_url` with a `data:` URL, Gemini `inlineData` base64, Claude a base64 image source, each with JSON-only answers, `VISION_TIMEOUT_MS` 20 s; and that each model actually reads a UK receipt and a banking screen. Proven only against mocked transports (`src/brain/openai.ts`, `gemini.ts`, `claude.ts`).
20. TrueLayer's `account_number` (`number`, `sort_code`) on the account object and Mono's `account_number` (or `accountNumber`) with `institution.name` in the account details, read for the one "Use your Monzo account ending 4821?" offer (`tlOwnDetails`, `monoOwnDetails`).
21. Monzo's link format (`https://monzo.me/<handle>?amount=…&description=…`), PayPal's `paypal.me/<handle>/<amount><currency>` and Cash App's `cash.app/$<handle>/<amount>`, taken from the app's `settleRails`: not checked against the providers, and which of them accept a pre-filled amount.
22. Parallel live price extraction: **not run.** The 10.5 live check (12 Nov 2026) used only `PARALLEL_API_KEY`, so it proved the search and the page read (3 of 12 product pages and 15 of 20 grocery pages read; the rest timed out or were skipped at the request cap) and nothing about reading a price, a Clubcard price or an end date from a real page. Also assumed: Parallel's error statuses (401 / 402 / 403 for key or billing, 429 for rate limit are by convention; only 422 is documented) and that a page copy carries a full-timestamp `acquired_at` (the shape was re-checked live on 12 Nov; the public schema does not promise it, and without it no price counts as verified).
23. Matching a real bank credit to a split share: all matching is on fixtures; no real credit, reference or payer name has been seen.

### 14.3 Needed before real users

Nothing here is a code change in this phase. Each is either something only the owner can do or a gap found while writing this file.

**Accounts and keys (owner)**
- Twilio: a paid, upgraded account (a trial account refuses free-form WhatsApp with error 21654) and a WhatsApp sender with approved templates.
- LoopMessage: a paid sender and the webhook set to `/webhooks/loopmessage`; the paid "init conversations" option too if the iMessage welcome of `npm run waitlist:welcome` is wanted (`LOOPMESSAGE_CAN_INITIATE=1`).
- TrueLayer live credentials and the redirect URI; Mono live key.
- Stripe live key (one that may cancel and update subscriptions, for the cancel and the founder pause, and may read Payment Links, Checkout Sessions and Charges, for the founders-list refresh) and webhook (every event in 9.2), the customer portal switched on once, an account that can charge in NGN, and confirmation of the Nigerian price (₦6,000 by default; `PRICE_NG_MONTHLY` overrides it).
- A model key if wanted; without one the rules and templates answer.
- `STORE_KEY`, `BANK_TOKEN_KEY` and `ANALYTICS_KEY` generated, kept out of git, and **backed up** (lose `STORE_KEY` and the data is gone; lose `BANK_TOKEN_KEY` and every person must link again).
- Run `npm run migrate:json -- <state.json> <db>` once against the live server's `state.json` (it also happens by itself on the first start with an empty database).

**Hosting**
- A host that keeps one process running, with `CLOCK_MODE=real`, `PUBLIC_BASE_URL` (the public address; Twilio signatures and every link use it), `TRUST_PROXY` set to the real proxy count (1 for cloudflared), `HOST` behind a proxy, a persistent disk for `data/`, and Node 22.5 or newer. One process only (the database takes a lock; rate limits and replay memory are per process).
- `data/category-library.json`, `data/waitlist.json`, `data/early-access-buyers.csv` and `data/waitlist-unreached.csv` are separate unencrypted files and are not in the database backup. The founders' list is the CSV: with `STRIPE_SECRET_KEY` set the server writes it from Stripe at start and every ten minutes (9.7), so nothing needs running by hand; with no key, run `npx tsx scripts/early-access-buyers.ts` on the host whenever buyers should be added. With no file nobody is a founder from the waitlist, and nobody paused is resumed (9.8).
- The public sign-up: `ALLOWED_WHATSAPP_NUMBERS` and `ALLOWED_IMESSAGE_NUMBERS` set to `*`, `SIGNUP_ALLOWED_ORIGINS` set to the marketing site, `SIGNUP_PAGE_URL` and `WAITLIST_PAGE_URL` set, and the marketing form posting to `POST /api/signup` (this folder has no page for it).
- `LAUNCH_DATE` set to the official launch day (an ISO day) when it comes: it opens sign-up to everyone and starts the founders' three months. `WAITLIST_MODE=1` for the time the system is live and the beta is not (the public sign-up then makes no accounts, 5.1).

**WhatsApp template approval**
- `docs/whatsapp-templates.md` holds 34 template texts for Meta (33 the sender uses outside the 24-hour window, plus `waitlist_welcome`), and the sender uses them (task 8.1). None has been submitted: each needs approval in both languages (68 submissions) and its SID set in `WA_TEMPLATE_*`. That includes `waitlist_welcome` (`npm run waitlist:welcome -- --send` sends nothing on WhatsApp without it), `stash_daily_morning_why` (a whole-sentence variable Meta may refuse, question 97), the three `stash_founder_*` templates and `stash_refund_ended_no_restart`. Until a template has an approved SID, what would have gone as that template is not sent outside the window: it is recorded as `no_template` at each slot that tries it and stays owed (a held over-alert or pay-landed text is kept for two days, then dropped). A text that cannot go after a bank feed (`brain/events.ts`) is not marked told: the alert is held for 08:00, the pay-landed text for the next message, the question stays queued. The thanks after paying on the web (`brain/trial.ts markPaid`) goes as `stash_paid_thanks`.

**Before any run 7 feature is switched on for real users** (none of it is work done in run 7; list as in `reports/BUILD-SUMMARY.md`)
- `PARALLEL_API_KEY` set on the host by the owner (never in a file in git); the Parallel data agreement and UK addendum; a written answer from Parallel on sharing and reuse of searched prices (question 151).
- The privacy policy and terms updated for the assistant: photos sent to an AI provider, Parallel as a processor, bank details stored for splits, shared prices (questions 157 and 151).
- Real-provider checks: Twilio media download, LoopMessage attachments, TrueLayer and Mono account numbers, vision on each model in use, a full live price check with a model key (items 17 to 23 of 14.2).
- WhatsApp templates for `basket_ask`, `split_nudge` and `plan_suggest`, only if the owner wants them outside the 24-hour window (question 172); until then they go only inside it.
- **A database backup before the first deploy of this code.** It moves the schema from version 1 to 2 on first open, whatever the flags, and the code now on Railway (`d52e688c`) refuses a version-2 file, so rolling back needs the backup (`npm run backup`, 12.3).
- The flags switched on one at a time (section 15.1), each watched before the next.

**Gaps found while writing this file**
- **The marketing site.** `POST /api/signup` exists (task 8.2) but nothing in this folder posts to it: the site's form, and `SIGNUP_ALLOWED_ORIGINS` set to the site's address, are still to do. Until then only the admin form (simulator) creates people.
- **The live server on 4400.** Checked with `lsof` on 10 Nov 2026 while writing this, and again on 11 Nov 2026 (the same PIDs were still listening): port 4400 is PID 79226, started 9 Nov 20:42 from the `stash-imessage` worktree (code from before this branch); port 4401 is PID 79149, a helper started the same minute. This code's default `PORT` is also 4400. Moving to this code means stopping that process and taking the port, or choosing another; nothing here touches it. The move changes behaviour: memory, bank linking, multi-model, the daily cap, STOP, billing and the rest.
- **Sandbox checks** of the items in 14.2 before real banks and real billing are switched on; items 13 and 15 (cancel, and the founder pause) on a Stripe test subscription first.
- **A server on port 4410** (PID 20267, started 10 Nov 15:02 from this folder, still listening on 11 Nov) was left by an earlier task; it is not the live server and nothing in the build claims it.

### 14.4 Known limits

The accepted limits from the reviewed tasks are in `REPORT.md` ("Known limits now"), with the report each came from. The Phase 8 ones, in short: with no SID a `no_template` copy is recorded at each slot; inside the window an over-alert 2 or more days old goes as a second message; two held pay texts in one message can contradict each other; a squatter's name stays if the real owner never signs up; with `*`, the one-line-a-day counters are in memory; and some spend sentences still log wrongly (a bare "spent 250000", "£5 thou", "yday" and "last nite" log today, deposits, "into savings" and invoices log as spends), and a sort code written with dots is not masked before a model sees it.

Run 7's accepted limits (phase reports 9 to 11 and later) are listed in the same place, in the "Run 7" block, with the questions that follow from them (118 onwards).

### 14.5 Questions dropped as settled by the code

For the record, so nobody asks them again: P0 3 (a mistyped `LLM_PROVIDERS` now warns, also when the listed providers have no key), P0 8 (a bare "forget it" deletes nothing), P0 9 (memory lines to a model use words, not ISO dates), P0 10 (the guard now counts sentences), P0 11 (the line now reads "To remove one, say forget and what it is."), P2b 6 (the Nigerian wallets are money firms), P2c 8 (the price is per country), P3 1 (a to-do, now in 14.3), P2a 8 (a sandbox check, now items 2, 3 and 5 of 14.2), and the two pointer lines (P2a 12 and P2c 12). P0 4 to 7 and P1 3 were merged into question 1.

Settled by the owner's answers of 11 Nov 2026 (Phase 8; the numbers stay unused): 2 (the opt-in morning reminder is exempt from the cap only when it is important: decision 9, now question 73), 43 (`AI_PERSON_SHAPED_CARD_EXEMPTION` stays on: decision 6, now question 93), 46 ("delete my data" cancels the Stripe subscription at once: decision 4), 48 (the panel's Pause texts "pause", task 8.7), 49 (a Nigerian price exists: ₦6,000, decision 3; the figure was confirmed later, below), 51 (a person who paid before subscriptions were tracked is a founder, free until three months after launch, and CANCEL says there is nothing to cancel: decision 7; no backfill of Stripe customers is needed for that), 53 (a full refund cancels the subscription and carries a restart link only once that worked: decision 4), 66 (the window and the templates are built; its five choices are questions 75 to 79) and 67 (such payers are founders, not free for ever: decision 7; see question 80, and 70 below). Question 68 was narrowed by decision 5 and task 8.4 and is kept.

Settled by the owner's decisions of 11 Nov 2026 after the run-5 review (the numbers stay unused): 69 (the Nigerian price is ₦6,000 a month and the UK price £4.99: confirmed), 70 (founders are free until three calendar months after launch: confirmed), 71 (the beta is for founders only: confirmed), 72 ("delete my data" and a full refund cancel billing at once: confirmed), 82 (a founder with a live subscription is not charged during the founder period: collection is paused, section 9.8; what it left open is questions 111 and 112), 85 (a founder's first message has its own line and never says "7 days free", section 5.2; its words are question 117), 86 (founders are matched by phone only, `FOUNDER_MATCH_BY_EMAIL` stays `false`: the owner says phone works better and is safer), 105 (in holding mode the public sign-up makes no accounts, section 5.1; question 114), 106 (in holding mode "delete my data" is actioned, section 5.6; questions 115 and 116) and 109 (the founders list refreshes itself from Stripe, section 9.7; question 113). The owner also confirmed that the paid waitlist is a one-off £4.99 payment, not a subscription (section 9.7).

---

## 15. Current features (run 7 and run 8)

Built in run 7 (12 Nov 2026, tasks 9.1 to 13.2; the brief is `docs/stash-assistant/BUILD-LOOP-RESUME-4.md`, the record is `reports/PHASE-9.md` to `PHASE-11.md` and later). Rules A, B and C are in 1.2 (items 8 to 10); what leaves for Parallel and what a picture sends to a model is in 1.3; where each hook sits in the order a text is read is in 8.1. App code was ported only from `1b789c56` (origin/main on 12 Nov 2026), and every ported file starts with a comment naming its source path. No dependency was added.

### 15.1 Flags

Feature flags are **off unless exactly `1`** (`featureOn`, `src/features.ts`). Run 8 adds `RUNWAY_ENABLED`, `URGENT_NOTES_ENABLED`, `OWE_ENABLED`, `BANK_REQUIRED` and `PLAN_AUTO_ENABLED` to the earlier flags. With flags off, the regression baseline is run 8's base `7ae26dc1`; the intentional defaults changed inside enabled features are described below. Shared search prices follow the same rule since run 9 (task 20.2): they need `SEARCH_ENABLED=1` and `SHARE_SEARCH_PRICES` exactly `1`; unset, empty, `0`, `true`, `yes` or anything else is off, with no read and no write of `searched_prices` or `searched_finds`. Schema v3 is not feature-gated.

| Flag | What it turns on | Also needs |
|---|---|---|
| `SEARCH_ENABLED` | "find me…" in the chat (15.3) and the Parallel step of pricing a basket (15.5) | `PARALLEL_API_KEY`, and a model that can read pages (`structured`); with either missing every search entry answers "disabled" and makes no fetch |
| `MEDIA_ENABLED` | Photos in (15.2), reading receipts (15.5), and with it the `vision` method of the model clients | a model with image support for any reading |
| `BASKETS_ENABLED` | The repeat-shop basket question and pricing a basket's answer (15.5) | `SEARCH_ENABLED` for the Parallel step only |
| `SPLIT_ENABLED` | Splitting a bill, how-to-pay-me details, the request page `/s/<token>`, "did they pay" (15.6) | none |
| `CATEGORY_PLAN_ENABLED` | The budget by category, its status and review line, and suggestions (15.7); runway is independently gated | none |
| `SCREENSHOT_ENABLED` | Bank-app screenshots for people with no linked bank (15.9) | `MEDIA_ENABLED` (`screenshotsOn` needs both) |

Knowledge and the ask-once ledger (15.4) run when `BASKETS_ENABLED` or `SPLIT_ENABLED` is on (`knowledgeOn`). Run 7's new per-person data is optional fields on the one sealed record, `UserState`: `knowledge`, `asked`, `baskets`, `splits`, `payee`, `categoryPlan`, `searchUse`. The only shared table is the price book (15.5). Delete (10.3) removes every one of these with the record, and the person's keys from the price book.

### 15.2 Photos

- **In.** Twilio: `NumMedia`, `MediaUrl0` to `MediaUrl2` and `MediaContentType0` to `2`, fetched with the account's basic auth, sent to `api.twilio.com` only. LoopMessage: an `attachments` list (not verified, 14.2). Simulator: `/api/sim/inbound` takes a base64 `image` or `images`. Unset `MEDIA_ENABLED`, a picture-only message is dropped as before.
- **Fetch** (`fetchMedia`, `src/media/fetch.ts`): https only; the host must be on the provider's list (`MEDIA_HOSTS`: Twilio `api.twilio.com`, `media.twiliocdn.com`, `mms.twiliocdn.com`; LoopMessage `.loopmessage.com`); redirects are followed by hand, at most `MAX_REDIRECTS` (3), and each hop must be on the list; at most `MAX_IMAGES` (3) a message, `MAX_IMAGE_BYTES` (5 MB) each (counted while streaming), `MEDIA_FETCH_TIMEOUT_MS` (10 s); the type is taken from the bytes and only JPEG, PNG and WebP pass. A HEIC photo, video, voice note or PDF gets one line saying what Stash can read (`MEDIA_TYPES_LINE`); a too-big or unopenable photo gets its own line; no key or no image-capable model gets "I can't read photos just now". Bytes stay in memory (1.3). **A picture is not fetched at all** when the brain would not read it (`photosRead`, `src/server/inbound.ts`): for a stopped person, a STOP, START or "delete my data" text, a paused person, or someone whose free week or paid time has ended with a price to restart with (every text then gets the pay link); an unknown number never gets that far.
- **Read** (`readImage`, `src/media/read.ts`): one `vision` call says whether the picture is a receipt, a banking-app screen or something else, and returns what it shows in minor units (`VISION_TIMEOUT_MS` 20 s). The receipt shape is the app's `scan_receipt_items` prompt plus `loyalty_scheme` and a per-line `loyalty_discount`; the screen shape is its `scan_transactions` prompt. These are figures the picture says: they never change the week, the day or a logged amount. A null or off-schema answer is one written line and nothing is kept.
- **Reply.** Every photo-only message gets exactly one reply. A picture slower than the webhook's 10 s wait is answered through the normal sender when it is ready, as a reply (not a proactive message), so the sender's own refusals (a stopped number, for one) apply as for every reply.
- A photo that cannot be read, sent with words, leaves only the words to be answered (question 128).

### 15.3 Search

- **What starts one** (`findTurn`, `src/brain/findTurn.ts`; rules only, a model can never start a search): "find me running shoes under £60", "where's cheapest for an air fryer", "any good headphones up to £40"; or a "yes" within `FIND_OFFER_MS` (30 minutes) to "Want me to find some?", which can end an affordability answer when the item fits (asked once per item through the ledger, 15.4, and never with another question open). A sentence that is not plainly a request to buy something, or whose last word is the person's own money or records ("find the payment from Tesco"), is not a find. Adult products are blocked (`BLOCKED_FIND_RE`); weapons, vapes, alcohol and gambling are searched like anything else (question 130). An item that does not fit the week still never reaches a model (1.2 item 2).
- **Gates before the first fetch**, in order (`src/search/service.ts`): flag, key and a model; market (GB / GBP only; Nigeria has no grocer list yet); an item named; the person's daily count (`SEARCH_PER_PERSON_DAY` 5 finds, `PRICE_LOOKUPS_PER_PERSON_DAY` 20 items); the service's daily ceiling (`PARALLEL_DAILY_CEILING` 500 requests). STOP, pause, an ended free week and a blocked item stop a search before any fetch. A search that failed on our side gives the person's count back; the ceiling is never given back. A 401, 402 or 403 from Parallel switches search off for an hour (`AUTH_PAUSE_MS`) and logs one operator line with no query text. Counts live in `UserState.searchUse` and the store's meta, so they hold across a restart.
- **The reply.** At once: "Looking now." Then, when the search returns, a second reply (two messages in a row, the existing limit) sent outside the person's turn: up to 3 options, one per line (name, price, shop, link), then the engine's own line on what the cheapest leaves this week when it fits, inside `FIND_LIMIT` (900 characters; every other reply keeps 600). If nothing passes the checks: one line and one suggestion (a higher cap or a plainer name), never a made-up option. No affiliate links.
- **Every price is checked** (rule A): the search core (`src/search/`, ported from the app's `parallelClient`, `shoppingContract`, `shoppingOffers`, `shoppingPipeline` and `shoppingIntent`) reads only pages dated at most `MAX_COPY_AGE_DAYS` (1) old, checks the amount stands in the page text (`priceTextSupports`), drops adult and wrong-item results and category pages, reads "a bag for my girlfriend" as "bag", uses only a cap the person typed, and stops at `OVERALL_DEADLINE_MS` (15 s). `findTurn` checks each price again before it composes the reply, and removes amounts and phones from shown titles (an option with a price-shaped figure left is dropped).
- **Groceries** (`groceryPrice`, `src/search/grocery.ts`): for one item at one of 11 named UK grocers (`GROCERY_SHOPS`), at most one regular price and, separately, the loyalty price and scheme when the page shows one ("Clubcard Price", "Nectar Price"). The shop's own product page first, then a comparison page that names the shop beside the price (only `trolley.co.uk`, `GROCERY_COMPARISON_DOMAINS`; question 125). A loyalty offer whose printed end date has passed, or whose date cannot be read whole, is ignored; a loyalty line must sit within `LOYALTY_LINE_GAP` (3) lines of the product's price; a multibuy or meal deal is not a unit price. No evidence, no price. One lookup makes at most one search, one extract and one model call.
- **Rule B (changed by the owner on 12 Nov 2026, question 151; opt-in since run 9, task 20.2, question 184).** A price Parallel finds is stored and reused for other people only when `SEARCH_ENABLED=1` and `SHARE_SEARCH_PRICES=1` (exactly `1`). Parallel's Customer Terms 2(b)(i) forbid this as we read them and Parallel has not agreed, so it is off by default. Anything else is run 7's behaviour (a searched price belongs to the person who asked and is not stored for reuse) and stops both reading and writing stored searched prices at once, with no code change. What is stored never includes the person's words, name, phone or user key: only the item key, shop, price, loyalty flag, page address, and the day seen. Tasks 16.1 and 16.2 implement this in schema v3: searched grocery prices and checked finds can be reused without another provider request.
- **Live check** (task 10.5, 12 Nov 2026; `reports/PHASE-10.md`): Parallel only, no model key, 60 of the run's 150 requests. Pages were found and read for 3 of 12 product finds (the other 9 hit the 10 s page-read limit) and for 15 of 20 grocery items. No price was extracted, so the price and Clubcard checks are proven only on fixture pages (14.2).

### 15.4 Knowledge and ask-once

`src/brain/knowledge.ts`; rules only, no model; on when `BASKETS_ENABLED` or `SPLIT_ENABLED` is. A `KnowledgeItem` has a kind, a key, a value, a source (`said`, `answer`, `receipt`, `bank`), a time and a status.
- **Kinds**: `loyalty` (Clubcard, Nectar, More, Lidl Plus, Asda Rewards: has or has not), `usual_shop`, `usual_basket` (a shop's usual items, at most `USUAL_BASKET_MAX` 12), `contact` (first name to last split), `no_ask` (a shop or topic Stash was told to stop asking about), `household` ("just me", "two of us", "family of four"). Nothing about health, religion, diet or relationships has a pattern.
- **Capture**: "I've got a Clubcard", "I don't have a Nectar card", "I usually shop at Aldi", "stop asking about Tesco", "it's just me". Each pattern matches a whole clause, so a hedge, a question, someone else, the past or a negation of something else saves nothing; a shop list must name only known shops. A missed statement costs one question later; a wrong one would show the wrong price or skip a question for good. `usual_basket` and `contact` are written only by the basket and split tasks.
- **Shown and forgotten**: "what do you remember" lists memories and knowledge together inside the 600-character limit (saved bank details only as "your bank details ending 4821"). "forget my Clubcard", "forget Tesco", "forget my bank details" and "forget everything" remove the named thing; the target must be the whole rest of the text, so "forget all that, I spent £10 on lunch" removes nothing and the spend is still read. "Forget everything" keeps `no_ask` and removes the payee details; there is no "you can ask about Tesco again" (question 121). "stop asking about Tesco and Aldi" (a list with `and`, `or`, `&` or commas, shops, loyalty schemes and the shopping and loyalty topics) saves one stop for each target Stash knows and says "Okay, I won't ask about Tesco or Aldi again."; a word it does not know in the list is ignored, never saved. A text that is only "stop asking about Tesco" is always said back ("knowledgeNoted"), even while a question waits (the rules would otherwise read it as that question's answer); the stop closes the waiting question it covers.
- **The ledger** (`asked`, `shouldAsk`, `recordAsk`, `settleAsk`): every new question of run 7 goes through it, keyed like `basket:tesco:2026-11-12` with a family `basket:tesco`. Not asked when a `no_ask` covers it, the same key was answered or declined, anything in its family was declined, the family was ignored `IGNORES_TO_STOP` (2) times (a question waiting `ASK_IGNORED_AFTER_MS`, 24 hours, counts as ignored), it is waiting now, or a minimum gap has not passed.
- **To a model**: only loyalty schemes, usual shops and household, inside the existing cap of 8 `knownAboutUser` lines (1.3). Never contacts, the payee or a usual basket.

### 15.5 The basket question, receipts and the price book

- **Habits** (`detectHabits`, `src/engine/habits.ts`, ported from the app's `atlasCheckinDetect`): the last `HABIT_WINDOW_DAYS` (90), at least `HABIT_MIN_VISITS` (4) visits, a weekly, fortnightly or monthly rhythm from the median gap, every visit within `HABIT_AMOUNT_TOLERANCE` (25%) of the mean, a mean at or above the per-currency floor (`HABIT_THRESHOLDS.mean_min`: £8, ₦16,000), ranked by monthly cost. Only everyday card payments count: bills, subscriptions, own moves, savings and unproven card payments never do. A habit is only ever a reason to ask: it never becomes a bill and never changes a figure.
- **When it matters** (`habitMatters`): its weekly cost is at least `HABIT_SHARE_MIN` (10%) of the weekly figure; or the visit took today over; or the week is over; or the week is tight; or its category is over its target (an input the caller can pass; the basket question's caller now passes this reason).
- **The question** (`basketAsk`, `src/brain/basketAsk.ts`): when a new payment lands at such a shop, one queued question of kind `basket` ("You were at Tesco again, £15.20. What did you get? A quick list or a photo of the receipt works."), or, once two baskets there share at least `BASKET_USUAL_MIN_SHARED` (2) items and more than half of each, "Tesco again, £15.20. Same as usual (milk, bread, chicken)?". It is queued, never its own message: it rides a reply or the day's message under the existing rules (one question per message, one open at a time, one queued question a day, never in quiet hours, never a template) and ranks after every money question. It lives for the visit day and the next (`BASKET_QUEUE_DAYS` 2). Limits, through the ledger: `BASKET_ASKS_PER_WEEK` (1) for all shops, the same shop at most every `BASKET_ASK_GAP_DAYS` (14), a shop stops after 2 ignored asks, "stop asking about Tesco" stops it for good and closes a waiting one. **While a basket question waits (24 hours), a typed spend is counted first, then asked about** (`basketSpendPlan`, `src/brain/basketAsk.ts`; the router's `basketSpendTurn`; fail-safe, money out): a spend no more than the visit's amount is logged at once like any typed spend, and the same reply ends "Is that part of the £15.20 at Tesco?" (`ASK_PART_OF_ANY_SMALLER_SPEND` = `true`; set it `false` and only a spend naming the visit's shop is asked about). A yes takes exactly that log back out, with its undo entry, says "Okay, I've taken the £5 back out.", and keeps the words as the answer to the basket question; a no, or no answer, leaves it counted ("Okay, the £5 stays as its own spend."). The visit's own amount (within 1 penny, or within a whole pound or naira when it names the shop: "spent 15.20 at tesco") is asked about but not logged, because the bank's payment already counts it (never a double count); a no then logs it. A priced list ("milk £2 and bread £1.50", no more than the visit, or naming its shop) is kept as the answer and nothing is logged. Anything over the visit that does not name its shop ("spent £40 on a taxi") is logged as usual and nothing is asked. Needs `BASKETS_ENABLED`.
- **Reading a receipt** (`receiptTurn`, `src/receipts/receipt.ts`; needs only `MEDIA_ENABLED`): ported `resolveAddedTax`, `detectMissingTax` and `reconcileReceipt`. A receipt counts only if it reconciles: lines, less discounts, plus tax and service that were added on top (a VAT figure printed for information is not added), equal the printed total within `RECONCILE_TOLERANCE_MINOR` (1 minor unit). Otherwise one line asks for a flatter photo or a typed list and nothing is saved, and a receipt in the other currency gets the existing currency line. A reconciled receipt becomes a `Basket` in the person's state (shop, day, total, lines with the regular price and, where printed, the loyalty saving; at most `MAX_BASKETS_KEPT` 60, oldest dropped); the receipt's own date is used only when it is a real day in the last `RECEIPT_OLDEST_DAYS` (366), else today. It answers an open basket question.
- **Linking and counting**: a bank payment at the same shop for the same total within `RECEIPT_LINK_DAYS` (3) is linked silently; a cash log of the same total likewise when it is at the same shop. With neither, one question: "Add this £15.20 to today's spending?"; a yes logs it through the usual log path (undo and the same-payment check apply). Nothing is logged without the yes, a receipt never lowers anything already counted, and a spend typed beside a receipt photo is not read as a second spend.
- **Pricing a basket** (`basketTurn`, `src/brain/basketTurn.ts`, `src/prices/lookup.ts`): after a typed list ("milk, bread, 2 pizzas and chicken 5.50") or a yes to "Same as usual", Stash acknowledges at once, then (after the webhook returns, like a find) sends one reply when at least one line has a price. Rules read every amount (a model never does): a typed price is used and saved as `typed`; an amount that is not clearly one item's price ("milk and bread for £5") prices neither. The ladder per item stops at the first hit: a price the person typed, their own receipts at that shop within `PRICE_FRESH_DAYS`, the shared price book, a Parallel grocery lookup (at most `BASKET_SEARCH_MAX` 6 items, inside the quotas), then "No price yet". At most `BASKET_ITEMS_MAX` (10) items are read. The reply, inside 600 characters and written in code, lists each priced line with where it came from, puts the Clubcard price beside the regular one when both are known and leads with the one the person pays (`loyalty` knowledge), says what share of the bank total the lines cover ("about £12.40 of your £15.20"), gives at most one insight (the biggest line, or the same item at least `CHEAPER_SHARE_MIN` 15% and £1 / ₦2,000 cheaper at another shop in the book or their own receipts), and, if the card is unknown and a loyalty price was found, ends with the one question "Do you have a Clubcard?" (asked once, saved). An item no evidence prices is listed as unknown, never estimated. Searched prices stay on the basket record only until run 8 task 16.1 stores them under rule B (15.3).
- **The shared price book** (`src/prices/book.ts`, table `price_book`, `store.prices`): one row per country, shop key, item key, day seen and price, with the label, size, loyalty price and scheme apart from the regular price, where it came from (`receipt` or `typed`) and its contributors as keyed hashes made from the user id plus the row's country, shop and item (never a user id, phone, name or free text beyond a label that is refused if it carries an email, phone, account-like number or link). A line from a reconciled receipt is readable by everyone in that country at once (`RECEIPT_PRICES_SHARED`); a typed price only once `TYPED_PRICE_MIN_PEOPLE` (2) different people gave the same amount for the same shop and item within `PRICE_FRESH_DAYS` (30); a price older than that comes back marked stale and is shown only as "last seen". A loyalty price comes only from a reconciled receipt and leaves with the last person who gave it. Personal receipt lines (masked card numbers, customer and served-by lines, person-shaped names) are never shared. Until run 8 task 16.1, `add` refuses a searched price; rule B (15.3) has searched prices stored and reused only while `SEARCH_ENABLED=1` and `SHARE_SEARCH_PRICES=1`. Keys lean specific: an item key keeps every word and the size ("semi skimmed milk 1.13l") and `TESCO` covers Tesco Express and Extra alike (question 118). `forgetUser` removes the person's key from every row, rebuilds a row's loyalty price from who is left, and deletes a row left with no contributor; it runs in the delete path before the category library's.
- **Schema version 2.** `SCHEMA_VERSION` moved from 1 to 2 for this table (12.2). The table is in `npm run backup`.

### 15.6 Splitting a bill

All behind `SPLIT_ENABLED`. Stash never moves or holds money and never messages the people who owe (rule C).
- **The chat flow** (`splitTurn`, `src/brain/splitTurn.ts`; maths in `src/engine/split.ts`, ported from `lib/splitBreakdown.ts` and `lib/splitMath.ts`): "split £60 dinner with Jay and Priya" (three ways, the person included), "split 45 between me and Sam", "Jay owes me 25 for the gig", "split that with Jay" right after a spend or receipt. Stash reads each share back in one line and asks to save; a yes saves a `SplitBill` (people with a share, status `open`, `claimed`, `paid` or `cancelled`, a reference like `STASH-AB12`, a 22-character page token (128 random bits), the spend it belongs to when known) and gives one message to forward: "Dinner, £20 each. Pay me here: <link>". Also "who owes me", "Jay paid me", "Jay paid 10" (says what is left), "cancel the dinner split", and undo for each. Limits: `SPLITS_PER_DAY` 5, `SPLIT_MAX_PEOPLE` 10 (the person included), `SPLIT_MAX_MINOR` £2,000 / ₦2,000,000, no share of zero or over the total. Shares sum to the total to the penny; the odd penny stays with the person; naira splits in whole naira (`SPLIT_STEP`). Names are first names only; family words are not names (question 143). "I owe Jay £20" is not built: one line, nothing saved (question 145).
- **Money**: the person's own share is their spending, and the whole bank payment stays counted as spending until money comes back. A split sentence never logs a spend twice: "split that" points at the spend or receipt just handled; a same-amount payment that may be the bill is asked about; only with no payment in Stash does the yes log the amount through the usual path. A spend logged this way asks no "Was the £1,200 … a one-off?" question, and a waiting one for it is closed (the person has just said what it is; the spend stays counted as usual spending).
- **How to pay me** (`payeeTurn`, `src/brain/payeeTurn.ts`; rails in `src/split/rails.ts`, ported from `lib/settleRails.ts`): when a split is saved and nothing is on file, one question, once. If the linked bank gave the account's own number, Stash offers it first ("Use your Monzo account ending 4821?", not verified, 14.2). By rules only, in a step of their own before anything else reads a number: UK sort code (6 digits, any spacing), account number (8 digits) and the account name; Nigeria bank name, NUBAN (10 digits) and account name; or a pay link, https only, on the allow-list `PAY_LINK_HOSTS` (`monzo.me`, `paypal.me`, `revolut.me`, `wise.com/pay`, `cash.app`, `paystack.com/pay`, `flutterwave.com/pay`), saved without its query string. A mistyped code, an unreadable detail or another host is refused in one line and nothing is saved. Stash reads the details back masked to the last four and uses them only after a yes. "change my bank details" and "forget my bank details" work any time. Details never reach a model, a log line, an analytics event or the guard log.
- **The request page** (`src/server/splitRoutes.ts`, `src/split/page.ts`, which renders the pages on the server, and the page's own `web/split.js` and `web/split.css`): `GET /s/<token>` shows what it is for, who asked (first name only) and each person's name and amount; `GET /s/<token>/<ref>` shows how that person pays (account name, sort code and account number, or bank and NUBAN, with copy buttons and their own reference, or one button to the pay link, with the amount filled in only where the rail carries one in the share's currency); `POST /s/<token>/<ref>/paid` ("I've paid") marks that person `claimed` once (a second tap changes nothing; the token must be in the form body and a request from another site is refused). The page says "Only pay people you know. Stash does not handle the money." and never shows a phone, an email, a surname the person did not type as the account name, or any other split. A wrong, malformed, expired, cancelled or finished token gets one identical 404 page. A token ends after `SPLIT_LINK_DAYS` (60), on cancel, or when everyone has paid. Headers: no-store, noindex, no-referrer, a strict content security policy. `SPLIT_PAGE_PER_IP`: 30 requests a minute from one address. With the flag off there is no route and the page's own files answer 404. Anyone holding the group link can tap "I've paid" for any name; a claim is never money in (question 138).
- **Did they pay** (`splitMatch`, `src/engine/splitMatch.ts`; `splitPaid`, `src/brain/splitPaid.ts`): each new credit is looked at against shares made in the last `SPLIT_MATCH_DAYS` (30). **Sure** only when the credit's text carries that share's own reference (`STASH-XXXX`) and the amount is exactly what is left to pay, and the spend can still be found (`matchCredit`). **A name is never enough**: `JAY OKAFOR` (or `JAY PLUMBING`) for exactly one open £20 share only asks, "£20 came in from JAY OKAFOR. Is that Jay's £20 for dinner?", because no word list can tell a person from a small business. **A payer shaped like a business never matches by name or amount** (`payerShape`: a company form such as LTD or PLC, or a shop, cafe, bar, bank, council or refund word; `BUSINESS_WORDS`): `BLUE JAY CAFE` and `JAY BEE REFUNDS LTD` are not Jay and the credit goes to the normal money-in rules, which hold it and ask; only that share's own reference can make a business-shaped payer's credit a share. Then the share is marked paid, "Jay's £20 for dinner came in." rides the next message that goes out anyway (dropped after `SPLIT_NOTE_DAYS` 7), and the credit is not income: it comes off the spend the way a refund does, in the week it lands, never below £0, once. **Not sure** (two candidates, one share of that exact amount with any name, an initial only, a part amount, a reference with the wrong amount): one queued question of kind `split_paid`, "£20 came in from J OKAFOR. Is that Jay's £20 for dinner?"; the credit is held (not income, not spending) while it waits; a yes does what sure does, a no leaves the share open and the credit to the normal money-in rules; the answer is for that one credit, never a rule about the payer. A credit that might be a share's money and a nudge or "Has it arrived?" question about the same share: if that question is only queued (nobody has seen it), the credit's own question replaces it (`supersede`), so the credit is held and asked about once as a possible repayment, never also as money in from a person, and the nudge never goes later. If it has already been asked, it stays open (the person can see it and may be answering it) and a credit is held on it only when its payer points at that person: their reference in the text, or a person-shaped name whose first word is the whole first name or its initial (`payerAgrees`: `JAY OKAFOR`, `MR JAY OKAFOR`, `J OKAFOR`). A held credit (`SplitAsk.h`) is not income, not spending and not asked about separately: a "yes" settles the share against the one held credit that is exactly what was left (`heldFit`; the spend is netted once, and the reply says what comes off). Any other credit of that amount (`DAVID SMITH`, `UBER BV`, `OKAFOR JAY`, a bare `JAY`) is not held there and gets its own question under the normal money-in rules, so a yes to the nudge marks the share paid without netting it; a "not yet" releases a held credit and it then gets its own question. One case stays open: a bare "yes" or "1" counts as an answer only to a question asked in the last `OPEN_QUESTION_MS` (30 minutes; owner question 8), so a bare "yes" to a nudge asked longer ago gets the help line, with or without a credit; the nudge stays open, and a reply in words is still read for it. Amount alone never marks anything paid. "I've paid" on the page with no linked bank queues "Jay says they've paid the £20. Has it arrived?" at once, and with a linked bank after `SPLIT_CLAIM_WAIT_HOURS` (24) with no matching credit. Nudges: an open share gets a queued question after `FIRST_NUDGE_AFTER_DAYS` (3) days, then every `REPEAT_NUDGE_AFTER_DAYS` (7), at most `MAX_NUDGES` (3) ("Has Jay paid the £20 for dinner?"), with a ready-to-forward reminder when the answer is no. None of these is its own message: they ride messages under the daily rules, one a day, never in quiet hours, all through the ledger. A part payment is recorded, never logged as a spend; a qualified or negative reply ("yes half of it", "he hasn't paid the 20") never marks a share paid.
- **Group links** (owner request, 23 Nov 2026; `GROUP_REQUEST_ENABLED`, needs `REQUESTS_ENABLED`; `src/brain/groupRequestTurn.ts`, `src/request/token.ts`, `src/request/page.ts`, `src/server/requestRoutes.ts`, `src/copy/groupRequest.ts`; `test/groupRequest.spec.ts`): "one link, many payers". "request £5 each for football" (also "a head", "per person", "pp", "apiece", "collect a fiver each", "make a group link for £5", "group request £5 football"; an optional head count, 2 to 50, "from 14 people", never asked for) makes a pay request with `group: true` and one `/r/<token>` page: "£5 each", what for and to whom, how to pay as on any request, one form (a first name, `maxlength` 24, and the one filled "I've paid" button) and the first names of those who said they've paid, in order. A name is cleaned on the server (letters in any language, spaces, hyphens, apostrophes; anything else refused whole), the same name twice (any case) is refused with "add your initial", and a list holds the head count plus 5 (else 30, never above 55). Each name added sends the person one line by the same road as a single request's claim (dormant guard, private-mode hold, the 24-hour window): "Jay says they've paid £5 for football. That's 9 of 14. Check your bank for the reference STASH-XXXX." Stash only counts what payers say; it never checks the money arrived or names who has not paid. In the chat: "who's paid" / "how many have paid" / "who hasn't paid" (the newest live group link, or the one named), "take Jay off football" / "Jay hasn't paid football" (never a name an open split or single request is waiting on), "football again" / "same again" (a new link, same amount, name and count), "cancel the football link" (a group link people have paid on is closed only by name; the bare "cancel my request" keeps it, as it keeps a request marked as paid). "who owes me" adds the newest group link's tally after the split answer. Payer names are other people's: they are in the export (`payRequests`) and go with the record on delete, and `namesToRedact` makes every one "someone" in what a model sees.

### 15.7 The category plan and suggestions

All behind `CATEGORY_PLAN_ENABLED`. The weekly figure is the engine's and is never changed here (section 2).
- **The engine** (`src/engine/categoryPlan.ts`; pure and deterministic, ported to weeks from the app's `spendingAudit`, `budgetPlan` and `spendingForecast`): a weekly baseline per category from the latest `PLAN_WEEKS` (12) full weeks of everyday spending, the median not the mean; refunds netted; bills, own moves and repayments out; a week with no data is unknown, not £0; a part week scaled by at most `MAX_PART_WEEK_SCALE` (2.5); a one-off spike (one payment at least `SPIKE_SHARE` 80% of its category that week, at least `SPIKE_TYPICAL_MULTIPLE` 3 times its usual payment, with nothing else near it) set aside. A fortnightly or monthly shop habit (15.5) is spread across its weeks at its own weekly rate. Each category uses level, long, trend or seasonal by its own backtest error (level by default, a noisier method only when it beats the steadier by `EARN_MARGIN`). Fitted to the weekly figure: under it, the spare is named (`spareMinor`); over it, flexible categories (Entertainment, Shopping, Other, then Food and Transport; never below their 25th percentile) are trimmed by at most `MAX_GRADUAL_CUT_PCT` (25%) in one step; still over, status `over`, said plainly, nothing invented. Targets are whole units and sum to the weekly figure exactly; a category with fewer than `CATEGORY_MIN_WEEKS` (4) weeks or `CATEGORY_MIN_PAYMENTS` (3) payments goes into "Everything else". Status `no_history`, `need_more_history` (fewer than `PLAN_MIN_WEEKS` 6 weeks; question 169), `ready` or `over`.
- **Accuracy check** (`backtestPlan`, `npm run eval:plan`): reports 4-, 6- and 20-week horizons, building from earlier history and comparing with what happened, and reports the median error and the share of category-weeks within 20%, beside the naive "mean of all weeks" plan, for the four demo people and fixture histories. The tests hold that the engine is no worse than the naive plan on every fixture and better on the lumpy fortnightly shopper.
- **In the chat** (`planTurn`, `src/brain/planTurn.ts`; rules only, every figure the engine's): "build my budget from my spending", "budget by category", "where should my money go" give the top `PLAN_TOP_CATEGORIES` (3) categories and "Everything else", one line each (the spare named inside it), then "Use this?"; a yes saves `categoryPlan` (targets, built day, basis, and exactly what was read back), nothing else saves it. Too little history: one line saying how many more weeks; `over`: one plain line with the amount over, no targets. "how's food", "what's left for going out" give that category's week against its saved target, only with a plan saved (with none, the text is routed as before); "what can I spend" stays the weekly and daily figure. The Sunday review's category line compares with the target when a plan is on, and the over-the-day alert may name the category that tipped it; neither is a new message. A plan in another currency is never used. Undo removes or restores the plan.
- **Automatic suggestions** (task 12.3; `src/engine/planSuggest.ts` makes every figure, `src/brain/planTurn.ts` and `src/scheduler/scheduler.ts` carry them; pure, no model). Four reasons, checked in this order and the first that holds wins (`suggestPlanChange`): (1) **rebuild** (`income_or_bills_changed`): the engine's weekly figure now differs from the figure the plan was fitted to by at least `REBUILD_CHANGE_SHARE` (10%), and a rebuild from the spending is itself a ready plan. It compares saved income and bills with current income and bills; a new goal alone does not trigger a rebuild. Variable income uses the four-week average under the run 8 rules (questions 177 and 180); (2) **repeat shop**: a repeat shop (15.5) whose visits since the plan's basis ended cost at least `HABIT_SHARE_MIN` of the weekly figure in a week, more than it did when the plan was built, in a category with a target of its own that went over in at least `REPEAT_SHOP_OVER_WEEKS` (2) weeks: raise that category by the rise, never by more than its usual overrun; (3) **over target**: a category over its week-scaled target by more than `OVER_TARGET_SHARE` (15%) in at least `OVER_TARGET_WEEKS` (3) of the last `SUGGEST_LOOK_WEEKS` (4) complete weeks (never before the plan's own first week; a week with no payment is unknown, not under): raise it by its usual overrun, paid for by a named category that ran under its target in at least `PAYER_UNDER_WEEKS` (3) weeks and whose usual unused part covers the raise, else by Everything else (its spare plus its usual unused part, the raise cut to fit); (4) **under target**: a category at or under 75% of its target (`UNDER_TARGET_SHARE` 25%) in every one of `UNDER_TARGET_WEEKS` (4) weeks: lower it by the smallest unused part, the cut becoming spare, offered in words to the first active goal. **Only when it matters**: the change is at least the larger of `MATTERS_SHARE` (5%) of the weekly figure and `SUGGEST_MIN_CHANGE` (£5 / ₦10,000; question 178). **One a week, and snoozes**: at most one suggestion in a week (`lastSuggestWeek`) and none before `suggestSnoozedUntil`; a **no** snoozes suggestions `SUGGEST_SNOOZE_NO_DAYS` (14) days, an applied **yes** `SUGGEST_SNOOZE_YES_DAYS` (28), and a snooze is never shortened (`snoozeUntil`); an unanswered suggestion is snoozed 14 days at the next Sunday review, or 28 days after two ignores (question 179). **In the Sunday review** (`reviewPrompt`, `scheduler.ts`): the suggestion is the review's one prompt, its line last and the review shortened to make room; the order when several want the place is a waiting money question, then the suggestion, then the leftover offer. While a money question is asked and still waiting (asked within 24 hours, or with no time), no suggestion is offered and the review is as before; if a queued question would ride the message, the review goes without the leftover offer, that question is the prompt and the suggestion waits for another week. The suggestion is marked offered (and its flow opened) only when the review carrying it is really sent. **On demand**: "any suggestions", "do you have any suggestions for my budget", "how can I improve my budget" (`planSuggestTurn`; anchored shapes, no digit) offer the engine's suggestion now (the snooze and the one-a-week rule do not hold it back), or say in one line there is nothing to change; with no plan in use the text is routed as before, and with a money question still waiting no suggestion is offered and no flow is opened, so a bare "1" or "yes" still answers that question. **The answer** (`planSuggestFlowTurn`): only yes and no words answer it (the prompt shows no numbered options, so a bare "1" or "2" is read fresh, because it may be meant for a money question); a yes applies it (a rebuild is made from the engine again), keeps the targets summing to the weekly figure exactly, says old and new in one line, saves the plan in its read-back shape and leaves one undo entry (undo puts the earlier targets back and leaves suggestions resting as a no would); a no changes nothing; anything else drops the flow and the text is read fresh. A plan that changed since the offer, or no longer applies, is left as it is. **With `PLAN_AUTO_ENABLED` off, Stash never changes the plan without a yes.** With it on, a small eligible category move may be made after a non-refused free-text Sunday review carrying the notice and undo instruction; held or template reviews do not apply it. See 15.10.

### 15.8 "This has to last until…"

`runwayTurn`, `src/brain/runwayTurn.ts`, `src/engine/runway.ts` (ported from the app's `runwayMath` `runwayDailyFigure`); runs only when `RUNWAY_ENABLED=1` (independent of `CATEGORY_PLAN_ENABLED`). "I've got £120 until the 15th", "£80 has to last till Friday" (and a bare "£120 until Friday") get one line with the daily amount from the engine: "That's about £20 a day until Sun 15th (6 days)." The end day is counted and the figure rounded down, so Stash never promises more a day than the money allows (question 181). It is an answer only: it does not replace the week, change the budget, log a spend or store anything (question 167). Days are calendar days in the person's own zone, so a month end or a clock change cannot move a count. A sentence with a spending word stays a spend; an amount that cannot be read whole, no amount, no day, a day that has passed, a day that could be two (a Friday said on a Friday) or a day over a year away gets one question that says how to answer in one go, never a guessed day. "Until the 5th" said on the 10th means the 5th of next month (`ROLL_PAST_ORDINAL_TO_NEXT_MONTH`) and the answer shows the full date; a month and day within `NEXT_YEAR_WITHIN_DAYS` (92) is next year (question 168).

### 15.9 Bank-app screenshots

`screenshotTurn`, `src/brain/screenshotTurn.ts`, `src/receipts/screenshot.ts` (ported from the app's `lib/scanParsing`); needs `SCREENSHOT_ENABLED` and `MEDIA_ENABLED`. A photo read as `bank_screenshot` from a person with no linked bank gets one line, "I read 6 payments, £84.20, yesterday and today. I left out 2 already counted. Add them?", and nothing is added without a yes. A row is offered only when it is clearly money out, clearly read (confidence at least `MIN_ROW_CONFIDENCE` 0.5), dated today or a day the spend rule allows, not a bill, subscription, rent or savings row, and not the same shop and amount as a counted payment within `DUPLICATE_WINDOW_DAYS` (3). Money in is never added (held, as always); every row left out is counted in the line, never dropped silently. Only today's and yesterday's rows are added (yesterday only when it is a counted day of this week); rows from other days, bills and unclear rows are left out and named (questions 182 and 183). A yes ("add them" and "go on" count) checks the rows again against what is counted now, logs them as the person's own spends through the usual path, and leaves one undo record: one "undo" takes the whole batch back out. A person with a linked bank gets one line saying their bank already sends these; a screen in another currency gets the currency line; an unreadable one adds nothing. Words beside the screenshot are not read for a spend.


### 15.10 Run 8 changes and operational controls

- **Memory:** “forget everything” first names the saved knowledge, baskets and split pay details that will go; an exact yes within the question window confirms it. An intervening ordinary message cancels the confirmation. It does not erase closed owe records or the bank connection. “You can ask about Tesco again” lifts that shop's question stop; answers reset the ignore count.
- **Photos and receipts:** unreadable photos accompanying words add a short photo note to the same reply. A tax-shaped reconciliation gap is offered as an explicit tax confirmation. Small-format shops have distinct keys; main-shop fallbacks are labelled. Personal labels are filtered before sharing.
- **Search:** weapons, vapes/tobacco, alcohol and gambling finds are refused; ordinary kitchen knives and wine glasses remain eligible. A find allows 25 seconds per page and 40 seconds overall; grocery limits are unchanged. Typed caps may be sent through `SEND_CAP_TO_SEARCH` and always filter offers locally. The live comparison is inconclusive; no default was changed from it.
- **Shared prices:** receipt evidence takes priority over searched evidence. Searched regular prices are fresh for seven days; loyalty prices expire at their stated end or seven days when none was read. Anything but `SHARE_SEARCH_PRICES=1` stops reads and writes. Removing the API key alone does not stop stored prices being served. A stored find can also be served while new searches are paused or quota-exhausted.
- **Split payment checks:** exact share amount and a matching person name/reference can mark paid; amount-only matches ask. Confirmed payer aliases are remembered. `URGENT_NOTES_ENABLED=1` enables immediate split paid/check notes, respecting quiet hours, the window/template rules and the urgent cap. STOP ends request pages permanently; START does not restore them. Nigeria uses bank transfers only. GB supports the documented optional pay links.
- **Money owed:** `OWE_ENABLED=1` enables “I owe Jay £20”, a due-day question, an engine-based suggestion and requested reminder. “Paid Jay” closes the note without logging a cash spend. A bank outflow can prompt confirmation; the obligation itself never moves money or changes spending. Closed notes remain until data deletion.
- **Bank requirement:** `BANK_REQUIRED=1` requires a linked bank. Ended consent starts a seven-day grace period (`RELINK_GRACE_DAYS` overrides it); a provider outage does not. After grace, feature mutations and proactive reminders pause until relinking. STOP, help, billing and deletion remain available. Billing is not automatically paused or credited.
- **Small plan changes:** `PLAN_AUTO_ENABLED=1` also needs `CATEGORY_PLAN_ENABLED=1`. Eligible changes are at most the larger of 10% of the week and £10 / ₦20,000; the total budget is preserved. The notice explains undo; undo blocks automatic changes in those categories for 28 days. Larger changes and rebuilds still ask. Six weeks of history are required to build a category plan.
- **Plaid:** `BANK_PROVIDER_GB=plaid` selects the fixture-tested hosted Link provider; unset keeps TrueLayer. `PLAID_CLIENT_ID`, `PLAID_SECRET`, `PLAID_ENV` configure it. No real Plaid validation has been done. Relinking currently leaves the old Item in place; STOP does not remove a bank link, while deletion requests removal.

Current validation, accepted limits and owner decisions are in `reports/PHASE-15.md` through `PHASE-19.md`. The privacy additions remain a draft with marked owner gaps. Final review and template submission are outstanding.

## 16. Run 10 (16 Nov 2026): photos with context, Plaid transfers, follow-ups

Brief: `docs/stash-assistant/BUILD-LOOP-RESUME-7.md` (main checkout). Every new behaviour is off unless its switch is exactly `'1'`; the Plaid fixes are always on, Plaid only.

### 16.1 Switches and constants
| Switch / constant | Default | What it does |
|---|---|---|
| `PHOTO_SPLIT_ENABLED` | off (needs `MEDIA_ENABLED`, `SPLIT_ENABLED`) | "split this with Jay" after a receipt photo splits that receipt; a bank screenshot with split words splits one row (`pickSplitRow`), asking "Which one…?" when the words don't pick it. Works with `SCREENSHOT_ENABLED` off. |
| `PHOTO_WAIT_ENABLED` | off | A photo with no words is held `PHOTO_WAIT_MS` so words sent next become its caption; a split text sent up to `PHOTO_CONTEXT_BACK_MS` before a photo is joined to it. |
| `PHOTO_WAIT_MS` | 8000 (0 to 20000; 0 = no wait) | Wait after a words-less photo. |
| `PHOTO_WAIT_MAX_MS` | 20000 | Longest hold while more photos keep arriving. |
| `PHOTO_CONTEXT_BACK_MS` | 60000 | Words-first, photo-second join window. |
| `SCREEN_SPLIT_MIN_CONFIDENCE` | 0.6 | A screen row must be read at least this surely to be split. |
| `CONVO_TOPIC_ENABLED` | off | A trip/purchase/plan subject ("I want to go to Dubai") is kept; short replies fill its cost and when; the afford answer is deterministic; one goal offer. |
| `TOPIC_LIVE_MS` / `TOPIC_KEEP_MS` | 30 min / 24 h | A bare reply belongs to the subject / it can be named again, then it is deleted. |
| `THREAD_WINDOW_MS` / `THREAD_MAX_TURNS` | 6 h / 8 | Model thread window (switch on only); the subject's opening is always included. |
| `TOPIC_GOAL_OFFER` | true | Offer a savings goal once per subject. |
| `UK_OWN_WORDS_ARE_OWN` | true | "OWN ACCOUNT" / "TO SELF" / a bank-app top-up is the person's own money unless a person or shop is named. |

### 16.2 Plaid transfers (always on, Plaid only)
- Plaid payments now go through the unmatched-transfer rule (`engine/moves.ts fromLiveBank` includes `plaid_`): a bare transfer to a bank is asked about and counted meanwhile; "My own account" retypes it and later ones.
- With no `transaction_code`: a cash withdrawal is cash, a card or loan payment is a bill payment (so a card payoff pairs with the card's credit), a cash or cheque deposit is a plain credit.
- Counterparty: merchant name, then `payment_meta.payee`/`payer`, then the first counterparty name. Only a `STASH-XXXX` reference from `payment_meta.reference_number` is added to the matched text. Payee and payer names never reach a model.
- Distinctive official account names count as own names on transfer rows only (never on fees, loan or card payments, purchases); money in may always name an own account.
- Not built: keeping each account's last digits (owner question 7).
- Ground truth: `npm run check:plaid -- transfers` (sandbox only), fixture `test/fixtures/plaid-sandbox-transfers.json`.

### 16.3 Always-on split fix
A payment the engine reads as the person's own (savings words, an own pair, a card payoff waiting, a remembered "my own account") is never offered as a split's payment.

## 17. Security run (16 Nov 2026): switches, constants and the order to turn them on

Brief: `docs/stash-assistant/SECURITY-BUILD-BRIEF.md` (main checkout). Branch `feat/assistant-security` from 44ac324c. Every new behaviour is off unless its switch is exactly `'1'`; with every switch off, replies and `out/` are as at the base. Owner documents: `docs/security-page.md` (public page, draft, every claim tied to a test by `test/securityClaims.spec.ts`), `docs/security-runbook.md`, `docs/privacy-additions.md` ("Security run additions"). Reports: `reports/SECURITY-PHASE-1.md` to `SECURITY-PHASE-7.md`, `reports/SECURITY-STATE.md`.

**P3 changed, 16 Nov 2026 (owner answer 192: "yes we should be able to transfer money").** The promise was "Stash cannot move your money"; it is now **"Stash never moves money without your approval at your bank"**, true with sending on or off. What pins it: `src/bank/plaid.ts` stays read-only (`PLAID_ALLOWED_PATHS`, `PLAID_ALLOWED_PRODUCTS` gained nothing); `src/bank/plaidPayments.ts` is the one file that may build a payment request, and its own guard (`PLAID_PAYMENT_PATHS`, `paymentRequestProblem`) refuses every call before the network unless `SEND_MONEY_ENABLED` is exactly `'1'` (`test/readOnlyBank.spec.ts`, "the one named payments exception"); Stash only sets a payment up after the person asks in chat and replies YES, and the person approves it in their own bank's app; Stash holds no credential that can approve one (`src/brain/sendMoneyTurn.ts`, `test/sendMoney.spec.ts`). TrueLayer and Mono stay read-only. The switch is the product's (run 10, section 16), not this run's. The public page (`docs/security-page.md`, claims `never-without-approval` and `payment-set-up`), the chat's answer to "can you move my money" (`SAFETY_MOVE_MONEY_SEND` while `SEND_MONEY_ENABLED=1`; unset, the old answer, byte for byte) and the claims test (which refuses the old wording while send money is in the code) follow it. Open: question 235 (a Face ID check before an approval link to a new payee).

### 17.1 Always on (no switch)
| What | Where | Test that pins it |
|---|---|---|
| Read-only banks: a Plaid path, a Plaid product, a TrueLayer scope or address, a Mono endpoint or scope not on its allow-list is refused before any network call; a static scan finds no payment URL in `src/` outside the one named exception, `src/bank/plaidPayments.ts`, which refuses all of its calls unless `SEND_MONEY_ENABLED=1` (P3 after owner answer 192) | `src/bank/plaid.ts` `PLAID_ALLOWED_PATHS`, `PLAID_ALLOWED_PRODUCTS`; `src/bank/plaidPayments.ts` `PLAID_PAYMENT_PATHS`, `paymentRequestProblem`; `src/bank/truelayer.ts` `TRUELAYER_ALLOWED_SCOPES`; `src/bank/mono.ts` `MONO_ALLOWED_ENDPOINTS`, `MONO_ALLOWED_SCOPES` | `test/readOnlyBank.spec.ts`, `test/sendMoney.spec.ts` |
| Plaid's Auth (account number, sort code) only with `SPLIT_ENABLED=1` (follows that switch) | `src/bank/plaid.ts` `plaidAsksForAuth` | `test/readOnlyBank.spec.ts`, `test/run8Plaid.spec.ts` |
| `SIMULATOR=1` beside a live setting refuses to start (Plaid or TrueLayer not sandbox, a Stripe or Mono key that is not a test key; unsure = live) | `src/server/liveGuard.ts` | `test/simulatorLiveGuard.spec.ts` |
| Isolation sweep: person A never sees person B on any reply, route, log, event, model or Parallel payload, or shared table | `test/helpers/sweep.ts` | `test/isolationSweep.spec.ts` |
| One choke point for every model request: token links, secrets, account-like numbers and dotted sort codes masked | `src/brain/modelSafe.ts` `assertModelSafe` | `test/modelSafe.spec.ts` |
| A receipt line that names a person is not shared to the price book; Stash token links never reach a model | `src/prices/book.ts`, `src/brain/prompt.ts` | `test/priceBookNames.spec.ts`, `test/isolationSweep.spec.ts` |
| Page headers on every HTML page (`no-store`, `noindex`, `nosniff`, per-page CSP, `frame-ancestors 'none'`, HSTS on https, `no-referrer` on token pages); `WAITLIST_NOINDEX` true (question 221) | `src/server/pageHeaders.ts` | `test/pageHeaders.spec.ts` (every page `noindex, nofollow`) |
| `npm run retention:report` (read-only, counts only) | `scripts/retention-report.ts` | `test/retentionReport.spec.ts` |
| `npm run rekey -- <db>` (server stopped; backup first; one transaction; `STORE_KEY_NEXT`, `BANK_TOKEN_KEY_NEXT`, `ANALYTICS_KEY_NEXT`) | `src/store/rekey.ts`, `scripts/rekey.ts` | `test/rekey.spec.ts` |
| `npm run lockdown -- <db> [--yes] [--notify]` (dry run without `--yes`; `LOCKDOWN_REVOKE_TIMEOUT_MS` 15 s per provider call, `LOCKDOWN_CONCURRENCY` 4) | `src/server/lockdown.ts`, `scripts/lockdown.ts` | `test/lockdownCli.spec.ts` |
| The public claims and their guards | `docs/security-page.md` | `test/securityClaims.spec.ts` |

### 17.2 Switches and constants
| Switch / constant | Default | What it does | Test that pins it |
|---|---|---|---|
| `PROVIDER_GUARD` | off | Only providers on `CONFIRMED_PROVIDERS` are called; a keyed one not on it is left out (text and vision), one start-up line names it. | `test/providerGuard.spec.ts` |
| `CONFIRMED_PROVIDERS` | empty (= none) | Comma list from `claude`, `openai`, `gemini`, `xai`, `parallel` (`GUARDED_PROVIDERS`). Unreadable or empty with the guard on: nothing confirmed. | `test/providerGuard.spec.ts` |
| `SECRET_GUARD_ENABLED` | off | A card number, CVV, PIN, password or one-time code typed in chat becomes `[private details removed]` in the inbox, gets one fixed line, never logged; a spend beside it is still logged. | `test/secretTurn.spec.ts` |
| `RECORD_RETENTION` | off | Daily (`RECORD_RETENTION_EVERY_MS` 24 h): blanks old message words, removes old bank rows (never one that changes a figure), removes lapsed records after revoking their banks. | `test/recordRetention.spec.ts` |
| `MESSAGE_TEXT_KEEP_DAYS` | 30 (min 2) | Message words kept this long; the entry (id, time, kind) stays. | `test/recordRetention.spec.ts` |
| `BANK_ROW_KEEP_DAYS` | 400 (min 366) | Bank rows kept this long; quarterly, termly and yearly bill and pay rows kept. | `test/recordRetention.spec.ts` |
| `LAPSED_DELETE_DAYS` | 90 (min 30) | Silence after which a non-customer (free week ended unpaid, subscription ended, STOP) is removed; paying, free-week, founder or unsure records are kept. | `test/recordRetention.spec.ts`, `test/retentionReport.spec.ts` |
| `SEAL_SIDE_FILES` | off | Seals `data/waitlist.json`, `data/early-access-buyers.csv`, `data/waitlist-unreached.csv` with `STORE_KEY`, mode 600, plain copies kept as `*.migrated` (`SIDE_MIGRATED_SUFFIX`). The category library holds no personal data and is left alone. | `test/sealedSideFiles.spec.ts` |
| `PASSKEY_ENABLED` | off | Face ID (WebAuthn passkeys, `node:crypto` only) at the risky moments (`RISKY_ACTIONS`), the `/verify` page, the bank-page offer, "add/remove face id", the payback hold, private mode, the S6.4 notices. | `test/passkey.spec.ts`, `test/verifyRoutes.spec.ts`, `test/securityS4.spec.ts`, `test/privateMode.spec.ts` |
| `PASSKEY_RP_ID` | unset (= host of `PUBLIC_BASE_URL`) | The rp id passkeys are tied to. | `test/passkey.spec.ts` |
| `PASSKEY_ALLOW_TEMP_DOMAIN` | off | Lets a passkey be added on a temporary address (not https, `localhost`, `*.up.railway.app`). Demo and tests only. | `test/passkey.spec.ts`, `test/verifyRoutes.spec.ts` |
| `PASSKEY_CHALLENGE_TTL_MS` | 5 min (code) | A challenge's life; single use. | `test/passkey.spec.ts` |
| `VERIFY_LINK_TTL_MS` / `VERIFY_MAX_FAILS` | 10 min / 5 (code) | A verify link's life; failed checks before it dies. | `test/verifyRoutes.spec.ts` |
| `VERIFY_LINKS_MAX` | 5 (code) | Live verify links per person; a new one past it drops the oldest. | not pinned by name |
| `PASSKEYS_MAX` | 5 (code) | Passkeys per person. | `test/passkey.spec.ts` |
| `PASSKEY_ALGS` | ES256 (-7), RS256 (-257) (code) | The only algorithms accepted. | `test/passkey.spec.ts` (refuses -8, -35 and a key that is not the algorithm it claims) |
| `PAYEE_CHANGE_HOLD_MS` | 12 h (code) | Without a Face ID check, new payback details wait this long; split pages show the old ones; UNDO CHANGE discards. | `test/securityS4.spec.ts` |
| NOT ME (P4 audit, `PASSKEY_ENABLED=1`) | on with the switch | The reply every notice names. Cancels only: a waiting payback change, every live verify link, every passkey that is not yet strong (younger than `PASSKEY_TRUST_MS`, not from the bank-link page). Never a strong passkey, confirmed details or private mode. Read as the reply only after a recent notice or with something to cancel (`src/lock/notMe.ts`). | `test/securityP4Recovery.spec.ts` |
| `NOT_ME_WINDOW_MS` / `NOT_ME_REPLIES_PER_DAY` | 24 h / 3 (code) | How long after a notice HELP gains the NOT ME line; NOT ME replies in a rolling 24 h (past it the cancelling still runs, with no reply). | `test/securityP4Recovery.spec.ts` |
| `LOCKED_TOPICS` | balance, payments, income, payee_details, bank_list (code) | Private mode: these go behind a verify link. | `test/privateMode.spec.ts` |
| `HIDDEN_REPLY_WINDOW_MS` | 12 h (code) | Private mode: the next text within this window releases the held message. | `test/privateMode.spec.ts` |
| `PRIVATE_HELD_MAX` / `REVEAL_LINKS_MAX` | 5 / 3 (code) | Most held messages; most live reveal links (so a burst of locked questions never pushes out a risky action's link). | not pinned by name |
| `DORMANT_GUARD` | off | A number with no text, bank sign-in or Face ID check for `DORMANT_DAYS` gets only the verify line; proactive messages in the hidden form. | `test/securityS4.spec.ts`, `test/isolationSweep.spec.ts` |
| `DORMANT_DAYS` | 90 days (code) | Quiet days before dormant (day 89 normal, day 91 dormant). | `test/securityS4.spec.ts` |
| `DORMANT_FRESH_START_MS` | 10 min (code) | How long the fresh-start YES is awaited. | `test/securityS4.spec.ts` (the offer and YES; the 10 minutes not by name) |
| `SECURITY_WATCH_ENABLED` | off | In-memory counters, one operator line an hour per kind, plain counts in `/api/health`. | `test/securityCounters.spec.ts` |
| `PASSKEY_ALERT_PER_HOUR` | 20 (1 to 100000) | Failed Face ID checks across everyone in an hour before the line. | `test/securityCounters.spec.ts` |
| `DORMANT_FAIL_ALERT` | 5 (1 to 100000) | Failed verifies on one quiet number before the line. | `test/securityCounters.spec.ts` |
| `WEBHOOK_SIG_ALERT_PER_HOUR` / `DEAD_TOKEN_ALERT_PER_ADDRESS` | 20 / 30 (code) | Bad webhook signatures an hour; dead-link hits per address an hour (kept equal to the page limiters). | `test/securityCounters.spec.ts` |
| `MAX_WATCHED_KEYS` | 10,000 (code) | Memory bound for the per-address and per-number tables. | not pinned by name |
| `DATA_VIEW_ENABLED` | off | "what data do you have" (counts and dates only) and "export my data" (a risky action; one JSON download from an allow-list, scrubbed). The export also needs `PASSKEY_ENABLED=1`. | `test/dataView.spec.ts`, `test/isolationSweep.spec.ts` |
| `EXPORTS_PER_DAY` | 2, rolling 24 h (code) | Counted at the ask and again at delivery. | `test/dataView.spec.ts` |
| `SAFETY_ANSWERS_ENABLED` | off | Fixed answers to four safety questions (whole message); the AI-training answer only while `PROVIDER_GUARD=1` and every keyed provider is confirmed; the money answer follows `SEND_MONEY_ENABLED` (unset: "No. I can only read your bank…", unchanged; `1`: `SAFETY_MOVE_MONEY_SEND`, "Not without your approval…"). | `test/safetyAnswers.spec.ts` |
| `SEND_MONEY_ENABLED` (the product's switch, run 10, not this run's) | off | "Send £20 to Jay" from the chat: Stash sets the payment up at Plaid and sends a link; the person approves it in their own bank's app. Unset, `src/bank/plaidPayments.ts` refuses every call before the network. | `test/sendMoney.spec.ts`, `test/readOnlyBank.spec.ts` |
| `HOME_COUNTRY_ENABLED` (the product's switch, owner request 17 Nov 2026) | off | Where the person lives decides where Stash searches: assumed from the linked bank's currency, asked once ever ("…Is that right, or which country do you live in?": at the end of sign-up when that turn asks nothing else, otherwise on the first search result; also needs `SEARCH_ENABLED=1`), saved as `profile.homeCountry` on "yes", a country, or "I live in X" at any time. Once said it also decides the time zone (`bank/countries.ts timeZoneFor`): a one-zone country at once (said in the saved line); a several-zone country (US, CA, AU, BR, MX) asks "What time is it there right now?" once (at most twice ever, one re-ask), keeps `profile.homeTz`; "my time zone is Pacific" / "what time zone am I in" any time; moving clears it. Never `profile.country`, the currency, the bank provider or the price. Unset, nothing is asked or kept and the time zone is as before. | `test/homeTurn.spec.ts`, `test/markets.spec.ts`, `test/homeTimeZone.spec.ts` |
| `NORTH_AMERICA_BANKS_ENABLED` (owner request 17 Nov 2026) | off | Canadian and US banks through Plaid. Canada (3) and the US (4) join the country question (`bank/countries.ts countryList`; a +1 number never decides, it is asked), the public sign-up takes CA/US (refused by the server when off), Plaid links with `country_codes` from the person's country in English, reads accounts in CAD/USD and refuses an account in the other currency. Money shows as "$" (typed "$20", "20 bucks" are their own; "US$"/"C$" of the other dollar country is another currency). CAD/USD thresholds in `money.ts` THRESHOLDS (owner question). Price $8.99 CAD / $6.99 USD a month (`billing/price.ts` CA_MONTHLY_CENTS / US_MONTHLY_CENTS, the £4.99 scaled like the thresholds). Send money, pay-back details and basket questions are off for them with one line. Unset: the UK and Nigeria only, every reply, list and request as before. | `test/northAmerica.spec.ts` |
| `SCAM_GUARD_ENABLED` | off | One warning line added to the reply for a well-known scam shape (`SCAM_PATTERNS`), at most `SCAM_LINE_PER_DAY` (1) a day. | `test/scamGuard.spec.ts` |
| `STORE_KEY_NEXT` / `BANK_TOKEN_KEY_NEXT` / `ANALYTICS_KEY_NEXT` | unset | Read by `npm run rekey` only. | `test/rekey.spec.ts` |
| `WA_TEMPLATE_HIDDEN_*` | unset | The four hidden-form templates (private mode and quiet numbers outside the window); unset = not sent (`no_template`). | `test/whatsappWindow.spec.ts` |

### 17.3 The order to turn them on
One at a time, each after a backup and a day of watching the log (`docs/security-runbook.md` section 11):
1. `PROVIDER_GUARD`, with `CONFIRMED_PROVIDERS` set first (question 204)
2. `SECRET_GUARD_ENABLED`
3. `SECURITY_WATCH_ENABLED`
4. `PASSKEY_ENABLED`, after the final web address is settled (question 213)
5. `DORMANT_GUARD`
6. `DATA_VIEW_ENABLED`
7. `SAFETY_ANSWERS_ENABLED`
8. `SCAM_GUARD_ENABLED`
9. `SEAL_SIDE_FILES`
10. `RECORD_RETENTION`, last, after `npm run retention:report` and a backup

This is the brief's order (S7.3: `PROVIDER_GUARD`, `PASSKEY_ENABLED`, `DORMANT_GUARD`, `DATA_VIEW_ENABLED`, `SCAM_GUARD_ENABLED`, `RECORD_RETENTION` last) with the switches it does not name placed by what the code needs: `SECRET_GUARD_ENABLED` and `SECURITY_WATCH_ENABLED` are invisible and depend on nothing, so they go early, and the watch then counts failed Face ID checks from the first day `PASSKEY_ENABLED` is on; `DATA_VIEW_ENABLED`'s export needs `PASSKEY_ENABLED`; `SAFETY_ANSWERS_ENABLED`'s AI answer needs `PROVIDER_GUARD`; `SEAL_SIDE_FILES` changes files on disk and goes just before retention.

`SEND_MONEY_ENABLED` is not in this list: it is the product's switch (run 10, owner answer 192), turned on by the product's own steps (Plaid's production approval for Payment Initiation, an FCA position, privacy and terms lines for saved payees). It needs none of the security switches and none of them needs it. When it goes on in production, publish the security page's `payment-set-up` line with it; the `never-without-approval` promise is true either way.

### 17.4 Accepted limits (said on the security page)
Chat is not end-to-end encrypted to us (Twilio and Meta, or LoopMessage, carry it; the server reads it; the model sees what is sent). Delivered messages stay on the phone. The store loads everyone into memory, so a break-in to the running server can read live data. Face ID does not stop someone who knows the phone's passcode. With private mode off, figures already sent can be read by anyone who opens the chat. Added 16 Nov 2026 (P3 after owner answer 192): someone with the person's unlocked phone who can also get into their bank's app could approve a payment set up in chat; Stash cannot approve anything itself.
