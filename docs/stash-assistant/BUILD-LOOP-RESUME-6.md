# Stash Assistant: run 9 brief (the owner's answers of 15 Nov 2026)

Written 15 Nov 2026 after a review of run 8. This is the brief for the next
build. The builder is Opus (orchestrator). The live tester afterwards is Terra
(Codex `gpt-6.1-terra`), using `RUN9-TERRA-TEST.md` in this folder.
Read it with `BUILD-LOOP-RESUME-4.md` sections 3 and 4 (rules, roles, review
loop) and `AGENT-RULES.md`. Those apply unless this file says otherwise.

- Base: the tip of `origin/feat/stash-assistant-product` when the run starts
  (`f7aced62` at 15:33 UTC on 15 Nov; other sessions push to it, so fetch and
  record the tip you start from; "the base" below means that commit). This is
  the branch the live demo deploys from. It has commits `main` lacks (open
  chat, shopping fixes). Do NOT base on `main`.
- Work in the checkout you were given, on a new branch `feat/assistant-run9`
  created from that tip. Workers never run `git worktree add`.
  `stash-wt-assistant-product` is behind and is left alone. Before the PR,
  merge the branch's newer tip in if it has moved, and re-run the gates.
- State file: `stash-assistant/reports/RUN9-STATE.md`. Reports:
  `reports/PHASE-20.md` to `PHASE-25.md`, and a Run 9 block at the top of
  `reports/BUILD-SUMMARY.md`.
- PR target: `feat/stash-assistant-product`.

## 0. What is live today (checked 15 Nov 2026)

- Demo service: Railway project `illustrious-wonder`, service `STASH_AI`,
  `https://stashai-production.up.railway.app`, on the base. Pushing does not
  deploy; `railway redeploy -s STASH_AI --from-source -y` does.
- Switches on there: `OPEN_CHAT_ENABLED`, `SEARCH_ENABLED`, `SPLIT_ENABLED`,
  `TYPING_ENABLED`, `REACTIONS_ENABLED`. `SHARE_SEARCH_PRICES=0`.
  TrueLayer is the sandbox. No Stripe, no Plaid, no Mono keys.
- The model is Grok: `LLM_PROVIDERS=openai,claude,gemini,xai` with only
  `XAI_API_KEY` set. The owner wants this left as it is.
- WhatsApp there is the Twilio sandbox (`TWILIO_WHATSAPP_JOIN_TEXT` is set).
- The old waitlist service (`stash-assistant-production`, `d52e688c`) is a
  different project. Never touch it in this run.

## 1. Rules for this run

1. `AGENT-RULES.md` hard rules 1 to 14 apply to every worker, with the paths
   changed to the run 9 worktree. Ports 4431 and up.
2. Every new behaviour sits behind a switch that is off unless the value is
   exactly `'1'`. With every new switch off, replies and `out/` are identical
   to the base. The two exceptions are fixes that apply always: task 20.1
   (only reachable with `PLAN_AUTO_ENABLED=1`) and task 20.2.
3. No new dependency, no version bump.
4. No live call to a bank, Stripe, a model, Twilio or LoopMessage from tests.
   The orchestrator alone may read public provider documentation.
5. Never print a key. Railway values are read only with the value hidden.
6. A worker never commits. The orchestrator commits named files only.
7. Do not ask the owner anything during the run. Build the default, make it
   one named constant, and add the question to section 9.
8. Gates, each on its own with its own exit code, from a scratch copy:
   `npm run typecheck`, `npx vitest run`, `npm run e2e`, `npm run eval:plan`.
   Record the baseline counts on the base first. `test/presence.spec.ts`
   "typingWhile" and `test/sqliteStore.spec.ts` "three processes" can fail
   under load and pass alone: re-run alone before calling it a failure.

## 2. Order

20.1, 20.2, 20.3 (small fixes) -> 21.1 (the big one) -> 21.2, 21.3 -> 22.1 ->
23.1, 23.2 -> 24.1, 24.2, 24.3 -> 25 (review, PR, deploy, hand to Terra).
21.1 lands before 21.2, 21.3, 22.1 and 20.3's tests are re-run after it,
because they all read the bank record.

