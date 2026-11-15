# Stash Assistant: build loop, resume brief (10 Nov 2026)

Hand this file to a fresh Claude Code session on Opus, started in
`/Users/ammad/Downloads/Projects/STASH_AI-main`. That session is the
**orchestrator**. It writes no product code itself.

**Read first, fully, in this order:**
1. `docs/stash-assistant/BUILD-LOOP.md` (roles, the loop, hard rules, gates,
   report format, phase definitions, section 8 defaults). Everything in it still
   applies, except its "This run" section, which this file replaces.
2. In the product worktree `/Users/ammad/Downloads/Projects/stash-wt-assistant-product`:
   `stash-assistant/reports/PHASE-0.md`, `PHASE-1.md`, `PHASE-2.md`.
3. `git log --oneline -20` and `git status --short` in the product worktree.

Same roles as before: builders are `model: "sonnet"` subagents, reviewers and
fixers are `model: "opus"` subagents, a fresh reviewer for every fixer.

---

## Where things stand

- Branch `feat/stash-assistant-product`, tip d7209421, local only.
- Phases 0 and 1 done. Phase 2 task 2.1 (bank sync) done and committed.
- Task 2.2 (bank feed mapping) is **uncommitted in the product worktree**: 19
  changed files plus `src/bank/own.ts`, `src/engine/moves.ts`,
  `src/engine/refunds.ts`, `src/engine/uncertain.ts`, `test/bankFeeds.spec.ts`.
  It failed its last review with three open defects.
- Checked 10 Nov by the owner's review session on that uncommitted state:
  typecheck exit 0; vitest exit 0, 54 files, 2,218 passed, 1 skipped.
- Disk had about 5 GB free. Symlink `node_modules` into scratch copies; delete
  scratch copies when a task passes.

## This run

**Order: step 0, then task 2.2, 2.3, 2.4, 2.5, the Phase 2 report, then Phases
3, 4, 5, 6, 7.**

### Step 0: protect the uncommitted work (orchestrator, before any agent)

1. Check nothing is writing in the product worktree (`ps`, recent file times).
2. Run the three gates on the worktree as it is. Record the results.
3. Commit the 2.2 work as it is, staged by path under `stash-assistant/`, with
   the message `wip(stash-assistant): bank feed mapping, 3 open defects (task 2.2)`.
   From here the work no longer exists only in the working tree.

### Task 2.2: finish bank feed mapping

This task already went past two rework rounds, so it goes straight to an
**Opus fixer**, then a **fresh Opus reviewer**. Keep every "orchestrator rule
settled during the task" listed in PHASE-2.md.

Defects to fix, each with a test that fails before and passes after:
1. `src/engine/moves.ts`, `CARD_CREDIT_LATE_DAYS` (14-day window): two
   same-amount card payments less than 14 days apart can both fit one credit, so
   neither pairs. Weekly £100 Amex payoffs become a counted bill; £300 with no
   credit then £300 credited gives £605, should be £305. Pair the closest credit
   first, an in-window match wins.
2. `src/engine/moves.ts`, `transferKey`: date and serial tokens stay in the key.
   Confirmed 10 Nov: "ONLINE TRANSFER REF JUL" and "ONLINE TRANSFER REF AUG" get
   different keys, as do "TRANSFER 31204455 07/26" and "…08/26", so the user is
   asked every month after answering. Drop month words, dates and changing
   serials; keep sort code and account number.
3. `src/engine/moves.ts`, `cardPaymentWaits`: mortgage, loan and insurance
   payments ("BARCLAYS MORTGAGE", "HALIFAX LOAN", "TESCO BANK CAR INSURANCE")
   wait 7 days uncounted while that bank's card is linked. Lender, insurance and
   bill words must count at once.

The reviewer also re-checks: demo output and the four personas byte-identical to
80232a0e; the mixed-feed two-week run; no new repeat of the defects already
fixed (list in PHASE-2.md).

### Tasks 2.3, 2.4, 2.5

As written in BUILD-LOOP.md Phase 2 and in PHASE-2.md "Risks the next phase
should know about":
- **2.3 income edge cases:** last-Friday monthly pay, irregular freelance pay, a
  single salary sighting, yearly bills.
