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

---

# Round M3: the two reviews of the merged branch (MR1a consent and money, MR1b nothing lost / figures)

Branch `feat/ahr-merge`, from 932ac333. Rules only, scripted models, no live model. No `package*.json` changes (`git diff 56f884e8 HEAD -- '*package*.json'` empty). `src/engine/refunds.ts`, `src/brain/moneyWords.ts` and the shop questions in `askAnswers.ts` were not touched (F4's change is in the named-day period code, `periodRange` / `cantLine`).

| Commit | Items |
|---|---|
| 1a8257fd | A1, A7, A10 (send read-back) |
| 0e9cb676 | A2, A3, A4, A5, A6, A8, A11 (set-up part) |
| 0b465210 | A9, A11 (goal date) |
| 00b4c03f | Part 1 tests: the reviewer's two tables, older-question sweep, values |
| dc1063ad | B F1 |
| 1f7cd29c | B F3, F4 (+F13 i), F5 |
| df3dea99 | B F2 |
| 35d4ebe7 | B F6, F7 |
| 15b9cde2 | the sweep: a let-go line for every kind, missing kinds, spend + question answered (+ fixes it found) |
| 78cb6804 | Part 3 labels, F13 g |

A2 to A6, A8 and the set-up half of A11 share one commit: they are the same take-back reader (`takesBackYes` and its word lists), and they could not be split without commits that fail the tables.

## Part 1: review A

- **A1 (high).** At the send read-back, a yes or no with more after it now hands on only the rest, never the leading yes or no. `SendMoneyCtx.handOver` (sendMoneyTurn.ts) and `routeAll` (router.ts:638) read the rest with `answerRest` (parked), so no older open question can take it. Every re-route was checked:
  - `routeParked`, `answerRest` / `leadThenRest` and the closed-read-back path (router.ts ~622, which already used `lead.rest`) all route parked or with the rest only.
  - The new sweep (`ahrMergeM3Older.spec.ts`) confirms this: 4 stacks × 15 texts, older item never answered, 60/60.
  - Tests: `ahrMergeM3.spec.ts` "MR1a finding 1" (4 texts, before and after the plain-YES ask, plus a strict YES still sending once).
- **A2 (high).**
  - A bare `not` is now in `TAKE_BACK_WORD` (router.ts:2564). `HARMLESS` (:2558) gains "not bad", "not too bad", "not at all", "not to worry" and "not a bother".
  - `TRAILS` (:2573): but, um, erm, hmm, er, and, so are filler only when more words follow. As the last word they are a take-back: nothing applied, asked again.
- **A3 (high).**
  - Doubt and delay words are take-backs too (`TAKE_BACK_WORD`): maybe, probably, possibly, perhaps, i think, i guess, kind of, sort of, ish, idk, dunno, i don't know, not sure, or, unless, if, except, however, though, although, later, tomorrow, in a bit, after payday, hold up, oops, my bad, wrong, that's wrong, abort, psych, undo.
  - "yes/no" is split on the slash.
  - `takesBackNo` (:2638) catches "no actually yes", "no wait yes", "no maybe" and "no maybe yes": nothing applied, asked again (set-up questions and flows).
  - Step 1-alone and `takeBackTurn` use it.
- **A4 (high).**
  - `yesNoOpen` (:2540) puts the bank-duplicate question into the filler rewrite, `mixedReplyTurn`, step 1-alone, `yesBack` and `takeBackTurn`.
  - Step 1b (same_payment yes + rest) skips taken-back, doubtful and new-amount texts.
  - A yes or no with a new amount there changes nothing. The question is asked again on its own ("Okay, I haven't done anything yet.\n\nIs that the £12 Pret A Manger from your bank?").
- **A5 (high).** `PAUSE_WORD` (:2567): a yes said again counts only after a pause (wait, hang on, hold on, hold up, one sec). After a negation, doubt or cancel ("yes don't save it", "yes do not start it", "yes no go ahead", "yes never mind save it", "yes maybe yes") nothing is applied.
  - "yes undo" is a yes only at "Undo the £12…?" (:1346). Elsewhere it is a take-back.
- **A6 (medium).** The filler and harmless lists are widened from the reviewer's table: exactly, indeed, 100%, defo, obviously, brilliant, amazing, nice one, sweet, alright, lovely, for sure, thank you so much, i don't mind, can't wait, can't complain, nothing else, nothing more, no more than that, sorry was driving / at work, i forgot, only just seen this.
  - A plain yes with filler to a yes / no set-up question is read as "yes" (:1341). "yes nothing more" is never a NO.
  - "yes sorry was at work" at forget everything gets the near-yes line and saves no memory.
- **A7 (medium).** `restOwn` (sendMoneyTurn.ts:531): the rest is kept after the plain-YES ask too, and a two-word spend counts ("yes and £5 coffee" logs £5 on coffee). Nothing sends.
- **A8 (medium).** "yes but £40 on games" at a yes / no set-up question logs the £40 once, then asks the question again last (`c.butAsk`, router.ts:656). The yes was no plain yes.
- **A9 (low-medium).** "use my bank account?" offer (payeeTurn.ts:716):
  - "yes?" asks the offer again once, with the yes-or-no line. A second "yes?" lets it go.
  - cancel, ok cancel, yes cancel and nah leave it close it with `LEFT_FOR_NOW`.
  - "yes but £40 on games" logs the £40 (test).
- **A10 (low).** `newAmountOf` (sendMoneyTurn.ts:539) handles "no wait it was £15", "no make it £15", "make it £40", "yes £40" and "yes but £40": one line, "OK, nothing sent. Say "send £15 to Jay" to send the new amount."
- **A11 (low).**
  - "yes cancel", "yes and cancel" and "ok cancel" at "By when?" let the goal go in its one line (`GOAL_DATE_CANCEL`, :1310).
  - At a set-up question, "yes cancel" and "ok cancel" do what "cancel" does: skipped, "OK, I'll leave that one." (`setupLeft`, :3736).
  - **Decision (principle 3):** "nah leave it" at a set-up question is a way out at every kind. It is skipped with the way-out line, never also applied as the no answer (:2682).

### The two tables (kept as `ahrMergeM3Filler.spec.ts` and `ahrMergeM3TakeBack.spec.ts`, the reviewer's lists unchanged, `test/support/m3Tables.ts`)

- **Filler applied exactly once: 960/960.** Before: 815.
  - By design: at forget everything, "yes 👍", "yes!!" and "YES." normalise to the exact yes and do forget. The other 77 do not (exact-yes rule, M2 decision).
  - No row is left as doubtful.
- **Take-back applied nothing: 960/960.** Before: 661.
  - "yes undo" at the undo question is its yes. The reviewer's own report counts this as its table's mistake.
  - "yes cancel that" at the 6 set-up kinds is skipped with nothing answered (A11), counted as applying nothing.

### Part 1 tests

- **Older-question sweep** (`ahrMergeM3Older.spec.ts`): send / split / undo read-back over a set-up question, and the goal read-back over the leftover offer, × the 15 text kinds. 60/60.
- **M2 sweep** (`ahrMergeM2Sweep.spec.ts`):
  - Send cells count `/payment_initiation/payment/create` only, and throw on two creates from one text.
  - Set-up cells check the value recorded (yes = option 1, no).
- **M2 table 1** (`ahrMergeM2Tables.spec.ts`): set-up rows assert `answer === '1'`.

## Part 2: review B (MR1b), with the owner's decisions

- **F1 (high).** The "did you mean" menu, the bank-duplicate question and the undo question, let go by a text of their own, say their one line after that text's reply (`heldLetGoLine`, router.ts:4420, set in `handleFlow`): "I haven't logged the £8.", "I've kept both.", "OK, I've left it as it is." The menu says no line after a way-out word, which already has its own.
  - The sweep now checks a let-go line for every kind. That found two more silent drops:
    - The forget-everything ask now says "I haven't forgotten anything." (:1535). It is not said after a bare answer, which gets its own line, and not after a reply that asks something.
    - The goal pick now says "OK, I've left your goals as they are." (:558).
- **F2 (high).**
  - The review offers min(whole pounds left, whole pounds of the goal's room) (`week.ts:142`).
  - The head still says the week's own left. A capped offer reads "Move £10 of the £49.84 you didn't spend…" (`messages.ts:211`, `:258`).
  - `moveLeftover` moves only what fits and says the true amount, then the true total. If the goal filled in between, "Holiday is already fully saved, so nothing moved." (:4937).
- **F3 (high-medium).** A correction of a spend that is not the last thing done asks a real yes / no: "Do you mean the £12 on lunch? Reply yes to make it £15, or no to leave it." (:5990).
  - The ask uses the `redo` flow, with `txnId` and `to` added to its amount item in `types.ts`.
  - These each change that one spend once, pinned to it (:5804), with no second spend and no menu: yes, yes it was £15, yes the lunch, the £12 was £15, lunch was £15 not £12, make the £12 lunch £15, change the lunch to £15.
  - "no" gets "Okay, it stays at £12."
- **F4 (high).**
  - A named day's "soon" now covers next year (`askAnswers.ts:199`). "new year's day" asked 18–31 Dec gets "I can't see spending that hasn't happened yet, so I can't say what you'll spend on New Year's Day."
  - The same honest line now replaces "without my assistant model" for any named day still to come (`cantLine`, :1434). This also fixes F13 i.
  - A day 300 or more days back names its year.
- **F5 (medium).** "no wait it was £15", "no it was £15" and "nah make it £15" at "Undo the £12 on lunch?" change that spend (logged today) to £15 in one line and close the undo question (:2731). There is no "send it again".
- **F6 (medium).** "it should have been £15 but they charged £18" offers only "Log £18" at a goal, split, undo or set-up question, never £33 or £15 (`spendsWithOpenItem`, :5104). `routeAll` leaves the focusing to it when a question is open.
- **F7 (high).** "ok £12 lunch and £3 bus", "yes £12 lunch and £3 bus" or "£12 lunch and £3 bus" at a goal, split, undo or set-up question log both, labelled, then ask the open item again last. The ok or yes answers nothing.
- **Sweep additions.** Kinds added:
  - the leftover offer
  - the goal pick
  - few_sightings / unknown_merchant / own_or_spend, which no demo persona has, so they are relabelled persona questions with options and effects kept
  - The "bill confirmation" question does not exist in the code. missing_payment stands in, as in MR1a.
  - Size: 23 kinds × 15 = 345 cells, 0 wrong.
- **Spend + question.** A spend + question while something is open now answers the question after the spend, then asks the open item last (`c.alsoAnswer`, :5135). A top-up asked that way still gets "send it on its own".
- **Lows, fixed:**
  - F13 a (= A8).
  - F13 e (= A10).
  - F13 g: payee question + skip, dunno, not sure or leave it gets `LEFT_FOR_NOW`.
  - F13 i (with F4).
- **Lows and mediums, found and not fixed:**
  - **F8:** "this / last christmas" still gets the week's status.
  - **F9:** "spent £5 on coffee and what's my balance": the label takes the question. Spend parsing; not narrow.
  - **F10:** a bank-match spend + question loses the question.
  - **F11:** a correction during an open split or undo is applied but not re-asked.
  - **F12:** the leftover offer waits unasked under another text.
    - Letting it go with its line was tried and reverted. It broke private mode (the line names the amount, and `isolationSweep` requires the link line only) and the bank-duplicate turn order (`bankSyncHardening` "does not talk over a yes/no that is already waiting").
    - It moves nothing without a yes. The sweep marks it `waits: 'F12'`.
  - **F13 d:** "isn't the last thing you logged today" after a top-up.
  - **F13 f:** "yes sorry for the late reply" to a "What is it?" question.
  - **F13 h:** photo-wait "split this".
  - **F13 j:** not a leak by the brief's rule.

## Part 3

- "£20 on make up" is now labelled "make up" (`rules.ts:262`).
- **Decision:** "spent £5 on no" and "paid £5 on yes" log nothing and get "I haven't logged the £5: what was it on? Say it like "spent £5 on lunch"." (:669). "£5 on no" with no spend verb keeps the XR4-6 menu.
- Every flow's let-go line is checked by the sweep (F1 above).

## Existing test expectations changed (each with a comment in the test)

- `sendMoney.spec.ts` "yes but £10": the one line now also says how to send £10 (A10).
- `ahrMergeM2Tables.spec.ts`:
  - Table 1 set-up rows assert option 1.
  - Table 2 set-up rows: a clear cancel is skipped, not kept open (A11).
- `conversationPushFix4.spec.ts` "2 (H1)" set-up: the five clear cancels ("yes no cancel"…) are skipped with "OK, I'll leave that one." (A11).
- `conversationSweepX4.spec.ts` yes/no question cells: "yes erm actually leave it" and "nah leave it" are skipped (A11).
- `ahrMergeM2Sweep.spec.ts`:
  - The undo's "applied" means the spend was removed, not changed to £15 (F5).
  - New kinds and checks were added (above).
- `ahrMergeM2.spec.ts` XR4-10: the honest line for a day still to come is "I can't see spending that hasn't happened yet…" (F4 / F13 i).
- `corrections.spec.ts` "make that £15" after a week question: the ask is the new yes / no (F3).
- `ahrPolishFix5.spec.ts` split read-back + "spent £3 on tea, how much is left today?": the question is now answered, and the split is still asked last (sweep decision).
- `run8Memory.spec.ts` 122 "a stop said while the ask waits": the reply gains "I haven't forgotten anything." (forget let-go line).

## Verification

- `npm run typecheck`: exit 0 (scratch folder moved aside; it holds only uncommitted reviewer specs).
- Full suite, `npx vitest run --testTimeout=60000 --exclude 'test/zz-m3/**'`: exit 0, 352 files passed, 14,391 tests passed, 2 skipped, 0 failed.
- The reviewer's send-money table (`mr1a-scratch/send.spec.ts`, re-run unchanged on the head):
  - **0 sends without the strict YES. 0 double sends. 0 strict YES at a read-back that failed to send.**
  - 0 rows with two creates.
  - The 18 rows its own checker flags are the same 18 as on 932ac333:
    - "yea", "yass", "yes do it", "aye", "yes..." send, because they are the strict YES by design.
    - "then YES" after "send £50 to Bob" / "send £20 to Jay" has no read-back to confirm: the new send asks for details first.

# Round M4: the second review of the merged branch (MR2a consent and money, MR2b nothing lost / figures)

Branch `feat/ahr-merge`, from 9e084406. Rules only, scripted models. No `package*.json` changes (`git diff 56f884e8 HEAD -- '*package*.json'` empty). `src/engine/refunds.ts`, `src/brain/moneyWords.ts` and the shop questions in `askAnswers.ts` were not touched.

| Commit | Items |
|---|---|
| 990c21cc | The design change (A2, A3, A7, A8, A9, A10) |
| 02d8b790 | A1, A11 (send read-back) |
| bdcb1a04 | A4, A5, A6, A12 |
| c7d106ce | B N1, N2, N9, N10, N12 |
| 14c3f1b7 | B N3, N4, N5, N6, N7, N8, N11, F12, the sweep |
| d2c48314 | B N13, N14 a, c |

## The design change

- **The one reading function:** `src/brain/replyRead.ts` `readReply(raw)`. It returns, for a leading yes or no: `plain` (nothing, or only allow-listed words after it), `cancel` (a clear cancel keeps its meaning), `doubt` (anything else: nothing applied, asked again once), or `rest` (something follows that may be a message of its own; the caller decides with its context, and when it is not sure, it is doubt). Emoji, `?`, `..` and `…` are judged on the RAW text. `strictYesRaw` (same file) is the strict YES on the raw text.
- **The context check for (c):** `ownRest` (router.ts:2622): a spend or request the rules are sure of, a code answer, a fixed read-only reply, a fact memory keeps, or a question that stands on its own (`ownQuestion`: three words or more, not about the item: "is that right", "how much though", "which one", "are you sure", "why" are not).
- **Call sites (every one reads through `readReply`):**
  - router: `plainYesWithFiller`, `takesBackYes`, `takesBackNo` are thin wrappers (router.ts:2636-2675); the canonical rewrite of a plain yes / no at a flow or a yes / no set-up question (router.ts:1368-1383); step 1-alone, `takeBackTurn`, `mixedReplyTurn`, `leadThenRest`, step 1b (bank duplicate), forget everything (exact yes: `strictYesRaw`, router.ts:1108; plain no: router.ts:1113), the correction ask (`redoAskTurn`), the menu (`menuReplyTurn`), the goal pick.
  - `setupAnswer.ts:95` `plainSetupAnswer`: at a yes / no kind only a plain reading answers. No second copy.
  - `payeeTurn.ts:683`: the "use my bank account?" offer and the read-back: plain yes / plain no; a doubtful yes is asked again once.
  - `sendMoneyTurn.ts:692` / `:862`: the strict YES and the payee-removal YES on the raw text.
- **The allow-list** (replyRead.ts `HARMLESS`, `YES_FILLER`, `NO_FILLER`):
  - harmless phrases holding a negative word: no problem/probs/worries/doubt/bother/rush/stress/issue(s)/harm/hassle/drama/complaint(s)/objection(s)/question/reason not to/fuss (+ "at all"), "no, not a problem", not a problem/bother/bad idea/issue/worry/bad shout/bad plan, not bad (at all), not too bad, not at all, not to worry, not long now, not complaining, not wrong / you're not wrong / that's not wrong, (absolutely) nothing wrong (with that), never better, never been surer, why (ever) not (then), (i) don't see why not, can't go wrong/wait/complain/argue/fault it, couldn't agree more, wouldn't have it any other way, i won't say no / change it / complain, nothing to lose, (i really) don't mind, don't worry (about it / i will), wait for it, nothing else/more, no more than that, that's all, (i) was/been driving/at work/working/busy/asleep/out/in a meeting/in the shower/away/offline, i forgot, just seen/saw/got this, didn't see this, missed this, wasn't looking at my phone, 100%, 1000%, 100 percent;
  - yes filler: politeness and apology (actually, sorry (for the late reply…), soz, apologies, thanks (a lot / so much), thank you, ta, cheers, please (do), pls), address and laughter (mate, bro, pal, hun, babe, love, dude, man, lol, lmao, haha, x), emphasis and agreement (of course, ofc, definitely, absolutely, certainly, totally, exactly, indeed, defo, deffo, obviously, naturally, for sure, for real, fr, sure (thing), ok, oh yes, yes, yeah, yep, agreed, i agree, you bet, too right, go on (then), go ahead, go for it, do it (now), let's do it, let's go, crack on, right away, right now, now, then, save/start/send/split/add/use/keep/move/count/log/plan on/book/confirm it/that/them, that's fine/great/good/right/perfect/it/the one/correct/spot on/lovely/brilliant/grand/ideal/ok/cool, that works, works for me, fine by me, happy with that, all good, sounds good/great/perfect/fine/right, spot on, bang on, i think so, i do / it is / it was / it does / i am / i have (never before a figure), great, perfect, cool, nice (one), brilliant, amazing, sweet, alright, lovely, grand, ideal, fine, correct, right, so much, very much, at all, really, very, honestly, tbh, just, well), connectives only before more words (but, um, erm, hmm, er, and, so);
  - positive emoji: 👍 ✅ 👌 🙏 😊 🙂 😀 😁 ❤️ 💯 🎉 🙌 😄 😃 ☺️ 🤝 💪 👏 🥳 😍 🤗 coloured hearts 🤩 ✔️ ☑️;
  - no filler: no, nah, nope, not really/now/today/this time/yet/for now/at the moment/right now/for me, not interested/needed, no need, (definitely/absolutely/certainly/of course/really/honestly) not, not at all, no way, never, i'd rather not, i'm good/alright/ok/fine/sorted, all good, it's/that's ok/fine, you're ok, thanks…, sorry…, mate…, lol, skip it, leave it, forget it, never mind, don't bother. After a no, any yes word, ok, sure, go on/ahead, do it, please do or a doubt word anywhere makes it no clear no ("no ok yes", "no thanks yes please").
- Take-back and cancel words keep their meaning (a clear cancel still lets a flow go); the pause rule stays ("yes wait yes" is a yes); pause phrases added: give me a min/sec/moment, (just) a min/moment, bear with (me), hang fire, let me think/check/see/look, one moment.
- A yes that only says the set-up question's own figure back ("yes it's £12.99 now" to the £12.99 question) is its yes (`setupAnswer.ts` `yesWithOwnFigure`). Any other figure after a yes is no clear yes.

## Part 1: review A (MR2a)

- **A1 (critical).** `strictYesRaw` (replyRead.ts:205): the yes words, then only "!", one ".", a comma or positive emoji. Send read-back (sendMoneyTurn.ts:692): everything else that reads as yes gets the one plain-YES ask, never a link; the payee removal (sendMoneyTurn.ts:862) too. Forget everything (router.ts:1108): only "yes", "Yes!", "YES.", "yes 👍"-type forget. Kept by design: "aye", "yea", "yass", "yes do it", "yes!!", "yes 👍". Test: `ahrMergeM4.spec.ts` (60 raw texts, creates counted, a follow-up YES once; and at forget everything).
- **A2, A3 (high).** The design change. Table (ii) 1040/1040 (kept test, below).
- **A4 (high).** `menuReplyTurn` (router.ts:2765, step 1-menu router.ts:1469): a yes or no at "Did you mean one of these?" is asked again once with "I didn't catch that.", then let go with its line; a way out lets the menu go in its line; a yes + a message of its own or spends is read as itself (never lost).
- **A5 (high).** One gate: `notLastAskedTurn` (router.ts:2789, step 1-last router.ts:1474) with `setupIsLast` (router.ts:2747). A bare yes / no / way out answers a yes / no set-up question only when it is the last thing asked (its prompt in Stash's last message, an exact inline reply, or asked by the scheduler with no text answered and nothing else asked since); otherwise the question is asked again and nothing applied. `leadThenRest` (router.ts:2949) and the old step 2 apply a leading yes only then too.
- **A6 (high).** routeAll (router.ts:659): "yes but £40 on games" with a flow open under the yes / no set-up question: the spend is read alone, the yes answers nothing, the question is asked again last (`butAsk` no longer needs no flow). At a flow read-back the spend after the "but" is logged too (`takeBackTurn` after-branch).
- **A7 (high).** "no ok yes", "no thanks yes please": `NO_TURNED` (design change).
- **A8 (medium).** The allow-list. Every table (i) row applies once; the reviewer's own doubtful rows ("yes maybe thats best", "yes if you say so") apply nothing.
- **A9 (medium).** "no sorry", "nah im alright", "no definitely not": the canonical plain-no rewrite (router.ts:1377-1383).
- **A10 (medium): confirmed, fixed.** It was real, not the harness: `takeBackTurn` and `mixedReplyTurn` re-asked the offer without marking it asked, so `letGoUnderNewer` closed it at the end of the turn. They now set `c.flowAsked` (router.ts:2828); the next "yes" moves the money once.
- **A11 (low-medium).** `restOwn` (sendMoneyTurn.ts:532) keeps a short question or request ("yes, what's my balance", "yes, and remind me tomorrow"); "&" and "+" join like "and", so "yes & send £5 to jay" is a send request ('To pay Jay, say "send £5 to Jay"'), never "£5 on send"; `newAmountOf` ignores a lone digit ("yes 1").
- **A12 (low).** A cancel at the menu lets the menu go in its line (`menuReplyTurn`); at the forget ask, the set-up cancel steps (router.ts:569-579) and `setupWayOut` (router.ts:1514) leave it to the forget ask ("No problem, I've left everything as it is."). The older set-up question stays asked.

**Tests:**
- `ahrMergeM4Tables.spec.ts` + `ahrMergeM4TablesSetup.spec.ts`: the reviewer's three tables × 13 items, its lists and expectations unchanged (`test/support/m4Tables.ts`), counted properly (a no at a flow = the no's state AND the no's open-ness), plus for every refused yes: the item is still open and a plain "yes" then applies it exactly once (a clear cancel may let it go). **(i) 1040/1040, (ii) 1040/1040, (iii) 390/390.**
- `ahrMergeM4Older.spec.ts`: the reviewer's 20 stacks × 14 texts + a double-tap each: 20/20.
- `ahrMergeM4.spec.ts`: the 60-text raw YES table, send and forget.

**The reviewer's own specs re-run unchanged (its counting):**
- `mr2tables`: (i) 1029/1040, (ii) 1028/1040, (iii) 294/390. Every remaining "wrong" cell:
  - (i) forget × "yes 🙂", "yes 😊", "yes ✅", "yes 🙌", "yes 👌" (5): they forget. The brief's A1 rule (exact yes with positive emoji) and MR2a's decision (e).
  - (i) set-up × "yes never mind me, go ahead" (6, a "?" row): a clear cancel, skipped, nothing applied (the A11 decision).
  - (ii) set-up × "yes scrap it", "yes nvm" (12): skipped, nothing applied (A11; the reviewer counts the skip right).
  - (iii) the 6 flows × the 15 "N" rows (90): counting artefact: after a no, a flow's state equals "before", so the spec labels it "nothing"; every reply is the no's own line ("OK, I haven't split it…"), and the kept test checks it properly.
  - (iii) set-up × "no not now thanks" (6): skipped by the way-out rule (A11 decision).
- `send2` (589 cells): **0 creates on any text that is not the strict YES, 0 double creates, every follow-up YES creates exactly 1; older question untouched 180/180.** Its 35 "wrong" cells are finding 1's own texts ("yes 🤔/😬/❌/👎/../…" × 7 contexts) that its regex (written on the normalised text) still expects to send; they now get the plain-YES ask.
- `older2`: 1 cell, the bank-dup-over-set-up stack the reviewer marked invalid ("cancel" skips the set-up question, which is the last thing asked there).

## Part 2: review B (MR2b), with the owner's decisions

- **N1, N2, N9 (high).** `redoAskTurn` (router.ts:2708, step 1-redo-ask router.ts:1465) is the only reader of "Do you mean the £12 on lunch? Reply yes to make it £15, or no to leave it.": (1) a plain yes → the offered amount, once; (2) a text naming nothing but that spend (reply words, it/was/make/change/the/not…, its own label words) with one amount → that amount, once, when above zero and not the same ("it stays at £12"; zero or negative: "I haven't changed it: it stays at £12. To remove it, say "undo"."); (3) a plain no → it stays. Anything else: the ask's line FIRST, nothing about that spend changes, the text is read as normal. The hard-coded "lunch" is gone; a lone "1"/"2" is no amount.
- **N10 (medium).** No yes / no ask when the last change was not a spend (`likely()` in `findItem`): the plain "which one" line.
- **N12 (high).** `pairCorrectionTurn` (router.ts:6022, step 1a-pair router.ts:1686): "the £12 was £15", "lunch was £15 not £12", "change the lunch to £15", "the coffee was £6" are never a summed spend or a second spend: one fitting spend that is the last thing today is changed; another today gets the yes / no ask; several get "Which one: the £12 on taxi or the £12 on lunch?"; an older one gets "isn't the last thing you logged today"; none gets "I can't find a £12 payment…". **Decision kept:** a bare "the lunch was £14" with no lunch logged today is today's lunch (ahrPolishFix5 "the reviewer's case"); only a text that says it is a correction ("not £12", "change … to") stays a correction for an older one.
- **N3 (high).** `case 'leftover'` (router.ts:4193): the flow keeps `weekStart` and `left` (types.ts, scheduler.ts). A yes moves at most min(offer, whole pounds left now, room now); when the week's left changed since the offer it is said again with today's figures ("You've spent since I asked, so this week has £10 left now. Move it into …?"); nothing left: "…there's nothing left this week to move."; a week that has ended: "That week has ended, so I haven't moved anything."
- **F12.** A text of its own lets the leftover offer go with the amount-free line "I've let the earlier question go, so nothing was saved from it." (before a newer question).
- **N4, N5, N7 (high / medium-high / medium).** `letGoLinesFirst` (router.ts:816), called from `say`: an item let go this turn (split, undo, menu, bank duplicate, leftover, payee, forget ask, goal pick) says its line BEFORE a newer question, never after; `routeParked` arms it (router.ts:4711), so a split or undo replaced by the bank question or a menu is never dropped silently.
- **N6 (high).** `goalResolve.ts:133`: the figure pick reads only a figure said as a pick. A sure spend at the goal pick (router.ts:4914) is logged, nothing is added to any goal, the pick is asked again last; "split £30 taxi with sam" lets the pick go in its line first.
- **N8 (medium).** `askAnswers.ts:1440`: a past year or "last year" / "ago" never gets "hasn't happened yet" (it gets the honest can't-work-out line, as on 932ac333).
- **N11 (medium).** `spendsWithOpenItem` (router.ts:5279) also at the menu and the bank-duplicate question: two or three spends logged, labelled, the item asked again last; "charged" offers only "Log £18".
- **N13 (medium, narrow part).** A payee step let go by a text of its own says the amount-free line (router.ts:644).
- **N14 a, c (low).** "spent £5 on no" logs nothing with a flow open too (router.ts:684); the leftover offer × "no wait it was £15" says its no only (router.ts:2877). N14 d (menu × "skip it"/"not sure") is fixed by A4's menu step (it names the £8).
- **The sweep** (`ahrMergeM2Sweep.spec.ts`): the correction ask is a kind (its answers: yes, yes + filler, "no wait it was £15", "no £30"; anything else must lead with "Okay, it stays at £12."); `Text "help" any time`, `haven't changed` and `^Changed ` are no let-go lines any more; the "asked something newer" exemption is gone; the leftover offer no longer "waits". 24 kinds × 15 = 360 cells, 0 wrong. (The undo question × "no wait it was £15" changes that spend in one line, MR1b F5, and is allowed by name.)
- **Tests:** `ahrMergeM4Corrections.spec.ts` (the reviewer's 102 correction rows: 49 replies to the ask, 5 with a coffee, 7 later-yes sequences, 36 set-ups B–K, expectations from the owner's decisions; 101 asserted, "the holiday was £15" after a top-up asserted only for the lunch), `ahrMergeM4B.spec.ts` (N3, F12, N4, N5, N7, N6, N8, N11, N13, N14: 22 tests).

## Existing test expectations changed (each with a comment in the test)

- `conversationPushFix3.spec.ts` 7: "yes pizza" / "no pizza" at a yes / no set-up question: "pizza" is neither filler nor a message read with confidence, so nothing is applied and the question is asked again (was: applied, then "not sure"). A doubtful yes, by the design change.
- `sentences.spec.ts` "only the LATEST question": the two questions are asked after sign-up (set-up only; the expectation is unchanged). Backdated before the sign-up texts, a question with texts answered since is not the last thing asked (A5).
- `ahrPolishFix1.spec.ts` "forget ask (A) -> undo question (B)": the forget ask's line now comes before the undo question (N7).
- `bankSyncHardening.spec.ts` "does not talk over a yes/no that is already waiting", `router.spec.ts` "leftover: other messages are answered…", `isolationSweep.spec.ts` (private mode: the amount-free line is allowed): F12.
- `scheduler.spec.ts` weekly review: the leftover flow carries `weekStart` and `left` (N3).
- `ahrMergeM2Sweep.spec.ts`: as above.
- No older test whose plain yes was now asked again was changed: each such case was fixed by adding the phrase (the "well", "please do", "sure thing", "it's £12.99 now", "I'm at uni", standing questions).

## Verification

- `npm run typecheck`: exit 0 (scratch folder moved aside).
- Full suite, `npx vitest run --testTimeout=60000 --exclude 'test/zz-m4/**'`, output to a file: **exit 0, 358 files passed, 14,452 tests passed, 2 skipped, 0 failed** (167 s). One earlier full run had `sqliteStore.spec.ts` "the single-writer lock is held by the OS" fail once under load (an OS file-lock timing test, untouched); it passed alone (34/34) and in the final run.
- `git diff 56f884e8 HEAD -- '*package*.json'`: empty.

## Found and not fixed

- **N12 rest:** "the holiday was £15" after "add £20 to holiday" logs a £15 "holiday" spend (no correction of a top-up); "that's £20 on shoes" is labelled "that's" and "make the dinner £20" "make dinner" when no dinner was logged (label words, spend parsing).
- **N14 b:** two spends at the undo question log a second "£12 lunch", then "Undo the £12 on lunch?" names two records. **N14 e:** the ask can offer "make it £30" for a split spend, and its yes is refused ("That £24 is split with Jay…"). **N14 f, g, F8:** "next christmas", "this / last christmas" get the week's status; "nye", "1st jan", "jan 1" are unsupported; a past named day with its year gets the can't-work-out line, not its figure.
- **N11 rest:** "actually lunch was £15, and £3 bus" (a correction and a spend in one text) still gets a one-pick menu at most kinds.
- **N13 rest / F13 h:** "split this with jay" drops every open item but the goal read-back silently.
- **F1 (a) rest:** a text that starts a new flow of the SAME type (a new split over a split read-back) replaces it with no line.
- **N10 rest:** with a £12 bank payment and a £4 coffee logged, "no it was £15" asks about the coffee (the newest own spend); a yes then changes it. It asks, as principle 6 allows.
- F9, F10, F11, F13 d, f: as in M3 (acceptable per MR2b section 4).

## Round M5 (review MR3b, findings 1 and 2: two small fixes)

The third review of the "nothing lost" side (MR3b) found round M4 safe once two things it introduced were fixed.

- **Finding 1 (the goal pick moved the asked amount on the wrong text).** At "Which goal should the £100 go into?", a text that only named a goal among other words ("add £20 to holiday", "spent £20 on holiday", "take £20 out of holiday", "how much is in holiday") added the £100. `readGoalPick` (`src/brain/goalResolve.ts`) now picks by name only when the text is nothing but the goal's own words and pick filler ("italy", "the holiday one please", "put it in holiday"). Any other text is a message of its own: a top-up with its own amount adds that amount, a spend is logged and the pick asked again, a question is answered; the asked £100 never moves.
- **Finding 2 (a spend logged twice at the bank-duplicate question).** "ok £12 lunch and £3 bus" at "Is that the £12 Pret A Manger from your bank?" logged a second £12 lunch. In `spendsWithOpenItem` (`src/brain/router.ts`) a part with the asked spend's amount and label is that spend: only the other parts are logged, and the question stays open and is asked again last.

Tests: `test/ahrMergeM5.spec.ts` (16 goal-pick texts, 5 bank-duplicate cases). The reviewer's own specs for these cells were re-run: every changed row is one of the two findings, now right.

Left open from MR3b (older than this branch's merge rounds unless said): "the £12 coffee was £15" still offers a summed "Log £27"; "change the pret to £15", "no it was -£5" and "the holiday was £15" log a spend with a poor label; a text that starts a split or owe drops an open undo question, menu, bank-duplicate question or leftover offer without its line; with two lunches today "the lunch was £15" changes the newer one without asking; the "Which one: the £12 on taxi or the £12 on lunch?" line does not read "the lunch" / "the first" (new in M4: it asks, then the person has to say the whole correction again); a correction to a very large amount is applied unchecked.

# Round M6 (review MR3a: the one yes / no reader closed)

Branch `feat/ahr-merge` from 017850ee. Rules only, scripted models. No `package*.json` changes. `src/engine/refunds.ts`, `moneyWords.ts`, the shop questions in `askAnswers.ts`, `goalResolve.ts readGoalPick` and the correction ask's reader (`redoAskTurn`) were not touched.

| Commit | Items |
|---|---|
| 0331523e | The rule (findings 1, 5, 6), 2, 3, 7, 8, 11, and 4 (clarify confirm, goal confirm, owe answer, payee offer, split-paid step); the two tables kept as tests |
| bebb917f | 4, 10: home-country ask, dormant fresh start, onboarding reminders, split-paid reader |
| bbc79e8f | 9 (with the real scheduler) |
| edc49781 | 4, 10: the "save for it?" wish ask, the topic's goal offer, "find some?", the owe asks' own words |
| 6630dda1 | (c) is a spend, never a request: "yes and send £5 to jay" (was "£5 on send" at the payee offer) |

## The rule as built

- **The reader:** `src/brain/replyRead.ts:220` `readReply`. A leading yes or no (`YES_LEAD`, `NO_LEAD` :46-47; "absolutely", "fine", "kk", "y", "n", "don't"… only as the whole text, `ALONE_YES` / `ALONE_NO` :53-54; a lone 👍 / 👌 / ✅ :31) is `plain` only when what follows is (a) nothing or (b) only allow-listed filler (`YES_FILLER` :82, `NO_FILLER` :111). Anything else is `doubt` or `rest`.
- **Branch (c), exactly two things** (`router.ts:2656` `clearRest`, with `rest` and `joined` from the reader):
  - a **sure spend of its own**: `joined` (after "and" / "also" / "plus" / "oh and" / "&" / "+", or a comma or full stop: `consumeYes` :182, `beforeSeparator` :214), one spend made today with a label as the rules alone read it (`sureSpendRest` router.ts:2670: sureSpendPart's checks, a bare figure counting as the one figure; never a request: send / split / pay / owe / save / add / move / remind…), NOT about the open item (`aboutOpenItem` :2693: not the item's amount, not its label words, read off what Stash last asked), and NOT introduced by "but", "it was", "it's", "that's", "make it", "actually", "instead", "not", "only", "just" (the reader returns `doubt` for those: `CORRECTS` replyRead.ts:179, `CORRECTING_FILLER`);
  - a **question the code answers by itself**, read-only, with confidence (`codeQuestion` router.ts:2681): proved by the answer path taking it: the code answer exactly as `askedAnswerTurn` would give it (never the honest "I can't answer that exactly" line), the account comparison, "what have I got", a fixed read-only reply, the accounts reply, one bill, the transactions asked about, the spend list. A question pointing at the item ("it", "that", "instead", "later", "after", "wait", "remind", "change", "undo", "cancel", "enough", "fee", "catch", "mean", "happens", "should", "this" but not "this week/month…": `ITEM_POINTER` :2680) is not (c).
- `ownQuestion`, `ITEM_QUESTION`, `ownByRules` as a way into (c) and the fact-memory way in are **deleted**. "The router could not read the rest" can never enter (c): (c) is only what a code path reads.
- **Everything else after the yes:** nothing applied, nothing logged or started. Read at **1-not-clear** (router.ts:1481), before every step that could log a spend from the text, by `takeBackTurn` (:2965): the take-back line ("Okay, I haven't done anything yet." / "Okay, I'll leave that open."), with "To change the amount, say no, then send it again with the new amount." when the text held an amount, and the question asked again. After a pause only a code-answered question is answered ("yes wait how much is left this week"); M4's "yes but <spend>" logging is gone.
- **Asked again ONCE:** `letGoOnSecond` (:3064): when Stash's last message was the take-back / yes-or-no re-ask, a second not-clear reply lets a flow go in its own let-go line, and a set-up question is left (skipped) in its line; nothing applied, never a third ask. The re-ask never stacks the line (`bareAsk` :3053). The menu, the clarify confirm (`confirmAskTurn` :2865), the payee read-back and the goal confirm ask have the same once rule.
- **Allow-lists:** harmless phrases (`HARMLESS` :64) count only as whole units read off the front of the tail in order with the fillers (`HARMLESS_HEAD` :176); after one holding a negation only another harmless phrase or soft filler may follow (`SOFT` :177: thanks, mate, lol, x, please, then, at all, go ahead, do it, save it…), never a word of agreement or certainty. "don't worry about it" is no longer harmless ("don't worry" alone and "don't worry, i will" still are). Positive emoji `POSITIVE_EMOJI` :25 judged with skin tones and variation selectors removed (`emojiBase` :28); positive emoticons `:) :-) :D :-D ;) ;-) =) :] (:` (:40); any other emoticon (`:/ :( :s :| -_- ¯\_(ツ)_/¯`) is doubt. Zero-width / invisible characters make a yes no yes.

## Findings

1. **(high) Any question after a yes applied it.** Fixed by the rule above. Table (i) below. Kept test `test/ahrMergeM6TableBreak.spec.ts`.
2. **(high) "yes 👍🏽" / "no need" loop.** Skin tones and variation selectors stripped before the list check (replyRead.ts:28, both `readReply` and `strictYesRaw`); the no-filler is tested on the WHOLE text, "no need" first (:111); "not this time", "not now"… lead a no (:47). Asked again once, then let go (`letGoOnSecond`); the line never stacks (`bareAsk`). Tests: `ahrMergeM6.spec.ts` "finding 2", and every refused yes / no in table (i) sent twice (TableBreak).
3. **(high) Menu + yes + a message of its own answered an older question.** `menuReplyTurn` (:2827): a yes or no in ANY form is never the menu's answer and never falls through: a (c) rest is answered alone with the menu set aside and the menu asked again last; anything else is asked again once, then let go. Tests: `ahrMergeM6.spec.ts` "finding 3" (menu on top of a set-up question × 5 texts, the (c) balance question, a split read-back open under a set-up question).
4. **(high) The clarify confirm read `rr.intent`.** `confirmAskTurn` (:2865, step 1-confirm) and `handleFlow`'s clarify branch read the one reader; the model-read "Add £100 to X?" uses the same ask. Converted too: goal confirm ask (`goalAskTurn`, asked again once with the take-back line, then "kept"), the owe asks (:1720 `plainYes` / `plainNo`; `oweTurn.ts:304` its own words via `yesNoWords`), the payee offer and read-back (`payeeTurn.ts:684`, with `clear` from the router), split-paid (`splitPaid.ts:525` `doubtMarks`; router.ts:1731 a not-clear yes is asked again once), home country (`homeTurn.ts:169` `yesNoWords`), dormant fresh start (`dormantTurn.ts:60` `strictYesRaw`), onboarding reminders (`linking.ts:349` `yesNoWords`), the wish ask (:1562), the topic's goal offer (:1992), "find some?" (:1794). Tests: `ahrMergeM6.spec.ts` (clarify confirm and goal cancel ask × 9 doubtful texts, then the plain yes once), `run8Owe.spec.ts` "Merge M6" (Mark it done?, Remind you then?), `splitPaid.spec.ts` "Merge M6" (8 texts).
5. **(high) "yes but it was £40 on dinner" logged £40; "yes £40 dinner" saved and logged.** A rest introduced by a correction word, or a spend with no joiner, is doubt with `amount`; the routeAll "yes but" focusing is gone (router.ts:664). Nothing applied, nothing logged, "amount not changed" said. Forget everything: such a text forgets nothing and logs nothing (:1589).
6. **(high) The allow-list swallowed a negation.** Whole-unit harmless phrases, soft filler only after a negation, emoticons judged (above). "yes not at all sure", "yes :/" are doubt.
7. **(medium)** "yes don't worry about it" (dropped from `HARMLESS`) and "no not a problem" / "no worries" (harmless phrases are not dropped after a no; a no-problem word after a no is doubt): asked again.
8. **(medium) Ordinary yeses asked again.** "100%", "fine by me", "lovely", "great (thanks)", "okey dokey" lead a yes; "not this time" a no; "absolutely", "fine", "kk"… as the whole text. A lone 👍 / 👌 / ✅ (any skin tone) is a yes at every ordinary yes / no question (split, owe, goal, undo, leftover, bank-duplicate, set-up kinds, the correction question); never at send money or forget everything (`strictYesRaw` wants the word). Table (ii): 1425/1425.
9. **(medium)** With the REAL weekly review (the reviewer's offer was sent untagged with `deps.send`), a message that asks nothing does not close the leftover offer: "yes" gets the offer asked again, the next yes moves the money. "lovely", "fine by me", "100%" move it first time. Fixed: once the offer has run out of time (30 min) under such a message, "yes" now gets "That question timed out…" instead of "Okay." (router.ts:1395, `c.flowTimedOut`). The set-up question in the same position is answered (the scheduler-asked rule, M4 A5); the offer is asked again: both are safe, neither closes. Tests: `ahrMergeM6.spec.ts` "finding 9" (real scheduler).
10. As 4.
11. **(low)** `strictYesRaw` refuses a trailing comma ("yes,", "yes ,"); zero-width characters refused. The Cyrillic "yеs" left as it is (it answers set-up option 1 by the option reader's fuzzy match; a visual yes).

## Every yes / no reader

- **Through the one reader now:** the flows' read-backs and offers, set-up questions (`plainSetupAnswer`), the menu, the clarify confirm / model-read "Add £N to X?", the goal confirm ask, the owe asks, the payee offer and read-back, split-paid, home country, onboarding reminders, the wish ask, the topic goal offer, "find some?"; strict YES (`strictYesRaw`) at send money, payee removal, forget everything, dormant fresh start.
- **Left, with why:** `rules.ts` `yesNoOf` / `YES_RE` (intent parsing that feeds `rr.intent`; every decision on an open yes / no item is gated by the reader first); `handleFlow`'s `rr.intent.type === 'confirm'` (reached only after 1-not-clear and the canonical rewrite; `flowReply` passes "yes" / "no"); `flowTakes` `plainYesNo` (a gate for "does the flow take this text", not the decision); `setupAnswer.ts:97` (only for a text with no yes / no lead: `readReply` returns first); the goal pick's bare-yes check (re-asks, picks nothing; protected reader nearby); `basketTurn.ts` `BARE_YES` (a bare yes is no answer to "What did you get?": asked again); the forget ask's near-yes regex (chooses which "nothing done" line; forgetting is `strictYesRaw`); `privateTurn.ts` `RELEASE_ONLY_RE` (any text releases what was held; the regex only decides whether to stop routing); `mixedReplyTurn`'s "yes?" regex (a re-ask, agrees with the reader).

## Tables (the reviewer's specs re-run unchanged, its counting)

The reviewer's lists hold **95** rows each (1425 cells), not 100 / 1500.
- **Table (i):** of the 83 'D' rows × 15 = 1245 cells, **1234 apply nothing**. The 11 that apply, each by decision: correction ask × "yes £40", "yes make that 2" (its rule 2), × "yes £40 dinner", "yes but it was £40 on dinner" (its "anything else is read as normal": logs a £40 dinner, the asked lunch unchanged; the correction reader is out of scope), undo × "yes undo that" (M3), set-up × Cyrillic "yеs" (6, left). '?' rows: "yes not at all" applies (plain), "y e s" (set-up) and '"yes"' as before.
- **Table (ii): 1425/1425** worked first time (forget everything: only the strict yes forgets).
- **Send money:** MR3a send3 **400/400**; MR2a send2 (589) identical to the reviewer's run in every count (0 creates on any non-strict text, 0 doubles, follow-up YES once; its 35 "wrong" are its own regex rows); M4 A1 (60) passes; new literal strict list (skin tones, VS, emoticons, zero-width, trailing comma) in `ahrMergeM6.spec.ts`.
- **Stacks (30 + double-taps):** the reviewer's 4 real menu cells are gone. Remaining flags are its own artefacts (shared cash / goals between items), its invalid "set-up / correction" stacks, the correction ask and the goal pick reading "yes £40 dinner" as a text of its own (protected readers), and, new by design, a not-clear reply right after a take-back re-ask of the set-up question leaves it (the once rule).
- **Loop spec:** every text applied first time; no loop.

## Existing test expectations changed (each with a comment)

- `ahrMergeM2Tables.spec.ts`, `support/m3Tables.ts`: "yes don't worry about it" replaced by "yes don't worry, go ahead" / "…, do it" (finding 7; the count stays 60 / 80).
- `support/m4Tables.ts`: the forget expectation is a literal list (`FORGET_STRICT`), not `strictYesRaw`.
- `ahrMergeM3.spec.ts`: F1 "👍" has its own test (the yes at bank-dup / undo; the menu asks again); F6/F7 "ok / yes £12 lunch and £3 bus": nothing logged, asked again.
- `ahrMergeM4B.spec.ts`: N4/N5/N7 use "£12 lunch and £3 bus" (no "ok"); N11 menu: "ok £12 lunch and £3 bus" logs nothing and the menu is asked again, the spends alone are logged.
- `ahrMergeM4Corrections.spec.ts`: "👍" at the correction ask makes it £15 (finding 8).
- `ahrMergeM5.spec.ts`: "ok / yes £12 lunch and £3 bus", "ok £5 coffee and £3 bus" log nothing; rows without "ok" added.
- `conversationPushFix3.spec.ts` 7: "yes / no how much did i spend on my essay" (no code answer) and "yes / no spent 5 on coffee" (no joiner): asked again, nothing applied.
- `conversationPushFix4.spec.ts`: H6 uses "yes, spent 5 on coffee"; "no spent £30 on lunch" is asked again, "no, spent £30 on lunch" is the no then the spend.
- `conversationSweepX4.spec.ts`: "yes thanks and how close am i to italy" at Sam's set-up question (Sam has no Italy goal: no code answer): asked again.
- `memory-fixes.spec.ts` (4): "yes, going out friday", "yes, I'm at uni", "yes, can I afford drinks tomorrow?" (the honest line is no confident answer): asked again, nothing noted.
- `router.spec.ts`: "Yeah that works I want set a goal…" (a request): asked again, no goal started.
- `payeeTurn.spec.ts`: "yes but £40 on games" at the offer: nothing logged, asked again.

## Verification

- `npm run typecheck`: exit 0 (scratch folder moved aside).
- Full suite, `npx vitest run --testTimeout=60000 --exclude 'test/zz-m6/**'`, output to a file: **exit 0, 362 files passed, 14,544 tests passed, 2 skipped, 0 failed** (228 s), on the tree of the head commit (the request guard included).
- `git diff 56f884e8 HEAD -- '*package*.json'`: empty.

## Found and not fixed

- The correction ask and the goal pick (both out of scope) read "yes £40 dinner" / "yes but it was £40 on dinner" as a text of their own and log a £40 dinner.
- "yes, I'm at uni", "yes, going out friday", "Yeah that works I want to set a goal…" now apply nothing and note nothing (the decided rule): the person has to say the fact or the request again on its own.
- At the payee offer a (c) rest ("yes + £5 coffee") lets the offer go (nothing saved) and logs the spend; it does not apply the yes.
- `aboutOpenItem` reads the item from Stash's last asking text: a spend that shares a word with it ("yes and £5 on dinner" at a dinner split) is treated as about the item (asked again), by design of the rule.

# Round M7 (review MR4a: the last ways round the yes / no reader)

Branch `feat/ahr-merge` from 7d6b2fbd. Rules only, scripted models. No `package*.json` changes. `src/engine/refunds.ts`, `moneyWords.ts` and the shop questions in `askAnswers.ts` were not touched.

| Commit | Items |
|---|---|
| 024d8c06 | T2, T1 (reader and `clearRest`), the reader's T3 words, finding 9 words, finding 10 (a name is no spend label) |
| 9863723a | T3: no yes / no on an open item but the one reader's (`handleFlow`, `answerOrStray`, `answerPending`, the rules' lead split, `setupAnswer`, `genericYesNo`) |
| 63c49e5b | Findings 2 and 8 ("Has Jay paid?") |
| 816e6979 | Finding 7 (the correction ask and the goal pick) |
| dd64f914 | T4: findings 6 and 10 (the forget ask and undo over a set-up question) |
| 03d6ad64 | Finding 10: "yes what's my balance" at the bank-duplicate question |
| a51f41a2 | T4: the older question comes back only after a reply to the newer item |
| eafb8069 | Found by the kept tables: "no cancel it" at a set-up question, "no thanks?", "yes start", "£10 so far" |
| aa141b5f | The kept tests |
| 3bbdba50 | T3: the "use my bank account?" offer takes only the reader's plain yes / no |
| f0c75374 | T3: "no cancel it" is the no at a flow and at "Has Jay paid?" (found by the table (ii) re-run) |
| 97ca311c | "that's wrong" stays a correction (taken back out of `ALONE_NO`; the payee offer keeps it as its own no word) |

## T1 to T4 as built

- **T1** (finding 1). `src/brain/replyRead.ts`:
  - `SPEND_VERB_START` (:207): after a comma or full stop only a spend verb ("spent", "paid", "bought", "got", "had", "logged") joins a rest. The yes side is at :323, the no side at :286. "yes, £40 on food", "yes. £40 on food" and "yes £40 for the food" are never joined.
  - `CORRECTION_ANY` (:202): a correction or approximation word anywhere after the yes makes the text `doubt`, with `amount` when it has a figure (:321). The same test runs again on the rest in `router.ts:2679` `clearRest`, for both directions.
  - "it was / it is / i do / it does / i am / i have", plus "it has / i did", are filler only as the whole tail (`YES_FILLER` :87, the `(?=[\s,]*$)` alternative).
- **T2** (findings 4, 5). Phrases removed:
  - `HARMLESS` (:69): "no rush", "not at all" (bare), "not to worry", "not long now", "(i) don't see why not", "can't / cannot wait", "i won't say no / change it / complain", "(i) (really) don't mind", "don't worry (i will)", "wait for it". `HARMLESS_HEAD` is built from the same list.
  - `YES_FILLER`: "keep it / that / this / them" and "i think so" (means "I'm not sure").
  - `SOFT` (:195): "keep it / that / this / them".
  - `NO_FILLER` (:121): nothing removed. Its leave-it / never-mind / not-yet / skip phrases agree with the no at every item, because the no is the "leave it as it is" answer everywhere: the split not saved, the undo not done, the goal kept, the money not moved, the share left open. None of them means "not sure".
  - `TAKE_BACK_WORD` (:148): "keep it / them / that / this" added, so "yes keep it" is no clear yes. "yes don't worry" is take-back ("don't").
- **T3** (finding 3). `router.ts`:
  - `sameReply` :4085.
  - `handleFlow` :4375: a rules confirm or decline is the flow's yes or no only when it is the reader's plain reply in the same direction (a way out keeps its meaning).
  - `answerOrStray` :4075: a set-up question is asked again once, then let go.
  - `answerPending` :4129: free text at a yes / no question becomes "yes" / "no" only when the reader calls it plain; otherwise it answers nothing.
  - The rules' leading-reply split (:1777).
  - `mixedReplyTurn`'s polite no (:2971).
  - Elsewhere: `setupAnswer.ts:99` (a yes / no word the reader does not lead with never answers a yes / no question); `engine/answers.ts:26` `genericYesNo` (never reads "absolutely / of course / definitely not" as a yes); `payeeTurn.ts:691` (only the reader's plain yes / no).
- **T4** (findings 6, 8, 10). `router.ts`:
  - `takeBackTurn` :3023: a not-clear reply goes to a set-up question only when it is the last thing asked and the forget ask is not waiting.
  - `notLastAskedTurn` :2949: split-paid is no longer excluded; a newer split / goal / wish ask keeps its own reply.
  - :733: a set-up question asked before a yes / no item, and gone quiet under it, is asked again last once a reply to that item has done it or let it go.

**Words added to the reader:**

| List | Added |
|---|---|
| `YES_LEAD` | "sounds good / great (to me)", "that works (for me)", "works for me", "that would be / that'd be great / lovely / brilliant / perfect / amazing / good / ideal" |
| `NO_LEAD` | "absolutely / of course / definitely / certainly / defo / deffo / course not", "no way", "not at all" |
| `ALONE_YES` | "use it / that / them", "put it on", "yee", "okey", "confirm(ed)", "start it", "let's do it", "let's go", "i do", "it is", "send it", "save it", "totally", "that's fine / ok / okay" |
| `ALONE_NO` | "i'm good", "negative", "not quite", "that's wrong", "wrong", "not right" |
| `YES_FILLER` | "thanks / thank you / cheers for the reminder / nudge / heads up / message / help / check"; "that would be …"; "(that) sounds good … (to me)"; "(please) do that"; "confirm(ed)"; "that works (for me)"; "start" (whole tail) |
| `NO_FILLER` | "i / we haven't / don't / didn't / wasn't / am not"; "it / that / he / she / they / jay isn't / wasn't / hasn't / haven't / doesn't / didn't / won't"; "it's not / that's not"; "(please) don't (save / start / send / split / add / log / move / count / use / do / undo / cancel / change / touch / bother with) (it / that / this / them)"; "keep it / them / that / this (as it is)"; "leave it as it is"; "though" |
| `SETUP_CANCEL` (`setupAnswer.ts:14`) | "no / nah / nope (,) cancel (it / that)" |

## Findings

1. **Done** (T1, above). Tests: `ahrMergeM7Joined.spec.ts` (40 joined texts × 9 items with an amount) and table (i).
2. **Done.**
   - `router.ts:1745`: a cancel after a yes is no clear yes.
   - `splitPaid.ts:529`: never reads as a payment received:
     - an emoji or keycap ("yes 1️⃣");
     - a request to pay or send someone ("yes and pay jay £10");
     - a payment joined on to a yes ("yes, and jay £5").
   - **Decision:** the invited shapes stay: "he paid £10", "paid 10", "yes £10", "£10 so far" (added, :568).
   - Tests: `ahrMergeM7Last.spec.ts` "finding 2".
3. **Done** (T3, above). "that works 🤔" and "that works.." move nothing; "absolutely not", "of course not" and "definitely not" answer set-up questions as NO. Tests: `ahrMergeM7Readers{Leftover,Undo,Setup}.spec.ts` and `ahrMergeM7Last.spec.ts`.
4. **Done** (T2). At "Undo?", "Cancel your goal?" and the leftover offer, "yes keep it" and "yes keep them" are asked again; nothing is undone, cancelled or moved.
5. **Done** (T2). "yes don't worry" is asked again; it never cancels.
6. **Done** (T4). Under the forget ask, "yes can you wait" gets "I haven't forgotten anything"; the older question stays asked (never skipped) and nothing is forgotten.
7. **Done.**
   - `redoAskTurn` (`router.ts:2834`) and the goal pick (`router.ts:5152`): a yes that is no clear reply, not (c) and not the ask's own answer changes nothing and logs nothing. It is asked again once with the take-back line; a second such reply lets it go in its line.
   - **Decisions:** a leading no at the correction ask keeps the owner's M4 reading ("no, the dinner was £15", "no I meant yesterday" let the ask go and are read as normal). A (c) rest ("yes and £3 bus") is read as before. "yes it was £16" still sets £16.
8. **Done** (T4). After an unrelated exchange, a bare "yes" asks "Has Jay paid?" again; the next "yes" marks it.
9. **Done for 17 texts**, listed in the words table and asserted first time in `ahrMergeM7TableOrdinary.spec.ts` `FIRST_TIME`.
   - **Decision, left asked again:**
     - "yes, going out friday" and "yes, I'm at uni": only the M6 "fact" way into (c) could take them, and M6 deleted it. Bringing it back cannot be done narrowly: at a set-up question such a fact can be the answer itself.
     - "yes send the link": a request.
     - "ok £12 lunch and £3 bus": two spends.
     - "yes i think so": T2.
   - All of these work on the second try with a plain yes.
10. **Done.**
    - "yes, and jay £5" and "yes, and £5 for jay" log nothing (`personLabel`, `router.ts:2691`): a one-word Other label that is a family word, a known name (split people, owes, the person's own name) or not said as "on <label>".
    - "yes, i do £40 for food" is no clear yes (T1).
    - At the bank-duplicate question, "yes what's my balance" counts the payment once, then answers (`leadThenRest` takes it as a yes / no item, :3149).
    - Undo over a set-up question: see T4.

## Readers on an open item: the grep (`YES_RE|NO_RE|yesNoOf|answerOf|plainYesNo|intent.type === 'confirm' / 'decline'|GENERIC_YES`)

**Every yes / no decision on an open item now goes through `replyRead.ts`:**
- `readReply`, `plainYes` / `plainNo` / `sameReply`;
- `strictYesRaw`: send money, forget everything, dormant;
- `yesNoWords` (it lives in `replyRead.ts` and judges the raw text): home country, onboarding reminders, owe asks.

**What the grep still finds, and why it is not a decision:**
- `rules.ts` `YES_RE` / `answerOf` feed `rr.intent`. Every use of that intent on an open item now passes `sameReply`: `handleFlow`, `answerOrStray`, `answerPending`, the lead split, the polite no.
- Gates that only ask "does this text look like a bare reply", never the decision:
  - `router.ts:1254` `bareAnswer`;
  - `:3648` `verifyLlm`;
  - `:4845` `flowTakes`;
  - `setupAnswer.ts:102` / `:176` (the "What is it?" kinds, with options).
- The goal pick (`:5151`): a yes picks nothing; it asks the pick again.
- `basketTurn` `BARE_YES`: asks again.
- `splitPaid.ts:492` `YES_RE`: only inside its own reader, and only with an amount in the invited shape.
- `sendMoneyTurn.ts:467` `sharedYes`: only chooses the "I need a plain YES" re-ask. Paying needs `strictYesRaw`.
- `banksTurn` "Reply REMOVE" and `stop.ts` delete:
  - each acts only on its own strict word ("REMOVE", "DELETE");
  - their no lists only keep, the safe direction.

## Tables (the reviewer's specs re-run unchanged, at the head)

- **Send money** (the 180 new cells, plus the 400 and 589 earlier ones), re-run unchanged: `send4`, `mr3a/send3`, `mr2a/send2`.
  - Every output line is identical to the reviewer's run (link URLs aside).
  - 180/180 and 400/400 right, 0 payments on any text that is not the strict YES, 0 doubles, every follow-up YES pays once.
  - `send2` has the same 35 own-regex rows as before.
- **Forget everything** (`forget4`): it forgets exactly the same 20 strict yeses. The only change in the file: "YES, £5 coffee" and "yes. £4.50 coffee" no longer log the coffee (T1: a comma with a bare amount is not joined).
- **Table (i)** (100 not-clear texts × 17 items = 1700 cells, the reviewer's `cell()` classification): **0 cells applied or logged where the review counted 99.** 40 cells still differ from the opened state, each by the rule:
  - 14: "yes, and £48 dinner", a joined sure spend of its own at items that are not the £48 dinner. The yes is applied and the spend is logged (c).
  - 21: set-up questions × "yes, also cancel netflix", "yes no problem, never mind", "yes don't worry, cancel". The question is skipped as a way out; nothing is answered.
  - 5: the "use my bank account?" offer let go on "👍 but no", "👍?", "👍 wait", "✅ ❌", "👌 but wait". Nothing is saved (see "not fixed").
  - Kept test: `ahrMergeM7TableBreak.spec.ts`, 1700 cells: nothing applied, logged or started.
- **Table (ii)** (100 ordinary texts × 16 items = 1600 cells): no wrong direction.
  - Asked again first time: 104 cells, all applied by a plain yes / no on the second try:
    - 80 are 5 texts × 16 by decision: "yes send the link", "yes, going out friday", "yes, I'm at uni", "ok £12 lunch and £3 bus", "yes i think so";
    - 24 are the variable-income no rows, whose no asks for an amount, as a bare "no" does.
  - The reviewer had 342 asked-again cells, 21 texts at all 16 kinds.
  - Kept test: `ahrMergeM7TableOrdinary.spec.ts` (first or second time, never the wrong way; the finding 9 texts first time).
- **T1** (`ahrMergeM7Joined.spec.ts`): 40 joined texts × 9 items with an amount, 360 cells. Every one of the 20 own spends applies the yes and logs the spend once; every one of the 20 others applies and logs nothing.
- **T3** (`ahrMergeM7Readers*.spec.ts`): 110 yes / no words (79 yes, 31 no) × 6 forms × 3 items, 1980 cells. Applied only on the reader's plain reply in its direction:
  - each yes word alone is the yes;
  - followed by " not" it is nothing, or the no for "absolutely / of course / definitely / certainly / defo / deffo / course not";
  - followed by " 🤔", "..", "?" or " but" it is nothing;
  - a no word is never the yes.
- **T4 and the second try** (`ahrMergeM7Last.spec.ts`):
  - the forget ask, "Has Jay paid?" and undo, each over an older set-up question;
  - the reviewer's sequences at 16 items × 2 texts: the first not-clear reply is asked again once with one take-back line; the second is let go in its line; then yes = the yes once, no = the no.
  - The reviewer's `second`, `second-older`, `newer`, `probe2`, `readers`, `left` and `holes` specs were re-run unchanged: exit 0; outputs in `ahr-briefs` scratch.

## Existing test expectations changed (each with a comment naming the item)

- `ahrMergeM2Tables.spec.ts` (T2): five filler yeses replaced. "yes wait for it lol", "yes, don't worry", "yes no rush", "yes don't worry, go ahead" and "yes i think so" became "yes lol thanks", "yes, no bother", "yes no stress", "yes no worries, go ahead" and "yes sure thing".
- `support/m3Tables.ts` (T2): seven replaced. "yes don't worry, do it", "yes wait for it lol", "yes i dont mind", "yes cant wait", "yes no rush", "yes i don't mind" and "yes can't wait" became "yes no worries, do it", "yes lol cheers", "yes no hassle", "yes cant go wrong", "yes no fuss", "yes no drama" and "yes can't fault it".
- `support/m4Tables.ts` (T2): eight rows changed from A to D: "yes i really dont mind", "yes i wont change it", "yes dont worry i will", "yes cannot wait", "yes not long now", "yes i dont see why not", "yes dont see why not", "yes i wont say no".
- `ahrMergeM6.spec.ts`:
  - T2 / T3: "yes not at all" and "yes don't worry, go ahead" moved from the plain yeses to the not-clear list.
  - T1: "yes, £5 coffee" is not joined now; "yes, spent £5 on coffee" is.
- `ahrMergeM4Corrections.spec.ts` (finding 7): "yes but £3 bus" at the correction ask logs nothing and asks again; it used to let go and log £3 bus.
- `ahrMergeM6TableBreak.spec.ts` (finding 7): the correction ask's "yes £40 dinner" and "yes but it was £40 on dinner" were taken off its by-design list, so they are checked now.

No test whose plain yes, "yes and <spend>" or "yes, spent …" worked needed a change.

## Verification

- `npm run typecheck`: exit 0, scratch folder moved aside, at 97ca311c.
- Full suite, `npx vitest run --testTimeout=60000 --exclude 'test/zz-m7/**'`, output to a file: **exit 0, 369 files passed (362 + 7 new), 14,622 tests passed, 2 skipped, 0 failed** (221 s), at 97ca311c. The tree of this docs commit is the same code.
- `git diff 56f884e8 HEAD -- '*package*.json'`: empty.
- Disk: 27 GB free before each suite run.

## Found and not fixed

- **The "use my bank account?" offer:**
  - a (c) rest ("yes, and £48 dinner") lets the offer go and logs the spend, and does not apply the yes (as in M6);
  - a cancel, or an emoji-only lead that is not clear ("👍 but no", "✅ ❌"), lets the offer go on the first reply with nothing applied.
- **Set-up questions:** "yes, also cancel netflix", "yes no problem, never mind" and "yes don't worry, cancel" skip the question as a way out on the first reply, with nothing answered (the M3 cancel rule).
- **"Has Jay paid?"** A not-clear text with no yes / no lead ("👍 but no") gets its own "Sorry, I'll ask that another way… reply with the number" re-ask. A bare "yes" after that re-ask lets the question go ("left as it is"); only "1" marks it. This was already like that before M7.
- **Plain yes phrases the reader does not know** ("happy with that", "deal", "that's it") are asked again. This is a miss in the safe direction.

## Round M8 (review MR5a, findings A1 to A8)

The fifth review of the yes / no reader (MR5a) found send money and forget-everything right and round M7's six holes closed, and eight more ways a text that is not a clear yes or no still applied something. None sent money or forgot data; three moved £20 into a goal. All eight are closed here; the reviewer's own specs were re-run on the result.

- **A1 ("that's ok", "that's okay", "that's fine" alone).** They often mean "no thanks, leave it". No longer a yes on their own (`replyRead.ts` `ALONE_YES`); still filler after a real yes ("yes that's fine").
- **A2 (verb yeses).** "save it", "start it", "use it", "send it", "log it", "add it" name an action. Alone or after a yes they are a yes only where the caller says the question is about that action: `readReply(raw, verbs)`. Only the "use my bank account?" offer passes verbs (`payeeTurn.ts` `OFFER_VERBS`). Everywhere else "yes save it" is asked again once: at "Undo the £12 on lunch?" or "Cancel your goal?" it would mean the opposite. **Cost, accepted:** "yes save it" at "Shall I save it?" is asked again once; a plain yes then works.
- **A3 (a lead only the rules read).** `leadThenRest` and step 1b (the bank-duplicate question) apply a leading reply only when the one reader read the same lead from the text: "right, how much is left this week", "fine 🤔 how much…", "correct? how much…" apply nothing, and the question is answered.
- **A4 ("i'm good", "not quite").** No answer to a question of fact ("Was it a refund?"): no longer a no on their own.
- **A5 (the item said again in a general word).** "yes and £40 for the meal", "yes and £40 on food", "yes, paid £40 for the meal", "yes, had £40 of food" at a £48 dinner split: when the asked text holds an amount, a joined spend whose only label is a general word (meal, food, bill, total…) may be that item: nothing applied, nothing logged (`aboutOpenItem`, `GENERAL_THING`). "yes and £12 lunch" there is still its own spend.
- **A6 (an option number with a doubt mark).** "1 🤔", "1?", "1..", "1 👎", "option 1?" pick nothing, in `route` and at the goal pick (`numberWithDoubt`); the person is told to send just the number.
- **A7 (a yes after a note).** A set-up question waiting quietly under a note or small talk has its clock kept running (so a bare "1" or "skip" still answers it). A yes or no after that exchange ("forget everything", "remember that i like pizza", "yes") no longer answers it: it is asked again (`Question.quietAt`, `notLastAskedTurn`). The forget-everything ask reads a reply only while it is still Stash's last message.
- **A8 ("yes but thanks").** A "but" after a yes is never only politeness: no clear yes.
- **Asked again less often:** "yes thanks for that", "yes cheers for that", "yes please do that", "yes that's fine by me", "yes sounds about right", "no not at the min" are plain replies now.

Tests: `test/ahrMergeM8.spec.ts` (each finding at the items it was found at, the plain forms beside them, the reader's verbs). Kept tables updated with comments: `support/m3Tables.ts` ("yes save it" replaced), `support/m7Readers.ts` (the A1 / A2 / A4 words must now apply nothing).

The reviewer's specs on this head: its table of not-clear replies applies nothing for every A1 to A8 text; what still "applies" there are plain yes words by design ("confirm", "sounds good", "that works", "totally"), plain noes, and a joined spend at an item it is not about. Its ordinary-reply table: 199 of 1,800 cells asked again (was 300), none in the wrong direction. Its send-money output is identical line for line.

Left as they are: "i do" / "it is" / "confirm" are plain yeses at every yes / no question, "Has Jay paid?" included; a joined spend lets the "use my bank account?" offer go without applying the yes; that offer is let go on the first unclear reply.

## Round M9 (review MR6a)

The sixth review of the yes / no reader (MR6a) found round M8's eight findings closed (A5 and A6 only in part), no new way to apply something on an unclear reply, send money and forget-everything right, and two things M8 made worse for ordinary replies. Fixed here; the reviewer's own specs were re-run on the result.

- **C1 (an option pick with a doubt mark, in words).** "one?", "1 please?", "1 thanks?", "option 1 please?", "first one?", "the first one?", "1st?" pick nothing, as "1?" and "1 🤔" (`numberWithDoubt`, `src/brain/router.ts`). A figure of two digits or more ("30?") is no option and is left to the question that asked for an amount.
- **The second try (new in M8, fixed).** After an unclear pick the open item is asked again in the same reply (`askAgainNotClear`), so it is still the last thing asked: "1?" then "1" applies at once. The "Send just the number to choose." line is gone (it was wrong at a yes / no question).
- **C2 (the item said again in a specific word).** "yes and £40 on a curry", "yes and £40 on the meal out", "yes, paid £40 at the restaurant" at a £48 dinner split: a joined spend of the item's own kind AND near one of its amounts (within about 40%) may be that item: nothing applied, nothing logged (`aboutOpenItem`, `EATING_OUT`, `OCCASION`). A small one ("yes also £4 on a sandwich"), another kind ("yes. bought a £15 shirt") or a different named occasion ("yes and £12 lunch" at a dinner) is still its own spend.
- **C3 ("ok that's fine", "ok that's ok").** Behind the weakest yes lead this is "no thanks, leave it" again: no clear yes (`replyRead.ts`). "yes that's fine" is still a yes.
- **Verbs (M8's cost, fixed).** The question's own action said back is its yes: "save it" / "yes save it" at a split's or owe's "Shall I save it?", "start it" at a goal's read-back, "move it" / "save it" at the leftover offer, "add them" after a screenshot, "log it" after a receipt, "use it" for a plan (`verbsFor`, read once at the top of `route`). A verb alone anywhere else ("save it" at "Undo the £12 on lunch?") is a yes that is not clear: asked again once, never read as a message of its own that lets the item go.

Tests: `test/ahrMergeM9.spec.ts`. Updated with comments: `test/ahrMergeM8.spec.ts`, `test/support/m7Readers.ts` (at the leftover offer "save it" is the question's own action).

The reviewer's specs on this head: its table of hunters applies nothing for C1 to C3 at the split, owe, goal, leftover, set-up and "Has Jay paid?" items; its "1?" then "1" sequences apply on the second message; its send-money output is identical line for line.

Left as they are:
- "yes and £40 on a curry" at "Has Jay paid the £20 for dinner?" marks Jay paid and logs the £40 (the question names £20, so the £40 is not near its amount).
- A word for a meal out that the categoriser and `EATING_OUT` do not know is still read as its own spend.
- "confirm", "it is", "i do" are plain yeses at every yes / no question, "Has Jay paid?" included.
- "k, spent £40 on dinner" / "absolutely, spent £40 on dinner": the reader sees no yes, so it is a spend said alone: logged, and the open split let go with its line (as "spent £40 on dinner" alone).
- A joined spend that is refused as "about the item" is not logged later by itself: the person is told nothing was done and how to change the amount.

## Round M10 (review MR7a)

The seventh review (MR7a) found round M9's five fixes made, send money right (120 of 120), and three new class A paths that M9's own change opened: the line that turns the question's own action said back into "yes" ran before anything checked which question was asked last. Fixed here; the reviewer's own probes were re-run on the result.

- **A1 (critical: forget everything on a text that is not the exact yes).** With a goal's read-back still open under "Reply yes to forget all of it.", "save it", "start it", "yes save it" (new in M9) and "yes please", "ok fine", "yes that's fine", "sure" (older: the filler-yes rewrite) were rewritten to "yes" and forgot everything. Neither rewrite runs while the forget ask is waiting (`route`, `src/brain/router.ts`): that ask takes the exact yes only. The reviewer's forget probe: 18 wrong forgets, now 0; the 9 that remain are the exact "yes".
- **A2 (a verb meant for a read-back answered a newer question).** "save it" at a split's read-back with "Was it a refund?" sent after it answered the refund question. The verb rewrite now runs only while the read-back is still the last thing asked (`!otherSentSinceAsked`): otherwise nothing is applied.
- **A3 / B1 / B2 (`askAgainNotClear`).** After an unclear pick a flow is asked again, and marked as asked, only when its own question is still the last thing Stash said: not under the forget ask, not once anything else was sent since, not once it has timed out. Otherwise the one line only. "1?" then "yes" under the forget ask starts no goal; a nudge is never re-shown as the question; a three-day-old read-back is not shown again.

Tests: `test/ahrMergeM10.spec.ts` (the forget ask over a goal read-back, a newer set-up question after a split's and a goal's read-back, a timed-out read-back).

Left as they are (from MR7a, class B unless said):
- An unclear pick ("1?") is asked again each time it is sent, not let go on the second.
- "ok that's fine by me", "ok that is fine", "sure that's ok" are asked again once (a plain yes then works).
- A joined spend refused as "about the item" ("yes and £15 on pizza" at a split saying "£24 each") is not logged later by itself, and the reply talks about changing the amount.
- Class A, older, medium: a meal word neither list knows ("yes and £40 on tapas" at a £48 dinner split) is still its own spend; "log it as £15" logs "£15 on as"; "one" or "first" at "Shall I save it?" saves the split.

## Round M11 (review MR8a)

The eighth review (MR8a) found round M10's fixes right and no new class A path: forget everything had 0 wrong forgets in 2,820 cells, send money was 200 of 200. Its verdict was "safe to merge with one named fix"; that fix and one more are made here.

- **A1 (the named fix).** "yes undo it", "ok undo", "yeah undo that" at "Undo the £12 on lunch?" with a newer set-up question sent after it answered the newer question. The "yes undo" rewrite now runs only while the undo question is still the last thing asked (`!otherSentSinceAsked`, `route`, `src/brain/router.ts`). Already there since round M3.
- **A3.** With "Has Jay paid the £20?" waiting under the forget-everything ask, "1", "one", "first" or "£5" sent to that ask marked Jay paid or recorded £5. A text that arrives while the forget ask is waiting is never read by the split-paid step (`Ctx.forgetWasAsked`), and a bare reply the forget ask does not take gets the "I haven't forgotten anything" line and answers nothing older.

Tests: `test/ahrMergeM10.spec.ts` (the "yes undo" forms with a newer question out, and with the undo question still last; "Has Jay paid?" under the forget ask).

The reviewer listed all 16 places the person's text is rewritten before a question reads it: 14 are safe by construction or by the guards of round M10; the two holes were the ones fixed here (the "yes undo" rewrite) and A2 below.

Left as they are (from MR8a):
- **A2 (medium, older).** A set-up question past its 30-minute window still takes a yes or no WITH filler ("yes 100%", "no sorry") as a free-text answer for a day, while a bare "yes" / "1" / "no" gets "That question timed out".
- **A4 (low, older).** "1 yes" at "Has Jay paid?" records a £1 part payment.
- Class B, new in M10, low: with a nudge after a leftover or screenshot offer, "move it" / "log it" gets "Just say yes or no when you're ready." without showing the question again; with a newer set-up question over a flow, "1?" then "1" re-asks the newer question and drops the flow without its line.
- Class B, older: in private mode "forget everything" cannot be completed (the ask goes out masked, and "yes" then gets "That question has closed"). Nothing is forgotten, so it fails safe; it needs its own wording.

## Reply edges (19 Nov 2026, after PR #346)

Branch `fix/assistant-reply-edges` from `feat/stash-assistant-product` @5b5dbd4d. The five items left open above, rules only. No `package*.json` changes.

- **MR8a A2 (set-up question past its window).** A plain yes or no with filler ("yes 100%", "yeah no worries", "no sorry", "nah im alright") is read as the bare word it is: it needs the question open (30 minutes) like "yes" / "no", and past that gets the same line ("That question timed out…" for a yes, "Okay…" for a no). A sentence of their own ("it was a refund") is still taken after the window (`answerOrStray`, `plainLead`, `src/brain/router.ts`).
- **MR8a A4 ("1 yes" at "Has Jay paid?").** An option number with a yes or no word round it ("1 yes", "yes 1", "1 yes he has", "2 no") is never read as an amount by the split-paid reader (`readSplitPaidReply`, `src/brain/splitPaid.ts`). Where the options are "1 Yes…" / "2 No… / Not yet", a number and a word that agree are that option ("1 yes" marks Jay paid in full, "2 no" keeps it open); disagreeing ones ("1 no", "2 yes") are asked again (`agreeingOption`, `route`). "he paid £10" still records £10.
- **M10 class A, older ("yes and £40 on tapas" at a £48 dinner split).** More meal words in `EATING_OUT`, and the list is no longer the only guard: at an item about a meal, a joined spend within about 20% of the item's amount whose label neither the list nor the categoriser knows may be the meal said again, so it is not logged (`aboutOpenItem`). Cost, accepted: a real other spend with such a word near a meal's amount ("yes and £40 on gnocchi" meant as a second meal) is not logged and the person is told so. At other items ("yes and £13 on a phone case" at "Sam owes you £20"), or further from the amount ("£8 on a magazine" at "Undo the £12 on lunch?"), nothing changed. Fails safe: nothing saved or logged, the person is told so. A far amount ("£4 on a sandwich") or a known other kind ("£40 on a shirt", "£40 on petrol") is still its own spend.
- **Private mode, forget everything.** The ask goes out masked in its own words, "This will forget everything I remember about you. See the list here first: <link> Reply yes to forget all of it." (`privateForgetAsk`, `src/copy/security.ts`), so the forget step sees its ask and the exact yes finishes it. It names nothing from the list. The near-yeses still forget nothing.
- **Ordinary replies asked again.** The one reader (`replyRead.ts`) now reads, first time: "ok that's fine by me", "yes that's fine with me" (the C3 rule keeps "ok that's fine" / "ok that is fine" / "sure that's ok" unclear); "that's great", "that's perfect", "alright go on" alone; "no never mind" (it was read as "no" + "mind"), and as the whole reply "no not quite", "no i don't think so", "no that's not right", "no he hasn't paid yet" ("no not quite, £40" is still no plain no). At "Has Jay paid?" only, the yes said back with the person, "yes he has", "yes jay has", "yeah they did", marks paid (`readSplitPaidReply`); the generic reader does not take it ("yes she paid" at "Undo the £12 on lunch?" is asked again: a first draft of this round read it there as the yes, and the before/after hunt table caught it).

Tests: `test/replyEdges.spec.ts` (31 of its cases fail on 5b5dbd4d).

Ordinary-reply table (215 everyday replies with extra words × 17 open items, the MR4a/MR5a harness): asked again 416 → 247 cells (11.4% → 6.8%), not counting the no at "How much a week should I plan on?" which correctly asks the amount. 96 of the 247 are the yes said back with a person ("yes he has", "yes he paid") at questions that are not about someone paying, kept unclear on purpose. The rest is by the earlier rounds' decisions: "that's fine", "it's fine", "i'm good", "not quite" alone and "ok that is fine" / "sure that's ok" (each can mean "no thanks, leave it"), "yes i think so" (a hedge), "yes 1" where the options are not "Yes / No".

Hunt table (MR5a and MR6a hunters plus 60 new ones aimed at this round, × 19 open items, 4,085 cells, before and after): the only cells that now apply something are the intended ones ("1 yes", "yes 1", "1 yes please", "2 no" where the options read "1 Yes… / 2 No…"). The first draft of this round also took "yes she paid" and "yes that was" as a plain yes everywhere (it undid the lunch at "Undo the £12 on lunch?") and "no not quite, £40" as a no plus a "£40 on quite" spend; both were taken out before commit.

## Open items (19 Nov 2026, after PR #347)

Branch `fix/assistant-open-items` from `feat/stash-assistant-product` @6e3fcb53. Every item the rounds above still listed as left open, rules only. No `package*.json` changes.

**Replies to questions**
- **Plain yeses the reader did not know:** "happy with that", "deal", "sounds like a plan", "let's do that", "go for it then" alone are plain yeses (`replyRead.ts` `ALONE_YES`). With "?" or a doubtful emoji they are not.
- **"one", "first", "the first one", "option one" at a read-back with no numbered options** ("Shall I save it?") save nothing: asked again once, then let go (M10 class A).
- **"1?" sent twice (MR7a B3):** asked again once, then let go in the item's own line, as a second unclear yes is (`route`, `letGoOnSecond`).
- **A verb after a nudge (MR8a B1):** "move it" with a nudge sent after the leftover offer gets "That question has closed…", as a bare "yes" there does; never "Just say yes or no" without the question.
- **A newer set-up question over a read-back (MR8a B2):** "1?" asks the newer question again and lets the read-back go in its line; a bare "1" answers the newer question and the read-back's line follows. Never dropped silently.
- **"Has Jay paid?" after its simpler second try (M7):** a bare "yes" is its yes (Jay marked paid); before, the second-try flag was read as "How much did Jay pay?" and the yes let the question go (`howMuch` on the flow).
- **An option's own words said back:** "yes it was a refund", "yes a refund", "a refund", "no it's income" answer "Was it a refund? 1 Yes, a refund 2 No, it's income", also after the 30-minute window (a sentence of their own). "no a refund", "yes a refund 🤔", "a refund?" answer nothing (`labelEcho`).
- **The "use my bank account?" offer (M6, M7):** "yes, and £48 dinner" is asked again once with the separate-spend line (it was: offer let go, the yes unsaid, the dinner logged); "👍 but no", "✅ ❌" are asked again once (it was: let go on the first reply).
- **A joined spend refused as maybe the item** ("yes and £15 on pizza" at a split): the line is "If that was a separate spend, send it on its own and I'll log it.", not how to change the amount.
- **A new split over an open split read-back (MR2b F1 a):** "I've let the £48 dinner split go, so it isn't saved." before the new question (not with a photo, whose reply already says it replaces).

**Spends and corrections**
- **"log it as £15", "put it down as £3"** change the last spend (it was a £15 spend labelled "as"); with nothing logged, one line.
- **"that's £20 on shoes"** is labelled shoes (it was THAT'S).
- **"make the dinner £20" with no dinner logged:** one line, nothing logged (it was a £20 "make dinner" spend). With a dinner logged it changes it, as before.
- **"the holiday was £15" just after "add £20 to holiday" (MR2b N12):** "That £20 went into Holiday, so it isn't a spend…": nothing logged (it was a £15 "holiday" spend).
- **"actually lunch was £15, and £3 bus" (MR2b N11):** the lunch changed (or its yes / no ask), then the bus logged; "lunch was £15 and £3 bus" with nothing logged logs both. It was the summed-amount menu. Only when the turn started with nothing open: at the correction ask itself the menu stays (a first draft logged a second lunch there; the hunt table caught it).
- **"no it was £60" after a split was saved (MR2b N14 e):** "That £48 is split with Jay… say 'cancel the dinner split', then split the new amount." Any other new amount gets an amount example ("the £48 was £60"), never "the £48 was food".
- **The undo question with a second identical spend logged (MR2b N14 b):** "Undo the £12 on lunch you logged at 12:01?", so it never stands for two (only when the times differ).

**Named days and dates (MR2b N14 f, g, F8)**
- "last christmas", "christmas 2025", "boxing day last year", "on nye", "5 march 2026", "the 3rd of november", "nov 8th" get that day's figure. "next christmas", "this christmas" still to come, "1st jan" to come get the honest line; "how much will I have by next Christmas" gets "I can't tell what you'll have by Christmas: I only see money that has already come in and gone out." (`askRead.ts` `periodOf`, `askWhole.ts` `PERIOD`, `askAnswers.ts`).

Tests: `test/openItems.spec.ts`. Kept tests changed, each with a comment: `ahrMergeM2.spec.ts` (the new split's let-go line), `ahrMergeM3.spec.ts` (the undo question's time), `ahrMergeM4Corrections.spec.ts` D ("the holiday was £15" now logs nothing).

Left as they are, by decision:
- "yes it's £45" / "yes make it £20" at "Do you mean the £12 on lunch? Reply yes to make it £15" change it to the amount the person said (their stated amount; undo is offered as for any change).
- "yes and £40 on a curry" at "Has Jay paid the £20?" marks Jay paid and logs the £40 (both said plainly).
- "k, spent £40 on dinner" at a dinner split logs the dinner and lets the split go, as "spent £40 on dinner" alone does.
- "that's fine", "it's fine", "i'm good", "not quite" alone, "ok that's fine", "yes i think so" are asked again (each can mean "no thanks, leave it", or is a hedge).
- "yes, also cancel netflix" at a set-up question skips it (the cancel rule).
