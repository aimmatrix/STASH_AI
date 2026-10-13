# Next EAS build plan — created 13 Oct 2026

Branch `release/next-eas-2026-10-13`, worktree `/Users/ammad/Downloads/Projects/STASH_AI-next-eas`,
built on `origin/main` `4b6ba0cf` (PR #104), since merged with `origin/main` `ffaaf83c` (PR #105). Nothing here has been built, pushed, published,
deployed or submitted. A search of the repo, release memory and open worktrees on 13 Oct found no
earlier "next EAS build" plan, so this file is the plan; add other features to the table below.

## Build identity

| Item | Value |
|---|---|
| App version | **2.3.4** (owner decision 13 Oct; `app.json` `version` bumped from 2.3.3 in this branch) |
| iOS build number | Assigned by EAS (`production` has `autoIncrement` with `appVersionSource: local`). `app.json` holds 146 now, so expect 147 if nothing else builds first. Verify against ASC's own Build Uploads list before building; do not hand-edit |
| Android versionCode | Assigned by EAS the same way. `app.json` holds 22, so expect 23. Verify against Play before building |
| Platforms | **iOS and Android** (owner decision 13 Oct). Two EAS production builds from the same commit; Play submit profile currently targets the `alpha` track, confirm the track at submit time |
| Live store version (iTunes lookup, GB, 13 Oct) | 2.3.3, released 10 Oct 14:40 UTC |
| Rules | `check-env` guard must pass, never skipped; ASC release type "Automatically release"; owner device-tests before Submit for Review |

All fixes in this plan ship as **2.3.4**. `runtimeVersion` uses the `appVersion` policy, so 2.3.4 is a
new runtime: nobody on 2.3.3 receives these client changes by OTA, only by updating from the store.
Server-side changes (below) reach every client version as soon as they are deployed. The what's-new
carousel is gated on a changed app version (`lib/whatsNew.ts`), so returning users will see it on first
open of 2.3.4: check its copy covers what is actually in this build, or is intentionally empty.
Version gates in code (`>= 2.3.3` for Home Focused, `>= 2.3.2` for swearing) are minimums and stay satisfied.

## Features in this build

| Feature | Status | Notes |
|---|---|---|
| **Solon conversation improvements** | queued for next build, not deployed | Entry below |
| Animated Solon character avatars (#103) and flip-off reaction (#104) | on the base, not re-verified here | JS-only; not in any served OTA at last check (memory, 13 Oct) |
| Behaviour measurement v1, quick-expense write-ahead save, safe sign-out (#102 and earlier) | on the base, not re-verified here | Already live in iOS 2.3.3 OTA lineage per memory |
| Solon middle finger follows the server's swearing state (#105) | included, merged into this branch (`6217d2c5`) | Adds a `solon_swearing` flag to the Solon response (server) and the client gate; not yet deployed |
| `fix/solon-voice-language` d9e93678 (Shifu spoke Chinese) | **included** (owner decision 13 Oct), merged as `59db5ac7` | Client + `gemini-proxy`/`tts-stream`/`whisper-stt` source. Server half is already live (see Server rollout). Clean merge, no conflicts |
| `feat/group-goal-plan` a9f92e57 (shared goal planning) | **not in base, TBD** | Its `gemini-proxy` guard is already deployed; the client is not merged. Merging it conflicts with this branch in `lib/analytics.ts` and in `supabase/migrations/20261009233341_shared_goal_commitments.sql` (main already holds a different, drift-recording version of that file); resolve deliberately and check live migration state first |

## Solon conversation improvements

**Status: server deployed (`gemini-proxy` v186, 13 Oct 12:19 UTC); client in the 2.3.4 builds; not submitted to either store; not device-tested.** (Owner decision 13 Oct: skip the sampled model check, ship on offline checks.)

What users should notice: Solon answers the actual question in the selected character's own voice;
a corrected price or a changed split changes the verdict; text chat now remembers requests such as
"no nicknames, no jokes" past the history window; thanks and greetings get a short answer instead of
a purchase review.

### Source
- Integration commits on `release/next-eas-2026-10-13`: `92a5c295` (Solon branch merged into `origin/main` `4b6ba0cf`, full history kept), `59db5ac7` (voice-language fix `d9e93678`), `6217d2c5` (`origin/main` `ffaaf83c`, PR #105).
- Source branch: `codex/solon-conv-a1-integration`, evidence head `bc987cb3`, final production source `1bc1d3de`, sampled conversation source `d9bf399e`. 53 commits past merge-base `5ea9200f`.
- Only conflicts, both in the `lib/solonCall.ts` return value of `brainTurn`: resolved by keeping the cleaned spoken `transcript_out` (this feature) together with main's `verdict` (#103) and `swearing` (#105) fields.
- At `92a5c295`, `supabase/functions` was byte-identical to the evaluated `bc987cb3`. It no longer is: `59db5ac7` and `6217d2c5` add server changes (below), one of which **changes the evaluated prompt**. No package, `app.config.js` or `eas.json` change in the merged branches; `app.json` differs only by the 2.3.4 version.

### Client inclusion (must be in the binary or OTA)
- `c3d5be5f` Solon text chat uses the call's history window and preference carry (`app/assistant/[id].tsx`, `windowHistory`, `normalizeHistoryRoles`).
- `a16fea9b` preferences kept across a long call; lifts on request; cleaned spoken replies (`lib/voiceTurnLogic.ts`, `lib/voice/spokenReply.ts`, `lib/solonCall.ts`).
- Both are JavaScript only, but the decision is to ship them in the 2.3.4 binary. No OTA to 2.3.3 is planned or authorised.

### Server prerequisites (not shipped by EAS)
The prompt, purchase-state parser and finalizer run in Supabase. See "Server rollout".

### Verification done (13 Oct, integrated checkout)
- 100 Solon, voice and language Jest suites on the final branch (`6217d2c5`): 4,450 passed, 27 skipped, 17 snapshots (a wider set than the source report's 24 suites; includes `simulatePrompt`, `whisperPrompt`, `ttsStreamRoute`, `languageDirective`).
- Types: only the two pre-existing `groupChatLive.test.ts:62-63` errors; full type check is not green.
- Lint on changed non-server TS/TSX: 0 errors, 21 warnings (includes the merged-in files). `git diff --check` clean outside recorded evidence files.
- Deno-style shared tests were **not re-run** here (no `deno` installed). The source report records 29/29 under Node.

### Evidence, kept as reported (source branch)
2,077 tests passed / 3 skipped / 17 snapshots; targeted lint 0 errors / 23 warnings. Automated preference 91.4% on the known set (35 pairs) and 100% of non-ties on the fresh set; character identification 80% on both; Recap fresh identity 3/6 (its three conditionals read as Solon); two provider timeouts recorded; scorer false positives and the post-hoc corrections are kept in `docs/verification/2026-10-13-solon-finish/`. No device, audio, simulator or production check was done. These are comparative automated results, not human acceptance.
**The evidence no longer applies directly to the final branch.** The voice-language fix makes `gemini-proxy` append an English-only directive to every Atlas/Solon system prompt for English (or unset-language) users, text and voice (`languageDirectiveForUser({ lockEnglish: true })`, `_shared/language.ts`). The evaluated prompts did not contain it. Revalidation required before the claims in this section are repeated for 2.3.4: re-run the offline deterministic suite and prompt snapshots on the final bundle, then a short sampled model check (character identification, preference, naturalness) against the same frozen inputs. The model check needs a **new request allocation**; the previous one is spent (192 of 200). The evidence also does not cover the merged client (avatar mood, finger gate, history windowing in the real UI).

## Server rollout — DONE 13 Oct 12:19 UTC (`gemini-proxy` v186)

Deployed from a staged bundle (CLI `supabase functions deploy gemini-proxy --use-api`), built as `6217d2c5`
server files + the deployed-only group-plan guard. Verified after deploy: live source pulled back and
byte-identical to the bundle (53 files, 0 mismatches), `verify_jwt` still false, action list live-minus-bundle empty.
Just before, another session had deployed v185 (PR #105's `solon_swearing` flag); the bundle was re-compared against
v185, so that change is kept. **Rollback target: v185**, saved outside git at
`/Users/ammad/Downloads/Projects/STASH_AI-deployed-snapshots/gemini-proxy-v185-pre-solon-2026-10-13/`
(v184 is also saved). No live traffic had hit v186 when checked, so no live behaviour is verified yet.
Pre-deploy offline checks: full Jest 925 suites / 26,243 tests passed; `test:release` 25 passed; deterministic suite
output identical to the evidenced run in every section; `check:env production` OK.
The steps below are what was followed; the live smoke test (step 4) is still owed.

### Original plan (kept for the record)

Deployment targets: **`gemini-proxy` is the only function that must be deployed.** The changed Solon
`_shared` modules (`atlasPrompt`, `atlasResponse`, `conversationStyle`, `personaCore`, `purchaseCheck`,
`solonCharacters`, `solonTurnKind`, `standingRequests`) all bundle into `gemini-proxy` (via
`simulatePrompt` and `whisperPrompt` too). `whisper-stt` and `tts-stream` need nothing: deployed
`whisper-stt` v51 is byte-identical to this branch, and deployed `tts-stream` v54 is identical except for
the two Solon shared modules it only uses for `SOLON_CHARACTER_IDS`. The four `solon-bench-*` functions
(deployed mid-September) and `analyze-bank-statement`/`invite-preview` (import the additive `language.ts`
and `validation.ts`) only pick up changes if redeployed. No migration. No new secret.

Deployed vs this branch (read-only, 13 Oct): `gemini-proxy` is v184, updated 13 Oct 01:48 UTC, ezbr
`0619e034…`. Of its 53 files, `language.ts` and the voice-language `index.ts` hunks now match the branch.
The remaining differences are:
1. **Deployed-only:** `_shared/groupPlanReply.ts` and the group-plan hunks in `index.ts` (from `feat/group-goal-plan`, unmerged and not in 2.3.4). **A deploy built from this branch alone would silently remove the group shared-plan guard.**
2. **Branch-only (intended):** the Solon conversation files, the Solon reply-path log line in `index.ts`, and PR #105's `solon_swearing` response flag.

Order:
1. Build the deploy bundle from `6217d2c5` **plus** the server parts of `feat/group-goal-plan` (`groupPlanReply.ts` and its `index.ts` hunks; they auto-merge with this branch's `supabase/functions`), then diff it against the deployed snapshot: the only differences must be the branch-only items in 2 above.
2. Run the Solon suites and the Deno-style `solonCharacters_test.ts` on that bundle, and the revalidation in the Evidence section.
3. Owner approval, then deploy `gemini-proxy` (never `supabase db push`).
4. Smoke-test live as a Pro and a free user: text and voice price correction, "why?", split cancel, the group chat plan reply, a Shifu voice turn (English only), and that a Solon response carries `solon_swearing`. Watch the `[gemini-proxy] solon reply path` log line and error rate for the first hour.
5. Only then publish the client (build).

Backward compatibility: no schema or response-shape change; `purchase_total_clarification` is a log/telemetry path only. Old clients work against the new server, and the new client works against the old server (history windowing is client-side) with the old behaviour, so server-first is safe and a client-first release would simply show no improvement.

Rollback reference: current deployed source is saved outside git at
`/Users/ammad/Downloads/Projects/STASH_AI-deployed-snapshots/gemini-proxy-v184-2026-10-13/`
(53 files, README holds the hash). Roll back by redeploying that bundle. The previous
`gemini-proxy` before this change is v184 itself. Do not roll back to `origin/main` source:
it lacks the deployed-only group-plan guard and the voice-language change.

## Remaining gates before building

- Confirm the EAS-assigned build numbers against ASC (iOS) and Play (Android); device-test both platforms; decide whether `feat/group-goal-plan` joins 2.3.4 (default: no, its server guard stays deployed-only).
- Full release gate on the final branch: `npm run test:release`, full `npx jest`, `npx tsc --noEmit` (expect only the two known errors), `npm run lint`, `check-env` guard, EAS production env vars mirror `.env`.
- Server rollout steps 1-4 complete before the client reaches users.
- Device and voice smoke test on a real iPhone (and Android if shipped), on a release-profile build or a compatible release device. Cover, in text and voice: price correction after "why?", split cancellation, an unresolved payer change ("my friend only covers half"), quantity change then new total, a preference ("no nicknames") surviving long history trimming, greetings and thanks, all seven voices (Solon, Mum, Aunty, Banker, Bestie, Shifu, Recap), intensity and consent controls (including swearing off for under-18 or unconfirmed users), the avatar mood and flip-off with the merged client, Shifu and the other voices answering English-only for an English user while an Arabic, German or other non-English user still gets their own language, a stray non-Latin transcript from speech-to-text being dropped, a provider failure (airplane mode and a slow reply) and Atlas arithmetic and plan answers unchanged.
- Atlas regression: run the Atlas suites and an Atlas spot check against the final deployed bundle.
- Mark "live" only after the server is deployed and verified and the client build is released; an EAS binary alone does not make this feature live.
