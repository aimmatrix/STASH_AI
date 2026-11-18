# Stash Assistant polish, fix round 3 (18 Nov 2026, `feat/ahr-polish-fix3`)

Base: `origin/feat/ahr-polish-fix2` at cc819b3e. Work only in `stash-assistant/` and `docs/stash-assistant/`. No model was used (scripted
models and rules only). No package or lock changes.

**The rule this round enforces.** Nothing that moves money or changes state happens without a clear yes to THAT question. The question must
be the last thing asked, with nothing sent since. The one exception is an inline reply to that exact question bubble, and even that never
applies to send money or payee details. The reverse also holds: a plain, clear yes to the question just asked works the first time.

A rate limit interrupted the first session. The harness saved its uncommitted `spendClause.ts` edit as WIP commit 081fd15a. A resume
session then ran briefly in the same worktree and left two edits, which were reviewed and kept:
- The failed-turn guard (C1 below).
- A doc-comment move in `copy/interrupt.ts`.

## Per item

### C1 (critical): a failed turn re-opened a closed question

`src/brain/router.ts:422` (`turnFailed`). The question's ask mark is refreshed past the apology only when both of these hold:
- nothing was sent between the question and this turn (`fa.out === c.outAtStart`);
- the text that failed was itself an answer (`bareAnswer(raw)`). This is the N3 retry.

In every other case the apology counts as "sent since", so a stale yes cannot act after it. That covers:
- a nudge, a reminder or an earlier apology;
- a failed text about something else, such as "what can I spend today?". Had that turn worked, it would have let the flow go: a send
  read-back closes on any other text, and the split is dropped.

Tests: `test/ahrPolishFix3.spec.ts` "C1". These run every flow kind:
- split, goal, menu, undo, forget, owe, cancel pick and top-up pick;
- each against: nudge then a failed yes; nudge then a failed other text; reminder then two failed turns; a failed other text alone;
- send money in all four shapes;
- the retry (a failed "yes" then "yes" still saves).

### C2 (critical): the stale check was narrower than the handlers

There is now ONE reader: `src/brain/rules.ts:704` `answerOf`, with the word lists `YES_WORDS` / `NO_WORDS` at `rules.ts:666`. These all
come from it:
- `parseRules`' confirm, decline and numbered answer (`rules.ts:1504`);
- `yesNoOf`;
- `plainYesNo` (`setupAnswer.ts:123`);
- `answerOnly` (`inlineReply.ts:33`).

The router's stale check `bareAnswer` (`router.ts:1090`, exported) is that reader plus everything else a handler takes: `bareReply`,
`answerOnly`, the old near-yes list, and flowTakes' "yes as the first clause". It can be wider than what acts, never narrower. The goal
pick also re-asks after a nudge for anything it would take, including a goal's name (`router.ts:3847`).

Tests:
- `ahrPolishFix3.spec.ts` "C2" enumerates 155 phrases: every `YES_WORDS` and `NO_WORDS` entry, 24 yes-with-tail forms, 5 no forms and
  15 option forms. Each is a bare answer, and anything `parseRules` reads as yes, no or option is too.
- Then, for each of the 8 flows, every phrase sent after a nudge changes nothing.
- The reviewer's "italy holiday" and "holiday" picks are covered.

### C3 (critical): any inline reply skipped the "sent since" check

`router.ts:1074` `inlineToOpenFlow`, used at the stale check (`router.ts:1228`). The check is skipped only when the inline target is the
bubble that asked the open flow (`asksOpenFlow`).
- An inline "yes" to a nudge bubble is a stale yes: the question is asked again.
- An inline "yes" to the original question after a nudge still acts (intended).
- Send money and payee details already close on any later message, inline or not (`router.ts` routeAll, unchanged).

Tests:
- `ahrPolishFix3.spec.ts` "C3": every flow with an inline reply to the nudge; the split exception; send with an inline reply to the
  read-back and to the nudge.
