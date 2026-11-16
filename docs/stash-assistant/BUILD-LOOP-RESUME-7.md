# Stash Assistant: run 10 brief (photos with context, Plaid transfers, follow-ups)

Written 16 Nov 2026 from a read of the code at `a9d123ff` (tip of
`origin/feat/stash-assistant-product`, fetched 16 Nov ~04:30 UTC). Nothing in
this brief has been built. The builder is Opus (orchestrator).
Read it with `BUILD-LOOP-RESUME-4.md` sections 3 and 4 (rules, roles, review
loop), `AGENT-RULES.md` and `BUILD-LOOP-RESUME-6.md` section 1 (run rules).
Those apply unless this file says otherwise.

The owner's request, in his words (16 Nov): "the bank screenshot and when the
user takes a picture of the receipt they can ask to split it; the system
should be able to read both, maybe a bit of delay so we can see if the user
will add context, if not just go through the image. The whole transferring
system with Plaid: get it done, airtight. Review the context: I say I want to
go to Dubai, it asks me when, and it should remember I said Dubai; maybe a
time frame of memory, or have it understand the previous texts."

- Base: the tip of `origin/feat/stash-assistant-product` when the run starts.
  It was `a9d123ff` when this was written; other sessions push to it, so fetch
  and record the tip you start from. Do NOT base on `main`.
- A clean worktree already exists for this work:
  `/Users/ammad/Downloads/Projects/stash-wt-assistant-ctx`, branch
  `feat/assistant-image-wait-transfers-context`, created from `a9d123ff`, no
  commits, working tree clean, `npm ci` already run in `stash-assistant/`.
  Use it (fast-forward it to the new tip first if the branch has moved).
  Workers never run `git worktree add`.
- State file: `stash-assistant/reports/RUN10-STATE.md`. Reports:
  `reports/PHASE-26.md` to `PHASE-29.md`, and a Run 10 block at the top of
  `reports/BUILD-SUMMARY.md`.
- PR target: `feat/stash-assistant-product`. Deploying is NOT authorised by
  this brief (section 8).

## 0. Check before starting

1. `curl https://stashai-production.up.railway.app/api/health` and record the
   version. Memory says the demo was at `b065ef64` on 15 Nov 22:54 UTC; PRs
   #263 to #269 merged after that and may or may not be deployed.
2. Read the demo's switches with values hidden (`railway variables`, never
   print a key). Record which of `MEDIA_ENABLED`, `SCREENSHOT_ENABLED`,
   `SPLIT_ENABLED`, `OPEN_CHAT_ENABLED`, `MULTI_BANK_ENABLED`,
   `BANK_PROVIDER_GB`, `PLAID_ENV`, `PLAID_SANDBOX_TOOLS`, `TYPING_ENABLED`
   are on. This brief assumes media, split and open chat are on there.
3. Record baseline gate counts on the base (section 7).

## 1. Rules for this run

1. Every new behaviour sits behind a switch that is off unless the value is
   exactly `'1'`. With every new switch off, replies and `out/` are identical
   to the base. Exceptions (bug fixes that apply always, Plaid only): tasks
   27.1, 27.3 and 27.4.
2. No new dependency, no version bump. `git diff package.json package-lock.json`
   must be empty after every delegated build.
3. No live call to a bank, a model, Twilio or LoopMessage from tests. The
   orchestrator alone may call Plaid's SANDBOX (task 27.2) and read public
   provider documentation.
4. Money rules stay as they are: nothing is logged or saved without a yes;
   a payment is counted once; when unsure, count it or ask, never hide it.
   A model never supplies a figure; rules read amounts, the guard checks replies.
5. Privacy rules stay: image bytes never stored or logged; bank details never
   reach a model; names of people redacted for models as today.
6. Write the failing test first for every finding marked "by code reading".
7. Do not ask the owner anything during the run. Build the default, make it
   one named constant, and add the question to section 9. One exception:
   owner question 1 (section 9) changes the scope of Part B. If the owner has
   not answered it, build Part B as written here (reading transfers only).

## 2. Order

27.1 (one-line Plaid bug) -> 27.2 (sandbox ground truth) -> 27.3 to 27.7 ->
26.1 (split after the photo) -> 26.2 (split from a bank screenshot) ->
26.3 (the wait) -> 26.4 (text first, photo second) ->
28.1 to 28.5 (conversation) -> 29 (docs, combined journeys, final review).

Part B first because 27.1 is a real defect in code that is already merged.

---

## Part A (Phase 26): photos with context, and splitting from a photo

### What the code does today

- One inbound message is one turn. `server/inbound.ts` `receiveInbound` puts
  each message in the person's lane (`inLane`) and handles them in order.
  There is no wait. A photo and the text typed after it are two turns.
