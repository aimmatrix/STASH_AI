# Plan: make logging spending easy, and make it a habit

3 November 2026; strengthened 4 November 2026. **Plan only: no implementation, builds, migrations, messages or releases are authorised by this document.**

The original direction is preserved below. The **4 November implementation brief** adds the proposed product rules, build order and acceptance criteria and takes precedence where it refines the original phases. Recommendations remain proposals; liking the plan is not approval of every product decision.

**Current reading order:** start with this summary, then sections 2–5 for behaviour, 10 for decisions, and 11–12 for the Reddit feedback and cross-plan review. The earlier phases are the proposal's history, not an instruction to build every listed feature together.

- **Approved product rule:** an explicit no-spend declaration removes that date's assumed spending; it never changes the bank/wallet balance or creates a transaction. Implementation remains paused.
- **First-release proposal:** one reliable catch-up flow, durable check-ins, correct money treatment, useful freshness information and one chosen reminder schedule. Reuse existing capture/reconciliation paths.
- **New gaps to close:** screenshot app-switching and correction friction, historical purchases already included in a balance, exact-date no-spend effects, and conflicting bot inactivity rules. Section 12 defines the proposed handling and evidence required.
- **Later, if useful:** bot projects, extra reminders, widgets, Apple Pay automation and more elaborate progress. These must not delay a trustworthy basic catch-up.

## Where we are

**The numbers** (from `docs/audits/user-behaviour-2026-11-02/REPORT.md`):

- 25 of 268 people have ever saved a real expense.
- Nobody saved an expense on purpose in the 7 days before 2 Nov.
- 18 of 61 attempts to log were abandoned, 13 of them on the form.
- The 3 people who keep coming back all use a bulk method (statement import or screenshot scan), and all have a bank account recorded. The audit says connections were manual and bank-feed rows were zero; this is not evidence of live bank-sync retention.
- Retention is D1 32%, D7 7%, D14 2.5%.
- 84% of 30-day actives run a build that can't receive the newest OTAs.
- The audit found no Android remote-push tokens and missing FCM configuration. This does **not** establish that local scheduled reminders never work; test local reminders and remote push separately.

**What's already built** (on origin/main @810cd4a3):

