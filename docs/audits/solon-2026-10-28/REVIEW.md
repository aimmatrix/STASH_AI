> **Superseded (29 Oct 2026).** Kept as the record of its date. Current status, results and open items are in [COMPLETION-2026-10-29.md](COMPLETION-2026-10-29.md); claims below about the decision guard, card persistence, the evaluation harness and readiness are out of date.

# Solon improvements: review summary

**Date:** 28 October 2026
**Branch:** `feat/solon-audit-improvements`, worktree `../stash-wt-solon-audit`, based on `origin/main` ad044b6e.
**Status:** local commits only, head `0a3391b7` or later. Nothing is pushed, merged, deployed or published as an OTA, and no production settings or data were changed.
**Updated 28 Oct evening** after the independent review of 5f7570c9 (`STASH_AI-main/docs/audits/solon-2026-10-28/review/REVIEW.md`); see §6.

Detail: [IMPLEMENTATION.md](IMPLEMENTATION.md) (technical report) and [PROGRESS.md](PROGRESS.md) (running log). The audit it implements is [README.md](README.md).

---

## 1. What users would notice (once deployed and shipped)

| Area | Before | After |
|---|---|---|
| Verdict badge | Could say "skip" under a reply saying "buy it"; "Thanks!" could carry a "go" badge | An approving opening under a "not yet" or "wait" is kept only when its condition matches the checked facts (saving the gap, a cap within the limit, payday or the computed day for a "wait"); otherwise the checked sentence replaces it. Checked by wording in all 8 app languages, so it repairs plain contradictions but is not proof for every phrasing. Greetings, thanks, comparisons, "already bought it" and "no jokes, please" carry no badge |
| Corrections and pushback | "£25 jacket… actually £180… come on, approve it" lost the jacket | Keeps the £180 jacket and its "not yet"; pushback gets a way forward (gap, date, cheaper option), not the same refusal |
| Saving advice | "Put aside £20 a week" stated as fact; the model sometimes made up "£45 a week" | "If you can spare £20 a week…" in all 8 app languages, because spare money isn't verified. A weekly amount the app didn't compute (and the user didn't give) is replaced by the computed one |
| Preferences | "No jokes" forgotten after ~12 exchanges; "call me bestie again" lifted every nickname ban | Preferences last the whole chat; allowing *bestie* allows only bestie, and it can be banned again |
| Doing things | "Log £12 for lunch" → "ask Atlas" | Solon chat shows the same confirm card Atlas uses (log a spend, goal, pot, money to a goal, day plan). Nothing is claimed as done until you confirm |
| App questions | "That's an Atlas question" | Answered directly, in chat and on calls |
| Useful requests | Emails and planning sometimes refused as "not my thing" | Explaining, comparing, planning and drafting money emails are in scope. If something needs a tool Solon doesn't have, it says exactly what's missing |
| Food | "Not my thing" | Says it can't search places or meal plans in this chat, helps from your numbers, and points to Atlas's food planner once |
| Calls | Cutting Solon off left it thinking you heard everything; numbers fixed at call start | Only sentences that finished playing count as heard; a sentence cut mid-way is marked unheard, and so is audio that failed. Numbers refresh every 3 minutes in the background. Not yet tried on a phone |
| Memory | Solon couldn't see saved memories | Solon chat can **read** the memories you saved with Atlas (never saves, edits or deletes them; changes stay in Profile → Atlas memory), except when Solon is on Roast me. Turns on only with an app update |
| Characters | Six characters with shared reply templates | Distinct ways of seeing kept from the integration branch. Each now finds a workable route when the answer is no. Jokes and nicknames optional. Hardship replies start with a short acknowledgement, then practical steps and free help, no app plugs. Thank-yous stay in character. African Mum is warm practical care; a sentence mocking a second ask ("begging…") is removed. Roast me and the swearing switch unchanged |

Also fixed, on **Atlas**: since 14 Oct, English users never got the thin-data caveat ("this is based on your balance only…") or the two memory notes, because of a language check bug. Restored.

---

## 2. Commits (oldest first)

| Commit | What |
|---|---|
| 2c650315 | Audit report and evidence added unchanged |
| 9a3c2ec8 | Recovered the integration branch's conversation fixes, keeping main's newer work (Recap removed, translations, voice) |
| 970e0145 | Badge/advice agreement, conditional saving wording, precise nickname permissions |
| 634fe650 | Solon confirm cards, shared app knowledge, broader scope, honest food limit |
| d8778d57 | One purchase policy (removed a conflicting rule of thumb), help instead of repeated refusals |
| 4cfe4611 | Calls: remember what was heard; refresh stale numbers |
| 9e5692f1 | Whole-conversation test for all six characters; found and fixed "no jokes" getting a badge |
| e3878b59 | Fixes from an independent code review (5 real bugs) |
| 20845ab5 | Implementation report |
| 28f68e4d | Atlas English-only notes restored; history-trim size fix |
| b2555a5f | Solon reads saved memories, read-only |
| cb2fda0e | Live evaluation plan and harness, committed before running |
| 5ca46f3b | A "not yet" now always carries its computed saving route (found by the live eval) |
| b49a9bcd | Eval run-1 kept as recorded; run-2 diagnostic pre-registered |
| 5f7570c9, 05c0d590 | Eval results; report brought to the head (another session) |
| 7e9afbf4 | Review findings 1, 2 and the roast-memory note |
| 5d0928ac | Review finding 3: one call plan for the proxy and the evaluation |
| 1e6e0a85 | Help-me keeps the item; honest weekly figures; hardship, thanks, African Mum; app manual only on app questions; scope line |
| 21bfa1dc, 92d249d9 | Action-card integration test; final evaluation harness |
| a6a2acff | Final evaluation and device checklist pre-registered, before any call |
| 955d9131, a1fc1376, d910d6b2 | Fixes from the smoke diagnostic: comparisons carry no badge; Mum's pushback |

---

## 3. How it was checked

On head `d910d6b2` (code) unless marked.

| Check | Result |
|---|---|
| TypeScript (`tsc`) | Clean |
| ESLint, files changed since 5f7570c9 | 0 errors in new code; 2 pre-existing `__dirname` errors in the run-1 harness, left unchanged so its runs stay reproducible |
| Deno type-check of `gemini-proxy` | Clean |
| Deno character test | 29 passed, 0 failed |
| Targeted Jest (Solon, Atlas, purchase check, memory, i18n, voice, TTS, caps, proxy guards, action cards) | **150 suites, 5,555 passed, 0 failed**, 28 skipped, 17/17 snapshots |
| Full Jest suite (at 92d249d9; later commits re-run in the targeted set) | 1,104 suites passed; **33,539 passed, 1 failed**, 54 skipped. The 5 failing suites fail identically on untouched main ad044b6e: `attributionKeys` (1 test) and 4 `stashPet`/`stashBot` suites that can't load `react-native-webview` from the shared `node_modules` |
| Review probes re-run | All four affordability cases repaired; roast memory off; see `probes-after-review.json` and the companion `probes-after-review.cjs` (interruption and the evaluation request through the new paths) |
| Independent review of 5f7570c9 | 3 findings + 1 note, all resolved with tests (§6) |
| Live evaluation run-1/run-2 | Unchanged: [eval/RESULTS.md](eval/RESULTS.md). Measured with harness settings that differ from production (review finding 3); its latency figures do not describe production |
| **Final evaluation** | **Not run.** Pre-registered in [eval/FINAL-PLAN.md](eval/FINAL-PLAN.md); needs about 420 more calls, which have not been authorized |
| Smoke diagnostic (production settings, candidate only, no judge) | 23 calls of the 53 remaining: 16 cases, then 4 + 3 re-checks after fixes. All turns answered; p50 2.7 s, p95 4.3 s on the first 16; one 12.0 s attempt timed out on a re-check (that run's 1-call cap blocked the retry production would make). ~9,500 prompt tokens per turn. Found 2 defects: the comparison badge (fixed, re-checked live) and African Mum mocking a second ask (2 of 3 samples after two prompt changes; now removed by a guard, verified offline on the live reply, not re-checked live). Records in `eval/final-smoke*` |

New test files since the review: `solonReviewFixes20261028.test.ts`, `solonEvalParity.test.ts`, `solonActionCardIntegration.test.tsx`.

---

## 4. What is not done, and why

| Item | Status | Why / what it needs |
|---|---|---|
| Final matched evaluation (≥60 pairs, ≥70% preference, character ID, conversations) | Not run | Needs an authorized budget of up to 420 calls; harness and plan ready |
| Human review | Not done | Blinded packet is generated from the final run (`human` command) |
| Device / audio testing of calls and cards | Not done | [DEVICE-CHECKLIST.md](DEVICE-CHECKLIST.md) |
| Real database write of a Solon card | Not done | The card path is tested against a mocked RPC; `log_manual_transaction` itself is unchanged by this branch. On the device checklist |
| Food tools, more card kinds for Solon | Not done | As before |
| Shorter prompts | Partly | The 11.6k-character app manual (plus troubleshooting) no longer rides on thanks, greetings and hardship turns: -13.6k characters there. Purchase-turn prompts are unchanged in size (+0.2k; African Mum +1.1k) |
| Deploy `gemini-proxy` and ship an OTA | Not done | Needs your go-ahead, following `docs/deploy/ota-safety.md` |

---

## 5. Decisions for you

1. **Authorize the final evaluation** (up to 420 calls), and say who does the human ratings.
2. **Ship it?** Two parts: a `gemini-proxy` deploy (server, live for everyone at once) and an OTA (call screen, memory read cap). Not before the device checklist.
3. **Solon reading Atlas memories:** consider a one-line notice.

---

## 6. Independent review of 5f7570c9: resolution

| Finding | Reproduced | Fix | Evidence |
|---|---|---|---|
| **P1** Conditional wording bypassed the contradiction repair ("Yes, buy it if it makes you happy", "after lunch"; Spanish passed on the model's tag) | Yes, all four probe cases | `solonDecisionGuard.ts`: an approval under a wait/skip passes only with a condition the computed facts support; opener, negation and condition words for all 8 app languages | `solonReviewFixes20261028.test.ts` (8 languages, kept and repaired cases), updated `atlasResponse.test.ts`; review probes |
| **P2** An interrupted call kept a started sentence as heard | Yes | `createHeardReplyTracker`: heard = sentences that played to the end; the one playing at a tap is marked unheard; a later-chunk synthesis failure and a first-chunk failure also mark the history; the call prompt explains the notes | Tests drive the real `runChunkedPlayback` with taps in the first and second sentence, between sentences, truncation and chunk-0 failure. Device test pending |
| **P2** Evaluation settings differed from production | Yes | `_shared/atlasCallPlan.ts` used by the proxy and by `scripts/bench/solonEvalCall.ts`; new harness `solon-final-eval.cjs` | `solonEvalParity.test.ts` (request body, deadlines, fallback model, purchase fallback, regenerate, call cap; proxy source pinned); `parity` command passes on both snapshots |
| Note: roast memory used the Atlas flag | Yes | `isSolonMemoryReadTurn` also requires Solon's stored style is not `roast` | Tests: balanced/gentle read, roast none, memory switch off none, no write path |
| Quality: hardship, African Mum, thanks, invented weekly figures | From run-1 replies | Prompt changes plus two deterministic guards (weekly figures; ridicule of a second ask); help-me keeps the item, so it now gets the badge and the computed route | Smoke replies; regression tests. **Not yet shown by a matched evaluation** |

---

## 7. Where to look in the code

- Badge and claim guards: `supabase/functions/_shared/atlasResponse.ts`
- Solon prompt, cards, app knowledge, memory block: `supabase/functions/_shared/atlasPrompt.ts`
- Preferences and nickname permissions: `supabase/functions/_shared/standingRequests.ts`, `replyAddressStrip.ts`
- Characters: `supabase/functions/_shared/solonCharacters.ts`
- Saving wording and translations: `purchaseCheck.ts`, `constants/i18n/languageRepairStrings.ts`
- Call screen: `app/solon-call.tsx`, `lib/voiceTurnLogic.ts`
- Memory read: `supabase/functions/_shared/atlasMemory.ts`, `clientCaps.ts`, `lib/gemini_v2.ts`
- Decision guard, weekly figures, pushback: `supabase/functions/_shared/solonDecisionGuard.ts`
- Call plan shared by the proxy and the evaluation: `supabase/functions/_shared/atlasCallPlan.ts`, `scripts/bench/solonEvalCall.ts`, `scripts/bench/solon-final-eval.cjs`
- Help-me follow-ups and comparisons: `supabase/functions/_shared/purchaseCheck.ts` (`isRouteAsk`, `isComparisonQuestion`)
