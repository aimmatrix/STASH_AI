# Stash Assistant: overnight build, run 5 (11 Nov 2026)

Hand this file to a fresh Claude Code session started in
`/Users/ammad/Downloads/Projects/STASH_AI-main`. That session is the
**orchestrator**. It writes no product code itself. The owner is asleep: do not
ask questions, do not wait for approval, work through the whole file.

If the session is interrupted (rate limit, new account, restart) and the owner
says "resume": read `stash-assistant/reports/RUN5-STATE.md` in the product
worktree, `git log --oneline -15`, `git status --short`, then carry on from the
first task not marked done. A builder cut off mid-task left uncommitted edits:
start a new builder for that task and tell it to read `git diff` first.

**Read first, in this order:**
1. `docs/stash-assistant/AGENT-RULES.md` (hard rules, fail-safe rule, gates,
   review bar, verdict format). Give its path to every agent.
2. `docs/stash-assistant/BUILD-LOOP.md` sections 2 to 6 (the loop, gates, report format).
3. In the product worktree `/Users/ammad/Downloads/Projects/stash-wt-assistant-product`:
   `stash-assistant/reports/BUILD-SUMMARY.md`, then `stash-assistant/PLAN.md`
   sections 1, 3.7, 4, 9, 10 and 14.

## Where things stand
- Branch `feat/stash-assistant-product`, local only, tip f0efcbf2, clean.
- Phases 0 to 7 done. Gates: typecheck 0; vitest 0, 75 files, 3,914 passed, 1 skipped; e2e 0.
- Run the three gates before starting and record them in `RUN5-STATE.md`.

## Who does what
| Role | Model | Used for |
|---|---|---|
| Orchestrator | this session | Briefs, gates, commits by path, state file, reports. No product code. |
| Builder, complex | `model: "opus"` | Tasks 8.1 to 8.6 (money, sending, billing, privacy, text rules). |
| Builder, simple | `model: "sonnet"` | Tasks 8.7 and 8.8 (small fixes, documents). |
| Reviewer | `model: "opus"`, a fresh agent that did not build the task | Every task. Same reviewer re-checks reworks. |
| Fixer | `model: "opus"`, fresh | A task still failing after two rework rounds. Then a fresh Opus reviewer. |
| Final reviewer | `model: "fable"` | The whole run, at the end (section "Final review"). |

Use the Agent tool with `run_in_background: false`. Continue the same agent with
SendMessage for reworks. Give reviewers the task text and the diff, never the
builder's summary.

## Working method (kept from the last runs)
- At most **two agents at once**, and only on disjoint files. Agents working in
  parallel run only `npm run typecheck` and their own spec files; the
  orchestrator alone runs the three full gates afterwards, then commits by path.
  Two full suites at once make `test/scenarios.spec.ts` time out; if a 5-second
  timeout appears, re-run that file alone before treating it as a failure.
- Commit a builder's work as `wip(stash-assistant): …` before review, so every
  reviewer has a fixed commit. Reviewers use `git archive` scratch copies.
- After every commit, update `stash-assistant/reports/RUN5-STATE.md` (task,
  commit, gate counts, round, next step) and commit it with the next change.
- The session hit the 5-hour account limit twice last run. Keep briefs tight,
  do not start a third agent, and keep the state file current so a resume is cheap.
- `git diff package.json package-lock.json` after every builder: no new
  dependency, no version bump (scripts entries are allowed).

## Stop rule
1. Review bar: `CHANGES` only for a real defect in the unsafe direction or an
   unmet acceptance item (AGENT-RULES.md). Anything else is an accepted limit.
2. Two rework rounds with the builder; then an Opus fixer and a fresh Opus
   reviewer; then one follow-up and a confirmation. If the confirming reviewer
   supplies a fix proven on a scratch copy with the full suite green, the fixer
   applies exactly that ("reviewer-proven, not separately re-reviewed").
3. Still failing: commit as `wip(...)` with the open defects in the message,
   list it under "Failed, parked" in the report, make sure gates are green
   (revert commit if not, never a reset), and carry on.
4. Stop the whole run only when: gates cannot be made clean; a hard rule would
   have to be broken; the live server on 4400/4401 is found changed or down; or
   three tasks are parked.

