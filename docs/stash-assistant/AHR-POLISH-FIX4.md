# Stash Assistant polish, fix round 4 (18 Nov 2026, `feat/ahr-polish-fix4`)

Base: `origin/feat/ahr-polish-fix3` at affed043. Work only in `stash-assistant/` and `docs/stash-assistant/`. No model was used (scripted
models and rules only). No package or lock changes.

A machine restart cut off the first session. It had pushed:
- 7706ac80: items 1, 2, 6 and 9;
- 1db3771b: item 4;
- dc305e9d: unverified work in progress on item 3.

The resumed session reviewed all three. Items 1, 2, 4, 6 and 9 were kept. One regression in 7706ac80 was fixed (3628cb38, below). The
work in progress was kept, with one fix, and finished.

## Commits

| Commit | Items |
|---|---|
| 7706ac80 | 1 (H-1), 2 (H-2), 6 (M-1), 9 (M-4) |
| 1db3771b | 4 (H-4) |
| dc305e9d | 3 (H-3), work in progress |
| 3628cb38 | follow-up to item 1 (the goal date question) |
| 2aca753a | 3 (H-3), 7 (M-2) and the three-spend part of item 10 |
| 435eeb18 | 5 (H-5) and 8 (M-3) |
| 25d73153 | 10 |
| ad9af056 | 11 |
| 2ebe1339 | the sweeps |

## Per item

### 1. H-1: a way-out word lets an open question go first time

Changes:
- `src/brain/setupAnswer.ts:113` adds `WAY_OUT_WIDE`, and `:116` adds `wayOutWord`. Together they cover the flow's own `WAY_OUT` plus
  skip, nvm, never mind, later, drop it, move on, whatever, ignore that, forget it, stop asking, no idea, dunno, idk, leave it, not now
  and scrap that.
- `src/brain/router.ts:1196`: with a flow open (or "Reply yes to forget all of it." waiting), a way-out word is read as "never mind".
  Every flow takes that as its way out, so the question closes with one line.
- The re-ask in `say` (`router.ts:702`) fires at most once per flow. It sets the `notCaught` mark on the flow (`types.ts`, `FlowMark`).
  A second unclear text lets the flow go and is answered as itself, with the let-go line.

Follow-up (3628cb38). 7706ac80 read "skip" at "When do you want it by?" as a way out. That dropped the goal and broke 10 tests in
`corrections.spec.ts`. Now that question's own no-date answers stay answers (`GOAL_NO_DATE`, `router.ts:1185`). The list is widened with
dunno, idk, no idea and whatever.

`memory-fixes.spec.ts` had two fix-round-3 expectations that H-1 reverses ("forget it" re-asked a menu, and kept a goal's amount
question open). Both now expect the question to go first time, in one line, with no note forgotten.

Tests: `test/ahrPolishFix4.spec.ts` H-1.

### 2. H-2: the re-ask never stacks

Changes:
- `heldQuestionText` (`router.ts:3582`) returns the question without any "I didn't catch that." in front of it (`withoutNotCaught`,
  `:3611`).
- A clear "yes" after a nudge gets the plain question, never the not-caught line.

Tests: `ahrPolishFix4.spec.ts` H-2.

### 3. H-3: two spends log together only when each part is plainly a spend

The work-in-progress commit was reviewed. It went to the menu for "bought a £7 book and a £4 card", a fix-round-3 sweep row, because the
rules give "card" no label. Fixed with `partThing` (`spendFocus.ts:92`), which takes a label from the part itself.

How it works:
- `spendParts` (`spendFocus.ts:72`) splits two or three parts. Each needs its own figure and its own thing (`NO_THING`, `FOR_SOMEONE`).
- A text is never split when any part says: of it / of that / was / was for / for a name / a name's / this week / yesterday / lol jk
  (`NOT_SEPARATE`, `:53`). Those texts get today's menu, which offers the first figure on its own.
- `twoSpendsTurn` is at `router.ts:4270`. `copy.spendsLogged` lists three items.

Tests: `test/ahrPolishFix4Spend.spec.ts` holds the 40-row table (20 of each kind) and the reviewer's five ("never the sum").