- The router's one photo hook is `brain/router.ts` `route`, step "1-photo"
  (about lines 566 to 600), which calls `brain/receiptTurn.ts` `receiptTurn`.
  That makes ONE vision call (`media/read.ts` `readImage`), which returns
  `receipt`, `bank_screenshot`, `other` or `unread`.
- Split from a receipt works ONLY when the words are the photo's caption in
  the same message, and only for a split sentence with names and no amount
  (`captionSplit`, `splitsReceipt`, `splitFromReceipt`; added in `95554d74`).
- Finding A1 (by code reading): a receipt photo sent alone gets "Add this
  £36.30 to today's spending?" (flow `receipt_log`). If the person then sends
  "split this with Jay", `splitTurn` runs (router step 2-split, before
  `handleFlow`), `startSplit` treats "this" as pointing back and calls
  `justLogged` (`splitTurn.ts` about line 108). `justLogged` only sees a
  receipt that is already linked to a payment (`b.txnId`). A receipt still
  waiting on "Add this…?" is not found, so Stash falls through to
  `recentCardSpends` and either splits a different payment or asks "which
  one". The receipt just sent is ignored.
- Finding A2 (by code reading): a bank screenshot with "split this with Jay".
  With a linked bank and words, `screenshotTurn` returns false
  (`screenshotTurn.ts` lines 85 to 86) and the words are routed with no
  knowledge of the picture. With no linked bank it asks "I read 6 payments…
  Add them?" and ignores the split words. The rows the model read (merchant,
  amount, date, direction, confidence) are thrown away in both cases.
- Finding A3: the webhooks already allow slow work. Twilio and LoopMessage
  handlers wait at most `webhookWaitMs` (10 s) and then return while the work
  carries on (`server/routes.ts` about lines 844 to 858 and 892 to 905). So a
  hold of a few seconds does not break the provider timeout.
- Finding A4: `media/fetch.ts` `MAX_IMAGES = 3` per message.
- Finding A5: there is no shutdown hook that would flush held messages.
  `server/routes.ts` line 560 and `server/index.ts` line 159 show the pattern
  (`app.addHook('onClose', …)`).

### 26.1 Split after the photo (late context). Switch `PHOTO_SPLIT_ENABLED`

Needs `MEDIA_ENABLED` and `SPLIT_ENABLED` too.

- In `splitTurn.ts`, add `justReadReceipt(state, now)`: the newest basket
  with `source === 'receipt'`, no `txnId`, read within `SPLIT_REF_MS`.
