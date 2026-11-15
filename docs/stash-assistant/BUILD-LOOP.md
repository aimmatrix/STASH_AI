# Stash Assistant: build loop brief

Hand this whole file to a fresh Claude Code session (the **orchestrator**). It runs
the phases named in "This run", in order, writing and committing a report after
each one, and stops at the end or at a stop condition below.

---

## This run

**Phases to run: 1, 2, 3, 4, 5, 6, 7, in that order (full build).**

Phase 0 is done (10 Nov 2026): the four lines of work are merged on
`feat/stash-assistant-product`, 1,771 tests passing. Read
`stash-assistant/reports/PHASE-0.md` in the product worktree before planning:
its "Risks the next phase should know about" and "Questions for the owner"
sections feed the phases below.

How to run the full build:
- Finish a phase (every task `PASS`, whole-branch gates clean, report committed)
  before starting the next. Never work on two phases at once.
- After each phase report, re-read this file's section for the next phase and
  the previous report's risks, then carry on without waiting for the owner.
- **Stop and hand back** only when: the whole-branch gates cannot be made clean;
  a task still fails after a fixer and a second reviewer; a hard rule in
  section 4 would have to be broken; or the live server on 4400/4401 is found
  changed or down. Write what happened at the top of that phase's report.
- An owner question never stops the run: use the default in section 8, list the
  question in the report, and carry on.
- If the session's context is summarised mid-run, re-read this file, the latest
  `reports/PHASE-<n>.md` and `git log --oneline -15` before doing anything else.
- At the very end write `stash-assistant/reports/BUILD-SUMMARY.md`: one line per
  phase (commit, test count, rework rounds), every open owner question in one
  list, and what is still needed before real users (accounts, keys, hosting,
  template approval).

Notes from the last review (10 Nov 2026), fix these in Phase 4:
1. Past tense read as a future plan: "drinks were £25 last friday" replies
   "Nice, drinks on Fri 🎉 I'll text you Thu evening", saves a plan for the coming
   Friday and does not log the spend.
2. A goal name becomes a plan: answering "What's it for?" with "party on
   saturday" names the goal and also saves a Saturday plan, so an evening text
   goes out about it.

---

## 1. Roles

| Role | Who | Job |
|---|---|---|
| Orchestrator | the session reading this file | Splits the phase into tasks, starts the agents, keeps the loop honest, writes the report. Writes no product code itself. |
| Builder | subagent, `model: "sonnet"` | Implements one task with tests. |
| Reviewer | subagent, `model: "opus"` | Reads the real diff, runs the gates, tries to break it, returns a verdict. |
| Fixer | subagent, `model: "opus"` | Takes over a task the builder could not finish. |
| Final review | the owner's review session | Reads the phase report, checks it against the code, sets the next phase. |

## 2. The loop (per task)

1. **Build.** Give a Sonnet builder one task: the goal, the files, the acceptance
   checks from the phase below, and the rules in section 4. One builder per set of
   files; two builders never edit the same file at once.