---

## Phase 20: fixes from the review

### 20.1 A bare "undo" must only undo the last thing (R1)

Defect, reproduced on merged `main`: with `PLAN_AUTO_ENABLED=1`, for 7 days
after an automatic Sunday budget change, a bare "undo" reverts the budget even
when the person has talked about something else since.
- "going out for drinks on friday" (saved as an event), then "undo": the budget
  goes back and two categories are frozen for 4 weeks; the saved event stays.
- Three days later: "what can i spend today", then "undo": same.

Cause: `src/brain/planTurn.ts` `planAutoTurn` (the `said === 'undo'` branch,
near line 777) only checks `state.undo` for a newer record. Events, memory and
plain questions leave no undo record, so the router's `isLastThing` rule
(`src/brain/router.ts:1731`) is bypassed.

Build:
- A bare "undo" reaches the automatic change only when that change is the last
  thing that happened for this person: nothing they said and nothing Stash
  did for them after `planAuto.last.at`. Use the same rule the router uses
  (share one function; do not write a second copy).
- Otherwise return false and let the router handle "undo" as it does today.
- Wording that names the budget ("undo the budget change", "put my budget
  back", the existing `readAutoSentence` forms) keeps working for 7 days.
- FAIL-SAFE: when unsure whether "undo" means the budget, change nothing and
  let the router answer.

Tests: both repros above fail before and pass after; the Sunday-then-"undo"
straight away case still reverts.

### 20.2 Shared search prices are off unless switched on (184)

Parallel has not agreed to price reuse. Today sharing is on whenever
`SEARCH_ENABLED=1` unless `SHARE_SEARCH_PRICES` is 0/false/off/no
(`src/prices/book.ts` `shareSearchPrices`).

Build: sharing is on only when `SHARE_SEARCH_PRICES` is exactly `'1'`. No read
and no write of `searched_prices` / `searched_finds` otherwise. Update the
tests that assumed the old default, `.env.example`, `PLAN.md` and
`docs/privacy-additions.md`. The demo already runs with it off.

### 20.3 A locked person gets only the reconnect message (R4)

With `BANK_REQUIRED=1`, a person locked out after the 7-day grace period still
gets free-week and billing messages (the scheduler's promised parts are not
stopped by `bankLocked`).

Build: while `bankStanding` is locked, nothing proactive goes except the
reconnect messages `bankRequiredTick` already sends. STOP, START, HELP,
"delete my data", the bank commands of 21.1 and the reconnect link still get
their replies. A billing note that fell due while locked is settled, not sent
later (the same way STOP settles them). Task 22.1 pauses the charge, so no
payment message is owed.

---

## Phase 21: bank

### 21.1 More than one bank (R2). Switch: `MULTI_BANK_ENABLED`

The owner wants people to link several banks, and wants a re-link of the same
bank to remove the old connection.

Today `UserState.bank` is one `BankSync` (`src/types.ts:771`), read in 43
places across 13 files, and `completeRelink` (`src/bank/sync.ts:486`) replaces
it without revoking the old credential.

Data (additive, so switch-off stays identical):
- `state.bank` stays as the first bank. Add `state.moreBanks?: BankSync[]`.
- Each record gains `id` (short random), `institution` and `linkedAt`.
- One helper, `banksOf(state)`, returns them all. New code never reads
  `state.bank` directly; existing reads move to the helper only where the task
  needs it. `MAX_BANKS = 4`.

Linking rules:
- "link another bank" / "add a bank" / "connect my other bank": sends a link
  page whose token says "add".
- Same bank again (same provider and institution, or any account id already
  held): the new connection REPLACES that record, and the old credential is
  revoked at the provider (`revoke`). This applies to every provider through
  the shared path, so Plaid is covered without Plaid work.
- A re-link opened from a broken bank's reconnect link replaces that record
  whichever bank they pick, and revokes the old credential.
- A different bank through an "add" link is added.
- Revoking is best effort: a failure is logged (no token in the log) and never
  blocks the new link. Only a credential that is being replaced or removed is
  ever revoked.
- Another bank must be in the person's currency (the existing `LinkError`).

Chat:
- "my banks": one line per bank with its state (working, needs reconnecting).
- "remove Monzo" / "disconnect my bank" / "remove bank": Stash asks "Are you
  sure? Reply REMOVE to disconnect Monzo." Only a bare REMOVE within 10 minutes
  does it (the same shape as DELETE in `src/brain/stop.ts`). Anything else
  cancels. With several banks and no name given, ask which one.
- Removing: revoke at the provider, drop the credential and the record, keep
  the payments already stored, stop reading. One confirmation line.
- Removing the last bank with `BANK_REQUIRED=1`: say Stash needs a bank to
  work and send a link.

Money rules (these are the review bar for this task):
- Each bank syncs on its own. One bank failing never stops another.
- A payment is never dropped or merged because another bank has a payment of
  the same day, amount and wording. The content match used on re-link applies
  only inside the one record being replaced.
- A transfer between two linked banks is a move between own accounts, not a
  spend plus an income (`src/engine/moves.ts`, own names from every bank).
  When unsure, ask; never guess.
- No payment is counted twice when a bank is removed and added again.

Bank required with several banks: the standing is the worst of them. A broken
bank starts its own 7 days; after that the person is locked until they
reconnect it or remove it. Removing a broken bank while another works lifts
the lock.

"Delete my data" revokes every bank. STOP is task 21.3.

Tests: add, replace-same, re-link-different, remove with and without the
confirmation, wrong word cancels, two banks with identical-looking payments,
transfer between banks, one bank failing, lock and unlock by removal, delete
revokes all, switch off leaves `state.moreBanks` unwritten and every existing
test unchanged.

### 21.2 Warn before a TrueLayer consent ends (R5)

Only Plaid fills `consentExpiresAt` today, so TrueLayer users get no warning.

Build:
- TrueLayer's `/data/v1/me` is documented to return `consent_expires_at`. The
  orchestrator checks the public documentation; if it is there, read it at
  link time and at each sync and keep it as `consentExpiresAt`. Mark the code
  UNVERIFIED until Terra's sandbox check (test T-B4).
- When no provider date exists: `consentExpiresAt = linkedAt + CONSENT_DAYS = 90`,
  with `consentEstimated: true`. The warning then says "around" the date.
- A bank linked before this run has no `linkedAt`: no estimate, no warning.
- The warning goes 7 days before, once per consent, as today.

### 21.3 STOP keeps the bank, but stops reading it (R3)

The owner does not want STOP to disconnect the bank, and wants an "are you
sure?" step. STOP itself must stay instant: an opt-out that asks a question
first breaks the messaging rules. So the confirmation step sits on removing
the bank (21.1), and STOP changes like this:
- The one STOP confirmation gains a line: the bank is still connected and is
  not read while stopped; reply REMOVE BANK to disconnect it, or DELETE MY
  DATA to erase everything.
- While stopped, no bank read happens at all. START reads the missed days
  silently (old days), then carries on.
- REMOVE BANK and its REMOVE answer work while stopped.
- `STOPPED_DISCONNECT_DAYS = 30`: a person stopped for 30 days has every bank
  revoked and the credentials dropped, silently. Payments stay. START after
  that asks them to link again. (Confirmed by the owner.)
- Templates and the Twilio sandbox wording change with this: update
  `docs/whatsapp-templates.md`.

### 21.4 Plaid: on hold (187)

No Plaid access yet. No Plaid task in this run. `BANK_PROVIDER_GB` stays
`truelayer`. Do not remove the Plaid code.

---

## Phase 22: billing

### 22.1 No charge while locked out (191). Switch: rides on `BANK_REQUIRED`

Build:
- During the 7 grace days nothing changes: the person still gets answers.
- When the standing becomes locked and there is a live subscription and the
  provider has `pauseCollection` (`src/billing/provider.ts:40`, already used by
  `billing/founderPause.ts`): pause with no end date. Record
  `sub.bankPause = { pausedAt }`.
- The lock message says payments are paused until the bank is reconnected.
- When the lock lifts (reconnected, or the broken bank removed while another
  works): resume, clear the record, one line in the "you're linked again"
  message.
- Never end a founder pause early: resume only when no other pause is due.
- A failed pause or resume call is retried on a later tick and logged. The
  person is never told twice.
- `LOCK_FREEZES_TRIAL = false`: the free week keeps counting while locked
  (confirmed by the owner).

Tests with the fake provider: lock pauses once; relink resumes once; founder
pause not disturbed; a failed call retries; no provider method means no call
and no claim in the message that payments are paused.

---

## Phase 23: new features

### 23.1 Big payment note, like Solon in the app (189). Switch: `LARGE_PAYMENT_ENABLED`

The app's version is `supabase/functions/notify-large-transaction` on `main`:
a push for any new money out at or above the person's threshold (default
£100), internal transfers excluded: "Currys: £240.00 left your account."

