# Phase 1 report: real time
Branch and commit: feat/stash-assistant-product @ 7c401a86 (this report is committed on top). Phase start 3eb5af51.
Gates (whole branch, keys unset, each run alone, no pipe): typecheck exit 0; vitest exit 0, 50 files, 1,942 passed, 1 skipped (phase start 1,771 passed, 1 skipped); e2e (`npm run e2e`) exit 0, sam/priya/jay/alex 0 problems each, guard.log 4 rejected replies (same as Phase 0)

## Tasks

### Task 1.1: time zone per user (6bb9d901)
- `Profile.tz` (`Europe/London` | `Africa/Lagos`), set by one function `timeZoneFor(profile)` in `src/bank/countries.ts` (country, then currency, then phone prefix, then stored value, then London); `syncTimeZone` re-derives it when country or currency change, and the store re-derives it on load.
- Zone-aware helpers in `src/clock.ts` (`localParts`, `toLocalIsoDay`, `localMinutes`, `localAt`, `isQuietHours(d, tz)`); the London helpers wrap them.
- The user's zone now drives the scheduler (every slot: 08:00, 08:30, 13:00, 18:00, 20:30, the Sunday review), quiet hours, "today", reply-time day words (context, events, trial, memoryTurn, router, onboard, linking), Mono transaction dates, the demo bank's history end day and the control-panel scenarios. The panel's own clock display is labelled London.
- Tests: `test/timezone.spec.ts` (30).
- Rounds: 1 rework (demo-bank history ended on the London day, so a Lagos user linking late at night lost a day; scenarios still London-only; panel label). Fixer: no. Final verdict: PASS, "London outbox hashes identical to HEAD across 25 Oct for a mixed store; Lagos slots at Lagos time".