### 4. H-4: a plain yes at the send read-back is never a cancel

Change: `sendMoneyTurn.ts:440`. A yes that the shared reader accepts but the strict `YES` does not gets the existing one-time "I need a
plain YES" re-ask. The strict YES rule for money is unchanged.

Tests: `ahrPolishFix4.spec.ts` H-4. Seven phrasings re-ask and then send exactly one payment. "yes send it to sam" and "yes but make it
£25" still send nothing.

### 5. H-5: corrections in their common forms

Changes in `src/brain/rules.ts`:
- `correctionMarked` (`:1871`) strips the words round a correction: no wait, wait, hang on, sorry, oops, my bad, correction: or
  actually before it; sorry, actually or my bad after it.
- `markedCorrection` (`:1889`) adds three forms:
  - "£15 not £12";
  - a bare "£15" with one of those markers ("correction: £16", "£15 actually");
  - "the <label> was £14 (not £12)" (`TxnCorrection` amount `label`).

In `findItem` (`router.ts:4879`), a label names the newest of the person's own spends with that label in the undo window.
- If no recent spend has that label, the text is not a correction: "the taxi was £22" is still a spend.
- If only an older one has it, nothing changes and one line says so.

Decision: outside the 24-hour undo window, every form changes nothing and says so in one line. It does not ask a yes/no question, which
keeps it fail-safe.

Tests: `ahrPolishFix4Spend.spec.ts` item 5. That covers 20 forms (16 new, 4 guards), four forms a day later, and the taxi guard.

### 6. M-1: the re-ask never fires inside a parked turn

Change: `say` skips the hook when `c.parked` (`router.ts:702`).

Tests: `ahrPolishFix4.spec.ts` M-1. Goal set-up then "banana phone" gives one outcome, and "1" then starts Bike as the reply says.

### 7. M-2: two spends never skip the bank-duplicate question

Change: `twoSpendsTurn` (`router.ts:4270`) runs `lookalikeFor`/`nearLookalikeFor` on each part.
- If one part looks like a bank payment, the other parts are logged and said first. That part then gets the usual "Is that the £12 Pret
  A Manger from your bank?".
- If two parts look like bank payments, the text is read as today: never two questions at once.

Tests: `ahrPolishFix4Spend.spec.ts` item 7, including a "yes" that leaves one payment.

### 8. M-3: a correction to a split's spend

Change: `fixItem` (`router.ts:4957`). An amount correction to the spend of a split that is still open changes nothing and says how,
using `copy/split.ts:265` `splitSpendFixed`: "That £30 is split with Jay, so I've left it as it is. To change it, say "cancel the dinner
split", then split the new amount."

Decision: refuse with a how-to line, rather than ask whether to change the split too. That never changes one without the other, and it
needs no new flow. Once the split is cancelled, the correction works.

Tests: `ahrPolishFix4Spend.spec.ts` item 8.

### 9. M-4: the re-ask never resurrects an old or superseded flow

Change: the hook re-asks only while `heldStillOpen` holds, which covers the flow's own clock and nothing newer having been asked
(`router.ts:702`).

Tests: `ahrPolishFix4.spec.ts` M-4 (72 hours later; a newer set-up question).

### 10. Spends lost or wrong

**A spend with a question, or with a goal top-up.** `spendPlusTurn` (`router.ts:4226`), wired at `:1519`, uses `sureSpendPart` (`:4204`)
and `cutsOf` (`spendFocus.ts:110`).
- A sure spend plus a question: the spend is logged with its usual reply, then the question is answered as its own message.
- A sure spend plus a goal top-up, in either order: the spend is logged, then the top-up is read as its own message with its usual goal
  handling. "saved £20 to holiday" is read as a top-up.
- Neither case ever offers a menu option that sums both.

**Three spends and "&".** Handled by `spendParts` (item 3).

**Someone else paid, or only looked.** `rules.ts:674` (`SOMEONE_ELSE_RE` `:654`, `LOOKED_RE` `:657`).
- "my mate spent £50", "jay paid £30 for dinner", "…but jay paid for it", "my sister covered…": nothing logged, one line (`copy`
  `notASpend` `someone_else`).