- **2.4 naira and currency:** "₦1.5m", "NGN 500000", "₦ 500 000"; goals above
  ₦1,000,000; Mono fixtures; currency follows the linked account; per-currency
  thresholds (including the 500-minor-unit rule in `eventRoom`).
- **2.5 category library:** safe per user and per country; the `lookupMerchant`
  memo key must change if matching becomes per user or per country.

Then rewrite `reports/PHASE-2.md` as a complete report (drop the STOPPED
header) and commit it.

### Phases 3 to 7

As written in BUILD-LOOP.md, with these additions.

**Phase 3 addition:** the new store fields from Phases 1 and 2 (`bank.*`, sealed
credentials, `flags.slotsFired`, `heldPay`, `subRemindersOwed`, the
`same_payment` flow, `MemoryItem.promised`) must be handled by re-sign-up and
delete.

**Phase 4 additions** (found 10 Nov by running sentences through
`captureMemories` on the merged code). Each of these must save nothing and get
no plan reply; put them in the sentence table:
- "cooking dinner tonight" (today saved as a meal out, replies "Have a good one 🎉")
- "making dinner for my mum tomorrow"
- "watching the game tonight on tv" (saved as "The match")
- "no drinks for me this weekend" (saved as Drinks: the opposite of what was said)
- "i need petrol" must not store "Drives" on its own; a fact needs wording that
  is about the user's own lasting situation ("my car", "car insurance").

The fix is in how an occasion is matched, not one pattern per sentence: an
occasion word counts only when the person is going to it (not cooking, making,
watching at home, or negated with "no", "not", "skipping"). Add at least five
more sentences of each kind that the builder did not write, chosen by the
reviewer.

Also in Phase 4: `bank.ambiguousMerges` is recorded and never read. Either use
it or remove it, and say which in the report.

---

## Changes to the stop rule

The last run lost most of a night to one task. For this run:

1. **No extra rounds.** Two rework rounds, then a fixer and a second reviewer.
   If that review is `CHANGES`, the task has failed. Do not allow a further
   fixer round, whatever the findings.
2. **A failed task is parked, not fatal.** Commit its work as `wip(...)` with
   the open defects in the commit message, list it at the top of the phase
   report under "Failed, parked", and carry on with every task and phase that
   does not build directly on the failed code. Stop the whole run only when:
   the whole-branch gates cannot be made clean; a hard rule in BUILD-LOOP.md
   section 4 would have to be broken; the live server on 4400/4401 is found
   changed or down; or two tasks in a row are parked.
3. A parked task's gates must still be green. If the parked work breaks a gate,
   revert that commit (a new revert commit, never a reset) and note it.

## Defaults for the open owner questions

An owner question never stops the run. Build to these, list each again in the
report, keep each one a config value or one named function.

| Question | Default |
|---|---|
| Uncertain money out counts as spending until answered; uncertain money in does not count until answered | Yes, as built. |
| Opt-in daily reminder exempt from the one-a-day cap | Yes, as built. |
| Lost or changed `BANK_TOKEN_KEY` | Keep pausing with one operator log line; no user text. |
| Two lookalike bank payments for one cash log | Keep both, ask nothing. |
| `SIMULATOR=1` may store a `plain.` credential with no key | Yes, simulator and tests only. |
| `ACCOUNTS_GONE_DAYS` = 3, 90-day read cap, 45-minute slot grace | Keep. |
| Card payment naming no known issuer waits for a credit | Keep (a late count, never a false alert). |
| Two different payers with the same name share one answer | Keep; list as a known limit. |
| Time zone source | Banking country over phone prefix, as built. |
| Everything in BUILD-LOOP.md section 8 | Unchanged. |

## Still not for this build

Unchanged from BUILD-LOOP.md: no push, no pull request, no merge, no deploy, no
live call to Twilio, LoopMessage, TrueLayer, Mono, Stripe or any model, and the
server on 4400/4401 is not touched. The three bank behaviours marked UNVERIFIED
in code (Mono date format, TrueLayer `to` boundary, Mono re-link signal) stay
unverified; list them in `BUILD-SUMMARY.md` as needed before real banks.

## When you finish or stop

Write `stash-assistant/reports/BUILD-SUMMARY.md` as BUILD-LOOP.md describes,
plus a "Failed, parked" list. End with: branch, last commit SHA, gate results
with exit codes, and the report paths.
