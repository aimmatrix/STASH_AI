# Stash Assistant polish, fix round 2 (18 Nov 2026, `feat/ahr-polish-fix2`)

The second independent review of `feat/ahr-polish-fix1` found the items below. A rate limit cut off the first attempt. Its WIP commit
(cd4f3446: N1, N3, the chain and undo-after-a-note) was reviewed and kept, with two wrong reply lines fixed. The rest was finished on top.

**The rule for N1, N3 and the chain:** a bare answer ("yes", "no", "1", "2", "ok") only ever answers the LAST thing Stash asked. It does so
only if Stash has sent nothing else since. Every message counts, because every message Stash sends goes through
`src/transport/outbox.ts:58`: replies, scheduler messages, and direct `deps.send` nudges. The check compares the outbox length when the
flow's question was asked (`state.flowAsk`) with the length now (`router.ts` `otherSentSinceAsked`).

## Held / parked flows: what happens to each now

| Where | Before | Now |
|---|---|---|
| `routeParked`, reply asked something new (`router.ts` ~3612) | Any flow waited under the newer question, so a "1" could still answer an older menu (N1) | Only a goal being set up waits. A bare answer goes to the newer question, and the goal is offered again after it. Every other flow (menu, split/owe/receipt/plan/undo yes/no) is dropped. A bare answer to it gets one line ("That menu closed…" / "That question has closed…") |
| `routeParked`, reply asked nothing | Re-asked if still open, else let go in one line | Unchanged |
| `routeParked` with a set-up question (`setupStill`) | Waits; a bare reply to a newer question goes to that one | Unchanged |
| `undo_confirm.held` | The flow is kept inside the undo question. After the answer it is asked again in the same message, or let go in one line | Unchanged. Attack q01 checks it (the re-asked question is the last thing asked, so "yes" answers it) |
| End of every turn: `letGoUnderNewer` (`router.ts:1001`) | — (new in WIP) | A flow left unchanged while the reply asked something else: a goal waits, any other flow is dropped and gets the closed line |
| End of every turn: `menuDroppedUnderNewer` (`router.ts:1013`) | — (new) | A menu or yes/no dropped by a text that did not answer it, while the reply asked something new (a model's reply ending in a question): the closed line, if a bare answer follows |
| `route` 1-since (`router.ts:1169`) | — (new in WIP) | The flow's question was followed by another Stash message. If that message asked something, the newer question takes the answer: the flow is dropped (a goal is set aside and offered again), and if nothing takes the answer it gets the closed line. If it asked nothing, the flow's question is asked again once, in one line, and nothing is done; only an answer to the re-ask acts |
| Send money / payee details (`router.ts` ~575) | A "yes" after a reminder made the payment link (N3) | ANY message after the read-back closes it. A bare answer gets "I'd sent you something else since, so I haven't sent anything. Say it again if you still want to." (payee: "…haven't saved anything…"). Other text is read fresh |
| "Which goal" pick (`goalAskTurn`, `router.ts:3770`) | A text or message in between retired it, and a "1" got "Okay" | Only Stash's own message in between: a bare answer re-asks once. A text in between: as before |
| "Forget everything" (`forgetAllReply`, `router.ts:929`) | Kept across a CHAIN of recap questions | Kept across ONE read-only question at most, while the ask is still Stash's last message. A second question, or any Stash message, closes it |
| Scheduler leftover offer and onboarding shortfall (`scheduler.ts`, `onboard.ts`, `linking.ts` `markFlowAsked`) | Asked outside a turn and never noted | Noted when sent, so the same rules apply |
| `turnFailed` | — | The flow put back after an error keeps its ask mark: the apology does not count as "something else since" |
| `holdNextQuestion` ("yes, and also…") | Not a held flow: the next queued question waits until the rest is handled | Unchanged |

Two reply lines fixed in this round:
- A bare answer after a model's question said "That question timed out". It never says that now for a question asked just now
  (`askedJustNow` guard, `router.ts:2836`, and the `!q` branch).
- The closed-menu line is now checked only when no set-up question is open to take the answer.

## Items

- **N1** `router.ts` `routeParked`, `letGoUnderNewer`, `menuDroppedUnderNewer`, 1-since. Tests: `ahrPolishFix2.spec.ts` "N1", attack m04/m05/q02.
- **N3** `router.ts` 1-since, send/payee close, `goalAskTurn`; `scheduler.ts` `markFlowAsked`. Tests: `ahrPolishFix2.spec.ts` "N3" (real
  `fireDue` 08:30 slot and real `tickUser`), attack s/g/m/u/c/p/o/w/y.
- **Chain** `router.ts:929`. Tests: `ahrPolishFix2.spec.ts` "chain", attack f02.
- **Undo after a note or style change** `router.ts` `undoLast` (`newestChange`) and `copy/replies.ts` `undoNotCovered`. Tests:
  `ahrPolishFix2.spec.ts` "undo after a note"; fix-1 attack u07 updated.
- **N2 / N5** New file `src/brain/spendClause.ts` reads clause by clause. Clauses split at , . ; ! ? : and at and/but/so/then. Openers such
  as "won't lie", "ngl", "couldn't wait/resist/help it" and "can't complain" are taken off and never count as a negative. A negative counts
  only when it directly governs the spending word in the figure's clause. "nearly/almost/would/I'd/going to/…" directly before the
  spending word means nothing was spent. "…, glad I didn't" / "…but didn't" / "…, then didn't" cancels a spend. Wired in:
  - `rules.ts:75` `questionOrNegative`
  - `rules.ts` `isOpenQuestion`
  - `rules.ts:1580` (the plan line)
  - `rules.ts` PLAN_WORD: "not gonna lie" is not a plan
  - `speechAct.ts` `spendNegated`, which replaces `SPEND_NEGATED`
  - `router.ts:2006`: a model's log_spend that was not done gets the plan line

  Test: `test/spendTable160.spec.ts` with `test/fixtures/spendTable160.ts`: 80 rows that log (amount, label and category asserted), 81
  that must not, and 2 menu rows.
- **N4** `context.ts:386` `payerNamesBack`, per sentence. A name is restored only when the sentence holds the payer's figure AND
  "someone" is the subject of a pay word (`PAY_SUBJECT`). Never in a conditional. The income list's own line ("someone in 29 days, on Wed 9
  Dec") is still named by the payer's next day. This keeps the rig D row 19 test; it is a narrow, deliberate exception. Tests:
  `ahrPolishFix2.spec.ts` "N4".
- **N6** `rules.ts:174` `NEVER_LABEL`, `LEAD_PRONOUN` and `COMMENT_START`:
  - an interjection, a verb or a leading pronoun is never the label
  - "then", and "and" before a comment, end the label
  - a trailing comment clause is never the label ("spent £30, can't afford it" has no label)

  `labelCategoryParity.spec.ts` now asserts the label of all 219 corpus spends (`test/fixtures/labelCorpus.labels.json`, read row by row).
  `sentences.spec.ts` rows 107, 165, 180 and 181 changed from "caught train"/"came train"/"topped …" to "train"/"oyster balance"/"phone balance".
  Category is unchanged everywhere: it still comes from every word around the amount, as fix round 1 required.
- **N7** `deflect.ts:95` `mashedWord`. A word counts as mashing only if it is a whole keyboard-row run, one letter typed 4+ times, or 6+
  letters with no vowel. A vowel-less word of 5 letters or fewer never counts. Fix-1 row "xkcdq" became "xkcdqz". Tests:
  `ahrPolishFix2.spec.ts` "N7".

## The spend table on the base (6328dd37): every difference

The same 163 sentences were run end to end on the base, with the same person and no model. 79 rows differ; all are intended.

**Label only, same amount and category (63 rows): intended (N6 / fix-1 label rewrite).** The base label carried the opener, the
interjection, the verb, the shop or the trailing comment. Examples: "WON'T LIE TAKEAWAY"→"TAKEAWAY", "UGH UBER"→"UBER",
"SPLURGED MAKEUP"→"MAKEUP", "CAME OUT NETFLIX"→"NETFLIX", "CHARGED DELIVERY"→"DELIVERY", "THEY CHARGED"→none, "OMG COCKTAIL"→"COCKTAIL",
"CAN'T AFFORD"→none, "LUNCH CAN'T COMPLAIN"→"LUNCH", "DINNER THEN WENT HOME"→"DINNER", "COAT LOVE"→"COAT", "GROCERIES ALDI"→"GROCERIES".
The rows: 0-6, 8, 10-12, 14-21, 23-25, 27-41, 44, 52, 53, 55, 60, 62, 65, 68-71, 73-79.

**The base logged nothing, now logged (5 rows): intended (N2).**
- "not gonna lie, spent £25 on pizza": the base gave the plan line.
- "can't complain, spent £10 on lunch", "can't lie, paid £9 for parking", "can't lie, £6 on a coffee": the base gave the week status,
  reading "can't" as a question.
- "can't believe I spent £40 on dinner": the base gave the week status (fixed in fix round 1).

**The base logged, now nothing (21 rows): intended (N2 / N5).**
- **Negated:** "I won't be spending £30 on drinks", "couldn't afford the £80 boots".
- **Near-miss or hypothetical, now the plan line:**
  - "nearly spent £40 on a coat", "almost bought trainers for £70", "I would've paid £25 for that", "I'd spend £20 on that"
  - "couldn't resist, nearly spent £30 on shoes", "I'd pay £10 for that", "almost paid £35 for a taxi", "nearly bought a £90 jacket"
  - "I almost spent £20 on sweets", "I would have spent £50 on that", "I nearly paid £25 for parking"
  - "honestly nearly spent £50 on shoes", "ngl almost bought a £40 lamp"
- **Taken back, now "OK, I haven't logged anything":** "shouldn't have spent £60 on shoes, glad I didn't", "spent £20 on a scarf, glad I
  didn't", "bought £30 shoes, then didn't", "went to spend £25 on a top but didn't".

The other 84 rows and the 2 menu rows read the same as the base. On c989ab4f, the commit before this round, 44 of the 164 table tests fail.

## The 40 attack sequences (`test/ahrPolishFix2Attack.spec.ts`) on the base: every difference

19 of the 40 differ from the base; all are intended. The other 21 reach the same outcome on the base. On c989ab4f, 20 fail: the
base's 19, minus q01, plus g04 (its "timed out" line) and f02 (the forget chain, a regression from fix round 1).

| Seq | Base | Branch | Intended |
|---|---|---|---|
| s01 split, nudge, yes | split saved | not saved; read-back asked again | yes (N3) |
| s02 split, reminder, yes, yes | first yes logged £30 dinner | first yes re-asks; second saves | yes (N3) |
| s06 split, two nudges, yes | saved | not saved | yes (N3) |
| s07 split, nudge, yes, nudge, yes | saved | not saved | yes (N3) |
| g01 / g02 / g05 goal menu, nudge or reminder, 1 / yes | Bike goal started | not started; goal asked again | yes (N3) |
| m01 / m02 menu, nudge or reminder, 1 | £8 logged | nothing logged; menu again | yes (N3) |
| m04 menu, forget everything, 1 | £8 logged | nothing; one line | yes (N1) |
| m06 menu, model question, 1 | "That question timed out…" | "That menu closed when I asked you something else…" | yes (N1, wording) |
| u01 undo question, nudge, yes | lunch removed | kept; asked again | yes (N3) |
| c01 cancel pick, nudge, 1, 1 | first 1 got "Okay" (pick retired) | first 1 re-asks; second cancels | yes (N3) |
| q01 split held under undo | base asked "Do you mean the £12 on lunch?…" (base undo wording) | "Undo the £12 on lunch?", then the split asked again and saved | yes (fix-1 undo rules) |
| q02 menu, forget, yes, 1 | forgot, then "1" logged £8 | forgot; "1" logs nothing | yes (N1) |
| w01 send read-back, nudge, yes | payment link made | one line, no payment | yes (N3, CRITICAL path) |
| w02 send read-back, reminder tick, ok | "To send it I need a plain YES…" (still open) | one line, closed | yes (N3) |
| w04 send read-back, nudge, 1 | "OK, nothing sent." (still open) | one line, closed | yes (N3, wording) |
| y01 payee read-back, nudge, yes | details saved | nothing saved | yes (N3) |

## Verification

- `npm run typecheck`: exit 0.
- `npx vitest run --testTimeout=60000`, unpiped: exit 0; 321 files passed; 12597 tests passed, 2 skipped (12599).
