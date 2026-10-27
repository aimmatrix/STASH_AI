# Decisions

Format: question → evidence → chosen behaviour → rejected alternative → verification.

## D1 — How the 7-day grant reaches every Pro gate

- **Question.** P03 needs every available Pro feature during access, including SQL gates that read
  `profiles.is_pro` directly and the edge `requireProUser` gate, without a fake store trial (brief §7).
- **Evidence.** Production (read-only, 23 Oct 00:55 BST) has five server grant windows on `profiles`
  (`referral_pro_until`, `points_pro_until`, `family_pro_until`, `retention_pro_until`, `creator_pro_until`),
  each with a `protect_*_pro_window` BEFORE trigger that re-asserts `is_pro`, `subscription_tier='pro'` and
  `subscription_current_period_end = greatest(existing, window_end)` on every write inside the window, and a guard
  trigger that freezes the column for `anon`/`authenticated`. Client `lib/serverGrant.ts` and edge
  `profileEntitlementActive` already honour any such window through the period end.
- **Chosen.** A dedicated grant ledger (`access_grants`) is the source of truth for the access period; a mirrored,
  server-only `profiles.access_pro_until` column with the same guard/protect pattern makes every existing gate see it.
  A store webhook write inside the window cannot erase it (the trigger re-asserts it); the grant ending never writes
  `is_pro=false`, so it cannot cancel a paid period (a paid period end is later and wins `greatest`).
- **Rejected.** (a) Composing the grant only at read time — would need edits to ~every SQL gate and edge gate.
  (b) A RevenueCat promotional entitlement — that is a store-side grant, pollutes RC revenue/trial reporting and is
  not server-owned by Stash.
- **Known cost.** Like the five existing windows, the trigger sets `subscription_status='active'` when it was
  `inactive`/null-adjacent. DB entitlement columns are therefore not a payer count (already true; memory: payers =
  RevenueCat only). Reporting uses `access_grants` + `revenuecat_webhook_events`, never `profiles`.
- **Verification.** Isolated Postgres suite: webhook-style write during window keeps access; expiry with/without a
  paid period; lifetime untouched.

## D2 — Who is in the cohort, and when enforcement applies

- **Question.** "At expiry, continued core use requires subscribing" for new users only; legacy users keep their
  terms (P04/P05). An eligible user who never taps Start must not keep the legacy free tier forever, and setup that
  precedes Start must not be blocked.
- **Chosen.** Membership is created server-side at the first access-offer view (`prepare_access_offer`) by an eligible
  account — this is also the declared experiment-assignment point. Server enforcement of core *creation* applies only
  to members who hold no valid entitlement, and only while `enforcement_enabled`. Plan/setup saved during onboarding
  happens before membership exists, so it is never blocked. A member who has not started is asked to start (free,
  explicit) rather than to pay.
- **Rejected.** Enforcing on every new account by app version or signup date — would lock accounts that were never
  shown the promise (A08) and old clients (A22).
- **Verification.** DB suite: legacy account writes after the switch; member pre-start blocked; member active allowed;
  member expired blocked; enforcement off restores writes.

## D3 — What "core creation" means after expiry

- **Chosen.** INSERTs of new financial records (transactions, goals, pots, obligations, runways, weekly plans and the
  other tables listed in ACCESS-MATRIX) by `authenticated` callers are refused with `PT402 access_required` for
  enforced members. UPDATE/DELETE of the member's own existing rows stay allowed (correcting, marking an existing bill
  paid, deleting). Reading, basic CSV export, billing, restore, support, sign-out and deletion never consult access.
- **Rejected.** Blocking updates — would trap corrections and "mark paid" behind a paywall and make expired records
  inaccurate; residual risk (re-using an old row as a scratchpad) is low and documented.
- **Amended after review (H6, H7).** The core triggers are AFTER INSERT: a BEFORE INSERT trigger also fires for an
  `INSERT … ON CONFLICT DO UPDATE` that updates an existing row, which refused budget and plan edits (DB#18 now covers
  both upsert paths; it fails with BEFORE triggers). Actions whose balance RPC is allowed but whose ledger row is
  refused — debt payments, pot deposits/withdrawals, bill auto-posting — stop in the app before any balance moves
  (`accessRefusalSource`; U:accessBalanceGates), so a balance never changes without its record.

## D4 — Offline work and scans that straddle expiry