### Task 1.2: real clock, ticker, slot keys, no backlog (aaa20346)
- `CLOCK_MODE=real` (in `.env.example`) runs on wall time; unset or `virtual` keeps the simulator clock. The real clock refuses panel clock moves (400).
- `src/scheduler/ticker.ts`: one tick a minute (first on start), ticks never overlap, stopped on server close/SIGINT/SIGTERM.
- `src/scheduler/slots.ts`: slot keys (user, kind, local date) in `flags.slotsFired`, saved before the send (a send that dies midway is lost, never repeated); `missedSlotAction` decides missed slots with `SLOT_GRACE_MINUTES = 45` (lets the 20:30 rebalance go until 21:15, still clear of quiet hours). First sighting of a stored user is baselined, so no flood.
- Missed bank-feed days are caught up silently (`catchUpFeeds`); the last-day trial pay link survives downtime; a link never sent is not called "again".
- Tests: `test/ticker.spec.ts` (46).
- Rounds: 1 rework (pay link lost to an hour's downtime over 18:00; multi-day downtime dropped feed data). Fixer: no. Final verdict: PASS, "kill/restart over a real state.json sends nothing twice; virtual-mode thread hash identical to HEAD; 9 to 20 Nov downtime gives 746 transactions, same as the simulator".

### Task 1.3: one daily-cap rule (d7faff48)
- `src/scheduler/proactive.ts`: `composeProactive` (pure) and `proactiveAllowed`; `sendProactive` in `scheduler.ts` is the one send path. The first due part leads (order `PART_ORDER`); the others ride as lines within the leading kind's length limit, at most one question. `CAP_EXEMPT` holds only the opt-in daily reminder; the over-budget alert stays exempt.
- Promised or important parts never vanish: trial notice, pay link, Sunday review, subscription reminder, promised event text and the pay-landed text ride on the day's message or go at the next allowed time (`src/brain/promised.ts`, `flags.heldPay`, `flags.subRemindersOwed`, `MemoryItem.promised`). A late Sunday review says "Last week / This week"; an owed subscription reminder is dropped once its debit has landed; a held pay text is reworded from the engine's current figure when sent.
- Tests: `test/dailycap.spec.ts` (83). One existing test changed: `test/linking.spec.ts` "day 6 notice, day 7 link, day 8 follow-up…" (day 6 is a Sunday, so the trial line now rides on the review, per the section 8 default).
- Rounds: 2 rework (round 1: pay-landed text and feed question bypassed the rule and blocked trial messages; 08:00 owed event text took the day from the Sunday review; subscription reminder lost and duplicated; un-promised events texted; 900-char cap. Round 2: "comes out today" after the debit; only the earliest owed event rode; stored events without `promised`; held pay text had no fallback; late review wording). Fixer: no. Final verdict: PASS, "100 four-week runs: no day with two counted messages (HEAD 95), no day HEAD sent and the new code is silent, nothing in quiet hours, real and virtual identical".

### Task 1.4: keep the plain test gate green (7c401a86)
- Added by the orchestrator: after 1.3 the plain `npx vitest run` failed every time on `scenarios.spec.ts` "has an implementation for each scenario id" (5.1 to 5.9s against 5s; 2.86s alone, unchanged from phase start). Total test CPU had grown from 82s to 117s and starved it on this loaded machine.
- Bounded memo of the pure `lookupMerchant` (`MERCHANT_LOOKUP_CACHE_LIMIT = 5000`, cleared when full); checked behaviour-neutral (no g/y-flag patterns, table never mutated). Test side: `test/support/signUp.ts` reuses deep copies of deterministic sign-ups; shared runs in e2e, scheduler and scenarios specs; the scheduler "everyday: true" run stops at 11 Nov instead of 1 Dec. No timeout raised, no flags, no assertion removed (`it` counts equal in all 12 edited files; `expect` counts equal except scenarios.spec +3).
- Tests: `test/merchantLookupCache.spec.ts` (4). Test CPU 117s → 50s; the scenarios test now 2.3s.
- Rounds: 0 rework. Fixer: no. Final verdict: PASS, "no test weakened; 12 changed files pass under shuffle seeds 11/22/33; three consecutive plain runs exit 0".

## Acceptance checklist
- Ticker fires the Sunday review, day-before reminder, event text and trial end with no panel action: **done**, `test/ticker.spec.ts` (real-mode path).
- Restart mid-day sends nothing twice: **done**, `ticker.spec.ts` restart and double-tick tests; reviewer kill -9 probes over a real `state.json`.
- 12 hours of downtime sends no backlog: **done**, `ticker.spec.ts`.
- A Lagos user's quiet hours are in Lagos time: **done**, `test/timezone.spec.ts` (GMT and BST months; scheduler-level proof).
- Clock-change weekends (29 Mar and 25 Oct 2026): **done**, `timezone.spec.ts` and `ticker.spec.ts` (minute-by-minute against the simulator).
- Trials end by real time: **done**, `ticker.spec.ts`.
- One daily-cap rule for every proactive message, with the section 8 defaults: **done**, `test/dailycap.spec.ts` (table over kinds, each default on both clock paths, London and Lagos).
- A promised event text never vanishes when the slot is used: **done**, `dailycap.spec.ts`.

## Not done or not verified
- The day-before trial notice ("ends tomorrow") is not re-sent if it cannot go at all that day; the last-day pay link still goes.
- A trial pay link that cannot fit on its day falls back to the next day's late-link message (only in a pathological case; never seen in the 100-run probes).
- Slot keys are saved before sending: a crash between the two loses that one message (at most once, by design).
- `test/dailycap.spec.ts:221` ("the real clock says exactly what the simulator says, row for row") reads results recorded by earlier tests in the file, so it fails under some shuffle seeds (44, 55). The plain gate is unaffected.
- Real mode was proven with fake timers, injected wall time and reviewer process probes on port 4410 from scratch copies, not by running for real days.
- The live server on 4400/4401 (PIDs 79226/79149) was not touched and still runs the pre-merge code.

## Dependency changes
`git diff 3eb5af51 -- stash-assistant/package.json stash-assistant/package-lock.json`: none.

## Questions for the owner
1. **Opt-in daily reminder and the cap.** Built: exempt (`CAP_EXEMPT` in `src/scheduler/proactive.ts`), so a reminder user can get two messages a day. The product rule names only the over-budget alert as an exception. Keep it exempt?
2. **Time zone source.** `timeZoneFor` ranks the banking country over the phone, so a +234 number that picks "UK" gets London. The stored zone is re-derived on every load, so a zone chosen later would be overwritten. Fine while there is no zone setting?
3. **Section 8 defaults, built as listed:** trial notice is the day's message and carries a promised event line; review carries the trial line on Sundays; the subscription reminder rides, otherwise it is the day's message; a promised event line rides on that evening's message, otherwise goes first thing after quiet hours. Confirm.
4. **Late-link copy (new).** "Your free week has ended. Keep Stash for £4.99 a month: <link> Cancel anytime. Reply HELP if it isn't working." (`trialLinkLate`, `src/copy/linking.ts`). OK?
5. **New unprompted text.** An event saved quietly after 18:00 for tomorrow now gets a 20:30 "Drinks tomorrow…" line on the day's message where before there was none. Keep?
6. **Grace window.** 45 minutes (`SLOT_GRACE_MINUTES`). Longer for trial messages?

## Risks the next phase should know about
- **Phase 2 (bank data):** `catchUpFeeds` and the first-sight baseline assume the demo feed's one-feed-a-day shape at 13:00 local. Real sync must replace this path, keep it silent for old days, and keep the "held pay" and "owed" flags consistent when real transactions arrive late.
- **Phase 2:** `lookupMerchant` is now memoised on the raw description (+ counterparty) string. Its keys are users' bank descriptions, held in process memory only (5,000 cap, mixed across users, never read back or logged). Any change that makes merchant matching depend on per-user or per-country data must also change the cache key.
- **Phase 2:** when two owed event lines ride together they each offer their own one-off "stretch" figure from the same week numbers, which can read as contradictory ("up to £84" next to "up to £75"). Only after a used day or downtime.
- **Phase 3 (lock down):** new flags in the store (`slotsFired`, `heldPay`, `subRemindersOwed`, `MemoryItem.promised`) are part of user state; re-sign-up and delete must handle them.
- **Phase 4 (understanding):** `MemoryItem.promised` is set only by the "I'll text you" reply; undefined counts as promised (old stored items keep HEAD behaviour). Phase 4's memory rework must set it explicitly.
- **Phase 6 (database):** slot keys are saved before the send; the SQLite move should make "save key + queue message" one transaction.
- **Test runtime:** the suite is ~10s wall and ~50s CPU now; heavy new specs should share runs the same way (`test/support/signUp.ts`).
- **Disk:** the machine had under 1 GB free at one point in this phase (now about 5 GB). Agents symlink `node_modules` in scratch copies.
