# Solon improvements: review summary

**Date:** 28 October 2026
**Branch:** `feat/solon-audit-improvements`, worktree `../stash-wt-solon-audit`, based on `origin/main` ad044b6e.
**Status:** local commits only. Nothing is pushed, merged, deployed or published as an OTA, and no production settings or data were changed.

Detail: [IMPLEMENTATION.md](IMPLEMENTATION.md) (technical report) and [PROGRESS.md](PROGRESS.md) (running log). The audit it implements is [README.md](README.md).

---

## 1. What users would notice (once deployed and shipped)

| Area | Before | After |
|---|---|---|
| Verdict badge | Could say "skip" under a reply saying "buy it"; "Thanks!" could carry a "go" badge | Badge and words always agree, in every language; greetings, thanks, "already bought it" and "no jokes, please" carry no badge |
| Corrections and pushback | "£25 jacket… actually £180… come on, approve it" lost the jacket | Keeps the £180 jacket and its "not yet"; pushback gets a way forward (gap, date, cheaper option), not the same refusal |
| Saving advice | "Put aside £20 a week" stated as fact | "If you can spare £20 a week…" in all 8 app languages, because spare money isn't verified |
| Preferences | "No jokes" forgotten after ~12 exchanges; "call me bestie again" lifted every nickname ban | Preferences last the whole chat; allowing *bestie* allows only bestie, and it can be banned again |
| Doing things | "Log £12 for lunch" → "ask Atlas" | Solon chat shows the same confirm card Atlas uses (log a spend, goal, pot, money to a goal, day plan). Nothing is claimed as done until you confirm |
| App questions | "That's an Atlas question" | Answered directly, in chat and on calls |
| Useful requests | Emails and planning sometimes refused as "not my thing" | Explaining, comparing, planning and drafting money emails are in scope. If something needs a tool Solon doesn't have, it says exactly what's missing |
| Food | "Not my thing" | Says it can't search places or meal plans in this chat, helps from your numbers, and points to Atlas's food planner once |
| Calls | Cutting Solon off left it thinking you heard everything; numbers fixed at call start | Remembers only what you heard; numbers refresh every 3 minutes in the background |
| Memory | Solon couldn't see saved memories | Solon chat can **read** the memories you saved with Atlas (never saves, edits or deletes them; changes stay in Profile → Atlas memory). Turns on only with an app update |
| Characters | Six characters with shared reply templates | Distinct ways of seeing kept from the integration branch. Each now finds a workable route when the answer is no. Jokes and nicknames optional. Roast me, the swearing switch and hardship rules unchanged |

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

---

## 3. How it was checked

| Check | Result |
|---|---|
| TypeScript (`tsc`) | Clean |
| ESLint, changed files | Clean (one older warning in main's code) |
| Deno type-check of `gemini-proxy` | Clean |
| Deno character test | 29 passed, 0 failed |
| Targeted Jest (Solon, Atlas, purchase check, memory, i18n, voice) | 5,027+ passed, 0 failed |
| Full Jest suite | 33,448 passed, 1 failed. All 5 failing suites fail identically on untouched main: an attribution allowlist test, and 4 suites missing a package in the shared `node_modules` |
| Audit probes re-run | Every reproduced gap closed (see `probes-after.json`) |
| Independent code review | 5 real bugs found, all fixed with tests; see IMPLEMENTATION.md §Independent review |
| Deployed baseline (read-only) | `gemini-proxy` v197 (26 Oct); model `gemini-3.8-flash`, no override |
| **Live evaluation** | 147 of 200 authorized calls. **All 6 hard criteria pass** (no badge contradictions, no false "done", no Atlas handoffs, log card 6/6 vs 0/6 before). Automated judge (no human review): new version preferred in 26 of 42 cases (61.9%). Jacket weakness found and fixed (5ca46f3b); diagnostic re-run 7/7. Input tokens +48%. Latency unchanged at b2555a5f, but the jacket fix made those 7 replies about 3 s slower (p50 8.0 → 11.1 s). Only those 7 cases ran on the head. See [eval/RESULTS.md](eval/RESULTS.md) |

New test files: `solonAudit20261028.test.ts`, `solonConversationScript.test.ts`, `solonCallHeardAndFresh.test.ts`, `solonMemoryRead.test.ts`.

---

## 4. What is not done, and why

| Item | Status | Why / what it needs |
|---|---|---|
| Confirm-card check on a simulator | Not done | The simulator talks to the deployed v197, which doesn't have Solon cards. Running the proxy locally needs the service-role key, and I didn't pull a production credential |
| Device / audio testing of calls | Not done | Needs a real phone; the interruption fix is tested in code only |
| Food tools for Solon | Not done | The tool loop is inside the proxy and shares Atlas's free-try and location logic. Needs the same local-proxy test |
| More card types for Solon (edit, delete, budgets, shopping) | Not done | Left with Atlas until each is reviewed for Solon |
| Shorter prompts | Not done | Prompts grew (Solon ~23K → ~30K characters), mostly from the recovered work. Trimming without an evaluation could undo what was measured |
| Deploy `gemini-proxy` and ship an OTA | Not done | Needs your go-ahead, following `docs/deploy/ota-safety.md` |

---

## 5. Decisions for you

0. **Things the live eval surfaced.**
   - **Hardship:** Solon now goes straight to practical steps; the judge preferred a brief reassurance first.
   - **Thanks:** replies are plainer than before.
   - **African Mum** was the weakest voice.
   - **Help-me:** both versions sometimes invent a weekly saving amount there.

   None of these is changed yet.

1. **Ship it?** It goes out in two parts: a `gemini-proxy` deploy (server changes, live for everyone immediately) and an OTA (call screen plus the memory read). Both are reversible.
2. **Solon reading Atlas memories.** Built as you chose: read-only, and off until the app update. Consider a one-line notice so users know Solon can see them.
3. **Service-role key for a local test.** Only if you want the simulator card check and the food tools tried before a deploy.

---

## 6. Where to look in the code

- Badge and claim guards: `supabase/functions/_shared/atlasResponse.ts`
- Solon prompt, cards, app knowledge, memory block: `supabase/functions/_shared/atlasPrompt.ts`
- Preferences and nickname permissions: `supabase/functions/_shared/standingRequests.ts`, `replyAddressStrip.ts`
- Characters: `supabase/functions/_shared/solonCharacters.ts`
- Saving wording and translations: `purchaseCheck.ts`, `constants/i18n/languageRepairStrings.ts`
- Call screen: `app/solon-call.tsx`, `lib/voiceTurnLogic.ts`
- Memory read: `supabase/functions/_shared/atlasMemory.ts`, `clientCaps.ts`, `lib/gemini_v2.ts`
