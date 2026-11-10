# Phase 4 report: understand people properly
Branch and commit: feat/stash-assistant-product @ b1df113a (this report is committed on top). Phase start bd3f6cfd (2,876 passed, 1 skipped).
Gates on b1df113a (keys unset, each run alone, no pipe): typecheck exit 0; vitest exit 0, 65 files, 3,501 passed, 1 skipped; e2e exit 0, sam/priya/jay/alex 0 problems each, guard.log 4 rejected replies; `out/` byte-identical to the phase start.

Note: the shared machine was heavily loaded at one point (load average ~35 from another session's iOS simulator); one full run had three 5-second timeouts. They passed alone and on a re-run; timing against the base commit showed no slowdown from the new code. No timeout was raised.

## Failed, parked
None.

## Tasks
| Task | Commits | Rounds | Final verdict |
|---|---|---|---|
| 4.1 what counts as a spend | 1711ab6d, 8e1ffd56, 5e4a1972, 51fd4b57, 9a3cbc86, 6dd87be4 | 2 rework rounds, Opus fixer, fresh reviewer, 1 follow-up, confirming reviewer's proven fix | PASS on the reviewer's proof (6dd87be4 not separately re-reviewed) |
| 4.2 undo and correct | 97369e8f, b31a3282, b1df113a | 2 rework rounds | PASS, no findings |
| 4.3 the number guard | 1711ab6d, 8e1ffd56, 5e4a1972, 68137d19, 8d1301e2, 10db518a | 2 rework rounds, Opus fixer, fresh reviewer, 1 follow-up, confirming reviewer's proven fix | PASS on the reviewer's proof (10db518a not separately re-reviewed) |
| 4.4 memory saves only real plans | 46c42ba2, 77e2b983, 5d2bdddb, b97d1add, 930ef6d6, ebac2f9b | 2 rework rounds, Opus fixer, fresh reviewer, 1 follow-up, confirming reviewer's proven fix | PASS on the reviewer's proof (ebac2f9b not separately re-reviewed) |

4.1 and 4.3 were built in parallel on disjoint files and committed together (1711ab6d); reviews and later rounds were separate.

### Task 4.1: what counts as a spend
- **Files:** `src/brain/rules.ts` (meaning-based not-a-spend check; one ordered amount decision `readAmount` with its rules as a comment table; `answersWaiting` + `namesNobodyElse`), `src/brain/router.ts` (not-a-spend replies; flows stamped with `at`, `flowSuperseded`, `OPEN_QUESTION_MS` = 30 min; no-model "what I can do" reply; shortfall flow), `src/brain/onboard.ts` and `src/brain/linking.ts` (shortfall question sent at the PLAN 8.2 point), `src/copy/replies.ts`, `src/money.ts` (a bare decimal written as a clock time is not money), `src/types.ts`, `src/scheduler/scheduler.ts` (two places stamp `at`).
- **Tests:** `test/sentences.spec.ts`, 232 tests: 54 should-log, 61 should-not-log, 11 should-ask rows, both currencies, plus meaning, window, no-model, shortfall and waiting-question tests. 142 of the 223 at 5d2bdddb failed on bd3f6cfd.
- **Defects found and fixed on the way:** the shortfall flow caught a newer question's answer; an old menu or goal confirmation caught "1"/"yes" hours later (logged £12, started a goal); "might go for a £20 meal" logged; "caught the 7.45 train, cost me £12" logged £7.45; "spent 12.50 on lunch, only £20 left" logged £20; "bought 4 for £12" logged £4; "bought lunch for £8, will spend £30 tonight" logged £30; "my salary is £2000 a month" / "Tesco pays me £200 wages" answered a waiting question about J SMITH and counted it as income.
- **Existing tests edited (judged forced, not weakening):** `router.spec` (gibberish split: no-model line vs menu with a model; flow `at`), `scheduler.spec` ("2" answered at 08:40 inside the 30-minute window; flow `at`), `memory-fixes.spec` (menus opened with "£12"), and one fixture prompt in the "it's my rent, £650" answer test (the real p2p question wording).

### Task 4.2: undo and correct
- **Files:** `src/brain/router.ts` (undo/correct step after the paused check; `UNDO_WINDOW_MS` = 24 h; `undoTurn`; correction flow), `src/brain/rules.ts` (`parseCorrection` only), `src/copy/replies.ts`, `src/types.ts` (`UndoChange`, `UndoRecord`, `UserState.undo`, `undoTurn`).
- **Behaviour:** "undo / take that back / that was a mistake" remove the newest change only, one line ("Removed: £12 on lunch."); "undo the one before" goes further back. "that's wrong" (alone, with "sorry", or with a fix) undoes and asks "What should it be?", and a bare amount or amount correction re-applies it. "that was rent, not spending", "make that £15", "the £12 was for food, not transport", "that was yesterday" change the most recent matching item, with old and new values. Acts directly only when nothing has happened since; otherwise names the candidate and changes nothing. Bank rows: category/kind only, never amount or day. Nothing older than the window or before the last Sunday review. A goal with money put in since cannot be removed.
- **Tests:** `test/corrections.spec.ts`, 163 tests, end to end through the router; 143 failed on ebac2f9b. No existing test edited.
- **Defects found and fixed:** "that's wrong of him" deleted the last spend; undo/corrections acted on stale records after other turns; "not transport" ignored when choosing the item; the 24-hour window counted by day; the answer to "What should it be?" was thrown away; "delete my holiday goal" took a top-up back out.

### Task 4.3: the number guard
- **Files:** `src/brain/guard.ts` (rewritten), `src/brain/context.ts` (`figureMeanings` on both rounded and exact forms; `allowedDates`; `dayWords`; `memoryLinesForPrompt`), `src/brain/prompt.ts`, `src/types.ts` (`ChatContext` fields), the afford branch of `src/brain/router.ts` (figures tagged "fits"/"doesn't fit", "left"/"over"; a doesn't-fit ask never reaches the model).
- **Behaviour (the eight holes):** currency compared (₦ vs £, every foreign currency sign and word); no number passes by size (counts only from the engine, judged by count nouns); spelled numbers, half/double, zero, Unicode digits and fractions; amount spellings ("£12:50", "12 pounds 50", "12 quid"); meaning flips (left/over, under/ahead, saved/spent, can/can't afford, negated or asked or hedged claims rejected, figure-less over/under/room claims checked against the week); made-up weekdays, dates, d/m dates, times ("at 3", "by 3", "11 o'clock", noon, midnight), tomorrow/tonight; memory lines to the model use words ("Fri"); more than three sentences rejected (`MAX_REPLY_SENTENCES`).
- **Tests:** `test/guardHoles.spec.ts`, 76 tests; 45 failed on bd3f6cfd at 5d2bdddb.
- **Existing tests edited (judged forced):** `guard.spec` (contexts now supply the counts and dates they use), `memory-providers.spec` (ISO date → "Fri"), `memory-fixes.spec` and `memory-product.spec` (wordy fixtures cut to three sentences; "£777" checks now assert the reason, stronger), four router-level afford tests (now "no model call, template sent").

### Task 4.4: memory saves only real plans
- **Files:** `src/brain/memory.ts` (`isGoingTo`; past, negation, cooking/hosting/watching at home, hedges, other people's plans; `cancelOnly` inside flows; `ownWords()` for call-offs; `noForMeOccasion()`), `src/brain/memoryTurn.ts`, `src/copy/memory.ts` (new list wording), `src/engine/questions.ts` (`formatExact` in the transfer question), `src/bank/sync.ts`, `src/brain/linking.ts`, `src/types.ts` (`ambiguousMerges` removed).
- **Tests:** `test/memorySentences.spec.ts`, 142 tests (24 saves, 40 not-saves in the table, plus call-off, flow, "no X for me", named-person and promised tests); 56 of 129 at b97d1add failed on 8e1ffd56.
- **Defects found and fixed:** call-offs ignored while a flow was open; "no starter for me at dinner friday" cancelled the dinner; capitalised occasion words and "Me" read as other people (call-offs ignored); a message naming someone else blocked the person's own call-off; "No worries, drinks for me friday then" cancelled the plan; "no drinks for me friday, I'm driving" cancelled the night out.
- **Existing tests edited:** `memory.spec` (wording), `bankSync.spec` / `bankSyncHardening.spec` (`ambiguousMerges` counts replaced by kept/added/merged behaviour checks; equal or stronger).

## Acceptance checklist
- "£650 is my rent", "my bonus is £500", "my rent went up to £700", "see you at 8.30", "I worked 20 hours last week", an answer to a question just asked: **none logged** (4.1, `sentences.spec`).
- 40+ more everyday sentences, half log, half not: **done** (4.1, 126 rows).
- Undo, "that's wrong", "that was rent, not spending", change an assumed item, each confirmed in one line: **done** (4.2, `corrections.spec`, end to end through the router).
- "1" answers only an open, recent question: **done** (4.1).
- Number guard: currency, small whole numbers, spelled numbers, "£12:50", sign/meaning flips, made-up dates: **done** (4.3, a test per hole).
- No-model useful reply: **done** (4.1).
- Shortfall question sent: **done** (4.1, PLAN 8.2 point).
- Memory saves only plans being made; the two "This run" review notes ("drinks were £25 last friday"; goal name "party on saturday"); past text never a plan; a flow's answer never a plan; "holiday in june cost me 900" not logged as today: **done** (4.4).
- Memory lines to the model in words: **done** (4.3).
- Bare "forget it" deletes nothing: **done** (4.4).
- Section 8: three-sentence cap **done** (4.3); "To remove one, say forget and what it is." **done** (4.4).
- `bank.ambiguousMerges`: **removed** (4.4). Transfer question shows £150.50 exactly: **done** (4.4).

## Not done or not verified
- No live model call was made (by rule). The guard is tested against a fake model and the contexts the real code builds.
- 4.1, 4.3 and 4.4 each ended on a confirming reviewer's fix, proven by that reviewer on a scratch copy with the full suite green and applied exactly by the fixer; those last commits were not reviewed again by someone else.

## Dependency changes
`git diff bd3f6cfd -- stash-assistant/package.json stash-assistant/package-lock.json`: none.

## Questions for the owner
1. `OPEN_QUESTION_MS` = 30 min: a bare "1"/"yes" only answers a question asked in the last 30 minutes (a "2" to the 08:30 reminder at lunchtime is just noted).
2. Shortfall question: should "1 Yes" ask for an amount? It repeats the welcome's first sentence; drop it?
3. "Not a spend" replies log nothing (e.g. "£650 is my rent"). Should they offer to note a bill instead?
4. `UNDO_WINDOW_MS` = 24 h. Bank rows dated yesterday cannot be corrected by text (bank rows often arrive a day late). Change?
5. "that's income not spending" only takes the item out of spending. Ask what it was?
6. "hosting a party" and "probably going out friday" save nothing. Should they?
7. "no drinks for me saturday" after a plain "going out saturday": kept (only a Drinks plan is cancelled). OK?
8. When an item doesn't fit, the model is never asked; the plain line is sent ("That's more than the £10 you've got left this week…"). It names only what is left, not the price or the over amount. Reword?
9. `MAX_REPLY_SENTENCES` = 3.

## Accepted limits in the unsafe direction (identical to the phase start unless marked)
1. Savings, refunds, money received and balances still log as spends: "I saved £50", "put £20 aside", "returned the jacket, £50 back", "sold my bike for £100", "won £50", "my balance is £340", "I've got £50 in cash", "took out £50 cash", prices quoted ("tickets are £40 each").
2. Unit price logged instead of the total ("3 coffees at £2.50 each" logs £2.50); only the first of two spends ("a £2 coffee and a £3 cake" logs £2); "paid with a £20 note, got £4 change" logs £20.
3. "yesterday" / "last night" spends are logged under today.
4. A bank row that arrives with no Stash message does not count as "something happened", so "undo" still acts on the earlier cash log (and names it).
5. Undo does not take back a shared category-library vote; a pending bank row that settles drops a "not spending" correction (counts as spending again).
6. Guard: a right value attached to the wrong thing passes when both come from the engine ("Payday is 2026-11-13" when 13 Nov is the night out); scope swaps ("£32 left this week" when £32 is today's); "today"/"tonight" always allowed; day phrases without a date ("this weekend") unchecked; long-tail foreign currency words ("230 livres").
7. Memory: lower-case names ("jo is going out saturday") still saved as the person's plan; "Jo cancelled drinks friday" cancels the person's own plan.

## Risks the next phase should know about
- **Phase 5:** STOP/START must run before the undo/correct step and the not-a-spend step (inside `route()` in `src/brain/router.ts` the undo/correct step now runs right after the paused check, before the pending "yes", memory, open flow and dispatch; check where the trial and linking hooks sit before relying on the order). "Delete my data" must also clear `UserState.undo`, `undoTurn`, correction flows and memory items. A "cancel" text must not be read as a call-off of a plan or as "undo".
- **Phase 6:** analytics `question_answered` should count the waiting-question answers (`answersWaiting`) and the correction flow; never log the sentence. The guard log stays in the store (task 3.3).
- **Phase 7:** PLAN.md must describe: the 30-minute answer window, the not-a-spend replies, undo/correct with the 24-hour window, the afford rule (no model when it doesn't fit), and memory's "going to it" rule.
- **Test runtime:** 65 files, ~15 s wall; the scenarios test stays near its 5 s limit under load.
