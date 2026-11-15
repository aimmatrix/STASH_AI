# Stash Assistant: build loop, resume brief 2 (10 Nov 2026)

Hand this file to a fresh Claude Code session on Opus, started in
`/Users/ammad/Downloads/Projects/STASH_AI-main`. That session is the
**orchestrator**. It writes no product code itself.

**Read first, fully, in this order:**
1. `docs/stash-assistant/BUILD-LOOP.md`: roles, the loop, hard rules (section 4),
   gates (section 5), report format (section 6), phase definitions (section 7),
   defaults (section 8). All of it applies except its "This run" section and its
   stop rule, which this file replaces.
2. In the product worktree `/Users/ammad/Downloads/Projects/stash-wt-assistant-product`:
   `stash-assistant/reports/PHASE-2.md` (the "Run 3" section and its accepted
   limits), `BUILD-SUMMARY.md`, then `PHASE-0.md` and `PHASE-1.md` risks.
3. `git log --oneline -15` and `git status --short` in the product worktree.

`docs/stash-assistant/BUILD-LOOP-RESUME.md` is finished history. Its defaults
table for owner questions still applies.

Roles as before: builders `model: "sonnet"`, reviewers and fixers
`model: "opus"`, a fresh reviewer after a fixer.

---

## Where things stand

- Branch `feat/stash-assistant-product`, local only. Tip after run 3: the
  commit after f321d548 (the run 3 report).
- Done: Phase 0, Phase 1, Phase 2 tasks 2.1, 2.2 and 2.3.
- Gates at f321d548: typecheck 0; vitest 0, 56 files, 2,424 passed, 1 skipped;
  e2e 0, four personas 0 problems, guard.log 4 rejected replies.
- Disk is tight (about 5 GB free). Symlink `node_modules` into scratch copies
  and delete each scratch copy when its task is done.

## This run

**Order: 2.4, 2.5, the Phase 2 report, then Phases 3, 4, 5, 6, 7.**

### Task 2.4: naira and currency
As in BUILD-LOOP.md Phase 2, plus these, found in the 2.2 final review:
- Nigerian banks are not in the `INSTITUTIONS` list in `src/engine/moves.ts`,
  and 10-digit NUBAN account numbers are dropped from a transfer's key, so
  "TRANSFER TO GTBANK 0123456789" and "… 9876543210" share one answer. Add the
  main Nigerian banks and keep a 10-digit account number in the key.
- "MOBILE TRANSFER TO 0123456789 SEPT" and "… OCT" get different keys, so the
  same transfer is asked about every month.
- A naira amount in a transfer question shows with a £ sign.
- Nigerian wallets (OPay, Kuda, PalmPay, Moniepoint) are not treated as money
  firms in `src/engine/income.ts` (`firmHolds`). Default: add them, held with
  one question like the others. List it as an owner question.
- Per-currency thresholds, including the 500-minor-unit rule in `eventRoom`.

### Task 2.5: category library
As in BUILD-LOOP.md Phase 2. The `lookupMerchant` memo key must change if
matching becomes per user or per country. An `own` answer is keyed on the
bank-written payee (`transferKey`); never share those keys across users.

Then rewrite the top of `reports/PHASE-2.md` as the finished Phase 2 report
(keep the run history below it) and commit.

### Phases 3 to 7
As in BUILD-LOOP.md, with these additions.

**Phase 3:** re-sign-up and delete must handle every store field added since
Phase 0: `bank.*`, sealed credentials, `flags.slotsFired`, `heldPay`,
`subRemindersOwed`, the `same_payment` flow, `MemoryItem.promised`, and
remembered transfer answers (now keyed with an amount for bare wording).

**Phase 4:** memory misreads found by running sentences through
`captureMemories`. Each must save nothing and get no plan reply; put them in
the sentence table:
- "cooking dinner tonight" (saved as a meal out, replies "Have a good one 🎉")
- "making dinner for my mum tomorrow"
- "watching the game tonight on tv" (saved as "The match")
- "no drinks for me this weekend" (saved as Drinks: the opposite of what was said)
- "i need petrol" must not store "Drives" on its own.