2. **Review.** Give a fresh Opus reviewer the task text and the diff
   (`git diff` of the builder's work), **not** the builder's summary. It must:
   - run the gates in section 5 itself and quote the exit codes;
   - check every acceptance item, one by one;
   - try at least three inputs or situations the builder did not test;
   - check `git diff package.json package-lock.json` for dependency changes nobody asked for;
   - return `PASS` or `CHANGES`, with numbered findings (file:line, what is wrong, what would prove it fixed).
3. **Rework.** On `CHANGES`, send the findings back to the **same** builder
   (continue it, do not start a new one). Then review again with the same reviewer.
4. **Escalate.** If the task still fails after **two** rework rounds, or the
   builder says it is stuck, an Opus fixer takes the task over. A **different**
   fresh Opus reviewer then reviews the fixer's work the same way. An author never
   approves their own work.
5. **Record.** Add the task to the phase report (section 6) only after a `PASS`.

When every task in the phase has passed, run the gates once more on the whole
branch, write the report, and stop.

## 3. Background (read before planning)

Stash Assistant is a budgeting assistant people text on WhatsApp or iMessage. It
is a standalone Node 22 / TypeScript service in the folder `stash-assistant/`
(fastify, vitest, zod). It is separate from the Stash mobile app; **do not touch
any code outside `stash-assistant/`**.

Product rules that every change must keep (full text in `stash-assistant/PLAN.md`):
- When unsure, ask. Never assume what a transaction is.
- The language model never invents a number. Every figure comes from the engine.
- At most one question per message; at most one proactive message a day (the over-budget alert is the exception).
- Quiet hours 21:30 to 08:00 in the user's local time.
- Replies are very short: one or two sentences.
- Kind tone, plain words.

Owner decisions already made: WhatsApp (Twilio) and iMessage (LoopMessage);
gpt-4o-mini for wording; sign-up, 7-day free trial, bank link (TrueLayer in the
UK, Mono in Nigeria), first-month digest, weekly budget, subscription reminders;
£4.99 a month through Stripe.

### Where the code is today

**All work happens in one place:** the product worktree
`/Users/ammad/Downloads/Projects/stash-wt-assistant-product`, branch
`feat/stash-assistant-product` (local only, not pushed). Check `git status` is
clean and `git log -1` before starting; the tip after Phase 0 was 3eb5af51.

The four older folders below are now history. Do not edit them, and do not
build anything new there:

| Folder | Branch | Note |
|---|---|---|
| `STASH_AI-main/.claude/worktrees/stash-assistant` | `feat/stash-assistant-prototype` | merged |
| `STASH_AI-main/.claude/worktrees/stash-imessage` | `feat/stash-assistant-imessage` | merged. **A live server still runs from this folder on port 4400, with a relay on 4401 and a tunnel, on the pre-merge code.** |
| `/Users/ammad/Downloads/Projects/stash-wt-assistant-bank` | `feat/stash-assistant-bank-linking` | merged |
| `STASH_AI-main/.claude/worktrees/solon-smart-memory` | `feat/solon-smart-memory` | merged; holds unrelated uncommitted mobile-app changes |

How the merged code is laid out (things Phase 0 settled):
- One shared prompt in `src/brain/prompt.ts`, used by `gemini.ts`, `openai.ts`
  and `claude.ts`. Never copy prompt text into a client.
- `src/brain/llm.ts`: with `LLM_PROVIDERS` unset, exactly one provider is used
  (OpenAI, else Claude, else Gemini); a fallback chain only when it is set.
- Router order (`src/brain/router.ts`): paused → trial and linking hooks →
  a pending "yes, …" answer → memory → open flow → dispatch.
- `guardReply` checks the model's reply, shortens it to 40 words of whole
  sentences, then checks again.
- The trial notice counts as the day's one proactive message.

Review findings this work is fixing (9 Nov 2026): the clock only moves from the
control panel; bank data is read once at link time; the admin API has no login;
the rules parser logs ordinary sentences as spending; real bank feeds get
transfers, credit cards and refunds wrong; Stripe access never ends; STOP is
ignored in two states; there are no WhatsApp templates, no real database and no
analytics.

## 4. Hard rules (give these to every agent)

1. Work only inside `stash-assistant/`, in the product worktree
   `/Users/ammad/Downloads/Projects/stash-wt-assistant-product`.
2. **Do not stop, restart or edit files under the running server** in the
   `stash-imessage` folder. Do not kill anything on ports 4400 or 4401. Do not
   switch branches in any existing worktree. Use another port (4410) for your own runs.
3. Never send a real message. Tests and manual runs use the simulator transport
   only. Do not call Twilio, LoopMessage, TrueLayer, Mono, Stripe or OpenAI live;
   mock them.
4. Never print, copy or commit secrets. `.env` files stay out of git and out of reports.
5. Commit to the local product branch only. **No push, no pull request, no merge
   to main, no deploy.** Never run `eas update`, `supabase db push` or any
   Supabase or EAS command.
6. Stage by path (`git add stash-assistant/...`). Never `git add -A`, never
   `git reset --hard`, never `git stash` in a folder you did not create: other
   sessions have unsaved work in these folders.
7. No new dependency without saying why in the report. No version bumps of
   existing dependencies.
8. Every behaviour change comes with a test that fails before the change and
   passes after. Do not delete or weaken an existing test to get to green; if a
   test is wrong, say so in the report and leave the decision to the review.
9. Money maths stays in the engine and stays deterministic. No model call may
   produce or change a figure.
10. If a task needs an owner decision (pricing, wording of a legal line, a paid
    service), stop that task, list the question in the report, and carry on with the rest.

## 5. Gates

Run from `stash-assistant/` in the product worktree. Run each on its own, with no
pipe, and record the exit code (a piped command reports the pipe's exit code, not the test's).

```bash
npm run typecheck
```

```bash
npx vitest run
```

```bash
npm run e2e
```

A phase is not done unless all three are clean. Before running them:
`unset GEMINI_API_KEY OPENAI_API_KEY ANTHROPIC_API_KEY`, so no gate can reach a
live model. Do not run several full suites at once: `test/scenarios.spec.ts`
("has an implementation for each scenario id") sits close to its 5-second limit
and times out under load. Do not raise its timeout.

Lessons from Phase 0 for reviewers (put these in every review brief):
- Compare behaviour against the commit before the task with real probes, not
  only the new tests. Most Phase 0 defects were found that way.
- Run any server from a scratchpad copy of the branch on port 4410, with no
  keys, or fake keys and non-loopback network blocked.
- Check the new tests fail on the old code (in a scratchpad copy).
- The test count never goes down. The phase start count is in the previous
  report.

## 6. Phase report

Write `stash-assistant/reports/PHASE-<n>.md` and commit it. Keep it factual.

```
# Phase <n> report: <name>
Branch and commit: <branch> @ <sha>
Gates: typecheck exit <code>; vitest exit <code>, <files> files, <passed> passed, <skipped> skipped; e2e <result>

## Tasks
For each: what changed (files), the tests added, review rounds taken,
whether a fixer took over, the reviewer's final verdict in one line.

## Acceptance checklist
Each item from the phase, marked done / not done, with the test or command that proves it.

## Not done or not verified
Anything skipped, mocked instead of proven, or still failing. Say so plainly.

## Dependency changes
Output of `git diff <phase start sha> -- package.json` or "none".

## Questions for the owner
## Risks the next phase should know about
```

Then carry on with the next phase named in "This run", or stop if it was the
last one or a stop condition applies. When you stop, tell the owner the report
paths.

---

## 7. Phases

### Phase 0: one codebase (DONE, 10 Nov 2026; kept for reference)

Goal: all four lines of work in one branch, nothing lost, all tests passing.

- In each of the four folders, commit only the uncommitted `stash-assistant/`
  changes to that folder's own branch (stage by path; leave everything else as it
  is). Before committing, check no other process is mid-write there (recent file
  times, `ps`).
