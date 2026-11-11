# Stash Assistant: how it works now

This file describes the code at commit `434ea672` (branch `feat/stash-assistant-product`, folder `stash-assistant/`).
It is the product description, not a build plan. Where a phase report and the code disagree, the code is right and
this file says what the code does. The history (what was built, in what order, what was reviewed) stays in
`reports/PHASE-0.md` to `PHASE-6.md`, `reports/BUILD-SUMMARY.md` and `REPORT.md`.

How to read it. Names in `code font` are files, functions or settings; the value at this commit is in brackets,
for example `OPEN_QUESTION_MS` (30 minutes). "Owner question" means a decision only the owner can make; every one
is listed once in section 14. "Not verified" means the code is written from a provider's documents and has never
met the real provider.

Sections:
1. What Stash is, and the product rules
2. How the figures are made
3. Running in real time
4. The two channels
5. Sign-up, the free week, and the first chat
6. Bank linking and sync
7. Per-country behaviour
8. Understanding people
9. Billing
10. Stopping, and your data
11. Lock-down
12. Running it
13. What is measured
14. What is still open

---

## 1. What Stash is, and the product rules

### 1.1 What it is

Stash is an assistant you text instead of an app you open. A person signs up on a web page, links their bank
(read-only), and then talks to Stash on WhatsApp or iMessage. Stash works out what they can spend this week and
about how much a day, sends a recap every Sunday, warns when a day goes over, and answers short questions
("what can I spend today?", "spent 12 on lunch", "undo"). When it is not sure what a payment is, it asks. It
never moves money.

It is one Node 22 process (Fastify web server, one SQLite file, one timer) in `stash-assistant/`. Nothing in it
imports the app. A model (OpenAI, Claude or Gemini) is optional and only helps with free-text questions; with no
key the rules and the written templates answer everything.

| Folder | What lives there |
|---|---|
| `src/engine/` | The money maths. Pure: no clock, no network. Detects pay, bills and moves; builds the week and the day. |
| `src/brain/` | Understands a text: rules first, a model only when unsure, the number guard, memory, undo, STOP, the free week. |
| `src/scheduler/` | The five daily moments, the one-message-a-day rule, the 60-second ticker, the demo buttons. |
| `src/bank/` | TrueLayer (UK) and Mono (Nigeria), sealed credentials, the daily sync, the demo bank. |
| `src/billing/` | The price per country, Stripe events, who has access. |
| `src/transport/` | Twilio (WhatsApp) and LoopMessage (iMessage) sending, the "texted first" rule. |
| `src/server/` | Web routes, webhooks, link and pay pages, locks, health. |
| `src/store/` | SQLite store (the server), JSON store (tests and demo only), backup and migration. |
| `src/copy/` | Every word Stash sends. Figures are passed in, never made here. |
| `src/fixtures/`, `web/`, `scripts/` | Four demo people (Sam, Priya, Jay, Alex), the pages, the command-line tools. |
| `docs/whatsapp-templates.md` | The WhatsApp template texts the sender uses outside the 24-hour window (not yet submitted; must match `src/transport/templates.ts`). |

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
   - the opt-in morning reminder (`CAP_EXEMPT` = only `reminder`);
   - replies to something the person just texted, the sign-up chat, and the answers to STOP, START, HELP and DELETE (they are conversation, not proactive).
5. **Quiet hours are 21:30 to 08:00 local.** Nothing proactive goes in them (`isQuietHours` in `src/clock.ts`: 21:30 or later, or before 08:00; 08:00 itself is allowed). "Local" is the person's own zone (section 3.6). A reply to a text the person has just sent is not held back, and sign-up messages that were held are released at the moment of the person's first text, even in quiet hours.
6. **Short.** This is held partly by rule and partly by intention:
   - a model reply is rejected if it has more than 3 sentences (`MAX_REPLY_SENTENCES`), more than 600 characters (`MAX_REPLY_CHARS`) or more than one `?`; whole sentences beyond 40 words are cut (`MAX_REPLY_WORDS`);
   - each written message has a length limit: 600 characters, 700 for the Sunday review, 1,000 for the demo welcome (`LIMITS` in `format.ts`);
   - every first-chat message is at most two short sentences and Stash sends at most two messages in a row (held by `test/onboardingTrim.spec.ts`);
   - the product aim is "one or two short sentences", and the model's own instruction says 1 to 2 short sentences under 35 words (`SYSTEM_PROMPT`); the guard allows three (question 7 in section 14).
7. **Kind, plain words.** `BANNED_WORDS` in `format.ts` lists shame and jargon words ("overspent", "failed", "obligation", "shortfall", "provisional" and so on). Tests run the written copy through it, `composeProactive` and `withQuestion` check it when they join messages, and the number guard checks model replies against it. "You went £14 over today", not "you overspent".

### 1.3 Where the words come from, and what a model sees

All wording is in `src/copy/`. The model's system prompt is one shared text in `src/brain/prompt.ts`, sent unchanged to
OpenAI, Claude and Gemini (`test/llm-selection.spec.ts` holds that). Which model is used: with `LLM_PROVIDERS` unset,
exactly one, the first of OpenAI (`gpt-4o-mini`), Claude (`claude-opus-5-5`, effort low, 15 s limit) or Gemini
(`gemini-2.5-flash`, 8 s limit) that has a key, with no fallback. With `LLM_PROVIDERS` set (for example `openai,gemini`),
every listed provider with a key is tried in that order (`src/brain/llm.ts`).

What leaves for a model provider (`contextForPrompt`, `src/brain/prompt.ts`): the name they signed up with, this week's and today's figures as words, this week's bill labels, their goals, the question waiting, the last 8 messages of the conversation as written, and the plans and facts Stash remembers (section 8.4). Never their phone number or email. For labelling shops (`categoriseWithLibrary`), the raw bank text of the first payment under each new wording is sent too, which can include a person's name if the payment was a transfer to one (question 68).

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

`src/scheduler/ticker.ts`. When the server starts it runs one tick at once, then one every `TICK_INTERVAL_MS` (60 seconds). Ticks never overlap: a tick still running makes the next one skip itself. Stopping the server waits for a tick in flight. One person failing in a tick never stops the others (`tickAll`).

