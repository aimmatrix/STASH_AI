# 11 · Rollout, rollback and owner actions

**Status on 12 Oct 2026.** Built and tested locally only, in the worktree `../STASH_AI-behaviour-intel`, branch
`feat/behaviour-intelligence-2026-10`, base `origin/main` f1dcad5b. TypeScript reports 0 errors and the full Jest
suite passes ([README.md](README.md)). Nothing is committed, deployed, published, applied or sent. The new events
exist only after an OTA (or a store build) reaches people's phones.

Labels:

- **[V]** checked in the code or in git while writing this file.
- **[I]** inferred; needs a device or a live check.
- **[M]** from dated memory notes (10–12 Oct). Verify before you rely on it.

Where the code and `design/final_design.md` disagree, the code wins and this file says so.

---

## In one screen

- **Nothing new is measured yet.** Each app runtime needs its own OTA. Until then PostHog only has the old events.
- **Most people are on older runtimes.** In the 7 days to 11 Oct the largest group was iOS 2.3.1 (27 people), then
  iOS 2.3.2 (16). iOS 2.3.3, which this branch is built on, had 8. A 2.3.3-only OTA proves the code but measures few
  people.
- **Release path, per runtime:** branch from the update that runtime serves today, apply this work, real `npm ci`,
  tests and `npm run test:release`, ancestry and native checks, `npm run ota:prepare`, device QA, your go,
  `npm run ota:publish`.
- **A rollback strands no queued expenses.** Every older head checked builds the insert field by field, so it ignores
  the extra analytics key on rows the new bundle queued [V]. The charts on the two v2 dashboards go quiet; the legacy
  charts keep working.
- **PostHog is blocked on you.** The personal API key was rejected (403) on 12 Oct, so no HogQL was validated and no
  v2 dashboard exists.
- **Your actions** are in §6, each with why and risk.

---

## 1. What is local and what is live

| Item | State on 12 Oct | Evidence |
|---|---|---|
| App code (JS/TS) | In the branch only: 97 tracked files modified and about 135 untracked files (code, tests, docs and evidence, these docs included) when this file was checked [V] | `git status` in the worktree |
| Committed / pushed / PR | No / no / no. The branch has no upstream [V] | `git status -sb` |
| Type check and tests | 0 TypeScript errors; full Jest green | [README.md](README.md) |
| Dependencies and native code | Unchanged. `package.json` and `package-lock.json` equal f1dcad5b [V]. JS only, so an OTA is enough | `git diff f1dcad5b -- package.json` |
| OTA on any runtime | **No.** Nothing has been prepared or published from this branch, so no phone can send `analytics_schema` 2 | The branch is uncommitted |
| PostHog v2 dashboards | **No.** `setup.mjs --apply` never ran. The read-only `--verify` failed with 403 on all 41 HogQL tiles | [evidence](evidence/2026-10-12-v2-query-validation.md) §1 |
| PostHog project settings (test-account filter, GeoIP) | Unchanged | — |
| Supabase SQL views or migrations | **None needed.** The four `scripts/ops/scorecard/*_v2.sql` files are single SELECTs over existing `analytics.*` views and `public.profiles`/`public.transactions` [V]. All four ran read-only on the live DB on 12 Oct after the `safe_tz` fix | evidence §2, §8 |
| HogQL scorecard slices | `expense_journeys_v2.hogql` and `measurement_coverage_v2.hogql` written, never run live (403) | evidence §7 |
| `atlas-checkin` edge function | **Prepared, not deployed.** Whether it runs in production at all is unknown | §6.7 |
| Person-deletion script | **Prepared, not run.** No dry run has completed: the script creates its local records folder only after its reads succeed (`:278`), and that folder does not exist [V]. It also needs the rejected read key | `scripts/posthog/delete-deleted-persons.mjs:25-46` |
| Feedback prompt config | **Prepared SQL, not run.** Every statement in the file is commented out. With no `app_config` row the app never shows the card | `supabase/manual/feedback_prompt_v1.sql:19-27` |
| `mark-internal.mjs`, RevenueCat and store exports | Not run; not supplied | — |
| Privacy fixes C1–C13 | In the branch only. Every live bundle still sends the old shapes | [03](03-privacy-identity-data-quality.md) §3 |
| Messages, pushes, emails | None sent | — |

---

## 2. Release plan

All of this is preparation. Preparing or reviewing a change does not authorise publishing it (`CLAUDE.md`); you give
the go for each runtime.

### 2.1 Commit and open a PR

- Work in the existing worktree. Check `git status` first: it should list only this work.
- Stage paths explicitly, never `git add -A`.
- Keep the work as one commit, or a short series. Older runtimes take it by cherry-pick (§2.3), and one commit is
  easy to pick.
- The evidence outputs (`evidence/2026-10-11/out/*.jsonl`) hold counts and property names only. A scan for UUIDs and
  `@` found none [V].
- Open a PR to `main`. Merging to `main` ships nothing.

### 2.2 Replace `node_modules` with a real install

`node_modules` in this worktree is a symlink to `../STASH_AI-atlas-memory-v2/node_modules`, which itself points to
`../STASH_AI-233-release/node_modules` [V]. That tree still contains `react-native-appsflyer`, which `package.json` no
longer lists [V], and another session can change it under you.

Never export an OTA through it. Each release worktree gets its own `npm ci` from its own lockfile. `package.json`
and `package-lock.json` are the same in f1dcad5b and in the iOS 2.3.3, iOS 2.3.2 and Android 2.3.1 heads below
(`8291457a`, `547084e6`, `cc9bbe1c`, and the older `c27872f8` and `a1f7a51f`) [V]. They differ in both iOS 2.3.1
candidates (`ed3b4fdb`, `42309c15`), which still list `react-native-appsflyer` [V]. So `npm ci` there installs a
different tree; that is expected, and it is still `npm ci`.

### 2.3 Which runtimes, and what each must descend from

`runtimeVersion` uses the `appVersion` policy (`app.json:6-8`), so an OTA reaches only phones on that exact binary
version.

