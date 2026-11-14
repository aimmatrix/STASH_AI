# Phase 18, task 18.1: notes (BANK_REQUIRED, the grace period)

Builder notes for the phase report. Tip at start: `fb5f8577`. Line numbers are as of this build.

## 1. Every way a person can use Stash today with no linked bank (flags unset)

"No linked bank" covers four different states in the code:

| State | How it looks in the record | Who |
|---|---|---|
| A. Signed up, not linked yet | `onboarding.step` is `country` or `link`, no `bank`, no `onboarding.linkedAt` | every website sign-up (`personaId: 'bank'`, brain/onboard.ts `BANK_IN_CHAT`) |
| B. Linked, link now broken | `bank.status === 'needs_relink'` (bank/sync.ts `consentEnded`, or bank/state.ts `adoptEarlyLink` with `relinkReason: 'upgrade'`) | consent ended, revoked, every account "not found" for 3 days, or linked before live sync existed |
| C. Linked, never re-read | `bank` with no `credential` (no `BANK_TOKEN_KEY` when they linked: bank/state.ts `bankStateFrom`) | an operator gap; syncBank skips them for ever |
| D. Demo bank / demo persona | no `bank`; `onboarding.linkedAt` set (demo provider) or no `onboarding` at all (brain/onboard.ts persona flow) | simulator only (server/linkRoutes.ts refuses the demo provider without `SIMULATOR=1`) |

### A. Before linking (brain/router.ts `routeAll`, lines ~180–222)

`isLinking` holds almost everything back already: `linkingReply` (brain/linking.ts) answers every text at the `country` and `link`
steps (the country question, a new link for "link" or an expired page, otherwise `linkNudge`). What gets through BEFORE that today:

1. STOP / START / "delete my data" (brain/stop.ts `handleOptOut`, router `handleInbound`).
2. CANCEL / BILLING (brain/billingText.ts `billingReply`) and the trial's pay link and HELP-after-trial (brain/trial.ts `trialReply`).
3. Payee details, with `SPLIT_ENABLED=1` (brain/payeeTurn.ts, router line ~203, called with `linking: true`): typed sort code / account
   number / NUBAN / pay link are read and can be saved before any bank is linked.
4. The other-currency line ("₦5000 on food" on a pound Stash, router line ~209, `afford.currencyMismatch`).
5. A photo with no words: `PHOTO_DURING_SIGNUP_LINE` with `MEDIA_ENABLED=1` (router line ~212).
6. The scheduler's evening slot still sends the trial notices and pay link while linking (scheduler/scheduler.ts `evening`, `trialPart`).
7. The web pages: `/pay/<token>`, `/billing/<token>` (server/linkRoutes.ts).

### B, C and D. Everything in `route()` works, from whatever figures are stored

With a broken link (B), a never-synced link (C) or the demo bank (D), every turn of brain/router.ts `route()` runs as normal, on the last
figures the bank gave plus anything typed:

- typed logging: "I spent £12 on lunch", "spent 8 cash on a haircut" (`execute` → `logSpend`, router ~755; the same-payment question
  only with a `bank`);
- the day / week / bills / "how did you work that out" answers (`execute`, `answerOrStray`), the model chat (`llmOrTemplate`);
- goals: "save £400 for a holiday by March", "add £20 to the holiday" (`startGoal`, `addMoneyToGoal`);
- undo and corrections (router 1a, ~451; `undoLast`, `correct`, `fixItem`);
- daily reminders on/off, pause/resume, "reminders on/off" (`reminderToggle`), the clarifying questions;
- memory and knowledge: "I get paid on the 28th", "remember I have a dentist on Friday" (brain/memoryTurn.ts, router 3, ~526);
- photos, `MEDIA_ENABLED=1`: receipts (brain/receiptTurn.ts, router 1-photo, ~442), and bank-app screenshots with `SCREENSHOT_ENABLED=1`
  (brain/screenshotTurn.ts: offered ONLY when there is no `state.bank`, i.e. state D, or a broken link that has been removed);
