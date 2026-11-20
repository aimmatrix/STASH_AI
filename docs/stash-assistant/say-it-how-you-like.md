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

Still not covered: "pay jay 20 next week" and "schedule £20 to Jay on the 1st" (the send-later reader takes "tomorrow" or "on friday",
not "next week" or a date); "remove holiday" (no word "goal"); "oops wrong amount"; "who have i paid before"; "how do people pay me"
with no pay-back details saved; "cancel the payment to jay" with nothing booked. "add a payee" / "save Jay's bank details" now say how a
person is saved (the first time they are paid) instead of opening a savings goal; "delete jay from payees" reaches the remove-payee step
(it asks YES first).

## Tests changed on purpose

- `test/hardenA5.spec.ts`: "can u pay jay the 20 for the pizza please" is now the send itself (same reply as "send £20 to Jay for the
  pizza"), not 'To pay Jay, say "send £20 to Jay"'.
- `test/fixtures/spendTable160.ts`: "forked out £80 for car repairs" is logged (was a "Did you mean" menu).