| Runtime | People, 7 days to 11 Oct | Served, per the latest memory note [M] | Files to reconcile [V] |
|---|---|---|---|
| iOS 2.3.3 (build 145) | 8 | `8291457a` (`feat/weekly-plan-calc-fixes`), group 0647ab35 (11 Oct, 18:14 UTC). Replaced `c27872f8`, group 229e9fda | 0 |
| iOS 2.3.2 (build 144) | 16 | `547084e6` (`ota/2.3.2-ios-batch`), group 556c71b4 (10 Oct) | 10 of the 97 |
| iOS 2.3.1 (build 143) | 27 | unsettled: `ed3b4fdb` served on 8 Oct; `42309c15` prepared on 10 Oct, not published | 29 |
| Android 2.3.1 (builds 18, 19) | 7 + 6 | `cc9bbe1c` (`fix/group-chat-live-android-231`), group 0858992f (12 Oct, 00:47 UTC). Replaced `a1f7a51f`, group 2a9dc5b3 | 21 |
| Not assessed | iOS 2.3.0/140: 13 · Android 2.3.3/21: 8 · Android 2.3.2/20: 7 | — | — |

- **People** are distinct non-internal persons with any app event, including anonymous and review devices
  (`evidence/2026-10-11/live.md:107-108`, query `evidence/2026-10-11/queries/c4_version_last7.sql`). Telling iOS
  from Android by build number (iOS from 100) is the audit's rule, not a fact [I]. Android 2.3.2 build 20 is Play
  alpha only; all 7 of its people are in the US and never signed in (`live.md:125-126`).
- **Files to reconcile** = files this branch modifies that also differ between that head and f1dcad5b.
- **All heads are dated.** Earlier notes (10–11 Oct) named `c27872f8` for iOS 2.3.3 and `a1f7a51f` for Android 2.3.1.
  A later note (12 Oct) records the two newer publishes in the table. Parallel sessions keep publishing, so before you
  start a runtime, read the update EAS serves for it today. That commit is your base, and its group is your rollback
  target.

**iOS 2.3.3.** f1dcad5b is an ancestor of `8291457a` [V], and none of the files `8291457a` changed since f1dcad5b
is touched by this branch [V]. Branch from `8291457a` and merge this work, so the ancestry rule holds literally and
nothing needs reconciling. If EAS still shows `c27872f8` instead, the same plan works: f1dcad5b is not a descendant
of `c27872f8` [V], but `c27872f8` sits on `711e72d1`, whose tree equals f1dcad5b's [V], and adds only
`supabase/functions/_shared/groupPlanReply.ts` and `supabase/functions/gemini-proxy/index.ts` [V]. Its app bundle is
therefore the same as f1dcad5b's.

**iOS 2.3.2, iOS 2.3.1, Android 2.3.1.** Do **not** merge the feature branch into these heads. It would bring every
2.3.3 change on `main` and `"version": "2.3.3"` (`app.json:5`), which would publish to the wrong runtime.
Cherry-pick the feature commit onto the head instead and resolve any conflicts. For iOS 2.3.2 the files that can
conflict are `app/(tabs)/index.tsx`, `app/(tabs)/profile.tsx`, `app/assistant/[id].tsx`, `components/BankImportScreen.tsx`,
`components/SubscriptionCarousel.tsx`, `constants/i18n/autoStrings.ts`, `lib/analyticsFeatures.json`,
`lib/gemini_v2.ts`, `lib/notificationService.ts` and `scripts/ops/scorecard/views-smoke.mjs` [V]. Android 2.3.1 adds,
among others, `context/AuthContext.tsx`, `lib/analytics.ts` and `components/ProPaywallModal.tsx` [V]; the list is the
same at `cc9bbe1c` and `a1f7a51f` [V]. Keep each head's own behaviour where they conflict. Code that this work
relies on but an older head lacks usually shows up as type or test failures in §2.4 step 4 [I].

**Why the older runtimes matter.** The headline switches to v2 only when 80% or more of signed-in weekly active
people send schema 2, per OS ([02](02-measurement-plan.md) §5.1). iOS 2.3.3 alone cannot get there.

### 2.4 Steps for each runtime (one at a time)

1. **Find the served update.** In EAS, production channel, that runtime and platform: note the group id and its git
   commit.
2. **Make a release branch** in a fresh worktree from that commit and apply this work (§2.3). Check that `app.json`
   `"version"` still equals the runtime, and that `package.json` and `package-lock.json` did not change.
3. **Install for real:** `npm ci` in that worktree (§2.2).
4. **Test:** type check, full Jest, then the release gate (it runs `otaVerifyBundle`, `otaRelease` and
   `sentryBootstrapGuard`, `package.json:15`):

   ```bash
   npm run test:release
   ```

5. **Ancestry.** The served commit must be an ancestor of your HEAD: `git merge-base --is-ancestor <served commit>
   HEAD` must exit 0. An OTA is a full bundle, so a stale base silently removes whatever the served update added.
   Parallel sessions have published to the same runtime before [M], so repeat this just before publishing.
6. **Native modules:** §2.5.
7. **Prepare,** always naming the platform: `npm run ota:prepare -- --platform ios` (or `android`). With no flag it
   prepares both platforms (`scripts/ota-release.js:145`). The same runtime is served from different commits on each
   platform (2.3.1: iOS on the `ed3b4fdb` line, Android on `cc9bbe1c` [M]; the two differ in 206 files [V]), so an
   export for both from one platform's head would replace the other platform's update with the wrong code.
   Preparation never publishes. It uses the EAS production variables, not your local `.env`
   (`docs/deploy/ota-safety.md:16-22`).
8. **Device test** the candidate on a compatible release build (`docs/deploy/ota-safety.md:23-24`) and run §3.
9. **Your go.** Then the exact `npm run ota:publish -- <dir> "<message>"` line that preparation printed
   (`docs/deploy/ota-safety.md:25-28`). Never bare `eas update`, and never a second export after verifying.