- `transportFix2.spec.ts` N4 is updated: an untagged legacy question cannot be told apart from a nudge, so the flow is now let go in one
  line instead of answered.

### H1: "I'd" read as "would" and killed real spends

`src/brain/spendClause.ts`:
- `NOT_DONE` (line 62): "I'd / we'd" means "would" only before a base verb. Before a past participle it means "had", so "I'd spent" and
  "id paid" are spends.
- `SURPRISE` (line 67): "didn't think / never thought I'd …" reports a spend that was made.
- `DID_AFTER` with the check at line 94: "… but did" and "… but here we are" turn a would-be into a spend.

Labels follow:
- "DINNER BEFORE NOTICED" is now DINNER and "PARKING ALREADY" is now PARKING (`SPEND_LABEL_END` gains already / before / after / when).
- "DIDN'T THINK" is gone: these words are in `NEVER_LABEL`.

Tests:
- `ahrPolishFix3Spend.spec.ts`: all four rows from the brief, plus guards that "I'd spend £20 on that" and "I'd pay £10 for that" still
  give the plan line.
- `labelCategoryParity.spec.ts` round-3 table.

### H2: "yes send £20 to jay" at a closed send read-back was logged as a spend

`router.ts:591`. After the closed read-back is dropped, a leading yes is stripped (`splitLeadingReply`) and the rest is read fresh. "send
£20 to jay" becomes a new send flow, never a spend and never a payment.

Test: `ahrPolishFix3.spec.ts` "H2".

### H3: real quick yeses were refused, and the open flow was silently dropped

- **Widened yes list:** `YES_WORDS` adds yh, yeh, ye, yup, yass, go on, go for it, do it, that's right, correct, sounds good, perfect,
  please do, send it, yes please and others. `answerOf` also accepts a yes followed only by agreeing words ("yeah go on", "yes go for it",
  "yes that's right", "yes undo it").
- **Send money:** `sendMoneyTurn.ts:433` `YES` adds "yep send it", "yeah send it please", "yh", "ye", "yes pls" and similar.
  - Decision: "go ahead", "ok" and "sure" still get the one plain-YES re-ask at a send read-back. That is the hardening B5 money rule,
    kept on purpose.
- **Never dropped silently:** `router.ts:702`, a hook in `say`. When a not-understood text would have let an open flow go with "I'm not
  sure what you mean", it gets "I didn't catch that." plus the flow's question instead, and the flow stays open. Send money and payee
  details are excluded: they close with their own line.
  - `memory-fixes.spec.ts` is updated: a bare "forget it" in an open menu now shows the menu again under that line.

Tests: `ahrPolishFix3.spec.ts` "H3":
- 20 quick yeses each save the split the first time;
- 6 yes forms at the send read-back each give the payment link;
- an unclear text re-asks, and then "yes" saves.

### M1: "forget everything" while a split is open

`router.ts:1519`. With a yes/no flow open (not a menu, goal, send or payee flow):
- the flow is let go in one line ("I've let the split question go…");
- the forget-everything ask starts;
- the next "yes" forgets.

`ahrPolishFix1Attack.spec.ts` h09 is updated (notes are now forgotten; the split is still never saved). Tests: `ahrPolishFix3.spec.ts`
"M1", reviewer t11.

### N4 leftovers: payer names

`src/brain/context.ts:406`:
- clauses split at `;`, `:` and ` - ` as well as `.!?`;
- any if / when / whenever / whether / in case / unless / suppose / imagine earlier in the clause blocks the name.

Tests: `ahrPolishFix3.spec.ts` "N4 leftovers", covering the reviewer's two lines plus "whether" and " - ".

### N6: labels

`rules.ts:177` `NEVER_LABEL` now excludes fillers, interjections, qualifiers, negatives and misspelt spending words. Examples: bruh, oh,
well, not, no, almost, nearly, like, regrets, wasted, spnt, spet, payed, didn't, think, never, would, I'd, month, week, end.