- Quick Expense: amount first, saves with just an amount, recent-merchant chips, automatic category, draft kept (PR #206), "Saved" toast with Undo.
- Siri: "Hey Siri, Stash it", the spoken-expense App Intents, dictation and shake-to-log.
- Screenshot scan and statement import, plus a scan-first card on an empty Home.
- A logging streak chip. It is stored on the device only, so it resets on reinstall.
- A daily reminder at 20:30 by default. It skips days the person has already checked in. It asks "what's in your account now?" (a balance check-in), not "what did you spend?".
- The Stash Bot Home Screen widget. It is small or medium only and opens a link. It has no button and no Lock Screen version.

**What this tells us:**

1. **We already have logging tools; the routine needs testing.** The three retained people in this audit catch up in bulk. That is a useful hypothesis for Stash, not proof that daily entry fails for everyone or that bulk logging caused retention.
2. **The cue doesn't reach most people.** Most are on old builds, Android gets no push, and the reminder asks about a balance, not spending.
3. **A day with no spending can't be logged.** Someone who honestly spent nothing loses their streak, so the streak punishes the right behaviour.
4. **The reward after saving is thin.** "Saved" doesn't show what changed for the person.

## The idea: one 30-second catch-up a day, not a log per purchase

Each part of the habit loop maps to one thing in the app:

| Habit part | What the person gets |
|---|---|
| **Cue** | One reminder at the time they picked, plus a Lock Screen button. Later, their own card payments arrive by themselves. |
| **Routine** | One sheet: *"Anything to add from today?"* It offers **Scan a screenshot** (the main button), **Type a spend**, and **Nothing today** when appropriate. Thirty seconds is a target to test, not a promise for every scan. Weekly catch-up uses the same entry point. |
| **Reward** | Confirm what was saved, show the existing money calculation when it is available and current, and acknowledge the check-in. A no-spend check-in is never rewarded with extra money; it only removes the app's guess that you spent that day (section 11). |

Once bank linking lands (that's where the budget is going, per the 2 Nov decision), the same sheet becomes *"3 new payments, tap to sort"*. The routine stays the same and the data gets better. Building the catch-up sheet now is the foundation bank linking will need anyway.

## Phase 0: measure first (2–3 days, no release)

- **Define separate check-in days and spending coverage:** use the explicit rules in the implementation brief. User-confirmed statement imports count as a catch-up on the day performed; a balance update is tracked separately, not treated as itemised spending.
- **Find out where the 13 people left the form.** Use the `expenseJourney` events (which step, which field) before redesigning anything.
- **Specify one PostHog funnel:** reminder opened → catch-up shown → capture/review → durable result. Record scheduled and provider-accepted notifications separately; neither proves delivery to a phone. Exclude internal accounts. New instrumentation requires implementation later; Phase 0 can only analyse events that already exist.

## Phase 1: initial candidate scope (split into slices below)

The sheet and copy may be OTA-compatible; server persistence needs a separate migration and Solon needs a separate function deployment. Verify actual shipped runtime, channel and applied update before release. The 2.3.5/second-launch observations describe the dated audit, not a permanent compatibility rule. Estimate after dependency review.

1. **The catch-up sheet.** It opens from the reminder tap and from one Home row ("Catch up today"). It has one primary button, **Scan a screenshot**, and two quiet text links, *Type a spend* and *Nothing today*. It reuses QuickExpenseModal and the scanner, so it adds no new form.
2. **"Nothing today" counts as checking in.** Record an explicit no-spend declaration and cancel that day's catch-up reminder after a durable save. Do not insert a zero-value transaction, adjust a balance, or increase safe-to-spend as a reward.
3. **Forgiving progress.** Prefer a weekly count of check-ins and a welcoming return after gaps. The original "one rest day per week" streak is deferred until its rules and value are demonstrated. Store dated check-in facts on the server, not only a counter. *The server table needs a migration, applied by name. Never use `db push`.*
4. **The reward shows a reliable result.** Confirm what was saved, retain Undo, and show the existing money summary only when refreshed and trustworthy. Do not invent tomorrow's allowance or treat a correction as money earned.
5. **Reminder copy matches the habit.** Proposed daily copy: "Anything to add from today?" Weekly copy names the week. Omit the 30-second promise until measured. Bump `data.v` and migrate routing/suppression together. *Changing the existing reminder's purpose remains a product decision; the balance check-in was a deliberate 27 Sep choice.*
6. **A weekly catch-up option.** Use the person's selected cadence and day, not a daily-activity threshold that misclassifies successful bulk loggers. It replaces a competing habit reminder; it is not an extra win-back campaign. Defer until shared suppression works.
7. **Solon thin-data mode** (audit item 6). With fewer than 5 expenses, Solon's first suggestion is "scan one screenshot" or "log yesterday". *This needs a gemini-proxy deploy, gated by evals.*

## Phase 2: native candidates (original target 2.3.6; version to be rechecked)

FCM configuration, App Intents and widget targets need native release review. Notification categories may use already-shipped APIs; verify the installed SDK/runtime before classifying them. Do not hold the Android reliability fix for unproven Apple Pay or widget extras.

1. **Optional Apple Pay capture, subject to a feasibility gate.** Potentially useful before bank linking, but not yet proven to be the biggest lever.
   - Add an App Intent, "Log Card Payment", that takes amount and merchant.
   - Validate the Wallet transaction trigger, input fields and execution on supported physical devices/cards before promising automatic logging. Do not assume every payment type or Apple Watch purchase reaches an iPhone automation.
   - A guided setup sheet would walk people through it. It would be like the existing SiriShortcutSetupSheet, but for one automation.
2. **Notification buttons.** Consider **Nothing today** and **Add a spend** after account/date validation and durable background handling are proven. Otherwise open the sheet; never claim completion for a lost background action.
3. **Lock Screen widget and an iOS 18 Control Centre button.** Both open the catch-up sheet. Add the accessory widget families to `targets/widget`.
4. **Android remote push (FCM).** Configure the Firebase client file, `googleServicesFile` and the FCM v1 sending credential; validate registration, delivery and tap routing on a release device. Keep service-account private keys out of source control. Validate local reminders separately.

## Phase 3: bank linking

New payments show up in the same catch-up sheet as "sort these". The habit then becomes confirming payments, not typing them. Phases 1 and 2 build exactly what this needs.

## Original target hypotheses (revised measurement below)

These are retained from the original proposal for context, not release gates. Weekly actives are in single digits. The 4 November brief replaces daily attendance as the primary success measure so weekly bulk loggers are not classified as failures.

- **First week:** at least 30% of new accounts have logged days on 2 or more separate days. (Original baseline estimate: about 5%; not revalidated.)
- **Weekly actives:** at least 40% have 3 or more logged days a week.
- **The catch-up funnel:** at least 50% of reminders opened lead to a save.

Getting new people in is still the bottleneck, and this plan multiplies retention rather than bringing people in. It works with the organic-growth workstreams, not instead of them.

## Decisions for the owner

1. **The reminder question and cadence.** Proposed: spending catch-up, with a secondary balance-update row and daily/weekly/off preferences. Preserve existing chosen times and disabled settings; explicitly explain a change of reminder purpose.
2. **No-spend days.** Should "Nothing today" count towards the streak? My recommendation is yes.
3. **Native scope.** Proposed: prioritise Android FCM; admit Apple Pay capture only after the device feasibility gate. Do not promise a store version before checking the release plan.

## Rules that apply

- Follow `docs/design/PRINCIPLES.md`: one primary action, and nothing that only explains itself.
- Follow `docs/design/interaction-principles.md`: scanning leads, manual entry stays available offline, and the eligible user's Pro CTA remains visible near the dashboard top.
- Protect existing layouts: Home changes are additive.
- Every new string goes into the translation system, including RTL.
- Follow `docs/deploy/ota-safety.md` for every OTA.
- Preparing a release doesn't authorise publishing it.

## 4 November implementation brief

### 1. Keep the habit useful and flexible

**Product promise:** "Keep your spending up to date with a quick catch-up, then see where you stand." The daily sheet remains the core interaction, but daily attendance is not the product outcome.

The [engagement and retention plan](engagement-retention-plan-2026-11-03.md) proposes weekly bulk input and daily passive value. Resolve this before implementation: reuse one catch-up flow and one reminder policy across both plans. Do not build two reminder systems or two competing streaks. This brief proposes daily or weekly input by preference, with money information available whenever the person wants it. It does not approve the other plan's daily value pushes or "weeks under budget" reward. Spending more than planned should not erase credit for keeping honest records.

- **First session:** offer one real scan through the existing first-money-action surface; show a one-line hint about choosing a screenshot with dates, amounts and currency. Keep manual entry available. Do not require bank connection, notification permission, or a full week of history before a first useful save.
- **After the first success:** show a quiet "Set a reminder" option. Inside it, offer daily, weekly or off, with a visible day/time. A routine anchor such as "after checking your bank app" is optional wording, not another required form field. Skip this prompt if another first-session prompt already owns attention.
- **Returning:** open at the unfinished draft or useful next action. A completed check-in becomes a quiet status with "Add more" available; do not repeatedly reopen the sheet on Home.
- **After a gap:** "Start with today, or scan recent spending." No backlog wall, lost-reward threat, mandatory catch-up, or sad/punishing bot reaction. A short neutral acknowledgement is enough; respect reduced motion.
- **Weekly users:** a single reviewed import is a successful weekly routine. Do not demand six extra "Nothing today" taps to keep progress.

The proposed first seven-day experience is one first win, one optional reminder setup, a repeat catch-up at the chosen cadence, then a short existing weekly review. Avoid a new seven-day tutorial or a sequence of unsolicited messages.

### 2. Define completion before designing rewards

Use these as separate concepts in code, analytics and copy:

| Concept | Proposed definition |
|---|---|
| Check-in day | A local calendar day with a deliberate durable expense save, user-reviewed scan/import, explicit reviewed-and-up-to-date confirmation, or valid no-spend declaration. At most one day of credit, regardless of row count. |
| Balance check | A separate balance observation. It can refresh the existing balance workflow but cannot prove all spending was recorded or that spending was zero. |
| Spending coverage | The dates/accounts represented by recorded transactions or explicit scoped declarations. One screenshot does not prove every transaction/account for the week is covered. |
| Automatic capture | Background bank/Apple Pay/subscription data. It can improve records but earns no human check-in credit until deliberately reviewed. |
| Weekly habit | At least one completed catch-up in the selected week, measured separately from daily check-in count. |

**Example:** importing ten expenses from last week on Sunday earns one Sunday check-in, preserves the ten original transaction dates, and does not manufacture seven days of attendance. Adjustments, transfers between the person's own accounts and goal moves are not spending logs. A duplicate-only review can count as an explicit "Already up to date" check-in, but not as a new expense save.

**No-spend rules:**

- "Nothing today" means no spending for the displayed date across the accounts/cash the person tracks in Stash, not "nothing left to enter". Keep that scope readable beside the action.
- With known spending on that date, show "All spending added" instead; do not offer a contradictory zero-spend claim. That requires an explicit user confirmation and makes no completeness claim about unconnected accounts.
- Opening the sheet, cancelling the picker, a scan finding no rows, and a failed write are not completions. A partial save reports what succeeded and preserves unresolved rows; do not show "All caught up".
- Later spending or a delayed bank item supersedes the no-spend status for that date. Keep the honest historical check-in credit; remove the misleading zero-spend claim and offer review. Never discard the incoming transaction to preserve a reward.
- Undo reverses the applicable transaction/declaration and any derived coverage. If no qualifying action remains that day, remove that day's credit; avoid punishment copy. Undo after sync must reach the server as well.
- Store no-spend facts separately from transactions. They never alter balances or configured budgets. The approved financial effect is removal of that date's unlogged-day assumption (sections 11–12), which can change the derived guide. Do not also use the declaration to retrain spending averages, cut category budgets or invent savings. Any further effect needs a separate explicit specification.

### 3. Screen contract and hierarchy

Reuse the existing Home next-step arbitration and expense/scanner components. Do not stack a new dominant card beside first-money-action, scan-first, plan setup and Pro banners. Proposed Home treatment: a neutral catch-up row; let the existing slot choose any first-use scan promotion. Keep the required Pro promotion/expiry CTA near the top and preserve compact shortcuts and user layouts. The catch-up modal owns its own primary action; the underlying Home is inaccessible while it is open.

| State | Visible information and primary action |
|---|---|
| Default / first use | Date, short task label, **Scan a screenshot**. Secondary: Type a spend, valid Nothing today, Update balance. Weekly import appears under a named "Import a statement" option. |
| Draft | **Resume review** with the unsaved item count; changing capture method must preserve or explicitly discard the draft. |
| Review | Show selected rows, dates, amounts, currencies, affected account and duplicate warnings before **Save N expenses**. Do not require categories/merchants to be perfect before a valid save. |
| Loading / saving | Progress and safe cancellation where possible. Prevent repeated submission; do not display success until a durable result exists. |
| Empty scan / error | Explain the specific outcome. Preserve captured data; **Choose another screenshot** or **Retry save**, whichever resolves the current problem. Manual entry remains available. |
| Offline | "Scanning needs internet." **Type a spend** becomes primary; preserve manual and no-spend actions locally with a clear sync status. |
| Scan allowance exhausted / access restricted | Explain actual limits/cost before commitment and show the allowed manual path. Preserve existing access rules; do not silently grant scanning or make subscription changes in this project. Record any global access lock as a separate blocker to the first-win promise. |
| Partial / queued save | Saved, queued and unresolved counts; **Review remaining** if needed. "Saved on this phone—will sync" for a durable local save, not "Synced". |
| Completed | Brief saved/up-to-date acknowledgement and existing trustworthy money summary. Undo and Add more are secondary. No forced reminder, rating or paywall step. |
| Expanded options | Keep chosen account/date visible when collapsed; keep drafts. Disclosures announce state and hide collapsed children from accessibility focus. |

Review this whole set with VoiceOver/TalkBack, keyboard, large text, RTL and reduced motion. Quiet text actions still need usable touch targets. A screenshot may contain several days: retain those dates; never relabel its rows as today merely because the sheet opened today.

For the reward, lead with a factual result such as "3 expenses saved". Show a financial consequence only from the existing successful calculation, with its actual period/currency; do not invent tomorrow's allowance. If calculation refresh fails, keep the save confirmed and say the summary is updating. A saved expense must survive a failed celebration, analytics event or summary refresh.

### 4. Persistence, offline behaviour and duplicates

**Proposed boundary:** transactions remain the money ledger; a small user-owned check-in fact store records deliberate activity. Derive progress from facts rather than keeping an independently incremented server streak.

- Candidate fact fields: authenticated owner, stable operation ID, kind, captured timestamp, local day, IANA time zone, relevant scope, linked save operation and superseded/undone state. Final schema is a design task after inspecting current migrations; analytics gets only approved enums, counts and durations.
- Enforce ownership on the server with RLS and authenticated writes. Use unique operation IDs and idempotent writes across retries, notification actions and multiple devices. Do not trust a user ID supplied in a deep link.
- Preserve the event's captured local day/time zone through offline replay. A review performed today of yesterday's expenses earns today's activity credit. A late notification opens with its date visible and must not silently mark a different day. Recalculate future reminder slots after travel/DST; do not rewrite historical check-in days.
- For weekly progress, propose Monday–Sunday in the captured local calendar; reminder day is independent. Specify week-boundary and travel examples before implementation. Defer rest-day tokens/freezes rather than inventing hidden rules.
- Reuse `lib/offlineQueue.ts`, `lib/txnIdempotency.ts` and existing balance-settlement semantics for expenses. Add a separately typed durable path for check-in facts; never encode a no-spend tap as a fake expense. Show provisional local credit until server sync, and recover it after restart.
- A committed transaction remains saved if its check-in write fails. Reconcile the fact using the same operation ID; never resubmit the expense just to repair progress. Queued actions are owned by the original account and must never replay under another login.
- Concurrent no-spend and expense writes resolve in favour of actual spending for financial status. Concurrent same-day check-ins earn one day. Reinstall restores synced facts; unsynced phone-only work cannot be promised to survive uninstall.
- Keep existing streak history visible during migration; import only evidence attributable to the signed-in user. A legacy `{count, lastDate}` cannot reconstruct a verified daily history. Do not fabricate those dates or silently zero the old display.
- Distinguish retry deduplication from matching the same purchase across scan/manual/Apple Pay/bank sources. Stable source IDs deduplicate exact retries. Similar merchant/date/amount is a possible match to review, not proof: two identical coffees can be two purchases.
- Bank pending→posted transitions, refunds, transfers and manual-to-bank matches require explicit reconciliation rules before bank linking reuses this flow. Link the existing purchase when appropriate; do not deduct its amount from the wallet twice. Preserve edits and source provenance.

### 5. One reminder policy

The current `origin/main` reminder is a rolling local schedule tied to **balance check-in** cancellation. Changing the text alone is insufficient: routing, completion detection, suppression and old scheduled notifications must migrate together.

- Keep selected time, permission state and explicit opt-outs. Do not silently restart disabled reminders. Make the changed spending purpose visible to existing reminder users, with an easy off choice.
- First release: one selected habit schedule (daily or weekly or off), no additional Sunday rescue push, no separate streak-loss nudge. Suppress the relevant habit slot after a durable qualifying check-in; a balance check remains separate. Undo before the slot should re-evaluate eligibility, without a catch-up burst after its time has passed.
- Before later value/Sunday/lifecycle sends, coordinate existing senders. Proposed engagement budget: at most one engagement notification per local day and five per week across devices/channels; this does not invent restrictions on essential account/service alerts. If cross-device local/remote arbitration cannot guarantee that budget, ship one mechanism and keep additional senders off for the cohort.
- Quiet hours, chosen days, permission denial, expired tokens and logout must have explicit handling. Stop old user's schedules on logout. After seven days without a qualifying response, propose pausing extra re-engagement attempts; do not silently change a deliberately chosen recurring reminder.
- Do not schedule a supposedly live money amount two weeks in advance. Value notifications need a freshness rule and reliable recomputation; otherwise use a generic catch-up cue. Hide money on the lock screen by default unless the user opts in.
- Measure scheduling, provider acceptance and notification response as distinct observations. A push receipt is not proof a phone displayed the notification. Local scheduling and FCM remote delivery are separate paths. [Expo delivery semantics](https://docs.expo.dev/push-notifications/sending-notifications/), [Expo notification APIs](https://docs.expo.dev/versions/latest/sdk/notifications/).

### 6. Smallest useful build and dependency order

These are future implementation slices, not work started by this review. The earlier one-week estimate is provisional; estimate after schema, access, device and rollout dependencies are known.

1. **Evidence and contracts:** verify intended base and live schema; agree check-in/no-spend rules, resolve the competing reminder plans, map current access/scan allowances and catalogue existing analytics. Read-only investigation is possible without a release; missing event collection is a later code change.
2. **Durable foundation:** additive check-in schema, ownership, idempotency, undo and offline reconciliation. Validate old-client compatibility before a client depends on it. Apply migrations explicitly by name in the eventual authorised release workflow.
3. **One complete journey:** Home/reminder entry → existing scan or manual flow → honest saved result; no-spend and weekly progress use the foundation. Include draft recovery, relevant analytics and the freshness line from section 11 here. No new expense form or separate calculation engine.
4. **Reminders and pilot:** migrate existing schedules/routing, implement the chosen cadence and suppression, then enable a small compatible cohort. A feature flag failure falls back to existing logging; it must never prevent expense entry.
5. **Only after observing use:** weekly catch-up refinement, the "anything else due?" question from section 11, Solon thin-data work and extra access points. Solon is an independently evaluated/deployed project, not a prerequisite for the sheet.
6. **Native reliability and optional automation:** Android FCM can proceed as its own later release scope. Apple Pay, notification actions and widgets are separate candidates with separate device evidence; do not bundle them into a single blocking dependency.

Suggested code inspection map, checked against cached `origin/main` `810cd4a3`: `lib/homeNextStep.ts`, `lib/scanFirstHome.ts`, `components/ExpenseEntry.tsx`, `lib/expenseJourney.ts`, `lib/loggingStreak.ts`, `lib/loggingReminder.ts`, `lib/notificationTap.ts`, `lib/offlineQueue.ts`, `plugins/siri/StashAppIntents.swift`. The shared checkout is on `feat/monthly-paid-intro-399` at `2b637bda` with unrelated edits; it is not an implementation base. Future code work must verify a current base and use an isolated checkout. No remote fetch or live-user data re-query was performed for this revision.

### 7. Apple Pay and Android feasibility gates

Apple documents a Wallet transaction trigger, but that does not prove Stash can reliably save every purchase in the background. The inspected Stash spoken-expense intent has `openAppWhenRun = true`, requires authentication, and opens a JS route through an App Group mailbox. Adding two parameters alone does not make it silent background logging. [Apple transaction-trigger guide](https://support.apple.com/en-az/guide/shortcuts/apd65c67538a/ios).

Before committing it to a release, validate amount/merchant availability, currency and decimal formats, selected account, locked/unlocked state, app terminated, offline operation, expired sign-in, action timeout, duplicate delivery and supported iPhone/Watch/payment combinations on physical devices. Missing currency/account or ambiguous fields become a review item, never a guessed debit. Record supported combinations and setup completion/drop-off. If background capture is unreliable, offer a prefilled review through the existing sheet and describe that honestly. No universal "Apple Pay logs itself" marketing until evidence supports the narrower shipped behaviour.

For Android, the completion gate is a release-signed physical device that registers a token, receives a test notification, routes a cold-start tap once to the right account, and stops receiving that account's reminders after logout. Test local scheduling and permission-denied behaviour independently. Firebase client configuration and the FCM v1 service-account sending credential are different requirements; the latter is secret. [Expo FCM setup](https://docs.expo.dev/push-notifications/fcm-credentials/).

### 8. Measure useful returns, not manufactured streaks

The original 30%/40%/50% figures above are **candidate targets**, not validated benchmarks. Their old "logged day" denominator is superseded by the definitions here. Recalculate baselines before comparison; the quoted ~5% must not be treated as a measured baseline for the new definition.

**Primary pilot outcome:** among real users who complete a first catch-up, how many return and complete another intentional catch-up on a different day within 14 days? The window accommodates weekly users. Report numerator, denominator and chosen cadence; require a full observation window and report immature cohorts separately. Also report all exposed eligible users so excluding first-save failures cannot flatter the result.

Supporting measures: first-session durable completion, opened→completed funnel by method, elapsed time including screenshot selection/app switching, unresolved/partial saves, weekly bulk-review use and repeated visits to the existing money summary. Measure financial freshness separately from check-in attendance. Automatic imports alone do not count as engagement, and app opens alone do not prove value.

Extend the existing expense journey rather than emitting a second competing save funnel. Candidate habit events cover catch-up shown, method selected, completion kind, local queued/server synced status, undo and reminder response. Correlate with stable journey/operation IDs; count retries only once. Preserve the existing analytics policy: no amounts, merchant names, screenshots, bank details, free text or transaction dates in analytics; use approved bands and enums. Analytics failure must never block saving.

**Pilot sequence and decision rules:**

- Once implementation is separately authorised, observe about five consenting people using the flow, including a weekly logger and someone who previously abandoned it. Ask them to scan, correct a row, confirm a no-spend day and recover from an offline save without coaching. Do not recruit or send messages as part of this planning task.
- In the same session, ask each person what the weekly figure means **before** they open its breakdown, then compare their answer with the real calculation. Add a one-line calculation only if people get it wrong.
- Target at least four of five completing their chosen path without help; treat this as a usability gate, not evidence of retention. Measure the 30-second ambition by path and include preparation time. Do not advertise it until observed.
- Use a sequential pilot with current low traffic; avoid a tiny underpowered A/B test. Observe for two full weeks after exposure, then extend if few people have completed their follow-up window. Report individual failure patterns with anonymised evidence, not uplift claims from a handful of users.
- Immediately pause the new flow for any reproducible lost expense, double balance movement, cross-account write or false financial success. Preserve records/drafts and fall back to existing logging. Fix these before expansion.
- If scanning/access friction dominates, repair the capture path before adding prompts or rewards. If reminders cause opt-outs or complaints, reduce/pause them. If repeats remain weak after usability passes, revisit cadence and perceived value before building more widgets or streak mechanics.

### 9. Acceptance criteria and rollout evidence

Future implementation is complete only with recorded evidence for these cases:

- **Daily/weekly/no-spend:** manual save, screenshot batch, statement import, duplicate-only review and honest no-spend each produce the defined credit; balance-only and automatic activity stay distinct. A no-spend tap changes no balance and creates no transaction; its only effect on the figure is removing the unlogged-day assumption for that date.
- **Failure/retry:** crash after local persistence, lost server acknowledgement, double tap, partial batch, failed summary refresh and failed progress write lose no valid data and move balances at most once. Undo works before and after sync.
- **Identity/time:** two devices, logout/login to a different account, reinstall with synced history, midnight, late notification, DST and travel preserve ownership and correct dates. Incoming spending supersedes no-spend status.
- **Reminders:** chosen times/off state survive migration; old payloads route safely; cold-start responses handle once; completion suppresses the correct slot. Declined permission does not block logging.
- **Bills and freshness:** a bill paid early, on time or late, by scan or by hand, is never both counted as spending and still reserved. After "Nothing today", the guide no longer asks the person to log that day. The freshness line shows balance and spending dates separately and never implies records are complete.
- **UX/access:** default, empty, loading, error, offline, restricted-scan and expanded states meet the screen contract; large text/assistive technology/RTL work; Pro hierarchy and existing manual access remain intact.
- **Compatibility:** additive server changes tolerate old clients; disabled flags preserve existing flows; native-dependent features remain hidden on unsupported runtimes. Explicitly test legacy streak display rather than assuming a migration preserves it.

Use focused unit/integration tests for the data and reminder invariants, plus physical-device verification for actual notifications, automation and offline recovery. For eventual OTA candidates follow `docs/deploy/ota-safety.md`: `npm run test:release`, runtime compatibility review, `npm run ota:prepare`, compatible release-device evidence and only the authorised `npm run ota:publish` path. Do not run these release operations for a documentation review.

Record candidate commit, backend migration/function version, runtime/update IDs, enabled cohort, observed outcomes and fallback owner. If the pilot is paused, disable new entry points/senders without deleting check-ins or queued expenses. No automated promotion to all users; explicit release authorisation is still required.

### 10. Decisions to settle when implementation is requested

Proposed defaults are ready for review; no answer is needed to complete this planning update:

1. One catch-up flow with daily/weekly/off reminders, preserving existing preferences; reconcile this with the separate retention plan before changing live copy.
2. Honest no-spend and reviewed bulk imports earn check-in credit; no-spend never moves a balance, and only removes the unlogged-day assumption for that date. Prefer weekly participation feedback; defer streak freezes and spending-based rewards.
3. Keep the first release to persistence, catch-up, factual feedback and reminder migration. Separate Solon, widget and Apple Pay work; prioritise the Android delivery defect independently.
4. Verify scan entitlement and global access behaviour before promising a first-session success. Any change to free allowances, pricing or access policy requires its own product decision.
5. **Decided by the owner, 4 November:** a declared no-spend day stops the app assuming spending on that day. It is a tested correction, not a reward (section 11). This updates the 29 September unlogged-day rule. Not built yet.
6. **Cross-plan decision identified in the second review:** whether a valid no-spend/review check-in also satisfies bot care, and how weekly users fit its inactivity deadline. Section 12 proposes consistent treatment but does not change the owner's previously approved bot lifecycle, spare or entitlement rules. Resolve this before including the bot in the catch-up pilot.

### 11. What the Reddit replies add

**Sources:** [feedback notes](../reddit-feedback-2026-11-04.md) and [action plan](../reddit-feedback-action-plan-2026-11-04.md), covering six replies reviewed on 3–4 November, plus one October comment.

**How far to trust this:** these are a handful of replies, kept as paraphrased notes, mostly from side-project communities rather than UK students or people known to use Stash. The October comment came from a vendor pitching a posting service. Nobody in the notes talks about the effort of logging, so they don't validate the catch-up. Their shared theme is trust in the number, which gives the catch-up a better reason to exist: **keeping your records up to date is what makes the figure believable.** Treat each idea as something to test.

| Reddit idea | What it changes in this plan | When |
|---|---|---|
| Show when the inputs were last updated, and nudge after several days | Add one quiet freshness line by the guide when an input needs attention. Distinguish balance observation, transaction dates and review time; a recent upload alone does not establish freshness. Section 12D refines the copy and separates reminder cadence from financial certainty. Tapping opens the relevant catch-up/balance action. It stays in the app and sends no extra notification. | First journey (slice 3) |
| Ask whether anything else is due before the next pay | Add one optional question to the weekly catch-up: "Anything else due before payday?" It opens the existing bill entry. It stays off the daily sheet. The onboarding version stays in action plan section 3. | After observing use (slice 5) |
| Show a range instead of one precise amount | Research only. A range must come from named causes, such as days without records or unconfirmed bills. Spending coverage (section 2) could later supply those causes. No arbitrary range. | Not in the first release |
| Ask people to explain the figure before seeing the breakdown | Added to the pilot session (section 8). The October comment also suggested showing the arithmetic under the number. Check that against the existing runway breakdown before adding anything. | Pilot |
| Check that a bill paid early isn't reserved twice | **Release gate.** Catch-ups make this more likely because bank screenshots often include rent and bills. Run action plan section 2 first. Until it passes, a saved batch shows only what was saved, with no money consequence if any row may be a bill. | Before the pilot |
| Try an income-change scenario | Outside this plan. It stays in action plan section 5. | Separate |

**Two gaps found while checking these against the code** (`origin/main` `810cd4a3`):

1. **The guide would contradict "Nothing today".** `hasLoggedToday` only knows about logged spending, so after someone taps *Nothing today*, `components/RunwayWidget.tsx` still shows its unlogged-day status. That display must also read the check-in facts. This changes no money calculation and belongs in the first release.
2. **The money figure would too.** `lib/unloggedDays.ts` assumes spending on any day before the first logged day and in any quiet run of 3 or more days. Someone who honestly taps *Nothing today* three days running would still have assumed spending taken off their figure. Section 2's original rule of leaving calculations alone would have kept this in place.
   - **Decided (owner, 4 November):** a declared no-spend day counts as a known day, so no spending is assumed for it. This removes a guess and is not a reward, although the figure can rise as a result. Only an explicit declaration for that exact date qualifies, and real spending arriving later cancels it.
   - This updates the 29 September rule (decision 5 in section 10). The change must cover both `lib/runway.ts` and `lib/safeToSpend.ts` through the shared `lib/unloggedDays.ts`. Keep `budgetUnspentLines` and the unlogged-day tests green, and add cases for a declaration, its undo, and later spending cancelling it.

Posting the outstanding Reddit replies stays in the action plan. Answer the early-payment question only once the check has a verified result.

### 12. Second review: make the whole routine easier and the plans consistent

This review adds constraints to the existing slices rather than another feature phase. It covers the logging plan, Reddit notes/action plan, retention plan, and relevant parts of the [bot experience](../design/stash-bot-experience-plan-2026-11-03.md) and [animation plan](../design/stash-bot-animation-plan-2026-11-03.md). Other documents retain their own approved decisions; conflicts below are explicit follow-ups, not silent overrides.

**A. Make getting and correcting a screenshot part of the designed task.**

The flow starts before the photo picker. Someone may need to open their bank app, find the right transactions, take several screenshots and return. A fast scanner alone does not make that easy.

- Offer a small optional "How to get a screenshot" explanation with a synthetic example: show dates and amounts; hide unrelated personal details without hiding information needed to read the transactions. Do not add a mandatory tutorial or import demonstration data into real finances.
- Preserve selected account, date context, unsaved rows and journey identity when the person leaves for their bank app or the phone suspends Stash. Returning goes to that draft, not onboarding or a second reminder modal. Do not automatically open a bank app or inspect the photo library.
- Review a batch in one place. Put unresolved amount/date/currency/account questions first, with readable errors and an editable list of all included rows. Let people save valid rows and return to unresolved ones; never drop failed rows silently or make them repeat the whole scan.
- Editing a merchant/category should not re-upload the image or rerun extraction. Retain usable extraction results through save retries. Loading has a bounded failure/retry path rather than an indefinite spinner; determine the actual timeout from the existing scanner and observed timings.
- Prefer the last explicit account choice when still valid, display it before saving and reset it on account changes. Never silently learn an account or transaction type from one ambiguous scan.
- State verified image processing/retention behaviour at the point it matters, with fuller details available. Define draft and temporary-image cleanup on cancel, logout and account deletion. Do not claim scans stay on-device or are immediately deleted without verifying the actual pipeline.

**Acceptance:** a first-time tester can leave for their bank app, return, correct one row and save without losing work or redoing extraction. Test overlapping screenshots, a missing year, an unreadable date, permission refusal and a bank app that prevents screenshots. Existing statement/manual paths remain discoverable; do not suggest bypassing a bank's restrictions. Measure time and failure at preparation, extraction, review and save separately so effort is spent on the actual bottleneck.

**B. Distinguish old history from new spending before moving money.**

This is separate from duplicate detection. A transaction can be absent from Stash yet already included in the balance the person entered. Cached source has first-use balance-anchor handling in `app/scan-expenses.tsx`, with coverage in `__tests__/scanFirstUseAnchor.test.tsx`; the new catch-up entry must not bypass that protection. This review has not established that every returning-user route already handles it.

**Acceptance example:** the person enters a current balance of £200 after a £20 purchase, then scans that purchase. Save the missing history without changing £200 to £180. If the £20 purchase happened after the recorded £200 balance, the appropriate balance effect is £180. Same-day ordering may be unknown: use the existing reconciliation question, not an assumption from the calendar date alone. These examples concern the balance; the spending guide still uses its own reconciled inputs.

Apply this distinction to returning users, manual backdated entry, statement imports, multiple accounts and offline replay, not only first use. Check refunds, pending/posted items, transfers and credit-card repayments so money moving between tracked accounts is not classified as another purchase. Reuse existing semantics and open a scoped defect task if they fail; do not replace the ledger in the habit project. Combine this with the early-bill-payment release gate in section 11.

**C. Keep the approved no-spend correction confined to the declared date.**

`lib/unloggedDays.ts` currently uses a leading-gap rule and a three-day-run threshold. Simply inserting no-spend dates into `loggedDays` could split a quiet run and remove assumptions for other, undeclared days. That would exceed the approved exact-date correction.

Proposed contract: establish the baseline assumed days using the existing real-spending rules, then exempt valid explicit no-spend dates. A declaration does not become a fictitious transaction or a new first-spend anchor. Equivalent implementations are fine if they preserve these outcomes:

- After a real log on Monday, a Tuesday–Thursday quiet run would otherwise have all three days assumed. Declaring Wednesday exempts Wednesday only; Tuesday and Thursday retain their existing treatment.
- Declaring one date in a leading gap does not mark the other dates known. Declaring several dates exempts only those dates. Undo restores the baseline for the affected declaration.
- A declaration for today is "nothing spent so far", not knowledge of the remaining hours. Do not apply future-day credit or remove assumptions outside the calculation's existing date window. Later actual spending takes precedence and all affected summaries refresh.
- Historical no-spend editing, if offered, names one date explicitly; no blanket "fill all missed days with zero" or automatic retrospective streak repair. It earns activity credit on the day of the review, not on every historical date.
- Apply the same declaration set/version to the guide, runway, breakdown and like-for-like trend calculation. `lib/safeToSpendTrend.ts` uses forced unlogged dates: that path must not reintroduce a valid exemption or present the correction as newly earned savings.
- A durable offline declaration may affect the local estimate, clearly marked as waiting to sync; after reconciliation, actual spending on another device wins. Never report the server as current before it is. Rejected writes restore the appropriate assumption without losing the user's recovery path.

These fixtures belong before UI acceptance. They specify the approved date-limited effect; changing the run threshold or treatment of neighbouring unknown dates is outside this change.

**D. Use freshness that tells the truth after a catch-up.**

Three timestamps mean different things: when the balance was observed, which transaction dates were added, and when the person last reviewed spending. A new upload of last month's statement must not make today's spending look current. "Nothing today" updates review knowledge for today, not the balance timestamp.

Use one quiet, task-specific line, not three permanent badges: for example, "Balance checked Monday" when balance age is the issue, or "Last review covered Saturday" only when that scope was explicitly established. In the breakdown show the separate dates/accounts and unresolved gaps. Recent saving alone never supports "Everything up to date". When genuinely relevant, offer the existing balance check as the next repair action; do not force an extra balance form after every save.

Reminder cadence controls prompts, not financial certainty. A weekly routine does not make a six-day-old balance fresh, and a daily user uploading old history should not get a freshness reset. Select copy from actual input state; test whether users can explain what remains unknown after a partial scan or no-spend confirmation. Any future financial freshness threshold needs a separate basis rather than inheriting the reminder interval.

**E. Align bot feedback without changing its approved lifecycle by accident.**

The bot experience plan describes transaction-based inactivity and separately approved survival/entitlement rules. The animation plan proposes project progress by a day with a log or check-in. The habit plan credits no-spend and weekly reviews. These are not yet one consistent contract. A truthful no-spend user must not see "day complete" while a companion message asks them to invent an expense to keep it alive.

- Proposed shared input: the same durable, user-owned check-in facts used by this flow. Consumers explicitly choose what qualifies for project progress, ordinary reactions and care; no component should infer its own competing definition from row counts.
- Recommend that valid no-spend/review activity can satisfy ordinary care, with one acknowledgement per catch-up. This is **decision 6**, not approval to alter the existing seven-day deadline, spare limits, rescue window, reboot or paid-access rules. Weekly scheduling at that boundary also needs an explicit resolution before a bot-enabled pilot; don't quietly extend or reset the deadline.
- A batch gets one reaction; its transaction count or monetary value does not multiply rewards. Automatic imports and duplicate retries do not farm progress. Projects and rewards remain later work, not a dependency of logging.
- Inventory bot care notifications alongside logging, streak and lifecycle senders when applying the engagement cap. Identify which genuine deadline notices need separate treatment and preserve their consequences; do not simply suppress an expiring rescue warning as if it were a marketing nudge.
- Keep financial completion primary. No blocking bot scene, purchase prompt or rescue flow can obscure a save result. Let people disable decorative reactions without affecting expense access or silently changing survival rules.

If this conflict remains unresolved, defer new bot coupling and do not claim the combined experience is ready. A basic pilot can use participants without an affected bot; expanding to bot users needs the cross-plan acceptance case first. The other document's dated "built locally" note is not proof of what is currently shipped.

**F. Test whether it becomes easier over time, not just whether people return twice.**

Keep the 14-day repeat metric as an early product signal. Add follow-ups at roughly weeks 4 and 8 for consenting pilot participants, without imposing a daily survey. Ask whether they remember without prompting, whether the task feels easier, and what the updated number helped them decide. Record reminder-led and self-initiated use separately; neither automatically proves habit or dependence.

The research basis is limited: an 84-day nutrition study found both routine-linked and time-linked cues useful, with repeated enactment associated with automaticity. That supports testing a stable user-chosen cue; it does not validate a financial-app habit or a fixed day count. [Keller et al., 2021](https://discovery.ucl.ac.uk/id/eprint/10118622/).

Proposed pilot interpretation: improving repeat use **and** lower effort **and** better understanding are more persuasive than a rising streak count alone. Track opt-outs, anxiety/frustration feedback and unresolved corrections alongside returns. Do not withdraw a chosen reminder to manufacture an experiment. When the routine is too demanding, offer changing cadence or pausing reminders through settings; do not silently move the schedule.

Include a first-time screenshot user, a weekly bulk logger, a manual/offline user, someone with multiple accounts/cash, and someone returning after a gap across the research rounds. One person may cover several cases. Distinguish existing power users from newly exposed people and show qualitative findings when samples are too small for comparisons.

**G. Keep one reviewable implementation backlog.**

Before code work, turn the existing six slices into bounded tasks. Each task should name its owner, verified base, reused components, input/output contract, required dependency, acceptance examples and release evidence. Record findings as **confirmed in source**, **observed on device**, **proposed**, or **approved**; those labels are not interchangeable.

First-pilot scope includes the exact-date no-spend fixtures, balance-history and early-bill reconciliation checks, draft/app-switch recovery, truthful freshness, ownership/offline/undo, the existing access contract and one reminder policy. If these reveal a larger financial defect, fix that dependency before expanding the pilot rather than hiding the unreliable number behind a nicer toast.

Defer ranges, automatic merchant-learning, custom streak economies, extra notifications, new share extensions, bot projects and Apple Pay until the observed problem justifies them. Simple screen labels should not expose this engineering checklist. A weekly review, where supported by reliable data, can end with the existing money summary and "anything else due?"; it needs no new coaching screen.

**Review outcome:** the most valuable additions are fewer repeated steps and consistent financial meaning. More ways to open the app are secondary until a person can capture, correct, save and understand a catch-up reliably.

**Revision validation:** checked the existing plan, dated audit, interaction/release guidance, adjacent retention plan and the listed cached source modules; checked Apple/Expo primary documentation for platform assumptions. This revision changes this planning document only. It is not evidence that code, analytics, device flows, migrations or a release have been built or tested. The Reddit revision compared the feedback notes with `origin/main` `810cd4a3` source only; no app flow was run, and the early-payment behaviour remains unverified.

The second review additionally inspected cached `lib/unloggedDays.ts`, `lib/safeToSpendTrend.ts`, scanner balance-anchor source/test coverage and the related bot plans. It checked a primary habit-formation study for the research proposal. No live backend state, device behaviour or other branch's implementation was verified. The supplied handoff and local planning documents provided the decision history.