- "saw a £40 jumper I liked", "spotted…": nothing logged, one line (`looked`).
- These apply only where `otherDoer` reads nothing, so "Jo paid £12 for my lunch" keeps its "money between you" line.

**A would-be figure.** "was going to cost £50, ended up paying £42" logs £42 (`spendFocus.ts:17` `WOULD_BE`, and `focusSpend`).

Decision on the top-up: it needs no extra confirmation. A goal top-up has none on its own today, and it is only done when the text reads
surely as a top-up naming a goal.

Tests: `ahrPolishFix4Spend.spec.ts` item 10 (24).

### 11. Low

**Undo by label.** `UNDO_LABEL_RE` (`rules.ts:1772`) and `undoByLabel` (`router.ts:4655`) handle "undo the coffee" and "remove the
lunch".
- One of a two- or three-spend log goes on its own. A bare "undo" afterwards takes back the rest.
- If several spends match, one line asks which, by amount (`copy.whichToUndo`).
- If none match, "undo the tea" says it can't find that. "delete my account" is routed as before.

**The undo figure.** A re-asked undo question uses the current figure: `heldQuestionText` rebuilds it from the record ("Undo the £18 on
lunch?" after a correction).

**Gibberish.** `deflect.ts:96` `WELSH_LOOK`: w counts as a vowel only in Welsh-looking words. "sdfwkjhg", "wkjhgfd" and "qwkjhgfw" are
gibberish again. Llwchwr, Pwllheli and cwmbran are still words.

**Labels.**
- These are never the label: innit, bout, spnet, sepnt, too, by lunchtime (`rules.ts:177` `NEVER_LABEL`; the misspelt verbs are in
  `LABEL_VERB`).
- "spent £10 on lunch and saved £20 to holiday" logs LUNCH and does the top-up (item 10).
- A lottery, raffle or scratchcard ticket is Entertainment (`intents.ts:111`).

Tests: `ahrPolishFix4Spend.spec.ts` item 11 (16).

## Tests that fail on affed043 and pass on the branch

| Spec | Fail on affed043 |
|---|---|
| `test/ahrPolishFix4.spec.ts` | 33 of 40 (the other 7 are guards) |
| `test/ahrPolishFix4Spend.spec.ts` | 83 of 121 |

The 83 break down as:
- items 3 and 7: 26 of 49;
- items 5 and 8: 25 of 32;
- item 10: 17 of 24;
- item 11: 15 of 16.

The rest are guards.

## Sweeps (kept as tests: `test/ahrPolishFix4Sweep.spec.ts`)

| Sweep | Branch | affed043 | 6328dd37 |
|---|---|---|---|
| Consent sweeps of earlier rounds (`ahrPolishFix3Sweep` 40 consent + 20 quick yes, the attack specs, `ahrPolishFix4` sends) | all pass: 0 acted | | |
| 30 new way-out sequences (8 flows × way-out words, then a yes and a 1 that must save nothing) | 30/30 | 11/30 | |
| 20 unclear-then-clear (at most one re-ask, never stacked; a clear answer after one unclear text acts first time) | 20/20 | 14/20 | |
| 60 spend sentences (items 3, 5, 10) | 60/60 | 15/60 | 16/60 |

Regressions in the spend sweep: none. No row passes on either base and fails on the branch.

## Found and not fixed (pre-existing, outside this round's items)

**A goal pick is lost to an unclear text.** "Which goal should I cancel? / the £100 go into?" is kept for the very next message only, by
design (`goalAskTurn`). An unclear text lets it go with the not-sure line and no let-go line, so a "1" after that acts on nothing. Nobody
is trapped and nothing acts without a clear answer. The sweep rows u15 and u16 record this.

**Two cases still lose or mis-log.**
- "spent £10 last week and £5 on lunch" says the £10 is not today and does not log the £5.
- "got a £20 voucher and £5 cashback" logs £20.

Both are single-spend readings by the base rules. Neither is a two-spend log.

## Verification

- `npm run typecheck`: exit 0.
- `npx vitest run --testTimeout=60000`, unpiped: exit 0. 327 files passed; 13138 tests passed, 2 skipped.