- Make a new worktree at `/Users/ammad/Downloads/Projects/stash-wt-assistant-product`
  on a new branch `feat/stash-assistant-product`, started from the
  `feat/stash-assistant-imessage` tip (it has the newest shared files).
- Bring in the other three: multi-model change, bank linking, memory. Check
  `git merge-base` first; where the history does not line up (the bank folder was
  copied, not branched), do a careful file-by-file merge instead.
- For shared files that differ between the iMessage and bank folders: keep the
  iMessage folder's later fixes **and** the bank folder's additions. Never pick one
  whole file over the other without reading both.

Acceptance:
- Every source file and every test file from all four folders exists in the product branch, or the report says why it was dropped.
- `brain/openai.ts`, `src/bank/`, `brain/memory.ts`, the LoopMessage transport and the multi-model selection all work together; the server starts on port 4410 with the simulator.
- The test count is at least the largest single folder's count (1,632) plus the tests unique to the other three. List the counts per folder and the merged count.
- A written list of every conflict and how it was settled.
- The four original folders are left exactly as they were, apart from the new commits.

### Phase 1: real time

Goal: the service runs on the real clock; proactive messages fire on their own.

- Keep the virtual clock for tests and the simulator. Add a real clock mode and a ticker (about once a minute) that runs the scheduler.
- Each scheduled message has a slot key (user, kind, local date) saved in the store, so a restart or a double tick never sends it twice.
- After downtime, do not replay missed messages: send at most the one most useful current message per user, and never inside quiet hours.
- Trials end by real time.
- Time zone per user (UK: Europe/London, Nigeria: Africa/Lagos), used for quiet hours, "today" and every scheduled time. Today everything uses London time (`londonParts`), including the 18:00 event text and the 20:30 rebalance, which lands at 21:30 in Lagos.
- One rule for the daily cap, used by every proactive message: the trial notice, event text, bill heads-up, rebalance, Sunday review and subscription reminder. Today the Sunday review and the subscription reminder ignore the cap (defaults in section 8).
- When the day's slot is already used, a promised event text ("I'll text you Thu evening") must not vanish silently (default in section 8).