Build for the assistant:
- Trigger: a payment out that arrives in a bank sync, dated today or
  yesterday, at or above the threshold. Never from the history read at link
  or re-link time. Never a move between own accounts or into a goal.
- Threshold: `LARGE_PAYMENT_DEFAULT` = £100 / ₦50,000. "tell me about payments
  over £250" changes it; "stop telling me about big payments" turns it off for
  that person; "tell me about big payments again" turns it back on.
- Wording, two short sentences, figure from the engine only:
  "£240 went to Currys today. That leaves you £31 for today."
- One note per sync: the largest, plus "and 2 more over £100" when there are
  more.
- A payment Stash has to ask about (uncertain) gets its question, not a note.
- Delivery: it is the day's one proactive message, unless
  `URGENT_NOTES_ENABLED=1`, when it goes at once as its own message. Quiet
  hours, STOP, pause, the lock and the free-week rules all hold. Outside the
  WhatsApp window it needs a new template, `stash_large_payment`.

### 23.2 Affiliate links on search results (190). Switch: `AFFILIATE_ENABLED`

`src/search/offers.ts:807` leaves `affiliateUrl: null`. The app's helper is
`lib/affiliate.ts` on `main` (Skimlinks redirect, Amazon tag, disclosure
line).

Build `src/search/affiliate.ts`:
- Wrap a result's link after ranking. Order, price and which results show
  never depend on it (keep the existing rule at `offers.ts:1090`).
