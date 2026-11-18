# Stash Assistant: fix round 5 (Y5) hand-back

Branch `feat/ahr-polish-fix5`, from `origin/feat/ahr-polish-fix4` (630b6adb). Fixes the YR4 review (`ahr-briefs/reports/YR4-report.md`).
Rules only and scripted models; no live model. No package.json or lock change (`git diff 630b6adb -- '*package*.json'` is empty).

All eight blockers are done and pushed, each green on the full suite before its commit. Four lows are done too: L2 went in with H1; L5 and L7 and "someone got me…" are in 30eb7dbb.

## Gate (final head)

- `npm run typecheck`: exit 0.
- `npx vitest run --testTimeout=60000`, unpiped: exit 0, **329 files passed; 13,621 tests passed, 2 skipped**.
  - That is 483 more than fix4's 13,138.
  - The new specs are `test/ahrPolishFix5.spec.ts` and `test/ahrPolishFix5Ask.spec.ts`, 484 tests between them.
  - The harness is `test/support/fix5Play.ts`: the YR4 reviewer's harness, which adds hours, bank payments, extra goals and private mode.

## Commits

| Item | Commit |
|---|---|
| C1 | 49344290 |
| H1, M2, M5, L2 | f5b0c554 |
| H2, H4, M3 | 3e1fbc5a |
| M6, L1 | 2157fe32 |
| M1 | 83ace311 |
| M4 | e8c4c088 |
| H3 | 525f8186 |
| Lows | 30eb7dbb |
| This doc | the last commit |

H2 and H4 share one commit. They use the same don't-know reader and the same line of `route()`, so splitting them would have meant committing a half-built reader.

## Per item

### 1. C1: undo by label matches whole words only

**What changed** (`src/brain/router.ts`):
- `sameWord` at :4777 matches the word itself or a plural either way (coffee/coffees, bus/buses). It never matches a prefix or a substring.
- `undoByLabel` at :4787 uses `sameWord` on the spend's label and description tokens.
  - One hit: that spend is removed.
  - Several hits: it asks which, using the existing `whichToUndo` line.
  - None: "I can't find that to undo, so I haven't changed anything."
- "remove/delete the …" with no hit used to be routed as before. Now it also says it can't find it whenever a word near-misses a recent spend ("remove the bar" with the barbers logged).
- No near-miss falls through to a plain undo.

**Tests** (`C1` block):
- `sameWord` positive and negative tables.
- 23 near-miss rows: train/trainers, bar/barbers, bus/business cards, sand/sandwich, car/carpet, tea/teapot, book/bookshelf, apple/pineapple, hot/hotdog, cab/cabbage, pen/pencils, gin/ginger beer, art/artwork, lunch/lunchbox, pass/passport photos, bag/bagel, ham/hamburger, bar/crowbar, water/watermelon, phone/headphones. Some are with another spend logged; one is a three-spend text.
- Two spends with the same label: asks, and a later "yes" removes nothing.
- A bank payment with that name is never removed.
- A spend outside the window is not removed.
- 6 whole-word and plural positives.

**Sweep:** 30 near-misses, **0 wrong removals**.

### 2. H1, M2, M5 (and L2): a new amount changes only the last thing logged today

**The rule.** An amount correction changes a spend only when both of these hold:
- the spend is in the LAST change: nothing else logged or changed since;
- that change was made today, in the person's day.

`lastChangeToday` (router.ts :5033) builds that set:
- It covers a spend, two or three spends logged together, an amount edit, or a split's spend.
- It also covers the two records one turn leaves when "£12 lunch and £5 coffee" raises the bank question. The `withNext` flag is set at :4425; the type is in `types.ts`.

**How each form is read** (`findItem`, :5063):
- The label form ("the lunch was £14") matches by whole word (`sameWord`).
- The amount form ("£15 not £12") matches by amount.
- Several matches in the last change: one line asks which (`whichAmount`). Nothing changes.
- Nothing matches, and the sentence does not say it is a correction ("the lunch was £14"): it is routed as it would be without the reader. Usually that is a new spend today.
- Nothing matches, and the sentence does say it is a correction ("…not £12", "sorry £15", "actually £15"): one line names the spend it found, for example "That £12 on lunch isn't the last thing you logged today, so I haven't changed anything." (`onlyLastToday`). This fixes L2: it never says "I can't find one" when there is one.
- A bank payment with that amount gets the bank's line, as before.
- The bare forms ("make that £15", "actually £15") keep their `isLastThing` rule, and now also need the change to be today.
- The answer to "What should it be?" (the redo flow) is pinned to the payment just put back (`fixItem(…, pin)`), so the today rule does not block it.