Acceptance: tests for the ticker firing the Sunday review, day-before reminder, event text and trial end with no panel action; restart mid-day sends nothing twice; 12 hours of downtime sends no backlog; a Lagos user's quiet hours are in Lagos time; clock-change weekends (last Sunday of March and October) covered.

### Phase 2: live bank data

Goal: spending stays current and real feeds follow the "ask, don't assume" rule.

- `BankProvider` gains a sync: keep the refresh token (encrypted at rest), fetch new transactions daily and on demand, de-duplicate by provider transaction id, handle expired consent by texting a re-link.
- Manual "I spent 12 on lunch" logs must not double count once the same payment arrives from the bank.
- Fix the mapping: moves between the user's own accounts are not spending; credit card purchases and the card's monthly payment are not both counted; refunds reduce spend; money from a person is asked about, not counted as income; a reference with a month word ("RENT MAR", "RENT APR") is one bill; relinking does not wipe cash logs.
- Income edge cases from the review: last-Friday monthly pay read as four-weekly; irregular monthly freelance income estimated at £0; a single salary sighting; yearly bills.
- Naira: "₦1.5m" parses as 1,500,000 (today it reads as ₦1, and "£1.5m" the same); "NGN 500000" and "₦ 500 000" are read correctly; goals above ₦1,000,000 allowed; Mono type mapping checked against realistic fixtures.
- Currency follows the linked account: a ₦ amount typed by a user on a £ account is never shown back as "£500,000". Thresholds written as pence (such as the "under £5" rule in `eventRoom`, 500 minor units) get a per-currency value.
- The category library must not let one user's answer or a model label change another user's categories without a rule that is safe per country.

Acceptance: a fixture-driven test for each bullet; a two-week simulated run where daily sync changes "spent today" and the Sunday review totals.

### Phase 3: lock it down

Goal: nobody can read or change another person's data.

- The control panel, simulator and every `/api/*` admin route are off unless `SIMULATOR=1`, and need an admin secret even then. Webhooks check their provider signatures.
- User ids are random, not built from the phone number. Chat and link pages use unguessable, expiring tokens (make `LINK_TTL_MS` real; remove `?demo=1` outside the simulator).
- Signing up again with a known number never deletes the user or restarts the trial.
- A number is only trusted once the person has texted first from it.
- Rate limits on sign-up and inbound; drop duplicate inbound messages by provider message id.
- Mono callback can only attach an account to the user who started that link.
- Logs never carry secrets or message bodies. The `LLM_PROVIDERS` warning in `brain/llm.ts` echoes up to 60 characters of the value: print only the unrecognised names, capped short. Also warn when `LLM_PROVIDERS` lists only providers with no key.

Acceptance: a test per route proving it refuses without the secret; a test that re-sign-up keeps `paidAt` and trial dates; replayed webhook is ignored.

### Phase 4: understand people properly

Goal: the assistant stops logging ordinary sentences as spending and lets people correct it.

- These must **not** log a spend: "£650 is my rent", "my bonus is £500", "my rent went up to £700", "see you at 8.30", "I worked 20 hours last week", an answer to a question the assistant just asked. Add at least 40 more everyday sentences as test cases, half that should log and half that should not.
- New intents: undo the last thing, "that's wrong", "that was rent, not spending", change an assumed item. Each confirms what it changed in one line.
- A reply of "1" only answers a question that is still open and recent; an old leftover question cannot capture it.
- Number guard: compare currency; stop letting any whole number up to 7 through; catch spelled numbers ("ten", "half", "double"), "£12:50", and sign or meaning flips ("£14 left" vs "£14 over"); block dates the model made up.
- With no model key, unparsed text gets a useful short reply, not a generic "Did you mean".
- Send the shortfall question the plan describes (`copy/replies.ts` has it unused).
- Memory (`brain/memory.ts`, `brain/memoryTurn.ts`) only saves a plan the person is actually making. Fix the two review notes in "This run". Also: text about the past ("went out friday", "last friday", "were", "cost me") is never a future plan; an answer to a question a flow just asked is never saved as a plan; "holiday in june cost me 900" is not logged as today's spending. Put memory sentences in the sentence table: at least 10 that should save a plan and 10 that should not.
- Memory lines sent to the model use words ("Fri"), not ISO dates, so a model repeating one is not rejected by the guard.
- A bare "forget it" with nothing open means "never mind": it deletes nothing (default in section 8).