- **Chosen.** Server-issued *admissions* (`access_admissions`): an `offline_lease` (issued only while entitled,
  bounded by `offline_admission_limit` uses, completable until `entitled_until + admission_completion_hours`) and a
  `scan_review` admission (issued only while entitled at scan start, capped at the scan's row count, completable for 24
  h). A queued transaction's existing idempotency key (`external_id`, `lib/txnIdempotency.ts`) is registered against
  the admission (`register_admitted_writes`, idempotent per key) and only then inserted. Device time never mints or
  extends anything; replays hit the existing unique index and cannot consume a second use.
- **Rejected.** Trusting a client "created before expiry" timestamp (brief §7 forbids it); signed client tokens
  (needs a key-management path for no extra guarantee).
- **App wiring (after review H5).** In the last 24 h of the week (`ending_soon`) a scan asks for a `scan_review`
  admission when it starts (bounded 3 s wait, `AccessContext.requestScanAdmission`); the reviewed rows' idempotency
  keys are bound to it before the first insert and queued rows carry it (`applyScannedTransactions`,
  U:applyScannedTransactions). Earlier in the week no admission is needed; without one a late row is kept on the
  phone, not lost.
- **Residual risk.** A user can hoard a lease and log up to `offline_admission_limit` entries in the completion window
  after expiry. Bounded and documented.

## D5 — Repeat sign-up after deletion

- **Chosen.** The grant row keeps a SHA-256 of the canonical email (existing `canonical_email`, same Gmail-only alias
  rule as creator promos) and `user_id` is set null on account deletion; a later account with the same canonical email
  is "already used". The hash is cleared after 400 days by `prune_access_pilot_evidence()`. No device fingerprinting.
- **Residual risk.** A new mailbox gets a new week. Documented in ACCESS-MATRIX; acceptable for a no-card free week.

## D6 — Kill switches and legal combinations

- **Chosen.** One config row `access_pilot_config` with separately controllable `enrollment_enabled` (new members),
  `starts_enabled` (grant starts), `enforcement_enabled` (server write refusal for expired/pre-start members) and
  `experiment_enabled` (arm assignment). Check constraints refuse enrollment without a policy start instant and an
  experiment without both arm products. Turning `starts_enabled` off also stops enforcement for members who have not
  started (they cannot start, so they must not be locked). Defaults: enrollment, enforcement and experiment off;
  `starts_enabled` on, which is inert while nobody can become a member.
- **Verification.** DB suite covers each switch; RELEASE-HANDOFF lists the operator statements in prose.

## D7 — Starting the free week when the store price cannot be loaded

- **Question.** BUILD-BRIEF §8 S01: "config/product lookup failure must not enroll a person into commercial terms
  the app cannot explain".
