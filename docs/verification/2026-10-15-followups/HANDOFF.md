# Session 09 follow-ups (worked overnight 14→15 Oct 2026, unattended)

Status words: implemented → tested → merged → sim-verified → prepared → deployed/published → live.
Each row names the furthest state reached. **Nothing was published or deployed in this session.**

| | |
|---|---|
| Branch | `codex/followups-2026-10-15` (worktree `../STASH_AI-followups`, node_modules symlinked to `../STASH_AI-scan-discovery`, identical lockfile) |
| Base | `origin/main` `e7ac97ae` (PR #121) |
| Merged | [PR #122](https://github.com/aimmatrix/STASH_AI/pull/122) → main `09eee0ab` (merge commit) |
| Native config | No change to package.json, lockfile, app.json, app.config.js, eas.json, plugins or native code since live iOS `8e8641b4`. JS only. |

## Gates (on the final code, HEAD `45b8b2d1` = the content merged as `09eee0ab`)

| Gate | Result |
|---|---|
| Full `npx jest` (JSON, judged by exit code) | **exit 0**: 999 suites, 29,635 passed, 0 failed, 54 skipped |
| `npm run test:release` | exit 0, 25/25 |
| `npx tsc --noEmit -p .` | only the 2 known `__tests__/groupChatLive.test.ts` errors |
| eslint on changed files (`tr '\n' '\0' \| xargs -0 npx eslint`) | 0 errors (61 warnings, all in untouched lines of big files) |
| `git diff origin/main -- package.json package-lock.json` | empty |

An earlier full run (before the calendar follow-up) had one failure in `splitNotifyRow.test.tsx`, a `waitFor` timeout while
`test:release` ran in parallel. It is unrelated to this branch and passed 3/3 in isolation. The final full run above is clean.

## Per task

### 1. Repo proxy matches the owner's language decision (merged; repo-only, live already behaves this way)
- **Changed:** `supabase/functions/gemini-proxy/index.ts` goes back to the live v192 lines:
  `makeProfileLanguageGetter` only, `languageDirectiveForUser({ lockEnglish: true })` for Atlas/Solon,
  `languageDirective` / `languageDirectiveOrEnglishLock`, and check-in uses `languageDirective(ciLangPayload, …)`.
  `_shared/language.ts` is now **byte-identical to live v192** (`resolveAiLanguage`, `requestLanguageDirective` and
  `resolveReplyLanguage` removed). The three-scans path, Atlas R9, `promptName` and main's group-plan guard are untouched.
- **Client:** `lib/gemini_v2.ts` imported `resolveReplyLanguage` to stamp `reply_language` on the reply. That stamp drives
  the TTS voice (`VoicePlaybackButton language=`, `solon-call` `replyLanguage`). Live iOS already has this code, so a Dutch user
  typing "Antwoord in het Engels" gets a Dutch reply (the server ignores the request) that is then voiced as English.
  It now stamps `turnLanguage.code`, the language the server actually answers in. The client still sends `payload.language`.
- **Tests:** `languageDirective.test.ts` and `languageContract.test.ts` now guard the live behaviour: the English lock,
  no override helper in the shared module or the proxy, two `reply_language: turnLanguage.code` sites, and check-in's plain directive.
  On the old code they fail 5 times; on the new code they pass (52/52).
- **Finding (not changed, a product decision):** under the English lock, the Atlas `languageDirective` is never empty. The live
  finalizer gates three English-only extras on `!input.languageDirective`: the thin-data caveat, the memory commitment note, and
  Solon's `openerConflict` / price-uncertain repair. So these are **off for every user on live**. Re-enabling them means
  treating `ENGLISH_ONLY_DIRECTIVE` as English, which changes what English users read, so it is left for the owner.
  (Task 4's new backstop uses `isEnglishReplyDirective()`, which handles the lock correctly.)

### 2. Smart Swap analytics (merged)
- `Analytics.merchantNudgeClicked({ category, intent_id })` now sends `intent_id: 'insight.merchant_nudge'`
  (`MERCHANT_NUDGE_INTENT_ID`). `MerchantNudgeCard` passes it. A schema-2 `CHANGELOG` `added_prop` row was added and
  `docs/analytics/catalogue.json` regenerated.
- Tests: new `merchantNudgeAnalytics.test.ts` covers the PostHog payload, no sanitiser edits, no policy violations and the
  changelog row. `contextualMoneyActions.test.tsx` asserts the card call. Catalogue and feature tests are green.

### 3. Small UI and i18n fixes (merged; each has a test that failed first)
| | Root cause | Fix | Test (failed first) | Simulator |
|---|---|---|---|---|
| a. "€25.99" in Dutch | onboarding `formatMoney` used `toLocaleString(undefined)` (device locale) | opt-in `formatMoney(amount, symbol, language)`. A comma-decimal UI language (nl/de/es/it/tr use `.` grouping, fr a narrow nbsp) is built from a fixed en-US form. `SwipeV3Screens` passes `draft.languageCode` for the daily figure and every row figure. Other callers are unchanged (no global change). | `swipePlanLocaleMoney.test.tsx` (9 failed first) | nl/EUR "€27,41 per dag", "€25,99"; en/GBP "£38.03", "£13.49"; default and AX5 text |
| b. "Discard" in English | `goalTargetStrings.ts` assumed a shared table had "Discard". On live `8e8641b4` none did. Main has it via `sharedGoalPlanStrings` | guard on every `translateUiString('…')` literal in GoalTargetSheet; comment corrected (one translation per source, so no duplicate) | `goalTargetSheetI18n.test.ts`: **7 failures on `8e8641b4`**, passes on main | not native (needs a signed-in goal) |
| c. "1/0" at AX5 | payday grid text uncapped in 7 columns at 390pt | `CALENDAR_FONT_CAP = 1.3` on dates, month labels and weekday letters, `numberOfLines={1}`, cell height from the capped scale. At AX5 the sim also showed "no/v" month labels and 136pt cells, so the cap covers the whole grid. | 2 tests in `swipePlanLocaleMoney.test.tsx` | `3c-nl-payday-AX5-grid.png`, `3c-en-payday-AX5-grid.png` |
| d. "Save changes" below the fold | button was the last scroll child | `PlanSheet` `footer` (existing support; other sheets untouched) | `localeSheetFooter.test.tsx` | small phone, default: button at y=758/844; AX5: button pinned, chips scroll above |
| e. statement vs screenshot allowance | BankImportScreen reused the scanner's "N free scans left" | "1 free statement check left", "{count} free statement checks left", "Your first statement check is free — no card needed.", and the 402 text, in all 8 languages (informal register, `{count}` intact) | `statementCheckCopy.test.ts` (29 failed first) | not native (needs an account) |
| f. email as name | `nickname ?? username ?? user?.email` | `profileHeaderName()` = preferred name (nickname, else first word of `user_metadata.full_name`, never something containing "@"), else `@username`, else "Add your name" (already translated). Avatar initial from the same name. Subline drops a repeated @handle. | `profileHeaderName.test.ts` | not native (needs an account) |

### 4. Atlas text vs card disagreement (merged into repo; **v193 candidate staged, NOT deployed**)
- **Root cause:** for a `yes_if` judged against today, `checkPurchase` sets `wait_until`, so Atlas's card headline is
  "Yes, if you wait until {date}" (`lib/affordabilityResult.ts`). The verdict sentence the prompt hands Atlas (`meaning:`),
  and the failed-model fallback, said "Yes, if you go easy after: …". Two different conditions for one verdict.
  (The card is Atlas-only, see `persona === 'atlas'` in `app/assistant/[id].tsx`.)
- **Fix:** `purchaseVerdictSentence` (Atlas, `uses_future_days` with `wait_until`) now says
  "Yes, if you wait until Friday 25 September: ₦2,000 is more than today's ₦1,500, and your daily allowance covers it by then."
  New `_shared/affordabilityProse.ts` `cardProseConflict()` is an English-only lexical backstop: it flags another condition
  ("go easy"), another weekday, a stand-alone yes under a wait or not-yet card, or a refusal under a yes card.
  `finalizeAtlasResponse` replaces conflicting prose with that sentence (telemetry `cardProseRepaired`).
  Translated replies rely on the corrected sentence. Solon is unchanged.
- **Tests:** `atlasCardProseAgreement.test.ts` (13). `purchaseCheck.test.ts` was updated for the new wording.
- **Candidate:** `~/Downloads/Projects/proxy-deploys/2026-10-15-gemini-proxy-v193-candidate/` = live v192 copy + only this diff,
  applied 3-way. The one conflict sat next to live's Solon small-overrun branch; both were kept. README, `v193-vs-v192.diff`,
  `SHA256SUMS`.
  Guard run on a full overlay (repo HEAD with the bundle over `supabase/functions`) against a v192 baseline:
  **0 new failures**. The 8 card/prose assertions fail on v192 and pass on v193. 80 assertions fail on both
  (repo-vs-live drift: live has Solon character, recap and coach-intensity work that main's tests don't describe).
  The earlier read-redirect approach couldn't resolve live-only files (`solonTurnKind.ts`), hence the overlay.
- Live verified before staging: gemini-proxy **v192**, ACTIVE, verify_jwt false.
- **Repo/live drift to know about:** the live v192 `_shared` files differ from main in 10 files beyond this change
  (Solon reply paths, `smallTalkFallbackEnvelope`, `openerConflict`, `ACTION_ASK_RE`/state claims, solonTurnKind…).
  Main's repo proxy is **not** a safe deploy source. Always build from the live copy.

### 5. Free-scan announcement timing (test only, no product change)
- Verified: `scanGiftVisible` is in `DashboardModalBlockingState`, counts in `hasBlockingDashboardModal`, and is fed live
  through `scanGiftVisibleRef`. The Home effect checks `deferSecondaryPrompts()` before loading the ack **and** again after
  its 2s timer, and shows once per user (attempted ref + server ack).
- Added: a test that it waits while **each** of the other 17 surfaces is up, including a pending notification ask.
- **Caveat:** this guarantees it never **stacks** on another prompt. If another auto-prompt (for example the notification
  pre-prompt) shows and is closed, the announcement can still follow ~2s later **on the same Home visit**. Making "never on
  the same visit" literal needs a one-prompt-per-visit budget, which is a product change the brief said not to make.

### 6. Gates: see the table at the top.

### 7. Simulator (signed out only)
`S09 Small 17e` (17BB8792…), dev client 2.3.3 (146), JS from this worktree via Metro `:8131` with a temporary `.env` symlink
(**removed**). Driven with `axe`. Text size reset to `large` at the end. Metro stopped. Screenshots in `sim/`:
nl/EUR and en/GBP, default and AX5, for 3a, 3c and 3d. 3b, 3e and 3f need a signed-in account and were not natively verified.
The sim's onboarding draft is now English/GBP at the payday step. Still seen at AX5 and pre-existing: uncapped titles and
long Dutch words breaking mid-word ("apparaatinstellin/gen").
I started Metro with a background shell rather than the preview tool, because the preview tool reads `.claude/launch.json`
from the stale primary checkout, which must not be touched.

### 8. Shipped to main: PR #122 merged with `--merge` → `09eee0ab`. This handoff follows in a docs-only PR.

### 9. iOS OTA: **PREPARED, not published**
| | |
|---|---|
| Served before prepare | iOS 2.3.3 group `cd555db7`, update `01a13c22…`, commit `8e8641b4` (`eas update:view`, 14 Oct ~23:00 BST), an **ancestor** of `09eee0ab` |
| Source | detached `origin/main` `09eee0ab`, clean tree, no `.env` |
| Command | `npm run ota:prepare -- --platform ios`, exit 0 (EAS production env, dotenv off, Metro cache cleared) |
| Export dir | `/Users/ammad/Downloads/Projects/STASH_AI-followups/dist/ota-jh4UuL` (80 sealed files, platforms `["ios"]`) |
| Launch bundle | `_expo/static/js/ios/index-083f5572dbfb5736472ce97f7a88227c.hbc`, sha256 `58f07800f061e4ef8ffb55b2379bdd359e6143e5cc1ee972882bd032d2d7488a` |
| Receipt | `ota-verified.json` sha256 `444427971bdf08563b76db3eb31bb95cb48b1182b30e9d7e3a7ec7ad7ea38ce1`, configuration `6d7ada5600b884f3…` (same as the live release) |
| Sentry | source maps uploaded, debug id `31a3ea5c-c29c-4b1c-948e-80cb04d2f102` |
Android was not prepared, by instruction. Android stays on `f70e9392` @ `e6c5d14f` (`codex/session09-android-231`).

### 10. Post-release health since 14 Oct 20:00 UTC (read-only, counts only)
- **Sentry** (`astra-ai-t0/react-native-ga`): **0 error events in the last 24h**. The last error was 11 Oct on 2.3.3+145. The 14-day
  query returns data, so the search itself works. No per-update breakdown was possible because there were no events.
- **Supabase logs:** gemini-proxy v192 ran 10 invocations: 5 Atlas turns (20:58–21:15 UTC), 4 chat, 3 TTS, 3 simulate.
  Function logs had no warnings or errors (only boot/shutdown and info). Edge logs had no 5xx (only 2xx, 10× REST 401 and 5× auth 403).
  Postgres had no ERROR/FATAL.
- **Tables:** `free_scan_requests` 0 rows; `atlas_message_requests` 0 rows (total and since 20:00).
  The 5 Atlas turns came from iOS 2.3.3 build 146 (dev client, 4) and build 145 (store, 1). Telemetry doesn't record the
  OTA update id, so it's **unverified** whether any `cd555db7` client has sent an Atlas message yet. Store users get the OTA
  on their next cold launch. **Re-check after a day of traffic:** if Atlas calls from 145 continue and the table stays empty, the R9
  path is not writing.

## Commands left for the owner (none were run)
1. **Device check** (before 2): install the prepared candidate path on a 2.3.3 release device via your normal process. Cold
   launch, background and foreground. Onboarding in Dutch/EUR (plan amounts "€25,99", payday at the largest text size, and the language sheet's
   save button), the Profile header, and the statement screen's "free statement check" line.
2. **iOS OTA publish** (after 1). First re-check that iOS still serves `8e8641b4` (`eas update:list --branch production`):
   ```bash
   npm run ota:publish -- '/Users/ammad/Downloads/Projects/STASH_AI-followups/dist/ota-jh4UuL' 'Dutch amounts with a comma, payday calendar at large text, language sheet save button, statement-check wording, profile name never your email'
   ```
   If anything else was published to iOS 2.3.3 first, prepare again from a commit that descends from it. Rollback, only if
   this update breaks launch: republish group `cd555db7` through the authorized rollback path in `docs/deploy/ota-safety.md`.
3. **gemini-proxy v193** (independent of 1 and 2; the client card is unchanged). Re-check that live is still v192, then:
   ```bash
   mkdir -p /tmp/gp-v193/supabase && cp -R ~/Downloads/Projects/proxy-deploys/2026-10-15-gemini-proxy-v193-candidate/functions /tmp/gp-v193/supabase/functions && cd /tmp/gp-v193 && supabase functions deploy gemini-proxy --project-ref inilmwnucqhxdnznlidt --use-api --no-verify-jwt --import-map supabase/functions/gemini-proxy/deno.json
   ```
   Rollback, only if needed: deploy `2026-10-14-gemini-proxy-v192-live-session09` the same way.
4. **Decisions for the owner:** (a) re-enable the English-only finalizer extras that the English lock switched off (task 1
   finding); (b) whether "never on the same Home visit" should become a one-prompt-per-visit budget (task 5 caveat).
