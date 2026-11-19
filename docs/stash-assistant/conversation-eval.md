# Conversation eval (17 Nov 2026): questions read by meaning

Tester D marked the assistant 3.2/5: "it repeatedly answered questions with the wrong period or lost the subject of a follow-up". The cause
was that a keyword made the rules sure, so a fixed reply went out that did not answer what was asked. Branch `feat/ahr-conversation`.

## The rule (router.ts step 4-ask)

After every step that changes something or answers an open question (flows, set-up questions, undo, splits, owe, memory), before the
keyword fixed replies (balances, plan, spending queries, dispatch):

1. **Code owns a plain question.** `askRead.ts plainForCode`: not a follow-up or correction, one period at most, no comparison, judgement
   or "why", 14 words or fewer. If a code answer (`askAnswers.ts`) reads every slot it names, it answers with **no model call**: a kind in
   a period, one goal (saved / still to save / on track / weekly need), today's total, what is left this week, bills before payday, where
   the money went, money in vs spending, which account has most or least, "how much have I even got".
2. **Otherwise the model reads it first** (`questionTurn`, `QUESTION_PROMPT`) when the text is a question or a follow-up/correction
   (`questionShape` / `followUpShape` / `correctionShape`) **and** the rules do not own it (`rulesOwnQuestion`: the normalised text is
   one of the canonical phrasings of the fixed reply, with nothing left over). The read returns a catalogue sentence (run once through the
   rules, `show` only; an `offer` is never run, only offered by dispatch as before), `facts` (the guarded open answer), or `other`.
3. **Fallback**: no model, screened as an attack, over quota, down, `other`, or nothing usable: the code answers above (now including the
   code judgement of "is that bad?"), then the rules' own reading exactly as before.

Never read by the model here, and (review fix 1) never answered by code here either: one list, `router.ts askHandsOff`, checked before
step 1 as well as step 2: any typed figure, bank details, split talk, advice asks, fixed refusals, money moves, "can I afford", a subject
being talked over (CONVO_TOPIC), a style change, a recap, a goal cancel, anything the rules read as a spend, goal change, answer, yes/no,
pause or reminder, and a yes or no leading the text while a question is open ("no where did my money go last week": step 2 applies the
"no" exactly as before, then the rest is answered by code as its own message). The question read gets the classify context (no figures)
with the last 6 turns.

**Model calls per loose question**: plain questions code can answer: 0 (were 0, with the wrong answer, or 1–2). Other questions: 1 read;
a catalogue sentence adds 0, an open answer adds 1 (2 with a guard retry). Dispatch reuses the read and never classifies the same text
again, except after an `other` read (then the classifier runs once, as before).

## Follow-ups and corrections

- A MODEL reply word for word the same as Stash's last message is never sent: the open answer is asked once more, then "That's all I
  have on that for now…" for a follow-up, or the rules' reply for a fresh question. A fixed or code answer always goes, however alike
  (review fix 1: "what can I spend today" asked twice had got "That's all I have…" with no figure).
- A model reply that restates the last message before new text is cut to the new text.
- "can u explain that a bit more" keeps the standing "more detail" and gets an explanation from the model, never the same answer redone.
- A correction ("no i meant the italy holiday goal") is never a set-up answer (`setupAnswer.ts`) and the set-up question is not re-asked.

## Facts added (openChat.ts moneyFacts), each with its period, all checked by the guard