### 3.3 The five moments in a person's day

`src/scheduler/slots.ts`, each in the person's own zone:

| Time | What happens |
|---|---|
| 08:00 | An over-budget alert held overnight goes out (unless daily reminders are on, then 08:30 carries it). Anything still owed from yesterday goes now, unless it will ride on a promised message later today. |
| 08:30 | The opt-in daily reminder (`daily on` / `daily off`), with bills due today or tomorrow. |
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
- `proactiveAllowed`: not in quiet hours, and no proactive message already sent that local day. Sending sets `flags.lastProactiveDay`. Only the opt-in reminder skips the day check.
- The over-budget alert is sent straight away by `afterNewTxns` (`src/brain/events.ts`): once a day, and again only if the whole week flips to over; after "you've gone past this week" there is no more until Sunday. In quiet hours it is held to 08:00 (`flags.heldOverAlert`). A cash log gets no separate alert; its own reply says it.
- A pay-landed note ("your Deliveroo pay came in £X lower than I planned on") goes only for pay that is not fixed and differs by more than 20% from what Stash planned on (`INCOME_DIFFERENCE`). A bill heads-up goes two days ahead for a counted bill that is at least 25% of the week's budget (`HEADS_UP_SHARE`), at most 3 in a message (`MAX_HEADS_UPS`).
- A message that certainly did not go does NOT use up the day (task 8.1): the sender refused it (a number that has not texted first, one that has stopped), did not try (WhatsApp outside the 24-hour window with no template, no approved template id, today's template already gone), or the provider answered no (a 4xx). The day is claimed before the send and given back (`claimDayAndSend`), so the next allowed message that day can still go. The parts it carried stay marked as told (their `done` runs before the send): a refused part is dropped, never sent later, so it cannot go twice. A timeout or no answer still uses the day (it may have gone), and a send the provider accepts and then fails is not retried (section 4.5). The `review_sent` count ignores all of these.
- WhatsApp outside the 24-hour window (section 4.1): the day's message is one approved template, the lead part's only (`templateLead`: the first part in `PART_ORDER` that has one); the other parts stay owed or wait. With no part that has a template, today's template already gone, or no SID for the lead's, nothing goes, every part stays owed and the day is not used. The opt-in morning text does not take the template when a promised message is due later that day.

---

## 4. The two channels

### 4.1 WhatsApp (Twilio)

- Plain REST, no SDK (`src/transport/twilio.ts`). Needs `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`. A number is only ever texted if it is in `ALLOWED_WHATSAPP_NUMBERS`; there is no "everyone" setting (section 14.3).
- Inbound: `POST /webhooks/twilio`. Each step refuses by changing nothing, in this order (`src/server/routes.ts`): the signature (`X-Twilio-Signature`, HMAC-SHA1 over `PUBLIC_BASE_URL` + path + the sorted form fields, constant-time; a bad or missing one, or no `PUBLIC_BASE_URL` on a live server, is a 403); the allow-list (not listed: ignored, empty 200); an empty body; the replay check (`MessageSid`); the per-sender limit (`INBOUND_PER_SENDER` = 30 a minute, extra texts dropped with no reply); then the brain. The webhook waits at most 10 seconds (`webhookWaitMs`) for the brain, then answers an empty reply; Stash's own replies go out through the REST API, not the webhook answer.
- WhatsApp only lets a business send free text within 24 hours of the person's last message (`flags.lastInboundAt`; `windowOpen` in `src/transport/templates.ts`: no time, an odd time, or exactly 24 hours counts as closed). Inside it Stash sends free text. Outside it only an approved template goes (Twilio Content API, `ContentSid` + `ContentVariables`, the SID from `WA_TEMPLATE_<NAME>_<LANG>`; `en_GB`, or `en` for `+234` numbers), at most `MAX_TEMPLATES_A_DAY` (1) a day, and only for the kinds `KIND_RULES` allows; variables are engine figures only. Otherwise nothing is sent and the message is recorded as `no_window`, `no_template` or `template_cap`. `docs/whatsapp-templates.md` holds the texts and must match the code (a test compares them). None is submitted yet, so until the SIDs are set nothing goes outside the window.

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
- Each Twilio or LoopMessage call is given up after `SEND_TIMEOUT_MS` (10 seconds); a timed-out send is recorded as failed and never re-sent by any path.
- Duplicate inbound texts are dropped by the provider's message id. Ids are kept in the store for `SEEN_ID_TTL_MS` (7 days) and `MAX_SEEN_IDS` (5,000), recorded before the work is done, only after the signature has passed. A restart does not forget them.

---

## 5. Sign-up, the free week, and the first chat

### 5.1 Where sign-up comes in

The sign-up form is `POST /api/onboard` (page `/`, `web/onboard.js`). **It is an admin route: it exists only with `SIMULATOR=1`, behind `ADMIN_SECRET`.** A server without `SIMULATOR=1` has no way to create a person (section 14.3). It needs: a name (up to 40 characters), a phone number with country code (`+` then 8 to 15 digits), an email (required for the real-bank flow, optional for demo banks), a ticked consent box, the app (WhatsApp or iMessage), and a bank: `bank` (`BANK_IN_CHAT`) for the real flow, or the id of one of the four demo people. Sign-ups are limited to 10 an hour per address and 3 an hour per phone number (`SIGNUP_PER_IP`, `SIGNUP_PER_PHONE`).

A number that already has an account is never replaced, reset or re-welcomed, and no second free week starts (anyone can type anyone's number). If that number has texted Stash, they get one line, "You're already set up. Just text me anytime." (`alreadySetUp`), not in their quiet hours, not while paused, not twice in 24 hours; nothing else changes. If it has never texted, only the consent time and the chosen app are updated, and nothing is sent.

User ids are `u_` plus 128 random bits (`newUserId`); phone lookups go through `store.findByPhone`. Accounts from before that keep their old phone-built ids (credentials are sealed to the id).

### 5.2 The real-bank flow, in order

At most two messages from Stash in a row; each at most two short sentences (lists and links are not counted).
1. `intro`: "Hey Sam 👋 I'm Stash: I'll tell you what you can spend each week, send a recap every Sunday, and answer when you text me. You get 7 days free, no card needed." Then `link`: the bank link and, if the phone number guessed the country, a one-tap way to switch. With an unknown prefix Stash asks "Which country do you bank in? 1 The UK 2 Nigeria".
2. The person taps the link, logs in at their bank (the link page is `/link/<token>`; the token lives `LINK_TTL_MS` = 24 hours, and any text after that gets a fresh link).
3. `bank_linked` ("✅ Monzo approved the link, and I can see 2 accounts. Reading your last few months now…"), then `digest` (the last 30 days: what went out and the top categories, what came in, subscriptions) ending "Is there something you're saving for?".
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

If their country has no price (Nigeria until `PRICE_NG_MONTHLY` is set), the free week never ends: they get one "price coming soon" line on day 6, no link, and updates carry on. When a price is later set for someone whose trial end has passed, the end restarts (today, or tomorrow after 21:30) so a pay link always goes before access ends (`settleTrialPrice`).

### 5.4 The merged pay question

Two or more pay streams that change a lot used to be one question each. In the chat they are one: "Your pay from Deliveroo and Uber changes a lot, so I'll plan on £180 a week for Deliveroo and £140 for Uber (your quieter weeks). OK?" "Yes" settles each at its own figure; "No, ask me one by one" brings the single questions back. A typed amount does not split a total; it goes one by one. Skipping the merged question skips every pay in it; they stay counted at their quieter-week figures (`mergeVariableIncome` in `src/engine/questions.ts`, switched on only from `src/brain/context.ts`).

### 5.5 Names

A name is kept as typed with spaces tidied. Only a name typed all in lower case gets capitals: "mary-jane smith" becomes "Mary-Jane Smith"; "McDonald", "DJ" and "AMMAD" are left alone (`displayName` in `src/copy/format.ts`, applied once at sign-up).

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
| Price per month | £4.99 (`GB_MONTHLY_PENCE` = 499) | `PRICE_NG_MONTHLY` (in kobo; none until set) |

The country is the phone prefix by default and is changed in the chat ("reply 2"). The currency follows the bank account. Money is whole minor units everywhere (pence, kobo).

**Currency follows the account.** A ₦ amount typed on a £ Stash (or £ on a ₦ one) is never logged, saved as a goal or shown back with the wrong sign. Stash says "Your Stash is in pounds, so I can't add ₦500,000. Send it in £?" (`currencyMismatch`) and logs nothing (question 34). A bare number uses the account's currency. A single amount above `amount_cap` (£1,000,000; ₦2,000,000,000; see the table) is refused with one line, for a spend, a goal or a goal top-up.

**Reading naira** (`src/money.ts`, `MONEY_SOURCE`, one reader for everything). `₦1.5m`, `₦1.5 million`, `1.5m naira`, `NGN 500000`, `NGN500,000`, `₦ 500 000` and `500 000 naira` are read. A space may group thousands only for naira, only straight after the ₦ sign or before a naira word, in groups of exactly three digits, and only when a currency word, a joining word ("on", "for") or the end follows. `m` alone is never money. Anything unclear reads as no amount ("₦1500 000", "£12.505", "£5,10"): a sentence we cannot place logs nothing. Not read: "N500" (question 38).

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

**Price and the "price coming soon" path.** `priceFor` (`src/billing/price.ts`): UK is £4.99 fixed. Nigeria is `PRICE_NG_MONTHLY` in kobo, a plain whole number from 1 up to 100,000,000 (₦1,000,000); anything else counts as not set. With no Nigerian price, nothing shows a price, no pay link is sent, the pay page says the price is coming soon, a Nigerian free week never ends, and Stash sends one "price coming soon" line the day before it would. The same one function gives the price shown in texts, on the pay page, and charged by Stripe.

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

Rules decide first. A rules reading of `RULES_SURE` (0.7) or more is acted on. Below it, advice and "can I afford" questions are recognised by rules (`detectTopic`); otherwise the model (if any) classifies the text, and its answer is used only if it is more confident and its amount is the typed amount. From `ACT_ABOVE` (0.6) up Stash acts on the best reading. Below that, or "unknown", Stash does not act: with no model and nothing specific found, it says what it can do ("I'm not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today"."); otherwise it offers the two likeliest meanings as a numbered "did you mean" and acts on none. Advice (investing, loans, tax, pensions) is refused with a fixed line and never goes to a model.

### 8.2 What counts as a spend

`readAmount` and `notSpendKind` in `src/brain/rules.ts` (the rule table is a comment above `readAmount`). In short:
- A spend needs a doing word ("spent", "paid", "bought", "cost me"…) or a signed amount; a bare "8.30" says nothing.
- Planned amounts never log ("might buy a £50 jacket", "I'll pay £30 tomorrow", "dinner tomorrow £30"), nor counts ("bought 4 for £12" asks), nor clock times ("caught the 7.45 train").
- Two amounts that disagree and no doing word says which: log nothing and offer both.
- Not spends: money in ("got paid £500"), money owed ("she owes me £30"), regular costs ("£650 is my rent", "my rent went up to £700"), plans, things from another day ("last Friday"). Each gets one line saying why and logs nothing (question 11).
- A question Stash just asked is answered by "£650" or "650 rent"; it is never a spend.
- **Answer window.** A bare "1", "2", "yes" or "no" answers only the latest question Stash asked within `OPEN_QUESTION_MS` (30 minutes); an older menu or goal question is dropped and the reply is just noted. A sentence in the person's own words ("it's my mum paying me back") answers the latest question for as long as it stays asked (up to the 24-hour skip). A question asked after a flow's own question closes that flow. Only the newest question is ever open.
- Unit prices, quoted prices, savings and balances still log as spends ("I saved £50", "3 coffees at £2.50 each" logs £2.50, "yesterday" logs today); see the known limits in `REPORT.md`.

### 8.3 Undo and corrections

`UNDO_WINDOW_MS` (24 hours); `UNDO_KEEP` (6) changes are remembered. "undo", "take that back" remove the newest change only, in one line ("Removed: £12 on lunch."); "undo the one before" goes further; "undo the £12 lunch" or "undo my answer" names the change. "that's wrong" undoes and asks "What should it be?". "make that £15", "that was rent, not spending", "the £12 was food, not transport", "that was yesterday" change the most recent matching item and say old and new. Stash acts directly only when nothing has happened since; otherwise it names the likely item and changes nothing. A bank payment can be re-categorised or marked "not spending" but its amount and day are the bank's. Nothing older than the window, or from before the last Sunday review, is touched; a goal that has had money put into it since cannot be removed. Rules only, no model.

### 8.4 Memory

`src/brain/memory.ts`, no model. Plans: an event needs both a day phrase and an occasion word in the person's own message ("going out for drinks on Friday"); questions, habits ("every Friday"), the past, other people's plans, hedges ("might"), negations and cooking or hosting at home save nothing. The evening before (18:00, their zone) Stash texts what that day can take with a one-off stretch (`eventRoom`; the other days keep at least `KEEP_SHARE` = 60% of a normal day). A plan Stash replies "I'll text you Thu evening" to is promised; one saved quietly is not (`MemoryItem.promised`). Facts: a short fixed list, and the labels that can exist are exactly "University student", "Student", "Works shifts", "Has a job", "Drives", "Has a pet", "Lives at home" and "Rents" (`FACTS` in `memory.ts`); nothing about health, religion or relationships has a pattern. "what do you remember" lists them; "forget the drinks" removes one; a bare "forget it" is "never mind" and deletes nothing; "no drinks for me Friday" calls off that plan. Facts stay active until the person says "forget", and every active plan and fact (up to 8) is sent to the model with every reply and classify call (`memoryLinesForPrompt`; sent as `knownAboutUser`), with plan days in words ("Fri"), not dates.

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
- Never shared, whatever the source: person names, family words, account numbers, sort codes, NUBANs, phones, emails, transfer wording, `own` answers, keys longer than 60 characters. A two-word person-shaped name is shared from a model label only on a provider-proven card payment (`AI_PERSON_SHAPED_CARD_EXEMPTION` = on; question 43). One-word, four-word or prefixed names ("TOLU", "USSD ADA OBI") are not caught by the name check.
- The library is the file `data/category-library.json` (version 2): not encrypted, and not part of the database or its backups.

### 8.7 Other things a text can do

- `daily on` / `daily off` (morning reminder), `reminders on` / `reminders off` (subscription reminders), `pause` / `mute` and `resume` (a quiet pause, not STOP; the bank feed keeps landing), `help`, "how did you work that out", "what's coming out this week", `goals`.
- Goals in chat: "save £400 for a holiday by March" starts a flow (name, amount, date), shows what it does to the week, and asks to confirm; "add £20 to holiday" tops one up.
- The Sunday leftover offer ("move the £47 into Holiday?") and the shortfall question are one-question flows.

---

## 9. Billing

### 9.1 What people pay and how

Stripe Checkout, mode `subscription`, monthly, in the price from `priceFor` (section 7), built in code: no `STRIPE_PRICE_*` setting exists, so the amount Stripe charges is always the amount Stash shows (`stripeSubscription` in `src/server/linkRoutes.ts`). The pay page is `/pay/<token>`; the token lives `PAY_TOKEN_TTL_MS` (14 days) and a text always carries one with at least `PAY_TOKEN_MIN_LIFE_MS` (7 days) left. The Stripe return page asks Stripe directly, so a missed webhook never loses a payment. There is no trial period in Stripe: the free week is Stash's own.

### 9.2 Events handled

The webhook is `POST /webhooks/stripe` (`Stripe-Signature`, HMAC-SHA256 over `t.rawBody`, 5-minute tolerance; no signing secret = 503; a bad signature = 400; a repeated event id = 200 and nothing). Handled (`src/billing/stripeEvents.ts`): `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `.updated`, `.deleted`, `invoice.payment_failed`, `invoice.paid`, `invoice.payment_succeeded`, `charge.refunded`. Anything else is not ours.
- Access is only granted when the session is complete, paid (or no payment required), equal to `priceFor(person)` in amount and currency, and names exactly one person we know. Otherwise nothing changes.
- A payer is never cut off by an event that cannot be placed (unknown customer, unreadable status, a stale event, a refund of an older invoice). A subscription deleted before it was seen is never granted later.
- A person deleted while an event is being handled is not brought back.

### 9.3 Access rules

One function: `accessOf` (`src/billing/subscription.ts`).
- No subscription record, but `paidAt` set (paid before subscriptions were tracked): access ("legacy").
- `active` or `trialing`: access; with cancel-at-period-end, access until the paid period ends.
- `past_due`: access continues; one note asks them to update their card (one per invoice, the day's message, never in quiet hours).
- `unpaid`, `canceled`, `incomplete_expired` (and a deleted subscription): access until the paid period ends, then one "your subscription has ended" line.
- A full refund of the current payment ends access at once, with one line; a partial refund or a refund of an older invoice changes nothing. The current payment is placed by stored ids, the charge's invoice, or by asking Stripe which invoice the payment belongs to (not verified: the `invoice_payments` lookup).
- An ended subscriber who texts gets the way to restart; the free-week messages never apply to someone who has paid.

### 9.4 CANCEL and BILLING

`src/brain/billingText.ts`. The whole message only: "cancel", "billing", "cancel my subscription", "manage my subscription", "how do I cancel" (a bare "cancel" yields to an open goal flow). Stash replies with one line and a fresh Stripe customer-portal link (`createPortalSession`; the portal must be switched on once in the Stripe dashboard). The link in the text is `/billing/<token>`, which opens a fresh portal session when tapped. People who have paid but have no stored Stripe customer (paid before this) are told to email support; people who never paid are told there is nothing to cancel (plus the pay link after the free week). CANCEL never deletes data and never opts anyone out; STOP and "delete my data" are separate (question 44). In the simulator, with no Stripe key, a "Pretend I paid" button exists, behind the admin secret.

### 9.5 When the pay link goes

Section 5.3: with the first Sunday review inside the free week, otherwise on the last day. Never to a number that has not texted first.

### 9.6 Refunds

See 9.3. The refund line carries a restart link. A full refund does not cancel the Stripe subscription, so a person the owner refunds without cancelling could end up with two live subscriptions (question 53).

### 9.7 The early-access page (separate)

`/waitlist` sells paid early access (£4.99 one-off, `EARLY_ACCESS_PENCE`) through Stripe Checkout in payment mode. It is public, rate limited (10 an hour per address, 5 an hour per phone), and keeps a file `data/waitlist.json`. `scripts/early-access-buyers.ts` reads buyers from Stripe. It shares the Stripe webhook route with the subscription events and the delete flow does not touch it (question 47).

---

## 10. Stopping, and your data

### 10.1 STOP and START

`src/brain/stop.ts`, first step of every inbound text, any state (pending, mid-link, mid-question, paused, free week, ended, paid). A text is STOP only when it is the whole message: stop, stopall, unsubscribe, optout, "opt out", quit, end, "leave me alone", "stop texting me", with filler like "please" or "now" allowed after. "stop sending me daily texts" and "I can't stop spending" are not STOP. STOP sets `stopped` and `paused`, clears everything owed (held messages, held review, held pay text, owed subscription reminders, a re-link text, billing notes) so nothing replays, sends one confirmation, and from then on Stash sends nothing but the answers to START, HELP and DELETE (the sender refuses every other kind to a stopped number). STOP is about messages only: the free-week dates and payment are untouched, and a stopped person's bank feed still syncs (data kept, nothing sent). START turns it back on with one line and no backlog.

### 10.2 "Delete my data"

"delete my data" (also account, everything, info; "erase my data"; "wipe everything"), whole message only, asks once: "This deletes everything Stash knows about you and can't be undone. [Billing continues until you cancel it: text BILLING.] Reply DELETE to confirm." Only DELETE within `DELETE_CONFIRM_WINDOW_MS` (10 minutes) deletes; a plain no says "Okay, nothing was deleted"; anything else cancels the request and is read as normal. Works from every state, a stopped one included.

### 10.3 What delete removes

The bank link is ended at the provider first (best effort; if it fails, the confirmation says "please remove Stash in your banking app too"), the one confirmation is sent while the number is still known, then `removeUser` removes: the whole record (name, phone, email, every message, transactions, cash logs, goals, memories, rules, undo records, tokens, the sealed bank credential, the rejected-reply log) and the person's votes in the shared category library. The record goes in one database transaction (the library votes are taken back from their file straight after), and a bank link, re-link, scheduler slot or webhook that finishes after it saves nothing and sends nothing (it checks the stored record is still the same one).

### 10.4 What delete does not remove

- **Billing.** The Stripe subscription and customer stay. The confirmation says "text BILLING", but after delete that text gets no reply because the person no longer exists, so the line points to a command that no longer works (question 46).
- **Analytics events.** Earlier events stay under a keyed hash that nothing maps back to the person (question 64). A `deleted` event is added.
- **The early-access and waitlist files** (`data/waitlist.json`, and the buyer list that is pulled from Stripe).
- **The shared category library's other entries.** The person's own votes are withdrawn, and a promoted answer is recomputed from the votes that are left, so it disappears if it falls below 3 people. A model's label for a shop wording stays; it holds a cleaned merchant wording and no user id.
- **Backups made earlier** (`npm run backup`) and older sealed copies of the record that may sit in the database's write-ahead log until the next checkpoint (`secure_delete` is on).
- **Logs** that carry a random user id (which means nothing without the database).

---

## 11. Lock-down

- **Admin routes.** The control panel (`/chat`), the sign-up page (`/`) and every admin `/api/*` route (`/api/onboard`, `/api/sim/inbound`, `/api/scenario`, `/api/reset`, `/api/users…`, `/api/clock`, `/api/stream`, `/api/start-links`, `/api/personas`, `/api/scenarios`) are not registered unless `SIMULATOR` is exactly `1` (404 for every method). With it, every one needs `ADMIN_SECRET` (at least `ADMIN_SECRET_MIN_LENGTH` = 16 characters) as `x-admin-secret` or `Authorization: Bearer`, or the panel cookie `stash_admin` (HttpOnly, SameSite=Strict, an HMAC of the secret, `ADMIN_COOKIE_MAX_AGE_S` = 8 hours, Secure when `PUBLIC_BASE_URL` is https). The secret is never accepted in a URL. Compared in constant time. 10 wrong tries a minute from one address gives a 429 (`ADMIN_FAILURES_PER_IP`). `SIMULATOR=1` without a long enough `ADMIN_SECRET` makes the server refuse to start. The panel's own scripts are admin-only too. "Pretend I paid" exists only with `SIMULATOR=1` (and `ALLOW_TEST_PAY` not 0) and only when there is no Stripe key.
- **Webhooks.** Section 4 and 9.2: provider signature first; a bad one changes nothing.
- **Tokens.** User ids, link tokens, re-link tokens and pay tokens are 128 random bits (`src/brain/identity.ts`); nothing is built from a phone number. Lifetimes: link `LINK_TTL_MS` 24 hours, re-link `RELINK_TTL_MS` 7 days, pay `PAY_TOKEN_TTL_MS` 14 days. A token with no issue time or an unreadable one counts as expired. Tokens are claimed before the bank is asked, so a reused or raced link attaches nothing. A text that carries a link replaces a token that is nearly out (`PAY_TOKEN_MIN_LIFE_MS` 7 days, `RELINK_MIN_LIFE_MS` 1 day).
- **Rate limits** (`src/server/rateLimit.ts`; per process, reset on restart): sign-up 10 an hour per address and 3 an hour per phone; waitlist 10 an hour per address and 5 an hour per phone; inbound 30 a minute per sender (dropped with no reply); admin wrong secrets 10 a minute per address. Behind a proxy, `TRUST_PROXY` is a hop count (1 to 5; `true` = 1; anything else = none) so the limits see the caller's real address and a forged `X-Forwarded-For` cannot dodge them.
- **Logs** (`src/log.ts`). Every line is one JSON object `{time, level, area, user?, msg}` on stdout. Phone numbers, emails, link and pay tokens, keys and `Bearer` headers are masked; phone-built user ids are masked (`u_•••123`) and random ids are shown as they are (they mean nothing without the database); error lines carry the error name, code or HTTP status only, never Stripe's own text, session ids, amounts, message bodies, model replies, bank descriptions or tokens. A line is capped at `LINE_MAX` (300). The `LLM_PROVIDERS` warning echoes only plain names of up to 20 characters. A live server never writes `out/guard.log`.
- **Other.** Mono never falls back to "the newest account of any customer" when the customer id is missing. The request body limit is 256 KB.

---

## 12. Running it

### 12.1 Start-up and refusal to start

`npm start` (or `npm run dev` for watch) runs `scripts/run.sh`, which loads this folder's `.env` and, if `GEMINI_API_KEY` is not set, takes only that one key from the repo-root `.env`. The server refuses to start, with one plain line and nothing changed, when:
- `SIMULATOR=1` and `ADMIN_SECRET` is missing or short;
- `STORE_KEY` is missing (except with `SIMULATOR=1` or in tests) or is not 32 bytes;
- the database cannot be opened, fails its integrity check, or holds a row it cannot read (wrong key, damaged) — it is never started empty;
- another process already has the database open;
- this Node has no `node:sqlite` (needs Node 22.5 or newer; `package.json` `engines.node` says `>=22.5`).

### 12.2 The store

One SQLite file, `DATA_DB` (default `data/stash.sqlite`), through Node's built-in `node:sqlite` (no dependency). WAL and `synchronous=FULL`: once a save has returned it survives a kill and a power cut. Every person's whole record is one AES-256-GCM value keyed by `STORE_KEY` (32 random bytes, 64 hex characters or base64; the row's identity is bound in). The only things in the clear are keyed hashes: the user id and the normalised phone are HMAC-SHA256 values, so the file holds no number, name, email or text. All people are loaded into memory at start; `get` returns that object, which the "is this still the same record" checks rely on. A change nobody saved is written by a flush about every 60 seconds and at shutdown (lost on a kill; it was never acknowledged). One writer: a separate `<db>.lock` file held for the store's life, released by the system if the process dies. A plain (simulator) database opened with a key is re-encrypted in place, then vacuumed. `STORE_KEY` has no rotation command; **if it is lost the data cannot be read** (question 61).

The JSON store (`state.json`) is for tests and the demo only. The old `data/state.json` is moved into the database once, on the first start with an empty database, and renamed `state.json.migrated` (never deleted); `npm run migrate:json -- <state.json> <db>` does it by hand, safely twice; a database that already holds other data refuses.

### 12.3 Backup

`npm run backup -- <dest>` writes a consistent copy with SQLite's `VACUUM INTO`, while the server runs, checks the copy's integrity, refuses to overwrite a file, and sets mode 600. The copy is still encrypted: restoring it needs the same `STORE_KEY`. `data/category-library.json` and `data/waitlist.json` are not in it.

### 12.4 Health and logs

`GET /api/health` is public and holds nothing about anyone: status `ok` or `degraded`, version (`GIT_SHA`, `SOURCE_VERSION` or `COMMIT_SHA` when a hex hash, else the package version), uptime, the clock (`real` or `virtual`), whether the store answers (`SELECT 1`), the ticker's last-run age, and yes/no for each provider being configured. It answers 503 when the store fails or the ticker has not finished a tick for `STALE_TICKS` (5) intervals. It never calls a provider.

### 12.5 Settings

Everything is in `.env.example`; with nothing set the server runs on the local simulator with the rule-based brain.

| Need | Settings |
|---|---|
| Always on a live server | `CLOCK_MODE=real`, `STORE_KEY`, `PUBLIC_BASE_URL` (Twilio signatures and every link), `TRUST_PROXY` (the real proxy count), `HOST` (default `127.0.0.1`; put a proxy in front), `PORT` (default 4400), `DATA_DB` |
| WhatsApp | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, `ALLOWED_WHATSAPP_NUMBERS`, optional `TWILIO_WHATSAPP_JOIN_TEXT` |
| iMessage | `LOOPMESSAGE_API_KEY`, `LOOPMESSAGE_WEBHOOK_SECRET`, `LOOPMESSAGE_HANDLE`, `ALLOWED_IMESSAGE_NUMBERS`, optional `LOOPMESSAGE_SENDER` |
| Banks | `BANK_TOKEN_KEY`, `TRUELAYER_CLIENT_ID`, `TRUELAYER_CLIENT_SECRET`, `TRUELAYER_REDIRECT_URI`, `TRUELAYER_ENV` (`live` for real banks), `MONO_SECRET_KEY`, optional `BANK_PROVIDER_<GB|NG>` |
| Billing | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PORTAL_RETURN_URL` (optional), `PRICE_NG_MONTHLY` |
| A model | `OPENAI_API_KEY` (`OPENAI_MODEL`, `OPENAI_REASONING_EFFORT`), `ANTHROPIC_API_KEY` (`ANTHROPIC_MODEL`, `ANTHROPIC_EFFORT`), `GEMINI_API_KEY` (`GEMINI_MODEL`), `LLM_PROVIDERS` |
| Analytics and health | `ANALYTICS_KEY` (16 or more characters; else derived from `STORE_KEY`), `GIT_SHA` |
| Demo and panel only | `SIMULATOR=1`, `ADMIN_SECRET`, `ALLOW_TEST_PAY`, `START_AT` (virtual clock start) |

`.env` is git-ignored. Never print or commit it.

### 12.6 Commands

`npm run typecheck`, `npm test` (vitest), `npm run e2e` (the scripted-week demo; rewrites `out/demo-*.md` and `out/guard.log`), `npm run migrate:json`, `npm run backup`, `npm run metrics`, `npm run tunnel` (cloudflared). `scripts/run-sandbox.sh` runs the server on port 3000 with the TrueLayer and Mono sandbox keys and refuses to run with anything that is not a sandbox key.

---

## 13. What is measured

### 13.1 Events

`src/analytics.ts`: one function, `track`. Twelve events: `signed_up` (flow: `bank` or `demo`), `bank_linked` (provider), `first_budget_sent`, `question_answered` (kind), `inbound_message`, `review_sent`, `trial_ended`, `paid` (whole days from sign-up), `cancelled` (at period end or not), `stopped`, `started`, `deleted`. Each carries a pseudonymous key (HMAC of the user id; `ANALYTICS_KEY` or derived from `STORE_KEY`), country, app and time, plus only the properties listed in `EVENT_PROPS`, each a plain word, whole number or boolean. Never a message, amount, name, number, email, token, bank or merchant name, or provider id. Once-only keys (hashed) stop a retry, a replay, a duplicate webhook or a restart counting twice. An analytics failure is caught and never changes what the person sees. Events are kept in the database's `events` table (in memory for the JSON store).

Counted where recorded: `review_sent` also counts a review that later fails at Twilio or in the iMessage pacer (only stopped and unverified sends are excluded); `inbound_message` counts every inbound text; a full refund does not count as `cancelled` (question 65).

### 13.2 The two metrics

`npm run metrics` (`src/metrics.ts`, `scripts/metrics.ts`) reads the events only (no user record, no key, no lock) and prints:
- **Activation**: of bank-flow sign-ups whose `ACTIVATION_DAYS` (7) have closed, the share who linked a bank (`bank_linked`) and were sent their first budget (`first_budget_sent`) within those days. People still inside the window are not counted as failures.
- **Week-2 reply rate**: of people who texted Stash in days 0 to 6 after sign-up, the share who texted in days 7 to 13. Only people whose second week has closed count. "Active" means "sent at least one text" (question 63).

---

## 14. What is still open

### 14.1 Owner questions

Every open question from the phase reports, once, numbered 1 to 68. The tag at the end says where it came from: P0, P1, P3, P4, P5, P6 are the question number in that phase's report; Phase 2 has three lists, P2a (run 1), P2b (run 2) and P2c (run 4, "new in run 4"). Defaults are what the code does today; each is one named constant or function, so a change is small.

**Messages and the daily rule**
1. Daily-cap defaults (P0 4 to 7, P1 3): the free-week notice, the Sunday review, a promised event text and the subscription reminder share the day's one message as in 3.7 (the review carries the free-week line on Sundays; a promised event line rides on that evening's message, or goes first thing next morning). Confirm?
2. The opt-in morning reminder is exempt from the cap, so a person can get two messages a day (`CAP_EXEMPT`, `src/scheduler/proactive.ts`; P1 1). Keep?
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
17. Wording to confirm: "You're already set up. Just text me anytime." and whether to send it at all (`alreadySetUp`; P3 6, P5 11), the text-first line (`TEXT_FIRST_LINE`; P3 5), the opt-out and back-on lines, the delete ask, "price coming soon" (P5 11), and the one-time "link your bank once more" text (P2a 7).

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
43. `AI_PERSON_SHAPED_CARD_EXEMPTION` = on: a two-word name on a proven card payment can be shared from a model label (keeps "SHOPRITE LEKKI" shared; risks "JOHN SMITH" at a market stall) (P2c 11). Keep?

**Billing, stopping, data**
44. CANCEL is the billing word, not an opt-out; the STOP list is stop, stopall, unsubscribe, quit, end, "opt out", "stop texting me", "leave me alone" (P5 1). OK?
45. `DELETE_CONFIRM_WINDOW_MS` = 10 minutes (P5 2).
46. Should "delete my data" also cancel the Stripe subscription (at period end)? Today billing continues, and the confirmation points to BILLING, which no longer works after delete (P5 3).
47. Should delete also clear the paid-waitlist and early-access buyer files (P5 4)?
48. The panel's "Pause" button texted STOP (a full opt-out). Done in task 8.7: it now texts "pause" (the soft pause); say if STOP was wanted. (P5 5)
49. `PRICE_NG_MONTHLY`: until a Nigerian price is set, Nigerian free weeks never end and get one "price coming soon" line. Keep access going? (P5 6)
50. The pay link rides the first Sunday review inside the free week (a Saturday sign-up gets it 6 days before the end) (P5 7). Confirm?
51. People who paid before subscriptions were tracked have no stored Stripe customer, so CANCEL tells them to email support. Backfill customer ids from Stripe once? (P5 8)
52. A subscription cancelled at once in Stripe keeps access until the period end it carries. Cut off at once? (P5 9)
53. A full refund does not cancel the subscription, and the refund line carries a restart link (two live subscriptions possible). Always cancel on refund? Keep the restart link? (P5 10)
54. Rate limits (sign-up 3 an hour per phone, waitlist 5, inbound 30 a minute) (P3 3); token lifetimes (link 24 h, re-link 7 days, pay 14 days) (P3 7); send timeout 10 s, not 15 (P3 10).
55. A bad Stripe signature returns 400 (Stripe's convention), not 401 or 403 (P3 4). Keep?
56. Local dev now needs `SIMULATOR=1` and `ADMIN_SECRET` to see the panel (P3 2). OK?
57. Should a re-sign-up be allowed to fix a mistyped name or email on a pending (never-texted) account? Today it cannot, and that email goes to Stripe and Mono (P3 8).
58. WhatsApp users from before the trust rule who never texted Stash get nothing until they text (P3 9). OK?
59. Live logs now go to stdout. Right for the host? (P3 11)

**Storage, measuring, templates**
60. An unreadable or corrupt database (or `state.json`) makes the server refuse to start; the old JSON store set it aside and started empty (P6 1). OK?
61. Where is `STORE_KEY` backed up? Losing it makes the database unreadable (P6 2).
62. The 60-second flush for changes not followed by a save (P6 3).
63. `ACTIVATION_DAYS` = 7, and "active in week 1" read as "sent at least one text" (P6 4).
64. After a delete, the person's earlier analytics events stay under a key nothing maps back to. Wipe them instead? (P6 5)
65. Should a full refund count as `cancelled`? Today it does not (P6 6).
66. WhatsApp templates (P6 7 and `docs/whatsapp-templates.md` section 6; the defaults are built, each a named constant in `src/transport/templates.ts`): outside the 24-hour window, one template a day carrying the lead part only (`MAX_TEMPLATES_A_DAY`, `OUTSIDE_WINDOW_CARRIES`; a promised event or subscription text can then wait a day)? Every template whose button opens the pay page as MARKETING (`PAY_LINK_CATEGORY`), or UTILITY and accept re-categorisation? The weekly recap template carries the headline and next week only, and the full review goes inside the window after the person replies: right? An `en_GB` set plus an `en` set for Nigerian numbers (`TEMPLATE_LANGUAGES`), or one set for everyone?

67. Payers with no stored subscription but a `paidAt` date (paid before subscriptions were tracked) keep access for ever ("legacy", `accessOf` in `src/billing/subscription.ts`). The default is yes. Keep? (Only in a code comment, not in any report.)

68. What is sent to a model (section 1.3): the name, the last 8 messages as typed, the plans and facts Stash remembers (the possible facts are listed in 8.4), and the raw bank text of a new payee, which can be a person's name. Is that acceptable under the privacy policy, and should a transfer to a person be left out of the labelling call? (Found while writing this file; not in any report.)

That is 68 questions: 66 from the reports, 1 from a code comment (67) and 1 found while writing this file (68). Eleven earlier questions were dropped because the code now settles them or they are not questions (section 14.5).

### 14.2 Not verified against the real providers

No live call to Twilio, LoopMessage, TrueLayer, Mono, Stripe or any model was ever made (rule of the build). Written from documents, marked in the code:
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

### 14.3 Needed before real users

Nothing here is a code change in this phase. Each is either something only the owner can do or a gap found while writing this file.

**Accounts and keys (owner)**
- Twilio: a paid, upgraded account (a trial account refuses free-form WhatsApp with error 21654) and a WhatsApp sender with approved templates.
- LoopMessage: a paid sender and the webhook set to `/webhooks/loopmessage`.
- TrueLayer live credentials and the redirect URI; Mono live key.
- Stripe live key and webhook (every event in 9.2), the customer portal switched on once, and a decision on the Nigerian price (`PRICE_NG_MONTHLY`).
- A model key if wanted; without one the rules and templates answer.
- `STORE_KEY`, `BANK_TOKEN_KEY` and `ANALYTICS_KEY` generated, kept out of git, and **backed up** (lose `STORE_KEY` and the data is gone; lose `BANK_TOKEN_KEY` and every person must link again).
- Run `npm run migrate:json -- <state.json> <db>` once against the live server's `state.json` (it also happens by itself on the first start with an empty database).

**Hosting**
- A host that keeps one process running, with `CLOCK_MODE=real`, `PUBLIC_BASE_URL` (the public address; Twilio signatures and every link use it), `TRUST_PROXY` set to the real proxy count (1 for cloudflared), `HOST` behind a proxy, a persistent disk for `data/`, and Node 22.5 or newer. One process only (the database takes a lock; rate limits and replay memory are per process).
- `data/category-library.json` and `data/waitlist.json` are separate unencrypted files and are not in the database backup.

**WhatsApp template approval, and the code that uses it**
- `docs/whatsapp-templates.md` holds 31 template texts for Meta, and the sender uses them outside the 24-hour window (task 8.1). None has been submitted: each needs approval in both languages and its SID set in `WA_TEMPLATE_*`, and until then nothing proactive reaches a WhatsApp person whose window has closed (it is recorded as `no_template` and stays owed). A text that cannot go after a bank feed (`brain/events.ts`) is not marked told: the alert is held for 08:00, the pay-landed text for the next message, the question stays queued. The thanks after paying on the web (`brain/trial.ts markPaid`) passes no template until the billing code uses `paidThanksTemplate`.

**Gaps found while writing this file**
- **No public sign-up.** The only route that creates a person is `POST /api/onboard`, which exists only with `SIMULATOR=1` behind the admin secret (section 5.1). The marketing site needs a public, rate-limited sign-up path, or a different way to feed this one.
- **The allow-lists.** A number outside `ALLOWED_WHATSAPP_NUMBERS` / `ALLOWED_IMESSAGE_NUMBERS` is ignored on the way in and never texted on the way out. There is no "allow everyone" setting; real users need either every number listed or a code change.
- **The live server on 4400.** Checked with `lsof` on 10 Nov 2026 while writing this: port 4400 is PID 79226, started 9 Nov 20:42 from the `stash-imessage` worktree (code from before this branch); port 4401 is PID 79149, a helper started the same minute. This code's default `PORT` is also 4400. Moving to this code means stopping that process and taking the port, or choosing another; nothing here touches it. The move changes behaviour: memory, bank linking, multi-model, the daily cap, STOP, billing and the rest.
- **Sandbox checks** of the items in 14.2 before real banks and real billing are switched on.
- **A server on port 4410** (PID 20267, started 10 Nov 15:02 from this folder, still listening when checked) was left by an earlier task; it is not the live server and nothing in the build claims it.

### 14.4 Known limits

The accepted limits from the reviewed tasks are in `REPORT.md` ("Known limits now"), with the report each came from.

### 14.5 Questions dropped as settled by the code

For the record, so nobody asks them again: P0 3 (a mistyped `LLM_PROVIDERS` now warns, also when the listed providers have no key), P0 8 (a bare "forget it" deletes nothing), P0 9 (memory lines to a model use words, not ISO dates), P0 10 (the guard now counts sentences), P0 11 (the line now reads "To remove one, say forget and what it is."), P2b 6 (the Nigerian wallets are money firms), P2c 8 (the price is per country), P3 1 (a to-do, now in 14.3), P2a 8 (a sandbox check, now items 2, 3 and 5 of 14.2), and the two pointer lines (P2a 12 and P2c 12). P0 4 to 7 and P1 3 were merged into question 1.