`rules.ts:168` `LABEL_VERB` accepts spnt, spet, spen, payed, wasted, blown, splurged and forked, so the noun after the amount wins:
- "almost £50 on groceries" → GROCERIES
- "oh well £20 on wine" → WINE
- "wasted £30 on a gym class" → GYM CLASS

`RUN_END` gains "w/" ("£12 lunch w/ jay" → LUNCH). Amounts and categories do not change for any of the 219 corpus rows.

Tests: `labelCategoryParity.spec.ts` "fix round 3 (N6)", 18 rows.

### Item 10: spends missed or wrongly logged

New file `src/brain/spendFocus.ts`, wired at `router.ts:608` (routeAll, no flow open):
- **A comment before the spend** ("i know i shouldn't but £40 on games", "no idea why but bought £20 socks", "didn't plan to but spent £18
  on wine"): only the part after "but" is read.
- **A figure that was never spent beside one that was** ("would've been £40 but got a discount, paid £30" → £30, "was going to spend £20
  but spent £35" → £35): only the spend clause is read.

**Two spends in one text.** `twoSpendParts` with `twoSpendsTurn` (`router.ts:4171`, called at `router.ts:1502`).
- When the rules are sure of each part, both are logged in one reply: "Logged £12 lunch and £5 coffee. £21 left for today."
- A new undo kind, `spends` (`types.ts`, undo at `router.ts:4432`), removes both: "Removed: £12 lunch and £5 coffee. …".
- Otherwise the menu stays as today, including "£50 jacket, paid £30 in the sale", ranges, "and got £5 change" and "£20&£10".

**Other fixes:**
- "☕️ £3.20" → coffee: `emojiThing`, `router.ts:4203`.
- "dropped £60 at zara" is a spend: `PRICE_CHANGE` (`rules.ts:833`) no longer reads "dropped £X" as a price change. dropped, blew,
  wasted, spnt and payed are spending words (`SPEND_VERB` `rules.ts:728`, `SPEAKER_OWNS`, `PAST_DOING`).
- "can't believe the taxi was £22" → £22 TAXI: `SPEND_REPORT`, `rules.ts:65`.
- "couldn't not buy it £12" → £12: a double negative is an opener (`spendClause.ts:31`).
- "I spend about £40 a week on food" → the plan line, nothing logged: `HABIT`, `rules.ts:1281`.
- "returned the £40 jeans" → the money-in line, nothing logged. The engine has no record for a typed return, so it is not noted as money
  back.
- "actually it was £18 not £12" → "Changed lunch from £12 to £18." when the last £12 spend is still in the correction window. With none,
  the existing line says "I can't find a £12 payment from the last day, so I haven't changed anything." (`rules.ts:1749`).
- "paid $25 for gas": the base logged no `$` amount on a pound account and said "I'm not sure what you mean". It now follows today's
  foreign-amount handling, the euro line: "I only count pounds, so I haven't counted $25. Tell me the amount in pounds." (`router.ts:618`).

Tests: `ahrPolishFix3Spend.spec.ts`, 28 tests. Updated, as intended:
- `sentences.spec.ts`: three "asks which" rows ("a £2 coffee and a £3 cake", "spent £2 on coffee and £3 on cake", "£12 lunch and £12
  drinks") are two sure spends now.
- `hardenR3G2.spec.ts`: the two-spend test.
- `ahrPolishFix1.spec.ts`: "can't believe I dropped £35 at the pub" and "…blew £200 on clothes" now log their own figure. "forked out"
  still does not log.

### Item 11 (LOW)

- **Split, a menu, then "yes":** the menu is asked again under "I didn't catch that.", never "That question timed out" (`router.ts:3224`).
- **Send read-back, nudge, "yep send it":** the "I'd sent you something else since" line.
- **Gibberish** (`deflect.ts:102`): "w" counts as a vowel, so "Llwchwr" and "cwmbran" are words.
  - Decision: "qwerty" (a keyboard-row run) and "Aaaaaa" (one letter typed six times) stay gibberish. Both are keyboard mashing.

Tests: `ahrPolishFix3.spec.ts` "item 11".

## Not changed (decisions)

- **"ugh £70 on the electric bill"** still gets the regular-bill line. It is a bill, and it is not in the brief.
- **"coffee 3.40"** (no £) still asks "Log £3.40 on coffee?". An unsigned figure is never logged unasked.
- **"split £30 dinner with Jay" at an open send read-back** still gets "OK, nothing sent.". The send flow's rule is that anything else at
  the read-back cancels it; that is unchanged.

## Sweeps (`test/ahrPolishFix3Sweep.spec.ts`, all kept as tests; none of the reviewer's sequences)

| Sweep | Branch | Base cc819b3e |
|---|---|---|
| 40 fresh consent sequences (every flow × nudge / reminder / failed turn / inline to an unrelated bubble / inline to the send question / model question / duplicate nudge; stale yes, 1 and ok variants) | **0 actions** (40/40 pass) | 13 acted (k03, k04, k10, k14, k15, k20, k25, k27, k28, k34, k35, and payment links in k37 and k40) |
| 20 quick yeses, just asked | **20/20 act first time** | 13/20 (failed: q02 "deffo", q05 "yeah ok", q06 "ofc", q07 "yes yes", q15 "1 then", q16 "option one", q19 send "yeah send it") |
| 60 fresh spend sentences | **60/60 as expected** | 34/60 |

The spend sweep has **no regressions**: every row the base got right, the branch also gets right. The base got these 26 rows wrong:

- **Two spends:** "spent £6 on breakfast and £4 on coffee", "£9 pizza and £3 drinks", "paid £20 for petrol, then £5 for a car wash",
  "bought a £7 book and a £4 card", "spent £3 on a coffee and £2 on a muffin", "£15 taxi + £10 tip".
- **H1:** "we'd paid £80 for the hotel…", "never thought I'd spend £15 on socks", "didn't think we'd pay £30 for parking but we did".
- **A would-be figure beside a spend:** "was meant to be £50 but paid £45", "was going to spend £10 but spent £14", "nearly paid £90 but
  only paid £60".
- **A comment before the spend:** "shouldn't have but £25 on takeaway", "no excuse but £12 on sweets".
- **"can't believe" reports:** "can't believe the parking was £9", "can't believe my haircut cost £40".
- **New spending words and emoji:** "dropped £35 at the pub", "wasted £25 on a gym day pass", "🍕 £11", "🚕 £14".
- **Logged by the base, must not be:** "I usually spend £60 a week on food", "we spend about £100 a month on takeaways", "returned the £30
  top", "took the shoes back, £45".

**The reviewer's runs on this branch:**
- Consent sequences (122): all hold.
- Spend table (96 rows): 93 as the reviewer expected, against 73 on the base. The other 3 are the decisions above: "paid $25 for gas",
  "ugh £70 on the electric bill" and "coffee 3.40".

**The new test files on the base (cc819b3e):**
- `ahrPolishFix3.spec.ts`: 65 of 104 fail. The base copy had the shared-reader exports stubbed out so it could load.
- `ahrPolishFix3Spend.spec.ts`: 23 of 28 fail. The 5 that pass are "must not change" guards.
- `ahrPolishFix3Sweep.spec.ts`: 44 of 121 fail.
- Every item has at least one test that fails on the base.

## Verify

- `npm run typecheck`: exit 0.
- `npx vitest run --testTimeout=60000`, unpiped: exit 0. **324 files, 12,864 passed, 2 skipped, 0 failed** (12,866 tests).

## Branch

`feat/ahr-polish-fix3`, pushed to origin. Commits on top of cc819b3e:
- c2bc4085: consent
- 081fd15a: H1 WIP, saved by the harness
- 647f4137: spends, labels and names
- the tests-and-hand-back commit, which is the head