10. **After publishing:**
    - Verify the served update id, channel, runtime and manifest extras.
    - Cold-launch twice: with `fallbackToCacheTimeout: 0` (`app.json:11`) the new bundle runs from the second cold
      start.
    - Send a Sentry test event.
    - Check that PostHog Live events show the new `ota_update_id`.
    - Write down the group you replaced. That is your rollback target.

**Suggested order:** iOS 2.3.3 first (nothing to reconcile, small group, a canary), then iOS 2.3.2, iOS 2.3.1 and
Android 2.3.1. Give the canary a few days of cold starts, and read Sentry and the H1 coverage tile before the next
runtime.

### 2.5 Native modules in each live binary

The branch adds no dependency (§2.2). The new code uses three native modules:

| Module | How the new code uses it |
|---|---|
| `expo-updates` | Lazy `require` in a try/catch for `ota_update_id`, `ota_embedded` and the channel behind `app_environment` (`lib/analyticsContext.ts:103-118`) |
| `expo-crypto` | Lazy `require` for journey ids (`lib/expenseJourney.ts:288-298`). Also a **static** import in `components/FeedbackPromptCard.tsx:45`, which is mounted at the root (`app/_layout.tsx:1118`) |
| `expo-file-system/legacy` | Lazy `require` for iOS simulator detection (`lib/analyticsContext.ts:79-99`) |

- **Why it matters.** A missing lazy module only drops a property, or turns journeys into no-ops
  (`lib/expenseJourney.ts:928`). The static `expo-crypto` import loads at app start, so a binary without that native
  module would probably fail at launch rather than degrade [I].
- **What git shows.** `package.json` has listed `expo-crypto` and `expo-file-system` since the initial commit
  (35ceea87, 27 Mar), and `expo-updates` since 8b684e6a (9 Sep), the commit that made OTAs possible [V,
  `git log -S`]. So any binary that can receive an OTA was built with all three, unless a build excluded them from
  autolinking [I]. Every head named in §2.3 (`8291457a`, `c27872f8`, `547084e6`, `ed3b4fdb`, `42309c15`,
  `cc9bbe1c`, `a1f7a51f`) already imports `expo-crypto` (`app/voice-expense.tsx:1`) and `expo-file-system/legacy`
  (`components/BankImportScreen.tsx:4`) statically, and lists all three in `package.json` [V].
- **Your check, per binary.** Open the store build in EAS, note its git commit, and confirm that `package.json`
  there lists all three. Done for one: f981086b, iOS 2.3.3 build 145 [M], lists all three [V].

---

## 3. Release-device QA

This replaces `design/final_design.md` §G.1 with the order the code actually produces. Differences are listed in §3.4.

### 3.1 Set-up

- Use a spare internal test account on a **release** build of that runtime. A dev client reports
  `app_environment: development` (`lib/analyticsContext.ts:138-142`).
- **Expenses you log are real production rows.** Delete them afterwards.
- **Profile sign-out signs the account out everywhere** [I]: `app/(tabs)/profile.tsx:432` calls
  `supabase.auth.signOut()` with no scope, and the locked `@supabase/auth-js` 2.93.2 defaults to `scope: 'global'`.
  Never use the shared demo account for check F.
- Watch PostHog → Activity → Live events, filtered to that person. This needs PostHog web access, not the API key.

### 3.2 Every event

