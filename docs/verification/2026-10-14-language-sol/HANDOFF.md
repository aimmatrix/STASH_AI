# Sol language repair handoff

Status: implementation committed; final automated checks and bounded native/provider evidence recorded, with explicit remaining release checks. **Not integrated, prepared, deployed, live, or OTA-ready.** No production function/migration/OTA, subscription purchase or customer message was sent. Primary checkout and other workstreams were preserved.

## Integration identity

- Base: freshly fetched origin/main `3a9cca3999014eec90a5ac0dda3bf5c9472beb43`.
- Branch: `codex/language-repair-sol`.
- Durable worktree: `/Users/ammad/.codex/visualizations/2026/10/14/01a13b3c-9c3f-7b12-b705-70227a7f7213/language-repair-sol`.
- Code commits, in order: `f3614c79`, `d8a6d70d`, `5b8043cc`, `ae620901`, `cc70262f`, `455a859b`, `872f8c54`, `5718a6eb`, `a74516c1`. Integrate the complete chain; see `OWNED-FILES.txt` for actual paths.
- The original temporary worktree disappeared during host interruptions. Recorded owned mutations were recovered into this durable worktree, then checks rerun. No unrelated working-tree edits were imported. Old temporary logs were lost; retained logs here are reruns.

## Result and shared boundaries

Account-scoped locale persistence, honest save recovery, stale result/context rejection, mounted UI/overlay updates, stable starter intents, localized deterministic financial replies, speech reply metadata, literal user/history preservation, forecast dates/currency formatting, complete new workstream catalogs and repaired Dutch semantics are implemented. The native balance-entry screen keeps the synthetic amount, currency and primary next action visible with maximum text and keyboard. Native profile language options are individually accessible; the close backdrop no longer wraps them as one accessible button.

Read `LANGUAGE-CONTRACT.md` and `SEMANTIC-REVIEW.md` before resolving conflicts. Do not replace these with another translation framework. No scan quota, BNPL, appearance setting or support-ticket implementation is included.

| Owner / shared files | Required reconciliation |
| --- | --- |
| Atlas: assistant/[id], gemini_v2, functionAuth, proxy, atlasPrompt/Response, purchaseCheck, geminiWrapper | Preserve request/session guards, stable roast intent, optional reply_language and original English finalizer protections. Tests assert that the added guard stays before chat preparation and final model request. |
| Solon / currency: solon-call, solonCall, voice helpers, gemini_v2 | Merge optional speech language with current currency/context work. Preserve numerical inputs and actual ISO currency; server deterministic money prose retains the existing formatter. |
| Onboarding: PlanOnboardingFlow, SwipeV3Screens, LocaleSheet, planPersist, PlanFooter | Preserve scoring and financial drafts; keep currency independent; do not expose Arabic. Balance-screen font caps preserve scaling and full accessibility text. |
| Scan/paywall owner: exact catalog sources | Three total, actual remaining 3/2/1, suppress at zero/paid, guest signup retained. Singular source stays in scanAccessStrings; no entitlement behavior changed here. |
| Catalog/feature owners | Reuse existing generic keys (today, this weekend, one scan). Avoid overriding shared strings with contradictory feature tables; memo subscriptions are required. |
| Session09 | Own final integration, release-device/backend checks, candidate preparation and publication. This workstream does not publish. |

## Automated evidence

The final functional simulator candidate passed its full run in `jest-handoff-verified.log`; see the final result below. The final visible goal-action key was checked natively and its translation contract passed targeted tests. Source assertions for cancellation require the added session guard while preserving stop/finally/quota behavior. Generic-key ownership tests caught duplicate sources; existing owners were reused without disabling assertions.

