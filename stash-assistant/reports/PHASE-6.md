# Phase 6 report: ready to run
Branch and commit: feat/stash-assistant-product @ 7aeac095 (this report is committed on top). Phase start e13155ea (3,766 passed, 1 skipped).
Gates on 7aeac095 (keys unset, each run alone, no pipe): typecheck exit 0; vitest exit 0, 75 files, 3,914 passed, 1 skipped; e2e exit 0, sam/priya/jay/alex 0 problems each, guard.log 4 rejected replies.
`out/` changed in the four persona files only, by intent (task 6.3's shorter onboarding: the two-sentence welcome, "Got it," joined to the note, Jay's merged pay question, Priya's question wording); guard.log unchanged.

## Failed, parked
None.

## Tasks
| Task | Commits | Rounds | Final verdict |
|---|---|---|---|
| 6.1 SQLite store | b1b9250d, 04f6b33f | 1 rework round | PASS, no findings |
| 6.2 analytics, structured logs, health route | 7aeac095 | builder, first review | PASS, no findings |
| 6.3 WhatsApp templates, shorter onboarding | b8e1fa7f, a9e57e84 | 1 rework round | PASS, no findings |

6.1 and 6.3 were built in parallel on disjoint files.

### Task 6.1: SQLite store
- **Files:** new `src/store/sqlite.ts`, `src/store/migrate.ts`, `src/store/backup.ts`, `scripts/migrate-json.ts`, `scripts/backup.ts`; changed `src/server/index.ts` (the server always uses SQLite at `DATA_DB`, default `data/stash.sqlite`; 60-second flush; close on shutdown), `src/bank/vault.ts` (exports `readKey`, `mayStorePlain`), `.env.example` (`STORE_KEY`, `DATA_DB`), `package.json` scripts (`migrate:json`, `backup`).
- **Behaviour:** Node's built-in `node:sqlite` (no new dependency). WAL, `synchronous=FULL`, one `BEGIN IMMEDIATE` transaction per put, `secure_delete` on. Every user record is one AES-256-GCM value keyed by `STORE_KEY`; the row key and the phone are HMAC hashes (`findByPhone` queries the hash). The store loads every user into memory and `get` returns the stored object, so the identity checks (`stillThere`, `saveUnlessGone`) work unchanged. One writer: a separate `<db>.lock` SQLite file held with `locking_mode=EXCLUSIVE` for the store's life (released by the OS if the process dies). No key outside `SIMULATOR=1`/tests, a wrong key, an unreadable or tampered database, or no `node:sqlite` → the server refuses to start with one plain line (never silently empty). A plain (simulator) database opened with a key is re-encrypted in place, then VACUUMed and checkpointed before it claims encryption. `npm run migrate:json -- <state.json> <db>` (also automatic on the first start with an empty database; idempotent; the JSON file renamed `.migrated` only after success). `npm run backup -- <dest>` uses `VACUUM INTO`, works while the server runs, refuses to overwrite, and the copy stays encrypted. The JSON store stays for tests and the demo.
- **Tests:** `test/sqliteStore.spec.ts` (34), `test/support/sqliteWriter.ts` (child process). Includes a real-shaped JSON migration deep-equal round trip, four random SIGKILLs during writes (integrity ok, every acknowledged write present), the slot key surviving a crash (no second send), byte scans of the db/WAL/shm/backup for phone, email, name and message text, and a three-process stale-lock race (exactly one writer in every round).
- **Defects found and fixed:** after the plain→keyed upgrade, plaintext stayed in the main file until a checkpoint; taking over a stale pid lock was not atomic (several writers at once after a crash).
- **Existing tests edited:** none (one assertion in its own new spec changed between rounds). The reviewer ran the whole suite on the SQLite store: 10 failures, all tests that read or write the JSON file by hand; no behaviour difference.

### Task 6.2: analytics, structured logs, health route
- **Files:** new `src/analytics.ts` (`track`, the one emit function; per-event property allow-list; HMAC user key), `src/metrics.ts`, `src/metricsReport.ts`, `scripts/metrics.ts`, `src/server/health.ts`; changed `src/types.ts`, `src/log.ts` (one JSON object per line), `src/store/store.ts` and `sqlite.ts` (`events` table / in-memory events, `recordEvent`, `listEvents`, `ping`), `src/scheduler/ticker.ts`, `scheduler.ts`, `src/server/routes.ts`, `index.ts`, `src/brain/onboard.ts`, `linking.ts`, `router.ts`, `stop.ts`, `trial.ts`, `llm.ts`, `src/billing/stripeEvents.ts`, `src/transport/outbox.ts`, `.env.example` (`ANALYTICS_KEY`, `GIT_SHA`), `package.json` script `metrics`.
- **Events:** `signed_up`, `bank_linked`, `first_budget_sent`, `question_answered`, `inbound_message`, `review_sent`, `trial_ended`, `paid`, `cancelled`, `stopped`, `started`, `deleted`. Each carries a pseudonymous key (HMAC of the user id, from `ANALYTICS_KEY` or derived from `STORE_KEY`), country, channel, time and only allow-listed properties (a word, whole number or boolean). Once-only keys (hashed, unique index) stop retries, replays, duplicate webhooks and restarts from double counting. The `events` table holds no text, amount, name or id, so `npm run metrics` reads it without `STORE_KEY`, without the lock, while the server runs. An analytics failure is caught and never changes a user-facing action.
- **Metrics:** activation = bank sign-ups who linked a bank and got a first budget within `ACTIVATION_DAYS` = 7 days; week-2 reply rate = of people who texted in days 0–6, the share who texted in days 7–13 (only people whose window has closed).
- **Logs:** every line is `{time, level, area, user?, msg}` through `src/log.ts`, so the task 3.3 masking still applies.
- **Health:** public `GET /api/health`: status, version, uptime, store ok (`SELECT 1`), ticker last-run age, yes/no per provider; 503 when the store fails or the ticker misses 5 intervals. No user data, counts or secrets; no provider call.
- **Tests:** `analytics.spec` (29, including a simulated week through the real webhooks, router and scheduler with exact counts and replays adding nothing), `health.spec` (12), `metrics.spec` (9), `structuredLogs.spec` (14). Existing tests edited (forced by the new formats): `lockdown.spec` and `server.spec` health bodies, three `logs.spec` sink tests (same content, now parsed as JSON).

### Task 6.3: WhatsApp templates and a shorter onboarding
- **Files:** new `docs/whatsapp-templates.md` (22 templates; a row for every `OutboundKind`; category with reasons, en_GB with a note on `en` for Nigeria, numbered variables with examples, buttons, the code path that sends it, the STOP footer; nothing submitted); `src/brain/onboard.ts`, `src/brain/linking.ts`, `src/copy/*` (`displayName`, the new welcome, budget naming a goal set while linking), and for the merged question `src/engine/questions.ts`, `answers.ts`, `analyse.ts`, `src/brain/context.ts`, `router.ts` (`mergeVariableIncome`, on only from `context.ts`).
- **Behaviour:** at most two messages in a row from Stash; every onboarding message at most two short sentences — the welcome is now "you've got £X to spend this week, about £Y a day" plus one line (money not yet counted, or the week is tight, or "text me anytime"); the income/bills/goal detail stays in the "how did you work that out" reply. Two or more variable pay streams are one question ("yes" pins each at its own figure under its own key; "one by one" brings back the single questions; a typed amount goes one by one). Names are written as typed; an all-lower-case name gets capitals ("mary-jane smith" → "Mary-Jane Smith").
- **Tests:** `test/onboardingTrim.spec.ts` (53, including a test that every `OutboundKind` has a row in the template document). The reviewer ran the old and new engines over 96 cases with the merge off: byte-identical.
- **Existing tests edited (judged forced):** `copy.spec` (welcome texts; two tests of removed welcome lines replaced, one empty-lists case dropped because `welcome` no longer takes lists — the count went up overall), `questions.spec`, `linking.spec`, `router.spec`, `scenarios.spec`, `incomeEdges.spec`, `naira.spec`, `sentences.spec`, the eight golden files (updated after checking each diff).
- **Defects found and fixed:** the welcome card was exempt from the two-sentence rule (9–12 sentences); a goal that took the week to £0 while linking was not named in the budget message.

## Acceptance checklist
- SQLite: one writer, transactions, a backup command, a migration from the JSON file: **done** (6.1).
- Sensitive fields encrypted at rest: **done** (6.1; whole record sealed, phone indexed by HMAC).
- Migration test from a real-shaped JSON file: **done** (6.1).
- Kill the process mid-write and no data is lost: **done** (6.1; SIGKILL test).
- Analytics events (no bodies or amounts); a script for activation and week-2 reply rates: **done** (6.2).
- Events fire once each in a simulated week: **done** (6.2).
- Structured logs and one health route: **done** (6.2).
- WhatsApp template texts for every proactive message, as a document, not submitted: **done** (6.3).
- Onboarding trimmed: fewer messages in a row, variable-income questions merged, consistent name casing: **done** (6.3).

## Not done or not verified
- No power-cut test (a SIGKILL is covered; `synchronous=FULL` is set).
- No key-rotation command for `STORE_KEY` / `ANALYTICS_KEY`.
- The shared category library and `waitlist.json` are still separate unencrypted files.
- The server has not been run against a production-sized database.

## Dependency changes
`git diff e13155ea -- stash-assistant/package.json`: three "scripts" entries added (`migrate:json`, `backup`, `metrics`). No dependency added or changed; `package-lock.json` unchanged.

## Questions for the owner
1. An unreadable or corrupt database (or `state.json`) now makes the server refuse to start; the JSON store set it aside and started empty. OK?
2. Where is `STORE_KEY` backed up? Losing it makes the database unreadable.
3. Flush interval 60 s for changes not followed by a save.
4. `ACTIVATION_DAYS` = 7; "active in week 1" read as "sent at least one text".
5. After a delete, the person's earlier analytics events stay under a key nothing maps back to. Wipe them instead?
6. Should a full refund count as `cancelled`? Today it does not.
7. Templates: one template a day outside the 24-hour window with riders left owed; pay-link templates as MARKETING (to be safe) or UTILITY; the weekly recap carrying only the headline; an `en` copy for Nigerian numbers.
8. The welcome no longer lists which incomes are counted or each bill set aside (still in "how did you work that out"). OK?
9. Two or more variable pay streams: "yes, or one by one" — right, rather than splitting a typed total?
10. The goal's own "Done, it's on" text and "you can set one anytime" after skipping are no longer sent while linking. OK?

## Accepted limits in the unsafe direction
1. A crash inside the plain→keyed upgrade leaves plaintext in the main file until the next keyed start, which finishes the clean-up before serving or refuses.
2. Changes nobody called `put` for are saved by the 60 s flush or at close; they are lost on SIGKILL (they were never acknowledged).
3. Older sealed (not plaintext) copies of a deleted record stay in the WAL until a checkpoint.
4. `remove` then `put(staleObject)` restores a person, as the JSON store did; the guards are at the call sites.
5. Skipping the merged pay question skips every pay in it (they stay counted at their quieter-week estimates).
6. `review_sent` counts a review that later fails at Twilio or in the iMessage pacer (only stopped/unverified are excluded).

## Risks the next phase should know about
- **Phase 7:** PLAN.md must describe the SQLite store (key, backup, migration, refusal to start), the analytics events and metrics, the health route, the template document, the shorter onboarding and the merged pay question, and every owner question above.
- **Before real users:** set `STORE_KEY`, `ANALYTICS_KEY`, `PUBLIC_BASE_URL`, `ADMIN_SECRET` (only with `SIMULATOR=1`), `TRUST_PROXY`; back up the key; run `npm run migrate:json` once against the live `state.json`; submit the templates; check the UNVERIFIED provider endpoints in sandbox.
- **Port 4410:** a server from the product worktree (PID 20267, started 10 Nov 15:02) is still listening there; no task in this run claims it.