Acceptance: the sentence table as a test; a guard test per hole; undo and correct covered end to end in the simulator.

### Phase 5: billing and stopping

Goal: paying, cancelling and opting out all work the way the copy promises.

- Stripe: handle subscription created, updated, deleted, payment failed and refunded; check `payment_status`; access follows the subscription state. Add a "manage or cancel" link (customer portal) reachable by texting CANCEL or BILLING.
- The "pretend I paid" button is off unless `SIMULATOR=1`. Document every env var in `.env.example`.
- STOP (and START) are handled first, in every state, including mid-link and after the trial ends.
- "Delete my data" removes the user, their transactions and tokens, revokes the bank connection, and confirms.
- The price line is per country, not hard-coded to £4.99. Leave the Nigerian price as a config value and list it as an owner question.
- Send the pay link with the first Sunday review when that falls inside the trial; otherwise on the last trial day. List this as a change for the owner to confirm.

Acceptance: a test per Stripe event; STOP honoured from every state in the state list; delete leaves nothing behind in the store.

### Phase 6: ready to run

Goal: it can be hosted and watched.

- Replace the single JSON file with SQLite (one writer, transactions, a backup command, a migration from the JSON file). Sensitive fields encrypted at rest.
- Analytics events, no message bodies or amounts: signed_up, bank_linked, first_budget_sent, question_answered, inbound_message, review_sent, trial_ended, paid, cancelled, stopped. A small script prints activation and week-2 reply rates.
- Structured logs and one health route.
- WhatsApp: write the template texts needed for every proactive message as a document for submission. Do not submit them.
- Onboarding trimmed to fit the "very short" rule: fewer messages in a row, duplicate variable-income questions merged into one, consistent name casing.

Acceptance: migration test from a real-shaped JSON file; kill the process mid-write and no data is lost; events fire once each in a simulated week.

### Phase 7: the plan

Goal: `PLAN.md` describes the product as it now is.

- Rewrite it: real-time running, bank sync, both channels, trial and billing, data deletion, per-country behaviour, what is measured, what is still open.
- Update `REPORT.md` known limits.
- No code changes in this phase apart from fixing anything the rewrite shows is wrong, with tests.

Acceptance: a reviewer checks ten claims in the new plan against the code and all ten hold.

---

## 8. Defaults for open owner questions

These came out of Phase 0 and are not yet answered. Build to the default, list
the question again in the phase report, and make each one easy to change (a
config value or one clearly named function).

| Question | Default to build | Phase |
|---|---|---|
| Should a failed OpenAI reply fall back to another model? | No. One provider unless `LLM_PROVIDERS` is set. | done |
| Which Claude model if Claude is used? | Leave `claude-opus-5-5`, low effort, as merged. | none |
| Trial notice and the daily cap | The trial notice is the day's one proactive message. If an event text was promised for that evening, add its one line to the trial notice instead of dropping it. | 1 |
| Trial notice and the Sunday review on the same day | One message: the review carries the trial line. | 1 |
| Is the subscription reminder exempt from the cap? | No. It rides on that day's proactive message when there is one, otherwise it is the day's message. | 1 |
| Event text promised but the slot is used | The event line rides on whatever proactive message goes out that evening; if none can, it is sent first thing after quiet hours on the day. | 1 |
| Bare "forget it" with nothing open | Deletes nothing; reply with one short line. | 4 |
| Is the 40-word cap enough to keep replies short? | Also reject model replies of more than three sentences. | 4 |
| "Say "forget" and the thing to remove it." | Reword to "To remove one, say forget and what it is." | 4 |
| Nigerian price | Config value, no default price shown until set. | 5 |
| When the pay link is sent | With the first Sunday review inside the trial, otherwise the last trial day. | 5 |

Not for this build (needs the owner, list in `BUILD-SUMMARY.md`): moving the
live server on 4400 to the new code; any real Twilio, LoopMessage, TrueLayer,
Mono, Stripe or model key; hosting; submitting WhatsApp templates; pushing the
branch or opening a pull request.