- `context-final.log`: 5 suites, 67 passed, 2.709s, including 14 language-session cases and the 24-cycle stress scenario.
- `native-repairs-final.log`: 6 suites, 93 passed, 2.504s; cancellation/memory/source guards plus language contract/session/stress.
- `financial-fallback-final.log`: 5 suites, 379 passed, 3 skipped, 2.174s. Covers deterministic verdict branches/personas/eight locales/GBP+EUR and literal names.
- `harness-payment-final.log`: 3 suites, 122 passed, 3.483s. The memory harness copies the real four catalog files into a repository-relative sandbox and hashes them; it does not stub localization.
- `simulator-native-repairs.log`: 5 suites, 154 passed, 2.313s (latest rerun duration in log), including native-API absence, decimal/grouped/Arabic numeral inputs, common multilingual date phrases, canonical prompt amounts and stale context rejection.
- `calendar-native-repairs.log`: 7 suites, 149 passed; includes mounted visible/spoken language changes and literal names/currencies.
- `native-final-regressions.log`: 8 suites, 192 passed; includes voice entitlement/session race and budget currency fixtures.
- `mounted-memo-final.log`: 7 suites, 114 passed, 3.285s; mounted overlay copy and memo regressions.
- `release-final.log`: `npm run test:release`, 3 suites, 25 passed (latest duration in log). No candidate was exported or published.
- `typecheck-final.log`: two errors only, groupChatLive.test.ts:62 TS7022 and :63 TS7024. `typecheck-baseline.log` reproduces them on the base through a read-only virtual compiler host. Reproduce with `node docs/verification/2026-10-14-language-sol/typecheck-baseline.cjs`. **TypeScript is not green.**
- `lint-final.log`: changed-code ESLint has zero errors; warnings remain and are retained rather than relabeled as passing clean lint. No lint rule or test was disabled.
- `catalog-audit.json` and summary: 73 tables, no duplicate object keys/merged placeholder mismatches, all 331 workstream keys complete in seven targets, current stale-memo candidates empty. Equality/conflicts and 15 static missing candidates remain explicitly triaged in SEMANTIC-REVIEW.md.

Stress scope: 24 deterministic React/service lifecycle cycles, 48 function invocations, pending AI/context results rejected, 24 current-session results accepted, fixed GBP/EUR/name fixtures unchanged, subscriptions stable and zero after unmount. Navigation/background are represented by unmount/remount and foreground resolution; **this is not native navigation/AppState E2E**, real provider compliance or full financial-write integrity certification.

## Native environment and evidence

Installed development binary: Stash AI 2.3.3 build146, runtime2.3.3; native source commit unknown. This worktree JavaScript was loaded through Metro port8197; no native rebuild or release export was performed. Device IDs below are isolated task-owned simulators; other sessions' devices were not manipulated.

- Small: iPhone17e `A2756BAB-98BD-4EE8-A913-874FE35916E9`. Dutch first launch, six-question setup/dining, currency GBP→EUR, synthetic amount980,25, keyboard/default text and maximum accessibility text. `ios-small-nl-large-text-keyboard.png` shows the corrected full €980,25 and next CTA. The superseded pre-fix text screenshot is archived outside the handoff evidence.
- Large: iPhone17ProMax `1465C14E-FCC2-4D3E-9581-E92BAEECD6AF`. English first launch/GBP, mounted locale sheet switched through de/fr/es/it/nl/tr with GBP unchanged; Arabic absent. `ios-large-nl-gbp-picker.png` records Dutch+GBP. Initial onboarding work used synthetic localhost configuration without a backend. User later explicitly authorized the existing STASH backend and manually logged into a synthetic test account. Public backend/entitlement SDK configuration was loaded without printing values; no credentials were captured in evidence.
- Saved screenshot files contain synthetic onboarding data. Avoid exporting profile screenshots because the account may contain identifying contact fields. No raw Metro/account logs are included in the retained handoff evidence.

| Locale | Actual native coverage | Remaining |
| --- | --- | --- |
| en | Large first launch, authenticated home/profile/Atlas/simulator; default English provider result | Full release-device journeys and further provider/speech repetition |
| nl | Small onboarding/dining/EUR/default+maximum text+keyboard; large picker/GBP; signed-in home/profile/calendar/forecast/Atlas/simulator; cold restart; audible TTS replay | Full release-device journeys, fluent listening, Solon/STT, native offline/account switching and expanded/large-text detail layouts |
| de/fr/es/it/tr | Mounted large onboarding picker title/save action and currency independence | Full surface/large-text/provider smoke |
| ar | Existing-profile service test, eight-language request/fallback tests; both pickers exclude ar | Existing-user native RTL/layout and spoken output; no RTL release certification |

Android was unavailable (`adb` absent). Deno was unavailable; shared server modules and memory endpoint sandbox were tested in Node/Jest, **not a full Deno/Supabase deployment**. Actual TTS listening must be recorded separately; payload tests cannot prove pronunciation. A development binary plus tests cannot establish shipped release runtime compatibility.

