# Phase 5 report: billing and stopping
Branch and commit: feat/stash-assistant-product @ ca4b9894 (this report is committed on top). Phase start 6266b003 (3,501 passed, 1 skipped).
Gates on ca4b9894 (keys unset, each run alone, no pipe): typecheck exit 0; vitest exit 0, 69 files, 3,766 passed, 1 skipped; e2e exit 0, sam/priya/jay/alex 0 problems each, guard.log 4 rejected replies; `out/` byte-identical to the phase start.

The session moved to a new Claude account twice during this phase (5-hour rate limit). Two builders were cut off mid-task and resumed from their own context; a third was cut off before editing and was restarted. No work was lost: each resumed builder checked `git status` / `git diff` first, and the orchestrator ran the full gates on the combined tree before every commit.

## Failed, parked
None.

## Tasks
| Task | Commits | Rounds | Final verdict |
|---|---|---|---|
| 5.1 STOP, START, delete my data | e8b080be, a48cf115 (+ the scheduler guard in ba8fc144) | 1 rework round | PASS, no findings |
| 5.2 Stripe subscriptions, access, CANCEL/BILLING | 49aafcfe, 9386683f, ca4b9894 | 2 rework rounds | PASS, no findings |
| 5.3 price per country, pay-link timing | 0ae89879, ba8fc144 | 1 rework round | PASS, no findings |

5.1 and 5.3 were built in parallel on disjoint files and committed separately.

