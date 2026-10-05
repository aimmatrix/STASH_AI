# 2.3.1 OTA 3 candidate `ota-vQVdqc` — verification, 5 October 2026

Result: **gates green; sealed bundle passes the Release-host launch lifecycle; the changed Money Scan flow passes signed in on the 2.3.1/143 dev build against the live edge function.** Nothing was published from this record.

## What it ships (on top of live OTA 2 `516b56c2` / `ota/2.3.1-sts-plans` @ 1b4ea3f8)

Branch `fix/statement-budget-determinism` @ `0fdc007b` (pushed). App-code delta vs OTA 2: `components/BankImportScreen.tsx`, `lib/statementResponse.ts`, `lib/statementScanStore.ts`, `lib/statementAnalysis.ts`, `constants/i18n/{autoStrings,statementScanStrings}.ts`, `context/AuthContext.tsx` (sign-out wipe). Restores the last statement scan after leaving the screen, coverage/estimate lines, timeout copy. Server half (edge function `analyze-bank-statement`, cache table `statement_analysis_cache` 20261005131214) is already live and is backward compatible with OTA 2 clients.

## Candidate

- `dist/ota-vQVdqc`, iOS, production environment, launch bundle `index-443dea8c13daf1da865cfd2209201da6.hbc`, embedded SHA-256 `272e862b416c3c82f3d4e16409cbdd7bc6b43d680a7131c051275ce99781ff92` (matches the sealed receipt); Sentry debug id `5920d4a3-7c58-4c8c-9462-2bb39e622ad1`.
- Native parity: `git diff origin/ota/2.3.1-sts-plans HEAD -- package.json package-lock.json app.json app.config.* eas.json ios android plugins` empty; app.json 2.3.1 / runtime policy appVersion / build 143.
- Rollback: republish group `516b56c2` (OTA 2).

## Gates

tsc 0; full jest 752 suites / 18,981 passed / 11 skipped; `deno check` of the edge function clean; `npm run test:release` 20/20; Codex adversarial review 3 passes (all findings fixed; pass-3 fixes verified by tests, no 4th pass).

## Release host (sealed bytes)

Clone of the 2.3.0/140 Release simulator host with plists patched to 2.3.1/143, exact sealed bundle + 75 assets embedded (`embed-231.py` method), update checks off. Simulator "STASH OTA EeiIPU QA", fresh install.

| Check | Result |
| --- | --- |
| Fresh launch | Pass — onboarding renders (`01-first-launch.png`) |
| Background (Settings) → foreground | Pass — same PID 11890 (`02-foreground-return.png`) |
| Terminate → cold relaunch | Pass — PID 12086 alive after 8 s (`03-cold-relaunch.png`) |
| Crash reports | None for the app; `ExcUserFault_StashWidget` (2.3.0/140 native widget, EXC_GUARD XPC fault) — same signature as 11:26 / 12:16 reports that predate this candidate; widget runs no JS |

**Finding about the harness:** these Release simulator hosts are built without code-signing entitlements, so sign-in fails with `setValueWithKeyAsync … A required entitlement isn't present` (SecureStore/Keychain). Ad-hoc re-signing with keychain entitlements is refused by launchd. No Release-host OTA test has ever been able to sign in; the App Store binary is unaffected.

## Changed flow, signed in (same source, served by Metro — not the sealed bytes)

2.3.1/143 dev build (simulator "plans-qa", has simulated entitlements), JS from this branch via Metro :8082, owner signed in. Test statement: synthetic "Example Bank" Aug–Sep 2026, 48 rows (2 own-account transfers), printed opening £1,240.37 / closing £2,389.43, uploaded as CSV + PDF together.

| Check | Result |
| --- | --- |
| Live edge function, run 1 (13:47:07 UTC) | 1 extraction call, STOP, complete, 46 rows, 0 rejected; balance check `pdf:1:verified:0`; rows_source `extracted`, coverage 1 Aug–30 Sep, 61 days, 2 months, 48 transactions, verified |
| Figures vs ground truth | Housing 950 / Bills 110.50 / Subscriptions 22.98 / Savings 300 / Food 353.96 (truth 353.95) / Transport 38.03 / income 2,350 / spend 1,775 (truth 1,775.47) — CSV+PDF of the same statement not double-counted |
| Same files again (13:47:38 UTC) | `served from statement cache` — identical answer, no Gemini call |
| Kill app → cold relaunch → Money Scan | Restores "Your last scan, 5 Oct", same score 97 (`10-restored-sheet.png`, `11-restored-after-cold-relaunch.png`) |
| "Scan a new statement" | Clears the saved scan, returns to the upload screen (`12-scan-new-cleared.png`) |
| Sign-out wipe | **Not run on the simulator** (simulator sign-out revokes the account's sessions everywhere); covered by unit tests |

## Observations (not regressions)

- Utilities (Thames Water, Octopus Energy) are listed as subscriptions (£133/mo with Netflix + Spotify) — long-standing classifier behaviour for `Bills`, not changed here.
- The upload screen still says statements are "parsed in-memory by Atlas, then discarded. We never store the source file." The source file is still never stored; the analysis result is now cached server-side for 30 days (service role only). Consider adjusting the copy.

## Still owed after publish

Verify served update id / runtime / manifest hash against the sealed bundle; cold-launch check after applying; confirm a test event reaches Sentry.