- Skimlinks for every merchant except Amazon when `SKIMLINKS_ID` is set.
- Amazon links are never wrapped or tagged: the owner confirmed on 15 Nov that
  the Associates account does not allow links in messages. Build no Amazon
  switch.
- The first reply in a conversation day that carries a wrapped link ends with
  "Stash may earn a small commission, at no extra cost to you."
- A wrapped link is never stored in the price book or shared finds, and never
  sent to a model.
- Split pages and bank links are never wrapped.
- The ID is the app's public one (`EXPO_PUBLIC_SKIMLINKS_ID` in
  `/Users/ammad/Downloads/Projects/STASH_AI-main/.env`); the orchestrator sets
  it on the demo service without printing it.

---

## Phase 24: documents and the website

### 24.1 Privacy policy additions (186)

`stash-assistant/docs/privacy-additions.md` has 12 `[OWNER: ...]` gaps.
- Close in code, each with a named constant: closed owe notes and forgotten
  memory items are deleted, not hidden, by "forget"; searched price rows older
  than `PRICE_ROW_DAYS = 30` are removed; backups older than
  `BACKUP_KEEP_DAYS = 30` are removed; usage events older than 13 months are
  removed; owe names are kept out of model context.
- Close by reading public terms (orchestrator): how long Twilio, Meta,
  LoopMessage, Parallel and xAI keep content. Name xAI as the model provider,
  since Grok is what runs. Say "we remove names where we can", not "never".
- Data processing agreements (owner, 15 Nov): in place with xAI, Twilio and
  LoopMessage. Not yet with Parallel or TrueLayer: name both as processors on
  their standard terms, and claim no signed agreement for them.
