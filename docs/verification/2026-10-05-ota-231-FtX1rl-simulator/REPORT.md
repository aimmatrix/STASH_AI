# 2.3.1 honest-intro OTA candidate `ota-FtX1rl` — verification, 5 October 2026

Result: **automated gates green; simulator launch lifecycle passes; signed-in purchase and referral flows not exercised on a device.** Nothing was published from this record.

## Why this OTA exists

App Store 2.3.1 (build 143, source `e36add18`, branch `release/2.3.1-all`) went live 2026-10-05 05:53 UTC. Its embedded bundle predates the 4–5 October paid-intro and honest-copy work, so every new 2.3.1 user was again told "Create an account to keep it. Then try Pro free for 7 days." (`SavePlanScreen.tsx:430`) while the iOS monthly product sells a **paid £3.99 first month**. The runtime 2.3.0 fix (update `01a109d0`, group `7d310140`) cannot reach runtime 2.3.1.

## Candidate

- Branch `ota/2.3.1-honest-intro`, HEAD `cee2772a`, base `3e014385` (= `e36add18` + `site/web-audit-live` + dashboard handoff race fix `fd22ae1c`/`c5c1da36`/`66529ec6`).
- 11 cherry-picks of `743ff319..9e45a2c8` (docs-only commits skipped) plus `0823d484` (Strategic Audit "Try Pro free" buttons → "Go Pro"; the only 2.3.1-only false promise) and `cee2772a` (analytics registry).
- Export `dist/ota-FtX1rl`, iOS only, production environment, launch bundle `index-baafb9d7c579d5bd7b2b90ecf36e8cd3.hbc`, SHA-256 `4cc99a2bb9139b9a695aa233ff215fc5cc7fb0c363ab508a4dbfb7b0a789624a`. Source maps uploaded to Sentry (debug id `24cc22e7-aba2-4ee0-8e04-a21dde57d264`).
- Native parity: `git diff 3e014385 cee2772a -- package.json package-lock.json app.json app.config.js eas.json ios android plugins` is empty; `3e014385` itself has no native delta vs `e36add18`.
- No earlier runtime 2.3.1 update exists on `production` (checked `eas update:list`), so rollback = roll back to the embedded build 143 bundle.

## Automated gates (from the port, re-checked)

- `tsc --noEmit` 0; ESLint on 43 changed files 0 errors.
- Full jest 700/700 suites, 17,091 passed, 11 skipped (base `3e014385`: 692/692). Focused referral/paywall/onboarding/intro/i18n/handoff/web-audit run: 78 suites, 5,775 passed.
- `npm run test:release` 20/20.
- Sealed bundle byte check: "Then try Pro free for 7 days" **absent**; "Create an account to keep your plan." present; the only "Try Pro free for {days} days" template is the store-eligibility-gated one (`lib/proOfferCopy.ts`, `OfferStep`).

## Simulator (local stand-in for build 143)

Host: clone of the local Release 2.3.0/140 simulator build from `9e5f4276` (see `docs/verification/2026-10-05-ota-EeiIPU-simulator` on the 2.3.0 branch), with `CFBundleShortVersionString` 2.3.1, `CFBundleVersion` 143 and `EXUpdatesRuntimeVersion` 2.3.1 patched; `9e5f4276`→`e36add18` changes nothing native except those two values. The exact sealed bundle and 75 assets were embedded (`embed-231.py`, `embedded-candidate.json`); update checks disabled and a local channel set in the test host only. Simulator "STASH OTA EeiIPU QA" (iPhone 17 Pro, iOS 26.4), fresh install (no app data).

| Check | Result |
| --- | --- |
| Fresh launch, signed out | Pass — onboarding renders (`01-first-launch.jpg`) |
| Background (Settings) → foreground | Pass — same PID 34651, state kept (`03-foreground-return.jpg`) |
| Terminate → cold relaunch | Pass — PID 36778 alive after 8 s, onboarding renders (`04-cold-relaunch.jpg`) |
| Crash reports | None for the app; one `ExcUserFault_StashWidget` at 11:26:29 = the old widget extension killed during uninstall (same signature on 3 Oct and earlier today) |
| Tap-through to the account gate, OfferStep, paywall, referral redemption | **Not run**: simulator control was not granted in this session; covered by unit tests + the byte check only |

## Not verified (owner)

Real-device acceptance on the App Store 2.3.1 binary after publishing: fresh normal account sees no free-day promise and the monthly sheet shows £3.99 then £6.99; referred account redeems STASHFRIENDWEEK (one free week, then £6.99), returns, trial detected; kill-in-App-Store relaunch within 10 minutes; cold launch after the update applies; a Sentry test event arrives.

## Independent review (Codex unavailable: workspace out of credits)

A fresh read-only reviewer covered `3e014385..cee2772a`: no critical or high findings, no launch-crash path; tsc 0, jest 700/700, test:release 20/20, no native/config delta; ported source byte-identical to `9e45a2c8` apart from 2.3.1 context. Medium/low items deferred to the next 2.3.1 OTA (all also present in the already-live 2.3.0 OTA `7d310140`, and all on the rare referral path except B):
- A (medium) a referred user who already bought the £3.99 month later sees the free-week invitation; show the plain thank-you when `viewerIsPro`.
- B (medium, pre-existing in build 143) `PromoBanner` "Keep Pro from £3.99" reads the cheapest store intro price without an eligibility check; banner phase ends 16 Oct.
- C (medium-low) `referralOfferRedeem` calls `Purchases.syncPurchases()` on every poll, including cold-launch recovery; `lib/promoOffer.ts` deliberately avoids it (can move another account's purchase on a shared Apple ID).
- D (low) Pro welcome can land over an open paywall within the 60 s watch.
- E/F/G (low) "See referral rewards and eligibility in the app." points nowhere; another account's unseen invitation key is never cleared; `subscriptionStarted.price` logs £6.99 for a £3.99 first charge.