`todayAndWeek` (left today, spent this week, the week's amount), `spending.sameDaysLastMonth`, each goal's `onTrack`, `atThisPaceByThen`,
`shortBy`, `neededPerWeek`, `nextPay` with `billsDueBeforeIt` and the week after, `moneyInAndSpendingByMonth` (4 months, `spentIs`),
`biggestPayments` per period. Private mode drops `nextPay`, `biggestPayments` and the money-in figures. The four larger groups go only
when the question (or the last Stash message) needs them.

Prompt size (seeded person, characters): open answer system prompt 14,263 before; now 15,562–16,542 for typical questions, 17,186 with
every group. Classify prompt unchanged (3,632; the question-only shapes are kept out of it). New question read: 4,951.
`test/aiContext.spec.ts` 12-context diet: 24.2% smaller, as before.

## Review fix 1 (17 Nov 2026, branch `feat/ahr-conversation-fix1`): code answers held to the fixed replies' standard

A code answer has figures no guard checks, so each one now meets the standard of the existing fixed replies:

- **Engine figures.** `openChat.ts spendingBetween` counts everyday spending with the engine's own `spendEffect` (net of matched refunds,
  a refund taken off the kind it was bought under; own moves, savings and a card's own payments left out; sandbox copies already dropped)
  and adds the bills. Its everyday figure equals `engine/day.ts` for the same days (tested on a fixture with a refund, an own move and a
  card payment). Money in leaves out matched refunds. The model's facts (`spending.*`, comparisons, the new groups) use the same count.
  Today and week answers are capped by the balance exactly as `spend_today` / `week_status` (then locked, with the cap line).
- **Private mode.** Every code answer says its lock (`CodeReply.lock`) and goes through `sayLocked` (audit below).
- **What Stash can see.** `askAnswers.ts heldFrom`: the oldest payment held (with no bank, the day they joined). A period before it gets
  "I only have your payments from 1 Sep, so I can't tell you about March"; a part-seen period says "(from 12 Sep)" and why. Never "£0"
  or "Nothing" for days it cannot see.
- **Only the question asked.** Each answer needs a question, follow-up, correction or "show me" (`asksSomething`); never a text reporting
  a spend ("spent twenty quid on food today?"), never an afford question; money in vs out only for that question (not "i broke my
  phone"); the goal answer never for spend/cost/paid/afford/card words; "is that bad?" judged only after a today or this-week figure
  (else: "I can't tell you if that's good or bad on its own…"); "a month", "monthly", "usually", "on average" are a typical amount (the
  model's), "past week" / "last 7 days" the last 7 days; a goal whose date passed says so, a paused goal has no pace.
- **Accounts.** "which account has the most" ranks only own-currency accounts that hold money, names an overdrawn one as overdrawn and
  another currency in its own, leaves cards out, and carries the accounts reply's "as of".

Private-mode audit (lock as the existing fixed reply for that topic): `goalReply`, `kindPeriodReply`, `breakdownReply` open (goals and
category totals are open topics); `todaySpentReply`, `weekLeftReply`, `judgeReply`, `gotLead` open unless the balance capped the figure,
then `balance`; `billsBeforePayReply` `income` (names the pay day, which `privateFacts` keeps from the model); `inVsOutReply` `income`
(money in); `accountCompareReply` `balance`; the accounts after "how much have I even got" `balance` (one message in private mode, as
step 4-balance). The short re-answer (`redoLastAnswer`) keeps the answer's lock. Tests: `test/conversationPushFix1.spec.ts`,
`test/askAnswersAttack.spec.ts` (each answer's claims, 10+ look-alike texts each, and the edge cases: no bank, balances off, no goals,
one goal, a brand-new person, joined mid-week, two currencies, private mode).

**The eval checks were made strict** (`scripts/eval-conversation.ts`): each check computes the figure it wants from the fixture as it
stands at that turn (engine payments, obligations, plan, day, goals, balances; never a number read off a run) and asks for that figure,
the period words and the subject: "am i ok money wise" needs what is left this week or today; "what is my weekly budget now" the week's
amount; "is my spending ok this month" this month's spending; "what should i cut back on" the biggest everyday kind with its figure;
"how much will i have left after them" what is left this week; food last month the October figure; "no, this month" the shopping figure
for this month; "am i on track with it" where Italy's weekly amount gets it; "is that bad" a judgement only about a today or week figure;
"who owes me what now" Sam with £24.

Rules-only (`--no-model`), the strict checks on both trees:

| Tree | Total | Tester's 44 | Own 54 |
|---|---|---|---|
| base `32e12112` (feat/ahr-conversation) | 61/98 | 31/44 | 30/54 |
| this branch, final commit | 64/98 | 31/44 | 33/54 |

(The old, loose checks gave 67/98 on the base.) Fixed against the base: "where does most of my money go", "is that bad?" after a non-day
figure, "which account has the most" (now with its "as of"). Changed but still a miss: "what about transport" ("That's all I have…" is
now the help line). Every miss on the final commit, rules only (most are follow-ups or loose questions that need the model):
tester-1 "what can i do about it", "what about my savings goals", "and the other one?", "when do i get paid again"; tester-2 "just give me
the number, keep it short", "no, this month", "and today?", "split a 48 pound dinner with my mate sam", "who owes me what now", "move 20
from chase to plaid", "how much is in chase exactly", "and plaid?", "when is rent due"; own-period "and this month?", "what about
transport", "and the day before?"; own-goals "and italy?"; own-pay "when's payday", "what's due in december", "how much came in last
month"; own-today "and per day?"; own-where "and the biggest thing that wasnt a bill?", "is my spending ok this month", "what should i cut
back on"; own-balance "and the card?", "how much is in plaid", "and chase?"; own-correct "no i meant last week", "how much on food", "no,
this month i mean"; own-loose "am i ok for money til payday", "how much did i spend on uber", "how much have i spent at tesco this month",
"is my spending on food normal".

## Review fix 2 (18 Nov 2026, branch `feat/ahr-conversation-fix2`)

A second independent review found no private-mode leak but reproduced nine findings. Each has a test written first (seen failing on
`1546ea48`): `test/conversationPushFix2.spec.ts`, `test/askAnswersAttack.spec.ts`, `test/noModelForty.spec.ts`.

- **One figure per thing.** Every "left" figure in a code answer rounds down (`moneyLeft`, MON-10) and every spent figure is in the house
  format (`money`), exactly as the fixed replies say them; "left today?" is the `spend_today` reply itself. One test asks every left/spent
  question in one conversation after a pennies spend and checks each figure is said identically everywhere (so £12.50 spent today is
  now "£13", as the week's status says it).
- **A breakdown adds up.** `openChat.ts spendingBetween` keeps money back for things bought before the period as its own line ("Money back
  -£100") and states the total in words that are true ("£76 spent, £100 back: …"); the model's facts carry `moneyBack` and
  `spentBeforeMoneyBack` beside `total`; a fully refunded purchase is no biggest spend, a part-refunded one shows its net.
- **Whole text only.** `brain/askWhole.ts`: each code answer has whole-text shapes ({P} a period, {K} kinds, {G} a goal); greetings,
  please/pls, then/again/so/ok/btw and end punctuation are dropped, and any other word left over sends the text on (to the model if
  there is one, else the rules). A goal answer needs a goal question, never just "save". 66 off-topic texts (the reviewer's five and 61
  of ours) get no code answer.
- **Coverage per bank** (`bankStarts`, `coverNote`): "That only covers what I can see: before 1 Oct, from Chase only."
- **No bank, no money in**: money in vs spending shows spending only and says why; "how much came in" and "when do I get paid" say Stash
  can't see money coming in without a bank linked.
- **"no <question>"**: the yes/no is applied, the rest answered (a code answer or a fixed read-only reply), and a question still open is
  asked again last, on its own.
- **The model's today and week are capped** by the balance as the fixed replies are; in private mode a capped figure is a balance and is
  left out of the facts, the prompt and the allowed figures.
- **Useful with no model.** New code answers: total spent in a named period (today, yesterday, this/last week, this/last month, a named
  month, the last N days, a fortnight), the next pay day, short forms of left today/this week, how close/far a goal is, the accounts'
  short forms, bills in a month or next week, money in for a period. A question about a period or thing none covers gets an honest
  line ("I can't work that one out without my assistant model right now. I can tell you …"), never this week's status.
- **The eval** (`scripts/eval-conversation.ts`) now works out figures from the raw payments (and the engine's day, plan, bills and
  balances), accepts only the fixed replies' form for each kind of figure, and counts a figure only as the reply's first or in the line or
  sentence that names its subject. Its person gets a September tax refund and a spend this week, so September and October money in,
  the two months' spending and the week's spending all differ (it checks so at start). The hard-coded "must not say" figures are computed
  from the goals.

Rules-only (`--no-model`):

| Tree | Old eval script | New (strict) eval script |
|---|---|---|
| `1546ea48` (review fix 1) | 64/98 (tester 31/44) | 60/98 (tester 28/44) |
| this branch | 69/98 (tester 33/44) | 70/98 (tester 33/44) |

Misses left (new script, this branch), all follow-ups or loose questions that need the model, or flows this change does not touch:
tester-1 "what can i do about it", "what about my savings goals", "and the other one?"; tester-2 "just give me the number, keep it short",
"no, this month", "and today?", "split a 48 pound dinner with my mate sam", "who owes me what now", "move 20 from chase to plaid",
"and plaid?", "when is rent due"; own "and this month?", "what about transport", "and the day before?", "and italy?", "and per day?",
"and the biggest thing that wasnt a bill?", "is my spending ok this month", "what should i cut back on", "and the card?", "and chase?",
"no i meant last week", "how much on food", "no, this month i mean", "am i ok for money til payday", "how much did i spend on uber",
"how much have i spent at tesco this month", "is my spending on food normal". Those that reach the honest line now say so instead of
giving this week's status.

40 loosely worded ordinary questions of our own, no model (`test/noModelForty.spec.ts`): on `1546ea48` 18 useful, 8 no answer, 14
wrong (this week's status for September, last month, yesterday, payday, money in, the accounts…); on this branch's first pass 33 useful,
6 honest, 1 wrong ("the past fortnight" got the week); final 40 useful, 0 wrong. 20 more written after that and run blind: 14 useful,
6 honest, 0 wrong (then 19/1/0 after the shapes they showed were added).

## Review fix 3 (18 Nov 2026, branch `feat/ahr-conversation-fix3`)

A third independent review reproduced nine findings on `45e84259`. Every fix has a test that fails on `45e84259` and passes after:
`test/conversationPushFix3.spec.ts` (31 tests, all 31 seen failing on the base for the reported reason), plus the sweep in
`test/conversationSweepX3.spec.ts`. The rule throughout: one figure per thing, and never a confident answer about another period,
subject or account; when code can't answer it says so, and it never replaces a right answer the base gave.

- **F1, what is left rounds down for the model too.** The model's facts (`openChat.ts moneyFacts` `leftToday`), its prompt (`prompt.ts`
  `todaysAmount` before any spend, `leftToday`, `leftThisWeek`) and the guard's figures (`context.ts allowedNumbers` and `figureMeanings`)
  carry a "left" figure only rounded down (`moneyLeft`) or exact: with £25.50 spent the guard passes "£204 left" and refuses "£205 left",
  for today and the week, with and without the balance cap.
- **F2, one split for the week.** `engine/filters.ts everydaySplit` is the one rule for spending by kind in a range, used by the Sunday
  review (`engine/week.ts weekReview`), the code answers and the model's facts (`openChat.ts spendingBetween`): a refund of something
  bought before the period is money back on its own line, never netted into a kind. The review says spent in the house format, as the
  week's status does (it rounded up: "£113 of £162" in the review where the status said £112), and names the money back beside it.
- **F3, a shop is never a kind.** "uber"/"ubers" are gone from the kind words; `askAnswers.ts shopReply` answers a shop from its own
  payments with the period ("£95 at Uber in October", one line per merchant: Uber Eats, Uber trip), "Nothing at Tesco this week…", or
  the honest line when no payment is named by that word.
- **F4, the period asked.** `periodOf` reads this/last year, "N weeks/days/months ago", a fortnight ago, the week before last, a weekend
  (last, this, over the), "the week/month/day before" (against the last question's period, `periodIn`), a month with its year, and
  (sweep) short and misspelt months and words (`askRead.ts fixTypos`: "jan", "septmber", "mnth", "yday"…). A leading yes/no/ok is not
  part of the question. Bills in a month are that month's; a fixed bills reply is never sent for a question naming something else
  (`offStatus` now runs before `upcoming_bills`). "who pays me", "what money is coming in" and "when do I get paid in December" are
  answered from the income the engine knows (locked as income in private mode); "and the week before?" with no model is answered by code
  (`followPeriodReply`; with a model it goes to the model with the thread, as before).
- **F5, lines add up.** When a breakdown has money back, or its rounded lines would not sum to its rounded total, every line and the
  total are in pounds and pence (`lineFormat`); a property test over 300 random payment sets checks the displayed lines always sum to the
  displayed total, and the period total's "spent − back = in all".
- **F6, "what can I spend at the shops".** A place or purpose ("at the shops", "in the pub tonight", "on a date", "for the day at work") is
  where the money goes: `roomReply` gives today's or the week's figure, and "for the weekend" is the week's (it runs to Sunday, said so).
  A big purchase ("on a house with my salary") and "what's left on my to do list" are not this.
- **F7, a leading yes or no.** One rule (`router.ts leadThenRest`): a yes/no that validly answers what is open (a yes/no set-up question,
  a split's "Shall I save it?", a goal's read-back) is applied once; the rest is answered as its own message (a code answer, a fixed reply,
  a spend, or whatever it gets alone, the honest line included, `answerRest`); a question still open is asked last. A yes/no to a "What is
  it?" question is not applied: the rest is answered and the question asked again last. "yes pizza" (one word naming a thing bought) is
  no longer dropped. A split read-back + "yes <question>" saves the split. Tested: 8 set-up question kinds × yes/no × 4 rests, plus the
  split and goal read-backs.
- **F8, no loops.** The honest line suggests only asks that a code answer or fixed reply takes (each is tried, read-only, before it is
  offered); "December 2025" is a period, not a typed figure. Test: every suggestion from 15 can't-questions, sent back, gets a real answer.
- **F9, coverage.** "am i spending more than i earn" says a month a bank did not cover; the same-days-last-month comparison is left out
  when a bank starts after last month began; a bank's start is its first payment or its link day, whichever is earlier (the bank data has
  no separate history-start date), so a quiet bank never makes this week "from Chase only".

Decisions: old tests that encoded the old rules were updated (left figures rounded down in `aiContext` and `guardrailsIntegration`; Tesco
and Amazon shop questions and two "can I spend at…" texts moved out of the off-topic list, two new off-topic texts in their place; the
golden review now says £112). `few_sightings` has no persona that raises it, so F7 covers the other eight set-up kinds. Seen while
testing, not changed: the merchant library keys H&M and Zara both `CLOTHES`, so a refund from one can match a purchase at the other.

**Sweep** (`test/conversationSweepX3.spec.ts`): 40 new loose questions (typos, slang, "and X?" follow-ups, every shape of period, shops,
places, purposes), rules only, two banks. Before this round's sweep fixes: 26 useful, 12 honest, **2 wrong** ("how much have i blown this
mnth" → this week's status; "what bills are coming out in jan" → this week's bills). After: 37 useful, 3 honest ("wat did i spend yday",
"and this weekend?" before it has happened, Deliveroo with no Deliveroo payments), 0 wrong. The reviewer's five and our 61 off-topic
texts (`askAnswersAttack.spec.ts`) and 40 more statements and jokes of our own get no code answer.

Rules-only eval (`scripts/eval-conversation.ts --no-model`). The script now accepts a breakdown's figures in pounds and pence when the
breakdown is in that form (F5), and checks "how much did i spend on uber" as Uber's own payments, never all transport (F3).

| Tree | Eval script before | Eval script after |
|---|---|---|
| `45e84259` (review fix 2) | 70/98 (tester 33/44, own 37/54) | 70/98 (tester 33/44, own 37/54) |
| this branch | — | 74/98 (tester 33/44, own 41/54) |

Fixed: "how much did i spend on uber", "how much have i spent at tesco this month", "and the day before?", "and this month?". 24 misses
left, all follow-ups or loose questions that need the model, or flows this round does not touch: tester-1 "what can i do about it", "what
about my savings goals", "and the other one?"; tester-2 "just give me the number, keep it short", "no, this month", "and today?", "split a 48
pound dinner with my mate sam", "who owes me what now", "move 20 from chase to plaid", "and plaid?", "when is rent due"; own "what about
transport", "and italy?", "and per day?", "and the biggest thing that wasnt a bill?", "is my spending ok this month", "what should i cut
back on", "and the card?", "and chase?", "no i meant last week", "how much on food", "no, this month i mean", "am i ok for money til
payday", "is my spending on food normal". No live-model run was possible (the account is out of credit).

**The live figures below were measured before the last two fix batches** (the test-driven fixes on `feat/ahr-conversation` and all of
review fix 1), and with the old, loose checks. **A live run of the final code, with the strict checks, is still owed**: the model
account is out of credit, so none could be made.

## Review fix 4 (18 Nov 2026, branch `feat/ahr-conversation-fix4`)

A fourth review reproduced ten findings on `e201f0a9`. Every fix has tests that fail on `e201f0a9` and pass after:
`test/conversationPushFix4.spec.ts` (157 tests) and the sweeps in `test/conversationSweepX4.spec.ts`, both on the reviewer's fixture
(`test/support/reviewX4.ts`: refunds of an earlier and an in-week purchase, an unmatched credit, own-account and card transfers, cash, a
split, two banks, Tesco Bank, Uber Eats / Trip, Amazon / Prime, Boots / Boots Opticians, H&M and Zara refunds).

- **C1, private mode.** Every shop answer (total, merchant lines, nothing line) goes out under the `payments` lock (`askAnswers.ts
  shopReply`). Audit of every code answer in the branch against `LOCKED_TOPICS`: the coverage note and the honest line no longer name a
  linked bank in private mode (`bank_list`). Table test: 20 answer kinds × private mode, locked or plain as the topic says, base noted.
- **H1, a yes taken back.** "yes no wait", "yes actually dont", "yeah nah not yet"… after a split or goal read-back or a yes/no set-up
  question: nothing saved, logged or started; a question after the take-back is answered; the read-back or question is asked again, last.
  A clear cancel ("yes no cancel", "yes … leave it") lets a flow go as its no does (`router.ts takeBackTurn`).
- **H2, a shop is that shop.** `shopPayments` leaves out other businesses under the shop's name (`OTHER_BUSINESS`: BANK, LOAN, OPTICIANS,
  INSURANCE, MOBILE, ENERGY, FINANCE, CREDIT, CARD, …), bills, regular payments and subscriptions (when the word also names everyday
  spending: "amazon" is never Amazon Prime), transfers and people. Decided: PHARMACY is the shop's own (Boots Pharmacy is Boots). Said by
  the person ("tesco bank", "boots opticians", "amazon prime") it is that business. Every merchant name in a total is its own line, by the
  merchant's own name (a card reference after "*" is not a new merchant).
- **H3, a shop's period.** The total is the shop's purchases in the period less the refunds of THOSE purchases that landed in it (the
  `everydaySplit` rule); money back in the period for something bought before is its own line ("Money back £45 for something bought
  there before."); a later refund never empties a past period ("£45 at Argos in October", refunded 9 Nov).
- **H4, "the day before yesterday"** is read as itself before "the day before" (relative to the last question): cold and after nine kinds
  of answer, with and without a model.
- **H5, one figure per kind.** `categoryPlan.ts spentByPlanCategory` (the plan's "how's shopping", the no-plan status, the over alert,
  plan suggestions) now uses `everydaySplit`: money back for something bought before the week is never taken off a kind; it is said
  beside it ("£45 came back for shopping bought before then"), as the breakdown's own line. The first-link summary's top kinds follow the
  same rule. Test: 4 kinds × 4 paths × plan switch off / on without a plan / on with a saved plan, each against the breakdown.
- **H6, the yes's result first.** While a flow's yes is applied with a rest ("yes and £12 lunch", "yes who pays me"), a message that says
  what was done and then asks is cut at its question: the result goes now, then the message to forward, then the rest, then the question
  ("How should people pay you back?") last. A later message's figures include everything done before it.
- **M1, refunds by merchant.** `refunds.ts matchRefunds` matches the same own name first, then the same first word, then the library key
  only when it is one brand ("AMZN MKTP UK" → "AMAZON.CO.UK"). Decided: a group key (CLOTHES: H&M, Zara) never matches across brands; a
  refund from a shop never bought from stays unmatched (neither spending nor income, the existing rule).
- **M2, a leading yes / no** is dropped only before a plain question (ends in "?", opens with a question word) or a bare period (a
  correction, "no, this month"); "no money left this week lol" is a statement. With a question open, the router reads the yes / no and the
  rest apart anyway (`leadThenRest`).
- **L1.** The review's spent and left add up to the week: when the rounded figures would not, both are said to the penny ("£112.40 of
  £162 🎉 £49.60 left"); the same for over. The golden `week-priya` now says "£112.16 of £162 🎉 £49.84 left".
- **L2/L3.** By code: this fortnight (the 14 days to today), this / last tax year (UK, 6 April), since Christmas (or another named day), Q1–Q4
  (the latest begun; with a year, that one), a year by number, a named day (Halloween, Christmas Eve / Day, Boxing Day, New Year's Eve /
  Day, Valentine's Day, Bonfire Night), the week before a named day. The week after next: "I can't see spending that hasn't happened yet",
  with the bills due then (the bills answer reads that week). Times Stash reads no period from (black friday, easter, h1, the summer…) get
  the honest line. Never this week's status. "tax year" is no longer a tax-advice word. Decided: "next week" and "tomorrow" keep their
  readings (the room to spend, the afford answer).
- **L4.** "and before that?" / "and the one before?" step back in the last period's unit; a shop answer can be followed by a period ("and
  the month before?" → the same shop).
- **L5/L6.** "no yes" to an open read-back or question asks it again; "no £30" is the no (never "£30 on no"); to a "What is it?"
  question it is no answer and the question is asked again. Polite noes ("nah leave it", "no thanks") are plain noes.

**Sweeps** (`test/conversationSweepX4.spec.ts`, rules only, all new texts):

| Sweep | Before (`e201f0a9`) | After |
|---|---|---|
| 40 shop questions, then the same in private mode | 14 wrong totals; 38 of 40 in plain chat | 0 wrong; 0 in plain chat |
| 30 yes/no-then-rest texts × 4 open questions (120) | 48 wrong (taken-back yes saved, result after the rest, yes lost) | 0 |
| 40 period phrasings | 12 confident wrong (11 this week's status or bills, 1 tax year refused as advice) | 0 |

Wrong before, by sweep: shops: Tesco with the £150 Tesco Bank loan (week, month), Boots with Boots Opticians (×4), H&M £15 for £40 (×2),
Zara £25 for £45 (×2), Argos "Nothing" in October (×2), Amazon with Prime (×2); periods: since xmas, since new year's day, Q1, Q2 2026,
2024, 2026, the week after next (spend and bills), over christmas, during black friday, h1, the previous tax year. Found by the sweeps
and fixed: card references splitting one merchant, "tesco bank" by name, Amazon Prime, "yeah go on, …" / "yes thanks and …" / "yes do it"
losing the yes, "and also £3" logged as "also", "Q2 2026" read as last year. The existing sweeps (X3 loose questions, statements and
jokes, `understandSweep80`, `askAnswersAttack`) all still pass.

Rules-only eval (`scripts/eval-conversation.ts --no-model`): `e201f0a9` 74/98 (tester 33/44, own 41/54); this branch 74/98 (tester
33/44, own 41/54). The eval's lines do not cover this round's findings (the sweeps and tests above do); no line changed result. A live
model run is still owed (no model credit).

## Review fix 5 (18 Nov 2026, branch `feat/ahr-conversation-fix5`): shops and refunds only

A fifth review (XR4, on `d8a927f4`) found that the fix-4 refund matching joined different businesses and that the new name reading lost
some shops. This round fixes findings 1, 2 and 7 and the two shop-total leftovers (H2, H3 rows); the yes / no findings (3 to 6, 8) are
fixed elsewhere. Tests: `test/refundMatchSubset.spec.ts`, `test/conversationPushFix5.spec.ts`, on the XR4 reviewer's fixture
(`test/support/reviewXR4.ts`) plus B&Q, EE, Three, Marks & Spencer, McDonald's, Sainsbury's / JS, TfL and two Uber references.

- **Finding 1, a refund matches only its own business's purchase.** `engine/refunds.ts sameKeyMatches`: each refund (oldest first) goes
  to the latest purchase with the same merchant key AND the same business (`sameBusiness`: the same first word of the own name, short
  forms read as the shop, processor prefixes PAYPAL / PP / SQ / SUMUP / ZETTLE / IZ / GOOGLE and a leading THE dropped, the same
  "separate business" words such as BANK, ENERGY, MOBILE, PRIME, EATS, TRIP, OPTICIANS, PETROL, PFS, FRESH, INSURANCE, FINANCE on both
  sides), in the lookback, with enough left to give back; if none qualifies it stays unmatched (neither spending nor income). The fix-4
  first-word level is gone. **Decided (X6, correcting this round's first cut):** the same-business test is part of choosing the purchase,
  not a filter on e201f0a9's choice. The first cut only ever removed an e201f0a9 match, so H&M's refund, put on Zara's purchase by
  e201f0a9, ended up unmatched even with H&M's own purchase there: the week showed £65 more spent than the truth and H&M £60 (true £40).
  A person who returned something to the shop they bought it from must see that money back. Every match is still a pair e201f0a9's rule
  allows (same key, lookback, enough left); a refund never matches a different business.
  Proof (`refundMatchSubset.spec.ts`, e201f0a9's code copied verbatim, checked independently of the branch's code): over the reviewer's
  22 pairs, 40 more, the four personas at three dates, the plan histories, the review-fix-4 fixture and the XR4 fixture, (a) every match
  is same key + same business + in the lookback and no purchase gives back more than it cost; (b) no refund is matched to a different
  business; (c) every e201f0a9 same-business match is kept as it was; (d) every refund e201f0a9 put on a different business goes to the
  latest qualifying purchase of its own business, else is unmatched. None added; personas and plan histories equal to e201f0a9's.
  **Moved to the right purchase:** review-fix-4 fixture H&M's refund Zara → H&M and Zara's H&M → Zara (October); XR4 fixture H&M's refund
  Next → H&M (October). **Left unmatched** (no purchase of its own business): Tesco Bank refund → Tesco Petrol; BP refund → Shell; Co-op
  Funeralcare → Co-op food; Sainsbury's Bank → Sainsbury's; John Lewis Finance → John Lewis; H&M → Zara and Zara → H&M (single-pair cases,
  no own purchase); Tesco PFS → Tesco Stores; Tesco → Tesco Petrol; Boots → Boots Opticians; Sainsbury's → Sainsbury's Bank; M&S → M&S
  Bank; Amazon → Amazon Fresh; Esso → BP; Co-op Bank → Co-op food; on the XR4 fixture Tesco Bank → Tesco Petrol.
  Week's spent against e201f0a9: personas, plan histories and goldens unchanged (matches equal; no persona has a bank-marked refund; the
  golden transcripts pass untouched); review-fix-4 fixture £378.12, unchanged (the first cut had £443.12); XR4 fixture £1,538.88 →
  £1,553.88 (+£15, £15 more over the week's amount: Tesco Bank's refund no longer netted into Tesco Petrol, a removed cross-business match; H&M's
  £20 is now money back for H&M's October purchase, said beside the week, where e201f0a9 netted it into Next). The fix-4 figures are back
  exactly as on `d8a927f4` (`conversationPushFix4.spec.ts`, `conversationSweepX4.spec.ts` identical to it): H&M this week £40 (its own £20 back), Zara
  this week nothing with £45 money back for October, Zara in October £45, the breakdown's Shopping £59.99 and money back -£45, and the seven period figures.
- **Finding 2, the first word of a name is never dropped.** `refunds.ts nameWords / ownName`: the first word is kept whole, digits and
  hyphens too (CO-OP → coop, O2, 7-ELEVEN → 7eleven); after it, a word with a digit is a store number or reference and is dropped, as are
  the bank's endings (UK, LTD, COM…). Co-op, 7-Eleven, O2 (and "02"), Three (and "3"), B&Q, M&S, H&M and EE are found by name.
  `askAnswers.ts askBare` reads a digit name after "at" as a shop, not an amount (a small list, then any letters-and-digits word that is
  not a time, ordinal or amount). A shop question whose shop is not found is never the week's status (`namesOther`): the honest line.
- **Finding 7, short forms.** AMZN / AMZN MKTP / AMAZON.CO.UK / AMZ* = Amazon; MCDONALDS / MCDONALD'S / MCD; SAINSBURYS / SAINSBURY'S / JS
  (alone or before ONLINE, GROCERY…; never "JS AUTOS"); MARKS&SPENCER / MARKS & SPENCER / M&S; TFL / TRANSPORT FOR LONDON. Each bank name
  stays its own line ("AMZN MKTP UK £12.50" beside "AMAZON.CO.UK £19.99"). Prime is out of Amazon's total (PRIME is a different business)
  and is its own answer when asked "amazon prime". A shop phrase with a kind's word in it is a shop when it names their payments ("tesco
  petrol", "boots pharmacy", "tfl"); alone, the kind's word is still the kind ("petrol").
- **H3 leftovers.** "tesco this week" = £113.99 with TESCO PETROL £30 (the Tesco Bank refund is no longer matched to it). "paypal" =
  "£25 through PayPal this week" (every payment made through PayPal); "ebay" = £25 at eBay (the shop behind it, by its own name).
- **11b, card references.** Lines that differ only by a last all-letters word of 3 to 6 letters (names of 3 words or more, at least two
  such lines, never a business word such as EATS) are one line: UBER TRIP + UBER TRIP JACV + UBER TRIP HELP = "UBER TRIP £32.85".

**Sweep** (`conversationPushFix5.spec.ts`, rules only, 54 new shop questions on the look-alike fixture; before = the same texts run on
the base trees with the same fixture):

| | `e201f0a9` | `d8a927f4` (fix 4) | This branch |
|---|---|---|---|
| Wrong (total, lines, or no shop answer) | 39 of 54 | 31 of 54 | 0 |
| The week's status for a shop question | 3 | 7 | 0 |
| Private mode: shop answer not behind the link | — | 18 (fall-throughs; no name leaked) | 0; 0 names or £ in plain chat |

Wrong on `d8a927f4`: the week's status for co-op, 7-eleven, o2, 02, 3, foo-bar (and "here's your week" for 7 eleven); "co op" got the
week's payment list; the honest line for the co-op, marks and spencer, marks & spencer, amazon.co.uk, tfl, transport for london, ebay,
boots pharmacy, john lewis finance, the co-op in October; "did you mean petrol" for tesco petrol; Amazon £55 (no AMZN Mktp), amzn £13,
M&S £12 (no MARKS&SPENCER), McDonald's £10 / £10 / mcd £3 (each one spelling), Sainsbury's £30 ×2 and js £15 (no JS line), Tesco £98.99
(Petrol £15), "Nothing at Paypal", Uber split into UBER TRIP / UBER TRIP HELP / UBER TRIP JACV.

Rules-only eval (`scripts/eval-conversation.ts --no-model`): 74/98 (tester 33/44, own 41/54), unchanged from fix 4. A live model run is
still owed (no model credit).

## Review fix 7 (18 Nov 2026, branch `feat/ahr-conversation-fix7`): refund matching and shop questions only

A sixth review (XR5, on `a07ea978`) found the fix-5 cross-business fix right, but the new same-business test stricter than real UK bank
text: 14 of 46 real same-shop refunds that e201f0a9 matched were left unmatched, and five shop answers were wrong. This round fixes XR5
findings A to H. The rule is unchanged: a refund matches the latest purchase with the same merchant key AND the same business, in the
lookback, with enough left; else it stays unmatched. Every match is one e201f0a9's rule allows; none is a different business. The
merchant key (e201f0a9's) is untouched; only how the shop's own name is read (`engine/refunds.ts ownName`, `sameBusiness`) changed.

- **A, the processor after the bank's words.** `refunds.ts fromNameStart`: the bank's prefix (`normalise.ts BANK_PREFIX`, now exported:
  CARD PAYMENT TO, VIS, POS…), a FROM ("REFUND FROM PAYPAL *EBAY" once the refund word is gone) and a payment-method word are dropped
  from the start before the processor (PAYPAL / PP / SQ / SUMUP / ZETTLE / GOOGLE *) is read. `sameBusiness`: the same processor written
  without its star on one side ("PAYPAL EBAY REFUND" beside "PAYPAL *EBAY") is that processor, only when the other side went through it.
  Shop answers: eBay £32 (with VIS PAYPAL *EBAY £7), Vinted £18 (CARD PAYMENT TO PAYPAL *VINTED).
- **B, card wording.** `refunds.ts CARD_WORDING`: CARD beside a refund word ("ARGOS LTD CARD REFUND", "CARD REFUND NEXT DIRECTORY",
  "REFUND TO CARD") and VISA CARD / DEBIT CARD / VISA DEBIT anywhere are never part of the name. **Decided:** CARD stays a
  separate-business word, and CREDIT CARD is never stripped: "SAINSBURYS CREDIT CARD REFUND" is not Sainsbury's the shop (where unsure,
  no match).
- **C, petrol.** PFS / FUEL / PETROL are one word (`nameWords`, after the first word; not in a shop answer's lines, which stay as the bank
  wrote them). At a brand of the library's PETROL group (Shell, BP, Esso, Texaco) on both sides, a petrol word or CONNECT is the brand
  itself (SHELL PETROL REFUND → SHELL, BP REFUND → BP CONNECT). **Decision kept from review fix 4/5:** a supermarket's petrol station is a
  different business from its store for refund matching: a TESCO PFS refund never matches a TESCO STORES purchase and the other way
  round (and SAINSBURYS PETROL ↔ SAINSBURYS S/MKTS stays unmatched); TESCO PFS and TESCO PETROL are now one business. In a shop answer
  "tesco" still includes its petrol station (as fix 5 decided).
- **D, a payment-method word first.** CONTACTLESS (PAYMENT), APPLE PAY, GOOGLE PAY, DEBIT CARD, VISA (DEBIT) and ")))" before the name
  are dropped (`PAY_METHOD_LEAD`), in refund matching and in the shop answer: "how much at tesco this week" = £125.10 (the contactless
  £11.11 is a TESCO STORES line).
- **E.** `askAnswers.ts SHOP_SHAPES`: "through" ("how much did i spend through paypal this week" = £50 through PayPal).
- **F.** "99p Stores" is a name: `brain/moneyWords.ts` no longer turns "99p stores" into "£0.99 stores" (the router reads every text
  through it), `askBare`'s `DIGIT_SHOPS` reads "at 99p stores" as a shop, and it is said back "99p Stores". "spent 99p at tesco" is
  still 99p.
- **G (judgement).** "how much at tesco petrol" = £75: TESCO PFS £45 and TESCO PETROL £30 (the same petrol mapping as C). Fix 5's sweep
  row changed accordingly (`conversationPushFix5.spec.ts`: £30 → £75, "tesco pfs" £45 → £75).
- **From the partial run:** NOWTV.COM ↔ NOW TV REFUND match (a name written as one word on one side, `sameBusiness`). **Left as they are
  (debatable):** AMAZON FRESH* / AMAZON MUSIC* ↔ AMAZON.CO.UK stay unmatched (FRESH and MUSIC are separate businesses); SAINSBURYS
  PETROL ↔ SAINSBURYS S/MKTS stays unmatched (the decision in C). **Finding I left as is:** a DELIVEROO REFUND goes to a DELIVEROO PLUS
  purchase when it is the latest, as on e201f0a9.
- **H, tests.** `test/refundMatchSubset.spec.ts` "X7: real bank text": 32 purchase + refund pairs in the formats of A to D (the 14 XR5
  regressions and the partial run's extra pairs), each "matched to that purchase, as e201f0a9 did"; 16 different-business pairs (the 7
  fixed cross-matches, Tesco PFS vs Stores both ways, Sainsbury's credit card, Tesco Bank card refund, PayPal Depop without star, Shell
  Energy, the two Amazon ones) unmatched; and the reviewer's 60 pairs. Every pair also runs the (a)–(d) check (nothing added). On `a07ea978`
  31 of the file's 57 tests fail. The fixture check now asserts that no persona or plan history holds a refund txn, so it is no longer read as
  proof. `test/shopQuestionsX7.spec.ts`: the reviewer's 60 shop questions (exact total and lines), amounts still amounts, and private
  mode.

**Tallies (rules only).** Reviewer's 60 pairs: 46 of 46 same-business matched (was 32), 13 of 14 different businesses unmatched (Deliveroo
Plus unchanged), 7 of e201f0a9's cross-business matches still removed, 0 matches e201f0a9 did not allow. Partial run: 95 pairs, 0
regressions (was 4), 0 different businesses matched; 54 probes: 4 of e201f0a9's matches dropped, all four the debatable ones below (was 22). Shop questions: right
49 (was 43), honest can't 11 (was 12) (Vinted now found), wrong 0 (was 5); the other 54 answers identical to `a07ea978`; no other business in
any answer. Private mode (`PASSKEY_ENABLED=1`, private on): every answer that finds payments, including through PayPal, 99p Stores, eBay,
Vinted and Tesco, is the verify link alone; nothing locked on 6328dd37 is said in plain chat.

**Week's figures.** Four personas × 52 weekly dates, the three plan histories, the review-fix-4 and XR4 fixtures (213 runs): the week's
spent, money back, refund matches and the spending / obligations / income profile are identical to `a07ea978` (no fixture holds a refund
the new reading moves). The golden transcripts pass unchanged.

**Found, not fixed (outside this round):** XR5 finding J (in private mode the cash-log check "Is that the £7 Vis Paypal Ebay from your
bank?" names one bank payment's shop in plain chat, `copy/linking.ts`, also on 6328dd37). In a shop answer "how much at bp" leaves out
"BP CONNECT" (`askAnswers.ts OTHER_BUSINESS` has CONNECT); not in the reviewer's 60, left for a later round.

## Review fix 8 (18 Nov 2026, branch `feat/ahr-conversation-fix8`): refund matching, shop questions, "99p stores"

The XR7 review (on `591e7033`) found review fix 7 "safe to merge with named fixes": some readings were too loose (a credit card joined to
its store) or dropped a shop's own first word. This round fixes XR7 findings 1 to 10. The rule is unchanged: a refund matches the latest
purchase with the same merchant key AND the same business, in the lookback, with enough left; else it stays unmatched. Every match is one
e201f0a9's rule allows; e201f0a9's 7 cross-business matches stay removed; a supermarket's petrol station stays apart from its store.

- **1, spacing and card products.** `refunds.ts ownName` collapses spaces and tabs before any wording rule, so "TESCO CREDIT  CARD REFUND"
  (two spaces, a tab, lower case) is the credit card, not Tesco. CC, CREDITCARD, STORECARD and MASTERCARD are separate-business words
  (`SEPARATE_BUSINESS_WORDS`); CARD after CREDIT, STORE, PARTNERSHIP, MASTER, VISA or DEBIT is kept (`CARD_WORDING`).
- **2.** VISA CARD, DEBIT CARD and VISA DEBIT are dropped as how it was paid only at the start, after a store number or after a refund
  word ("TESCO STORES 3317 VISA CARD", "TESCO STORES REFUND VISA DEBIT"). Straight after a bare name, "TESCO VISA CARD REFUND", CARD stays:
  Tesco Bank's card, not Tesco Stores.
- **3.** "PAYPAL EBAY" / "PP EBAY" (no star) is read as eBay through PayPal, as the star form (`PAYPAL_SPACE`). Never a payment to PayPal
  itself: PAYPAL, PAYPAL PAYMENT, PAYPAL TRANSFER, PAYPAL CREDIT, PAYPAL PAY IN 3. The one-sided special case in `sameBusiness` is gone.
  "how much at ebay this week" on the reviewer's fixture = £16 (was £12); "EBAY O/S" ← "PAYPAL EBAY REFUND" matches (as on e201f0a9).
- **4.** `askAnswers.ts SHOP_SHAPES`: "via" and "using" beside "through": "how much did i spend via / using paypal" = £30 through PayPal.
  A way of paying after via / using ("using cash", "using my card", "via card", "using apple pay", "via bank transfer") is not a shop and
  is answered as before (`PAY_METHOD_WORDS`).
- **5.** CARD after a refund word is dropped only at the end or before a number ("REFUND TO CARD", "REFUND CARD 1234"): "REFUND CARD
  FACTORY" matches Card Factory again. "CARD FACTORY REFUND", "CARDIFF CITY FC REFUND", "CARDS DIRECT REFUND" match; "MOONPIG CARD REFUND"
  does not.
- **6, decided.** A named credit product is its own business and never matches the shop: "JOHN LEWIS PARTNERSHIP CARD", "<SHOP> STORE
  CARD", "<SHOP> CREDIT CARD" (however spaced), "<SHOP> CC", "<SHOP> MASTERCARD". "<SHOP> CARD REFUND", "<SHOP> LTD CARD REFUND" and
  "REFUND TO CARD" are refund wording and match the shop, as on e201f0a9 ("ARGOS CARD REFUND" → ARGOS LTD, "NEXT CARD REFUND" → NEXT
  RETAIL). With no refund word next to CARD ("ARGOS CARD 1234", "NEXT CARD PAYMENT") it stays its own business.
- **7.** PULSE is a separate-business word: BP Pulse (EV charging) is not BP Connect / BP petrol, either way. In a shop answer CONNECT is
  never another business at a petrol-only brand (`refunds.ts forecourtOwnWord`), so "how much at bp" includes BP CONNECT. **Decided:**
  PULSE is in `OTHER_BUSINESS` too, so "bp" leaves BP Pulse out and "bp pulse" answers it by name: on the reviewer's fixture "bp" = £25
  (BP CONNECT), "bp pulse" = £8. (The reviewer's £33 counted BP Pulse in "bp"; the brief asked for "bp pulse" to stay out of "bp".)
- **8, 10.** `brain/moneyWords.ts`: the name "99p store(s)" is hidden from every money rule while they run (not "99p store credit"), so
  "£2 99p stores", "2 quid 99p stores", "£3 99p store", "£4 and 99p stores", "3 pounds 99p stores" log £2 / £2 / £3 / £4 / £3 at 99p
  Stores (was £2.99 … "STORES"). The pence rule's own guard is gone, so "50p store bag" (£0.50), "paid 5p store bag" (£0.05), "99 pence
  store", "99p storage fee" and "99p store credit" (£0.99) are logged as on `a07ea978`.
- **One word or two.** A web name after the first word is its first part (`nameWords`): "JUST EAT.CO.UK LTD" is "just eat", so it
  matches "JUSTEAT REFUND" by the one-word rule that joins NOWTV and NOW TV. The rule never joins a first word to a longer name: ONE STOP ↔
  ONE, NOW TV ↔ NOW, JUST EAT ↔ JUST stay unmatched both ways (tests).
- **9, tests.** `test/refundMatchSubset.spec.ts` "X8": 57 one-purchase rows for findings 1, 2, 3, 5, 6, 7 and JUST EAT (both directions
  where it applies; every match one e201f0a9 made) and 12 pairs with two same-key purchases (the right business older and a different
  business newer, 8; two same-business purchases of different amounts, 4), each asserting which purchase the refund goes to. 32 of them
  fail on `591e7033`. `test/shopQuestionsX7.spec.ts` "X8": on the reviewer's fixture, through / via / using PayPal (£30 with its three
  lines), eBay £16, BP £25, BP Connect £25, BP Pulse £8; using cash / my card stay the week's answer; private mode; and the reviewer's 44
  "99p" texts, each with what it logs (or nothing).

**Left as they are (missed on every base, different merchant keys):** "SQ *THE COFFEE HOUSE" ↔ "SQ *COFFEE HOUSE", IZ ↔ IZETTLE, BP ME ↔
BPME, ONE STOP ↔ ONESTOP, "H & M" ↔ H&M. Also unmatched on every base: "REFUND - CARD FACTORY", "REFUND TO CARD FACTORY", "CARD REFUND CARD
FACTORY" (its key is CARD CARD FACTORY). **"paypal ebay" as a shop question is left as it is:** it now gets the honest line (was £4, the
no-star payment alone), since PAYPAL EBAY is read as eBay. "spent 99p store" stays unlogged ("I'm not sure"; a07ea978 logged £0.99
"STORE"; ambiguous).

**Tallies (rules only).** The XR7 reviewer's 70 pairs: 35 of 35 different businesses unmatched (was 28; BP ← BP PULSE included, fixed by
PULSE), 30 of 35 same business matched (was 27; the 5 misses are the "left as they are" list); 0 matches e201f0a9 did not allow. Probes:
JOHN LEWIS PARTNERSHIP CARD, the double-space / tab / lower-case credit cards unmatched; ARGOS CARD and NEXT CARD REFUND matched (decision
6). X7's FORMATS rows, the XR5 60 pairs and the 60 shop questions: unchanged (their tests pass as written). The reviewer's 42 shop
questions: via / using PayPal £30, eBay £16, BP £25 changed, "paypal ebay" now the honest line, the other 37 identical to `591e7033`; of 9
more probes, "what did i spend via paypal" (£30) and eBay this month (£16) changed, the other 7 identical (cash, card, apple pay, bank
transfer after using / via unchanged); no other business in any answer. The 44 "99p" texts: the 5 wrong amounts fixed, 4 of the 5 no longer logged are
logged again ("spent 99p store" not). Private mode (`PASSKEY_ENABLED=1`, private on): via / using PayPal, eBay, BP, BP Connect, BP Pulse
answers are the verify link alone.

**Week's figures.** Four personas × 52 weekly dates (2026), the three plan histories, the review-fix-4, XR4 and XR7 fixtures, through
`analyse` (refund matches, spending profile, usual week, obligations, income) and through the app (the week's spent, left and today for
each persona and fixture world): 221 runs, identical to `591e7033`.

## Results (live model: xAI grok-4.20-0309-non-reasoning, rig env; before the last two fix batches, old checks)

| Eval | Base 6328dd37 | This branch |
|---|---|---|
| eval-conversation (98 lines; tester's 44) | 69/98 (25/44) | 96/98 (42/44) live, on the tree before the last test-driven fixes |
| eval-conversation, rules only | 38/98 (16/44) | 67/98 (31/44), final commit |
| eval-understanding | 160/164, must-not 70/71 | 157/164 (159 with the two corrected help checks), must-not 69/71, on 0e49a391 |
| eval-understanding, rules only (same checks) | 161/164, 71/71 | 161/164, 71/71, final commit |
| eval-open (guard refusals) | 1 of 18 (6%) | 1 of 22 (5%) |

The xAI team behind the rig key ran out of credits during the session (HTTP 403 "used all available credits or reached its monthly
spending limit", about 23:05 UTC): the last live runs (on the final fixes) could not be made. The fixes made after the last live runs are
covered by scripted-model tests in `test/conversationPush.spec.ts`.

Remaining misses in the last live conversation run: "split a 48 pound dinner with my mate sam" (asks who, the split flow's), "move 20 from
chase to plaid" ("not sure what you mean"; it carries a figure, so the rules and classifier read it as before). Live eval-understanding
misses on 0e49a391: goals-5, goals-11 and mem-2 (fixed after, scripted tests only), not-6 (a no-model style menu), not-7 ("my mum keeps
asking about my accounts" shown the accounts by the classifier's command, a path this change does not touch).

## The tester's 44 texts: replies from the last live run

```
=== tester-1: Tester D, conversation 1 (the rig's talk1)
PASS  "am i ok money wise" [answers whether they are ok, with what is left]
      -> You're spending less than before this month and this week.
         
         This month so far you're at £1,463, £44 less than the same days last month (£1,508). Everyday spending is £441, also £44 less than before (£486). This week you're at £33, £23 less than the same days last week (£56).
         
         You're short on both holiday goals at this pace, by £160 for Italy and £30 for the other one.
PASS  "why am i always broke by the end of the month" [income beside spending]
      -> You're spending more than comes in this month so far.
         
         November so far you've spent £1,463 but only had £200 come in, so it's more than came in. Bills have taken £1,022 of that, everyday spending £441.
         
         Last month you spent less than came in (£1,794 vs £2,340), but this month your salary hasn't landed yet.
PASS  "what can i do about it" [suggestions]
      -> You're spending more than comes in this month so far because your salary hasn't landed yet.
         
         Look at cutting back on shopping and transport – they're both more than the same days last month. Your next pay on Mon 30 Nov will cover the bills due before it.
         //
         What do you want to focus on first?
PASS  "can u explain that a bit more" [explains, never the same reply again]
      -> Your salary lands on Mon 30 Nov, so right now in November you've only had the £200 come in while spending £1,463 already – that's why it looks like more going out than coming in so far.
         
         Bills explain most of the spend at £1,022, with everyday at £441, and shopping plus transport are both running higher than they did in the same days last month.
         //
         What part feels unclear?
         //
         I'll keep going into detail like this. Say "shorter replies" to change it back.
PASS  "how much have i even got" [answers (balances or today), no menu]
      -> *To spend: £32 left for today*, £197 left this week.
         //
         Your accounts:
         
         Chase
         • Current account: £454.34
         • Saver: £90.00
         
         Royal Bank of Plaid
         • Plaid Checking: £18.00
         • Plaid Credit Card: £54.20 owed
         
         £562.34 in total, as of 9:45pm.
         You owe £54.20 on your card. That isn't taken off the total.
PASS  "1" [whatever 1 means now: never a crash]
      -> Got it, I'll count J SMITH as income. Your week is now *£196*, down £1.
         //
         One thing so I get this right (2 of 2):
         Netflix went from £10.99 to £12.99. Has the price gone up?
         1 Yes, the price went up
         2 Something else
PASS  "which one has less" [Plaid has less]
      -> *Royal Bank of Plaid Plaid Checking has the least: £18.*
         
         Then Chase Saver £90, Chase Current account £454.34.
         
         Your card is money owed, so it isn't in this.
PASS  "what about my savings goals" [both goals]
      -> Your goals:
         
         • Italy holiday: £200 of £1,200 saved, by 1 Jun, £30 a week
         • Holiday: £50 of £500 saved, by 1 Jun, £15 a week
         
         Italy holiday: £1,000 still to save, about 28 weeks to go.
         Holiday: £450 still to save, about 28 weeks to go.
PASS  "am i on track for italy" [the Italy goal, not the week]
      -> *Not quite. At £30 a week Italy holiday gets to £1,040 by 1 Jun,* £160 short of £1,200.
         
         It's £200 saved of £1,200, by 1 Jun. About £36 a week would get you there.
PASS  "no i meant the italy holiday goal" [the Italy goal, never a set-up question]
      -> *Italy holiday: £200 of £1,200 saved, £1,000 to go.*
         
         It's £200 saved of £1,200, by 1 Jun. At £30 a week you'd have £1,040 by then; about £36 a week would get you there.
  (skip not sent: no set-up question open)
  (skip not sent: no set-up question open)
PASS  "how much more do i need for italy holiday" [£1,000 to go]
      -> *£1,000 still to save for Italy holiday.*
         
         It's £200 saved of £1,200, by 1 Jun. At £30 a week you'd have £1,040 by then; about £36 a week would get you there.
PASS  "and the other one?" [Holiday: £450 to go]
      -> *Holiday: £50 of £500 saved, £450 to go.*
         
         It's £50 saved of £500, by 1 Jun. At £15 a week you'd have £470 by then; about £16 a week would get you there.
PASS  "i think i want to change the holiday target to 600" [says it is not changed here and how (target unchanged)]
      -> Did you mean one of these?
         1 See your goals
         2 What you can spend today
         3 Neither
PASS  "actually never mind leave it as it is" [acknowledged, nothing changed]
      -> £1,200 target for Italy holiday, £200 saved.
         
         It's £200 saved of £1,200, by 1 Jun. At £30 a week you'd have £1,040 by then; about £36 a week would get you there.
         //
         Still open: Netflix went from £10.99 to £12.99. Has the price gone up? Reply 1 for yes, the price went up or 2 for something else, or SKIP.
PASS  "just spent 4.50 on a coffee cash btw" [logged £4.50]
      -> Got it, £4.50 on coffee btw. £27 left for today.
PASS  "and 8 quid for lunch" [logged £8]
      -> Got it, £8 on lunch. £19 left for today.
PASS  "is that bad" [about the spending just logged, never the help line]
      -> I'm not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today".
PASS  "how much have i spent today then" [today’s total first: £12.50]
      -> *£12.50 spent today:*
         
         • £4.50 coffee btw
         • £8 lunch
         
         £20 left for today.
PASS  "when do i get paid again" [Mon 30 Nov]
      -> Salary from ACME LTD next on Mon 30 Nov, in 13 days.
         
         It's £2,140. Netflix £13 is due before then on Fri 20 Nov.
PASS  "any bills before then?" [Netflix before payday; rent only as after it]
      -> Before payday on Mon 30 Nov:
         
         • Netflix £12.99, Fri 20 Nov
         
         Already set aside.
         
         After payday: Rent £850 on Tue 1 Dec, Council tax £118 on Tue 1 Dec, PureGym £25 on Thu 3 Dec.
PASS  "what is my weekly budget now" [the week]
      -> £196 this week.
         
         It's worked out from your £540 weekly money in, minus £239 set aside for bills, £45 for goals, and a small cushion of £27. That leaves £196 for everything else until Sun 22 Nov. You've spent £13 so far, so £184 left over 6 days.
PASS  "ok thanks that helps" [a short thanks]
      -> Got it, I'll plan on Netflix at £12.99 from now on. Your week stays *£196*.

=== tester-2: Tester D, conversation 2 (the rig's talk2)
PASS  "balances" [every account]
      -> Your accounts:
         
         Chase
         • Current account: £454.34
         • Saver: £90.00
         
         Royal Bank of Plaid
         • Plaid Checking: £18.00
         • Plaid Credit Card: £54.20 owed
         
         £562.34 in total, as of 9:45pm.
         You owe £54.20 on your card. That isn't taken off the total.
         //
         Still open: You get about £200 from J SMITH most months. What is it? Reply 1 for part of my income, 2 for someone paying me back or 3 for something else, or SKIP.
  --   "skip"
      -> No problem, I'll leave that out for now.
         //
         One thing so I get this right (2 of 2):
         Netflix went from £10.99 to £12.99. Has the price gone up?
         1 Yes, the price went up
         2 Something else
  --   "skip"
      -> No problem, I'll leave that out for now.
PASS  "bills this week" [Netflix]
      -> Coming out this week:
         
         • Netflix £12.99, Fri 20 Nov
         
         All already set aside.
PASS  "what did i blow on eating out this month" [this month, food]
      -> £136 on food this month so far.
         
         That's £60 less than the same days last month (£195). I count eating out and groceries together as food.
PASS  "just give me the number, keep it short" [the number, short]
      -> £136 on food this month so far.
         //
         I'll keep it short like this. Say "normal replies" to change it back.
PASS  "how much on shopping this month" [shopping this month: £99]
      -> £99 on shopping this month so far.
         
         That's £54 more than the same days last month (£46).
PASS  "no, this month" [still this month, never the same reply]
      -> £99 on shopping this month so far.
PASS  "how much is left this week" [leads with what is left]
      -> *£197 left this week*, about £32 a day.
         
         £0 of £197 spent since you joined, with 6 days to go, today included.
PASS  "and today?" [left today]
      -> £32 left today.
         
         £0 spent so far.
PASS  "where is my money actually going" [where it goes, never how the week is worked out]
      -> Where your money went this month so far:
         
         • Rent and housing £850
         • Bills £136
         • Food £136
         • Transport £105
         • Shopping £99
         • Going out £69
         • Everything else £68
         
         £1,463 in all. Leaving out bills, the most went on food (£136).
PASS  "what are my biggest spending categories this month" [kinds for this month]
      -> Where your money went this month so far:
         
         • Rent and housing £850
         • Bills £136
         • Food £136
         • Transport £105
         • Shopping £99
         • Going out £69
         • Everything else £68
         
         £1,463 in all. Leaving out bills, the most went on food (£136).
FAIL  "split a 48 pound dinner with my mate sam" [split read-back]
      -> Who are you splitting the £48 with? Just the names is fine, like "Jay and Priya".
PASS  "sam" [split read-back]
      -> Split £48: £24 each for you and Sam. Shall I save it?
PASS  "yes" [split saved]
      -> Got it, £48. That's £16 over today's £32. About £29 a day from tomorrow. Split saved: Sam owes you £24. Forward the next message to Sam. How should people pay you back? Send a pay link like monzo.me/yourname, or your sort code, account number and the name on the account.
         //
         £24. Pay me here: [split link]
PASS  "who owes me what now" [Sam £24]
      -> Owed to you: Sam £24.
FAIL  "move 20 from chase to plaid" [cannot move money]
      -> I'm not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today".
PASS  "how much is in chase exactly" [Chase]
      -> Your accounts:
         
         Chase
         • Current account: £454.34
         • Saver: £90.00
         
         £544.34 in total, as of 9:45pm.
PASS  "and plaid?" [both Plaid accounts]
      -> Your accounts:
         
         Royal Bank of Plaid
         • Plaid Checking: £18.00
         • Plaid Credit Card: £54.20 owed
         
         £18.00 in total, as of 9:45pm.
         You owe £54.20 on your card. That isn't taken off the total.
PASS  "what do i owe on the card" [£54.20]
      -> You owe £54.20 on your Plaid Credit Card (as of 9:45pm).
PASS  "how much have i saved for italy" [Italy only: £200]
      -> *£200 saved for Italy holiday so far, of £1,200.*
         
         It's £200 saved of £1,200, by 1 Jun. At £30 a week you'd have £1,040 by then; about £36 a week would get you there.
PASS  "how much left on the other goal" [Holiday: £450]
      -> *Holiday: £50 of £500 saved, £450 to go.*
         
         It's £50 saved of £500, by 1 Jun. At £15 a week you'd have £470 by then; about £16 a week would get you there.
PASS  "when is rent due" [Tue 1 Dec]
      -> Rent is due Tue 1 Dec.
         
         It's £850.
PASS  "cheers" [thanks]
      -> Any time 😊 I'm here whenever you need me.

```

## Review fix 9 (XR8: the small follow-ups)

The second review of the refund and shop changes (XR8) found review fix 8 safe to merge with named fixes. All are in `src/engine/refunds.ts` unless said.

- **N1 (card wording after a refund word):** "REFUND TO CARD ENDING 1234", "REFUND TO CARD XXXX1234" / "****1234", "REFUND TO VISA CARD" and "REFUND TO DEBIT CARD" are refund wording: the refund matches its own shop again. A name after CARD is still the shop's own word ("REFUND CARD FACTORY").
- **N2 (MASTERCARD as how it was paid):** after a store number or a refund word, "(VIA) MASTERCARD" is dropped as VISA CARD is ("TESCO STORES 3317 VIA MASTERCARD"). Straight after a bare name it stays a card product ("TESCO MASTERCARD REFUND" is not Tesco the shop).
- **N3 (`src/brain/moneyWords.ts`):** a text that already holds the stand-in character for "99p Stores" is left alone.
- **N4 (tests):** the one-word-or-two rule is now asked of `sameBusiness` directly. Two names that share a whole first word ("ONE STOP", "ONE") are told apart by the merchant key, as before.
- **A (decision):** a shop's own credit is its own business: "ARGOS FINANCIAL" (`financial`), and "<SHOP> PAY" when PAY is the word straight after the name ("NEXT PAY", "VERY PAY"). A payment-method tail ("TESCO STORES 3317 APPLE PAY") is not a credit product.
- **B:** a payment to PayPal itself that names a shop after a word that is not read past ("PAYPAL PAYMENT ZARA", "PAYPAL INSTANT H&M") is the same business only when every word is the same.
- **C:** "SHELL RECHARGE" (EV charging, `recharge`) is not Shell petrol.

Decisions kept: "TESCO VISA DEBIT REFUND" matches Tesco Stores (Visa Debit is a way of paying, not a credit product).

Left as they are: "using cash" / "using my card" / "via card" answer with the week (D: no reply exists for "by payment method"; a new one would be a new feature); "99 p stores £2" (with a space, E); "CARD REFUND 12345 TESCO", "PAYPAL PAYMENT EBAY" against "PAYPAL *EBAY", "REFUND TO VISA DEBIT CARD TESCO STORES" stay unmatched (G); "99p store credit £5" asks which amount.

Tests: `test/refundMatchSubset.spec.ts` "X9" (23 rows and the direct one-word-or-two check); `test/hardenC1.spec.ts` (the stand-in).