- **Chosen.** Starting the week stays possible when the post-week price cannot be loaded, because starting commits
  the person to nothing commercial: no store purchase, no card, no renewal (P02). The screen says so plainly ("The
  price after your free week couldn't load. You'll see it, and choose, before anything is charged.") and offers a
  retry. Any purchase later re-reads the store terms and requires a deliberate tap on the terms shown (S08,
  `termsChanged`). No price is ever assumed or substituted.
- **Rejected.** Blocking the start until the price loads — it would hold back a free, no-commitment benefit over a
  store outage, and the brief's concern (an unexplained commercial term) cannot arise because none is taken on.
- **Verification.** U:accessOffer (unavailable states); SIM:s01-offer-terms-unavailable.

## D8 — Bill reserve on the charge day (F08 / M04)

- **Question.** The isolated reserve invariant (£400, one unpaid £100 bill → £300 before and after payment) failed in
  the canonical engine: on the due day, a logged payment and the not-yet-advanced bill were both deducted (£200).
- **Evidence.** `lib/safeToSpend.ts` reserved every bill due within the horizon including today, and separately
  counted today's matched subscription charge.
- **Chosen.** `sumUpcomingBills` skips an occurrence that has a matching posted charge dated today
  (`settledToday`, tolerance 2 days on the scheduled day, matched by merchant/amount through the existing tracked
  charge matcher). An unpaid bill due today stays reserved; a same-merchant purchase on another day does not release
  it.
- **Rejected.** Changing the reserve formula itself or advancing bill rows client-side.
- **Known gap.** The server mirror `cashflow-summary` lacks the same charge-day matching (pre-existing divergence);
  RELEASE-HANDOFF §8.
- **Verification.** U:accessFinancialInvariants (6 money cases, stretch and budget modes).

## D9 — Retaining an email hash after deletion

- **Question.** D5 keeps a SHA-256 of the canonical email so a deleted-and-recreated account cannot claim a second
  week. That is personal data kept after deletion.
- **Chosen.** Keep only a keyed hash (never the address): sha256 of a random per-database pepper
  (`access_pilot_secrets`, readable only by definer functions) plus the canonical email, so a stored hash cannot be
  matched against an address list (review finding). Kept only for accounts that actually started a week, for at most
  400 days from the start (`prune_access_pilot_evidence(400)`, minimum 30, service role), then null it. Disclosed in
  the draft privacy wording with legitimate interest (preventing misuse of the offer) as the basis. Scheduling the
  prune job is a release prerequisite owned by the operator.
- **Rejected.** Device fingerprinting (brief §7 forbids invasive fingerprinting); keeping the raw email.
- **Verification.** DB#10 (deleted account cannot start again); DB#11 (hash cleared only after the window, 30-day floor, service role only).

## D10 — A 402 for someone the store already calls Pro

- **Question.** In the seconds between a store purchase and the webhook updating `profiles`, the database enforces a
  paying member (B08: "no paid user forced to repurchase").
- **Chosen.** Edge: `isCoreAccessEnforced` takes the caller's `reconcileProEntitlement` and asks RevenueCat before
  refusing (a Pro answer also backfills `profiles`). Client: `refusalAction(phase)` — when the store says Pro the
  app awaits `sync-entitlement` and resends the kept rows instead of opening Subscribe; the row is kept on the phone
  meanwhile.
- **Rejected.** Trusting the client's store answer in the database (spoofable).
- **Cost.** One RevenueCat REST call per refused edge request of an enforced member (bounded by user actions).
- **Verification.** U:accessGateEdge, U:accessPolicy (B08).

## D11 — Membership at the offer view, and members who have not started (superseded by D15)

- **Question (review H9).** Home auto-opens the offer once for an eligible account; that view makes it a member and
  assigns the arm. With enforcement on, a member who taps "Not now" cannot add new records until they start the week.
- **Chosen (for now).** Keep it: the brief makes the offer view the declared assignment point (before arm-specific
  terms are shown), and new core use for enrolled accounts needs valid access — for a not-started member that is one
  free tap, not a payment. Their drafts are kept. The soft-pilot stage (enforcement off) shows how often this bites.
- **Alternative for the owner.** Allow manual logging (not scans/AI) for not-started members, so only the offer
  view's "Not now" never limits anything. One-line change in `capabilitiesFor` plus the enforcement trigger.
- **Verification.** DB#17; U:accessPolicy.

## D12 — The app follows the server switches (review H1)

- **Chosen.** `resolveAccessPhase` treats a not-started member as legacy while `starts_enabled` is off, and
  `capabilitiesFor(phase, enforcementEnabled)` lifts the app's gates while `enforcement_enabled` is off; the expired
  screen then hides "Needs a membership" and the banner offers "Keep Pro" instead of "Subscribe to keep using Stash".
  The operator's pause and rollback therefore need no app update.
- **Verification.** U:accessPolicy (A23/E12); DB#12, DB#25.

## D13 — An arm's product the store does not offer (review H2)

- **Chosen.** Look for the arm's product in the current offering, then in the other offerings (a paywall test may
  serve a different current one). If it is still missing or not monthly, offer the default monthly package with its
  own true store terms and report `arm_mismatch`. Never a price that is not the store's, and never an expired member
  with no way to subscribe.
- **Rejected.** Showing "price unavailable" (the earlier behaviour): with every paywall redirected to this screen it
  left no purchase path.
- **Verification.** U:accessOffer.

## D14 — A store-successful purchase whose entitlement has not arrived (review H3)

- **Chosen.** Show "Your store accepted the purchase. Stash is confirming your membership…", await the server
  re-verification and point at Restore if it lingers; analytics `unconfirmed`. Never "Nothing was charged".

## D15 — 14 days, started automatically on the first Home visit (owner decision, 23 Oct 2026)

- **Question.** Is seven days enough, and should a new user have to tap Start (with "Not now" leaving them as a
  member who cannot log anything)?
- **Chosen (owner).** 14 days of full Pro, started automatically the first time an eligible account reaches Home
  after onboarding, with one notice screen ("14 days of Stash Pro, free", the exact end, one "Let's go" button). No
  "Not now": nobody is left unstarted and locked. A start that fails (offline, server) is retried once per app
  session on Home; the green banner stays as a manual way in. After the 14 days: view, correct and delete existing
  records, export CSV, manage billing and delete the account stay free; new records, scans, Atlas/Solon and new
  plans, bills and goals need Stash Pro (unchanged D2/D3).
