# Say it how you like (20 Nov 2026)

Owner: "it can't pick up intent… certain actions it doesn't even perform when it should… it needs certain prompting, which is horrible."

## What was wrong

Every action reads one way of saying it ("send £20 to Jay", "request £20 from Jay", "split £60 with Jay", "add £20 to holiday",
"spent £12 on lunch", "undo", "daily on", "pause"). When the wording rules missed, the model fallback could only pick from about 20 basic
intents and about 25 "show me" commands: no action at all was in its list. A probe of 190 everyday wordings (rules only, no model) found:

- **Stash knew and still made them retype it**: "can you send £20 to Jay please" got `To pay Jay, say "send £20 to Jay"`;
  "send money to jay" got an invented £12 in its example.
- **The wrong thing happened**: "ask Jay for £20", "charge jay £20", "get £20 off Jay", "me and jay split £60",
  "share the £60 bill with Jay" were **logged as spending**; "save jay's bank details" opened a savings goal; "track £40 petrol" logged
  £40 "on track"; "send jay a request for £20" answered as if they wanted to PAY Jay.
- **Nothing happened**: "top up holiday by 20", "remove that spend", "stop messaging me for a week", "send me my payment link",
  "set up a savings pot for christmas £300", "set my weekly budget to £200" (which got "To log one, say £200 on weekly budget").

## What changed

1. **`src/brain/actionWords.ts` (rules, no model)**, run once per message before the money handlers (`router.ts routeAll`). It strips
   the words that change nothing ("hey stash can you…", "I need to…", "…please"), reads the everyday shapes of each action and rewrites
   them, word for word from what was typed, into the one sentence that action reads. A rewrite is kept only when that action's own
   reader takes the new sentence exactly as meant (`readSendSentence`, `readWhen`, `parseRequestAsk`, `parseSplitWords`, `parseRules`,
   `parseCorrection`); otherwise the text is read exactly as before. Any error in it: read exactly as before.
2. **"send money to Jay"** (a person, no amount) asks "How much do you want to send Jay?"; the next message, just an amount, is
   "send £N to Jay" (`UserState.sendAsk`, next message only, 15 minutes). With no linked UK bank it says that first.
3. **"set my weekly budget to £200"** gets the truth: the weekly amount is worked out from pay and bills, so no figure can be set; with
   a budget by category possible, the one offer "Want a budget built from your spending?" (yes builds it, as before).
4. **The model fallback knows the actions** (`commandList.ts ACTIONS_FOR_PROMPT`, in the classify prompt). For a wording the rules
   still miss, the classifier may answer an action sentence; code (`checkActionSay`) takes it only when every amount is one they typed
   (same figure), every name and label is words they typed, there is no negation word, and the action's own reader takes it. It then runs
   through that action's own step (`router.ts runAction`), never a second model call.

## Safety (unchanged rules, each tested in `test/actionWords.spec.ts`)

- Nothing moves, starts or saves without the step it always had: a send still gets its read-back and needs a bare YES, then the person
  approves it in their own bank; a split asks "Shall I save it?"; a goal asks "Yes, start it"; money into a goal by a loose name still
  asks first; a model-read spend or top-up still asks first.
- Never rewritten: a negation, a what-if or someone else's words ("don't send jay £20", "what if i paid jay £20", "my wife said pay
  jay £20"); money between their own accounts (anything with "from"); a name that is one of their goals, banks or accounts; bank
  details; a foreign-currency amount (₦5,000 on a pound account keeps its own "only in pounds" line); a spend with a question mark.
- Prompt size: the action list is five short lines; `aiContext.spec.ts` still passes its 22% size floor.

## Measured (rules only, no model, so no API cost)

| Set | Acted correctly before | After |
| --- | --- | --- |
| Development probe: action wordings that failed (147 action wordings in all) | 62 failing | 55 of the 62 fixed, 0 new failures |
| Held-out wordings never used while building | 6 of 29 | 29 of 29 |

Left open by part 1 and done in part 2 (below): "pay jay 20 next week", "schedule £20 to Jay on the 1st", "remove holiday", "oops wrong
amount", "who have i paid before", "how do people pay me" with no pay-back details saved, "cancel the payment to jay" with nothing
booked. "add a payee" / "save Jay's bank details" now say how a person is saved (the first time they are paid) instead of opening a
savings goal; "delete jay from payees" reaches the remove-payee step (it asks YES first).

## Part 2 (20 Nov 2026): the wordings part 1 left open