- baskets / grocery prices, `BASKETS_ENABLED=1` (brain/basketAsk.ts, brain/basketTurn.ts, router 2b, ~521);
- finds (search), `SEARCH_ENABLED=1` (brain/findTurn.ts, router 2a, ~516);
- split a bill, `SPLIT_ENABLED=1` (brain/splitTurn.ts, router 2-split, ~512). The paths marked "no linked bank": the "Has it arrived?"
  question after a "I've paid" tap is asked AT ONCE when there is no `state.bank` (brain/splitPaid.ts ~316, engine/splitMatch.ts
  `SPLIT_CLAIM_WAIT_HOURS`); with a bank it waits for a matching credit. The request page `/s/<token>` (server/splitRoutes.ts) works for
  the people paying regardless;
- "I owe Jay £20", `OWE_ENABLED=1` (brain/oweTurn.ts, router 1c-owe, ~473): the note and the reminder work without a bank; only the
  "Looks like you paid Jay" check needs bank payments;
- runway "I've got £120 until the 15th", `RUNWAY_ENABLED=1` (brain/runwayTurn.ts, router 4a, ~535);
- the category plan and its suggestions, `CATEGORY_PLAN_ENABLED=1` (brain/planTurn.ts, router 4b–4d, ~538);
- every proactive message (scheduler/scheduler.ts: Sunday review, evening, heads-ups, subscription reminders) keeps going from the
  stored figures. For B, the ONE re-link text goes once (scheduler `relinkPart`) and is never repeated.

## 2. What was built (BANK_REQUIRED=1 only)

- `src/brain/bankRequired.ts`: where a person stands (`bankStanding`: linked / unlinked / grace / locked), the router's gate
  (`bankRequiredTurn`), the scheduler's daily hook (`bankRequiredTick`), `bankLocked`, `noteBroken`, the re-link wording
  (`bankRequiredRelinkText`). Every export returns null/false and writes nothing with the flag unset.
- Router (one hook after CANCEL/BILLING and the trial reply, before payee details):
  - unlinked: HELP gets `bankRequiredHelp`; everything else goes to the link step (`linkingReply`). Payee details, the other-currency
    line and the sign-up photo line no longer get through.
  - grace (days 1 to `RELINK_GRACE_DAYS`, default 7, counted from the read that judged the consent ended): everything works; an answer
    that states Stash's own figures (the day, the week, the bills, "how did you work that out": router `FIGURE_ANSWERS`), as a plain
    reply with no question, ends "(My figures are as of Monday, when your bank last updated.)" when it fits the length limit. A typed
    spend's reply, a question, and every proactive message do not get it.
  - locked (after the grace period): every text gets the re-link link (`relinkLocked`, kind `link`); HELP gets `relinkLockedHelp`.
  - STOP, START, "delete my data", CANCEL/BILLING and the trial's pay link are answered before the hook, in every state.