- Then write the final wording into `PRIVACY_POLICY.md` and
  `marketing-site/privacy/index.html` on a separate branch off `origin/main`
  and open a PR. Publishing the site is a separate step the owner approves.

### 24.2 WhatsApp templates up to date (188)

- Bring section 4 of `docs/whatsapp-templates.md` in line with the code's
  current wording (`src/transport/templates.ts`), add the new ones from this
  run (large payment, locked with payments paused, bank removed), keep the
  test that the document and the code agree.
- Write `scripts/submit-templates.ts`: Twilio Content API create plus the
  WhatsApp approval request, both languages, dry run by default, safe to run
  twice (skips a name that exists).
- Run the dry run and put its output in `reports/PHASE-24.md`.
- The owner says the Twilio account is paid and has a WhatsApp sender, and
  has approved submitting. The demo itself still uses the sandbox
  (`TWILIO_WHATSAPP_JOIN_TEXT`), so the script first lists the account's
  WhatsApp senders. If a registered sender is there, the orchestrator submits
  once, after the review in 25.1 passes, with the Twilio values taken from the
  demo service through `railway run` and never printed. If only the sandbox is
  there, stop and say so.

### 24.3 The `/start` page and the briefs (R6)

- `/Users/ammad/Downloads/Projects/stash-wt-signup-page`, branch
  `feat/assistant-signup-page`: 3 local commits (`2ccc1f51`, `81eee16e`,
  `57b4f059`), 214 behind `main`, never pushed. The page is live on
  stashai.co.uk, so a site deploy from `main` would remove it. Bring the
  branch up to date with `origin/main` in a scratch worktree, check the page
  and `/s/*` forwarding still build, push, open a PR to `main`.
- Commit the briefs in `docs/stash-assistant/` (the `.md` files only) on a
  docs branch off `origin/main` and open a PR. They are untracked in the
  shared checkout today.

---

## Phase 25: review, PR, deploy, hand over

### 25.1 Independent review

A fresh reviewer that wrote none of the run reads the whole diff from
the base, with the review bar in `AGENT-RULES.md`, plus these leftovers from
run 8 that never had a verdict: tasks 18.1, 18.2, 18.3. Fix what it finds,
re-review until it passes or three rounds are used.

### 25.2 PR

PR `feat/assistant-run9` into `feat/stash-assistant-product`. Body: what
changed, the switches, the gate results, what is unverified.

### 25.3 Deploy to the demo service only

Only after 25.1 passes and all four gates are green on the merged branch.
1. Back up the database first (the `RUN_BEFORE_START` way the 15 Nov deploys
   used; check integrity; remove the variable after).
2. Set on `STASH_AI`: `MULTI_BANK_ENABLED=1`, `LARGE_PAYMENT_ENABLED=1`,
   `AFFILIATE_ENABLED=1`, `SKIMLINKS_ID`. Leave `BANK_REQUIRED` and
   `PLAN_AUTO_ENABLED` off on the demo: Terra tests those on the local
   simulator.
3. `railway redeploy -s STASH_AI --from-source -y`, then check health.
4. Never deploy to `stash-assistant-production`. No app release, no OTA, no
   Supabase command.

### 25.4 Hand to Terra

Give Terra `RUN9-TERRA-TEST.md` with the deployed commit filled in. Fix what
Terra finds through the same review bar, redeploy, and have Terra re-run only
the failed cases.

---

## 9. Owner answers of 15 Nov 2026 (settled; build these)

1. WhatsApp sender: the Twilio account is paid; submit the templates (24.2).
2. Amazon affiliate links in messages: not allowed. Never wrap Amazon.
3. Disconnect the bank after 30 days stopped: keep.
4. Data processing agreements: xAI, Twilio, LoopMessage. Not Parallel or
   TrueLayer yet.
5. The free week keeps counting while locked out (`LOCK_FREEZES_TRIAL = false`).
6. Big payment threshold for Nigeria: ₦50,000.

Still open, nothing to build: Parallel's agreement to price reuse (sharing
stays off), and Plaid access (on hold).