## Not for this run
No push, no pull request, no merge to main, no deploy. No live call to Twilio,
LoopMessage, TrueLayer, Mono, Stripe or any model (mock everything). The server
on 4400/4401 is not touched. A stray server on port 4410 (PID 20267, started
from the product worktree) is not ours to stop: leave it, use 4411+ for probes.

---

## Owner decisions this run builds (11 Nov 2026)
1. Build the four gaps: WhatsApp 24-hour window and templates, public sign-up,
   open allow-list, Stripe cancel on delete and refund.
2. Do the smaller fixes.
3. Nigerian users pay through Stripe for now, at **₦6,000 a month**; Paystack comes later.
4. Delete and a full refund both cancel the Stripe subscription.
5. What goes to the AI service: do what is best for cost without losing quality.
6. Sharing a two-word name from a proven card payment in the category library: keep on.
7. The waitlist is paid only. Paying for it gives automatic access to the beta
   when it is ready, then 3 months free from the official launch, then normal
   charging starts. The 3-month clock starts on launch day, not before. (Anyone
   who paid before subscriptions were tracked is treated the same.)
8. Templates: the owner has not chosen; build the defaults in task 8.1.
9. The morning reminder: remind people when it is important, and say why.

Assumptions made from those answers (build them, each one named constant or
function, list each as an owner question in the report):
- A. The Nigerian price defaults to ₦6,000 a month (600000 kobo, NGN, through
  Stripe) as one named constant; `PRICE_NG_MONTHLY` in env overrides it. There
  is no longer an "unpriced" country.
- B. "3 months" is three calendar months from `LAUNCH_DATE`. With `LAUNCH_DATE`
  unset the product is in beta and the clock has not started.
- C. The beta (before `LAUNCH_DATE`) is for paid-waitlist buyers only: a sign-up
  from anyone else creates nothing and gets one line pointing to the waitlist
  page. From launch day anyone can sign up, with the 7-day free week and pay link.
- F. "Automatic access" means a waitlist buyer is let in the moment they sign up
  or text in (matched by phone or email); Stash does not message them first
  (the text-first rule stays). Whether to email them an invite is an owner question.
- D. Delete cancels the subscription at once; a full refund cancels at once.
- E. The reminder is a second message that day only when it carries something
  important; otherwise it is that day's one message.

---

## Phase 8 tasks

Order: **wave 1** 8.1 + 8.3 together; **wave 2** 8.2 + 8.4 together; **wave 3**
8.5 + 8.6 together; **wave 4** 8.7 then 8.8 (one at a time). Each task: build,
gates, wip commit, review, rework, record. Write the brief for each agent from
the text below plus the file list you find; tell each builder which files the
other builder in its wave owns.

### 8.1 WhatsApp 24-hour window and templates (Opus)
Owns: `src/transport/*`, a new `src/transport/templates.ts`, the send call in
`src/scheduler/*`, `docs/whatsapp-templates.md`, `.env.example`, new `test/whatsappWindow.spec.ts`.
- Track the last inbound time per person per app. Inside 24 hours of it, send
  free text as today. Outside it, a WhatsApp message goes only as an approved
  template: Twilio Content API (`ContentSid` + `ContentVariables`), the SID read
  from env per template name (e.g. `WA_TEMPLATE_WEEKLY_REVIEW`). iMessage has no window.
- One table in code maps every `OutboundKind` to: template name and how its
  variables are filled from engine figures, or "only inside the window". A test
  fails if a kind has no entry. Keep `docs/whatsapp-templates.md` in step with
  the table (a test compares names and variable counts).
- Defaults for the template questions: outside the window at most **one
  template a day**, carrying the lead part only; anything else owed rides the
  next message or waits (never lost silently, never sent twice). Pay-link
  templates are category MARKETING, the rest UTILITY. One `en_GB` set and one
  `en` set (Nigerian numbers use `en`). The weekly review template carries the
  headline and next week's amount; the full review follows a reply.
- No SID configured for the needed template: send nothing, record `no_template`,
  do **not** use up the day's one message, keep the part owed.
- Fix the gap found in Phase 7: a send refused or not attempted (untrusted,
  stopped, no template, provider refusal) must not set `lastProactiveDay`.