## Deployment / rollback plan (not executed)

1. Session09 reconciles all shared owners on the intended release base, reruns combined tests, TS/lint assessment and native journeys.
2. Build/test a non-production function package containing `_shared/localizedCopy.ts` and all repository-root catalog imports (languageRepairStrings, atlasActionStrings, strings, languages). Confirm Deno bundling, auth, RLS, quotas, both old/new callers and all eight language directives. The local memory harness preserves this layout explicitly.
3. Verify backend-first compatibility with older clients; request language falls back to profile/English and optional reply_language is backward compatible. Test new client against the actual candidate backend, including failures, follow-ups and one-turn overrides. No schema migration is needed.
4. Complete fluent review, Android/Arabic RTL and compatible **release-device** checks. Native code/dependencies/permissions are unchanged here, but the installed dev binary is not proof of release compatibility.
5. Only an authorized release owner may use `npm run ota:prepare` and `npm run ota:publish` under `docs/deploy/ota-safety.md`, testing the exact sealed candidate. No bare eas update, dotenv production fallback, second export or bypassed gate.
6. Roll back client and function changes coherently to a known-compatible pair if needed. Older clients do not understand the scoped v2 choice and may read an old legacy override; include this storage downgrade limitation in rollback testing. Preserve user history; no destructive migration is necessary.

## Simulator ownership and live-provider limits

Reconcile `simulationProjection`, `simulator`, SimulationScreen and SimulatorForecast with the simulator/currency owner. Additive locale parameters retain English defaults for older callers. Localized display never rewrites canonical prompt money. Preserve the optional status enum, context ownership guard and screen generation checks. The installed dev runtime supported NumberFormat.format but not formatToParts; the latter is not needed. The visible savings-goal action uses an existing complete translation.

See REAL-PROVIDER.md: four Atlas replies matched their expected languages; the Dutch→explicit English→Dutch sequence and default English were observed. English and final Dutch simulator scenarios displayed matching GBP numbers and the correct tomorrow date after a reproduced failure was repaired. The user heard speech that sounded Dutch but does not speak it; fluent pronunciation/intelligibility remain unverified. No STT/full Solon microphone call was recorded. Arbitrary non-English conditional-income/date grammar is not certified by the added common-date/decimal regressions. Do not call the app universally language-correct from these samples.

Native eligible-free scan/paywall states, full help/profile/goals/transaction expanded/error states, reduced-motion/screen-reader focus traversal, actual offline/reconnect/account-switch native cycles, Arabic RTL and Android still need the combined release candidate. Automated tests and static inventory give evidence for their contracts, not completed native coverage. Catalog equality/review candidates and baseline TS errors remain release-review items.

The task-owned large simulator and local Metro8197 are left available for review; the small simulator is shut down. Only public client backend/entitlement configuration was loaded. Restore/stop these task-owned resources without disturbing other sessions' simulators.

## Final automated result

`jest-handoff-verified.log`: **938 suites passed; 26,620 tests passed, 41 skipped; 17 snapshots passed; 301.585s**. Exit status 0. The full run reported the existing asynchronous-handle warning after completion; it is retained, not hidden. Functional candidate 5718a6eb plus native-checked savings-goal wording a74516c1; the handoff commit also factors the identical screen invalidation counter into a shared local callback to remove its ref-cleanup lint warning. No behavior or test gate was disabled.

`npm run test:release`: **3 suites / 25 tests passed** (latest duration in release-final.log). Changed-code lint: **0 errors, 57 warnings**. Warnings are not all labeled preexisting: module-mock import placement/require style and existing array/style/dependency diagnostics remain in the retained log. TypeScript has **2 reproduced baseline errors**, described above; it is not green.

Native and real-provider observations are in REAL-PROVIDER.md and the screenshots. No combined release candidate was built/exported, no function was deployed, and no OTA was prepared or published. Session09 must complete the listed integration/runtime/device/backend/linguistic checks before release.

Versioned log copies have trailing whitespace removed for review; raw copies and superseded local diagnostic runs are retained outside the checkout under the sibling `recovery/superseded-evidence` directory. This does not change test outcomes, warnings or counts.
