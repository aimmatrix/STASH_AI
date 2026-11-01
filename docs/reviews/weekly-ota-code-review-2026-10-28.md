# Weekly safe-to-spend OTA code review — 28 October 2026

## Widget write-ordering fix — branch `fix/weekly-sts-remaining-findings` (after re-review of `82a45baa`)

**Status: the remaining P2 (a superseded widget write could replace the recovered allowance) is fixed in source, regression-tested and independently reviewed (PR #195). With R1–R5, the dashboard cached-allowance fix and the cold-launch invalidation already verified, no reviewed finding remains open in source.** Not published. No OTA was prepared, published or rolled back. JavaScript only; the native snapshot format and the `dayKey: "unavailable"` sentinel are unchanged, so every shipped widget binary reads it as before. It reaches users only through a separately authorised release.

### Cause

`writeWidgetSnapshot` decided which inputs were current when its build *finished*: it assigned `lastInputs = inputs` after the `await`, then re-ran itself on those inputs if the withheld state had changed meanwhile. Neither step asked whether a newer calculation had arrived. In the reported sequence the £50 build finished last, made £50 the current inputs again, saw the bills flag had changed and re-ran under the recovered state, landing "£50.00" with today's day key over the correct £12.00. Refreshes (eye, privacy, language, colour, withheld changes) went through the same function, so a refresh could also make whatever was in `lastInputs` current, and two refreshes could land out of order.

### How calculation ownership and refresh ordering now work (`lib/widgetSnapshot.ts`)

- **A calculation owns the widget from the moment the dashboard hands it over.** `writeWidgetSnapshot` (called only by `hooks/useDashboardData.ts`, after its synchronous current-account and current-pass check) sets `lastInputs` *before* building. Nothing else sets it. A build that finishes late can no longer make its inputs current.
- **Refreshes never choose a figure.** `refreshWidgetSnapshot` (eye, private widgets, language, hero colour, and every `setWidgetHeroOverride` / `setWidgetAccessUnavailable` / `setWidgetBillsUnresolved` change) rebuilds the newest calculation's inputs and never touches `lastInputs`. Clearing an unavailable flag therefore rebuilds the newest calculation, never an older one.
- **Only the newest build commits.** Every build, calculation or refresh, takes the next `latestBuild` number synchronously, before its first `await`, and records the sign-out generation. After its `await` it commits only if both are unchanged. The newest build started last, so it built the newest calculation under the newest withheld, eye, privacy and language state. A build that loses is dropped: nothing retries, so no old request can be promoted. `withheldVersion` and the recursive re-run are gone; a change in what is withheld always starts a newer build, which supersedes anything in flight. (A separate calculation revision was in the first version of this PR; the independent review showed it could never change the outcome, since every calculation also takes a build number, and it was removed.)
- **Invalidation stays immediate and needs no inputs.** When something withholds the figure for the newest calculation's account (or, with no calculation yet, for any account, as before), the refresh commits `buildUnavailableWidgetSnapshot()` synchronously before any build, then, if there are inputs, the full unavailable rebuild (account pages kept for the picker) follows. With inputs, the immediate sentinel is written only while the App Group may still show a figure (`nativeMayShowFigure`: true at launch, false after the session committed the unavailable state or wiped the store), so repeated refreshes while withheld do not double-write. Without inputs the sentinel is written on every refresh, as before (content-debounced; a language change re-translates it).
- **Sign-out** is unchanged: `clearWidgetSnapshot` bumps the generation, so every in-flight build or refresh of the previous account is dropped, and clears `lastInputs`, the override and the bills latch. **An account switch** without a sign-out: the new account's calculation is a newer build, so the previous account's pending builds are dropped.

**One behaviour change:** in a session that already showed a figure, withholding now writes the sentinel at once and then the full unavailable rebuild (two writes and reloads on that transition, instead of one write a build later). This closes the few-millisecond window in which the old figure stood after the app knew it was withheld.

**The withheld rebuild also carries no next bill now** (found by the independent review). It had kept the next bill's merchant, amount and date. Swift never drew them, because the unavailable day key replaces the whole tile with "Open Stash" (`targets/widget/index.swift:552`), but they were in the App Group, and with bills unresolved that bill may be the one that could not be read or converted. They are now blank, as in the sentinel; they come back with the figure. Nothing visible changes.

### A related ordering bug, one layer up (`hooks/useDashboardData.ts`)

Reviewing the callers found the same shape in the hook: two paths set the widget's bills latch after an `await` on the persisted marker without re-checking that they still own it.

- `markHeroStaleIfNewDay` (15 s guard and hard timeout, no snapshot on screen) now also requires that no snapshot has appeared during the read. Before, a complete pass that landed and released the latch during that read was followed by the late `setWidgetBillsUnresolved(user, true)`.
- The failed-pass catch now re-checks `isCurrent()` after the read. Before, a pass abandoned by the hard timeout while in that read could re-set the latch after a newer complete pass released it.

Both errors withheld a correct figure ("Open Stash" until the next complete pass); neither could show an obsolete amount. Both are one condition each; nothing else in the hook changed.

### Before / after

| Case | Before (`82a45baa`) | After |
| --- | --- | --- |
| Reviewer's repro (`/tmp/sts-review5/__tests__/widget-recovery-race.test.ts`, unchanged) | Fails: expected `£12.00`, received `£50.00` (today's `dayKey`) | Passes: `RECOVERY_RACE_REPRO {"remaining":"£12.00","dayKey":"2026-10-29"}` |
| Reviewer's cold-launch repro (`cold-widget-review.test.ts`) | Passes | Passes |
| Calculations finishing out of order, nothing withheld | The last build to finish lands (an older £50 over £12) | The newest calculation lands; older builds write nothing |
| Old calculation finishing before / after the unavailable rewrite | Warm: the old figure stands until the rewrite's build; then unavailable | Sentinel immediately; the old build writes nothing either way |
| Newer recovery build still building when the older finishes | Older figure can land | Nothing lands until the newest build of the newest calculation |
| An older refresh finishing after a newer one (different content) | Lands over the newer one | Dropped |
| Withheld full rebuild with a tracked bill | Carries `nextBillAmount: "£9.99"` (not drawn) | Bill fields blank; back with the figure |
| Account switch without sign-out, previous account's build pending | Previous account's £50 lands over the new £7 | Dropped |
| Hook: late marker read after a newer complete pass released the latch | Latch set again (`setWidgetBillsUnresolved('user-1', true)` after `false`) | Not set |

### Regression tests

New `__tests__/widgetWriteOrdering.test.ts` (20 tests). It uses the real widget module over a capturing native store that survives a module restart, and holds each build open at its streak read with a deferred gate; the helper waits until a build has taken its gate, so order is forced, not timed. It asserts the final native snapshot, every intermediate native write that could carry the obsolete amount, and a later refresh (so an overwritten `lastInputs` would show).

1. The exact sequence: £38.20 → held £50 → bills unresolved → £12 → cleared → £50 released. Stays £12.00, no native write after recovery, a refresh still says £12.00, "50.00" never written.
2. Out of order, nothing withheld: three calculations finishing oldest-last; and an older build finishing first while the newer still builds (writes nothing).
3. Old calculation finishing before and after the unavailable rewrite.
4. The unavailable state toggling (bills latch and Home override) while a calculation builds, ending available and ending withheld.
5. A newer recovery build still building when the older finishes: neither the old build nor the superseded recovery build writes.
6. After recovery: eye on/off, private widgets off, language to French and back, explicit refresh (all £12-based); and an older refresh finishing after a newer one that read a different health score (read before the hold, so the two builds really differ).
7. Repeated refreshes, eye toggles, an override clearing, the access latch releasing, an old build and a new calculation while the bills stay unresolved: every native write is the sentinel or the money-free rebuild; and the withheld rebuild with a tracked bill carries no bill amount.
8. Cold launch with a prior session's same-day snapshot and no inputs: the sentinel is synchronous; recovery shows the newest calculation; a calculation already building when the hero withholds still gets the immediate sentinel.
9. Sign-out with a calculation and a refresh pending (next account's figure only; store stays empty if nobody signs in); account switch without sign-out.
10. Ordinary behaviour: a successful write and reload; identical content debounced; withhold then recover; a cold session that withholds nothing writes nothing.

`__tests__/dashboardBillsUnresolvedStale.test.ts` (now 28 tests) gained two hook tests through the real hook with every timer faked: a hung relaunch whose marker read answers after a newer complete pass, and a failed pass abandoned by the hard timeout during its catch's marker read. The read happens at call time; only its answer is held.

**Run against the unfixed code.**

- New widget suite against `lib/widgetSnapshot.ts` from `82a45baa`: **14 of 20 fail**, including the exact sequence (`£50.00`) and the bill test. The 6 that pass guard behaviour that was already right: the cold sentinel with a build in flight, the two sign-out tests and the three ordinary-behaviour tests.
- With only the `build !== latestBuild` check removed: 13 fail, including the older-refresh test. With only the bill blanking removed: the bill test fails.
- Hook suite against `hooks/useDashboardData.ts` from `82a45baa`: **2 of 28 fail** (the two new tests). With only the catch re-check removed, only the catch test fails; with only the snapshot re-check removed, both fail (the hard timeout also runs that path).
- The existing `widgetColdLaunchInvalidation.test.ts` (16) and `widgetSnapshot.test.ts` (62) pass unchanged. No existing assertion or expected value was changed.

### Validation

Logs are in this session's scratchpad, `/private/tmp/claude-501/-Users-ammad-Downloads-Projects-STASH-AI-main/5ce1c434-b304-4c9e-9bb0-d36326b0b36d/scratchpad/`.

- **Every suite related to the changed modules** (`jest --findRelatedTests lib/widgetSnapshot.ts hooks/useDashboardData.ts`): **169 suites, 2,985/2,985 passed** (`related2.log`, after the review fixes). This includes the widget, dashboard unresolved-bill, cache-owner, plan-change, midnight-staleness, refresh-coalescing and remaining-findings suites, and the account-switch suites that import the hook.
- **Focused run: 29 suites, 598/598 passed** (`focused2.log`): all `widget*` suites, safe-to-spend, weekly safe-to-spend, weekly recap, commitment inventory, the hero/unavailable/access suites (`homePlanHero`, `allowanceUnavailable`, `accessAllowanceOfflineRestart`, `accessProvider`, `accessAllowanceProvider`), currency (`currencyBidi`, `currencyProviderRefresh`, `walletCurrency`, `offlineQueueCurrency`), `safeToSpendColorHero`, `appSecurityBiometricLock` and the account-switch guards.
- `npm run test:release`: 3 suites, 25/25 passed (`release.log`).
- The three widget suites (98 tests) pass in randomised order with seeds 1, 12345 and 987654.
- Reviewer's repros: both pass (`race-after.log`); before the fix the race failed as recorded (`race-before.log`).
- `tsc --noEmit` exits 0 with no output (`tsc2.log`).
- **ESLint on every changed file: 0 errors.** Warning counts are identical to `82a45baa`: the hook 5, `lib/widgetSnapshot.ts` 0; the tests show only the repository's usual `import/first` warnings for jest-mock-before-import.
- `git diff --check` is clean. A full Jest run was not repeated; the related set covers everything that imports either changed module.

### Remaining limitations (not defects found here)

- **The ordering guarantee is per JS session.** It holds among this session's writes. The widget extension never writes the snapshot, so there is no second writer to order against.
- **Closed (29 Oct, branch `fix/widget-signout-stale-pass`, after this PR): sign-out while a dashboard pass is finishing.** `clearWidgetSnapshot` drops builds already in flight, but the hook updates its current-account check only at the start of a pass (`getSession`). A pass for account A that read its session before sign-out and reaches its widget write after the wipe, before Home unmounts, wrote A's figure under the new generation (reproduced through the real hook: A's £56.10, dated today, back on the widget after the wipe). Now AuthContext's `SIGNED_OUT` first moves a synchronous counter (`lib/signOutEpoch.ts`), before any wipe; each pass takes it before its session read and, once it has moved, skips the widget write, the offline-cache write and the bills-unresolved marker and hold, the three per-account stores the sign-out wipes (the cache had the same gap). The widget module and its `latestBuild` ordering are untouched. The same account signing back in writes again from its next pass, which takes the new epoch. The week-allowance record (per-account key, kept across sign-outs on purpose) and `rememberHomeAllowance` (in memory, never read for another account) cannot leak and are unchanged; the Monday line only reads, and its result travels in the guarded cache. Regression test: `__tests__/dashboardSignOutStalePass.test.ts` (real widget module over a fake App Group, real cache; each guard fails its own case when removed).
- **Account switch with no `SIGNED_OUT` in between:** `lastInputs` stays the previous account's until the new account's first calculation, so a refresh in that gap (eye, language, access) rebuilds the previous account's figure. Supabase signs out before signing another account in, so this needs a path that skips that event. Older than this PR.
- **Two hook instances** (`app/siri-action.tsx` mounts a second `useDashboardData`): "newest" means the last calculation handed over by either. Both compute from the live account, so the later one is at least as fresh.
- **A newest build that throws** leaves the widget on what was last committed; an older build will not fill in. `buildWidgetSnapshot` already catches its storage reads, so this needs a formatting failure. Unchanged in effect from before.
- **Which account is current is the hook's job.** The widget module treats the latest `writeWidgetSnapshot` call as the newest calculation. The hook makes that call only after a synchronous current-account and current-pass check, and sign-out bumps the generation; both are tested. A future caller that skipped that check could make another account's figure current.
- **`await refreshWidgetSnapshot()`** resolves when its own build finishes or is dropped. If a newer build superseded it, that one lands a moment later. Only `app/profile/app-security.tsx` awaits it, for sequencing its haptic and analytics.
- The app-closed and launch-window limits in the cold-launch section below are unchanged.

