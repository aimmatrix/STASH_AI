# Handoff: Android free-trial fix, 2026-09-28
(Separate from .claude/HANDOFF.md, which is the retention session's and is not consumed. Leave that one alone.)

## Done (on origin/main, pushed)
- **d6dd38e0** `fix(paywall): show the Google Play free trial on Android`
  - `lib/trialEligibility.ts`: RevenueCat intro eligibility is always UNKNOWN on Android, so Android never showed the trial. On Android the trial now comes from the free phase of the Play option the button buys:
    - `product.defaultOption`, normally;
    - the student offer when handlePurchase passes it.
    - Length = freePhase.billingPeriod.iso8601 × billingCycleCount.
    - No trial when the option also has a paid introPhase.
    - iOS is unchanged.
  - `components/ProPaywallModal.tsx`: works out `selectedStudentOption` once and passes it to `freeTrialDays` and `discountedFirstPeriod`.
  - Tests: `__tests__/paywallAndroidBilling.test.tsx` mocks UNKNOWN on Android and has a defaultOption.freePhase fixture; `__tests__/trialEligibility.test.ts` adds Play unit cases.
- **18314bc6** `docs(creator-promo)`: the Play creator offer must be tagged `rc-ignore-offer`.
- **Live Play config changed, with the user's explicit go:** the `student-annual` offer (stash_ai_pro_yearly → annual) now has tags `["student","rc-ignore-offer"]`. Phases and targeting are unchanged (re-read and verified).
  - Why: it has no eligibility targeting, so Play lists it to every account.
  - RevenueCat's `defaultOption` rule (verified in purchases-android `SubscriptionOptions.defaultOffer`): drop base plans and rc-ignore-offer / rc-customer-center offers, take the longest free trial, else the cheapest paid intro, else the base plan.
  - So returning buyers (no longer eligible for `free-trial-7d`, scope anySubscriptionInApp) were defaulting to the student price with no verification.
- Worktree `../STASH_AI-android-trial` (branch fix/android-free-trial = origin/main 18314bc6). Its node_modules is a symlink to STASH_AI-main's. Safe to remove.

## Decisions (don't re-ask)
- **No OTA yet** (the user said so twice). Nothing was published.
- Student offer: its own free phase counts when it is the one bought; the default option's never does.
- No client-side code guard against promo offers becoming the default. Tagging `rc-ignore-offer` on Play is the fix, and it covers every build.
- Months count as 30 days (P1M = 30), the same as iOS. Accepted.

## Next steps (needs the user's go for anything outward-facing)
1. **Get d6dd38e0 to Android users.** It's JS-only. Android 2.2.6 (vc16, in Play review) and 2.3.0 vc17 (built from ec661c9d) both predate it.
   - Follow CLAUDE.md OTA rules: read docs/deploy/ota-safety.md; `npm run test:release`; `npm run ota:prepare` / `ota:publish` only.
   - runtimeVersion policy is appVersion: app.json `version` must match the live store version.
   - The existing candidates predate this fix: ota-yu2LuF (logging) and ota-nLyDgZ (promo). The next candidate must be built from main at or after 18314bc6.
   - The user fires the publish.
2. **Verify on an Android device once it ships:**
   - A new account on Yearly and Monthly: "Start 7-day free trial" / "Free for 7 days, then £44.99 a year."
   - A returning account (has had a Play subscription): "Subscribe for £44.99 a year". The Play sheet charges £44.99, not the student price.
   - A verified student with pricing on: "Get the Student Plan", and no trial copy.
3. **When the creator Play offer is created:** tag it `rc-ignore-offer` (docs/creator-promo-program.md step 2). Confirm with the read-only checker below.
4. Optional: promote `.claude/play-offers-readonly.mjs` to `scripts/play/`, failing if any active offer with no eligibility targeting lacks `rc-ignore-offer`. This is automation, so only after 1–3.

## Live gotchas
- Read live Play config: `node .claude/play-offers-readonly.mjs ./google-play-service-account.json`, run from STASH_AI-main. The service-account JSON is gitignored there. Reads are fine. Any Play write needs the user's explicit go for that change.
- Full `npx jest` flaked (5 timing failures in friendRequestHomeCard / splitNotifyRow) when about 16 other jest processes were running (load ~70). Both pass alone, and `npx jest --maxWorkers=50%` was green.
- `.claude/HANDOFF.md` in STASH_AI-main is tracked and belongs to another session. Don't overwrite it.

## Verification
- Gate on the pushed tree (rebased on e049bc6d): tsc 0; eslint on changed files 0 errors (11 warnings, the files' existing jest-mock idioms); full jest 579/579 suites, 12,399 tests passed.
- An opus review found nothing blocking; its one hardening fix was applied.
- NOT done: device testing (it needs a release).

## Update 2026-09-28 (later session)
- Android OTA candidate PREPARED, not published: `../STASH_AI-ota-android/dist/ota-wnkcOb`. It is a detached worktree at origin/main d9a5bb98, which includes d6dd38e0 and 18314bc6. It is `--platform android` only, and its receipt is ota-verified.json.
  - Publish command (only on the user's go): `npm run ota:publish -- '/Users/ammad/Downloads/Projects/STASH_AI-ota-android/dist/ota-wnkcOb' '<message>'`, run from that worktree.
  - Gates: test:release 20/20; paywallAndroidBilling + trialEligibility 24/24; bundle contains freePhase/billingCycleCount; Sentry maps uploaded (debug id 4623df64).
  - Native: no package, lockfile, app.json, eas.json or native-directory diff vs c2b1f69a, the vc17 build commit.
- Reach: the Play page was still 404 at prep time. vc16 (2.2.6) is a different runtime and can never get this. The OTA only lands on vc17 (2.3.0) once installed.
- Play offers re-read: no creator offer yet. student-annual is still tagged rc-ignore-offer.
- Device checklist was sent to the user (scratchpad android-trial-device-checklist.md).