- Safe direction: when unsure whether the window is open, treat it as closed.
- Acceptance: tests for inside / outside / exactly 24 hours, per kind; no SID;
  one template a day; variables are engine figures only (the number guard
  rules still hold); refused sends leave the day free; iMessage unchanged; demo
  `out/` byte-identical.

### 8.3 Billing changes (Opus)
Owns: `src/billing/*`, `src/server/stripe.ts`, `src/server/linkRoutes.ts`,
`src/brain/trial.ts`, `src/brain/stop.ts` (delete path only),
`src/server/earlyAccessBuyers.ts`, `src/copy/billing.ts`, `src/copy/linking.ts`,
`.env.example`, new `test/billingRun5.spec.ts`.
- Delete my data cancels the Stripe subscription at once (mocked
  `DELETE /v1/subscriptions/{id}`) before the record is removed; if the cancel
  fails, delete still completes and one operator log line says billing needs a
  manual cancel. The confirmation no longer points to BILLING.
- A full refund of the current payment cancels the subscription at once; the
  refund line carries no restart link unless the cancel succeeded.
- Every Stripe call gets a timeout (`AbortSignal.timeout`, about 8 s, one constant).
- Beta and launch: `LAUNCH_DATE` (ISO date) in env. Paid-waitlist buyers (matched
  by phone or email from the early-access buyers file) and people with only
  `paidAt` are "founders": free during the beta and until three calendar months
  after `LAUNCH_DATE`; then the normal end-of-free-period flow (notice the day
  before, pay link, follow-up), through the daily-cap rules. No founder is ever
  charged or cut off before that date. Replace the "legacy keeps access for
  ever" rule in `accessOf`. CANCEL from a founder with no subscription: one line
  saying there is nothing to cancel and when their free period ends.
- Nigerian users pay ₦6,000 a month through Stripe (assumption A: default
  600000 kobo in `src/billing/price.ts`, `PRICE_NG_MONTHLY` overrides; a
  malformed override falls back to the default, never to "no price"). Every
  text, page and the checkout show ₦6,000. Keep `settleTrialPrice` correct for
  people already marked unpriced (they get a pay link before access ends); the
  "price coming soon" copy stays only for a country with no price at all.
- Expose one function `isFounder(profile)` (paid-waitlist buyer by phone or
  email, or `paidAt` only) and one `betaOpen(now)` (`LAUNCH_DATE` unset or in
  the future) for task 8.2 to use.
- Put the checkout, portal, cancel and refund lookup behind one small
  `PaymentProvider` interface with Stripe as the only implementation, so
  Paystack can be added later. No Paystack code.
- Safe direction: never charge or cut off a founder early; never end access
  without a payable link first; never leave a deleted person's subscription live
  without the operator line.
- Acceptance: a test per bullet, including launch date unset / in the future /
  past by 2 months / past by 3 months and a day (a founder is then charged the
  normal price for their country); delete with cancel ok and
  failing; refund then cancel; timeouts; an NG user's checkout amount and
  currency in both price cases; existing billing, price and stop specs green.

### 8.2 Public sign-up and open allow-list (Opus)
Owns: `src/server/routes.ts`, `src/server/rateLimit.ts`, `src/server/inbound.ts`,
`src/brain/onboard.ts`, `src/copy/replies.ts`, `web/` (a small public sign-up
page only if one is needed for tests), `.env.example`, new `test/publicSignup.spec.ts`.
- `POST /api/signup`: public, no admin secret, registered with or without
  `SIMULATOR=1`. Body: name, phone, email, app (whatsapp or imessage), country,
  consent (must be true). Creates a **pending** account through the existing
  bank-in-chat path and sends nothing (the text-first rule stays). The reply is
  the same whether or not the number already exists: the text-first line and a
  link that opens a chat with Stash's number. Never returns a user id, a token
  or whether the person exists.
- Limits: per IP and per phone (reuse the sign-up limits), a body size cap, and
  an allowed-origin list (`SIGNUP_ALLOWED_ORIGINS`, CORS) for the marketing site.
  A known trusted number cannot be changed by a sign-up (already the rule; keep it).
