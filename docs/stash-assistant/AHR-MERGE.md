# Merge rounds M1 + M2: the conversation and polish fix branches together (Stash Assistant)

Branch `feat/ahr-merge`. It starts from 065135cb: integration 56f884e8, plus conversation fix5 a07ea978, plus polish fix5 d0d6d636. M1 was cut off and never committed anything. Its uncommitted draft was saved on `backup/ahr-merge-m1-wip`. M2 checked that draft, fixed it, finished the brief and pushed each item as its own commit:

| Commit | Item |
|---|---|
| ac9e3600 | Part A (the 36 failures), XR4-3 rule, XR4-4, XR4-5 first half |
| 1a8ab5ee | XR4-8 |
| bfae0dc4 | XR4-5 second half, XR4-6 |
| 3b99c11b | XR4-3 tables, XR4-4 tests |
| 709be4ab | Part C sweep 1 and its fixes |
| 47e8383e | sweep 1 payee row, sweep 3 |
| 5c70287b | XR4-9 |
| 410f01d7 | XR4-10 |
| 52ebd65a | polish fix5 left-overs |

Everything is rules-only (no live model). There are no changes to `package*.json`. `src/engine/refunds.ts`, the shop-question code in `askAnswers.ts` and `src/copy/ask.ts` were not touched.

## The draft (M1 WIP), checked

The draft typechecked. Run on the four failing spec files, it brought the 36 failures down to 20. What it claimed, and what was true:

- **`flowSaidAgain` (router.ts:1075, `says` at :1090): right.** It now counts a message that ends with the read-back after a blank line. This fixed the 20 take-back cases.
- **"no pizza" via `lastAsked` (router.ts:1405, setupAnswer.ts:82): right.** The second half of the earlier hand merge (`bareLead`) is not needed.
- **`freshMessage` (sendMoneyTurn.ts:517): right** for "yh go on" and "aye go on then".
- **XR4-3, XR4-4 and "jk" / "scratch that": right.**
- **"yes but make it £40" still saved at the old amount. The draft's comment claimed otherwise; the code never did it.** Two causes:
  1. "actually" became filler, so the rest after the yes ("make it £40") was not a take-back.
  2. `focusSpend` turned "yes but make it £40" into "make it £40" before routing, and the correction step then took that as a correction of an older spend.
- **H6 and the X4 sweep were not fixed by the draft.** See below.

## Part A: the 36 failing tests

1. **20 take-back cases ("yes no wait", "yeah no"…, split and goal).**
   - Cause: polish's `letGoUnderNewer` lets an unchanged flow go when the turn asked something, unless the exact question was sent again. The conversation branch's deliberate re-ask carries a prefix ("Okay, I haven't done anything yet.\n\n<read-back>"), so it did not count as the same question.
   - Fix: `flowSaidAgain` (router.ts:1090) also counts a message that ends with the question after a blank line.
2. **"yes actually make it £40" (split, goal, the six yes/no set-up questions).**
   - Fix: the XR4-5 amount-change rule. `AMOUNT_CHANGE` (router.ts:2479) and the "but £X" form in `takesBackYes`. `focusSpend` keeps a reply before "but make it £X" (`CHANGE_AFTER_BUT`, spendFocus.ts:55). The correction step skips a yes/no item's amount change (`yesBack`, router.ts:1556). Step 1-alone sends it to `takeBackTurn` (`takenBack`, router.ts:1382).
3. **H6, 11 tests ("yes and £12 lunch"… with the pay-back question last, and "a plain yes is unchanged").**
   - Cause: the order was already right. Polish fix5 (rig D row 35) deliberately puts the split message's parts on their own lines.
   - **Test expectations changed:** `conversationPushFix4.spec.ts` lines 375 and 403 now allow line breaks (`[\s\S]*`, `\s+`) between the parts. The order asserted is unchanged.
4. **X4 sweep ("nah leave it" at a "What is it?" question).**
   - Cause: polish fix5 (H4/M3) lets a set-up question go first time on a way-out word. The conversation sweep expected the question to be asked again.
   - Decision: principle 3 wins ("leave it" is a way-out word).
   - **Test expectation changed:** `conversationSweepX4.spec.ts`. That cell now expects the question skipped, with its one "leave that out" line.