### Not verified

**Independent review.** A separate review of the diff (no access to this reasoning) tried each required property with concrete interleavings and found no correctness bug in the ordering. It confirmed the 13-of-19 failures against `82a45baa` and both hook guards. Its confirmed minor findings were fixed before merge: one vacuous test (the eye-toggle test held its build before the eye was read; replaced), the redundant calculation revision and refresh bump (removed), and the withheld rebuild's bill fields (blanked). Its speculative, older findings are the first three limitations above. Codex and Bugbot reviews on the PR did not run (usage limits).

Source-level only: Jest with a capturing `ExtensionStorage` mock for the JS-to-native calls, and the real hook with mocked Supabase. No widget was rendered on a simulator, and nothing was tried on a physical or release device: the order WidgetKit reloads arrive in, and the two quick reloads on a withhold transition, were not observed. The production OTA manifest was not checked. Any release follows `docs/deploy/ota-safety.md` and needs its own authorisation.

## Re-review — 29 October 2026, `82a45baa`

*(The P2 below is resolved by the section above. Carried over from the reviewer's copy of this document; only the heading changed, from "Latest re-review".)*

**Result: cold-launch invalidation is fixed, but one asynchronous recovery defect remains.** An older widget write can finish after a newer complete calculation and replace its correct amount with the older amount, carrying today's valid day key.

Reviewed clean worktree `/Users/ammad/Downloads/Projects/stash-wt-sts-findings`, HEAD `82a45baa664d3319e257297e56b5b923aa96018c`, branch `fix/weekly-sts-remaining-findings`, against `b6c69d00`. Local `origin/main` remains `165bef0b`; this widget follow-up is on the fix branch. No application code, merge or deployment was changed by this review.

### [P2] A superseded widget write can replace the recovered allowance

**Location:** `lib/widgetSnapshot.ts:478–483`.

The new `withheldVersion` guard correctly rebuilds an in-flight snapshot if the unavailable state changes. However, it does not establish whether that write's calculation inputs have been superseded by a newer calculation. On completion it unconditionally assigns `lastInputs = inputs`, then recursively rebuilds those same old inputs under the current unavailable state. If recovery has already cleared that state, the old amount is published as current.

**Reproduction using the actual widget module and the new suite's capturing native store / deferred streak-read harness:**

1. Complete a normal widget write.
2. Start a £50 widget write, holding its asynchronous build open.
3. Mark this user's bills unresolved and let the unavailable snapshot finish. The widget correctly has no spendable figure.
4. Complete a newer calculation with £12 available, then clear the unresolved-bills state. Verify the native store now contains **£12.00** with today's day key.
5. Release the older £50 build.
6. Actual result: the older write replaces `lastInputs`, rebuilds under the recovered state, and the native store changes to **£50.00**, still with today's valid day key. Expected: it remains **£12.00**.

The tests on the branch cover an old write finishing while the widget remains unavailable, and a single recovery write whose unavailable state changes during its build. They do not cover an old write finishing *after a newer recovery calculation has already been committed*.

**Recommended correction:** track which calculation inputs are current independently of unavailable-state changes. Once a newer calculation supersedes an older request, the older request must neither update `lastInputs` nor commit a snapshot nor recursively retry its obsolete inputs. Refreshes caused by privacy, language or unavailable-state changes should use the newest accepted calculation. Preserve the sign-out/account guards and the immediate cold-start sentinel.

**Regression checks:** the exact sequence above; old writes completing before and after the unavailable rewrite; multiple calculations completing out of order; recovery followed by an eye/language refresh (which must also retain the newer inputs); and sign-out during either build. Verify both the native snapshot and subsequent refresh results so an obsolete `lastInputs` value cannot reintroduce the defect later.

### What now passes

- The original independent cold-launch widget test now passes: the unavailable override writes a neutral snapshot without needing `lastInputs`.
- The new suite models native storage surviving a fresh JavaScript module and verifies unavailable snapshots contain no allowance/account amounts, use the existing unavailable day-key contract and trigger reload.
- The dashboard directly sets the unresolved-bills widget state even when it has no cached Home payload to render.
- Warm-session withholding, the reported dashboard-cache failure, ordinary recovery, sign-out and account-isolation tests pass.
- The original five calculation/record findings remain passing in the focused suites. The outstanding defect is specifically ordering of widget writes around recovery.

### Validation for `82a45baa`

- **28 focused suites / 646 tests passed** (17.976 seconds). Log: `/tmp/weekly-review7-tests.log`.
- **Original independent cold-widget regression: passed.** Log: `/tmp/weekly-review7-widget.log`.
- **New independent recovery-order regression: failed**, expecting £12.00 but receiving £50.00. Test: `/tmp/sts-review5/__tests__/widget-recovery-race.test.ts`; log: `/tmp/weekly-review7-race.log`; temporary configuration: `/tmp/sts-review5/config.cjs`. It reuses the branch's deferred-build/capturing-native-store harness, imports the actual widget implementation, and runs only the additional scenario; the 16 copied suite cases are skipped in this targeted run and passed in the focused run.
- **TypeScript:** `./node_modules/.bin/tsc --noEmit` exited 0; log: `/tmp/weekly-review7-types.log`.
- `git diff --check b6c69d00..HEAD` passed; the application worktree remains clean.

Only this review document and temporary probe/log files were written. These are source-level and mocked-native API checks, not a physical-widget test or verification of a served production OTA. No release action was taken.


## Widget cold-launch fix — branch `fix/weekly-sts-remaining-findings` (after re-review of `b6c69d00` / `165bef0b`)

*(Its "no reviewed finding remains open" was premature: the `82a45baa` re-review above found the write-ordering P2, fixed at the top. The `withheldVersion` re-run described here was replaced by calculation ownership.)*

**Status: the remaining P2 (a cold launch could not invalidate the widget's saved allowance) is fixed in source and regression-tested. With the dashboard cached-allowance fix and R1, R3, R4 and R5 already verified, no reviewed finding remains open in source.** Not merged, not published. No OTA was prepared, published or rolled back. The change is JavaScript only, uses the widget contract every shipped binary already reads, and reaches users only through a separately authorised release.

Branch base: fast-forwarded from `b6c69d00` to `origin/main` `165bef0b` (PR #193; identical source tree) before editing.

### Cause

`lastInputs` in `lib/widgetSnapshot.ts` lives only in the JS module, so a new app session starts without it; the App Group snapshot (UserDefaults) survives the restart. `setWidgetHeroOverride(userId, { unavailable: true })` called `refreshWidgetSnapshot`, which returned without doing anything when `lastInputs` was null. A relaunch that withholds Home's allowance (unresolved bill, no successful pass yet) therefore left the previous session's same-day snapshot, with a valid `dayKey`, on the widget.

A second, smaller race sat beside it: `applyHeroOverride` is applied when a write *starts*, so a write that began before the hero went unavailable could land after the unavailable rewrite and put the number back.

### Change

- **Invalidation without inputs** (`lib/widgetSnapshot.ts`, `refreshWidgetSnapshot`). With no inputs this session and something currently withholding the figure (the hero's unavailable override, the access pilot, or unresolved bills), it now writes `buildUnavailableWidgetSnapshot()` and reloads the widget. That snapshot uses the existing `WIDGET_DAY_UNAVAILABLE` day key, so Swift's `isStaleForDay` draws its neutral "Open Stash" state for the whole tile on every shipped widget binary. It carries no money, no ring, no score or streak and no account pages: nothing is invented, and nothing is read back from the old snapshot (so nothing from whoever wrote it can resurface). Labels are translated, as in every snapshot. With nothing withheld it still writes nothing, as before.
- **No older write can land a number** (`withheldVersion`). Every change to what `applyHeroOverride` reads bumps a counter. A write whose build started under an older value re-runs under the current one instead of committing, so it lands withheld while the hero withholds, and lands the current figure if the hero recovered meanwhile. The sign-out guard (`writeGeneration`, audit R6) is checked first and is unchanged. The sign-out helper is not reused for invalidation: it clears the override that has to stay active.
- **Unresolved bills reach the widget directly** (`setWidgetBillsUnresolved(userId, unresolved)`, per account, like `setWidgetAccessUnavailable`). `hooks/useDashboardData.ts` sets it when a pass fails while a bills-unresolved marker stands (this failure or a persisted one), and from `markHeroStaleIfNewDay` when a pass hung and there is no snapshot to flag. It clears it only in a complete pass, after that pass's widget write has started. This covers relaunches with no cache, where Home shows an error rather than a withheld hero and so never sends the override. Sign-out drops it.
- **The full unavailable rebuild ships no money at all.** Account pages keep their id and label (the widget's Account picker lists them) but their amounts, sublines and colours are blank, and the ring and tone fractions are 0. Before, those pages and the ring still carried the withheld figure; Swift never drew them under the unavailable day key, but they were in the App Group.
- The rest is a refactor with no behaviour change: the write-and-reload step is `commitSnapshot`, shared by both paths, and the chrome labels are `widgetChromeLabels`.

### Before / after (capturing `ExtensionStorage` mock over a native store that survives a module restart)

| Case | Before (`165bef0b`) | After |
| --- | --- | --- |
| Reviewer's repro (`/tmp/sts-review5/__tests__/cold-widget-review.test.ts`, unchanged) | `{"newNativeWrites":0,"newNativeRemovals":0,"reloads":0}`, fails | `{"newNativeWrites":1,"newNativeRemovals":0,"reloads":1}`, passes |
| Cold launch, same-day £38.20 snapshot, Home sends unavailable | Snapshot stands with today's `dayKey` | Replaced by the sentinel (`dayKey: "unavailable"`, no amount anywhere), widget reloaded |
| Cold launch, access pilot or unresolved bills | No write | Sentinel, reload |
| A complete calculation building when the hero goes unavailable (cold or warm, landing after the rewrite) | Lands "£50.00" with today's `dayKey` | Re-runs and lands unavailable |
| Refresh, eye toggle, language refresh, dashboard write while still withheld | (warm only) unavailable | Unavailable, cold or warm; no write since invalidation carries an amount |
| Hero recovers after a complete pass, including while that write is still building | (warm only) new figure | New figure (£12.00, today's `dayKey`), never the old £38.20 |
| Relaunch, no cache, bill unresolved (first pass fails, or hangs after the session read) | Widget keeps the same-day figure; Home shows an error | Dashboard withholds the widget directly |
| Nothing withheld on a cold launch | No write | **Unchanged**: no write |

### Regression tests

New `__tests__/widgetColdLaunchInvalidation.test.ts` (16 tests). Each "launch" is a fresh copy of the module (`jest.isolateModules`) over one native store that survives it. The cold-launch tests never write from the new session before invalidating.

1. Cold launch with a same-day native snapshot and no `lastInputs`: the unavailable override writes the sentinel and reloads. Also: the access pilot and the bills latch, the dashboard's `heroStale` → `resolveHeroFigure` → `widgetHeroOverrideFor` chain, and a cold session that withholds nothing (no write).
2. Warm session: the full unavailable rebuild (no money, account pages kept for the picker, streak still carried).
3. In-flight writes: a cold build that started before the override, a warm build that finishes *after* the unavailable rewrite, and sign-out still winning over an in-flight write.
4. Repeated refreshes, the eye toggle on and off, an unrelated latch releasing, another account's clear, and dashboard writes while still withheld: every native write since invalidation carries no amount.
5. Recovery: through Home's override, with the override clearing while the complete write is still building, and through the bills latch in the hook's order (write, then clear).
6. Account isolation: after sign-out the next account's cold invalidation and recovery never show the previous account's figure or account names; one account's unresolved bills never withhold another's; sign-out drops the latch and the override.

`__tests__/dashboardBillsUnresolvedStale.test.ts` (now 26 tests) covers test 7 through the real hook: the dashboard calls `setWidgetBillsUnresolved('user-1', true)` for the reported same-day-cache case (both rate failures), a first load with no cache, an offline relaunch with the persisted marker, and a pass that hangs after the session read with no cache (new test). It clears only in the recovering complete pass, after that pass's widget write. An ordinary failure with no marker never sets it.

**Run against the unfixed code.**

- New widget suite against `lib/widgetSnapshot.ts` from `165bef0b`: **14 of 16 fail**, including the cold-launch test (`expected 2 native writes, received 1`: only the previous session's write). The 2 that pass are preserved-behaviour guards (nothing withheld; sign-out beats an in-flight write).
- With only the `withheldVersion` re-run disabled: **4 fail**, the two in-flight races and the two recovery races.
- Dashboard suite against `hooks/useDashboardData.ts` from `165bef0b`: **5 of 25 fail** (the reported case ×2, no cache, recovery, offline relaunch). With only the hung-pass call disabled, the new hang test fails (`Number of calls: 0`).

The existing `widgetSnapshot.test.ts` (62 tests) passes unchanged. Nine other dashboard suites' `jest.mock('../lib/widgetSnapshot')` factories gained `setWidgetBillsUnresolved: jest.fn()`, because the hook now imports it. No assertion or expected value in any existing test was changed.

### Validation

- **Focused run: 39 suites, 830/830 passed.** These are the 27 suites from the 29 October re-review, plus the new `widgetColdLaunchInvalidation` and the hero, unavailable-allowance, access, currency, hero-colour and app-security suites that drive the widget: `homePlanHero`, `allowanceUnavailable`, `accessAllowanceOfflineRestart`, `accessProvider`, `accessAllowanceProvider`, `currencyBidi`, `currencyProviderRefresh`, `walletCurrency`, `offlineQueueCurrency`, `safeToSpendColorHero`, `appSecurityBiometricLock`. Log: `/tmp/weekly-review7-focused2.log`.
- **Every suite related to the changed modules** (`jest --findRelatedTests lib/widgetSnapshot.ts hooks/useDashboardData.ts`): **168 suites, 2,963/2,963 passed.** Log: `/tmp/weekly-review7-related3.log`.
- `npm run test:release`: 3 suites, 25/25 passed.
- The new widget suite and `widgetSnapshot.test.ts` pass in randomised order (`--randomize`, including `--seed=12345`).
- **Full Jest run: 1,103 suites passed, 1 skipped, 1 failed (33,146 tests passed).** The failure is the known `__tests__/attributionKeys.test.ts`, which reports `promo:oct2026_free_ending (free-ending-email/index.ts)` missing from the attribution allowlist. Neither file is touched here, and the suite was recorded failing on the untouched `1b631870`. This run came before the last one-line change (a current-account re-check after an `await` in the hook's catch); the 168 related suites and the focused run above were rerun after it. Log: `/tmp/weekly-review7-full2.log`.
- `tsc --noEmit` exits 0 with no output.
- **ESLint on every changed file: 0 errors.** The hook has 7 warnings, the same as at `165bef0b`. `lib/widgetSnapshot.ts` has none. The tests show only the repository's usual `import/first` warnings for jest-mock-before-import.
- `git diff --check` is clean.

### Remaining limitations

- **App closed (unchanged; needs a native release to close).** While the app is not running, the widget can show the last complete figure. It cannot learn about a bill added on another device, by a server job, or a rate that stops converting until the app runs a dashboard pass or renders Home, or until the day rolls over (Swift's `isStaleForDay`), or until the 48 h cutoff. This is the documented freshness limit; the app is not in a position to act.
- **App open: closed by this change.** As soon as the app knows the figure is withheld, the widget is invalidated: when Home renders the withheld hero (cold or warm), and when a dashboard pass fails, or hangs with nothing on screen, while the bills marker stands, even with no cache. A brief window remains at launch, between the process starting and that first render or failed pass. It is the same as any launch.
- **A relaunch whose session read itself never returns.** The app does not know which account it is, so it cannot key the hold. `getSession` reads the locally stored session, so this is a hang in local storage, not the network. The widget then follows the app-closed rule above.
- **The account picker while invalidated from a cold launch.** The sentinel lists no account pages (it carries nothing from the old snapshot), so while it stands, the Edit Widget picker offers "All accounts" only, as it does after sign-out. The next complete write lists them again. A full rebuild (warm) keeps them.

### Not verified

This is a source-level check under Jest of the JS-to-native calls (`set`, `remove`, `reloadWidget`) through a capturing mock, and of the hook with the real cache, inventory and hero resolver. No widget was rendered on a simulator or a release device. That the shipped Swift draws "Open Stash" for `dayKey: "unavailable"` is read from `targets/widget/index.swift` (`isStaleForDay`, body branch) and the existing source-assertion tests, not observed. The production OTA manifest was not checked. Any release follows `docs/deploy/ota-safety.md` and needs its own authorisation.

## Re-review — 29 October 2026, `b6c69d00` / main merge `165bef0b`

*(The widget P2 below is resolved by the section above.)*
**Result: the dashboard cached-allowance defect is fixed; one widget invalidation gap remains.** All five original direct scenarios pass, as does the independent cached-dashboard regression that failed in the preceding review. A separate cold-launch widget test fails: Home can withhold its allowance while the widget retains its prior session's same-day figure.

Reviewed clean worktree `/Users/ammad/Downloads/Projects/stash-wt-sts-findings`, HEAD `b6c69d007aaa3d6e4e68422b05a1227e425c936a`. The current local `origin/main` is merge commit `165bef0bd1d95a94df8856b8eeb32493ecfa92de` (PR #193); `git diff HEAD origin/main` is empty, so its source tree matches the reviewed tree. This supersedes the earlier statement that the fixes were not yet merged. Production OTA contents and device installation were not independently verified. No application code, merge or deployment was performed by this review.

### [P2] A cold launch cannot invalidate the widget's saved allowance

**Location:** `lib/widgetSnapshot.ts:462–478`, particularly `refreshWidgetSnapshot` at `:478`; Home calls `setWidgetHeroOverride` at `app/(tabs)/index.tsx:2452`.

`lastInputs` is a module-local value initialized to null. Only a successful `writeWidgetSnapshot` in the current JavaScript session populates it. `setWidgetHeroOverride(userId, { unavailable: true })` calls `refreshWidgetSnapshot`, but that function does nothing when `lastInputs` is null. Native extension storage survives an app restart; the module-local inputs do not.

Consequently, the newly fixed dashboard failure path does not invalidate a previously saved widget figure on a cold launch:

1. A previous app session writes a successful widget allowance today.
2. The app process ends, leaving the native widget snapshot in extension storage.
3. Relaunch with a cached dashboard and an unconvertible/unreadable required bill. The inventory rejects before a successful widget write; `lastInputs` remains null.
4. Home correctly renders the restored dashboard as unavailable and sends the unavailable override.
5. The widget helper performs **zero native writes, zero removals and zero reloads**. The old snapshot still has today's valid `dayKey`, so the native widget can continue displaying it until a later successful write or the day boundary.

This differs from the documented limitation about bills changing while the app is closed: in this case the app is open, has detected the unresolved bill and has already withheld Home's allowance. It is also not inherently blocked on a native release. Existing JavaScript can invalidate/remove a stored snapshot and request a widget reload without reconstructing a spendable amount.

**Evidence:** a temporary test imports the actual widget module in a fresh session, reuses the repository's capturing `ExtensionStorage` mock, and calls the same unavailable override Home sends without first supplying `lastInputs`. It asserts that native storage is invalidated by a write or removal. The assertion fails; captured counts are all zero. The branch's passing unavailable-widget tests first call `writeWidgetSnapshot`, so they cover the warm-session case only.

**Recommended correction:** make an unavailable override invalidate the native widget independently of `lastInputs`. Use the existing unavailable sentinel or an appropriate clear-and-reload path, retaining user/account safeguards and protection against an older asynchronous write restoring a number. Add a cold-start test with a same-day native snapshot from a prior session, then verify that a later complete calculation restores the widget normally. Do not require successful financial inputs just to tell the widget those inputs are unavailable.

### What is now verified as fixed

- **R1:** onboarding estimates reserve £500 and produce approximately £269.23 weekly in the original fixture; genuine dated bills and estimate expiry retain their tested semantics.
- **R2, dashboard/assistant:** missing conversion and failed bill-table reads no longer restore a current-looking dashboard allowance. The cached payload can remain for balances/activity, but its allowance is marked `heroStale`; the hero resolver returns unavailable. The assistant's unavailable handling remains intact. The widget cold-start exception is above.
- **R3:** duplicated subscription/obligation funding reserves only the remaining £100 in the original £500 bill / £400 pot fixture.
- **R4:** no usable saved allowance means no factual Monday recap; saved-record and late-purchase scenarios remain passing.
- **R5:** saved records are currency-aware and conversion tests retain the $30.625 result instead of $7.
- The new dashboard tests cover same-day cache, existing memory without a persisted cache, null/rejected rates, bill-table failures, recovery, marker persistence across relaunch, queue overlays, timeout fallback and account isolation. A valid 0.8 rate reserves the USD 500 bill as £400 and clears the unavailable state after a complete pass.
- The prior independent cached-dashboard test now passes: the same numerical cached payload is restored with **`heroStale: true`**, so it is no longer presented as current spending permission.

### Validation for this re-review

- **27 suites / 629 tests passed** across two focused runs: 19 suites / 519 tests (14.051 seconds), plus 8 cache/isolation/auth/assistant/Siri suites / 110 tests (3.539 seconds). Logs: `/tmp/weekly-review6-tests.log`, `/tmp/weekly-review6-cache-isolation.log`.
- **Original external cache regression: passed.** Log: `/tmp/weekly-review6-cache.log`.
- **New cold-widget regression: failed.** Test: `/tmp/sts-review5/__tests__/cold-widget-review.test.ts`; temporary configuration: `/tmp/sts-review5/config.cjs`; log: `/tmp/weekly-review6-widget-cold.log`. The test observes the actual JavaScript-to-native API calls through a capturing mock; it does not render a native widget or inspect a physical device. The 62 copied existing widget cases are skipped in this targeted run and passed in the focused suite run above.
- **TypeScript:** `./node_modules/.bin/tsc --noEmit` exited 0 with no diagnostics; log: `/tmp/weekly-review6-types.log`.
- **Diff checks:** `git diff --check 75aa1feb..HEAD` passed; reviewed branch and local main have identical source trees.

Only this review document and temporary test/log files were written. No app code or repository tests were changed. Release-device behavior and the served production OTA remain outside this source-level verification.

## R2 cached-allowance fix — branch `fix/weekly-sts-remaining-findings` (after re-review of `75aa1feb`)

*(Its widget note "the widget follows Home" held only in a warm session; the cold-launch gap is resolved at the top of this document.)*

**Status: R2 is now fixed end to end in source and regression-tested; with R1, R3, R4 and R5 already fixed, all five findings are closed in source.** Not merged, not published. No OTA was prepared, published or rolled back. This change is JavaScript only and reaches users only through a separately authorised release.

### What was still open

The re-review below (P1) found the inventory rejecting an unconvertible required bill correctly, but the dashboard's failed-refresh path then restored the same-day offline cache, computed before the bill existed, without `heroStale`. It also cleared the error. Its helper (`flagIfPlansChangedSince`) checked only for plan changes. The earlier error-path tests mocked the cache as `null`, so they never reached that path.

### Change

- **Classification** (`lib/commitmentInventory.ts`). There is a new `CommitmentSourcesReadError` for a required bill table that cannot be read. `fetchCommitmentSources` now throws it instead of a plain `Error`; its message is unchanged, and a missing table still counts as empty. A new `isUnresolvedCommitmentError(err)` is true for this error and for `CommitmentInventoryIncompleteError`. The dashboard's own subscriptions read now throws the tagged error too. All other read failures are unchanged. When offline, the profile and transaction reads fail first, so ordinary offline behaviour is not affected.
- **Marker** (new `lib/billsUnresolvedMarker.ts`, modelled on `lib/planChangedMarker`). It keeps one timestamp per user: "a refresh at T found required bills it could not cover". It is persisted, so a relaunch that is then offline still knows. It is cleared on `SIGNED_OUT` in `context/AuthContext` and by any successful pass. `snapshotPredatesBillsUnresolved(computedAt, T)` returns true when `computedAt ≤ T`; a snapshot with no `computedAt` also counts as older.
- **Dashboard** (`hooks/useDashboardData.ts`).
  - When a pass fails with an unresolved-bills error, the catch records T before restoring anything. T is held in memory (`billsUnresolvedRef`, keyed by user) and in the marker.
  - `flagIfPlansChangedSince` is now `flagIfAllowanceOutdated`. It applies `heroStale` when the snapshot predates either marker. Both cache-restore paths use it: the catch and the 15 s guard.
  - `markHeroStaleIfNewDay` checks the same marker. It covers the snapshot already on screen when there is no cache, after the hard timeout, and after the 15 s guard.
  - The offline-queue overlay and the FX recompute build on that flagged snapshot, so they keep the flag. A successful pass is the only way to clear it, and its inventory has resolved every bill by construction.
  - Everything in this change is keyed by user id, and the existing generation and current-user checks are untouched.
- **Presentation reused, nothing new drawn.** `heroStale` is the existing "Allowance unavailable / Pull down to retry" hero state. `resolveHeroFigure` maps it to `source: 'unavailable'`, which also hides the pager. Home then sends `{ unavailable: true }` to `setWidgetHeroOverride`, and the widget shows "Open Stash" through the day-key sentinel, which works on every shipped widget binary. Balances, activity and budgets from the cache stay visible.

### Before / after, through the real `useDashboardData` hook

Reviewer's fixture: Monday 19 October, £200 cash, £10 a day 12–18 October, no bill; then a standalone manual USD 500 tuition payment due 25 October with no usable rate.

| Case | Before (`75aa1feb`) | After |
| --- | --- | --- |
| Relaunch with the same-day cache, rate `null` or rejected | £56.10 week / £8.01 day shown as current, £0 reserved, no `heroStale`, `error: null` | Same cached payload, **`heroStale: true`**, hero `unavailable` (£0, no pager, widget "Open Stash"), wallet and activity still shown; no widget write |
| Successful load, then the bill is added and Home refreshes | Cached figure restored as current | Withheld as above |
| Snapshot already on screen and no persisted cache | Snapshot kept unflagged, with "Unable to load your data…" | **Snapshot flagged `heroStale`**, with the error message kept |
| A required bill table cannot be read (`recurring_payments`, `obligations`, `planned_cashflows`, `subscriptions`) | Cache restored as current | Withheld |
| Relaunch, then an ordinary offline failure (in-memory flag gone) | Pre-bill cache restored as current | Withheld (persisted marker) |
| Queued offline expense, 15 s guard, 20 s hard timeout after the flag | Not reached (never flagged) | Stays withheld; the guard really re-reads the cache, and the restored copy is flagged |
| First load ever, no cache | `data: null`, error | Unchanged |
| A failure that is not about bills (transactions read) with a same-day cache | Cache current | **Unchanged**: cache current, no marker written |

**Recovery.** When a valid rate becomes available (0.8, so $500 is £400), the next pass reserves the bill. `upcomingBillsReserve` is £400 and the hero lists `Tuition £400 due 2026-10-25`. £200 of cash cannot cover it, so the daily figure is £0 and the week is not positive. `heroStale` is cleared, the error is null, the marker is removed, and the widget is written once with the complete figure. A later ordinary failure then restores the new cache as current, not withheld. Recovery also works after a hard timeout: the abandoned pass frees the lock and the next pull recovers.

**Account isolation.** One account's marker never withholds another account's figure, and each account's own later failures restore its own cache normally. The owner-checked cache still never serves the previous account's snapshot, flagged or not.

**Widget and assistant.**

- **No fresh widget write.** `writeWidgetSnapshot` runs only after the inventory resolves, and no failing case calls it (asserted).
- **The widget follows Home.** An existing widget snapshot shows the last complete figure until Home renders the withheld hero. At that point the override replaces it with "Open Stash". This is the supported, no-native-change path.
- **Native limitation, which needs a native release.** While the app is not running, the widget can still show the last complete figure. That is the figure from before the app learned of the bill, and it lasts until the app next renders Home, or until the day rolls over, when Swift's `isStaleForDay` blanks it. A bill added on another device or by a server job while the app stays closed is not seen on the widget, which is true of every change today. Closing this would need a native widget change (for example a "computed with complete bills" field the Swift side checks, or background refresh). That is out of scope for an OTA.
- **The assistant is unchanged.** It reads through `loadSafeToSpendInputs`, which rejects, so its explicit "safe-to-spend unavailable" prompt is preserved. It never uses the dashboard cache.

### Tests

New `__tests__/dashboardBillsUnresolvedStale.test.ts` (25 tests) uses the **real** `lib/dashboardCache` over the AsyncStorage mock, not a `null` cache. It covers, in order of the brief:

1. the initial load with a same-day cache;
2. a successful load, then the bill and a refresh;
3. an in-memory snapshot with no cache;
4. null and rejected rates (tests 1 and 2 each run with both);
5. failed reads of four bill tables, a missing table, and a non-bill failure;
6. recovery, including after a hard timeout;
7. the queue overlay, the 15 s guard, the hard timeout and a hung relaunch;
8. no widget write while inputs are incomplete;
9. account isolation and cache ownership.

It also covers the marker and classifier units and the sign-out wiring. User-visible state is asserted through `resolveHeroFigure`, the resolver Home and the widget share, not only through the loader rejecting.

**Run against the `75aa1feb` hook**, with only `hooks/useDashboardData.ts` reverted: **17 of 25 fail**. That includes both reported-case tests, which fail on the missing `heroStale`. The 8 that pass are preserved-behaviour guards and units: first load with no cache, a missing table, the non-bill failure, cache ownership, and the marker and classifier units. With the fix: 25 of 25 pass.

**Pots.** A failed `pots` read is not treated as a bill failure on the dashboard. The dashboard's own pots read, which it needs for balances, fails first as an ordinary failure. Pot money is savings, not a bill, and with pots unread the inventory could only over-reserve.

### Validation (`TZ=Europe/London` via each suite's environment)

- **Focused run: 27 suites, 629/629 passed.** These are the 18 suites from the previous review, the new suite, and the dashboard-cache, stale, sign-out, assistant and Siri suites:
  - `weeklyStsRemainingFindings`, `dashboardStsRemainingFindings`, `commitmentInventory`, `safeToSpendInputsLoader`, `usePlanWeek`, `lastWeekHistory`;
  - `weeklyStsStress`, `weeklySafeToSpend`, `weeklySafeToSpendPace`, `safeToSpend`, `spendPlansEngine`, `balanceHeaderWeekly`;
  - `widgetSnapshot`, `chatNetWorthContext`, `weeklyAiContext`, `otaVerifyBundle`, `otaRelease`, `sentryBootstrapGuard`;
  - `dashboardBillsUnresolvedStale`, `dashboardPlanChangeStale`, `dashboardStaleAcrossMidnight`, `dashboardCacheOwner`, `dashboardCacheOwnerHook`, `offlineDashboardCacheDay`;
  - `authContextTokenRefresh`, `assistantUnknownSafeToSpend`, `siriSafeToSpend`.
- **Every suite that imports the changed modules** (`useDashboardData`, `commitmentInventory`, `AuthContext`): 154 suites, 2,939/2,939 passed.
- `npm run test:release`: 3 suites, 25/25 passed.
- **Full Jest run: 1,102 suites passed, 1 skipped, 1 failed (33,129 tests passed).** The failure is `__tests__/attributionKeys.test.ts`. It also fails with this change's source files stashed, and it compares the attribution allowlist with the server email senders, which this change does not touch. The same suite was recorded failing on the untouched `1b631870`.
- `npx tsc --noEmit` exits 0 with no output.
- **ESLint on the changed files: 0 errors.** The hook's warnings predate this change. The new test shows only the repository's usual `import/first` warnings for jest-mock-before-import.
- No expected value in an existing test was changed.

### Not verified

This is a source-level check under Jest with the real hook, cache, inventory and hero resolver. It is not a simulator or release-device check of the "Allowance unavailable" hero or the widget's "Open Stash". The production OTA manifest was not checked. Any release follows `docs/deploy/ota-safety.md` and needs its own authorisation.

## Re-review — `75aa1feb` (`fix/weekly-sts-remaining-findings`)

*(Resolved by the section above.)* **Result: four findings are fixed in the tested scenarios; R2 remains incomplete when a cached dashboard exists.** The original direct reproductions now behave correctly, but an additional dashboard-hook test exposes a path that restores an unsafe-looking allowance after the loader correctly rejects an unresolved bill.

Reviewed clean worktree `/Users/ammad/Downloads/Projects/stash-wt-sts-findings`, HEAD `75aa1febadd417bdd2f40d352837eeaa1930b58c`, branch `fix/weekly-sts-remaining-findings`. The substantive fix commit is `be1fb9fb`; the branch also merges current local `origin/main` (`eb2859ea`). This is the fix branch, **not** the release checkout, which still points at `1b631870`. No application changes, merges or deployments were made during this review. Only this review document and temporary test/probe files were written.

### [P1] R2 remains open for a same-day cached allowance

**Location:** `hooks/useDashboardData.ts:1611–1618`, particularly restoring the cache through `flagIfPlansChangedSince` and then calling `setError(null)`. The helper at `:187–189` checks spend-plan changes, not unresolved bill coverage. The new `CommitmentInventoryIncompleteError` from `lib/commitmentInventory.ts` reaches this existing catch path.

The new inventory loader correctly rejects a required bill whose currency cannot be converted. However, if the dashboard has a same-day cached result from before the bill existed, its catch handler restores that result without setting `heroStale`, then clears the error. The displayed allowance still reserves nothing for the newly known bill and is presented as usable. Returning a complete *old* snapshot does not establish that it covers the user's *current* required payments.

This is a remaining part of R2's end-to-end incomplete-data policy, not a failure of the new loader assertion. The implementation notes explicitly list unflagged same-day cache restoration as a limitation; it still prevents closing R2 as fully fixed.

**Reproduction through the real dashboard hook:**

1. Load the existing Monday fixture successfully with £200 wallet, £10 spent on each of 12–18 October, and no required bill. Retain that dashboard payload as the user's same-day cache.
2. Add a standalone manual USD 500 tuition payment due 25 October to the mocked database rows; make its exchange-rate lookup return null.
3. Load the real `useDashboardData` hook again, returning the earlier payload from its cache dependency.
4. The inventory throws as intended, but the hook returns the cached **£56.10 weekly** / **£8.01 daily** allowance, **£0 bill reserve**, **no `heroStale` flag**, and **`error: null`**.

The added external regression assertion that the result must either be unavailable or marked stale fails. The branch's existing error-path tests all mock the cache as null, so they do not cover this normal returning-user path.

**Recommended correction:** when required commitment coverage is unresolved, preserve unrelated cached dashboard content if useful, but explicitly mark its allowance unavailable/stale and ensure all restore paths preserve that state. Apply this to both cached restoration and an already displayed in-memory snapshot. Clear the state only after a successful complete calculation. Avoid clearing the only error indicator while leaving the old spending permission presented as current. Check widget freshness behavior under the same failed refresh as well.

**Required regressions:** successful load followed by a newly added unconvertible bill; first load with same-day cache; refresh with existing in-memory data; null and rejected FX lookups; and recovery when a valid rate becomes available. Assert stale/unavailable presentation as well as the absence of a new widget write.

### Verified fix status

| Finding | Review result | Evidence |
| --- | --- | --- |
| R1 — estimate at plan boundary | **Fixed in tested scenarios** | Original standalone probe now reserves £500 and returns £269.23 weekly. Added tests retain real dated-payment boundaries and estimate expiry. |
| R2 — failed conversion | **Partly fixed; cached path still open, P1** | Original loader probe now rejects with `CommitmentInventoryIncompleteError`; no-cache dashboard tests and assistant unavailable handling pass. The same-day-cache reproduction above fails. |
| R3 — duplicate bill loses pot funding | **Fixed in tested scenarios** | Original probe reserves £100 rather than £500. Combined duplicate/pot tests cover full funding, weekly occurrences, shared pots and finite BNPL. |
| R4 — no-record historical recap | **Fixed for the reported fallback** | Without a saved allowance, baseline, refund and transfer probes now return no recap. Saved-record and late-purchase tests pass. |
| R5 — currencyless stored allowance | **Fixed in tested scenarios** | Records are currency-tagged; mismatched/legacy entries are rejected. Conversion helper and dashboard tests produce $30.625, displayed as $30.63, rather than $7. CurrencyContext calls the conversion helper after balance conversion. |

The earlier month-boundary history read, planned-day cash cap and subscription-settlement tests remain passing. The saved record still represents the last observed allowance on this device, with the previously documented limits around unlogged assumptions; this review does not turn it into a full historical accounting system.

### Validation for `75aa1feb`

- **18 focused suites / 494 tests passed** in one run (12.093 seconds), including the five-finding tests, real dashboard hook tests, weekly-plan hook, chat context, existing weekly engine, widget and release-script tests. Log: `/tmp/weekly-review5-tests.log`.
- **One additional external regression test failed** on the same-day cached-allowance case. It copies the branch's dashboard test harness, uses the actual dashboard/inventory implementations, and supplies the preceding successful payload through the existing mocked cache dependency. Test: `/tmp/sts-review5/__tests__/cache-review.test.ts`; configuration: `/tmp/sts-review5/config.cjs`; evidence: `/tmp/weekly-review5-cache.log`. The seven copied original test cases are skipped in this targeted run; they passed in the 494-test run.
- Original direct reproduction script retargeted to this branch: `/tmp/weekly-review5-probes.cjs`. Its R2 call now reports the expected rejection rather than continuing with a zero reserve.
- `git diff --check origin/main...HEAD` passed. Final HEAD and clean application worktree were verified after testing.

The external test initially required temporary Jest configuration adjustments to reuse the worktree's preset and manual mocks; the final reported failure is the application assertion above, not a test-environment failure. No test files were added to or changed in the application worktree.

This review does not independently verify a production OTA or a release-device installation. The reviewed fixes were found on their feature branch; no release action was performed.

## Fixes for R1–R5 — branch `fix/weekly-sts-remaining-findings` (off `1b631870`)

**Status (first pass, `be1fb9fb`): R1, R3, R4 and R5 fixed; R2's cached-dashboard path was still open (see the re-review above, fixed in the section at the top). Not merged, not published.** No OTA was prepared, published or rolled back. The fixes change what users see (bill reserves, the Monday line, the unavailable state), so they reach users only through a separately authorised release from main.

Worktree: `/Users/ammad/Downloads/Projects/stash-wt-sts-findings`, base `1b631870` (the reviewed release commit, equal to `origin/main` when work started). The month-boundary history read from PR #190 is unchanged: on Monday the missing previous-week days are still read, and a failed read still means no Monday line.

### Summary

| Finding | Status | Before (`1b631870`) | After |
| --- | --- | --- | --- |
| R1 — end-date onboarding estimate | **Fixed** | £0 reserved, £538.46 a week | £500 reserved, £269.23 a week |
| R2 — bill with no exchange rate | **Fixed** (one shared fail-closed policy; cached/in-memory half fixed after the `75aa1feb` re-review) | Loader resolves with the bill excluded; £0 reserved; fresh dashboard figure and widget write | Loader rejects with `CommitmentInventoryIncompleteError`; no fresh figure anywhere, and an older cached or on-screen allowance is withheld (`heroStale`) |
| R3 — duplicate bill loses pot funding | **Fixed** | £500 more reserved | £100 more reserved |
| R4 — no-record Monday recap | **Fixed** (the fallback is removed, not adjusted) | £24.50 kept, then £10.50 over after a £100 card refund or a paired transfer | No line without a saved allowance; with one, £24.50 kept in every case |
| R5 — saved allowance has no currency | **Fixed** | $7 kept | Convert: $30.625, shown as $30.63; relabel or untagged record: no line |

### R1 — onboarding estimates dated at the plan end

**Change.** `lib/commitmentInventory.ts` marks a planned cashflow whose `origin_key` starts with `weekly-plan:estimate:` as a `windowEstimate`. Its date is the last day of the plan window it covers, not a payment date. `rawCommitmentOccurrences` reserves a window estimate in any window that reaches that day, including a window whose exclusive end is that day. The standard engine's payday and stretch horizon are such windows. An ordinary dated bill, obligation or planned expense on that day keeps the exclusive boundary and stays in the next window. Expiry is unchanged: `pendingCashflows` drops an estimate the day after its date. Weekly-plan Home already included the end date, so both paths now reserve the same estimate.

**Evidence.** The reviewer's fixture (19 October; irregular income; £1,000 wallet and cash; 13-day horizon; £500 estimate dated 1 November) through the real `loadSafeToSpendInputs`:

- Before: £0 reserved; £538.46 a week.
- After: £500 reserved; £269.23 a week. The probe `/tmp/weekly-review2-probes.cjs`, pointed at this worktree, prints `reserve: 500, weekly: 269.2307…`.
- Both paths reserve £500 on 19 October, 20 October and 1 November. The standard engine reserves £0 on 2 November.
- A non-estimate planned row dated 1 November in the same stretch fixture still reserves £0. In budget mode, an obligation and a dated planned row on payday still reserve £0. An estimate on that payday reserves £500.
- Hook parity: a 28-day plan with the estimate at its end date gives Home £700 left and £25 a day. The standard loader over the same rows gives a £500 reserve and £25 a day.

**Limitation.** The rule applies to every `weekly-plan:estimate:` row, including vNext `bill-est:` rows, which can carry a bill's own assumed date. Such a row dated exactly on a window's exclusive end (payday, or the stretch horizon end) is now held for that whole window rather than from the next one. Example: an estimated £800 rent dated on a 1 November payday is held from 20 to 31 October as well. This is conservative and matches weekly-plan Home, which includes its end date. It is a visible drop in the figure for those rows. The two paths use different spreading windows: the engine's stretch horizon rolls, while Home uses a fixed end date. Their daily figures therefore agree on creation day and drift afterwards, as they did before. Only the reserved bills are now identical.

### R2 — failed currency conversion

**Change.** There is now one incomplete-data policy, `assertCommitmentsResolved` in `lib/commitmentInventory.ts`. A required bill excluded as `needs_exchange_rate` is unknown, not zero. The same applies to a subscription that the plan path cannot convert.

- `loadCommitmentInventory` now rejects with `CommitmentInventoryIncompleteError` instead of returning an inventory without the bill. Null and rejected rate lookups behave the same.
- The standard loader and every `loadSafeToSpendInputs` consumer reject, as they already do when a bill table cannot be read. These consumers include the assistant, audit, calendar, goal coach, plan sheet, Solon and export.
- The dashboard takes its existing failed-read path. It shows the last complete cached snapshot, flagged stale when that snapshot is from an earlier day, or else the error message. It writes no widget snapshot, so the widget keeps its last complete one.
- Weekly-plan Home uses the same assertion and shows its error state, as before.
- `hooks/useChatContext.ts` previously treated any bill failure as "subscriptions only". It now withholds the figure, and the prompt says safe-to-spend is unavailable without giving a number.

**Evidence.** GBP home currency; standalone manual USD 500 bill due 25 October:

- Before: the loader resolved to `commitments: []` with one `needs_exchange_rate` exclusion; £0 was reserved. Through the real dashboard hook, the hero still produced a fresh figure with `upcomingBillsReserve: 0`.
- After, with the rate lookup returning null or rejecting: `loadCommitmentInventory`, `loadSafeToSpendInputs` and `loadSafeToSpend` reject. The dashboard hook returns `data: null` with "Unable to load your data…", and `writeWidgetSnapshot` is not called.
- After, with a valid rate of 0.8: £400 is reserved, the hero's bill list shows `Tuition £400 due 2026-10-25`, and the widget is written.

**Limitations.**

- The failure is deliberately coarse, and wider than one bill:
  - `lib/exchangeRates.ts` caches a rate for only 15 minutes, in memory and on disk. Expired rates are dropped and not used as a fallback.
  - `recurring_payments` is read without an active filter, so any foreign row counts, whatever its date.
  - Fully offline, the dashboard's other reads already fail, so offline behaviour is unchanged.
  - What is new: while the device is online but the rate service is down or failing for more than 15 minutes, a user with any foreign recurring row loses fresh dashboard figures. With no same-day snapshot they see the error message.
  - Before this change, that bill was silently priced at £0.
  - A last-known-rate fallback, or a narrower "hero unavailable, rest of dashboard live" state, is the follow-up.
- ~~A restored same-day cache is shown without a stale flag, as for any other failed read.~~ Fixed after the `75aa1feb` re-review: it is now withheld (`heroStale`); see the section at the top.
- Any unconverted required bill fails the load, even one due after the current window.
- **Separate, pre-existing gap, not changed here:** the standard engine skips foreign-currency *subscriptions* entirely (`listUpcomingBills`, documented). Weekly-plan Home converts them. This differs from R2's reproduction, which uses a recurring payment. Recorded as a follow-up.

### R3 — subscription/obligation deduplication keeps pot funding

**Change.**

- Reconciliation still drops the duplicate obligation, but its `associated_pot_id` now moves to the surviving subscription (`CommitmentInventory.subscriptionFunding`, keyed by `subscriptionCommitmentId`).
- Pot allocation is now one shared function, `allocatePotFunding`: earliest due first, each pot spent once. The engine runs it once over the subscriptions' own walk and the other commitments' occurrences together (`listWindowBills`).
- The subscription walk is unchanged, including charge-day settlement, finite BNPL installments and the foreign-currency rule. Weekly-plan Home applies the same link through `withSubscriptionFunding` before its combined allocation.
- Engine subscriptions now carry an optional `id`, and the assistant's subscription read selects `id`.

**Evidence.** Monthly Rent of £500 due 25 October, duplicated as an obligation with a pot holding £400; £600 wallet:

- Before: £500 reserved.
- After: £100 reserved by both the standard engine (through the real loader) and Home.

Combined cases, asserting the remaining cash reserve:

| Case | Reserve |
| --- | ---: |
| Fully funded (£500 in the pot) | £0, with no bill line |
| Weekly £100 duplicate with £150 in the pot (occurrences on 21 and 28 October) | £50 (one £50 line on 28 October) |
| Pot shared with another obligation (£450 covers £100 Council tax on 22 October first, then Rent on 25 October) | £150 |
| Finite BNPL, 2 of 3 £50 installments left, £60 in the pot | £40 |
| Duplicate with no pot | £500, as before |

The Home hook test covers the same rows: £1,100 left from £1,200.

**Limitation.** If two duplicate obligations of one subscription name different pots, only the first link is kept. A caller that loads subscriptions without `id` falls back to list position. Both paths receive the same array, so that position is consistent. A duplicate of a foreign-currency subscription is still dropped while the engine skips the subscription itself. This is the pre-existing foreign-subscription gap noted under R2.

### R4 — Monday recap without a saved allowance

**Change.** The fallback is removed. `deriveLastWeekResult` (`lib/safeToSpendTrend.ts`) no longer reconstructs Sunday's cash from today's liquid cash minus gross positive rows; `inflowToday` is deleted. The line is stated only from evidence about last week. The allowance is the total recorded during that week, in the current currency. Spending comes from last week's transactions, so a late-logged purchase still counts and PR #190's missing-history read still applies. With no usable record there is no Monday line.

**Evidence.** Monday 19 October; monthly cadence; next payday 1 November; no budget; £200 cash; £10 a day from 12 to 18 October:

- Before, with no record: £24.50 kept. After a £100 credit-card refund with unchanged cash, £10.50 over. A paired £100 current-account transfer gave the same result. Through the dashboard hook, with no linked cash account: £9.03 over.
- After, with no record: no line in the baseline, refund and transfer cases. The dashboard hook gives `lastWeek: null`.
- After, with Sunday's saved £94.50 allowance: £24.50 kept in the baseline and after a refund, a transfer or a Monday balance edit from £200 to £400. A £30 purchase logged late for last week gives £5.50 over. Through the dashboard hook, £24.50 kept before and after the refund, and last week's record is preserved when today's is written.

**Limitation.** This trades a wrong line for no line. The Monday line now appears only on a device that opened the dashboard during the previous week after receiving this code. It does not appear on a new device or after storage loss. The record is still the *last observed* allowance, and unlogged days still use today's assumed pace (both pre-existing, documented in `lib/weekAllowanceRecord.ts`). Server-side persistence of the completed week would make the line available on every device. That is separate product work.

### R5 — saved allowances carry their currency

**Change.**

- `lib/weekAllowanceRecord.ts` entries now store `currency`. `rememberWeekTotal` requires one, and `recordedWeekTotal(record, weekStartDay, currency)` returns a total only for the matching currency.
- Records written before this change have no currency and are never read, because their denomination cannot be proven. The next dashboard load of that week replaces such a record with a tagged one.
- The currency switch's Convert path (`context/CurrencyContext.tsx`) calls `convertSavedWeekTotals` after the balances and transactions convert. It rescales entries in the old currency at the same rate. It never throws; if it cannot run, the entries stay in the old currency and are unread.
- "Keep Original" (relabel only) leaves the entries in the old currency, so they are unread.
- The dashboard reads and writes the record in its home currency.

**Evidence.** Sunday's saved £94.50; £70 spent last week; conversion from GBP to USD at the test rate 1.25:

- Before: the raw 94.50 was read as dollars, giving **$7 kept**.
- After Convert, through AsyncStorage: the record reads $118.125 and the recap is **$30.625**, shown as **$30.63**. The same result comes through the real dashboard hook with a USD profile and converted transactions.
- After a relabel-only switch, or with an untagged legacy record: no line. A GBP record is never subtracted from USD spending.

**Limitation.** A recap is lost once for users whose last-week record predates this change and was not rewritten that week. If the device's record write fails during Convert, that week's line is withheld rather than converted. A switch whose rate is exactly 1 converts nothing (the app skips the Convert offer), so the old entries stay unread. The dashboard re-reads the record just before writing today's total, so a Convert that runs mid-load is not undone, except in the few milliseconds between that read and the write. In every one of these cases the line is withheld; no wrong figure is shown.

### Tests

New:

- `__tests__/weeklyStsRemainingFindings.test.ts` (23 tests). Covers R1–R5 through `loadSafeToSpendInputs` / `loadCommitmentInventory` / `loadLastWeekResult` with a fake database client, compared with the weekly-plan Home allocation. R5 also goes through AsyncStorage and the conversion helper.
- `__tests__/dashboardStsRemainingFindings.test.ts` (7 tests). Covers R2 (null, rejected and valid rates) and R4/R5 (no record, saved record with a Monday refund, wrong-currency and untagged records, converted record) through the real `useDashboardData` hook, including the widget write.

Added to existing suites:

- `__tests__/usePlanWeek.test.ts`: R1 and R3 parity between the real hook and the real standard loader.
- `__tests__/chatNetWorthContext.test.ts`: the assistant prompt's unavailable state, plus a source guard.

**Run against the original source.** The new tests were run on an untouched `1b631870` worktree, with no-op stand-ins for the two new helpers. **16 of 23 and 5 of 7 fail there** with the values in the tables above. The tests that pass on the original are the preserved-behaviour guards: estimate expiry, the dated-bill boundary, a valid rate, a duplicate with no pot, the saved-record cases and the converted-record dashboard case.

**Changed expectations, and why.** These existing tests asserted a Monday line without any saved allowance, which is the fallback R4 removes:

- `weeklyStsStress` "P2: still speaks with the whole week loaded" and "P2: income that arrives on Monday" now pass the week's recorded total. The income case also asserts there is no line without a record.
- "P3: matches the reconstruction" now compares the recorded result with yesterday's own week when nothing changed. It also asserts that there is no line without a record.
- The `weekAllowanceRecord` unit tests pass a currency.
- `__tests__/lastWeekHistory.test.ts` passes the Sunday total recorded over the whole week. It also gains a test showing that the history read still matters: with the same record and only 1 November loaded, the line would say "kept".
- `weeklyAiContext`'s source guard now expects the assistant's conditional weekly line.

No expected bill or allowance value was changed to accept a wrong result.

**Results** (all with `TZ=Europe/London`):

- Baseline before any change: the 14 focused suites, **439/439** passed.
- After: those 14 suites plus the two new suites and the updated `chatNetWorthContext`, **17 suites, 481/481** passed.
- `npx tsc --noEmit` is clean.
- ESLint on the changed files: no errors. The new test files show only the repository's usual `import/first` warnings for jest-mock-before-import.
- `npm run test:release`: 3 suites, 25/25 passed.
- Full Jest run: 1,101 suites passed, 1 skipped, and 1 failed. The failure is `__tests__/attributionKeys.test.ts`, which also fails on the untouched `1b631870` (the server-sender allowlist; unrelated). In the first full run, `splitNotifyRow.test.tsx` timed out once under parallel load; it passes alone and in the second full run.

### Not verified

This is source-level verification with the real loaders, hooks and storage helpers under Jest. It is not a simulator or release-device test, and it does not cover the visual Monday line, the dashboard error/stale presentation or the widget. The production OTA manifest was not checked.

Before any release, follow `docs/deploy/ota-safety.md`:

- `ota:prepare` / `ota:publish` only;
- `npm run test:release`;
- a native-runtime compatibility check;
- a compatible release-device test.

The changes are JavaScript only: no `app.json`, `eas.json`, native or widget Swift changes.

### Follow-ups recorded, not done here

- Standard engine: convert foreign-currency subscriptions, matching weekly-plan Home, or fail them closed like R2, instead of skipping them.
- A narrower "safe-to-spend unavailable" hero state for the no-cache case, so that a missing exchange rate does not take the whole dashboard onto its failed-read path. With a cache or an on-screen snapshot this now exists (`heroStale`); a first load with no cache still shows the error.
- Server-side persistence of each completed week's allowance, so that the Monday line works on a new device and after storage loss.

## Previous re-review — `1b631870` (PR #190)

**Result: no new actionable defect identified in the missing-history change; the five previously reported issues remain open or partially fixed.** This commit completes the historical transaction fetch for the original month-boundary finding. It does not address R1–R5 from the two preceding re-reviews.

Reviewed clean release checkout `/Users/ammad/Downloads/Projects/stash-wt-ota-weekly`, HEAD `1b631870799f3d3d09d42ea181a71beca834c284`, against `476a5d94`. The intervening changes are the PR #188 release note and PR #190's missing-history loader, dashboard wiring, date helpers and regression tests. Local `origin/main` also points to this commit. No application code or deployment was changed; only this review document was updated.

### The month-boundary fix is verified

`loadLastWeekResult` (`lib/safeToSpendInputs.ts:385–413`) now reads the missing transaction interval from the preceding week's start up to the dashboard's existing lower bound. The upper bound is exclusive, so the two windows do not overlap. It reconstructs yesterday with the combined transaction history before producing the recap. The dashboard calls this loader at `hooks/useDashboardData.ts:1267–1270`.

The four added tests verify:

- For Monday 2 November, the extra query covers 26 October through the start of 1 November. The original fixture now reports approximately **£121 over**, matching a calculation supplied with full history from the outset.
- A failed extra read yields no recap rather than presenting missing spending as money kept.
- No extra query occurs when the preceding week is already covered.
- No extra query occurs on Tuesday.

This closes the original history-coverage behavior that was previously only suppressed. It does not make the remaining reconstruction assumptions accurate, and it does not change the bill inventory.

### Previously reported issues, rerun on this commit

| Finding | Status | Current reproduction |
| --- | --- | --- |
| R1 — onboarding end-date estimate omitted | **Open, P1** | The £500 rent estimate still reserves £0 and produces £538.46 weekly instead of £269.23. |
| R2 — required bill dropped after FX lookup failure | **Open, P1** | A USD 500 bill with no conversion rate still produces an empty commitment list and £0 reserve. |
| R3 — duplicate bill loses pot funding | **Open, P2** | A £500 bill with £400 already in its linked pot still reserves another £500 instead of £100. |
| R4 — no-record Monday recap counts non-cash credits | **Partly fixed; fallback still open, P2** | Without a saved allowance, a £100 card refund with unchanged liquid cash still changes £24.50 kept to £10.50 over. With the saved record, the fully logged fixture stays at £24.50 kept. |
| R5 — saved allowance lacks currency | **Open, P2** | The deterministic GBP-to-USD conversion fixture still reports $7 kept instead of $30.63. |

These are reverified existing findings, not five new defects introduced by PR #190. Their explanations, source locations and recommended corrections are retained in the review sections below.

### Validation for `1b631870`

**14 focused suites / 439 tests passed** in one run (12.091 seconds), including all 13 prior suites and the new `lastWeekHistory.test.ts`. Log: `/tmp/weekly-review4-tests.log`.

The missing-history tests use a fake database client to check the actual loader's query boundaries and behavior; they are not production database tests. The existing standalone reproductions were rerun against the latest TypeScript source with `TZ=Europe/London`: `/tmp/weekly-review2-probes.cjs` and `/tmp/weekly-review3-record-probes.cjs`. They reproduce the R1–R5 results above. No new actionable regression was found in the inspected PR #190 diff.

Final HEAD and the clean application worktree were checked after validation. This review does not independently verify the production OTA manifest or release-device behavior. No update was prepared, published or rolled back.

## Previous re-review — `476a5d94` (PR #188)

**Result: the persisted recap is an improvement, but this is not a clean review.** One new currency defect was reproduced. The three bill-reservation findings R1–R3 below remain unchanged. R4 is fixed for the tested fully logged week when a saved allowance exists, but still reproduces when that record is absent.

Reviewed clean release checkout `/Users/ammad/Downloads/Projects/stash-wt-ota-weekly`, HEAD `476a5d9499e79c75a9dd9753498f983ac7e758a0`, against `6af811d1`. The change adds a two-slot, per-user AsyncStorage record of the latest weekly allowance observed on this device and uses it as Monday's historical allowance. It does not modify the commitment inventory or its standard-engine reservation boundaries. No application code or deployment was changed; this document is the only workspace edit made by this review.

### R5. [P2, new] Persisted weekly allowances have no currency

**Locations:** `lib/weekAllowanceRecord.ts:22–25`, `:33`, `:55–57`; subtraction at `lib/safeToSpendTrend.ts:212–214`.

The record stores only a week-start day and a numeric total, under a key containing the user ID. A currency change neither converts nor invalidates this record. The app's Convert flow does convert historical manual transactions (`context/CurrencyContext.tsx:581–601`), so the Monday calculation can subtract spending in the new currency from an allowance in the old currency. The UI then formats the result in the current currency (`components/BalanceHeader.tsx:914`).

**Reproduction using the actual engine and recap functions:**

1. Use the existing monthly-cadence fixture: no monthly budget, £10 spending on each day from 12–18 October, next payday 1 November, no bills or goals.
2. On Sunday 18 October at 09:00, with £210 cash and the six earlier transactions, the weekly total saved is **£94.50**.
3. On Monday, £200 cash and £70 historical spending produce **£24.50 kept** with that record.
4. Convert GBP to USD at a fixture rate of **1.25**: cash is $250 and the seven historical transactions become $12.50 each. The storage lookup still returns the raw number 94.50.
5. Actual recap: **$7 kept** (94.50 − 87.50). Correct conversion of the recorded outcome: **$30.625**, displayed as **$30.63** (118.125 − 87.50).

The rate above is a deterministic test input, not a claim about market exchange rates.

**Recommended change:** persist the denomination with the allowance and require a matching currency before using it. Either convert both sides consistently under the app's currency-switch contract or invalidate/suppress an incompatible historical result. Define how legacy records without a currency are handled rather than assuming they are in the current currency.

**Regression checks:** save a record, run the currency-conversion data changes, reload storage and derive the Monday result. Cover both Convert and any relabel-only flow; verify there is no mixed-denomination subtraction. A test of the arithmetic alone will not prove storage and currency-switch integration.

### Status of the preceding review's findings

| Finding | Latest status | Reverified evidence |
| --- | --- | --- |
| R1 — end-date onboarding estimate omitted | **Open, P1** | £500 estimate still reserves £0; standard weekly amount remains £538.46 instead of £269.23. |
| R2 — missing exchange rate drops required bill | **Open, P1** | A USD 500 bill with a null conversion rate still resolves as an empty inventory and a successful £0 reserve. |
| R3 — duplicate bill loses pot funding | **Open, P2** | Matching £500 subscription/obligation with £400 pot funding still reserves £500 rather than £100. |
| R4 — Monday credits rewrite the recap | **Partly fixed, P2 remains on fallback** | With the saved £94.50 allowance, a £100 card refund leaves £24.50 kept unchanged. Without a record, the same refund still changes £24.50 kept to £10.50 over. |
| R5 — currency mismatch in persisted allowance | **New, P2** | Converted spending is subtracted from an unconverted saved allowance; $7 is reported instead of $30.63. |

The no-record fallback is a reachable product path: first Monday after this update, a device that did not open the prior week, storage loss/failure, or a different device. It still uses the gross-positive-credit reconstruction. The code's documented acceptance of this fallback does not make the result historically accurate. The checked-in statement that the original recap finding is “complete” is therefore too strong.

### What the new record fixes, and its limits

- In the fully logged fixture, the saved record preserves £24.50 kept after a Monday cash edit from £200 to £400, a £100 card refund, or addition of a £100 future bill.
- The added regression test confirms a late-logged £30 historical purchase still reduces the recorded result by £30.
- Record rotation retains the previous week when the current week is first written; the tests for same-week replacement and invalid values pass.
- This saves the **last observed allowance**, not an immutable completed-week result. It still depends on reconstructed spending, present-day subscription classification and unlogged-day assumptions. The source explicitly acknowledges the last-observation and unlogged-pace limitations. These are not being reported here as newly introduced defects, but they limit the claim that the completed week is frozen.
- No-record, incomplete-history and changed-currency cases need explicit behavior before this can be described as a reliable historical result on every device.

### Validation for `476a5d94`

**13 focused suites / 435 tests passed** in one run (12.065 seconds), including the new record tests and all 13 suites used for the previous review. Log: `/tmp/weekly-review3-tests.log`.

Reproductions ran against the actual source with `TZ=Europe/London`: `/tmp/weekly-review2-probes.cjs` rechecked R1–R4; `/tmp/weekly-review3-record-probes.cjs` checked the saved-record path and R5. The latter derives Sunday's saved numeric allowance from the engine and passes it through the same recap API the dashboard uses; it does not exercise AsyncStorage or the currency UI itself. The missing currency metadata and missing conversion/invalidation integration were verified by source inspection.

Source HEAD and clean application worktree were checked again at the end. This is not verification of the production OTA manifest or a compatible release-device installation. No update was prepared, published or rolled back.

## Previous re-review — `6af811d1` (PRs #186 and #187)

**Result: further changes are needed.** The original planned-day overstatement is fixed, incomplete-history recaps are suppressed, and the shared commitment inventory is now wired into the standard and weekly-plan paths. Four reproduced issues remain below. The previous review is retained after this section as historical evidence; its statement that the inventory is absent no longer describes the latest source.

Reviewed clean release checkout `/Users/ammad/Downloads/Projects/stash-wt-ota-weekly`, final HEAD `6af811d11ed782e941bf25076b006129fc953069`, against `96ff4c5d`. This includes the weekly fixes in `c9d13c0f` and commitment changes in `493bd6b9` / `8da04c6a`. The latest commitment merge was included when it became available during this review. No application code or release was changed. Only this review document and temporary reproduction/log files were written.

### R1. [P1] Onboarding estimates at the end date are not reserved by the standard engine

**Location:** `lib/safeToSpend.ts:1206–1210`; the same exclusive-boundary issue applies at `:1283–1286` in budget mode. Estimate identity is lost when `lib/commitmentInventory.ts:388–391` turns a planned estimate into an ordinary dated occurrence.

Onboarding deliberately stores undated rent/bill estimates at the plan end date. That date identifies the window the estimate covers, not proof the payment happens after the window. See `lib/plan/planPersist.ts:243–263` and `lib/plannedCashflows.ts`. The standard engine now loads these rows but uses an exclusive horizon end. On the day the plan is created, the estimated bill sits exactly on that boundary and is omitted. Weekly-plan Home includes the end date using `afterEnd`, so the supposedly shared inventory still produces different protection across surfaces.

**Reproduction:** 19 October 2026; irregular income, no income/budget, £1,000 wallet and liquid cash, 13-day horizon ending 1 November; one pending £500 rent estimate with `origin_key: weekly-plan:estimate:rent`, dated 1 November. No transactions, pots or other bills.

| Result | Actual | Required for that accepted plan |
| --- | ---: | ---: |
| Standard engine bill reserve | £0 | £500 |
| Standard weekly allowance | £538.46 | £269.23 |
| Weekly-plan occurrence reserve | £500 | £500 |

**Recommended change:** retain the distinction between a window estimate and an actual payment date. Reserve accepted estimates throughout their intended window, including on the first day. Define shared window semantics for both callers without indiscriminately moving every real payday bill into the preceding cycle.

**Regression checks:** build inputs from the actual onboarding persist shape; compare standard engine, widget/assistant inputs and weekly-plan Home on creation day, the following day and estimate expiry. Include dated bills that genuinely fall on payday so the correction does not change their semantics accidentally.

### R2. [P1] A failed currency conversion silently removes a known bill

**Location:** `lib/commitmentInventory.ts:531–536`, with exclusion at `:358–359`. Consumers include `lib/safeToSpendInputs.ts:423`, `hooks/useDashboardData.ts:943` and `hooks/useChatContext.ts:435`.

`fetchCommitmentRates` catches rate lookup failures. `reconcileCommitments` then excludes a foreign recurring payment with `needs_exchange_rate`, and `loadCommitmentInventory` returns successfully. The standard callers pass the incomplete inventory into the engine without checking this exclusion. Weekly-plan Home explicitly rejects the same condition (`hooks/usePlanWeek.ts:278–280`). Consequently a network/rate failure can turn a known mandatory cost into spendable cash on one surface while the other reports an error.

**Reproduction:** GBP home currency; standalone manual recurring payment for USD 500 due 25 October; rate provider returns `null`. Calling the real loader with supplied source rows resolves to an empty commitment list and one `needs_exchange_rate` exclusion. The standard engine reserves £0. In the £1,000-cash, 19-October fixture it still offers £538.46 this week. The correct conversion amount is unknown; £0 is not a valid substitute.

**Recommended change:** make incomplete required-currency coverage a shared loading failure or an explicit state that prevents presenting the result as safe. Reuse the existing last-complete-data/error behavior where appropriate. Do not let each UI choose a different policy.

**Regression checks:** run the standard loader and dashboard path with null, rejected and valid exchange-rate results; verify that an unresolved required bill cannot yield a fresh successful allowance. Check parity with weekly-plan Home.

### R3. [P2] Subscription deduplication discards the bill's pot funding

**Location:** `lib/commitmentInventory.ts:395–398`.

When an obligation is identified as the same bill as a subscription, the obligation is dropped. Its `fundingPotId` is dropped with it. The surviving subscription has no pot link and reserves the full amount, even though moving money into that pot already reduced the wallet. The current tests cover deduplication and pot funding separately, so they miss their interaction.

**Reproduction:** a £500 monthly Rent subscription and matching £500 Rent obligation due 25 October; obligation linked to a pot holding £400; liquid wallet is £600 after that transfer. The reconciler removes the obligation, keeps the £400 funding map with no commitment referencing it, and the engine reserves **£500 instead of the £100 still unfunded**. Weekly-plan Home also loses the funding link because it uses the same reconciliation.

**Recommended change:** merge proven duplicate identities while retaining their funding evidence. Allocate the pot once to the surviving bill occurrence. Preserve the subscription's charge matching and finite schedule where applicable.

**Regression checks:** combine duplicate subscription/obligation rows with partial and full pot funding, multiple occurrences and a pot shared by multiple bills. Assert the remaining cash reserve, not only the number of inventory rows.

### R4. [P2] Monday recap treats credits outside spendable cash as new cash

**Location:** `lib/safeToSpendTrend.ts:161–167` and `:199–201`.

`inflowToday` sums every positive home-currency row, regardless of which account supplies the liquid-cash balance. It subtracts these rows from today's liquid cash to reconstruct Sunday. Credit-card refunds reduce card debt rather than increasing liquid cash; transfers between two included current accounts have no net cash effect. Both nevertheless reduce the reconstructed historical balance. The dashboard loads transactions across accounts, while `deriveLiquidCash` excludes credit-card balances.

**Reproduction:** Monday 19 October; monthly cadence, next payday 1 November, no monthly budget, £200 liquid cash, £10 spent on each of 12–18 October, complete history. Baseline recap: **£24.50 kept**. Add a £100 credit-card refund on Monday, keeping liquid cash at £200: recap becomes **£10.50 over**. A £100 transfer between two current accounts, with both legs recorded and combined cash unchanged, produces the same false reversal. Genuine £200 cash income accompanied by cash increasing from £200 to £400 correctly leaves the recap at £24.50 kept.

**Recommended change:** reconstruct historical cash from net movements in the accounts actually included in that cash measure, with transfer pairing and coverage checks, or persist the completed weekly result. Gross credits are not a reliable cash delta. Suppress the recap when its historical basis is not established.

**Regression checks:** genuine cash income, card refunds/repayments, savings-only credits, paired current-account transfers, pot movements and balance corrections. Also retain the earlier requirement that changing bills/goals on Monday must not rewrite a completed week: adding a new £100 bill in this fixture still changes the recap to £10.50 over. This latter current-settings limitation predates the new inflow adjustment and remains unresolved.

### Verified improvements and validation

- **Original F1 fixed in the reproduced case:** on 28 October, after the planned £100 purchase, cash and weekly remaining both equal £184; the weekly total remains £285 throughout 26–31 October. The new cap prevents positive weekly permission exceeding its pool.
- **Original F2 guarded:** the new history boundary test suppresses the month-start recap when the previous week is not fully loaded. This prevents the false result; it does not fetch the missing history.
- **Original F3 partly fixed:** genuine Monday income no longer rewrites the tested recap. R4 and retrospective setting changes remain.
- **Original F4 substantially implemented:** obligations, standalone legacy recurring payments and pending planned expenses now reach the shared inventory; subscription companions, finite BNPL and pot allocation have dedicated tests. R1–R3 prevent treating the inventory work as complete protection in every case.
- **13 focused suites / 427 tests passed:** 329 across weekly engine/pace/stress, BalanceHeader, widget, spend plans, safe-to-spend and OTA-script tests; 98 across commitment inventory, standard input loader and weekly-plan hook tests. All 13 were rerun together against final HEAD `6af811d1` and passed (10.878 seconds; `/tmp/weekly-review2-final-tests.log`). These tests passed despite the four external probes above, so regression coverage must expand.
- Temporary executable probes: `/tmp/weekly-review2-probes.cjs`; original planned-day probe: `/tmp/weekly-review-probes.cjs`. Logs: `/tmp/weekly-review2-tests.log` and `/tmp/weekly-review2-inventory-tests.log`. Probes load the actual TypeScript modules with TypeScript transpilation and stub only `expo-calendar`; no application implementation is replaced. Run with `TZ=Europe/London`.

This is source-level verification, not confirmation of the bytes served by production OTA or a release-device test. No OTA was prepared, published or rolled back. The earlier full audit also describes broader essentials and durable recovery behavior; passing this narrower re-review would not by itself establish that entire product specification is implemented.

## Historical review — `96ff4c5d`

The following section records the first review and its then-current findings.

## Scope and result

Reviewed commit `96ff4c5d` (merge of PR #185), including `83f18d98` and `31289bde`, against parent baseline `ad044b6e`. The clean release checkout is `/Users/ammad/Downloads/Projects/stash-wt-ota-weekly`; the nested checkout in the main repository has the same HEAD. The main workspace itself is on an older branch and is not the reviewed release source.

**Result: changes are needed.** One new calculation defect can offer more weekly spending money than the user holds. Two new Monday-recap defects can misreport the previous week's result. The complete reserve/recovery model in the earlier audit has not been implemented by this change.

This was a read-only application review. No application code, tests, schema, release configuration or deployments were changed. This report is the only repository file added by the review. Reproduction scripts and test output were written to temporary files.

## 1. [P1] Past planned days create additional spending permission

**Location:** `lib/weeklySafeToSpend.ts:164–175`, particularly `pastPlanDelta`; wired by `lib/safeToSpend.ts:1538–1554`.

The reconstructed weekly rate already adds the actual spending earlier in the week back to the remaining pool. The new code then adds `planned amount − rate` for each past planned day, without funding that extra allowance from the other days. This can increase the week's total after the planned purchase and can make `weekly.left` exceed `weekly.poolLeft` and actual cash.

### Reproduced scenario

Use GBP, monthly income £2,000, monthly budget £310, pay day 1, next payday 1 November 2026. No bills or goals. The wallet and liquid cash reflect every recorded expense. Record £1 per day on 1–26 October and a £100 purchase on 27 October. An active big-day plan allocates £100 to 27 October.

| Reference time | Cash remaining | Weekly headline | Weekly total |
| --- | ---: | ---: | ---: |
| 26 October, before that day's £1 purchase | £285 | £285 | £285 |
| 27 October, before the planned £100 purchase | £284 | £284 | £285 |
| 28 October, after the £100 purchase | £184 | **£236.50** | **£337.50** |
| 31 October, after another £1 on each preceding day | £181 | **£233.50** | **£337.50** |

The last week ends at payday, so there is no later part of the cycle from which this extra £52.50 can legitimately be borrowed. The current stress test checks that the day after a planned big day is not negative; it does not check that the result is funded.

**Recommended correction:** reconstruct a conserved weekly allocation that accounts for how the big day was funded by reductions to other days. Do not add the full historical premium to an already reconstructed pool. Enforce the invariant that positive remaining spend permission cannot exceed available unreserved money. Add tests for the last week before payday, high and low planned days, partially spent planned days, and total stability across the planned day's boundary. A cash cap alone prevents the worst consequence but does not repair the allocation arithmetic.

## 2. [P2] Monday recap can omit most of last week at a month boundary

**Location:** the new calls in `hooks/useDashboardData.ts:1235–1238`; transaction read lower bound at `:741–744`; `lib/safeToSpendTrend.ts:171–181`.

The new recap reuses transactions fetched for the current calendar month, current pay cycle and current week. It now also runs for stretch users, whose synthetic cycle begins at the month boundary. On Monday 2 November, that read starts on 1 November. Reconstructing Sunday 1 November requires the previous Monday–Sunday history, but 26–31 October is absent.

### Reproduced scenario

Stretch mode, no income or budget, a 30-day horizon and £500 current cash. The user spent £50 on each day from 26–31 October and £10 on 1 November. Evaluate on Monday 2 November.

- With the complete history, the recap says **£121 over**.
- With the dashboard's actual 1-November-onward history window, it says **£109 kept**.

These results use the same current cash and same engine; only history coverage differs. The new message turns an overspent week into a congratulatory one.

**Recommended correction:** fetch a complete preceding-week window when computing the Monday result, or suppress the result when coverage is not established. The current week being fully loaded is not sufficient. Add a hook/loader integration test for a Monday immediately after month start, rather than only pure-engine tests with complete fixtures.

## 3. [P2] Monday's income or balance change rewrites last week's result

**Location:** `lib/safeToSpendTrend.ts:174–184`, especially `liquidCash: today.startOfDayLiquid`; new use as historical fact at `hooks/useDashboardData.ts:1238`.

`deriveYesterday` was designed for a like-for-like daily trend using today's settings and cash basis. That approximation is now used to state how much the user actually kept last week. Monday's income, manual balance correction, newly added bill or goal change can therefore alter the supposedly completed result.

### Reproduced scenario

Monthly cadence, next payday 1 November, no monthly spending budget, cash known, and £10 spent on each day from 12–18 October. Evaluate on Monday 19 October.

- With £200 cash, recap: **£24.50 kept**.
- Receive £200 on Monday, leaving the previous week's transactions unchanged. With £400 cash, recap: **£94.50 kept**.

The £70 increase in reported savings belongs to neither last week's spending nor its agreed allowance. The existing refund stress test changes the transaction list without updating cash, so it does not exercise this issue.

**Recommended correction:** persist the completed weekly outcome, or reconstruct it from historical balance and allocation revisions with explicit coverage. Do not reuse the trend's current-input counterfactual as a factual recap. Suppress uncertain historical claims if the required evidence is unavailable. Test income, refunds with balance updates, bill edits, pot transfers and balance corrections on Monday.

## 4. [P1, existing gap] The original bill-protection requirement remains incomplete

**Locations:** `lib/safeToSpendInputs.ts:383–407`, the standard engine input contract, and `hooks/usePlanWeek.ts:187–197`.

This is not introduced by PR #185, but it matters when treating this OTA as completion of the earlier audit:

- Standard daily/weekly engine inputs still load subscriptions, not the full obligations and planned-cashflow inventory.
- Student/weekly-plan Home still loads legacy `recurring_payments` and planned cashflows, not subscriptions and obligations directly.
- Consequently, an expense stored only in an omitted table cannot be reserved by that path.
- The new diff does not introduce the canonical commitment identity/funding model, separately protected living essentials or persistent recovery revisions described in the audit.

**Recommended next step:** implement the shared inventory and allocation contract before describing the product as protecting all known required costs. Resolve proven subscription shadows, finite BNPL schedules and dedicated pot funding before combining sources; adding all rows without reconciliation would create double reservations.

## What improved

- Pace-based ring colour avoids routinely marking an evenly paced weekend as tight.
- The colour change preserves fill semantics and has a fallback for older snapshots.
- Future-calendar-day transactions no longer drain today's/this week's amount in the standard engine.
- The new recap has guards for payday boundaries, short partial weeks, no-allowance states and some unlogged-spending cases.
- The new native widget snapshot field is optional for old readers; JavaScript does not require that the widget already understand it.

## Validation performed

Ran the tests from the release checkout with its installed dependencies:

```text
npm test -- --runInBand
  __tests__/weeklySafeToSpend.test.ts
  __tests__/weeklySafeToSpendPace.test.ts
  __tests__/weeklyStsStress.test.ts
  __tests__/balanceHeaderWeekly.test.tsx
  __tests__/widgetSnapshot.test.ts
  __tests__/spendPlansEngine.test.ts
  __tests__/safeToSpend.test.ts
  __tests__/otaVerifyBundle.test.ts
  __tests__/otaRelease.test.ts
  __tests__/sentryBootstrapGuard.test.ts
```

**10 suites passed, 323 tests passed**, including the three suites in `test:release`. Additional pure-function probes reproduced findings 1–3 using the reviewed source. No regression tests were added to the application during this review.

An initial attempt in the nested same-commit checkout could not run because that checkout had no `node_modules`; rerunning in the actual release checkout resolved the environment issue. That initial failure was not an application-test failure.

## OTA/runtime verification limits

The reviewed change has no `package.json`, `app.json`, `app.config.js`, `eas.json`, `ios` or `android` diff relative to `ad044b6e`. It does contain a change to `targets/widget/index.swift`. That widget colour change requires a native build and cannot be delivered by a JavaScript OTA; this is already acknowledged in the implementation notes. The additive snapshot field is backward compatible with the previous widget reader, so this review did not identify a new mandatory-native-module dependency in the JavaScript change.

The checkout targets app-version runtime **2.3.5**. A read-only request for the public iOS production manifest returned **HTTP 403**, so this review could not independently establish which update ID/bytes are currently served. Findings apply to source commit `96ff4c5d`; they should be matched to the actual served OTA before choosing a production response.

The implementation's checked-in note records a Metro simulator check and explicitly says it was not checked on a compatible release device. No newer release-device evidence was found in the inspected checkout. This is a verification gap, not proof that no device test occurred elsewhere. Passing release-script unit tests does not verify the exported candidate or a device installation.

**Recommended priority:** correct and regression-test finding 1 first, then repair or suppress the inaccurate recap paths. Treat the outstanding reserve inventory as separate unfinished product work. Any follow-up publication or rollback requires its own authorised release procedure; none was performed by this review.

## Resolution (28 October 2026, branch `fix/weekly-sts-review-2026-10-28`)

- **Finding 1, fixed.** `buildWeeklyFigure` now keeps only the share of a past planned day's premium that days *after* this week paid for (`cycleDaysAfter ÷ other cycle days`, matching how `spreadPlannedPool` funds a plan). The share this week's own days paid is already inside the rewound rate. `left` is also capped at `poolLeft`. In the reviewer's scenario the total stays at £285 across 26, 27, 28 and 31 October, and `left` on 28 October is £184. The old stress test that expected a user who ignored the plan's lower days to read "not over" was locking the bug in. It now checks that a user who followed the plan is not over, and that one who ignored it is over by exactly this week's share.
- **Finding 2, suppressed.** The new `deriveLastWeekResult` returns null when last week (Monday, or the cycle start if later) begins before the dashboard's transaction read. Stretch users get no Monday line on the first Monday after a month start, rather than a wrong one.
- **Finding 3, partly fixed.** For the Monday line only, yesterday is derived again with today's inflows (positive home-currency rows: income, refunds, transfers in) taken off the cash basis. The trend arrow is unchanged. A balance typed in by hand on Monday leaves no row, so it can still move the recap. Persisting the finished week is the complete fix and is still open.
- **Finding 4, not addressed on this branch.** It needs separate product work.

Regression tests are in `__tests__/weeklyStsStress.test.ts` under "review 2026-10-28". The P1 tests fail on the old source and pass on the fix.

## Follow-up resolution (28 October 2026)

- **Finding 4, inventory part fixed** (PR #187, main `6af811d1`, live in iOS 2.3.5 OTA group `ce05b66a`). Both safe-to-spend paths now reserve from one reconciled inventory, `lib/commitmentInventory.ts`. That inventory covers subscriptions, legacy recurring rows, obligations net of their pot, and planned cashflows, with companions and shadow copies dropped. Still open from the audit: separately protected living essentials and persistent recovery revisions.
- **Finding 3, complete** (branch `fix/persist-finished-week`). Every time the dashboard shows a weekly figure, it records that week's allowance on the device (`lib/weekAllowanceRecord.ts`). It keeps two slots, this week and last week. On Monday the line reads *kept = last week's recorded allowance − what was spent against it*. Spending still comes from last week's transactions, so a late-logged purchase still counts. A balance typed in by hand on Monday, a new bill or a goal change no longer moves the result. With no record (the week was never opened on this device, or the first Monday after the update), the earlier reconstruction with today's inflows removed stands. Tests are under "P3: the allowance recorded last week" and "weekAllowanceRecord" in `__tests__/weeklyStsStress.test.ts`.
- **Finding 3 shipped.** Merged as PR #188 (main `476a5d94`). Published on 28 October at 22:51 UTC as iOS 2.3.5 OTA group `32e03005` (iOS update `01a184b5`), after a release-device test of the candidate prepared with `ota:prepare`. The served manifest was checked. The rollback target is `ce05b66a`.
- **Finding 2, complete** (branch `fix/monday-line-history`). On the first day of a week, the dashboard now reads any of last week's days that fall before its transaction read (`loadLastWeekResult` in `lib/safeToSpendInputs.ts`). It then works out yesterday again over the whole week. In the reviewer's scenario (stretch user on Monday 2 November) the line now says **£121 over**, the same result as with full history, where it would have said £109 kept. The extra read only happens on the first day of a week, and only when days are missing. If it fails, the earlier rule still applies: no Monday line rather than a wrong one. Tests are in `__tests__/lastWeekHistory.test.ts`. They drive the loader through a fake Supabase read covering the read range, a failed read, a week already inside the window, and other weekdays.
- **Finding 2 shipped.** Merged as PR #190 (main `1b631870`). Published on 28 October at about 23:10 UTC as iOS 2.3.5 OTA group `d260723c` (iOS update `01a184c4`), after a release-device test of the candidate prepared with `ota:prepare`. The served manifest was checked, and its launch bundle hash matches the sealed candidate. The rollback target is `32e03005`.