- Allow-lists: `ALLOWED_WHATSAPP_NUMBERS=*` / `ALLOWED_IMESSAGE_NUMBERS=*` (or
  one `ALLOW_ALL_NUMBERS=1`; choose one, document it) means anyone who has
  signed up may text. A number with no account that texts in gets at most one
  short line with the sign-up address per day (rate limited), nothing else, and
  no account is created. With the list unset the behaviour stays as today.
- Beta gate (assumptions C and F): while `betaOpen(now)` is true, only a founder
  (`isFounder`, from task 8.3, already landed in wave 1) can sign up or be let
  in by the open allow-list. Anyone else: nothing is created, and the reply (or
  the one-a-day inbound line) points to the waitlist page. The reply must not
  reveal whether a given number or email is on the waitlist beyond "you're in"
  for the person themselves. From `LAUNCH_DATE` on, anyone can sign up.
- Safe direction: when unsure, create nothing and send nothing.
- Acceptance: a test per bullet, including a founder and a non-founder before
  and after launch; the admin `POST /api/onboard` unchanged; lockdown spec green.

### 8.4 What goes to the AI service (Opus)
Owns: `src/brain/prompt.ts`, `src/brain/context.ts`, `src/engine/categoryLibrary.ts`
(the labelling call only), `src/brain/llm.ts`, `src/brain/openai.ts`,
`claude.ts`, `gemini.ts`, a new `scripts/eval-replies.ts`, new `test/aiContext.spec.ts`.
Goal: lower cost and less personal data, with reply quality at least as good.
- Privacy: never send the raw bank text of a payment to a person, an own-account
  move, or anything with an account number, sort code, NUBAN, phone or email to
  the labelling call (those stay with the question system). In the thread sent
  with a reply, mask phone numbers, emails and long digit runs. Send the first
  name only.
- Cost: put everything stable first (system prompt, rules, tool or format text)
  and everything that changes last, so provider prompt caching can apply; send
  only the context fields the topic needs (a spend log does not need goals; an
  afford question does); cap the thread at what the reply needs (keep 8 as the
  ceiling, fewer when the message is a simple log); skip the model when the
  rules reply is already confident and complete (state the rule and test it).
  Labelling: one batched call, never repeated for a key the library or the
  person's own rules already answer.
- Quality: remembered plans and facts stay in (they make replies personal).
  Tone and length rules unchanged. The number guard is unchanged.
- Measure, offline: a test builds the prompt for a fixed set of 12 contexts
  before and after and reports size; target at least 25% smaller on average,
  with the same mocked replies passing the guard. `npm run eval:replies` is a
  script the owner can run later with a real key; **do not run it**.
- Acceptance: the tests above; no person-shaped or account-like text in any
  outgoing request body across the simulated week (assert on the mocked fetch
  bodies); existing provider, guard and memory specs green.

### 8.5 The morning reminder goes when it matters (Opus)
Owns: `src/scheduler/proactive.ts`, `src/scheduler/scheduler.ts` (cap logic
only, after 8.1 has landed), `src/copy/messages.ts`, new `test/reminderImportance.spec.ts`.
- The opt-in reminder is exempt from the one-a-day rule only when it carries
  something important: a bill due today or tomorrow, the week already over or
  about to be (one named threshold), pay landed and not yet counted, the free
  period ending within a day, or a promised event today. Otherwise it is that
  day's one message. Every important reminder says why in its first sentence.
- One named function decides "important", with the list in a comment.
- Safe direction: when unsure, not important (one message a day).
- Acceptance: a test per reason, the not-important case, both currencies, quiet
  hours, and the daily-cap spec updated only where this rule changes it.

### 8.6 Spend sentences that still log wrongly (Opus)
Owns: `src/brain/rules.ts`, `src/money.ts`, `test/sentences.spec.ts`.
Fix by meaning, fail-safe (log nothing and ask when unsure), with table rows:
- "spent £1 500 on rent", "£5 000": never £1 or £5 (the full amount, or ask).
- "₦5 thousand", "₦2 billion", "£1.5 m": the full amount, or ask.
- Not spends: "I saved £50", "put £20 aside", "returned the jacket, £50 back",
  "Sam sent £15 for the pizza", "sold my bike for £100", "won £50", "found £10",
  "my balance is £340", "I've got £50 in cash", "took out £50 cash", "the
  tickets are £40 each", "a pint is £6 here".
