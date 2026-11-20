# Demo ready: a persona account, two small fixes, leaner replies (19 Nov 2026)

Branch `fix/assistant-demo-ready` from `feat/stash-assistant-product` @ 38056795. No dependency changes, no new feature flags; the only new
env vars are the three `DEMO_SEED_*` read by the one-shot script. `replyRead.ts`, the guard's checks and every consent decision are
unchanged.

## Job 1: a stable demo account

### Run it on the demo server

With the server stopped (Railway: set the variables below and `RUN_BEFORE_START`, deploy, then remove them all):

```
DEMO_SEED_PHONE=<the owner's number, E.164> DEMO_SEED_PERSONA=sam bash scripts/run.sh scripts/seed-demo-persona.ts
```

That is a dry run: it prints what it would do and writes nothing. Add `DEMO_SEED_CONFIRM=1` to do it. As a one-shot before start:
`RUN_BEFORE_START="bash scripts/run.sh scripts/seed-demo-persona.ts"` with the three `DEMO_SEED_*` set. It backs the database up beside
itself first (`data/demo-seed-backup-<time>.sqlite`, same STORE_KEY).

### What it does

- Refuses, writing nothing, unless `PLAID_ENV` and `TRUELAYER_ENV` are unset or `sandbox` (and `MONO_SECRET_KEY` unset or a test key),
  unless the number is E.164, the persona exists, and exactly one user has that number.
