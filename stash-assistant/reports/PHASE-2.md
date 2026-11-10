# Phase 2 report: live bank data (tasks 2.1 to 2.3 done; 2.4 and 2.5 not started)

## Run 3 (10 Nov 2026, owner-approved targeted round): tasks 2.2 and 2.3 now PASS

The owner approved one targeted Opus fix per parked task and a fresh review. Both fresh reviews returned CHANGES with small findings in the unsafe direction, so the owner's review session allowed one follow-up to the same fixers and a confirmation by the same reviewers. Bar for that last review: only an error in the unsafe direction blocks (spending silently not counted, uncertain money counted as income); a case that costs one extra question is an accepted limit.

Branch tip f321d548. Gates on it (keys unset, each alone, no pipe): typecheck exit 0; vitest exit 0, 56 files, 2,424 passed, 1 skipped; e2e exit 0, four personas 0 problems, guard.log 4 rejected; `out/` byte-identical to before. No dependency changes; nothing outside `stash-assistant/`.

| Commit | What | Verdict |
|---|---|---|
| 7eca96b8 | 2.2: a bare-wording transfer's answer applies only to the same amount; a named bank's month/date dropped from the key, account number kept; card-company LOAN/MORTGAGE/INSURANCE counts at once; a lender payment never pairs with a card credit | CHANGES (2 findings) |
| a1508e11 | 2.2 follow-up: month words dropped only AFTER the bank's name ("TO APRIL CHASE" keeps its key); BANKING/OUTGOING/OUT/CHANNEL and hyphenated bank wording carry the amount | **PASS** |
| 7ff1f034 | 2.3: a money firm holds a credit only when it is the payer; SALARY with a company marker beats EXPENSES | CHANGES (2 findings) |
| 72ad6a2a | 2.3 follow-up: fail-safe `firmHolds`: a firm word is released only for a name with a company marker and a word that is not the firm's own | CHANGES (1 finding, one-line fix proven by the reviewer on a scratch copy, full suite green) |
| f321d548 | 2.3: that one-line fix (a marker counts only after an employer's own word) plus its 11 held rows as a test, applied by the owner's review session. The test fails without the line. **Not separately re-reviewed**: the reviewer authored and proved the change. | PASS on the reviewer's proof |

All four 2.2 defects and both 2.3 defects listed under "Run 2" below are fixed.

### Accepted limits (from the final reviews; none loses money silently except where marked)
Task 2.2:
1. A month word after a bank's name is read as a month: "TO CHASE APRIL" shares "TO CHASE"'s answer.
2. The same bare bank wording at the same amount shares one answer, even for a different person. *(Unsafe direction, rare; the agreed rule.)*
3. The generic bank-word list cannot be complete; unlisted bank-only wording falls back to a key without the amount.
4. An 8- or 6-digit dated reference after a bank's name ("NATIONWIDE 20260703") reads as an account number: asked every month.
5. Mono (do in 2.4): Nigerian banks are not in the institutions list and 10-digit NUBAN numbers are dropped from the key, so "TRANSFER TO GTBANK 0123456789" and "… 9876543210" share one answer *(unsafe direction)*; "MOBILE TRANSFER TO 0123456789 SEPT/OCT" is asked monthly; naira shows with a £ sign.
6. "INTERNET BANKING …", "INTERNET TRANSFER …", "FPS", "ONLINE TXFR", "MOBILE PYMT" count as spending without a question (over-counts).
7. The question shows £150.50 as "£151"; the answer is kept for £150.50.
8. Answers stored under the old keys are asked once more (counted meanwhile).
9. Closest-first card pairing can leave one fully credited payment counted when credits land 8+ days after weekly payments.

Task 2.3:
1. Unusual employers held with one question (8f70eb35 counted them): "NUTMEG TREE NURSERY" (no company marker), "WISE INVESTMENTS LTD", "WISE SERVICES LTD", "VANGUARD MANAGEMENT LTD", "KRAKEN EXCHANGE LTD", "NUTMEG PAYMENTS LTD", "REVOLUT LTD REF ACME LTD", Mono "NIP/ACME NIG LTD/WISE".
2. Counted with no question *(unsafe direction, rare)*: "THE VANGUARD GROUP INC", "JOHN SMITH WISE LTD", "HARGREAVES LANSDOWN FUND MANAGERS LTD", "PAYPAL *ACME LTD", a company paying through a firm ("J SMITH LTD SENT FROM REVOLUT"), "WISE PAYMENTS LIMITED REF SALARY ACME LTD".
3. "ACME LTD PAYROLL EXPENSES" counts (SALARY/PAYROLL beats EXPENSES).
4. Bank and card-brand employers with no SALARY wording wait for an answer; Scotland and Northern Ireland bank holidays are not in the calendar; a yearly bill seen once stays ignored.

Tasks 2.4 and 2.5 and Phases 3 to 7 are not started. Next: `docs/stash-assistant/BUILD-LOOP-RESUME-2.md` (in STASH_AI-main).

---

# Earlier: run 2 (stopped with 2.2 and 2.3 parked)

## Run 2 (10 Nov 2026, docs/stash-assistant/BUILD-LOOP-RESUME.md)

**Stopped: two tasks in a row parked** (the resume brief's stop rule). Nothing was pushed, deployed or sent; the server on 4400/4401 was not touched.

Branch tip 30b48bce. Gates on it (keys unset, each alone, no pipe): typecheck exit 0; vitest exit 0, 56 files, 2,355 passed, 1 skipped (run 2 start 2,218); e2e exit 0, sam/priya/jay/alex 0 problems, guard.log 4 rejected; e2e `out/` byte-identical to 80232a0e's demo. `git diff d7209421 -- stash-assistant/package.json stash-assistant/package-lock.json`: none.

| Commit | What |
|---|---|
| 9a3be80b | Step 0: the uncommitted 2.2 work committed as it stood (gates green) |
| 3d917e37 | 2.2 Opus fixer: card-credit pairing closest first; transfer keys; lender words |
| 8f70eb35 | 2.2 PARKED (second reviewer CHANGES); open defects in the message |
| c58b9232 | 2.3 Sonnet builder after 2 rework rounds |
| 9b2fd448 | 2.3 Opus fixer: money-firm check on the payer, not routing words |
| 30b48bce | 2.3 PARKED (second reviewer CHANGES); open defects in the message |

### Failed, parked

**Task 2.2 (bank feed mapping).** Fixed: card payoffs double counting (£300 + £300 credited now £305, weekly Amex payoffs pair). Open:
1. **Regression from the fix** (`moves.ts:289–292`): plain bank wording with any number that is not 6 or 8 digits collapses to one key. After "own" on £150 "FASTER PAYMENT 2045 100", £60 "FASTER PAYMENT 7781 3302" and £70 "FASTER PAYMENT 31 999" become own moves: never asked, never counted. On 9a3be80b they were asked. Suggested fix: when the key is only bank wording, apply a remembered answer only to the same amount.
2. `moves.ts:268–270`: a month after a bank name ("NATIONWIDE JUL", "TO HALIFAX 12345678 JUL", "TO MONZO JULY") is still asked every month.
3. `moves.ts:246`: "MBNA LOAN", "M&S BANK LOAN", "VANQUIS BANK LOAN" still wait 7 days with that card linked.
4. `moves.ts:173–175, 334–357` (older): a bank-named lender payment can pair with an equal card credit within 14 days ("HALIFAX LOAN" £300 + Halifax card credit £300: the loan is never counted).

**Task 2.3 (income edge cases).** Built and passing review on: last-Friday / last-working-day / moved fixed-date pay read monthly (weekday rules Mon–Fri, never two payments in one month); irregular freelance planned on the lowest or second-lowest of the last 6 full months, waiting for an answer under 3 months; one salary sighting asked once and not counted; yearly bills with renewal wording and next due date, dropped only by a full refund; money firms, EXPENSES and weak weekday-only rhythms wait for an answer; 35 routing-word salary shapes count exactly as before. Open:
1. `income.ts:133` (used `:182`): `MONEY_FIRMS` matches a firm word anywhere in the payer, so steady salaries from WISE OWL NURSERY LTD, THE WISE GROUP, KRAKEN TECHNOLOGIES LTD, VANGUARD SECURITY LTD, NUTMEG RESTAURANTS LTD and Mono "NIP TRF FROM WISE LOGISTICS NIG LTD" are held at £0 with a question (8f70eb35 counted £576.92 a week). Fix: the same "the firm is the payer" test `institutionIsPayer` already uses.
2. `income.ts:180–181`: the EXPENSES check runs before the SALARY exception, so "ACME LTD SALARY AND EXPENSES" is held.

Tasks 2.4 (naira and currency) and 2.5 (category library), and Phases 3 to 7, were not started.

### New owner questions (run 2)
1. Bank and card-brand employers with no SALARY wording (BARCLAYS BANK UK PLC, MONZO BANK LTD, NATIONWIDE BUILDING SOCIETY, MARBLES LTD) now wait for an answer; 8f70eb35 counted them. Keep (conservative rule)?
2. "REVOLUT LTD SALARY" / "COINBASE UK LTD PAYROLL" count at once (the firm's own LTD meets the company-marker rule). An own transfer with a "salary" reference would count. OK?
3. Freelance estimate: second-lowest of the last 6 full months (lowest when only 3–4 months). OK?
4. Yearly bills seen only once (e.g. Alex's AA) stay ignored; detecting them needs a new question. Wanted?
5. Several one-off pay credits within 45 days each get a `few_sightings` question (one at a time). OK?
6. Nigerian wallets (OPay, Kuda, PalmPay, Moniepoint) are not treated as money firms. Add?

---

# Run 1 (9–10 Nov 2026)

**The run stopped here.** Task 2.2 (bank feed mapping) still failed review after two builder rework rounds, an Opus fixer, a fresh second reviewer, and one extra fixer round. That matches the stop rule in BUILD-LOOP.md ("a task still fails after a fixer and a second reviewer"). Task 2.1 is committed. Task 2.2's work is **left uncommitted in this worktree** (24 changed or new files under `stash-assistant/`) so it can be finished. Its last review found three remaining defects (below). Tasks 2.3 (income edge cases), 2.4 (naira and currency) and 2.5 (category library) were not started. Phases 3 to 7 were not started.

The orchestrator bent the stop rule twice before stopping, and the owner should know:
- **Task 2.1:** after the fixer, the second reviewer returned CHANGES on areas no one had probed before. The escalated findings were confirmed fixed. The orchestrator allowed the fixer one more round. The next verdict was a test-only gap (no test for `MAX_SYNC_WINDOW_DAYS`). The test was added and checked, then PASS.
- **Task 2.2:** the same one extra fixer round was allowed. It failed, so the run stopped.

Branch and commit: feat/stash-assistant-product @ 80232a0e (this report is committed on top). Phase start 052f9de9.
Gates on the committed tip (run from a clean scratch copy of HEAD, keys unset, each run alone, no pipe): typecheck exit 0; vitest exit 0, 53 files, 2,045 passed, 1 skipped (phase start 1,942 passed, 1 skipped); e2e exit 0, sam/priya/jay/alex 0 problems each, guard.log 4 rejected replies.
Gates on the uncommitted 2.2 work, run by the second reviewer: typecheck 0; vitest 0, 2,218 passed / 1 skipped; e2e 0, byte-identical to HEAD.

## Tasks

### Task 2.1: bank sync (80232a0e)
- **New files:** `src/bank/sync.ts`, `src/bank/vault.ts`, `src/bank/state.ts`.
- **Changed files:**
  - adapters: `truelayer.ts`, `mono.ts`, `bank/index.ts`, `bank/types.ts`
  - brain: `linking.ts`, `router.ts`
  - scheduler: `scheduler.ts`, `proactive.ts` (`LAST_PARTS = ['relink']`)
  - server: `linkRoutes.ts`, `server/index.ts`
  - copy: `copy/linking.ts`, `copy/replies.ts`
  - other: `engine/normalise.ts` (`merchantName`), `types.ts`, `.env.example`
- `syncBank` runs at the 13:00 feed slot (on both clock paths) and on demand from the router ("what did I spend today", week status). Waiting on demand is capped at `ON_DEMAND_WAIT_MS` = 4s; after that the reply uses the old figure.
- **Credentials:**
  - Sealed with AES-256-GCM using `BANK_TOKEN_KEY` (32 bytes as hex or base64), with a random IV each time and the auth tag checked.
  - A wrong key gives a clear error, never garbage. With no key outside `SIMULATOR=1` or tests, no token is stored.
  - Rotated refresh tokens are saved as soon as the refresh succeeds (`onCredential`). The sync tracks the token it holds, so a stale sync never overwrites a newer token and a real consent end is never swallowed.
- **Timeouts:** `PROVIDER_TIMEOUT_MS` = 20s per call, `SYNC_DEADLINE_MS` = 60s per sync, `SYNC_STALE_MS` = 90s. In-flight markers always clear.
- **De-duplication:** by provider id. A booked payment replaces a pending one only when:
  - the provider links them, or
  - the pending list was complete, the hold is no longer listed, and the merchant and amount match.

  A changed amount is allowed only for `PRE_AUTH_MERCHANTS` (fuel, hotels, car hire, Airbnb). A hold still listed beside a booked payment counts as two payments. Pending items expire after `PENDING_MAX_DAYS` = 7. A settled payment keeps its spend date, with `bookedOn` stored beside it.
- **Per-account isolation:** one failing account still lets the others land. A 404 on every account for `ACCOUNTS_GONE_DAYS` = 3 counts as consent ended. The read window is capped at `MAX_SYNC_WINDOW_DAYS` = 90.
- **Consent ended** (TrueLayer 401/invalid_grant or sca_exceeded; Mono reauth in an error body or in a 200 body): one re-link text through the one-a-day rule, then syncing stops until the user relinks. Users linked before this task get one "link your bank once more" text (`adoptEarlyLink`).
- **Cash logs:**
  - A cash log merges into a matching bank payment within `MANUAL_MERGE_WINDOW_DAYS` = 3.
  - If two payments could match, both are kept (`bank.ambiguousMerges`).
  - If the cash log comes *after* the bank payment, one message asks: "Got it, £12 on lunch. Is that the £12 Pret A Manger from your bank?" (`same_payment` flow). It expires at the user's local day end or when a newer question is asked, and "yes, and …" keeps the rest of the message. The yes and no replies carry the engine figure and the over-budget line.
  - The first link and any re-link keep cash logs.
- **Safety:** the sync checks the stored user is still the same record before saving, so a reset or re-sign-up mid-sync is not overwritten. Logs hold only the provider name and status. A lost key gives one operator log line per process, no user texts, and pauses that user's sync.
- Tests: `test/bankSync.spec.ts`, `test/bankSyncHardening.spec.ts`, `test/bankSyncRound2.spec.ts`, `test/support/fakeBank.ts` (103 new tests in all).
- **Rounds:** builder 2 rework rounds, then an Opus fixer, then a second reviewer, then 1 extra fixer round, then a test-gap fix. Final verdict: PASS. The second reviewer confirmed every fix by removing it and seeing its test fail. The demo/simulator output is byte-identical to the phase start.
- **Defects found and fixed along the way:**
  - no timeout, and a stuck in-flight marker;
  - pending then booked counted twice;
  - cash log after the bank payment counted twice;
  - Mono account id in logs;
  - rotated token lost on a later failure;
  - matcher hid genuine second purchases (Costa/Pret £5, two coffees, two Amazon orders);
  - consent end swallowed when the token rotates on every refresh;
  - Shell/BP collapsed into PETROL;
  - a settled payment moved into the next week;
  - a sync resurrected a removed user;
  - one failing account stopped all accounts;
  - pre-task linked users never synced;
  - Mono rows with no id collapsed;
  - first link wiped cash logs.

### Task 2.2: bank feed mapping (NOT COMMITTED; failed final review)
- **Built, uncommitted:**
  - New: `src/engine/moves.ts`, `src/engine/refunds.ts`, `src/engine/uncertain.ts`, `src/bank/own.ts`.
  - Changed: `bank/truelayer.ts`, `bank/mono.ts`, `engine/analyse.ts`, `day.ts`, `filters.ts`, `week.ts`, `spending.ts`, `normalise.ts`, `income.ts`, `questions.ts`, `answers.ts`, `fixtures/merchants.ts`, `copy/linking.ts`, `types.ts`.
  - Tests: `test/bankFeeds.spec.ts`, about 170 tests.
- **Orchestrator rules settled during the task** (keep them when finishing):
  - **Budgets are conservative** (`provisionalTreatment`, `src/engine/uncertain.ts`): uncertain money out counts as spending while its question waits; uncertain money in is not income until answered.
  - **Own savings:** obvious own-savings wording (pot, saver, savings, ISA, round up, own name) is an own move and gets no question.
  - **One question for unclear transfers:** any other unmatched transfer out with no shop and no person gets one `own_or_spend` question. This includes transfers to other banks; all UK banks are in one named list. A transfer to a named person counts as spending.
  - **Refunds:** a payment is a refund only with REFUND/REVERSAL/RETURN/CHARGEBACK wording, a refund category, or a card-account credit. Payouts from Deliveroo, Uber, Amazon Flex, eBay and Etsy are income streams.
  - **Card companies:** a payment waits uncounted for the credit on a linked card from the same company, then counts on its own day. With no matching card linked it counts at once. Card companies never get `own_or_spend`.
  - **Answers:** an `own` answer is stored under the payee as the bank wrote it (never the shop group), and under the whole text when the payee is only generic bank wording. Transfer questions cover the last 90 days only.
- **Remaining defects** from the second reviewer's last round, not fixed:
  1. **`src/engine/moves.ts:49`: the 14-day late-credit window double counts.** Two same-amount payments less than 14 days apart can both fit one credit, so neither pairs. Weekly £100 Amex payoffs become a counted "Amex £100" bill. £300 with no credit, then £300 credited, comes out at £605 instead of £305. A 7-day window gets both right. *Fix:* pair the closest credit first (an in-window match wins), with tests for both cases.
  2. **`src/engine/moves.ts:254`: `transferKey` keeps date and serial tokens.** "ONLINE TRANSFER REF JUL/AUG…", "ONLINE PAYMENT REF 01/26", "TRANSFER 31204455 07/26" and "FASTER PAYMENT 2045 100…" get a new key every month and are asked about every month, even after an "own" answer. *Fix:* drop month words, dates and changing serial numbers from the key, keeping sort code and account number.
  3. **Minor, `src/engine/moves.ts:233`: `cardPaymentWaits` holds back mortgage, loan and insurance payments.** BARCLAYS MORTGAGE, HALIFAX LOAN and TESCO BANK CAR INSURANCE wait 7 days while that bank's card is linked. *Fix:* lender, insurance and bill words count at once.
- **Rounds:** builder 2 rework rounds, then an Opus fixer, then a second reviewer, then 1 extra fixer round, then a failed final review. Fixed along the way:
  - benefits dropped from income;
  - refunds read as payments from a person;
  - own-account pairing of rent with a flatmate's payment;
  - late card credits counted twice;
  - an unclear transfer counted without asking;
  - month words splitting pay;
  - gig payouts read as refunds;
  - EE and Klarna bills lost;
  - real people read as organisations;
  - unlinked card payments missing from the week;
  - unanswered transfers counting £0;
  - a false over-budget alert on a linked-card payoff;
  - transfers to other banks not asked about;
  - Tesco Bank answers spreading to Tesco shopping;
  - answers spreading through generic wording;
  - two card-company lists disagreeing;
  - transfer questions with no time limit;
  - Mono reversals unmatched.
- What holds on the uncommitted work, per the second reviewer: the demo output and the four personas through the fake bank are byte-identical to HEAD; `analyse()` takes 36 ms on a 2-year feed (19 ms at HEAD); the slowest scenarios test takes 1.17s.

## Acceptance checklist (Phase 2)
- Sync: refresh token encrypted at rest, daily and on-demand fetch, de-duplication by provider id, expired consent sends a re-link text: **done** (2.1, `bankSync*.spec.ts`).
- Manual logs not double counted once the bank payment arrives: **done** (2.1).
- Moves between own accounts, credit cards, refunds, money from a person, month-word bills: **built, not passed** (2.2, uncommitted; 3 open defects).
- Relinking does not wipe cash logs: **done** (2.1, including the first link).
- Income edge cases (last-Friday pay, irregular freelance pay, a single salary sighting, yearly bills): **not started** (2.3).
- Naira parsing ("₦1.5m", "NGN 500000", "₦ 500 000"), goals above ₦1m, Mono type fixtures, currency following the account, per-currency thresholds: **not started** (2.4). Two related fixes are in the uncommitted 2.2 work: Mono mapping of MOB TRF and REV/POS, and Mono reversals.
- Category library safe per user and per country: **not started** (2.5).
- A two-week simulated run where daily sync changes "spent today" and the Sunday review totals: **done** for sync (2.1: virtual and `CLOCK_MODE=real` give the same totals). The mixed-feed two-week run is in the uncommitted 2.2 work.

## Not done or not verified
- **Not verified against the live APIs** (no live calls by rule): Mono `monoDate` (`DD-MM-YYYY`), TrueLayer `trueLayerTo` (`to` = tomorrow), and Mono re-link detection (`monoNeedsReauth`), each marked UNVERIFIED in code.
- **Double count after a re-link:** a payment still pending when the user re-links can count twice until the next daily sync. That lasts up to 7 days if the bank lists no pending payments at all.
- **Demo coverage:** the `own_or_spend` question can never appear in a demo; it applies only to live-bank ids (`tl_`, `mono_`).
- **Unread field:** `bank.ambiguousMerges` is recorded but nothing reads it.
- **Live server:** the server on 4400/4401 (PIDs 79226/79149) was not touched.

## Dependency changes
`git diff 052f9de9 -- stash-assistant/package.json stash-assistant/package-lock.json`: none (and none in the uncommitted 2.2 work).

## Questions for the owner
1. **Lost or changed `BANK_TOKEN_KEY`.** Today affected users are paused and one operator line is logged. Should they eventually count as consent ended and get the re-link text?
2. **Two lookalike payments for one cash log.** Stash stays silent and keeps both. Should it ask about the nearest one instead?
3. **Unanswered same-payment question.** The user isn't told that day that the £12 put them over budget (the 20:30 message may still say so). OK?
4. **Length.** The "no" reply when the week goes over runs to three sentences. OK?
5. **`SIMULATOR=1`.** It may store a `plain.`-prefixed (unencrypted) credential when the key is empty. OK?
6. **Limits.** Are `ACCOUNTS_GONE_DAYS` = 3 and the 90-day read cap right?
7. **Wording** of the one-time "link your bank once more" text for users linked before this work.
8. **Before enabling real banks:** check Mono date formats, TrueLayer's `to` boundary and Mono re-link signals in a sandbox.
9. **Card payments (2.2).** A payment that only says "CREDIT CARD", or names an issuer that isn't recognised, waits for a credit. The risk is counting it late, never a false alert. OK? A card payment whose credit never arrives lands in a week whose Sunday review has already gone out, so that review was low. OK?
10. **Same-name payers (2.2).** Two different "J SMITH"s share one remembered answer. OK?
11. **The conservative rule (2.2).** Uncertain money out counts as spending until answered; uncertain money in doesn't count until answered. Confirm.
12. **Phase 1 questions** (opt-in daily reminder exempt from the cap, time-zone source, section 8 defaults, late-link copy, the 20:30 line for quietly saved events, the 45-minute grace window) are still open; see PHASE-1.md.

## Risks the next phase should know about
- **To finish 2.2:** fix the three open defects with tests, then a fresh review. Keep the settled rules above. The work is uncommitted in this worktree. Do not run `git stash`, `git checkout` or `git reset` over it.
- **2.3 (income):** `normalise.ts` now strips month words after bill and pay words, and strips payment markers and references from payer keys. Income detection in 2.3 must build on these keys. The p2p and company-stream questions (2.2) and the conservative rule decide what counts before an answer.
- **2.4 (currency):** Mono reversals and mapping changed in 2.2. Thresholds in the new 2.2 rules (refund lookback, card windows) are counted in days, not money, but any money threshold added must be per currency.
- **2.5 (categories):** `lookupMerchant` is memoised on the raw description string (Phase 1). An `own` answer is a new answer kind keyed on the bank-written payee. Category library changes must not reuse those keys across users.
- **Phase 3:** new store fields (`bank.*`, sealed credentials, `flags.slotsFired`, `heldPay`, `subRemindersOwed`, `same_payment` flow) must be covered by re-sign-up, delete and any data export.
- **Test runtime:** the suite is about 50s of CPU. The 2.2 work adds about 170 tests; the scenarios test is still about 1.2s alone.