- "spent £20 on lunch yesterday" / "last night": dated yesterday if the week
  allows it, otherwise ask; never today.
- "3 coffees at £2.50 each": the total, or ask; never the unit price alone.
- "a £2 coffee and a £3 cake": both, or ask; never only the first.
- A range ("£10-15"): ask.
The reviewer adds at least ten sentences of each kind the builder did not write.
Every existing table row stays green; `readAmount`'s decision table stays one table.

### 8.7 Small fixes (Sonnet)
- `package.json` `engines.node` to `>=22.5`.
- A live server (no `SIMULATOR=1`) with `CLOCK_MODE` not `real` logs one clear
  warning at start and `/api/health` reports the clock mode.
- The panel's Pause button texts "pause", not STOP (`src/scheduler/scenarios.ts`).
- Code comments that cite old PLAN.md section numbers point at the new ones.
- `README.md` brought up to date (what it is, how to run, env vars, commands).
- `REPORT.md`: add the three Phase 2 limits the last review found missing.
Each behaviour change with a test. Sonnet builder, Opus reviewer.

### 8.9 Waitlist holding mode: one welcome, one reply, then silence (Opus)
Added 11 Nov 2026 by the owner, mid-run. Run it after 8.2 has landed (it needs
8.1's templates and 8.2's inbound path) and before 8.8, so 8.8 documents it.
Owner decision (supersedes assumption F for this one message only): once the
system is live but **before the beta opens**, every paid-waitlist buyer gets
ONE welcome message from Stash. Anyone who texts Stash in that period gets ONE
holding reply, ever, then nothing. The point is to keep people informed at
almost no cost: no model call, no account, no further replies.
Owns: `src/server/inbound.ts` (one early branch at the top only), new
`src/waitlist/holding.ts`, new `src/copy/waitlist.ts`, new
`scripts/waitlist-welcome.ts` (+ an npm script), one entry in
`src/transport/templates.ts` and `docs/whatsapp-templates.md`, `.env.example`,
new `test/waitlistHolding.spec.ts`.
- Switch: `WAITLIST_MODE=1` in env. On: every inbound text goes through the
  holding path only. No brain, no model, no onboarding, no account created, no
  category labelling, no held sign-up flush. Off (unset): behaviour unchanged.
- Holding reply: the first text from a number gets the holding line as free
  text on the same app. It is a reply, so the WhatsApp window is open and
  iMessage has just been texted. Record `holdingRepliedAt` per number (store
  `kv`, keyed by a hash of the E.164 number, not the plain number). Every later
  text from that number is dropped silently, with no send and no model.
  Claim before sending, so two texts at once get one reply. The same line goes to
  everyone, buyer or not, so the reply never shows whether a number is on the
  waitlist. STOP (any opt-out word `isOptOutInput` knows) gets nothing and marks
  the number opted out. The webhook still answers 200 at once and the existing
  repeat-drop still applies.
- Welcome broadcast: `npm run waitlist:welcome`. It is a dry run by default
  (prints who would get what, numbers masked) and sends only with `--send`.
  Buyers come from `src/server/earlyAccessBuyers.ts`. Skip refunded buyers,
  buyers with no phone and opted-out numbers. The app is the buyer's `app`,
  else WhatsApp. Once ever per number: claim a `welcomedAt` ledger entry in the
  same `kv` before sending. A provider failure records `failed` and leaves the
  number retryable. A re-run sends only to buyers not yet welcomed. For this
  script the buyer list is the allow-list.
  - WhatsApp: Stash texts first, so the message must be an approved template
    (`waitlist_welcome`, Content SID from `WA_TEMPLATE_WAITLIST_WELCOME`, no
    variables, category UTILITY, en_GB and en sets like the other templates).
    No SID: send nothing and record `no_template`.
  - iMessage: LoopMessage cannot start a conversation without its paid
    "init conversations" option. Send only when `LOOPMESSAGE_CAN_INITIATE=1`,
    through the existing 2-minute pacer. Otherwise record `cannot_initiate`.
  - End with a count per result (sent, already, no_template,
    cannot_initiate, failed, skipped). Write a CSV of buyers who were NOT reached,
    with email and no phone, so the owner can email them. Path printed; gitignored.
