# Session 09: integration and release-candidate verification (2026-10-14)

Status words: implemented → tested (Jest) → integrated (this branch) → sim-verified → prepared
(`ota:prepare`) → device-verified → published/deployed → live. Each row below names the furthest
state actually reached. Nothing here was published or deployed by this session.

| | |
|---|---|
| Branch | `codex/session09-integration` (worktree `../STASH_AI-session09`) |
| Base | `ce0278de` = the commit LIVE on iOS 2.3.3 (update group `054464c5`, verified with `eas update:view` 14 Oct 19:26 BST) |
| Why that base | `origin/main` (`cd2e5c51`) is NOT a descendant of live iOS: it lacks the scan redesign chain (#114 unmerged). An OTA from main rolls that back. Merging main in would also ship 26+ unshipped main commits. Every feature was cherry-picked onto live instead. |
| Platform | iOS 2.3.3 only. Android 2.3.1 serves `fcdadfbc` (group `068e832c`); an Android candidate needs the same picks onto `fcdadfbc` (not done). |
| Orchestration | Opus 5.5 (`claude-opus-5-5`) orchestrated, merged conflicts and reviewed every diff. Sonnet subagents (`model: sonnet`, available and used): 2 adversarial reviewers, 3 builders, 1 live-proxy investigator, 1 proxy-bundle builder. |
| Native config | No change to package.json, lockfile, app.json, app.config.js, eas.json, plugins or native code vs `ce0278de`. Every new import already exists in live code. JS-only, OTA-compatible with the 2.3.3 binary. |

## Integrated commits (in order, on `ce0278de`)

See `git log --format='%h %s' ce0278de..codex/session09-integration`. Sources:

| Scope | Source (reviewed) | Picked as | Session handoff |
|---|---|---|---|
| What-if simulator guidance | `961ddcbc` (= PR #119 on live) | base of branch | `docs/verification/2026-10-14-simulator-discovery/HANDOFF.md` |
| Gate/paywall copy | `ce0278de` (PR #117, LIVE) | base | `docs/verification/pro-gate-explanations-2026-10-14/MATRIX.md` |
| Three free scans + announcement | `8dabb0a1` (ota/233-three-scans; PR #116 content) | `e2a0b5c2` | `docs/verification/three-free-scans-2026-10-14/PLAN.md` |
| Solon currency (client half) | `8acdb808` (ota/233-solon-currency) | `47dbb6a9` | `docs/verification/2026-10-14-solon-currency/PLAN.md` |
| Language repair (Sol) | `f3614c79` (codex/language-repair-sol) | `be360b5c` | `docs/verification/2026-10-14-language-sol/MATRIX.md` |
| Atlas reliability | `8f5e1d8c` (PR #120) | `f09602b3` | `docs/verification/2026-10-14-atlas-reliability/ISSUE-MATRIX.md` |
| Identity (preferred name + username) | `689f750a`, `aeeb39eb` (PR #118; merges carry no extra code, verified by diff) | `6c33b8b5`, `2ceba4a5` | `docs/verification/2026-10-14-onboarding-identity/MATRIX.md` |
| Optional bank invite | `6dca427a`, `fa93e8c8` (codex/onboarding-bank-invite, committed tip) | `73e5e986`, `24ca9ecd` | `docs/verification/onboarding-bank-invite/PLAN.md` |

The bank session still had uncommitted work at integration time (moving its `__DEV__`-only harness route into
`(auth)/`, sim evidence). Not integrated; the committed harness redirects home in production (`if (!__DEV__)`).

Deferred by the founder and intentionally absent: Klarna/BNPL, appearance/theme, support tickets, wider pricing
or free-tier changes.

## Native simulator run (14 Oct 2026, 20:35–20:55 BST)

Environment: dev client StashAI 2.3.3 (build 146), runtime 2.3.3, JS from this worktree via Metro `:8112`
(HEAD `9dc41415` then `4b841cc5`), production Supabase backend, signed-out guest only (no account created,
no password typed). Devices created for this run: `S09 Small 17e` (iPhone 17e, 390×844) and
`S09 Large ProMax` (iPhone 17 Pro Max, 440×956), iOS 26.4. Driven with `axe` 1.7.1 (the panel grant was
pending; the owner asked for simulator testing in chat). Screenshots in `sim/`.

| Check | Result |
|---|---|
| Dutch + EUR from the intro sheet; whole flow in Dutch (cards, currency, balance, payday calendar, plan, save) | PASS |
| Identity: dining card "Eet je weleens buiten de deur of haal je weleens eten?" / "Do you ever eat out or get takeaway?"; intro fan "Eat out sometimes?" | PASS |
| Identity: "Hoe mogen we je noemen? / Optioneel. Vrienden zien deze naam ook." and English equivalent on the save screen | PASS |
| `€ 1234,56` balance; payday 30 Oct = "over 16 dagen" across the 25 Oct DST change | PASS |
| Daily number: (1234.56 − 650 − 120 − 25.99) / 16 = €27.41 shown | PASS (arithmetic checked) |
| **Typing a decimal plan amount (`25,9`) → "Er is iets misgegaan" render error** (`s09-small-15-CRASH-before-fix.png`) | **FAIL → FIXED** in `4b841cc5` (pre-existing on live `ce0278de`); re-verified `25,99` nl/EUR and `13.49` en/GBP at AX text, no crash |
| Cold relaunch mid-onboarding: plan, language, currency and typed name "Sam Test" restored | PASS |
| 5 background/foreground cycles on the balance step (large phone) | PASS: same screen, value kept |
| Dutch + GBP (text Dutch, £) and English + EUR (text English, €) | PASS: independent |
| Largest accessibility text (AX5) on 17 Pro Max | Usable: every step scrolls to its primary button; see issues |

Pre-existing issues seen (on live, not introduced, not fixed here):
- Small phone: the language sheet's "Save changes" starts below the fold (reachable by scrolling). Selections apply at once.
- AX5 text: intro/card titles are uncapped, so Yes/No and primary buttons need scrolling; payday calendar two-digit
  dates wrap onto two lines ("1/0").
- Dutch amounts render with a decimal point ("€25.99"), not "€25,99".
- "Continue with Apple" follows the device language (system button), not the app language.

Not natively testable without a signed-in account (the agent may not type production passwords): Atlas, the
scan count/announcement/paywall, Solon calls, dashboard/calendar, the what-if simulator, offline manual expense,
account switch. Next step: the owner signs a free test account and the demo account into `S09 Small 17e` /
`S09 Large ProMax`, then these flows run the same way.

## Atlas follow-up fixes (14 Oct, after the integration review)

| Item | Commit | Evidence |
|---|---|---|
| R9 retry double charge: one `atlas_request_id` per logical message, reused by tap-to-retry; server charges once per (user, request, message hash) | `40754f32` (client + repo proxy + migration), wiring `81019767` | `atlasRequestClient` 14, `atlasRequestProxy` 20, `atlasRequestIdempotencyMigration` 11 incl. PGlite smoke, `atlasRequestWiring` 3 |
| Subscription-audit / Smart Swap Atlas questions English for everyone | `81019767` | `atlasCardSeeds` 45 (7 languages, no English fragments) |
| "Ask Atlas..." placeholder, Send and hold-to-speak labels untranslated | `81019767` | `atlasComposerI18n` 71 |
| Dutch amounts "£23.50" in Atlas seeds/opener | `81019767` | `atlasHandoffSeeds` 34 (nl/de/fr/es/it/tr comma; en/ar dot; OMR 3dp; JPY 0dp) |
| Solon FLAG hand-off (past spend) answered with an affordability card | `81019767` | `atlasAffordabilityGate` 40 (intent gate + client asks server for none) |
| Message grouping off by one with the queued row | `81019767` | `chatRunGrouping` 6 |

Full suite on `81019767`: 985 suites, 28,749 passed, 0 failed, 54 skipped; `npm run test:release` 25/25; tsc only
the 2 pre-existing `groupChatLive.test.ts` errors.

Backend (NOT deployed, owner runs): migration `20261014204055_atlas_request_idempotency.sql`, then gemini-proxy
bundle D (= live v191 + three-scans restore + name rule + R9; replies keep the live English lock). Any order is safe:
an old proxy ignores the id, a new proxy without the migration falls back to the legacy consume.

Not native-verified: every Atlas change above (needs a signed-in account on the S09 simulators).

## Prepared iOS candidate (14 Oct 2026, owner-requested after their own testing)

| | |
|---|---|
| Source commit | `da3748c5` (`codex/session09-integration`), clean tree, no `.env` |
| Served before prepare | iOS 2.3.3 group `054464c5` @ `ce0278de` (ancestor of the candidate: verified) |
| Command | `npm run ota:prepare -- --platform ios` (exit 0; EAS production env, dotenv disabled, Metro cache cleared) |
| Export dir | `dist/ota-8XXoAQ` (80 sealed files, platforms `["ios"]`, runtime 2.3.3) |
| Launch bundle | `_expo/static/js/ios/index-909b4932ba941e5a2b4dba25bf6981f3.hbc`, sha256 `401f68315ad5911b…` |
| Receipt | `ota-verified.json` sha256 `bbd1f91b41081abf…`, configuration hash `6d7ada5600b884f3…` |
| Sentry | source maps uploaded, debug id `d2dd30f8-98e7-40c4-88f1-622dce260b88` |
| Publish command (only after owner authorization) | `npm run ota:publish -- '/Users/ammad/Downloads/Projects/STASH_AI-session09/dist/ota-8XXoAQ' '<release message>'` |

Before publishing: re-check that iOS still serves `ce0278de` (other sessions hold three-scans and currency OTA
branches on the same runtime); if anything else was published, rebase and prepare again. Any source/config change
requires a new preparation. Rollback: republish the previously served group `054464c5` through the authorized
rollback path in docs/deploy/ota-safety.md. Android 2.3.1 is not covered by this candidate.

## Published iOS + Atlas R9 migration (14 Oct, owner-authorized)

- iOS 2.3.3 OTA PUBLISHED: group `cd555db7-4350-435b-885b-ded26da2a3af`, update `01a13c22-3152-7e30-b5f8-2b4a9a06d359`,
  commit `8e8641b4`, from the sealed `dist/ota-8XXoAQ` (served before: `054464c5` @ `ce0278de` = rollback target).
  The next iOS OTA must descend from `8e8641b4`; `ota/233-three-scans` and `ota/233-solon-currency` are stale.
- gemini-proxy v192 = bundle D deployed by the owner (verified byte-identical, verify_jwt false). Live source copy:
  `proxy-deploys/2026-10-14-gemini-proxy-v192-live-session09/`.
- Migration `atlas_request_idempotency` APPLIED as `20261014204055` (PGlite smoke 11/11, 0 skipped first); verified
  service-only, RLS on, no policies. Atlas retries are charged once from now on for clients on `cd555db7`.

## Android 2.3.1: safe subset (owner choice), PREPARED, not published

Android 2.3.1 (served `068e832c` @ `fcdadfbc`) lacks ~180 iOS-only commits (Atlas memory V2, Solon voice-language,
characters...), so the language, Atlas and identity work does not apply without a large untested catch-up. Owner
chose the safe subset. Branch `codex/session09-android-231` (worktree `../STASH_AI-session09-android`) on `fcdadfbc`:
simulator guide, three free scans + announcement (`0506783b`), Solon currency (`407b1e4d`), scan-count honesty fixes,
onboarding decimal crash fix, repo-proxy three-scans source. Native config unchanged vs live Android.
Gates: tsc 0 errors; full Jest 883 suites, 25,476 passed, 0 failed; `test:release` 24/24.
Prepared: `dist/ota-hLrMWM` (android only, 87 files, bundle sha256 `5077e85dae7404f7…`, receipt `f1ee5abd3f87be8e…`,
Sentry debug id `13f5c487-21da-4de2-a07f-036d5be70038`). Publish (after an Android device test):
`npm run ota:publish -- '/Users/ammad/Downloads/Projects/STASH_AI-session09-android/dist/ota-hLrMWM' '<release message>'`.
Not natively tested on Android (no emulator/device on this Mac).