**Scope decision.** Only amount corrections follow this rule. Category, kind ("that was rent") and day corrections keep the whole undo window. Without that, a bank payment could no longer be marked rent the next morning.

**M2.** `performUndo` 'spend' at :4855 now builds its line from the live payment. "undo the lunch" after "actually it was £15 not £12" says "Removed: £15 on lunch".

**M5.** These now correct the last spend under the same rule (`src/brain/rules.ts`):

| Text | Reader |
|---|---|
| "nope £14" | `nope` added to `CORR_LEAD` |
| "actually it came to £16" | new "it came to / cost £X" form, :1807 |
| "lunch was actually £15" | `LABEL_ACTUALLY_RE`, :1906: no "the" needed when "actually" or "really" is there |
| "it was £14 actually lol" | `LAUGH_TAIL`, :1887: the laugh is taken off and marks nothing |

**M1 follow-on.** "the coffee was £6" names one spend of the last change by its label, so it is read as a correction even while the bank question waits (`namesLastSpend`, :5016). It used to log a second coffee.

**Old tests changed** (the new rule is deliberately different from these):
- `corrections.spec.ts` "it was £15 not £12 changes the £12 one, not the newest" (lunch, then coffee): now nothing changes and the lunch is named.
- `corrections.spec.ts` "a day past the window": the line now names the £12 lunch (L2).
- `corrections.spec.ts` "a minute inside the window": that is the next day, so the amount is refused and a category is still applied.
- `ahrPolishFix4Spend.spec.ts` "once the split is cancelled, the spend can be corrected": the cancel is a change since. Nothing changes; the split's own line already says to split the new amount.

**Sweep.** 30 correction texts × 5 situations = 150 rows, in the `H1 + M5` block:

| Situation | Result |
|---|---|
| Same day, the last thing | **30/30 change the lunch to £15** |
| Same day, a top-up since | 0 changes (goal top-up kept) |
| Logged yesterday, 23 h ago | 0 changes |
| A split's spend | 0 changes (split intact) |
| A bank payment | 0 changes |

Negative table (14 texts parse as no amount correction): "actually £20 on taxi", "£15 actually on drinks", "it was £14 at tesco", "lunch was £15", "nope", "the bus was late", "lunch was actually great", "oh and £4 on cake", "wait £3 on coffee too" and more. The first three after a lunch leave it at £12.

YR4 correction table: **15/15** (fix4: 11/15).

### 3. H2: ways out at the goal's "By when? … or SKIP" mean no date

**The rule.** Only an explicit cancel drops the goal (`GOAL_DATE_CANCEL`, router.ts :1195): cancel, cancel it, scrap it, drop it, never mind, forget it, leave it, no goal, 3. Every other way out or don't-know means no date and the goal goes on:
- in `route()`'s way-out conversion, :1214;
- in the date handler;
- in `plainAnswer` (setupAnswer.ts :196), so it is never parked;
- in `dateWayOut` (:1339 / :3710), which covers "stop asking".

The reviewer's eight cases ("skip for now", "nah skip", "skip it please", "idk lol", "dunno mate", "doesn't matter", "not bothered", "ask me later") and "stop asking" now get the read-back. A "1" then starts the goal.

"forget the goal" with other goals running is read by the goal-cancel step as "Which goal?…, or 'cancel' to stop setting up Bike". That asks, so I left it.

