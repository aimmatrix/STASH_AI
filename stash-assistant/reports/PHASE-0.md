# Phase 0 report: one codebase
Branch and commit: feat/stash-assistant-product @ c697246a (worktree /Users/ammad/Downloads/Projects/stash-wt-assistant-product; this report is committed on top)
Gates (whole branch, keys unset, each run alone, no pipe): typecheck exit 0; vitest exit 0, 46 files, 1,771 passed, 1 skipped (1,772); e2e (`npm run e2e`) exit 0, sam/priya/jay/alex 0 problems each, guard.log 4 rejected replies

## Starting commits (step 1)
The uncommitted `stash-assistant/` work in each folder was committed to that folder's own branch, staged by path, before anything else. No process had written to these folders for 6+ hours (last writes 17:20 to 17:42 on 9 Nov; the only process there was the live server in the iMessage folder). Nothing else was staged; the memory folder's 28 unrelated app changes are still uncommitted.

| Folder | Branch | New commit | Files |
|---|---|---|---|
| .claude/worktrees/stash-assistant | feat/stash-assistant-prototype | 8ccf907c | 11 |
| .claude/worktrees/stash-imessage | feat/stash-assistant-imessage | 31f2ecae | 38 |
| stash-wt-assistant-bank | feat/stash-assistant-bank-linking | bd41fc1f | 43 |
| .claude/worktrees/solon-smart-memory | feat/solon-smart-memory | e92b0028 | 12 |

History lined up better than the brief expected: iMessage, bank and memory branches all sit on 73d9f3e1 (main, which already holds `stash-assistant/`), and the prototype's base 2a22a55d is an ancestor of 73d9f3e1. So real git merges were used, with the bank folder's copied files read by hand (see Task 1).

## Tasks

### Task 1: merge bank linking (d11e625a, fix 2bec2e46)
- Merged bd41fc1f into the iMessage tip. 13 files had diverged on both sides; each was read in full on both sides and the base (list below).
- Corrected one silently merged hunk: `web/onboard.html` had the "Where should I text you?" fieldset twice.
- Rework round 1 (review findings): the OpenAI client had no `categorise`, so bank categorisation silently skipped AI whenever OpenAI was the provider; `cleanGoalName` leaked ₦/naira amounts into goal names. Both fixed with tests (`test/openai.spec.ts` "OpenAI client > categorise", `test/rules.spec.ts` "goal names with naira amounts").
- Rounds: 1 rework. Fixer: no. Final verdict: PASS, "no lost iMessage fix or bank addition; both integration gaps fixed and the new tests fail on the merge, pass on the fix".

### Task 2: merge multi-model (72a0365e, fix 58eaee20)
- Merged 8ccf907c. One shared prompt in `src/brain/prompt.ts` (product text: WhatsApp or iMessage, £ or ₦, banned-words suffix); `gemini.ts` re-exports it. One OpenAI client keeping reply, classify, categorise, JSON mode and timeouts, plus the prototype's refusal and cut-off handling. `claude.ts` uses the same prompts.
- New `test/llm-selection.spec.ts` proves all three providers send identical reply, classify and categorise system text.
- Rework round 1 (review findings): (1) the live setup (OpenAI key in `.env`, Gemini key pulled from the root `.env` by `scripts/run.sh`) would have started falling back to Gemini when OpenAI failed; (2) `OPENAI_REASONING_EFFORT` was sent to gpt-4o-mini, which rejects it; (3) a mistyped `LLM_PROVIDERS` turned every model off; (4) a throwing provider stopped the chain; (5) a wrong comment. All fixed with tests.
- Rounds: 1 rework. Fixer: no. Final verdict: PASS, "requests match 2bec2e46 exactly in every single-key case and in the live two-key case where OpenAI fails".

### Task 3: merge memory (760ca78d, fixes d9ee06dc and c697246a)
- Merged e92b0028. Memory's prompt and context changes were ported once into `prompt.ts` (`knownAboutUser` in the context; shorter-replies lines). Memory is rule-based and makes no model call; it reaches every provider through the shared context.
- New tests: `test/memory-providers.spec.ts` (memory reaches OpenAI, Claude and Gemini system prompts), `test/memory-product.spec.ts` (₦ formatting, paused and trial-ended users, one-a-day cap, 18:00 only, no questions).
- Rework round 1: memory swallowed "yes, going out friday" before the pending yes/no question was answered; `shortenReply` split "£493.85" into "£493. 85" after the number check had passed; "forget it" inside a goal flow hijacked the flow, and "delete my account" got "I don't have that saved"; trial notice and event text both went out at 18:00.
- Rework round 2: the reorder then dropped the rest of "yes, can I afford drinks tomorrow?"; a bare "forget it" inside a "did you mean" menu deleted the latest memory.
- All fixed with tests in `test/memory-fixes.spec.ts` (17 tests; the bug tests fail on the code before each fix).
- Rounds: 2 rework. Fixer: no. Final verdict: PASS, "no remainder base routed is dropped, no message carries two questions, all gates green".