- Copy (`src/copy/waitlist.ts`, owner may edit; keep it short, no figures):
  Welcome: "Hi, it's Stash 👋 Thank you for joining the Stash Assistant
  waitlist. You're in. We'll keep you posted as we build and message you here
  as soon as the beta is ready for you. When it's live, Stash tells you what you
  can safely spend this week and each day, answers quick questions like 'can I
  afford this?' or 'spent £12 on lunch', warns you when a day goes over, and
  sends a short recap every Sunday. Nothing to do for now. Speak soon!"
  Holding: "Thanks for your message! Stash isn't live yet, so I can't chat just
  now, sorry. We'll let you know as soon as it's up and running."
  The WhatsApp template body is the welcome text word for word (record it in
  `docs/whatsapp-templates.md` for submission).
- Safe direction: when unsure, send nothing. Never two welcomes, never two
  holding replies, never a model call in this mode.
- Acceptance: mode off means unchanged behaviour (existing specs green).
  Mode on: first text gets one reply; the second and third get nothing; the model
  mock is never called; no user is created. Two texts at once get one reply. STOP
  gets nothing and the broadcast skips that number. A buyer and a non-buyer get
  the same line. The broadcast dry run sends nothing; `--send` is idempotent on a
  re-run. Refunded buyers are skipped. WhatsApp with no SID records `no_template`.
  iMessage without initiate records `cannot_initiate`, and those buyers go in the
  CSV. Both apps are mocked; no live provider call.

### 8.8 Documents (Sonnet, last)
- `PLAN.md` and `REPORT.md` updated for everything in Phase 8; the open
  questions list updated (drop the ones this run settled, add assumptions A to E
  and anything new); `docs/whatsapp-templates.md` final; `.env.example` complete.
- `docs/stash-assistant/OWNER-SETUP.md` (in STASH_AI-main, already written):
  correct any env var name or step that Phase 8 changed. Do not rewrite it.
- An Opus reviewer checks at least 20 claims against the code, as in Phase 7.

Then write `stash-assistant/reports/PHASE-8.md` (BUILD-LOOP.md section 6
format, plus "Failed, parked" and "Accepted limits in the unsafe direction").

---

## Final review (Fable), and the loop after it
When Phase 8's report is committed and the whole-branch gates are green:

1. Start one **Fable** reviewer (`model: "fable"`). Give it AGENT-RULES.md, this
   file, `reports/PHASE-8.md`, and the diff `f0efcbf2..HEAD`. It works from a
   scratch copy and must: run the three gates; read the whole diff; check every
   owner decision and assumption above is built as written; probe across task
   boundaries (a template send for a founder's free-period notice; a public
   sign-up, STOP, then delete with a live subscription; a Nigerian founder through
   beta sign-up, launch, the 3 free months, the pay link and a ₦6,000 checkout; a
   non-founder refused during the beta and accepted after launch; the reminder on a day with a
   template already sent; what the model receives during each); and look for
   anything that would hurt a real person: a wrong figure, a wrong charge, a
   message to someone who stopped or was deleted, personal data sent or logged.
   Verdict: `PASS` or `CHANGES` with numbered findings (file:line, input,
   observed, expected, the test that proves it fixed), using the same review bar.
2. On `CHANGES`: give each finding to an Opus fixer (group by file, two at a
   time at most), run the gates, commit, and send the fixes back to the **same**
   Fable reviewer for confirmation. Repeat.
3. Finish when Fable returns `PASS`, or after **three** Fable rounds. Findings
   still open after round three are listed under "Open after final review" in
   `PHASE-8.md` with the reviewer's exact text; do not loop further.

## When you finish or stop
- Update `stash-assistant/reports/BUILD-SUMMARY.md`: the Phase 8 line (commit,
  test count, rework rounds), "Failed, parked", the Fable verdict and round
  count, every open owner question in one list, and what is still needed before
  real users.
- Update the memory note
  `~/.claude/projects/-Users-ammad-Downloads-Projects-STASH-AI-main/memory/project_atlas_smart_memory_events_2026-11-09.md`
  with one dated line: branch, tip, gate counts, what is left.
- End your last message with: branch, last commit SHA, gate results with exit
  codes, the Fable verdict, anything parked, and the report paths.