| They say | Before | Now |
| --- | --- | --- |
| "pay jay 20 next week", "send £20 to Jay on the 1st", "on 1 December", "at the weekend", "at the end of the month" | `To pay Jay, say "send £20 to Jay"`; "schedule £20 to Jay on the 1st" got "I only add what you spend today" | The read-back names the day and time ("on Mon 23 Nov at 9am"); YES books it, as "tomorrow" or "on friday" always did |
| "cancel the payment to jay" with nothing booked | "I'm not sure what you mean"; "cancel the £20 to jay" was LOGGED as £20 spent "on cancel" | "There's no payment to Jay booked or waiting, so nothing will be sent." (with a link out: the truth about the link) |
| "who have i paid before", "who have i sent money to", "people i've paid" | a model guess or the weekly explainer | the saved payees, the same as "my payees" |
| "oops wrong amount", "that's the wrong amount", "i put the wrong price" | "I'm not sure what you mean" | the same as "that's wrong": the last spend comes off and Stash asks what it should be; the next amount is it |
| "remove holiday", "get rid of house deposit" (a goal's whole name, no "goal") | "I'm not sure what you mean" | "Cancel your Holiday goal? Reply yes or no." |
| "how do people pay me", "how can someone pay me" | a model reply ("I can't work that one out") | the pay-back details answer, the same as "how do people pay me back" |

How the days are read (`src/brain/sendWhen.ts`): "next week" is its Monday; "the weekend" the coming Saturday; "the end of the month"
its last day; "the 1st" the next 1st (today counts); a date with a month this year, or next year once it has gone. Each at 9am unless a
time is said ("on the 1st at 3pm"). One that is today with no time is an ordinary send now. Past 31 days ahead: "I can book a payment
up to 31 days ahead." A day the month does not have ("the 31st" in November) is not guessed. The read-back always says the exact day
and nothing is booked without YES.

Kept as ordinary English on purpose: "remove the kids", "remove the car seat", "get rid of the car" (a determiner, or more than the
goal's name); "who did i pay the most", "who have i paid this week" (spending questions); "cancel my payment to netflix" (a shop or
subscription, read as before).

Also fixed: "add my bank details" (their own pay-back details) was answered as adding a person to pay; "my", "our" and "your" are
never a person's name there (the same line as the Terra branch, so the two merge cleanly).

Still not covered after part 2 (all three done in part 3 below): "remind jay to pay me" / "nudge jay", "remove the holiday",
"stop holiday" / "close holiday".

## Part 3 (20 Nov 2026): the last three

| They say | Before | Now |
|---|---|---|
| "remind jay to pay me", "nudge jay", "chase jay for the money", "send jay a reminder", "can you remind jay he owes me" (Jay owes a split share or a pay request) | a "Did you mean" menu, "I'm not sure what you mean", or 'To pay Jay, say "send £12 to Jay"' | "Jay owes you £30 for dinner. I can't message Jay myself, so forward the next message to them." then "Hi Jay, just a reminder about the £30 for dinner. You can pay me here: <Jay's own link>" |
| "remind jay about the tickets", "chase jay for the £30" | the same | only what matches (nothing matches: everything Jay owes, each named) |
| "remind jay to pay me" with nothing open for Jay | a "Did you mean" menu | 'I can't see anything Jay owes you. To ask Jay for money, say "request £20 from Jay".' |
| "remove the holiday", "remove my holiday", "get rid of the holiday" (no holiday spend to remove) | "I'm not sure what you mean" | "Cancel your Holiday goal? Reply yes or no." |
| "stop holiday", "close holiday" | "I'm not sure what you mean" | the same question (goals cannot be paused, so a cancel is the only change they can mean; "no" keeps it) |
| "stop the holiday", "close the holiday", "ditch my holiday" straight after "my goals" | "I'm not sure what you mean" | the same question |

The reminder (`src/brain/remindTurn.ts`, SPLIT_ENABLED=1 only) only reads what is saved: nothing is saved, changed or logged, Stash never
messages Jay (rule C), and the link is the one already handed out for that share (Jay's own page) or request. "ask Jay to pay me back" and
"remind Jay to pay me 20" remind while Jay already owes, instead of making a second request; with nothing open they are the request they
were before. "nudge jay" about someone Stash has no record of, or a shop ("chase amazon"), is read as before. Not read: "remind me to pay
jay", "chase my refund", "chase the bank", "nudge me tomorrow", and anything while a question's flow is open.

Goals (`src/brain/goalCancel.ts`): "remove the holiday" is read only AFTER a holiday spend was looked for, so with one logged it still
removes the spend. People are never read this way ("remove the kids" stays ordinary English even with a Kids goal). "stop the holiday"
with no goals list just sent stays ordinary English, like the pinned "stop the car". Every one of these asks first.

Part 3 changed no existing test; its tests are `test/openWordings.spec.ts`.

## Tests changed on purpose

- `test/hardenA5.spec.ts`: "can u pay jay the 20 for the pizza please" is now the send itself (same reply as "send £20 to Jay for the
  pizza"), not 'To pay Jay, say "send £20 to Jay"'.
- `test/fixtures/spendTable160.ts`: "forked out £80 for car repairs" is logged (was a "Did you mean" menu).
- Part 2 changed no existing test.