- In `startSplit`, when the sentence points back ("this", "that", "it", "the
  bill", "the receipt") and `justLogged` finds nothing, use `justReadReceipt`
  before `recentCardSpends`. Three cases:
  1. Flow `receipt_log` is open for that basket with no `tax` and no `cashId`
     ("Add this £36.30…?" is waiting): close that flow and call the existing
     `splitFromReceipt` (yes logs the total once and links the receipt; the
     router already handles `draft.basketId`, about line 1274).
  2. Flow `receipt_log` with `cashId` ("Is this the £15.20 taxi you told me
     about?"): split that cash log (`spendTxnId = cashId`), link the receipt
     to it on the yes.
  3. Kept-only receipt (older than yesterday, no flow): split its total as a
     split that stands alone (no spend logged, no `spendTxnId`), and say the
     receipt's day is not added to spending.
- A receipt waiting on its tax question ("Add the £2.00 as tax?") is left as
  today: the split words are routed as before. After the yes it becomes case 1.
- A split with an explicit amount equal to the receipt's total ("split the
  £36.30 with Jay") also links to that receipt instead of asking "is this
  already in your spending".
- Also accept "split it", "split this one", "split the receipt", "half this
  with Jay", "go halves with Jay on this". Check `rules.ts` `parseSplit` and
  `looksLikeSplitRequest` for which already parse; add only what is missing.
- Tests (`test/photoSplit.spec.ts`): each case above; the wrong-payment
  regression for A1 (a card payment exists today AND a receipt was just read:
  the receipt wins); nothing logged before the yes; yes logs once; undo
  removes split and spend; 31 minutes later it no longer points at the
  receipt; flag off is byte-identical.

### 26.2 Split from a bank screenshot. Same switch `PHOTO_SPLIT_ENABLED`

- `receipts/screenshot.ts`: new pure function
  `pickSplitRow(read, sentence, { today, currency })`. Candidates are rows
  with `direction === 'expense'`, amount > 0, currency the account's (or
  none printed), `confidence >= SCREEN_SPLIT_MIN_CONFIDENCE` (default 0.6).
  Pick, in order: the one row whose amount equals an amount in the caption;
  the one row whose merchant shares a word with the caption's label; the only
  candidate on the screen. Otherwise return the candidates (newest two) so
  Stash can ask.
- `receiptTurn.ts`, case `bank_screenshot`: when the caption is a split
  sentence with names and `PHOTO_SPLIT_ENABLED` is on, call a new
  `screenshotSplitTurn` (in `screenshotTurn.ts`) before the existing branch.
  The router passes the parsed caption in, the way it already computes
  `captionSplit`.
- One row picked:
  - Linked bank: find the stored payment (same amount, date within 1 day,
    merchant word or shop key match, not held by another split). Found: the
    split uses it (`spendTxnId`, nothing logged). Not found: existing
    `linkFor` (asks or logs on yes), unchanged.
  - No linked bank: `logOnYes` when the row's day passes `canLogOn`; an older
    day is saved as a split that stands alone and the reply says so.
  - Label is the row's merchant, tidied.
- Several rows and nothing picks one: ask "Which one: Nando's £42.00 or Uber
  £12.40?" Keep the names. Extend `UserState.splitAsk` with
  `options?: { amountMinor; label; day }[]` so the short answer ("£42",
  "Nando's", "the first one") finishes it within `SPLIT_ASK_MINUTES`.
- No expense row, money in only, or another currency: one line, nothing saved
  (reuse the existing currency lines).
- With no linked bank the other rows are NOT offered in the same message (one
  question per message). The read-back ends with one plain line saying the
  other payments were not added (copy in `copy/screenshot.ts`).
- Late context for a screenshot: after "I read 6 payments… Add them?" (flow
  `screenshot`), "split the Nando's with Jay" within `SPLIT_REF_MS` picks from
  `flow.rows` by the same rules. The flow already stores day, amount, label.
- Vision prompt (`media/read.ts` `readImagePrompt`): add one line so a
  single-payment detail screen (a tapped transaction, an Apple Pay or card
  receipt screen inside a banking app) is `bank_screenshot` with one row, not
  `other`. Add fixtures for it in `test/mediaRead.spec.ts`.
- A photo the model cannot read plus split words: the existing `photoNote`
  line must ride on the split's question ("How much was it?"). Test it.
- Tests (`test/screenshotSplit.spec.ts`): one row; amount in caption; label
  in caption; ambiguous then "£42"; linked bank match and no match; no bank,
  today and an older day; income row; foreign currency; low confidence;
  SCREENSHOT_ENABLED off but PHOTO_SPLIT on; flag off byte-identical.

### 26.3 The wait. Switch `PHOTO_WAIT_ENABLED`, `PHOTO_WAIT_MS`

"A bit of delay so we can see if the user will add context."

- Where: `server/inbound.ts` `receiveInbound`, before `inLane`. A per-store,
  per-person map of at most one held photo message.
- Hold only a message that is pictures with no words, from a known person,
  for whom `photosRead(...)` is true. Everything else is handled exactly as
  today (a stopped or paused person, an ended free week, someone signing up,
  holding mode, an unknown number).
- Defaults, each a named constant: `PHOTO_WAIT_MS = 8000` (env override,
  clamped 0 to 20000; 0 means no wait), `PHOTO_WAIT_MAX_MS = 20000` total
  from the first held picture.
- While a photo is held, the next message from the same person:
  - Words only: cancel the timer and handle ONE merged message (the held
    pictures with these words as the caption). This reuses every caption path
    that exists (receipt + split, caption spends, screenshot + split).
  - Pictures only: add them to the held message (never more than
    `MAX_IMAGES`; extra ones are counted in the existing `too_many` refusal)
    and restart the timer, never past `PHOTO_WAIT_MAX_MS`. This also makes two
    photos of one long receipt, sent as two messages, read as one.
  - Pictures with words: add the pictures, use the words, handle now.
  - STOP, START or "delete my data" (`isOptOutInput`): handle the text alone
    and drop the held pictures unread and unfetched.
- Timer fires: handle the held message as a photo-only message, as today.
- The promise each webhook waits on resolves when its message's work is done
  (the merged work for both the photo's and the text's webhook).
- Timers must be injectable for tests (an option on `receiveInbound`'s
  caller or `Deps`, default `setTimeout`). Tests never sleep.
- Shutdown: add an `onClose` hook that handles every held message at once.
  A crash can still lose a held photo (it was never recorded). Record that in
  `REPORT.md` "Known limits".
- Typing bubble: check `transport/presence.ts` `typingWhile` keeps the bubble
  up through the wait on both apps (`TYPING_ENABLED`); adjust `maxShows` only
  if the bubble drops before the reply.
- The replay check and the rate limit stay where they are (before the door).
- Tests (`test/photoWait.spec.ts`): photo then words inside the window is one
  turn with one reply; photo alone is handled after the wait; two photos then
  words; words arrive after the window (two turns, 26.1 then covers the
  split); STOP during the wait; a second person is not affected; order kept
  with a text sent BEFORE the photo; flag off byte-identical; `PHOTO_WAIT_MS=0`.

### 26.4 Words first, photo second. Same switch `PHOTO_WAIT_ENABLED`

- When a photo-only message is about to be handled and the person's previous
  text, sent at most `PHOTO_CONTEXT_BACK_MS` (default 60 s) earlier, was a
  split sentence that pointed back with no amount, and Stash's answer to it
  is still an open question that saved nothing (`state.splitAsk` set after
  that text, or a `split` flow awaiting confirm that was created from it),
  then: retire that question and handle the photo with that text as its
  caption.
- Nothing else is ever pulled forward. A split that was already saved is
  never touched.
- Tests: "split this with Jay" then a receipt photo 10 s later; the same 2
  minutes later (not joined); a non-split text then a photo (not joined).

---

## Part B (Phase 27): Plaid transfers

Scope as built here: READING transfers in the Plaid feed correctly (own
account, to a person, from a person, top-ups, card payoffs, cash) so spending
figures are right and the right question is asked. Stash does not move money
(PLAN rule C). See owner question 1.

### What the code does today

- `bank/plaid.ts` `mapPlaidTxn` turns a Plaid row into a TrueLayer-shaped
  row and reuses `bank/truelayer.ts` `mapTrueLayerTxn` / `typeOf`.
  `transaction_code` maps through `CODE_TO_CATEGORY`; with no code, any
  `personal_finance_category.primary` starting `TRANSFER_` becomes `TRANSFER`
  (so type `faster_payment`), anything else falls to the default (a debit is
  `card` with `cardProven: false`).
- A payment naming one of the person's own account names is `transfer_own` at
  the door (`bank/own.ts` `namesOwn`; `ownNames` are Plaid account `name`s).
- `engine/moves.ts` `resolveMoves` pairs moves between own accounts, handles
  credit card payoffs, and decides what an unpaired transfer out is
  (`unmatchedTransferOut`: own, spend, or ask "own account, or spending?").
- `brain/sandboxTransfers.ts`: texting "sandbox transfers" adds six test
  payments to a Plaid sandbox bank (`PLAID_SANDBOX_TOOLS=1`, never production).

### Findings

- B1 (confirmed in code, a real bug): `engine/moves.ts` line 158,
  `fromLiveBank = /^(?:tl_|tlp_|mono_)/`. Plaid ids are `plaid_…`. So the
  whole UNMATCHED_TRANSFER_RULE block (lines 462 to 473) is skipped for every
  Plaid payment: a transfer to the person's own savings that only says so in
  words ("TO SAVINGS POT") is counted as spending; a bare transfer to a bank
  ("MONZO TOPUP") is counted and never asked about; a remembered "that's my
  own account" answer is ignored. This is the only id-prefix check in `src`.
- B2: with no `transaction_code`, every `TRANSFER_*` category becomes a bank
  transfer. Plaid's detailed categories include cash withdrawals and deposits
  under TRANSFER (from memory: `TRANSFER_OUT_WITHDRAWAL`,
  `TRANSFER_IN_DEPOSIT`; verify in 27.2). A cash machine withdrawal would be
  read as a transfer.
- B3: with no `transaction_code`, a credit card payoff
  (`LOAN_PAYMENTS_CREDIT_CARD_PAYMENT`, from memory) falls to the default and
  becomes type `card`. `moves.ts` `SENDING_TYPES` does not include `card`, so
  the payoff never pairs with the card's credit and never waits: the card's
  purchases AND the payoff are both counted.
- B4: the UK path does not treat "OWN ACCOUNT" / "TO SELF" wording as an own
  move. The Mono adapter does (`bank/mono.ts` `SELF_WORDS`). After B1 is
  fixed, the sandbox payment "MONZO TOPUP OWN ACCOUNT" will be asked about.
- B5: `mapPlaidTxn` uses only `name`, `original_description`,
  `merchant_name`. Plaid also returns `counterparties[]` and `payment_meta`
  (payee, payer, reference; from memory, populated by European banks; verify
  in 27.2). A split repayment carries the reference `STASH-XXXX`
  (`split/rails.ts` `paymentReference`); if the reference only arrives in
  `payment_meta.reference`, `engine/splitMatch.ts` cannot see it today.
- B6: accounts that do not feed the budget (savings, ISA) are listed but not
  synced, so a move to savings shows only its out side. It is recognised only
  by the account's `name` appearing in the description or by savings wording.
  `official_name` and `mask` are not used.

### 27.1 Plaid payments are live bank payments (always on)

- `moves.ts` `fromLiveBank`: add `plaid_`. Fix the header comment (line 7).
- Tests in `test/run8Plaid.spec.ts` or a new `test/plaidTransfers.spec.ts`,
  through `resolveMoves`: Plaid transfer out with savings wording is
  `transfer_own`; a bare transfer to a bank is `unsure` and counts meanwhile;
  to a person is spending; a stored own-account answer rule is honoured; a
  multi-bank id `plaid_x~rec` still matches.
- Then check the question is actually asked end to end (`engine/questions.ts`
  about line 309, `brain/events.ts`) for a Plaid payment, and that its answer
  ("My own account") retypes the payment and later ones with the same key.

### 27.2 Ground truth from Plaid's sandbox (orchestrator only)

- Extend `scripts/plaid-sandbox-check.ts` (`npm run check:plaid`) with a
  transfers mode: create an Item with `/sandbox/public_token/create`
  (institution Royal Bank of Plaid, `override_username`
  `user_transactions_dynamic`), exchange, add the payments of
  `sandboxPayments()` plus the extra ones below with
  `/sandbox/transactions/create`, `/transactions/refresh`, poll
  `/transactions/sync`, and print for each row: description, amount sign,
  `transaction_code`, `personal_finance_category` primary and detailed,
  `counterparties`, `payment_meta`, `pending`. Then `/item/remove`.
  Extra rows: an ATM withdrawal, a card payoff ("AMEX PAYMENT THANK YOU"), a
  salary, a transfer to "ISA", a standing order to a person, a refund.
- Keys live on Railway only. Run it with the Railway environment
  (`railway run -s STASH_AI npm run check:plaid -- transfers` or the
  project's usual way); never print a key. Sandbox money is made up.
- Save the output shape, with ids replaced, as
  `test/fixtures/plaid-sandbox-transfers.json` and build 27.3 to 27.6 against
  it. Also read Plaid's public docs for the personal finance category
  taxonomy and the `/transactions/sync` transaction object; correct any
  category or field name in this brief that was written from memory.
- Sandbox rows have no `transaction_code`; real UK banks often do. Tests must
  cover both shapes for every case.

### 27.3 Categories with no transaction code (always on, Plaid only)

In `mapPlaidTxn`, only when `transaction_code` is empty:
- A cash withdrawal category maps to `ATM`; never a transfer.
- A cash or cheque deposit category is a plain credit (`bacs`), never a
  person's payment.
- A loan-payment category maps to `BILL_PAYMENT` (type `faster_payment`), so
  a card payoff can pair with and wait for its card's credit, and a loan or
  mortgage is spending by the existing lender words.
- Everything else as today.
Tests: each row in both shapes; the card payoff plus a linked Plaid credit
card: purchases counted once, payoff not counted, the late-credit window
still works (`CARD_PAYMENT_PAIR_RULE`, `CARD_PAYMENT_WAITING_RULE`).

### 27.4 Who the money went to or came from (always on, Plaid only)

- If 27.2 confirms the fields: `counterparty` is, in order,
  `merchant_name`, `payment_meta.payee` (money out) or `payment_meta.payer`
  (money in), the first `counterparties[].name`. Append
  `payment_meta.reference` to the text the engine matches on when the
  description does not already contain it, so `STASH-XXXX` reaches
  `engine/splitMatch.ts`. Never log these values.
- Tests: "FASTER PAYMENT FROM ALEX JONES" £30 with an open split for Alex is
  offered as his repayment ("Is this from Alex?" or the silent match, as the
  existing rules decide); a credit whose reference is the split's reference
  matches by reference; the name shown in "what did I spend today" for a
  transfer stays "Bank transfer" (the 16 Nov fix `d5c2f39c`); person names
  are still redacted for the model (`context.ts` `namesToRedact`).

### 27.5 Own account by its own words. Constant `UK_OWN_WORDS_ARE_OWN`

- In `unmatchedTransferOut`, a transfer out whose text says `OWN ACCOUNT`,
  `OWN ACC`, `TO SELF`, `MYSELF` or `TO MY ACCOUNT`, and whose payee is not a
  person, a shop or a company, is `own`. Default on (constant `true`), owner
  question 6. With the constant false it is asked, as it will be after 27.1.
- Tests: the sandbox "MONZO TOPUP OWN ACCOUNT"; "J SMITH OWN ACCOUNT" (a
  person: still spending); a shop name with the words (still spending).

### 27.6 Stronger evidence that an account is theirs

- Add each Plaid account's `official_name` to `ownNames` when it is
  distinctive (reuse `bank/banks.ts` `distinctive`), for used and unused
  accounts alike.
- Keep each account's `mask` (last 2 to 4 digits; not a bank detail under
  task 11.2's rule, but confirm against `brain/payeeTurn.ts` and
  `prompt.ts` masking before storing). A transfer (transfer types only, no
  person or shop named) whose description ends an 8-digit account number
  with an own account's mask is `own`. If storing the mask needs more than an
  optional field on `LinkedAccount`, stop and record it as owner question 7.
- Tests: a transfer to own ISA named by official name; by mask; a stranger's
  account with a different mask is asked about; an account named only
  "Account" never hides a payment.

### 27.7 The acceptance table

`test/plaidTransfers.spec.ts`: one table, each row run through the real path
(`createPlaid` with a fake fetch -> `syncBank` -> `refresh`), asserting the
payment's final type, whether it counts in today's spending, whether income
changes, and which question (if any) is queued. At least these rows, each in
"with code" and "no code" shape where it applies:

1. current -> own savings, named by account name (out side only)
2. own savings -> current (in side only)
3. current -> second current account, both linked (pair, both sides)
4. the same pair split across two days (posting lag, inside 3 days)
5. two same-amount moves the same day (not sure which: not paired)
6. to a person (spending, not asked)
7. from a person (asked, or matched to a split)
8. from a person with an open split, name match
9. from a person with an open split, reference match
10. top-up of an unlinked own bank, no own words (asked, counts meanwhile)
11. the same with own words (27.5)
12. the answer "My own account" retypes it and the next one
13. the answer "Spending" keeps it and stops asking
14. standing order to a person (spending, a bill candidate)
15. direct debit to a card company with that card linked (waits, pairs)
16. card payoff with no card linked (counts)
17. ATM withdrawal (cash, never a transfer)
18. salary (income, not a person's payment)
19. refund on a debit card
20. pending transfer then its posted copy (one payment)
21. pending transfer that disappears (`pendingComplete`)
22. Plaid bank + TrueLayer bank, a move between them (`MULTI_BANK_ENABLED`)
23. the same account linked twice (no double count)
24. a transfer over the large-payment threshold (`LARGE_PAYMENT_ENABLED`):
    an own move never gets the big-payment note
25. a transfer out the day a split is made for the same amount (never used
    as the split's spend when it is `transfer_own`)
26. "sandbox transfers" end to end: the six payments land once each and
    "what did I spend today" shows the card buy and the payment to Jamie,
    not the own-account move

Update the reply text of `sandboxTransfersTurn` if any of the six now reads
differently, and `test/sandboxTransfers.spec.ts` with it.

---

## Part C (Phase 28): follow-ups and conversation memory

### What the code does today (probe run 16 Nov, fake model, persona Sam)

With `OPEN_CHAT_ENABLED=1` and a model:

| Person | Stash | What happened |
|---|---|---|
| I want to go to Dubai | (model) | Goes to the model with the last 8 messages. Fine. |
| in March (after "When are you thinking of going?") | (model) | Goes to the model with the thread. Fine. |
| about £1000 (after "How much do you think it will cost?") | "Thanks. I haven't counted £1,000 as spending." | WRONG. Dubai is forgotten. |
| can I afford it | (model) | The model sees the thread but has no checked figure to say. |

With no model (or open chat off) every one of those follow-ups gets the "Did
you mean one of these? 1 What you can spend today 2 How your week is going"
menu.

Why:
- `router.ts` `askedBackAbout` (about lines 376 to 386) looks back exactly ONE
  exchange: the person's message just before Stash's last message. After the
  second question that message is "in March", not the Dubai sentence.
- It also requires that earlier message to be a QUESTION (`detectTopic`
  returns a topic). "I want to go to Dubai" is a statement, so even one hop
  back fails.
- `c.askedBack` exists only inside one turn. Nothing about the subject is
  kept between turns.
- The model's thread is "the last 8 messages" whatever their age
  (`context.ts` `recentTurns`): no time frame. A daily message or a few logs
  push the subject out; yesterday's chat counts as context.
- The reply guard only lets the model say figures the engine produced, so a
  price the person gave ("£1000") cannot be said back unless the router adds
  it to `allowedNumbers` with its meaning.

### 28.1 A kept subject. Switch `CONVO_TOPIC_ENABLED`

New optional `UserState.topic`:

```ts
topic?: {
  id: string;
  kind: 'trip' | 'purchase' | 'plan';
  label: string;            // 'Dubai trip', 'new phone'
  opening: string;          // the person's own sentence
  at: IsoTime; lastAt: IsoTime;
  when?: { text: string; day?: IsoDay; weeks?: number };
  costMinor?: Pence; per?: 'week' | 'month' | 'year';
  asked?: 'when' | 'cost';  // what Stash last asked about it
}
```

- New file `brain/topicTurn.ts`, pure where possible (now and today passed
  in). The router calls it; it does not read the clock itself.
- Opened by rules, never by a model: a sentence about something the person
  wants or is weighing that is in the future and is not a spend. Patterns:
  "I want to / I'd like to / I'm thinking of / planning to / should I / can I
  / is it smart to" + go, fly, travel, trip, holiday + a place; or + buy, get
  + a thing. Reuse `router.ts` `tripLabel` (extend it to lower-case places
  such as "going dubai") and the label logic in `rules.ts` `detectTopic`.
  A sentence with a spending word, money they hold, a bill, or bank details
  never opens one (`SPEND_WORDS`, `HELD_MONEY`, `OWN_LINE`, `hasBankDetails`).
- It must not steal from what exists: a goal sentence with a figure ("save
  £500 for Dubai by March") still starts a goal; a find sentence still
  searches; an event with a day and an occasion word is still saved by
  `brain/memory.ts`.
- Time frame, each a named constant (owner question 8):
  - `TOPIC_LIVE_MS = 30 min` since the last message either way: a bare or
    unclear reply ("in March", "about a grand", "with my mates") belongs to
    the subject.
  - `TOPIC_KEEP_MS = 24 h` since it was last touched: the subject is only
    picked up again when the text points at it ("the Dubai trip", "that
    trip", "can I afford it", "what about June instead").
  - After `TOPIC_KEEP_MS` it is deleted from the state (not just ignored).
- Closed by: "never mind", "forget it" (the existing `CANCEL` words); a new
  subject opening; STOP; "forget everything"; "delete my data".
- A waiting structured question or an open flow always wins, exactly as
  `justAsked` requires today. A sure spend log, a split, a find, a balance
  question are answered as themselves and leave the subject in place.

### 28.2 Read the reply against the subject

Replace the single-hop `askedBackAbout` with the subject when the switch is
on (keep the old path when it is off):

- Price: `priceAnswer(raw)` fills `costMinor` (and `per`).
- When: a new `whenAnswer(raw, today)` fills `when`. Reuse `weeksAway` and
  `rules.ts` `parseTargetDate`: "in March", "next month", "in 3 weeks", "at
  Easter" (only if `parseTargetDate` already knows it), "this summer" (keep
  the text, no day). Check DST safety: use the day helpers in `clock.ts`,
  never millisecond maths (see the app's Oct clock-change bug).
- A correction updates the slot: "actually £1,200", "June instead".
- Once the cost is known, the answer is deterministic (rules 4):
  - with weeks known: `copy/afford.ts` `affordSpread`;
  - a regular cost: `affordRegular`;
  - otherwise the existing afford answer for this week.
  Then, once per subject, offer a goal with the existing goal flow
  (`startGoal` with the label, the cost and the date as its seed). Nothing is
  saved without the yes.
- If the cost is missing and the person asks "can I afford it" or gives only
  the when: Stash asks the one missing thing itself ("Roughly how much will
  it cost?"), sets `asked: 'cost'`, and does not hand that turn to the model.
- If the reply fills nothing ("with my mates", "not sure yet", "why?"): the
  model answers with the thread and the subject (28.3). With no model: one
  fixed line that keeps the subject going ("Tell me roughly what it costs
  and I'll check it against your week."), never the "Did you mean" menu.
- Nothing is ever logged as spending from a subject reply. A sentence with a
  spending word is still a spend ("I spent £20 on lunch" mid-subject logs).

### 28.3 What the model is given

- `context.ts` `buildChatContext`: when a subject is live or kept, add a
  `topic` block (label, when text, cost) and put it in the prompt
  (`prompt.ts` `PROMPT_FIELDS`, cached-prefix order kept: it goes with the
  per-call fields, after the stable ones).
- Add the subject's cost and the per-week figure the engine worked out to
  `allowedNumbers` WITH their meanings (`figureMeanings`), and the when day
  to `allowedDates`, so the guard lets the model say "the £1,000 trip" and
  rejects the same figure said as money left.
- Add one line to the system prompt: a short reply is usually an answer to
  Stash's last question about the subject; do not ask again for something
  the subject already holds.
- Thread selection (`recentTurns`), behind the same switch: messages from the
  last `THREAD_WINDOW_MS` (default 6 h), at most 8, oldest first; proactive
  messages (the daily message, nudges, reminders) are left out unless they
  are among the last two; and the subject's opening sentence is always
  included even if it fell outside the 8. Check `THREAD_TURNS` per topic
  still makes sense (`afford: 4` may cut the opening: include it explicitly).
- Privacy: the subject text goes through the same masking as the thread
  (`scrubForModel`, `namesToRedact`).

### 28.4 Wider follow-ups (same switch)

Small, rule-based, each with a test; none may log or save anything:
- "it", "that", "there" in an afford or savings question point at the kept
  subject ("can I afford it", "how long would I need to save for it").
- "what about £800 instead", "and if I went in June" update the slot and
  answer again.
- After a find ("find me trainers under £80") the existing follow-ups stay as
  they are; a subject never opens from a find.
- "and yesterday?", "what about last week" after a spending answer: check
  `openChat.ts` handles these with the thread today; add tests, fix only if
  they fail.

### 28.5 Tests and a live check

- `test/conversationTopic.spec.ts`, no model and fake model, at least 30
  scripted conversations: the owner's Dubai case in three hops; cost before
  when; lower-case "im thinking of going dubai"; correction; "June instead";
  a second subject replaces the first; 31 minutes then a bare "£1000" (not
  joined, and not logged: the quote rule); 2 hours then "can I afford the
  Dubai trip" (joined); 25 hours (gone, and deleted from the state); a spend
  log in the middle; a pending question in the middle; a split question in
  the middle; STOP in the middle; naira; a range ("£800 or £1000": asks
  which); money they hold ("I've got £1000 saved": not the price); bank
  details in the reply (never to a model); a proactive daily message between
  two hops; the guard accepts the cost said as the trip's cost and rejects
  it said as money left; "forget everything" clears it; flag off is
  byte-identical (the 36 cases of `test/conversationUseCases.spec.ts` and
  `test/conversationMemory.spec.ts` unchanged).
- Add the Dubai conversations to `scripts/eval-replies.ts` for a real-model
  run by the orchestrator only (the demo's model is Grok; do not change it).
- Update `reports/CONVERSATION-USE-CASES.md` with the new table.

---

## Phase 29: documents, combined journeys, final review

- `PLAN.md`: new section for run 10 (what each switch does, the constants).
  `REPORT.md` "Known limits now": the held photo lost on a crash; anything
  left unbuilt. `.env.example`: the new switches. `docs/privacy-additions.md`:
  the subject kept for 24 hours; photos held in memory for a few seconds.
- Combined journeys (`test/run10-e2e.spec.ts`), all switches on:
  1. photo of a receipt, 5 s later "split this with Jay", yes, Jay's bank
     transfer arrives through Plaid and is matched to the split;
  2. bank screenshot with "split the Nando's with Sam" on a Plaid-linked
     account: the stored payment is used, nothing logged twice;
  3. Dubai subject across a receipt photo in the middle;
  4. all switches off: identical to the base.
- Independent review as in `BUILD-LOOP-RESUME-4.md` section 4, with these
  probes: can any path log a spend twice (photo + split + bank feed)? can a
  held photo be read for someone who stopped during the wait? can a Plaid
  payment be hidden from spending by a name or mask collision? can a subject
  reply be logged as a spend? is any image byte, bank detail or person name
  written to the store, a log or a model prompt that was not before?
- A Terra live test script, `docs/stash-assistant/RUN10-TERRA-TEST.md`, for
  after deploy: the photo cases over iMessage, "sandbox transfers" and the
  spend list, and the Dubai conversation with the live model.

## 7. Gates

Each on its own, its own exit code, no pipe, from a scratch copy:
`npm run typecheck`, `npx vitest run`, `npm run e2e` (with `out/` identical
to the base with the new switches off), `npm run eval:plan`.
`test/presence.spec.ts` "typingWhile" and `test/sqliteStore.spec.ts` "three
processes" can fail under load: re-run alone before calling it a failure.
The store schema is v3. New optional fields in the saved state
(`topic`, `splitAsk.options`, an account `mask`) should not need a schema
change; confirm in `store/sqlite.ts`, and if one is needed, stop and record it.

## 8. Not in this run

- No deploy, no Railway variable change, no template submission. After the PR
  merges, the owner decides. When he does: back up the database first, deploy
  from a commit that descends from the live one, switch the new flags on one
  at a time (`PHOTO_SPLIT_ENABLED`, then `PHOTO_WAIT_ENABLED`, then
  `CONVO_TOPIC_ENABLED`).
- No Plaid production; no moving money; no change to the model or providers.
- No change to the mobile app.

## 9. Owner questions (defaults are what gets built)

1. "The whole transferring system with Plaid": this brief builds READING
   transfers correctly (own account, to and from people, top-ups, card
   payoffs). It does not build SENDING money from the chat. Sending needs a
   different Plaid product (payment initiation in the UK), Plaid's approval
   and probably FCA cover, and breaks the current rule that Stash never moves
   money. Is reading what you meant?
2. The wait after a photo with no words: 8 seconds, 20 at most when more
   photos keep arriving. A receipt sent alone is answered 8 seconds later
   than today. Shorter or longer?
3. If the words come after the wait is over, Stash has already asked "Add
   this £36.30 to today's spending?"; "split this with Jay" then replaces
   that question with the split read-back. Right?
4. A bank screenshot with split words and no linked bank: only the split is
   offered; the other payments on the screen are not added and one line says
   so. Or should Stash offer to add them afterwards?
5. A screenshot with several payments and "split this with Jay": Stash asks
   which, naming the newest two. Right?
6. A UK transfer that says "own account" or "to self" is treated as the
   person's own money moving (not spending, not asked). Or ask every time?
7. Keeping the last digits of each linked account, to recognise a transfer to
   the person's own savings. Allowed under the privacy policy as written?
8. Follow-up memory: a short reply belongs to the subject for 30 minutes; the
   subject can be picked up by name for 24 hours; then it is deleted. Longer?
9. Once the cost of a subject is known, Stash offers once to make it a goal.
   Keep the offer?