5. **p2p_in / p2p_out "no pizza": fixed by the draft's `lastAsked`.** The question is asked again in simpler words, last.
6. **H-4 "yh go on" / "aye go on then" at the send read-back: fixed by the draft.** They get the one-time plain-YES ask; YES then sends exactly once.

## Part B: review findings

- **XR4-3.**
  - Rule: fillers and politeness are read past (`TAKE_BACK_FILLER`, router.ts:2476). Harmless phrases are dropped first (`HARMLESS`, :2475). A take-back needs a real negative or stop (`TAKE_BACK_WORD`, :2477).
  - At an open split, goal, undo or bank-duplicate read-back, a plain yes with filler is now read as "yes" (`plainYesWithFiller`, :2487, used at :1286). Before, "yes actually" got "I didn't catch that" there; set-up questions already accepted it.
  - Two fixes found by the tables: "thanks a lot" matched as "thanks" and left "a lot" behind; "joking" was missing from the take-back words.
  - Clear cancels now include "nvm" and "changed my mind". "stop" stays a take-back (asked again) because the conversation sweep has it so and a bare STOP is its own word.
  - Tables in `ahrMergeM2Tables.spec.ts`: 60 plain yeses with filler and 60 take-backs, each across split, goal, undo and the six yes/no set-up kinds.
- **XR4-4.** `flowReply` (router.ts:2595) is the draft's.
  - "yes cancel", "yes and cancel", "ok cancel" and "yeah cancel it" get "OK, I haven't split it. Nothing's saved."
  - At a goal read-back, the goal's own drop line.
- **XR4-5.**
  - "yes lol jk" and "yes, scratch that" are taken back.
  - At a split or goal read-back, these are taken back: "yes but make it £40", "yes £40 instead", "yes but £40", "yes it was £40" and "yes £40" (`yesWithOtherAmount`, :2536, flows only). Nothing is saved; the reply is "Okay, I haven't done anything yet. To change the amount, say no, then send it again with the new amount." followed by the read-back.
  - At a set-up question, "yes it's £12.99 now" stays its yes.
- **XR4-6.**
  - A reply word is never a label (`NEVER_LABEL`, plus the echo check at router.ts:5118): "£5 on yes coffee" is coffee.
  - When only reply words surround the amount ("£40 on no", "£40 on no make", "£5 on ok"), nothing is logged and the bare-amount menu asks (`REPLY_AROUND`, rules.ts:181).
  - "no it was £40" / "nah make it £15" / "yes but make it £40" with nothing open are amount corrections (`replyLead`, rules.ts:2008). The polish rule applies: the last spend, if logged today and the last thing done; otherwise it asks ("Do you mean the £12 on lunch?") or says "nothing to change".
  - At a split or goal read-back, `noWithNewAmount` (:2524) lets the flow go with its line plus "If the amount was different, send it again with the right amount."
  - At a set-up question, nothing is applied and the question is asked again.
- **XR4-8.**
  - "yes?" is a question, never consent.
  - Send money (sendMoneyTurn.ts:656): the one plain-YES ask, no approval link. A second "yes?" ends it with nothing sent.
  - Split, goal, owe and undo read-backs, and yes/no set-up questions: asked again once, with "Just say yes or no when you're ready." (router.ts:2571).
  - A "What is it?" question: asked again without that line.
  - Forget everything: nothing forgotten.
  - Own pay-link or details read-back (payeeTurn.ts:673): not saved; read back again.
- **XR4-9.**
  - Decision: the offer keeps moving whole pounds. When the head says the left to the penny, the offer names that same figure: "Move £49 of the £49.84 you didn't spend into Holiday?" (`leftExact`, copy/messages.ts:215).
  - Golden `week-priya.md`: that one line changed.
  - A guard checks all four week goldens.
  - The morning reminder's "£49 to spend today" is a different message and was left as is.
- **XR4-10.** A named day this year that is still to come within 14 days is never last year's (`soon`, askAnswers.ts:197).
  - "The week before christmas" between 11 and 24 Dec: the part already past ("so far", e.g. 18 to 20 Dec), or the honest line when none of it has started.
  - "On christmas" still to come: the honest line.
  - Further off: last year's, as before, with its year said.