- Scheduler (four small marked edits in scheduler/scheduler.ts, all calls into bankRequired.ts):
  - `bankFeed`: `bankRequiredTick` after the sync: records the grace start; on each grace day whose line has not gone yet the existing
    re-link part is owed again, so ONE line a day goes under the daily rule (it rides on the day's message or is it). Wording: "Your bank
    link stopped working, so my figures are as of Monday. 4 days left before I pause. Link again here: <link>".
  - `fireSlot` and `liveFor`: nothing proactive once locked.
  - `relinkPart`: also sends a re-approval asked on a link that still works.
- The clock: `BankSync.graceFrom` (types.ts) is written the first time the gate or the tick sees `needs_relink`: the day the consent was
  judged ended (the earlier of the re-link token's time and the re-link text's time, both set at or after `consentEnded` /
  `adoptEarlyLink` for this break), else today. Not the first "not found" day (`accountsGoneSince`): sync.ts judges the consent ended
  only 3 days later, and those days may be the provider's fault. An outage never starts it: bank/sync.ts keeps `status: 'ok'` for a
  `SyncError` (500s, timeouts).
- Locked people also get no urgent notes (brain/urgent.ts `sendUrgent`: the owed reminder, "Max paid", "Is this from Max?", "Mark it
  done?"). An owed reminder whose day passed while locked goes at the first send after the re-link; a split note likewise.
- Pictures from a person who is not linked or is locked are never fetched (server/inbound.ts `photosRead`): the gate answers them with
  the link step whatever they hold.
- People linked before live sync existed (`relinkReason: 'upgrade'`) keep their own "link your bank once more" text in the grace
  period (one a day); once locked they get the locked text like everyone.
- A re-link at any point: bank/sync.ts `completeRelink` (unchanged) replaces the bank record (no `graceFrom`), lands the missed days from
  the provider's history with the content de-duplication, and syncing resumes. Tested through the real `/link/<token>` routes.
- Warning before expiry: `LinkedBank.consentExpiresAt` (bank/types.ts), kept as `BankSync.consentExpiresAt` by bank/state.ts with the
  flag on. `REAPPROVE_WARN_DAYS` (7) before it, ONE ask ("Your bank needs you to approve Stash again by Thu 19 Nov…"), through the same
  re-link part and `/link/<token>` page (brain/linking.ts `findByRelinkToken` accepts it). **No provider fills `consentExpiresAt` yet**:
  TrueLayer's `consent_expires_at` would need a call in bank/truelayer.ts, and Plaid's `consent_expiration_time` / `PENDING_EXPIRATION`
  belongs to task 18.3. Also not done: an end date that arrives on a later SYNC (bank/sync.ts would need one line; not in this task's
  files). Outside the WhatsApp window the re-approval goes as the existing `stash_bank_link_ended` template, whose words say the link
  "has ended": a template of its own would be better (owner, with 19.6).
- `SCREENSHOT_ENABLED` code is untouched and stays off. With BANK_REQUIRED=1 a screenshot only reaches it from a linked person
  (who gets the "your bank sends these already" line) or in the grace period, where `state.bank` exists, so it is never offered.

- Known and accepted (review round 1, notes 6 and 7): in the grace period the Sunday review and the evening messages carry no "as of"
  line (their figures are as stale as a reply's); and a locked person still gets the trial and billing messages (the pay link, "your
  payment did not go through"), which belongs with the billing owner question below.

## 3. Billing while a link is broken: what the code does

Nothing. src/billing/* and server/stripe.ts know nothing about the bank link: a Stripe subscription keeps charging through the grace
period and after it. The only pause the code knows is the founder pause (billing/founderPause.ts, Stripe
`pause_collection[behavior]=void`). What 18.1 adds is words only: a paying person (subscription `active` or `past_due`) who is locked
out is told "Your subscription is still on. Reply BILLING to manage it." with every re-link reply. No billing change was built.

**Owner question (section 11 item 8):** a paying person whose bank link is broken past the grace period cannot use Stash. Should Stash
(a) pause collection from day 8 until they link again (the founder pause mechanism, `pause_collection[behavior]=void`, resumed by
`completeRelink`), (b) credit the unusable days on the next invoice, or (c) only tell them and leave it to BILLING/CANCEL? Also: does a
broken link during the free week extend the free week?

## 4. Tests

- New: `test/run8BankRequired.spec.ts` (18 tests; review round 1 added: a locked person gets no owed reminder or split note and both
  go after the re-link; "not found" for every account dates the clock from the judgement day with 7 asks; the "link once more" text
  for people linked before live sync; pictures never fetched when not linked or locked): the switches; before linking every feature's entry sentence (22 sentences and a
  photo) gets the link step and changes nothing, with STOP, delete, HELP, BILLING and the pay link still working; the grace period with
  the virtual clock: day 1, "as of Monday", one line a day on each of days 1–7, day 7 still answers, day 8 locked with every entry
  sentence refused and nothing proactive, a paying person told plainly, `RELINK_GRACE_DAYS=3`, a re-link mid-grace with catch-up through
  the real link routes, an outage that never starts the clock, the late-seen start day, the re-approval ask; and BANK_REQUIRED unset /
  '0' / 'true' / ' 1' byte-identical replies and state (with a control that '1' does differ).
- Changed: `test/features.spec.ts`, the exact flag list now ends with `BANK_REQUIRED` (as 17.3 did for `OWE_ENABLED`).