## Acceptance checklist
- Every source and test file from all four folders exists in the product branch: **done**. `git ls-tree` of each of 8ccf907c, 31f2ecae, bd41fc1f and e92b0028 against HEAD shows 0 files missing.
- `brain/openai.ts`, `src/bank/`, `brain/memory.ts`, the LoopMessage transport and multi-model selection work together; the server starts on port 4410 with the simulator: **done**. Reviewer smoke runs on 4410 from copies of the branch (no keys, or fake keys with non-loopback network blocked) covered sign-up, spend log, a remembered plan, "what can I spend today", the Thursday 18:00 event text, a naira user linking a demo bank, and a three-provider fall-through. The two-file proof of providers working together is `test/llm-selection.spec.ts` and `test/memory-providers.spec.ts`.
- Test count: **done**.

  | Folder | Tests (raw, incl. 1 skipped) |
  |---|---|
  | prototype (8ccf907c) | 1,582 |
  | iMessage (31f2ecae) | 1,619 |
  | bank (bd41fc1f) | 1,633 (1,632 passing, the figure in the brief) |
  | memory (e92b0028) | 1,610 |
  | Floor: bank 1,633 + unique to others (iMessage 23 + prototype 10 + memory 38) | 1,704 |
  | **Merged (c697246a)** | **1,772 (1,771 passed, 1 skipped)** |

  Of the 1,698 distinct test names across the four folders, 1,697 are present. The missing one, `gemini.spec.ts` "the system prompt is the PLAN 7.4 text", is the bank branch's own rename to "…, in the user's currency (£ or ₦)". The 68 extra tests are the review fixes and integration tests listed above. The one skipped test (`fixtures.spec.ts` "sam lands near Food 64…") is date-gated to 2026-11-09 on every branch.
- Written list of every conflict and how it was settled: **done** (next section).
- The four original folders left exactly as they were apart from the new commits: **done**. Each is on its own branch at the new commit with no uncommitted `stash-assistant/` changes; the memory folder's 28 unrelated app changes are untouched; the live server is still listening on 4400 and 4401.

## Conflicts and how they were settled
Task 1, bank into iMessage (the bank side held an older copy of iMessage's changes plus its own):
- `.env.example`: merged clean; equals iMessage (the bank side had only the copied block).
- `src/brain/gemini.ts`: 2 conflicts. Bank's £/₦ system prompt wording; iMessage's exported `CLASSIFY_PROMPT`, `BANNED_WORDS`/`AVOID_WORDS`; bank's `categorise`, its schema and `maxOutputTokens`/`waitMs`.
- `src/brain/onboard.ts`: 2 conflicts, bank side (a superset, adds email).
- `src/brain/router.ts`: clean; iMessage goal phrases, `YES_NO_KINDS`, `splitLeadingReply` kept; bank `withCurrency`, `routeAll`, linking/trial hooks, category learning added.
- `src/brain/rules.ts`: clean; iMessage goal rules plus bank ₦/naira handling.
- `src/scheduler/scenarios.ts`, `src/server/index.ts`, `src/server/routes.ts`, `src/types.ts`, `web/onboard.js`: conflicts resolved to the bank side, which on reading was a strict superset of iMessage there (every removed iMessage line checked by the reviewer).
- `test/gemini.spec.ts`: bank wording (the rename above).
- `web/onboard.html`: duplicated fieldset removed.
- `web/styles.css`: clean.

Task 2, multi-model:
- `src/brain/openai.ts` (both sides added it): one client, product behaviour kept, prototype's refusal/cut-off/reasoning-model handling added.
- `src/brain/prompt.ts` / `gemini.ts`: product prompt text moved into `prompt.ts` once; `gemini.ts` re-exports.
- `src/brain/llm.ts`: prototype chain, but with `LLM_PROVIDERS` unset exactly one provider is used (OpenAI, else Claude, else Gemini), as before the merge; a chain only when `LLM_PROVIDERS` is set.
- `src/server/index.ts`, `.env.example`, `REPORT.md`: both sides kept; REPORT.md corrected to the real order and models.
- `test/llm-providers.spec.ts`: the default-order assertion changed from Claude-first to the one-provider rule; two chain tests now set `LLM_PROVIDERS` explicitly. Nothing deleted.

Task 3, memory:
- `src/brain/gemini.ts`: product side (thin re-export); both memory changes ported into `prompt.ts`.
- `src/brain/router.ts`: union of imports; memory runs after the paused check and after answering a pending "yes, …"; a remainder memory doesn't answer still goes through normal routing.
- `src/scheduler/scheduler.ts`: the memory hunk moved into the product's `fireSlot` (event text before the evening rebalance, under the product's guards and cap).
- `src/types.ts`, `src/brain/context.ts`, `src/brain/guard.ts`, `PLAN.md`: both kept (PLAN 7.4 now points at `prompt.ts`).
- `test/gemini.spec.ts`: system-prompt assertion is the product opening plus memory's new lines.