- **Polish fix5 left-overs.**
  - "it should have been £15 but they charged £18": "Did you mean… 1 Log £18 you spent", never £33, nothing logged unasked (spendFocus.ts:15, :48). The polish fix3 sweep expects nothing logged, so the charged amount is asked about rather than logged.
  - A split read-back let go by a message of its own now gets its one let-go line after that message's reply (`splitLetGo`, router.ts:4085, :666).
  - **Test expectation changed:** `photoWait.spec.ts` "another text during the hold" now expects 3 messages, the let-go line last (order unchanged).

## Part C: interplay sweeps

1. **Sweep 1** (`ahrMergeM2Sweep.spec.ts`): 20 open-question kinds × 15 kinds of text = **300 cells**.
   - **Open-question kinds:** split, goal, goal date, undo, forget everything, owe, "did you mean" menu, bank-duplicate, payee details, send-money read-back, the six yes/no set-up kinds, and two "What is it?" kinds (p2p_in, and p2p_out as the bill question).
   - **Each cell checks:** what changed (once or not at all, by the principles); a spend in the text logged once; "no £30" never logged; a correction never logs a new spend; a question in the text answered; a reply always; no message sent twice; the open item's question, when said, said last; a flow kept open is asked again.
   - **12 wrong cells before the fixes in 709be4ab:**
     - Split, owe and menu × "no wait it was £15": "nothing to change", with the item left open silently. (3)
     - Goal date × "yes and £6 on coffee": the coffee was lost. (1)
     - Forget everything × yes+filler, yes+question, yes+spend: the yes got no reply. (3)
     - Bank-duplicate × "yes sorry for the late reply": "I didn't catch that". (1)
     - Send read-back × "yes and £6 on coffee", "yes and how much…", "no, how much…": the rest was lost; × "yes sorry for the late reply": cancelled instead of the plain-YES ask. (4)
   - **Decision:** forget everything stays an exact-yes question (run 8 task 122, `run8Memory.spec.ts`, like send money's YES). A yes with filler, or a yes with more after it, gets "I haven't forgotten anything. To forget it all, say forget everything again and reply yes.", and the rest is then answered.
   - **Not counted wrong, by design:** a set-up question waits quietly under an unrelated spend or question (round 3, group 1) and is asked by the next reminder, not in the same reply.
2. **Sweep 2:** every consent sweep of the polish branch (`ahrPolishFix3Sweep`, `ahrPolishFix4Sweep`, the attack specs, `ahrPolishFix5*`) and every sweep of the conversation branch (`conversationSweepX4` and the `conversationPushFix*` sweeps) runs in the full suite.
   - All green.
   - Only the one `conversationSweepX4` cell in Part A item 4 changed.
3. **Sweep 3** (`ahrMergeM2Private.spec.ts`): private mode, 30 mixed texts, at a split, goal or owe read-back or with nothing open.
   - **0 locked topics in plain chat.**
   - The one cell first flagged was the honest line mentioning "when your next pay lands". It names no figure, so the leak pattern was tightened.

## Verification

- **Typecheck:** `npm run typecheck`: clean.
- **Full suite:** `npx vitest run --testTimeout=60000 --exclude 'test/zz-m1/**'` (unpiped, exit 0, at 52ebd65a's code): 347 files passed; 14,121 tests passed, 2 skipped, 0 failed. Baseline: 13,960 tests with 36 failing.
- **Package files:** `git diff 56f884e8 HEAD -- '*package*.json'`: empty.

## Found and not fixed

- **Sweep 1 gaps.** It checks that a flow kept open is asked again, but not that a flow let go says so. The split case was found by hand and fixed. Other flows let go by an unrelated text were not swept for silence. Goal and undo already say their line.
- **"£20 on make up" is labelled "make".** Pre-existing ("up" is filler).
- **"spent £5 on no" logs £5 with no label.** A spend verb with a reply word as the thing; left as an unlabelled spend.
- **Send read-back + "no wait it was £15":** "OK, nothing sent." and then "nothing to change". Honest, but two lines.
- **Payee "use my bank account?" offer (`use_bank`) and "yes?":** not treated as a yes. The text is read fresh and the offer is dropped (nothing saved). The offer is not asked again.
- **"yes but £40 on games" at an open yes/no set-up question:** the spend is logged and the question waits quietly (not asked again).