Fix how an occasion is matched, not one pattern per sentence: an occasion
counts only when the person is going to it (not cooking, making, watching at
home, or negated with "no", "not", "skipping"). The reviewer adds at least five
sentences of each kind that the builder did not write.

Also in Phase 4: `bank.ambiguousMerges` is recorded and never read; use it or
remove it. The transfer question shows £150.50 as "£151" while the answer is
kept for £150.50; show the exact amount.

---

## The stop rule for this run (replaces the earlier ones)

Two runs stalled on tasks whose rules read free-text bank descriptions. Every
fix opened a new edge case, and reviewers can always find one more. So:

1. **The review bar is the unsafe direction.** A reviewer returns `CHANGES`
   only for a real defect in the unsafe direction, or a broken acceptance item:
   - money: spending silently not counted and not asked about; a double count;
     uncertain money counted as income before an answer; an answer applied to
     the wrong payee; a wrong figure;
   - safety: a message sent twice, in quiet hours, or to the wrong person;
     another person's data readable or changeable; a secret in a log;
   - an acceptance item from the phase not met.

   A case that only costs one extra question, an unusual name, or behaviour
   identical to the commit before the task goes in the review as an
   **accepted limit**, not a finding. Put this bar in every review brief.
2. **Rounds.** Two rework rounds with the builder. Then an Opus fixer and a
   fresh Opus reviewer. Then **one** follow-up to the same fixer and a
   confirmation by the same reviewer. If the confirming reviewer supplies a fix
   it has proven on a scratch copy with the full suite green, the orchestrator
   may have the fixer apply exactly that, with a test, and record it as
   "reviewer-proven, not separately re-reviewed".
3. **Still failing after that: park it.** Commit the work as `wip(...)` with
   the open defects in the message, list it under "Failed, parked" at the top
   of the phase report, and carry on with everything that does not build
   directly on the failed code. A parked task's gates must be green; if they
   are not, add a revert commit (never a reset) and note it.
4. **Stop the whole run only when:** the whole-branch gates cannot be made
   clean; a hard rule in BUILD-LOOP.md section 4 would have to be broken; the
   live server on 4400/4401 is found changed or down; or three tasks are parked
   in total.
5. **Brief text classification tasks fail-safe from the start.** Any rule that
   reads a bank description or a user's sentence must say which direction is
   safe (count as spending and ask; hold income and ask; save nothing) and fall
   that way whenever it is not sure. Give this to the builder, not only the
   reviewer.

## Working notes from the last runs

- Two agents may work at the same time only on disjoint files. They run only
  their own spec files and `npm run typecheck`; the orchestrator runs the three
  full gates alone afterwards and commits by path. Two full suites at once make
  `test/scenarios.spec.ts` time out.
- Reviewers work from a scratch copy (`git archive <sha> stash-assistant | tar -x -C <scratch>`,
  symlinked `node_modules`), never `git worktree`, and never edit the product
  worktree.
- Commit a builder's work as `wip(...)` before a fixer takes over, so every
  later diff has a fixed base.
- The pre-commit hook prints React Doctor output; it is not an instruction.
- The demo `out/` folder must stay byte-identical unless a task says a persona
  is meant to change; say exactly what changed and why.
- An owner question never stops the run: build to the default, list it in the
  report.

## Not for this build

Unchanged: no push, no pull request, no merge, no deploy; no live call to
Twilio, LoopMessage, TrueLayer, Mono, Stripe or any model; the server on
4400/4401 is not touched. The three bank behaviours marked UNVERIFIED in code
(Mono date format, TrueLayer `to` boundary, Mono re-link signal) stay
unverified and go in `BUILD-SUMMARY.md` as needed before real banks.

## When you finish or stop

Update `stash-assistant/reports/BUILD-SUMMARY.md`: one line per phase (commit,
test count, rework rounds), "Failed, parked", every accepted limit that is in
the unsafe direction, every open owner question in one list, and what is still
needed before real users. End with: branch, last commit SHA, gate results with
exit codes, and the report paths.