## Not done or not verified
- No live provider call was made (by the rules). Claude (`claude-opus-5-5`, beta header `server-side-fallback-2026-07-01`) and the OpenAI reasoning-model path are proven only against mocked transports.
- The server smoke runs were done by reviewers from scratchpad copies of the branch, not from the product worktree itself, so nothing was written into it.
- `test/scenarios.spec.ts` "has an implementation for each scenario id" timed out at 5s when four suites ran at once on this machine (baseline, before any merge). It passes alone and in every gate run. Not changed.
- `.env.example` and the README do not list `TRUELAYER_CLIENT_ID`, `TRUELAYER_CLIENT_SECRET`, `TRUELAYER_ENV`, `TRUELAYER_REDIRECT_URI`, `MONO_SECRET_KEY` or `ALLOW_TEST_PAY` (already true on the bank branch; Phase 5 covers env docs).

## Dependency changes
`git diff 31f2ecae -- stash-assistant/package.json`:
```
+    "@anthropic-ai/sdk": "1.3.0",
```
Why: the multi-model change (prototype branch) uses it for the Claude client. The lockfile adds only that package and its 7 dependencies (`@babel/runtime` 7.29.13, `@opentelemetry/api` 1.10.0, `@stablelib/base64` 1.0.1, `fast-sha256` 1.3.0, `json-schema-to-ts` 3.1.1, `standardwebhooks` 1.1.1, `ts-algebra` 2.0.0), same versions and integrity as on the prototype branch. No existing version changed.

## Questions for the owner
1. **Model fallback.** With `LLM_PROVIDERS` unset the service uses one provider only (OpenAI first), as it did before. Should an OpenAI failure fall back to Claude or Gemini? If yes, set `LLM_PROVIDERS` (e.g. `openai,gemini`). Note this adds wait time per failed reply.
2. **Claude default.** If Claude is used, its default is `claude-opus-5-5` at low effort with a 15s timeout. Is that the model you want for short replies?
3. **Mistyped `LLM_PROVIDERS`.** It now warns and behaves as unset. If it lists only providers with no key, every model is off with no warning. Should that warn too?
4. **Trial notice and the daily cap.** The trial notice now counts as the day's one proactive message. On those days the 20:30 rebalance, any bill heads-up riding on it, and the promised "I'll text you Thu evening" event text are dropped. Is that the right trade-off, or should the event line ride on the trial message?
5. **Sunday.** A trial notice and the weekly review can both go out on a Sunday (already true before the merge). Should the review absorb the trial line?
6. **Subscription reminder.** Is the opt-in subscription reminder exempt from the one-a-day cap?
7. **Event text promise.** The plan reply promises "I'll text you Thu evening". If something else used that day's proactive slot, the text is silently dropped. Should the event text take priority, or should the reply not promise a time?
8. **"forget it".** With no menu or flow open, a bare "forget it" deletes the latest memory. People often mean "never mind". Keep it?
9. **Memory dates.** Memory lines sent to the model carry ISO dates ("Night out on 2026-11-13"). If the model repeats one, the guard rejects the reply. Use words like "Fri" instead?
10. **Reply length.** "One or two sentences" is held only by the prompt and a 40-word cap; the guard doesn't count sentences. Enough?
11. **Copy.** "Say "forget" and the thing to remove it." reads awkwardly.

## Risks the next phase should know about
- **Phase 1 (real time):** all timing still uses London time. For ₦ users in GMT months, the 20:30 rebalance lands at 21:30 Lagos time, inside quiet hours. `trialTick` and the Sunday review ignore the daily cap in different ways; the event text at 18:00 assumes London.
- **Phase 2 (bank data):** "₦1.5m" parses as ₦1 (and "£1.5m" the same); "NGN 500000" isn't recognised; "₦ 500 000" reads as ₦500. The rules treat ₦ as a sign with no conversion, so a Nigerian user on a GBP demo bank sees "£500,000". `eventRoom`'s "under £5 is not worth a second number" threshold is 500 minor units, i.e. ₦5.
- **Phase 3 (lock down):** the `LLM_PROVIDERS` warning echoes up to 60 characters of the value, so a key pasted there by mistake would land in the log.
- **Phase 4 (understanding):** the router order is now paused → linking/trial hooks → pending "yes, …" answer → memory → flows → dispatch. Memory captures plans from free text, which the Phase 4 sentence table should include ("going out friday", "I'm at uni").
- **Live server:** the iMessage folder's running server (4400) is on the pre-merge code. Moving it to this branch would change behaviour (memory, bank linking, multi-model, the trial cap); nothing here restarts it.
- **Slow test:** the scenarios test sits close to its 5s budget under load.