- **Why.** Stash's value is periodic (weekly recap, bills, payday): 14 days usually contains two recaps and a bill or
  payday; manual logging needs time to show a pattern; no card means a longer window costs only time.
- **Mechanics.** `access_pilot_config.grant_hours` default 336, CHECK whole days 3–30, so the owner can shorten it
  later without a migration — together with a new `policy_version` (EXPERIMENT §6). `access_state` returns
  `grant_hours`; copy says "{days} days" from it. Policy `fourteen_day_v1`. Object and file names keep "seven_day"
  (nothing applied yet; renaming would only churn).
- **Pre-sign-up line.** Onboarding vNext's Save screen says "New accounts get {days} days of Stash Pro free. No card
  needed." only when the bundle flag is on and `access_offer_open(storefront, currency)` (anon-callable, reveals
  nothing personal) says enrolment and starts are on for this store. It says "new accounts", never "you": the
  per-account rules (verified email, no previous use) still apply at Home.
- **Email sign-ups.** Eligibility needs a verified email, so an email sign-up that reaches Home before confirming is
  `not_in_pilot` (today's rules) until it confirms; the auto-start then runs on the next Home visit.
- **Verification.** U:accessStartScreen (auto start, no Not now, no price, ineligible, retry), U:accessPolicy (D15
  grant_hours parsing, grantDays), DB smoke check "D15 pre-sign-up check" and A01 (336 h).

## D16 — The price appears only in the last 3 days (owner decision, 23 Oct 2026)

- **Chosen.** No price on the start notice or the Home banner while more than 3 days remain. `ending_soon` is now the
  last 72 h: the banner turns amber with the store's real terms ("To keep Pro: …") and "Keep Pro"; a local notice
  fires at end − 3 days ("3 days of free Stash Pro left…", no amount on the lock screen); the recap still opens 24 h
  before the end. The membership screen hides the terms before then but keeps a "See the price now" link, so
  someone who wants to subscribe early can.
- **Experiment.** Assignment stays at the first offer view (now the automatic start), which still precedes the first
  arm-specific price. Exposure to the price is now the `ending_soon` banner / membership screen.
- **Verification.** U:accessPolicy (72 h boundary), U:accessLifecycle (three reminders), U:accessStartScreen (no £).

## D17 — Integration with onboarding vNext (23 Oct 2026)

- Branch `feat/stash-experience-onboarding` = origin/main + `feat/onboarding-vnext` + `feat/stash-experience-7day`.
- The onboarding migration was renumbered `20261023120000_weekly_plans_vnext_fields` →
  `20261023130000_weekly_plans_vnext_fields` (it collided with the pilot's `20261023120000`).
- Home: one Pro message at a time — the legacy `PromoBanner` is hidden while a pilot surface shows. The vNext
  first-use card ("Scan bank screenshot") sees the grant through the normal Pro checks, so it offers a scan during
  the 14 days.
- Scanner options `alreadyCountedIds` (vNext history rows) and `accessAdmissionId` (pilot) compose: both apply.
- Strings: "Back to my plan" is owned by onboarding vNext's module; the pilot reuses it.


## D18 — vNext is the default onboarding on this branch (25 Oct 2026)

- **Chosen.** `featureFlags.onboardingVNext` defaults to true and is read from `STASH_ONBOARDING_VNEXT` in
  `app.config.js` (`!== '0'`), so `STASH_ONBOARDING_VNEXT=0` restores swipe for fresh starts at build time. Swipe and
  Questions stay in the code for one release; resumed drafts keep their recorded flow; the `__DEV__` Dev-flow picker
  stays. A test pins the default.
- **Why.** The owner asked for the new onboarding to be the working journey end to end. A first launch always runs the
  binary's own bundle (`fallbackToCacheTimeout` 0), so vNext reaches true fresh installs through the 2.3.5 binary.
- **Android.** `PlanOnboardingFlow` handles the hardware Back with the same step-back as the header.

## D19 — Welcome shows a labelled example number (25 Oct 2026)

- **Chosen.** A small "An example" card with `£33.28 a day, until your next payday` replaces the unlabelled forming
  bar from the approved canvas. Under the button: "No bank connection needed." and, only when the server says the
  pilot is open, "New accounts: {days} days of Pro free, no card."
- **Why.** On device the bar read as a loading indicator and the promise "Know what you can spend" was never shown as
  a number; every competitor's first frame shows an outcome (UK onboarding teardown, 25 Oct). This deviates from the
  approved canvas: owner to confirm.

## D20 — The start notice asks for notification permission (25 Oct 2026)

- **Chosen.** The notice shows a dated three-step timeline (today / end − 3 days: reminder and price / end: Pro ends,
  nothing charged, records stay). "Let's go" asks the OS for notification permission when it is undetermined, then
  schedules the reminders. The reminder line reads the permission first: granted "We'll remind you on {date}.",
  undetermined "Tap Let's go to get a reminder on {date}.", denied "We'll show a reminder on Home on {date}.".
  Swipe-down runs the same scheduling without a prompt.
- **Reminders.** end − 3 d "Your free Stash Pro ends {weekday}", end − 24 h "Free Stash Pro ends {weekday} at
  {time}", end "Your free Stash Pro has ended" — no amounts on the lock screen; quiet hours 21:00–09:00 local move
  the end − 3 d note LATER to the next 09:00 (earlier would open /access before the price shows at end − 72 h), the
  end − 24 h note EARLIER to 19:00 the evening before, and the end note LATER to 09:00. A moved-earlier note whose new
  time has passed while its own time is still ahead falls forward to a minute from now (or the next 09:00) instead of
  being dropped. The day-7 "first week" note stays generic: a daily number is money (nothing names money on the lock
  screen), is not known where reminders are scheduled, and would be a week old when read.
- **Why.** Without permission the pilot's only reminder was the Home banner; vNext had removed the sign-up reminder
  step (gap audit O-G03). Competitors promise the reminder at the start (trial mechanics research).

## D21 — The pre-sign-up promise uses the device region (25 Oct 2026)

- **Chosen.** Before sign-up RevenueCat is not configured, so the Save and Welcome promise lines ask
  `access_offer_open` with a region hint from `expo-localization` (GB → GBR/GBP). The copy says "New accounts…",
  never "you". The grant itself is still decided per account at Home from the store currency and the server rules.
- **Why.** The store-currency hint could never resolve before sign-up, so the promise line never showed on a real
  fresh install (gap audit O-G02 / P-G03).

## D22 — The recap opens with the price, 72 h before the end (25 Oct 2026)

- `ACCESS_RECAP_LEAD_MS` 24 h → 72 h, so the person's own results sit next to the first price they see. The banner
  adds one personal line from the recap facts ("You've logged 23 expenses and set up 4 bills.", "Your plan is set
  up." when nothing is countable, nothing until the facts load). Both prices at equal weight wherever a price shows.

## D23 — Codes take precedence on the Save screen (25 Oct 2026)

- Typing a code hides the 14-day line (a creator or referral Pro window already excludes the account from the pilot
  server-side). The referral trial modal is held while a pilot phase is pending, active or ending soon, and released
  once the free Pro has expired.

## D24 — Home during the first days (25 Oct 2026)

- The first-use card is held while the automatic start is armed, pending or failed (the start card is then the one
  primary action) and appears once the grant is active or for accounts outside the pilot. It sits directly under the
  daily number so its action is visible on an iPhone SE. When the first expense moves the number only the ring
  pulses (`numberPulseStyle` on the hero); the card is not inside the pulsing view.
- Every card mode has its own way to add spending (scan / "Enter an expense instead" / "Add an expense"), and the
  floating "Add expense" hides whenever the card shows, so Home always has exactly one way in and nothing overlaps.
- After the first scan or expense the card shows the daily number before and after ("£170.00 → £165.00 a day"),
  taken from the figure Home showed that day.

## D25 — A default evening check-in and one source question (25 Oct 2026)

- **Check-in.** When notification permission is granted from the start notice, Stash also sets the daily logging
  reminder at 20:30 (unless one exists). The notice says so before the tap ("…and a daily check-in at 8:30 pm"); the
  first-use card then shows "Daily check-in at 8:30 pm · Change" instead of asking. Analytics records it as a
  default, not a user choice: `logging_reminder_set` carries `source: 'access_notice_default'` (not `settings`), and
  the reminder is stored with that source until the person changes the time. **Why:** without a bank feed, non-loggers had no reason to reopen the app between day 1
  and the day-11 price (final review: return triggers 4.5/10).
- **Source.** After the first saved expense the done card asks once "How did you hear about Stash?" (chips + Skip),
  recorded as `acquisition_source_answered` and per account on the device; the older dark-launched feedback prompt
  (`account.discovery`) treats its discovery question as already asked when this one was answered or skipped. **Why:** 0 of 441 events carried a source (10 Oct audit).
- **Not built (owner options):** a thin free lane or a one-time extension after expiry, yearly at the price moment,
  service emails for the end reminders, a money-outcome line at the price moment, an in-context lock sheet
  (`docs/verification/stash-journey-2026-10-25/FINAL-REVIEW.md`).

## D26 — A free weekly allowance of manual expenses after the free Pro ends (owner request, 25 Oct 2026)

- **Chosen.** After the grant ends, an expired member may still add `expired_allowance_per_week` (default 5) manual
  expenses per Monday-to-Monday week in Europe/London. Only `transactions` rows with `type = 'expense'`,
  `source = 'manual'` and a negative `amount` (as the app stores expenses) count; income, transfers, imports, scans,
  split bills, new plans / bills / goals / budgets and Atlas / Solon stay Pro. Editing and deleting stay free (D3).
  Spec: `ALLOWANCE-SPEC-2026-10-25.md`.
- **Switch.** `access_pilot_config.expired_allowance_enabled` (default **false**): off is the strict D2/D3 behaviour,
  unchanged. The client only promises the allowance when the server says it is on.
- **Why.** The final review scored expiry 4/10, the harshest wall in the UK market; without a bank feed a full lock
  ends the habit and any later conversion. A thin manual lane keeps the person's number alive while scans, AI and
  planning remain the reasons to pay (research: freemium keeps converting late).
- **Counting.** A ledger (`access_allowance_uses`), not a count of rows; an advisory lock makes the last slot
  single-use under concurrency. Deleting within 10 minutes of saving (Undo, or the app rolling back a failed save)
  gives the slot back; a later delete does not, so stored free rows can never exceed the weekly number. A free
  expense cannot be edited into income, an import or a positive amount while the account is locked.
- **Offline.** Expenses waiting in the offline queue count against the week, so a restart offline cannot promise
  more than the server will take. The scheduled "has ended" notification never mentions the allowance (the switch
  can change after it is scheduled); only live screens that read the server promise it.
- **Entry points.** Every place a person types a plain expense without AI uses the same allowance; voice, receipt
  and screenshot scans stay Pro.

## D27 — Existing accounts get the same 14 days and the same lock (owner decision, 27 Oct 2026)

- **Question.** The pilot (D2, D15) is for new accounts only: anyone created before `eligible_after` is `not_new`, and
  an account that never joined can never be locked. Should current free users get the 14-day clock too, and what
  happens on day 15?
- **Chosen (owner).** Yes: current free users get 14 days of full Pro, started automatically at their first Home visit in
  an updated build, then the **same lock as a new account** (new records need Pro; viewing, editing, deleting, export,
  billing and deletion stay free, D3). The owner emails them; the app shows one notice. Option "back to today's free
  tier at day 15" was offered and not chosen.
- **Mechanics.** One new off-by-default switch, `access_pilot_config.include_existing_accounts`
  (migration `20261028120000_access_existing_accounts.sql`). With it on, an account older than `eligible_after` is
  eligible by the same rules as a new one; it joins at its first offer view (so nobody is enrolled by the switch
  alone, and nobody is locked who has not seen the notice), is recorded as existing, and is never put in the price
  experiment. `access_state` carries `existing_account` so the start notice can say "You've been using Stash free" and
  state the lock on that screen.
- **Rejected.** Moving `eligible_after` back to the epoch (it would make every account "new", lose the new/existing
  split in the readout and the notice wording, and pull existing accounts into the price experiment); locking
  accounts that have never opened the app (they were never shown the promise: A08); a server-sent countdown for
  accounts that never open the app (nothing in the pilot sends anything server-side).
- **Why.** Conversion target [Q4 goal]: the 262 current free accounts are the only users who can convert this
  quarter without new installs; the 14 days show them Pro, the lock is the same rule new accounts meet.
- **Risks the owner accepted.** The lock takes away what they had free (Terms section 4 says Stash "offers a free tier":
  legal review R15); about a quarter of the emails are Apple relay addresses; only 4 accounts opened the app in the
  last 14 days, so the email does the work.
- **Verification.** DB suite E01 to E09 (61 checks in all), `__tests__/accessExistingAccount.test.tsx`.
  See `EXISTING-ACCOUNTS.md`.