### Task 5.1: STOP, START and delete my data
- **Files:** `src/brain/stop.ts` (new: opt-out keywords, START, HELP while stopped, the delete ask and confirm, `stillThere`, `revokeLinked`), `src/brain/router.ts` (`handleOptOut` runs first in `handleInbound`), `src/server/inbound.ts` (STOP, delete and anything from a stopped person never release held sign-up messages), `src/transport/index.ts` (`blocked()` right before every provider call — direct sends, the iMessage pacer and the held flush; only `optout` passes), `src/brain/linking.ts` and `src/bank/sync.ts` (a link or re-link finishing after a delete saves nothing, sends nothing and revokes the new consent), `src/bank/types.ts`, `truelayer.ts`, `mono.ts` (optional `revoke`, mocked, UNVERIFIED), `src/copy/replies.ts`, `src/types.ts` (`profile.stopped`, `stoppedAt`, `optout` kind, `flags.deleteAskedAt`, `dropped`/`stopped` delivery statuses). The scheduler's `saveUnlessGone` (task 5.3's file) closes the same race for slots.
- **Behaviour:** STOP, STOPALL, UNSUBSCRIBE, QUIT, END, "opt out", "stop texting me", "leave me alone" (whole message, filler words allowed after) are handled first in every state: pending, held sign-up messages, mid-link, mid-question, mid-flow, paused, trial active or ended, paid. One confirmation; nothing ever after except the START and HELP lines. START: one line, no backlog, trial dates and payment untouched. "delete my data / account / everything", "erase my data": one confirmation ask; DELETE within `DELETE_CONFIRM_WINDOW_MS` (10 minutes) removes the person through `removeUser` (library votes too), revokes the bank (mocked), sends one line. Anything else cancels the ask.
- **Tests:** `test/stop.spec.ts` (89). Before: 53 of 72 failed on 0ae89879; the rework's 13 new tests failed on e8b080be. The saved JSON after a delete holds none of 15 traces of the person; another user's record is byte-identical.
- **Defects found and fixed:** a bank link, re-link or scheduler slot finishing after DELETE brought the deleted person back (with a sealed credential) and texted them; a queued iMessage still went after STOP.
- **Existing tests edited (judged forced):** `router.spec` ("stop pauses" now sends `pause`), `scenarios.spec` (the panel's pause scenario texts STOP, now a full opt-out), `sentences.spec` and `memory-fixes.spec` (the input "delete my account" became "delete the usual stuff" because it is now a real delete ask).

### Task 5.2: Stripe subscriptions, access and BILLING
- **Files:** new `src/billing/subscription.ts` (`accessOf`, the one access rule), `src/billing/stripeEvents.ts` (one handler per event), `src/billing/notes.ts` (past-due and ended notes), `src/billing/portal.ts` (customer portal, `invoiceOfPayment`), `src/brain/billingText.ts` (CANCEL/BILLING), `src/copy/billing.ts`; changed `src/server/stripe.ts` (`createPortalSession`, `invoiceOfPayment`), `src/server/routes.ts` (webhook branches, `onStripeEvent`), `src/server/linkRoutes.ts` (pay page, return page, simulator pay route, `/billing/:token`, `/billing/back`, delete races on link/relink start), `src/server/index.ts`, `src/brain/trial.ts`, `router.ts`, `stop.ts`, `linking.ts`, `src/scheduler/proactive.ts`, `scheduler.ts`, `src/log.ts`, `src/types.ts`, `.env.example`.
- **Behaviour:** checkout grants access only when complete, paid (or no payment required), equal to `priceFor(user)` in amount and currency, and naming one person. Handled: checkout completed and async payment succeeded; subscription created, updated (every status and cancel-at-period-end), deleted; invoice payment failed, paid and payment succeeded; charge refunded. Access follows the subscription: past_due keeps access with one note per invoice (the day's proactive message, never in quiet hours); unpaid, canceled, incomplete_expired and deleted run to the paid period's end, then one line; a full refund of the current payment ends access now with one line (placed by stored ids, the charge's invoice, or by asking Stripe which invoice the payment belongs to); a partial refund or a refund of an older invoice changes nothing; payers with only `paidAt` keep access. Stale, duplicate and unknown events change nothing; a subscription deleted before it was seen is never granted later. CANCEL, BILLING, "cancel my subscription", "manage my subscription" (whole message; a bare "cancel" yields to an open goal flow) reply with one line and a fresh portal link; never-paid people get "nothing to cancel" (and the pay link after the trial). CANCEL never deletes or opts out.
- **Tests:** `test/billing.spec.ts` (132). Before: 85 of 121 failed on ba8fc144; each rework round's new tests failed on the previous commit. No existing test edited.
- **Defects found and fixed:** a full refund of an older month's charge cut a current payer (Stripe's current API has no invoice on a charge); then a full refund of the current payment never ended access (no stored id to match), fixed by asking Stripe.

### Task 5.3: price per country and pay-link timing
- **Files:** new `src/billing/price.ts` (`priceFor`, `priceForUser`: GB £4.99 / 499 gbp; NG from `PRICE_NG_MONTHLY` in kobo, anything malformed counts as unset), `src/bank/countries.ts` (`countryFor`), `src/copy/linking.ts` (no `PRICE_LINE` constant; every price text takes the price from its caller; GB wording character-identical), `src/brain/trial.ts` (pay link with the first Sunday review inside the trial; `settleTrialPrice`), `src/scheduler/scheduler.ts` (`reviewToday`; `saveUnlessGone`), `src/server/linkRoutes.ts` (price on pages; "price coming soon" page with no checkout), `.env.example`.
- **Behaviour:** the pay link rides on the first Sunday review after the sign-up day (one message, quiet hours, daily cap, trust rule, slot key); otherwise the last trial day. A country with no price gets one "price coming soon" line, never a link, and access continues; when a price is set later for a user whose trial end has passed, the end restarts so a pay link always goes before access ends.
- **Tests:** `test/price.spec.ts` (42), `test/deleteRace.spec.ts` (2). Before: 28 of 36 failed on 6266b003 with a shim for the new module; the rework's 7 new tests failed on e8b080be. The reviewer ran the real-clock ticker for 28 sign-ups (each weekday, morning and evening, GB and NG): exactly one first pay link, at most one proactive message a day, nothing in quiet hours.
- **Existing tests edited (judged forced):** `identity.spec` (`trialEnded` takes the price), `linking.spec` (the owner rule moves the day-7 link to the day-6 Sunday review), `dailycap.spec` and `timezone.spec` (set `PRICE_NG_MONTHLY` so their Lagos trial rows run; the random pay token is masked in one comparison).

## Acceptance checklist
- A test per Stripe event: **done** (5.2, `billing.spec` sections 1–3).
- Access follows the subscription state; `payment_status` checked: **done** (5.2).
- "Manage or cancel" link by texting CANCEL or BILLING: **done** (5.2).
- "Pretend I paid" off unless `SIMULATOR=1`: **done** (3.1; 5.2 keeps it and makes it set the same fields).
- Every env var in `.env.example`: **done** (3.1, 5.2, 5.3).
- STOP and START first, in every state, including mid-link and after the trial ends: **done** (5.1, per-state tests).
- "Delete my data" removes the user, transactions and tokens, revokes the bank connection, confirms; nothing left in the store: **done** (5.1; saved-JSON test).
- Price line per country; Nigerian price a config value: **done** (5.3).
- Pay link with the first Sunday review inside the trial, otherwise the last trial day: **done** (5.3).

## Not done or not verified
- No live call to Stripe, TrueLayer or Mono (by rule). UNVERIFIED in code: the TrueLayer and Mono revoke endpoints, and Stripe's `GET /v1/invoice_payments` lookup. Check each once in test/sandbox mode before launch.
- The Stripe customer portal must be switched on once in the Stripe dashboard.
- No timeout bounds Stripe calls (`call()` in `src/server/stripe.ts`; only Node fetch's own limits). A hung refund lookup leaves the refund unplaced (safe); a suggested follow-up is `AbortSignal.timeout(~8s)`.

## Dependency changes
`git diff 6266b003 -- stash-assistant/package.json stash-assistant/package-lock.json`: none.

## Questions for the owner
1. CANCEL is the billing word, not an opt-out. OK? (STOP list: STOP, STOPALL, UNSUBSCRIBE, QUIT, END, "opt out", "stop texting me", "leave me alone".)
2. `DELETE_CONFIRM_WINDOW_MS` = 10 minutes.
3. Should "delete my data" also cancel the Stripe subscription (at period end)? Today billing continues and the line points to BILLING; after the delete, BILLING can no longer find them.
4. Should delete also clear the paid-waitlist / early-access buyer files (separate JSON keyed by phone and email)?
5. The panel's "pause" scenario button now texts STOP (a full opt-out). Change it to "pause"?
6. Nigerian monthly price: set `PRICE_NG_MONTHLY` (kobo). Until then Nigerian trials never end and get one "price coming soon" line. Keep access going?
7. Pay-link timing change (first Sunday review inside the trial): confirm. A Saturday sign-up gets the link 6 days before the end.
8. Payers with only `paidAt` (before this phase) have no stored Stripe customer id: CANCEL tells them to email support. Backfill customer ids from Stripe once?
9. A subscription cancelled immediately in Stripe keeps access until the period end it carries. Cut off at once?
10. A full refund does not cancel the Stripe subscription, but the refund line carries a restart link (two live subscriptions possible if the owner refunds without cancelling). Always cancel on refund? Keep the restart link?
11. Wording: "price coming soon", "You're already set up", the opt-out and back-on lines, the delete ask.

## Accepted limits in the unsafe direction
1. A sub-second race remains only where the reviewer judged it unrealistic; every webhook, link, re-link, slot, return-page and refund path now checks the record is still there before saving.
2. Stopped users' bank feeds still sync (data kept, nothing sent).
3. STOP clears `relinkOwed`, so after START a person whose bank needs re-linking is not told.
4. A past_due update in the same second as a later paid invoice can send one wrong "didn't go through" note (access kept).
5. An `active` subscription whose cancel or delete event is lost keeps access (an event that cannot be placed never cuts a payer).
6. A user never seen by a tick while unpriced (sign-up then an outage of 7+ days starting within a minute) is not restarted when a price is set; they get the link on their next text.
7. If an NG price is removed and restored after a priced trial ended unpaid, the user gets a fresh end and a second first link.

## Risks the next phase should know about
- **Phase 6 (SQLite):** new stored fields — `profile.stopped`, `stoppedAt`, `profile.subscription` (customer/subscription ids, status, period end, `paymentIds`, `endNoticeKey`, `pastDueKey`…), `profile.endedSubscriptionIds`, `flags.deleteAskedAt`, `flags.trialUnpriced`, `UserState.undo`, `undoTurn`, `seenWebhookIds` (meta). Identity checks (`stillThere`, `saveUnlessGone`) compare object identity, which relies on `store.get` returning the stored object; a SQLite store must keep an equivalent "same record" check (e.g. a version number). Delete must stay one transaction.
- **Phase 6 (analytics):** `paid`, `cancelled`, `stopped` events come from `stripeEvents.ts` outcomes and `stop.ts`; never send ids or amounts.
- **Phase 6 (WhatsApp templates):** new proactive kinds — `billing` (past-due, ended, refunded), the "price coming soon" line, the Sunday pay link — need templates.
- **Phase 7:** PLAN.md must describe STOP/START/delete, CANCEL/BILLING, access rules, per-country price and pay-link timing.