- Removes that user and signs them up again with the same id (the panel's Welcome replay), as persona `sam` by default.
- Keeps: user id, name, number, email, app and its settings, consent time, time zone and home country, pause/stop, trial, payment,
  subscription and founder state, daily-reminder and big-payment settings, reply style, Face ID and lock state, today's model and search use.
- Drops: bank links and their stored credentials, payments, goals, splits, owed items, payees and pay links, requests and the pay page,
  notes and knowledge, open flows and questions, baskets, send records, and the conversation thread.
- Adds two made-up GBP banks with no credential: Oakbridge Bank (Current Account, where the pay lands and the rent leaves; Easy Saver)
  and Fernway Card (a credit card, £142.50 owed). The current balance is £350 carried plus every payment since the last pay.
- The welcome and the first set-up question are written as held: the next text releases them, as for a new sign-up. Nothing is sent.
- A second run on a seeded account writes nothing and says so, so a forgotten `RUN_BEFORE_START` never resets the demo again.
- Prints counts, a masked user id and the fixture's bank names only.
- The shared category library is not touched (it is shared by everyone; the owner's old answers stay in it).

### Why it stays alive without SIMULATOR

`scheduler.ts` `bankFeed` returned before the persona feed whenever `state.bank` was set. Now, while every bank a person has is a demo
one with no credential (`fixtures/demoBanks.ts demoBanksOnly`), the 13:00 persona feed and the missed-day catch-up run as for a persona
with no bank, the current account moves by each fed day's net, and every bank's "as of" becomes the feed time. Any plaid, truelayer or
mono bank (or a demo record holding a credential) takes exactly the old path (`test/demoBanks.spec.ts`).

### What cannot work on a persona account

- **"send £20 to Jay"**: "Sending money needs a linked UK bank first." Send money needs a Plaid-linked bank (sendMoneyTurn.ts).
- **Pay requests and the pay QR**: "I'll make your £20 request as soon as I know where the money should go. How should people pay you
  back? …". The seed drops the saved pay-back details, so they are asked for once; a monzo.me link works.
- **"add a bank"**: the usual add-a-bank link. Linking a real sandbox bank on top lands that bank's sandbox history beside the persona's
  (the MOCK / Royal Bank of Plaid figures come back), and from then on the person has a non-demo bank, so the persona feed stops and
  only that bank syncs. Running the seed script again resets it (it is no longer "already seeded").
- **The 13:00 feed** needs nothing SIMULATOR provides: the persona history and feed are generated in code (fixtures/generate.ts), the
  demo provider is never called, and the real clock (`CLOCK_MODE=real`, the image default) drives it. Like any persona, the fed spending
  can trigger the usual proactive messages (at most one a day, never in quiet hours).

## Job 2

- **"never mind" at the correction ask**: one bubble, "Okay, it stays at £20." The stray-reply "Okay. Text "help"…" is no longer sent
  after a way-out let the ask go (router.ts `letGoAck`). Hunt table (22 items × 323 texts, 7,106 cells, base 38056795 vs this branch):
  no saved-state column (data, open, started) changed anywhere; replies changed in 20 cells, all at the correction ask, all a way out
  losing its second bubble (pay links differ by their random token only).
- **Words about a photo with no photo**: neither adapter can tell a photo is coming (a LoopMessage text webhook carries no attachment
  count or link to the photo; on WhatsApp the caption is inside the picture's own message). `PHOTO_QUESTION_WAIT_MS` = 4 s for words
  about a picture (twice the slowest caption-to-photo gap seen live, 1 to 2 s); a split sentence keeps 8 s; a lower `PHOTO_TEXT_WAIT_MS`
  still wins.

## Job 3: leaner reply requests

- Goals once: CONTEXT's top-level `goals` is left out when moneyFacts is sent (moneyFacts.goals holds every figure and the pace).
- Bills once: each bill's amount and next day are in `billsByMonth` (the form the rules name); `bills` keeps how often and the weekly share,
  plus amount and day for a bill not due within billsByMonth's 60 days.
- Sent only to questions that can use them (openChat.ts `NEEDS`, the question and the last turn): `comparisons`, `dayByDay`,
  `moneyMovedLastSevenDays`, `bankBalancesAsLastRead` (also when a linked bank is named). The raw comparison sums are still worked out
  for the code answers. A group not sent adds no figure for the guard, so the guard allows exactly what the model sees
  (`test/leanReplyFacts.spec.ts`).
- Order: the groups sent only to some questions come after the ones always sent; the running groups stay last (266a393d). Shared prefix on
  the cache fixture: 0.591 (0.593 before).
- Not cut: `allowedDates` (the guard rule tells the model to use only those days).

# Finish build: remove an older own spend, caps for every provider, receipt counts (19 Nov 2026)

Branch `fix/assistant-finish` from `feat/stash-assistant-product` @ 5309ada1. No dependency changes, no new flags or env vars, no model
calls (fake model only). `replyRead.ts` is unchanged and is still the one yes/no reader.

## 1. "undo the £12 on lunch" after the undo list has moved on

Live, 19 Nov: a spend logged, then more than six other changes (`UNDO_KEEP` = 6) or a day (`UNDO_WINDOW_MS`), then "undo the £12 on lunch"
said "I can't find that to undo". Now, when the undo list has nothing for a text that names a change by amount (and words) or by label,
Stash looks at the person's OWN logs (`isOwnEntry`, cash entries only) from the last 14 days with that amount and every word said
(router.ts `removeOwnLog`). Never a bank payment, a spend a split or a receipt holds, a bill, a goal or anyone's split share.

| found | Stash says | changes |
|---|---|---|
| one | "Remove the £12 on lunch from Tue 10 Nov? Reply yes or no." (always asked, even for the newest: no undo record is behind it) | nothing until a clear yes |
| a clear yes, while the question is open | "Removed: £12 on lunch. <today's figure>" | that one log; "undo" straight after puts it back ("Put back: £12 on lunch. …") |
| no, anything unclear, or a yes after 30 minutes | the usual undo-question lines | nothing |
| several | "Which one: the £12 on lunch from Tue 10 Nov or the £12 on lunch from Sat 7 Nov? Say it with the day, like "remove the £12 on lunch from Tue 10 Nov"." | nothing; the day said picks one, then the yes/no is asked |
| only from before the last Sunday review | "That was before your Sunday review, so I've left it as it is." | nothing |
| none | "I can't find that to undo, so I haven't changed anything." (as before) | nothing |

Found by the hunt and fixed for EVERY undo question (it was on the base too): a yes joined to a spend ("yes, and £48 dinner") 40 minutes
after "Undo the £12 on lunch?" still undid the change. An undo question now takes a yes only on its own clock (`OPEN_QUESTION_MS`); a bare
"yes" was already held to it.

### Hunt table (base 5309ada1 vs this branch)

29 account states x 231 texts = 6,699 cells. States: the 17 open items of the M7 tables (split, owe, goal, undo, forget, bank-dup,
leftover, clarify, goalconfirm, splitpaid, use_bank, six set-up questions) and 12 new ones: lunch logged then 7 more changes (`moved-on`),
the same with the removal question open (`moved-on-ask`) and 40 minutes after it (`moved-on-ask-late`), two £12 lunches, a lunch 3 days
ago, one 15 days ago, a bank £12 Pret only, the lunch held by a split, the lunch held by a receipt, one from before the Sunday review, one
just logged, and a goal top-up after the lunch. Texts: 31 undo-family texts (amount, label, day, other amounts, goals, splits, answers,
"undo", "yes", "no"), the reviewer's 100 not-clear replies and 105 ordinary yes/no replies.

- Saved data differs from the base in 120 cells, all in the two "question open" states, and in one direction only:
  - 63 at `moved-on-ask`: the lunch removed by a reply the one reader calls a plain yes. Every one of them already undoes at the existing
    "Undo the £12 on lunch?" question (no reply removes here that does not undo there). One is "yes, and £48 dinner": the lunch removed and
    the dinner logged, as at every undo question.
  - 57 (28 fresh, 29 late): the base SAVED something the branch does not. The base had no question open, so "yes, and £5 coffee", "yes,
    and add £50 to holiday", "yes, going out friday" and the like were logged, added or noted; on the branch the open question holds them
    ("Okay, I haven't done anything yet.").
- `moved-on-ask-late` (40 minutes on): zero removals.
- The other 27 states: no saved-data change in any cell. The bank payment, the split's lunch, the receipt's lunch and the 15-day-old one
  are never offered (`bank-lunch` and `stale-lunch` are identical to the base in every cell; at `split-lunch` and `receipt-lunch` only
  "undo the £3 on coffee" now asks, about a coffee).
- Open question changed in 225 cells: the removal question asked by an undo-family text (`moved-on` 14, `old-lunch` 12, `goal-holiday` 14,
  one each in `two-lunches`, `fresh-lunch`, `split-lunch`, `receipt-lunch`: 44) or kept open instead of let go at the two question
  states (181).
- Replies changed without a state change in 151 cells: "Which one: … from <day>" (`two-lunches`, 12), "before your Sunday review"
  (`reviewed-lunch`, 12), and the question states' own lines.

## 2. Spend caps count every provider

`openai.ts` (OpenAI and Grok) and `claude.ts` read the `usage` block every answer carries and report it through the same `onUsage` seam as
Gemini, so `MODEL_SPEND_PER_PERSON_DAY_USD` and `MODEL_DAILY_SPEND_USD` trip on any provider. Prices (modelPrices.ts): Grok
grok-4.20-0309-non-reasoning $1.25 / $2.50; Claude claude-opus-5-5 $4 / $20 (cached $0.20; Anthropic's list price, not from the repo).
No OpenAI price is written anywhere in the repo, so gpt-4o-mini has no row and is charged at `FALLBACK_PRICE`, the dearest row ($4 / $20,
far above its real price). An answer with no usage block is charged from the characters sent (3 per token, 3,000 tokens a photo) and the
most output the request allowed, at the same rate. The defaults were sized for gemini-3.1-flash-lite: on claude-opus-5-5 a reply costs
about 15 times as much, so with Claude as the main model the $0.10 per-person day lasts a handful of replies.

## 3. Receipt item count

The count already added quantities on purpose (16 Nov, "two pizzas are two items"), the same everywhere (`receiptTurn.ts itemCount`, the
only count shown). Kept; when a quantity makes it differ from the lines printed, the reply says both: "Got your Pret receipt, 5 items on 4
lines." With no quantities it is as before ("4 items.").

## 4. Docs

`DUPLICATES-REPLYTO-PHONE-TEST.md` now describes `dedupe.ts` as it is after PR #357 (rule 6: the same text typed again once Stash's answer
has reached the person and been there 3 s is answered; a double tap or a provider retry is still dropped), with a new step 3b.

# Small nits: one "never mind" bubble, no silent wait for a photo, cancel skips paid requests, send timeouts (19 Nov 2026)

Branch `fix/assistant-small-nits` from `feat/stash-assistant-product` @ 1d62ebe1. No dependency changes, no new flags or env vars, no model
calls (fake model only).

## 1. "never mind" at the correction ask: one bubble

The correction ask ("Do you mean the £20 on shoes? Reply yes to make it £30, or no to leave it.") let go with its line and handed the
text on to normal routing, so anything but an exact way-out word got a second line: "Okay. Text "help"…" or "I'm not sure what you
mean…". The earlier fix (fb755660, `letGoAck`) only muted the first of those, and only for exact way-out words. Now the ask answers a
let-go text itself, the same as a plain no (router.ts `settlesAsk`): way-out words (never "stop"), "I don't know", a plain acknowledgement,
"it's fine" / "all good" / "no worries" / "keep it" / "leave it as it is", or any of these with "never mind" and softeners ("oops never
mind", "never mind, my mistake"). `letGoAck` is gone. A text with a figure, a spend or a question of its own is read as before.

Hunt table (2 ways in, "no i meant 30" and "actually it was 30" × 97 texts, 194 cells, base 1d62ebe1 vs this branch): saved data changed in
0 cells, open flow or question in 0; replies changed in 42 cells, all of them the second bubble going. Still two bubbles: "no it was 20
never mind" (it has a figure, so it is read as before).

## 2. Words about a photo with no photo: answered at once

`PHOTO_LIKELY_MS` = 10 minutes (server/inbound.ts). Words about a picture are held for `PHOTO_QUESTION_WAIT_MS` only when this person sent a
picture within the last 10 minutes. Otherwise they are answered at once, with the reply the hold gave when it ran out. Neither adapter
says a photo is coming, and recent pictures are the only sign we have. The L11 bug (words answered about the PREVIOUS receipt) needs an
earlier picture, and that picture keeps the hold. Trade: a first picture whose words arrive ahead of it gets the words answered, then the
picture read on its own (two replies, as before L11). A split sentence keeps its own hold. The last-picture time is in memory, so after a
restart nothing is held until the next picture.

## 3. "cancel my request" skips requests marked as paid

It cancels the newest request not marked as paid. If every open request is marked as paid, Stash says so ("Your £20 request for tickets is
marked as paid, so I haven't cancelled it." / "Your requests are all marked as paid, so I haven't cancelled any.") and changes nothing.

## 4. LoopMessage send timeouts: unchanged on 19 Nov, retried once when safe since 20 Nov

LoopMessage's docs (loopmessage.com/apidocs: send-message, statuses, webhooks) list no idempotency or dedupe key on send. The status
lookup takes the `message_id` from the send's response, which a timed-out send never gets. So a blind retry could send the text twice.

20 Nov 2026 (known-bugs fix, `transport/loopConfirm.ts`): every send now carries a `passthrough` tag, which LoopMessage sends back on
every webhook about that message. After a timed-out send, a report with the tag means LoopMessage has it (kept as sent, never sent
again). No report within 20 seconds means it never got it, and the message is sent once more, but ONLY on a server where those reports
are proven to arrive: at least 3 tagged sends have had a `message_scheduled` or `message_sent` report since the process started, and no
accepted send from the last 15 minutes is still waiting for one. Not proven: exactly as before (failed, not retried). Two tries at most.
Not verified against a live LoopMessage account: if its webhooks do not carry the tag, nothing changes. The detailed health view shows
`imessageReports` (every tagged report), `imessageReportsAccepted` (the ones that arm the retry), `imessageTimeoutConfirmed` and
`imessageTimeoutRetried`. Live on the demo, 20 Nov 2026: 9 tagged reports for 9 sends, so LoopMessage does echo the tag; the log line
`imessage report kind seen: <event>` names the kind it sends. Tests: `test/knownBugsLoopTimeout.spec.ts`.


# Known bugs from the launch sweep (20 Nov 2026)

Branch `fix/assistant-known-bugs`. Built with no model calls. Tests: `test/knownBugs.spec.ts`, `test/knownBugsLoopTimeout.spec.ts`.

1. **Money paid in or saved was logged as spending** (`brain/rules.ts`). "deposited £50", "paid in £50", "paid £50 into my account",
   "banked £50": nothing logged, "Thanks. I haven't counted £50 as spending." "paid £50 into savings / my ISA / my holiday pot": read
   as money for a goal, exactly as "put £50 into savings" is. "invoiced £200", "sent an invoice for £200": money coming in.
   "invoice £200" and "deposit £50" alone do not say which way the money went: asked, nothing logged. Still spends: "paid £200 deposit
   on the flat", "£30 deposit for the venue", "paid £15 into the bank for the fees", "paid the £200 invoice", "paid £5 in tesco".
2. **"yday" and "last nite" filed a spend under today** (`normaliseText`). The short forms of yesterday, "last nite / nyt" and
   "tonite" are read as the words themselves, one word for one word, so the spend is dated yesterday and the short form is not in its
   label.
3. **"what is my weekly budget now"** went to the model, which on flash-lite sometimes gave the full week's figure in the week a
   person joined. It is a code answer now (`brain/askAnswers.ts` `weekBudgetReply`): "Your weekly amount is £229." with what is spent
   and left; in the week they joined, "Your amount for this week is £196, counted from the day you joined. A full week is £229."
   Only when the whole text asks that (askWhole.ts): a kind, another period, "why", "should", a change or a figure steps aside.
4. **A timed-out iMessage send was lost**: section 4 above.