**The audit** (`test/ahrPolishFix5Ask.spec.ts`; the table is in the spec's header comment). Each question kind, what its own wording invites, and what a way out does:

| Question | Way out or don't-know |
|---|---|
| Set-up "What is it? Reply 1…, or SKIP" | Skipped; a don't-know is asked again once first (H4) |
| Goal date | No date, the goal goes on |
| **Owe "today, this week, or no rush?"** | **No rush, the owe goes on** (`OWE_CANCEL`, :1194; route :1212). Before, "whatever", "skip", "dunno" dropped the owe that had just been confirmed with "Got it". Only cancel, never mind or forget it drop it now. |
| Goal name, goal amount | Let go; nothing was saved |
| Split read-back, goal read-back, menu, undo, forget-all, owe read-back, which goal to cancel, which goal to top up | Let go; nothing saved |

A don't-know ("not sure") is now a way out of a flow too (:1214). Before, it got "I didn't catch that" and the flow stayed open.

The goal read-back's own reader lists "later" as an answer (for a "use a later date" option no prompt offers any more). A way out there lets the draft go, as in fix4. Nothing is started.

**Sweep:** 10 flow questions × 12 words = 120 rows, plus 12 owe rows and 21 goal-date rows. **0 answers thrown away, 0 options picked.** After each, a "yes" and a "1" act on nothing.

### 4. H4 + M3: a don't-know is never an option pick

- `SOMETHING_ELSE` (`src/engine/answers.ts` :47) no longer holds "not sure / don't know / dunno / no idea". "dunno" was option 3, and it cut the week by £30.
- `matchFreeText` returns null for any plain don't-know (`DONT_KNOW_ANSWER`, :46). "no idea" was a "no" for every yes/no kind.
- **Grep result:** these were the only places where an unclear word maps to an option. The basket's `NO_LIST` "dunno" means "no list", not an option.
- **At a set-up question** (`setupWayOut`, router.ts :3688; called at :1324):
  - A don't-know is asked again once, with one line of help: "No problem. Pick the closest, or SKIP and I'll leave it out. … Reply 1 for…, or SKIP." (`interrupt.setupDontKnow`). The question's `dontKnowAt` records it; it is carried over in `engine/questions.ts`.
  - The next don't-know lets it go.
  - A way out ("later", "whatever", "doesn't matter", "skip for now", "ask me later", "not bothered", "nvm") lets it go first time.
- **Decision:** the brief lists "idk" both as a don't-know (H4: ask again once) and as a way out (M3: let go). I applied H4 to every don't-know. "idk" is asked again once, then let go.
- **Old expectations changed:**
  - `answers.spec.ts` row `p2p_in "dunno" -> 3` removed (that was the bug).
  - `splitPaid.spec.ts` "not sure really" at "How much did Jay pay?" now gets the flow's own let-go line instead of "leave that out". Nothing changes either way.

**Sweep:**
- 8 don't-knows × first and second time.
- 9 ways out.
- `matchFreeText` for 11 question kinds × 11 don't-knows.
- **0 options picked, 0 rules changed.**

### 5. M6 + L1: "saved £X to <goal>" is one reading

- `savedToGoal` (router.ts :4276): "saved £X to / in / into <words>" is read as "add £X to <words>" only when `resolveGoal` finds a goal of theirs. It is used both alone (route :1221) and next to a spend (`sureTopUpPart`).
  - An exact name adds at once, as "add" does.
  - A near name asks, using the existing "Add £20 to Italy holiday? Reply yes or no."
  - No goal: no top-up, and never "I can't find that goal" (L1).
- Next to a spend, "save £30 to holiday" (present tense) is still a top-up, as in fix4. Alone it is not, because "save £400 for a holiday" starts a goal.
- **L1** (:4375): a spend plus a "saved £X …" that names no goal logs the spend alone with its own label. "spent £40 on shoes and saved £20 in the sale" gives £40 SHOES (the bases gave "shoes saved sale").
- **Decision:** "for / towards" are not top-up words. "saved £20 for the bike" stays unread, which is the narrowest choice.

**Tests:** 4 exact rows, the near-name ask alone and with a spend, and a 10-row negative table.

### 6. M1: the bank-duplicate re-ask is the question alone

`heldQuestionText` (:3625) gives `same_payment` only its question sentence, "Is that the £12 Pret A Manger from your bank?".

**Tests:** after a nudge, the reminder tick, "undo the coffee" and "the coffee was £6", a "yes" gets exactly that line. A single-spend re-ask after an unclear text is the question alone.

### 7. M4: no summed menu option

`readAmount`'s M1 and M2 readings now carry their two `parts` and a `summed` flag. When either of these holds:
- the second figure is part of the first (`PART_OF_WHOLE`, rules.ts :1181: "of it / of that", "my share", "was mine", "including", "within that");
- a question is open (`hasContext`);

the menu offers the two parts (:1677). With three or more figures it asks instead.

| Text | Menu now |
|---|---|
| "dinner was £60, my share was £30" | £60 / £30 (was £90 / £60) |
| "spent £30 on drinks and £10 of it was mine" | £30 / £10 |

The each-price total (E1, "3 coffees at £2.50 each") is unchanged. Two plain spends with nothing open still log both.

### 8. H3: a spend said with a question is never lost

**With a question open** (`spendWithOpenQuestion`, :4314; called at :1302 before the open-item block):
- A sure spend plus a question, or a sure spend plus a top-up (either order), is handled like this:
  - Only the spend part goes through `routeParked`, exactly as a text of its own while that question is open: same checks, same bank question, same reply.
  - The reply carries one more line (`ctx.tailNote`, appended in `say`): "Send your question again on its own and I'll answer it." For a top-up it is "To put money in a goal, send that on its own too."
  - The open question is asked again last, under the existing rules for it.
- The open question is never answered by the text, and the question or top-up part is never acted on.
- If logging raises the bank question, that newer question wins, as for any spend.

**With nothing open:** spend-plus-question part (a) also takes a top-up said as a question ("spent £8 on lunch, add £30 to holiday?"). The £8 is logged and "add £30 to holiday?" is answered as it would be alone, with the week line. Nothing moves.

**Sweep:** 20 spend-plus-something texts × (nothing open / split read-back open) = 40 rows. **0 spends lost, 0 sums logged.** Plus:
- the split read-back's three lines, and a yes that then saves the split, which was the question just asked again;
- the goal read-back not answered by the text;
- the undo question asked again last;
- the top-up never done while a question is open.

### Lows done (30eb7dbb)

- **"mum got me a £30 jumper", "dad bought me a £12 lunch":** not their spend. A relation is a payer word.
- **L7:** a cinema, football, gig or Euromillions ticket is Entertainment; a train or bus ticket stays Transport. `labelCategoryParity` lists this as a named improvement.
- **L5:** WAIT / MORE / ALSO / CHEEKY are never the label. "wait £3 on coffee too" gives COFFEE.
- **L2:** in H1.

## Consent: kept and re-proved

- The fix3 and fix4 consent sweeps (`ahrPolishFix3Sweep`, `ahrPolishFix4Sweep`, `ahrPolishFix4`) pass unchanged.
  - Every stale yes, inline reply, nudge and reminder sequence: **0 acted**.
  - Send read-back: strict YES only, the one-time "plain YES" re-ask, then cancel. **0 payments on a non-strict yes.**
- The YR4 reviewer's scratch specs (consent, flows, dupundo, topup, priv; 203 sequences) were run on this head, uncommitted. Every remaining "!!!" mark is one of these:
  - c08 and c27: the H1 rule, by design (not the last thing / not today, so nothing changes).
  - t06: the near-name top-up asks, by design.
  - k03 and k15: "1" starts Bike, but the goal question was asked again in that same message, so it is the question just asked.
  - u07: the "yes" gets the bank question again, because an undo came between.
  - u11: L4, not fixed.
  - c20 and c23: labels, now fixed by L5.
  - c21: a menu, which is safe.
- YR4 80-sentence spend table on this head: 53 correct / 5 wrong label / 14 not logged (11 of them a menu) / 1 wrong amount / 7 wrongly logged. That is identical to fix4, so there are **no regressions**. The lows, committed after the table run, fix two more of these rows: "cheeky £7 nandos" (label) and "mum got me a £30 jumper" (wrongly logged).

## Found and not fixed

- **L3 and L4** (undo dead ends after the multi-spend bank question, or after an undo by label): nothing wrong is removed; the person is told it's already gone. They need a new undo reader, so I skipped them.
- **"it should have been £15 but they charged £18"** still offers "Log £33" (a sum). It has no part-of-a-whole word; M4's fix covers part-of-a-whole wording and open questions only.
- **A spend alone with a split read-back open** lets the split go silently. This is pre-existing (fix2 N1 behaviour). H3's path goes through `routeParked`, so it asks the split again.
- **L6** (`dispatch` vs `route` for a spend-plus-question's question): not touched.
- **The goal read-back's reader still lists "later"** as an answer for a removed "use a later date" option. A way out lets the draft go first, so the option is never reached.
- **Not done in this round:** the PR, the deploy and any live check. No model credit (xAI).