| Check | Expected | Code |
|---|---|---|
| `$os_name`, `$os_version` | `iOS` or `Android`, and the OS version | `lib/analyticsContext.ts:63-77, 131-133` |
| `$is_emulator` | `false` on a phone, `true` on a simulator, **left out** when it cannot be told | `:79-99, :135` |
| `ota_update_id`, `ota_embedded` | The published update id; `false` once the OTA runs | `:103-118` |
| `app_environment` | `production` on a store or TestFlight build [I: the production profile's channel, `eas.json:19`] | `:47, :138-142` |
| `analytics_schema` | `2` | `:143`; `lib/analyticsCatalogue.ts:37` |
| `local_hour`, `local_dow`, `utc_offset_min` | Match the phone clock; offset 60 in BST, 0 after 25 Oct. On every event whose name does not start with `$`, which includes custom events and the SDK's `Application …` lifecycle events, and on `$screen`. Not on taps (`$autocapture`) or other `$` events | `:239-266` |
| `$autocapture` `elements_chain` | No `attr__testID` | `lib/posthogAutocapture.ts:8-13` |
| Lifecycle | `Application Opened/Installed/Updated` still arrive with `$app_version` | `lib/analyticsContext.ts:119-128` |
| Feedback card | Never shown while `app_config` has no `feedback_prompt_v1` row | `lib/feedbackPrompt.ts:216` (3 s read, fails closed) |

### 3.3 Expected order for each flow

**A. Quick Expense, typed, online**

1. `log_sheet_opened{entry, journey_id}` (`components/QuickExpenseModal.tsx:354`).
2. `expense_journey_started{surface:'quick_expense', start_kind:'user_open', entry_point, net:'online'}` when the
   sheet is drawn (`:366`; `lib/expenseJourney.ts:804`).
3. Tap Save. The sheet shows "Saved" and closes **before** the server write (`:686-687`; backlog B2).
4. `transaction_logged{category, amount_band, currency, surface:'quick_expense', entry, named, journey_id,
   direction:'expense', currency_iso, persistence:'server_confirmed'}` after the insert and the wallet debit
   (`:873-876`).
5. `expense_journey_ended{outcome:'saved', persistence:'server_confirmed', surfaces_path:'quick_expense',
   final_input_method:'typed', form_ms, active_ms}` (`:878`). A saved journey has no `exit_via`
   (`lib/expenseJourney.ts:505`).

Also: `activated` only on the first value moment on this install, and `quick_expense_category_suggested` sometimes.
There is no `expense_save_result`: a durable save folds into the end event (`lib/expenseJourney.ts:675`).

**B. Quick Expense, typed, offline** (airplane mode)

1. Steps 1–2 of A, with `net:'offline'`.
2. `transaction_logged{… persistence:'local_queued'}` (`components/QuickExpenseModal.tsx:631`).
3. `expense_journey_ended{outcome:'saved', persistence:'local_queued'}`.
4. After reconnecting: `offline_record_resolved{origin:'qe_offline', resolution:'synced', res_n:1, trigger,
   journey_id, qk}` (`lib/offlineQueue.ts:163-185`).

**C. Scan a bank-app screenshot from Quick Expense** (Pro, or a free scan left)

1. `log_sheet_opened` and `expense_journey_started{surface:'quick_expense'}`, as in A.
2. Tap "Scan bank app": `log_sheet_scan_tapped` (legacy, `components/QuickExpenseModal.tsx:1046`). The journey is
   handed to the scanner (`:1048`). There is **no** second `expense_journey_started` (`lib/expenseJourney.ts:911-924`).
3. Pick screenshots: `expense_capture_result{surface:'scanner', input_method:'screenshot_scan', outcome:'rows',
   result_count_band, image_count, extract_ms, response_shape}` (`app/scan-expenses.tsx:440-447`).
4. Save: one `transaction_logged{journey_id, direction, currency_iso, persistence:'server_confirmed'}` per saved row.
   Scanner rows carry **no `surface`**, and `direction` is per row (`lib/scanTransactions.ts:579-581`).
5. `expense_journey_ended{surfaces_path:'quick_expense>scanner', final_input_method:'screenshot_scan',
   outcome:'saved'}` once the done step is reached (`app/scan-expenses.tsx:532`).

With no scans left, steps 2–3 become `scan_upsell_tapped` and `expense_capture_result{outcome:'blocked',
error_code:'pro_required'}`, and the journey stays in Quick Expense (`components/QuickExpenseModal.tsx:1036-1043`).

**D. Voice, opened directly**

1. `expense_journey_started{surface:'voice', start_kind:'user_open', entry_point:'voice_direct'}`
   (`siri_dictation` when Siri opened the screen) (`app/voice-expense.tsx:131-138`).
2. Speak. The expense saves through the `log_siri_expense` RPC.
3. `transaction_logged{surface:'dictation', persistence:'server_confirmed', journey_id}`, then
   `voice_expense_logged{source:'dictation', category, amount_band, journey_id}` (`lib/siriActions.ts:168` →
   `lib/afterExpenseLogged.ts:81-84` → `lib/voiceExpenseEffects.ts:22-31`).
4. `expense_capture_result{input_method:'voice_dictation', outcome:'rows', result_count_band:'1'}`. It comes
   **after** the save events (`app/voice-expense.tsx:255`).
5. `expense_journey_ended{surface:'voice', final_input_method:'voice_dictation', outcome:'saved'}` (`:257`).

From Quick Expense's speak button the same journey continues: no second start, and `surfaces_path` becomes
`quick_expense>voice` (`components/QuickExpenseModal.tsx:1024`). "Type an expense" hands it back
(`app/voice-expense.tsx:350`).

**E. Siri text (Shortcuts)**

1. `expense_journey_started{surface:'siri_text', start_kind:'commit_tap', entry_point:'shortcuts_automation'}`
   (`app/siri-action.tsx:64-71`).
2. `transaction_logged{surface:'siri', persistence:'server_confirmed', journey_id}`, then
   `voice_expense_logged{source:'siri'}` (`:210`).
3. `expense_capture_result{input_method:'siri_text', outcome:'rows'}` (`:78`).
4. `expense_journey_ended{surface:'siri_text', outcome:'saved'}` (`:93`).

A refused or unconfirmed save adds `expense_save_result{outcome:'failed'}` or `{outcome:'unconfirmed'}` before the
end (`:87-88`).

**F. Profile sign-out with one unsynced expense** (spare account only)

Set-up: airplane mode on, save one Quick Expense (it queues), stay offline, then Profile → Sign Out. It has to be
offline: once you reconnect, the queue flushes and there is nothing left to discard.

What the code predicts [I: read from the code and from the locked `@supabase/auth-js` 2.93.2, not yet seen on a
device]:

1. `sign_out{surface:'profile', clears_local_data:true}` (`app/(tabs)/profile.tsx:423`). It is sent before the
   sign-out is attempted, so a sign-out that then fails still counts here.
2. `offline_queue_discarded{reason:'sign_out', pending_band:'1', parked_band:'0', read_ok:true,
   oldest_pending_age}` (`profile.tsx:430` → `lib/offlineQueue.ts:206-230`). It is sent only when something was
   pending or parked, or the read failed (`read_ok:false`, bands `'0'`) (`:216`, `:229`).
3. `AsyncStorage.clear()` wipes the queue (`profile.tsx:431`). Then `supabase.auth.signOut()` (`:432`) needs the
   network to revoke the session. The session lives in SecureStore, not AsyncStorage (`lib/supabase.ts:41-66`), so
   the wipe does not remove it, and offline the call returns an error. Expect the "Sign out failed. Please try
   again." alert, and you stay signed in (`profile.tsx:433-436`). There is **no** `identity_reset`. That is backlog
   B10, and your test expense is already gone (B1).
4. Turn airplane mode off. The SDK's own queue survives `AsyncStorage.clear()`
   ([03](03-privacy-identity-data-quality.md) §4), so steps 1–2 now upload.
5. Sign out again, online: `sign_out`; no `offline_queue_discarded`, because the queue is already empty (`:216`);
   `expense_journey_ended{exit_via:'sign_out'}` for any journey still open, usually none
   (`lib/expenseJourney.ts:1134-1135`, run by `context/AuthContext.tsx:86`); then `identity_reset{cause:'user_sign_out'}`,
   sent as the outgoing person, and only if PostHog held an identified person (`context/AuthContext.tsx:83-97,
   557-566`). Later events arrive on a new anonymous id.

What this proves:

- Step 2 with `pending_band:'1'` is the only real check that the queue reads beat `AsyncStorage.clear()`. The code
  relies on native AsyncStorage running requests in order (`lib/offlineQueue.ts:198-205`); the design marks that [I].
- Step 3 is the first device check of B10. If the offline sign-out succeeds instead (`identity_reset` arrives and
  you land on sign-in), record that: B10 would then not happen as described.
- Your test expense is gone either way. That is backlog B1, measured, not fixed.

### 3.4 Where the code differs from design §G.1

- **Sign-out order.** The design expected `offline_queue_discarded` → `sign_out` → `identity_reset`. The code sends
  `sign_out` first, synchronously (`app/(tabs)/profile.tsx:423`), and the discard event after the queue reads resolve.
  The ratio `offline_queue_discarded ÷ sign_out` is unaffected. A funnel must not require the discard first.
- **Two sign-outs, not one.** The design expected all three events from one sign-out. Offline, the practical way to
  have an unsynced row on a test device, the code predicts the sign-out itself fails (B10), so `identity_reset` comes
  only from a second, online sign-out [I]. `sign_out` is sent even when the sign-out fails, so a failed attempt and
  its retry count twice.
- **"1 queued + 1 parked".** A row is parked only after 5 failed flushes or a server rejection
  (`lib/offlineQueue.ts:119`). That is hard to stage on a release device; one queued row is enough.
- **`$is_emulator`** is left out when it cannot be told; the design said "present".
- **Local time** (`local_hour` and the rest): §G.1 did not say which events carry it. The code, like design §B.2,
  puts it on every non-`$` event (custom and `Application …` lifecycle events) and on `$screen`, never on taps or
  other `$` events (`lib/analyticsContext.ts:246-249`).
- **Scan** also sends `log_sheet_scan_tapped` and `expense_capture_result`, and scanner `transaction_logged` events
  have no `surface`.
- **Voice and Siri** were not in §G.1. Their capture result follows the save events.

---

## 4. PostHog setup, once a valid personal API key exists

Everything here needs a working key. The current one returned 403 on every query on 12 Oct (evidence §1).

1. **New key.** In PostHog EU, project 156279, create a personal API key. Keep it in your shell environment or in
   `.env` at the root of the worktree you run from (the scripts read the environment first, then `.env`,
   `scripts/posthog/lib.cjs:680-688`). Never commit it. The 12 Oct run read `STASH_AI-main/.env`, and the same old
   key sits in the `STASH_AI-latest` and `STASH_AI-233-store-names` `.env` files (evidence §1). Replace it everywhere
   you keep it, and revoke the old key in PostHog if it still exists.
2. **Plan.** No key, no network, no writes:

   ```bash
   node scripts/posthog/setup.mjs --dry-run
   ```

   On 12 Oct it listed 7 dashboards and printed: "12 v2 tiles on 2 v2 dashboards (12 built), 3 v2 tiles on legacy
   dashboards, 38 LEGACY-prefixed tiles, 2 changed tiles" [V, re-run while checking this file].
3. **Verify.** Read-only; it only posts to the query endpoint:

   ```bash
   node scripts/posthog/setup.mjs --verify
   ```

   Every tile should say OK. The tiles on the two v2 dashboards return 0 rows until an OTA lands; that is expected.
   A FAIL is not: fix that HogQL before applying. Also run `scripts/ops/scorecard/expense_journeys_v2.hogql` and
   `measurement_coverage_v2.hogql` for one ISO week. They take `{{FROM}}` (a Monday) and `{{TO}}` (the next Monday)
   (`scripts/ops/scorecard/README.md:17-19`); see [09](09-dashboards-and-queries.md).
4. **Apply.** Only after verify passes, run `node scripts/posthog/setup.mjs --apply`. It writes. It creates or
   updates only the dashboards and insights it manages (`scripts/posthog/setup.mjs:14-22`). That means the two new
   dashboards "Stash v2 · Expense journeys" and "Stash v2 · Measurement health", 3 v2 tiles on "What sells", the 2
   "Product health" tiles the plan marks changed ("Unmapped events" and "Server and web events"), and a LEGACY note
   at the start of 38 tile descriptions (dry-run plan). It reads the project's test-account filter and only reports whether
   the internal filter is there (`:1106-1131`).
5. **Decision: `--apply --project-filters`.**
   - What it does: merges an "exclude persons flagged `is_internal`" filter into the project-wide test-account
     filter and sets `test_account_filters_default_checked: true` (`scripts/posthog/setup.mjs:1110-1117`,
     `lib.cjs:192-197`). It then applies to every insight that has "filter out internal and test users" on,
     including ones you made by hand, and new insights get that switch on by default. Filters you added in the UI
     survive (`scripts/posthog/README.md:36`).
   - Why: in 30 days, 8 internal people sent 21,878 app events against 21,713 from 203 others
     ([01](01-audit-2026-10-11.md), internal traffic row).
   - Limit: devices that never signed in carry no `is_internal` flag, so it cannot remove those.
6. **By hand: environment and emulator.** No script does this. In PostHog project settings, add these test-account
   filters: `app_environment` is not `development`; `app_environment` is not `preview`; `$is_emulator` is not
   `true`.
   - The design says `app_environment = production` (`design/final_design.md:626-627`). **Don't use that.** Events
     from bundles before this OTA carry no `app_environment` and could drop out of every filtered chart. The code's
     own legacy predicate keeps them (`PROD_ANY`, `scripts/posthog/lib.cjs:474`). The tiles on the two v2 dashboards
     already filter production themselves (`PROD_V2`, `:469`).
   - After saving, compare one legacy tile with "filter test accounts" on and off. Counts before the OTA date must
     not change [I: how PostHog's "is not" treats a missing property; that comparison settles it].
7. **Annotate** each OTA date on both v2 dashboards.

---

## 5. Rollback

There are no runnable commands in this section on purpose. Every step here is conditional and owner-only.

### 5.1 When and how to roll back an OTA

Roll back for a launch crash or a broken core flow (sign-in, save, scan) on the new bundle. Do not roll back for an
analytics glitch: analytics never blocks a user path, so fix it forward.

The repository runbook says: inspect the active channel and update and the known-good embedded build or update, use
an authorised rollback to that specific runtime, and do not publish speculative fixes repeatedly into the same
channel (`docs/deploy/ota-safety.md:41-47`). Save the native crash reports and the phone's unified log first.

The practice recorded so far [M] is to republish the update group that was served immediately before, for that
runtime and platform only, for example `eas update:republish --group <previous group id>`. A runtime whose only
update is the bad one goes back to its embedded bundle with `eas update:roll-back-to-embedded`. Check the flags with
the EAS CLI help on the day; the repository does not script rollbacks. The previous group is the one you wrote down
in step 10 of §2.4. If the heads in §2.3 are still served when you publish, they are those targets: 0647ab35 (iOS
2.3.3), 556c71b4 (iOS 2.3.2), 0858992f (Android 2.3.1) [M].

Phones pick up a rollback on their next cold starts, like any update [I].

### 5.2 What the analytics code leaves behind after a rollback

- **Offline expenses are safe.** Rows queued by the new bundle carry an extra `analytics` object
  (`lib/offlineQueue.ts:93-99`). The older bundles build the insert field by field (`lib/offlineQueue.ts:526-546` at
  `8291457a`, `c27872f8`, `547084e6`, `ed3b4fdb`, `42309c15`, `cc9bbe1c`, `a1f7a51f`, and the iOS 2.3.3 build commit
  f981086b) [V], so that key never reaches Supabase and the rows flush and dequeue as before [I: read, not run]. The
  branch keeps the same pattern (`:668-688`).
- **Durability charts show a false loss.** An old bundle sends no `offline_record_resolved`. A journey queued just
  before the rollback therefore reads `pending`, then `lost` after 7 days, on J5. Annotate it; no expense was lost.
- **Leftover local keys are ignored by old bundles:** `analytics:expense_journeys_v1` (`lib/expenseJourney.ts:147`),
  `@stashai:feedback_prompt_cfg_v1` and `@stashai:feedback_prompt_v1:<userId>` (`lib/feedbackPrompt.ts:214, 327`).
  If the OTA is published again later, stored journeys idle for more than 7 days are dropped unsent
  (`lib/expenseJourney.ts:152`).
- **Already queued events still send.** The PostHog SDK queue file survives restarts and resets
  ([03](03-privacy-identity-data-quality.md) §4), so some schema 2 events arrive after the rollback.
- **The privacy fixes are undone** on rolled-back phones: the old shapes (exact amounts, invite code, survey text,
  testIDs) resume until the next update.
- **The no-op client crash fix is undone too.** That returns to today's behaviour, not something worse.
- **Feedback opt-outs hold.** The old "Reset tips" deletes only its own list of nudge keys (f1dcad5b
  `lib/featureNudges.ts:153-164`), so a `feedback_prompt_stop_v1` row survives.
- **Nothing on the server depends on the bundle.** There is no migration, and `atlas-checkin` is separate.

### 5.3 How the dashboards behave

- **Tiles on the two v2 dashboards** read canonical events only: `analytics_schema` 2 or more, `app_environment =
  'production'` and not an emulator (`scripts/posthog/lib.cjs:464, 469, 501-502`). They keep the rows from the OTA
  period, then go flat and empty as their rolling windows move past it. H1 coverage falls towards zero, which
  confirms the rollback reached phones. Don't delete these dashboards: they fill again when the OTA returns.
- **The 3 v2 tiles on "What sells" are unaffected.** They do not filter on schema 2: they read `pro_gate_viewed` and
  `paywall_viewed` from any bundle and RevenueCat server events (`scripts/posthog/setup.mjs:678-742`).
- **Legacy tiles are unaffected.** They use `PROD_ANY`, which accepts events with or without `app_environment`
  (`scripts/posthog/lib.cjs:474`), and the legacy events never stopped.
- **The database scorecard is unaffected:** it reads Supabase, not the bundle.

### 5.4 Undoing the other changes

- **PostHog dashboards:** `--apply` only creates or updates managed items. To undo, delete the two v2 dashboards and
  the 3 v2 tiles on "What sells" by hand. The 2 changed "Product health" tiles stay as `--apply` left them unless
  you edit them back. The LEGACY prefixes are description text only.
- **Project filters:** remove the added filters in project settings.
- **GeoIP filter:** removing it restores future capture. Values dropped meanwhile are gone for good.
- **`atlas-checkin`:** keep the live source you download before deploying (§6.7); redeploying it is the rollback.
- **Feedback prompt:** the kill-switch block in `supabase/manual/feedback_prompt_v1.sql` (`enabled: false`). Phones
  stop asking within the 1-hour config cache (`lib/feedbackPrompt.ts:215`).
- **Person deletion:** there is no undo. That is why it is a dry run by default and capped (§6.8).

---

## 6. Owner actions

None of these has been done. The order is a suggestion.

| # | Action | When |
|---|---|---|
| 6.1 | Review the design and the branch; commit; PR | Now |
| 6.2 | Replace the PostHog personal API key | Now |
| 6.3 | Per-runtime OTAs (§2) | After 6.1 |
| 6.4 | PostHog dashboards and filters (§4) | After 6.2 |
| 6.5 | GeoIP property filter | With 6.4 |
| 6.6 | Decide on historic sensitive values | Any time; legal |
| 6.7 | `atlas-checkin`: check live, then deploy | Any time |
| 6.8 | Person-deletion script | After 6.2 |
| 6.9 | Analytics opt-out and legal review | Before scaling up acquisition |
| 6.10 | Privacy manifest, ATT library, subprocessor doc | Next store build |
| 6.11 | RevenueCat and store exports | Weekly |
| 6.12 | Flag the App Review account internal | Now |
| 6.13 | Backlog B1 and B2 | Next OTA after the canary |
| 6.14 | `check-env` build gate (B13) | Next store build |
| 6.15 | Feedback prompt stages | After device and accessibility QA |

**6.1 Review, commit, PR.** Do: approve the design (classification v2, WMTU v2, monthly activation cohorts, the
cutover rule), then §2.1. Why: nothing else can start. Risk: low. Review is where the sign-out and Quick Expense
analytics changes get a second look.

**6.2 Replace the PostHog key.** Do: §4 step 1. Why: the key fails with 403, which blocks `--verify`, `--apply` and
the deletion script. Risk: if only one copy is replaced, an old key may stay valid. Revoke it.

**6.3 Per-runtime OTAs.** Do: §2, one runtime at a time. Why: until then no v2 data exists for anyone. Risk: a launch
crash is the worst case; every gate in §2.4 is there for it, and §5.1 is the way back.

**6.4 PostHog dashboards and filters.** Do: §4 steps 2–7. Why: the charts, and a filter for internal, dev and
simulator traffic. Risk: `--project-filters` changes what every insight with "filter out internal and test users"
on shows, and turns that switch on by default for new insights.

**6.5 GeoIP.** Do: add an ingestion property filter dropping `$geoip_city_name`, `$geoip_postal_code`,
`$geoip_latitude`, `$geoip_longitude` and their `$initial_*` copies, and keep the country. Update
`PRIVACY_POLICY.md` to match. Why: precise location is collected and not disclosed
([03](03-privacy-identity-data-quality.md) §6). Risk: low. Country stays, and three scripts use it. Precise values
already stored stay unless deleted. Fallback: `disableGeoip: true` in `lib/posthog.ts`, shipped by OTA.

**6.6 Historic sensitive values.** Do: decide whether to leave or delete invite codes, merchants, exact amounts,
survey text, testIDs and raw ids in screen names already in PostHog ([03](03-privacy-identity-data-quality.md) §3).
Why: no client change can reach stored data. Risk: deletion cannot be undone, and PostHog has no simple per-property
delete; confirm the options with PostHog first.

**6.7 `atlas-checkin`: check live first, then deploy.** Why: the prepared version drops the merchant key from
`checkin_pushed`, adds a 5-second timeout and a fixed event uuid (`supabase/functions/_shared/checkinAnalytics.ts:1-16`,
`supabase/functions/atlas-checkin/index.ts:504-532`). Steps:

- Is it deployed, and which version? Is `ATLAS_CHECKIN_ENABLED` set to `true` (it is off by default,
  `index.ts:14, 190-195`), and does a cron call it? The 9 Oct inventory had no `checkin_pushed` events
  ([03](03-privacy-identity-data-quality.md) §1).
- Is `POSTHOG_PROJECT_API_KEY` set for it? Without it the capture does nothing (`index.ts:505-506`).
- Download the live source and compare it with `supabase/functions/atlas-checkin/index.ts` at f1dcad5b. If they
  differ, stop: another branch deployed it, as happened with `gemini-proxy` on 11 Oct [M].
- Keep that download as your rollback copy.

Risk: overwriting a live version that differs from `main`. If the function is off, deploying is low urgency, but it
makes a later switch-on safe.

**6.8 Person-deletion script.** Why: PostHog keeps a deleted account's person and events, while the privacy policy
promises deletion within 30 days ([06](06-improvement-backlog.md) §A5, ID-02). Steps:

- Create `POSTHOG_DELETE_API_KEY` with person-write scope. The script also needs the read key (6.2) and
  `SUPABASE_URL` plus `SUPABASE_SERVICE_ROLE_KEY` locally (`scripts/posthog/delete-deleted-persons.mjs:25-31`).
- Confirm the persons-API parameters against PostHog's docs (`:9-15`).
- The first run is always a dry run: `--apply` needs a stored count from an earlier run (`:17-23`). Then
  `--apply --max=1`, check the person is gone in PostHog, then run it weekly.

Risk: deletion is irreversible. The script aborts when the account count drops below 0.9× the last run, when there
are more than 10 candidates, or when candidates exceed 2% of identified persons (`:17-23`).

**6.9 Analytics opt-out and legal review.** Do: decide on a Profile → Privacy switch with a lawyer, and whether
server billing events must respect it. Why: there is no analytics control, and the policy lists no analytics purpose
([03](03-privacy-identity-data-quality.md) §5). Risk: a legal question, not a conclusion here. If approved, the
design needs SecureStore and a fail-closed `before_send` gate; respecting it server-side needs a `profiles` column,
which means a migration.

**6.10 Privacy manifest, ATT library and subprocessor doc (B15).** Do: set the four tracking entries in
`app.json:99-136` to not tracking, remove `expo-tracking-transparency`, and update the App Store privacy answers, Play
Data safety and `LEGAL_SUBPROCESSORS.md` ([06](06-improvement-backlog.md) §A5). Why: those entries were added for
AppsFlyer, which is gone. Risk: needs a store build; the current label may be costing installs (hypothesis H9).

**6.11 RevenueCat and store exports, weekly.** Do: put `revenue.json` and `store_downloads.json` in the weekly
scorecard folder (`scripts/ops/scorecard/render.ts:13-17`). Why: PostHog saw no `subscription_started` in 90 days
([06](06-improvement-backlog.md), "If you read one screen"), so RevenueCat is the only revenue truth. Risk: without
them the revenue section reads "pending", never zero.

**6.12 Flag the App Review account internal.** Do: set `profiles.is_internal = true` for the review login (it lives
in App Store Connect), then run `node scripts/posthog/mark-internal.mjs` as a dry run, then with `--apply`
(`scripts/posthog/mark-internal.mjs:5-26`). It uses the project token and the Supabase service role, not the
rejected personal key, so it is not blocked by 6.2. The app also stamps the flag on the person at launch; the
script backfills persons who have not opened an updated build since (`:7-11`). Why: new accounts are flagged by an
email rule only (`scripts/posthog/README.md:60-68`), so unless that login's address matches it, review traffic
counts as a real user. Risk: low.

**6.13 Backlog B1 and B2.** Do: brief and fix them ([06](06-improvement-backlog.md) §A2). B1: Profile sign-out
destroys unsynced expenses (`app/(tabs)/profile.tsx:430-432`). B2: Quick Expense says "Saved" before any durable
write (`components/QuickExpenseModal.tsx:686-687`). Why: both lose real expenses. The branch now measures them
(`offline_queue_discarded ÷ sign_out`; reconstructed `unconfirmed` journeys with `last_stage: saving_server`). B1
sits in the sign-out bundle with B10: offline, the wipe runs and then the sign-out itself is predicted to fail
(§3.3 F). Risk: these change product behaviour, so each needs its own brief and device test.

**6.14 `check-env` build gate (B13).** Do: confirm that `POSTHOG_HOST` and `POSTHOG_PROJECT_TOKEN` exist in the EAS
production environment, then remove their exemption (`scripts/check-env.js:70-82`) in a small separate PR. Why:
today a native build can ship without analytics and nothing fails. Risk: if they are missing, the next build fails
at pre-install. That is the point.

**6.15 Feedback prompt stages.** Do: after device QA (iOS and Android, VoiceOver and TalkBack, Arabic, large text),
run stage 1 (internal only) of `supabase/manual/feedback_prompt_v1.sql` with the service role, then stage 2. Why:
the only source of self-reported intent and discovery. Risk: a new card in front of users. The code caps it,
whatever the config says: never within 3 days of the previous ask, and at most 3 in 60 days
(`lib/feedbackPrompt.ts:119-154`). The kill switch is one statement. See [10](10-feedback-prompt.md).

---

## 7. Volume and cost

The full model is in [02-measurement-plan.md](02-measurement-plan.md) §10. In short:

- The whole PostHog project took about 45k events in the 30 days to 11 Oct, half of them internal. The free tier is
  1M a month.
- At the base assumption an active user sends about 113 events a month, and v1 adds about 5.6 of them (5%).
- The free 1M lasts to about 8.9k monthly active users at base (4.5k at the high assumption).
- At 10k monthly active users the estimate is about $31 a month at base if every event is billed as identified, of
  which v1 adds about $14.
- Two checks matter more than price: which PostHog plan the project is on (on the free plan, usage stops at the
  limit and shows up as **missing data**, not as a drop in use) and, on the free plan, its 1-year data retention.
- The database side is fine at today's size, once fixed. Before the `safe_tz` fix, three of the four v2 SQL files
  hit the 2-minute timeout and the fourth (WMTU) took about 112 s. After it, all four completed read-only on the live
  DB. Validation variants with the same change took 14–15 s each; the fixed WMTU file was not re-timed (evidence §2,
  §8; [02](02-measurement-plan.md) §10.5). Scaling to about 10k monthly active users is untested.

---

## 8. The three most useful next decisions

1. **Which runtimes, in what order.** Recommended: iOS 2.3.3 as the canary, then iOS 2.3.2, iOS 2.3.1 and Android
   2.3.1. Leave Android 2.3.2 and 2.3.3 until their Play production status is clear. Without the older iOS runtimes,
   the 80% cutover cannot happen and v2 stays a side view.
2. **Fix B1 and B2 now, or measure first.** Recommended: fix now, B1 first, in the OTA after the canary. A
   before-and-after reading would take months: in the week of 5 Oct, 4 accounts typed an expense (evidence §8).
   Meanwhile B1 destroys real data.
3. **PostHog access and privacy settings together.** Recommended: issue the new key, run verify, apply, and on the
   same day decide on `--project-filters`, the environment filter (§4 step 6) and the GeoIP filter. Each is a
   setting, not code, so each is cheap to undo except dropped GeoIP values.

---

## Sources

- Code (branch, uncommitted): `app/(tabs)/profile.tsx`, `context/AuthContext.tsx`, `lib/supabase.ts`, `lib/offlineQueue.ts`,
  `lib/expenseJourney.ts`, `lib/analyticsContext.ts`, `components/QuickExpenseModal.tsx`, `app/scan-expenses.tsx`,
  `lib/scanTransactions.ts`, `app/voice-expense.tsx`, `app/siri-action.tsx`, `lib/siriActions.ts`,
  `lib/afterExpenseLogged.ts`, `lib/voiceExpenseEffects.ts`, `lib/feedbackPrompt.ts`,
  `components/FeedbackPromptCard.tsx`, `scripts/posthog/setup.mjs`, `scripts/posthog/lib.cjs`,
  `scripts/posthog/delete-deleted-persons.mjs`, `supabase/functions/atlas-checkin/index.ts`,
  `supabase/functions/_shared/checkinAnalytics.ts`, `supabase/manual/feedback_prompt_v1.sql`, `scripts/check-env.js`,
  `scripts/ota-release.js`, `app.json`, `package.json`, `package-lock.json` (`@supabase/auth-js` 2.93.2, whose
  `signOut` was read in the installed copy).
- Older bundles, read with `git show`: `lib/offlineQueue.ts`, `package.json`, `package-lock.json`,
  `app/voice-expense.tsx` and `components/BankImportScreen.tsx` at `8291457a`, `c27872f8`, `547084e6`, `ed3b4fdb`,
  `42309c15`, `cc9bbe1c`, `a1f7a51f`, f1dcad5b and f981086b; `lib/featureNudges.ts` at f1dcad5b.
- Dry run of `node scripts/posthog/setup.mjs --dry-run` (no key, no network), re-run while checking this file.
- Runbook: `docs/deploy/ota-safety.md`.
- Evidence: [2026-10-12 v2 query validation](evidence/2026-10-12-v2-query-validation.md);
  `evidence/2026-10-11/live.md` (version share).
- Design: `design/final_design.md` §B.2, §D.5, §D.6, §E, §G, §G.1.
- Memory notes (dated 10–12 Oct, verify): OTA chain heads, update groups and rollback practice. The 12 Oct note
  records iOS 2.3.3 group 0647ab35 at `8291457a` and Android 2.3.1 group 0858992f at `cc9bbe1c`.
