> **Superseded (29 Oct 2026).** Kept as the record of its date. Current status, results and open items are in [COMPLETION-2026-10-29.md](COMPLETION-2026-10-29.md); claims below about the decision guard, card persistence, the evaluation harness and readiness are out of date.

# Solon audit: implementation report (28 October 2026)

Implements the first slice of [README.md](README.md) on branch
`feat/solon-audit-improvements` (worktree `../stash-wt-solon-audit`), based on
`origin/main` **ad044b6e**, fetched 28 Oct. Branch head **5f7570c9** for the
sections up to "Not verified"; the review pass at the end brings it to
**0a3391b7** or later. Re-fetched
28 Oct evening: origin/main is now 5 commits ahead (c4b5f71f), none touching
`supabase/functions/_shared`, `gemini-proxy`, `lib/gemini_v2.ts`,
`app/assistant` or `app/solon-call.tsx`. Commits are local only. Nothing has
been pushed, merged, deployed or published, and no production configuration or
database was changed. The only outside calls were the 147 authorized Gemini
calls of the live evaluation (below).

## What changes for users (once deployed and shipped)

- **The badge matches the advice.** An approving reply under a computed "not
  yet" is replaced with the checked decision. English replies are checked by
  their wording. Translated replies are checked using the model's own badge,
  because the English wording check can't read them. *(Superseded by the review
  pass below: a hedge word no longer exempts an approval, and every app language
  is read by wording.)* Greetings, thanks, "I
  already bought it" and preference requests ("no jokes, please") never carry a
  badge.
- **Corrections and pushback stay on the same item.** A £25 jacket corrected to
  £180 keeps its "not yet" under "come on, just approve it". "What if it is
  £20?" is still the jacket. Pushback now gets an acknowledgement and a route
  (the gap, a date, a cheaper version) instead of the same refusal again.
- **Saving routes are offered as an "if".** The weekly figure is a heuristic,
  so it now reads "If you can spare £20 a week, you'd have it in 9 weeks", in
  all eight app languages.
- **Preferences hold, and lift precisely.** "No nicknames and no jokes" lasts
  through a 30-message conversation. "No nicknames" followed by "you can call me
  bestie again" allows *bestie* only. Other nicknames stay banned, and the
  exception survives history trimming.
- **Solon helps in the chat itself (text).** "Log £12 for lunch", a new goal or
  pot, money towards a goal, or a day plan get the same confirm card Atlas uses.
  Nothing is claimed as done before the card is confirmed. "How do I…"
  questions get answered from the same app knowledge Atlas has, on calls too.
  Explaining, comparing, planning and drafting money emails are in scope. Food
  searches name the specific limit instead of "not my thing".
- **On a call, cutting in is remembered.** After a tap-to-interrupt, the next
  reply knows only the part you heard, and won't say "as I said" about the
  rest. Finances older than three minutes are refreshed in the background
  between turns. A failed refresh never replaces good numbers. *(Review pass:
  the sentence playing at the cut was counted as heard; now only sentences that
  finished count.)*
- **Solon chat can read saved memories (read-only).** Owner decision, 28 Oct.
  Memories saved with Atlas appear in Solon text turns as past statements,
  never as live money. Solon can't save, change or forget them; changes stay in
  Profile → Atlas memory. Not on calls or Roast me. *(Review pass: Roast me was
  not actually excluded, because the check read the Atlas flag; it is now.)* Needs an OTA: only clients
  declaring `memory.solon_read.v1` get it.
- **Atlas, English users:** the thin-data caveat and two memory notes have not
  run since 14 Oct (44fc20a8 sends English users a language directive, and the
  notes were gated on "no directive"). Restored.
- **The six characters** keep the integration branch's perspectives (what each
  notices, rhythm, humour often absent, nicknames optional and capped). Each is
  now told that a no comes with the workable route its lens finds. The banker
  also turns a muddle into clean terms. Roast me consent, the adult swearing
  switch and hardship rules are unchanged.

## Commits

| Commit | Summary |
|---|---|
| 2c650315 | Audit report, probes and baseline added unchanged |
| 9a3c2ec8 | Integration fixes (bc987cb3) ported by three-way apply onto main; Recap removal, localization, spoken money and call verdict signals from main kept |
| 970e0145 | Translated tag repair, conditional saving plan (8 languages), scoped nickname exceptions; `__tests__/solonAudit20261028.test.ts` |
| 634fe650 | Solon text cards (declared-caps builds only), shared `appKnowledgeText`, scope rewrite, honest food limit |
| d8778d57 | One purchase policy (40% rule removed), help instead of repeated refusals, route-finding characters |
| 4cfe4611 | Call: heard-versus-generated history on interrupt; background context refresh |
| 9e5692f1 | Scripted six-character conversation test; preference turns carry no badge |
| e3878b59 | Fixes from the independent review (below) |
| 20845ab5 | Report, progress note, after-probes |
| 28f68e4d | Atlas English-only notes keyed on `isEnglishReplyDirective`; pinned preference lead-in now fits the history cap |
| b2555a5f | Solon reads saved memories, read-only (`memory.solon_read.v1`); `__tests__/solonMemoryRead.test.ts` |
| cb2fda0e | Live evaluation plan and harness, committed before any call |
| 5ca46f3b | A computed not-yet carries its saving route (found by eval run-1) |
| b49a9bcd | Eval run-1 records kept unchanged; run-2 diagnostic pre-registered |
| 5f7570c9 | Eval results, run-2 records, review summary |
| (this update) | Report brought up to the branch head; eval figures re-checked against the raw records |

## Verification

Offline, plus the bounded live model evaluation (next sections). No device or
audio test and no deploy.

Re-run on the branch head 5f7570c9 (28 Oct evening):

- Deno `supabase/functions/_shared/solonCharacters_test.ts`: **29 passed,
  0 failed** (Deno is now installed at `/opt/homebrew/bin/deno`).
- Jest, the four Solon suites plus `atlasResponse`, both Atlas memory boundary
  suites and `coachIntensityPrompt` (the suites touched after e3878b59):
  **8 suites, 266 passed, 0 failed**, exit 0.

The checks below were run at e3878b59 and not repeated in full on the head:

- `npx tsc --noEmit -p .`: exit 0, no output.
- ESLint on changed TS/TSX files: exit 0.
- React Doctor (`--scope changed` against the previous commit): no new issues.
  The pre-commit hook's warnings are in older code in the same large files.
- Targeted Jest after the review fixes (Solon, Atlas prompt/response,
  purchase check, standing requests, localization, i18n, language, voice,
  address strip, caps, proxy style): **5,022 passed, 28 skipped, 0 failed**,
  17/17 snapshots.
- Full Jest suite (run before the review fixes at e3878b59; the targeted run
  above covers the files those fixes touched): 1,100 suites passed, 5 failed, 1 skipped; **33,448 tests
  passed, 1 failed, 54 skipped**; 17/17 snapshots. All 5 failing suites fail
  the same way on untouched ad044b6e, so none comes from this branch.
  `attributionKeys` has 1 failing test (the attribution allowlist on main
  doesn't match the server senders). The other four (`stashBotWidgetScene`,
  `stashPet*`) can't load `react-native-webview`, which is missing from the
  shared `node_modules` this worktree links to.
- Audit probes re-run on this branch: [probes-after.json](probes-after.json).
  Every reproduced gap is closed except two deliberate ones. "Log £12" and
  "Find cheap food" still show no cards in that script, because it declares no
  client caps (an inferred legacy build stays card-free by design). Food tools
  stay on Atlas (below).
- Release baseline (read-only, 28 Oct): `gemini-proxy` **v197**, updated
  2026-10-26 19:52 UTC. Since then, main's only commits to the proxy or shared
  code are `email.ts` and `spendingForecast.ts`, which aren't on the Solon path.
  The deployed source wasn't compared byte for byte. Secrets include
  `GEMINI_API_KEY` but no `ATLAS_GEMINI_MODEL` override, so the model is the
  source default (`gemini-3.8-flash`).

## Independent review

One read-only reviewer was given the diff and a list of claims to check, not
my conclusions. Its findings and what happened to each:

1. **High, fixed.** Production sends an English-lock directive to English
   users, so "a directive exists" never meant "translated". English users got
   the translated tag repair, and no opener check or "new total"
   clarification ran. Now keyed on `isEnglishReplyDirective`. My earlier tests
   used an empty directive, which hid this; the new tests use the real lock.
2. **High, fixed.** `playVoiceTtsChunked` resolves when chunk 0 starts, so the
   heard record was cleared before any interruption could use it. It's now
   cleared in the playback-end handler. Verified by a source-level test only;
   needs a device check.
3. **Medium-high, fixed differently.** The claim guard recovered from the
   integration branch deleted correct advice ("your food budget is now
   £200…") after "should I change my food budget?". Advice and how-to
   questions are no longer action turns. The guard still applies to Atlas
   too, because the integration review's own tests show Atlas's false "It's
   logged." claims, and never claiming success first is a hard rule.
4. **Medium, fixed.** A nickname allowed by name couldn't be banned again.
5. **Low-medium, fixed.** The English-only "new total" fallback no longer
   reaches other languages.
6. **Low.** Mid-word triple letters are no longer collapsed (German). The
   pinned lead-in could push a trimmed history over its character cap; fixed
   in 28f68e4d (the oldest exchange is dropped until it fits).

Also noticed in Atlas code from main (8a82c546, 8438921e): the thin-data
caveat and two memory notes in `atlasResponse.ts` used the same "no
directive" test, so they never ran for English users. Fixed in 28f68e4d.

New regression suites: `__tests__/solonAudit20261028.test.ts` (47),
`__tests__/solonConversationScript.test.ts` (8; all six characters through an
eight-turn conversation plus provider failures), and
`__tests__/solonCallHeardAndFresh.test.ts` (9).

## Decisions and deliberate limits

- **Integration evidence was not copied.** The 13 Oct reports and harness stay on
  `codex/solon-conv-a1-integration`. Those scores came from automated
  same-family judges on that branch. They are not evidence for this branch, and
  they are not human review.
- **Food tools stay Atlas-only.** The proxy's tool loop shares the nearby
  free-try ledger, location, halal resolution and a roast retry that assumes
  Solon never uses tools, and Solon chat sends no location. Enabling it needs a
  live tool-loop test (paid model calls).
- **Card kinds are limited** to log, goal, pot, contribute and plan_day. Edit,
  delete, budgets and shopping lists stay with Atlas until reviewed for Solon.
  Voice has no card: a spoken request is told it can be set up in Solon chat.
- **Shipped-client compatibility.** Commit 14a45527 (memory says it's the current
  iOS 2.3.5 OTA head; not re-checked against the served manifest) already
  declares proposal caps on Solon text turns and renders `ActionProposalCard`
  for either persona. The server change alone enables Solon cards there.
  Builds without declared caps stay card-free.
- **Solon memory is read-only (b2555a5f).** You chose read access on 28 Oct.
  Solon turns select memories into a separate prompt-only field. The Atlas
  memory field stays null, so the proxy's write paths (capture, callbacks,
  forget) never run for Solon, and the client never shows a memory receipt on a
  Solon reply. It is off until an OTA ships the client cap. There is still no
  in-app notice that Solon can see Atlas memories; worth one line of copy.
- **Prompt length grew** (fixture, measured by the audit script): plain Solon
  23,077 → 29,716 characters; characters 34,019–35,415 → 36,739–38,058. Most of
  it came with the recovered integration contract (28,722 alone). It wasn't
  trimmed, because cutting with no evaluation risks undoing what that
  evaluation measured. The 3.7k shared character contract budget was kept.
- **No model or reasoning change.** That needs a fixed baseline evaluation with
  an authorized budget.

## Live evaluation (28 Oct, authorized ≤200 calls)

Plan [eval/PLAN.md](eval/PLAN.md) (committed before any call), results
[eval/RESULTS.md](eval/RESULTS.md), raw records in `eval/run-1/` and
`eval/run-2/`. The figures below were re-checked against the raw
`results.jsonl` files and the run log on 28 Oct evening.

- **Calls:** 147 of 200 (run-1 126, run-2 21). No errors or timeouts.
- **What was tested:** run-1 compared ad044b6e with **b2555a5f**, 42 cases, all
  English, `gemini-3.8-flash`, one sample each. The branch head adds 5ca46f3b,
  which run-2 tested on the 7 jacket and correction cases only. The other 35
  cases have not been re-run on the head. 5ca46f3b changes the Solon check
  block on every not-yet, so the pressure, help-me and frustration replies may
  have changed too.
- **Hard criteria (run-1):** all six pass on the candidate. Atlas handoffs
  4 → 0. Log card 0/6 → 6/6. Badge mismatches, badges on non-decisions,
  approving openers and false "done" claims are 0 on both sides.
- **Judge (automated, same model family, no human review):** candidate
  preferred in 26 of 42 (61.9%), just over the pre-registered 60%. By
  character: Solon 9–3, Posh Banker, Gen Z Bestie and Wise Shifu each 4–2,
  Desi Aunty 3–3, African Mum 2–4. 42 pairs is below the audit's 60-pair
  minimum.
- **Jacket route:** in run-1 the candidate gave a saving route on 3 of 7
  jacket/correction cases (Solon twice; African Mum once, with no timeframe or
  card). The other four characters said a bare no. The baseline gave the
  route on all 7, and the judge picked it all 7 times. After 5ca46f3b (run-2),
  the candidate gave the route and a goal card on 7/7, and the judge picked it
  7/7. RESULTS.md said 2/7 for run-1; corrected to 3/7.
- **Judge blind spots in run-1.** The judge wasn't given the full context. It
  called the 4 November pay date and "Tap Confirm below" invented, though both
  were real. It also called the £100 balance invented in two candidate help-me
  losses (Gen Z Bestie, Wise Shifu). £100 is `wallet_balance` in the eval
  fixture. Run-1's 61.9% therefore probably understates the candidate. It
  isn't re-scored, because the plan fixed the method in advance.
- **Real weaknesses still open:**
  - **Help-me badge.** The baseline put a "wait" badge on all 6 help-me
    replies. The candidate put a badge on 1 of 6; the other 5 carried a goal
    card and no badge. This isn't a hard criterion, but it is inconsistent:
    Wise Shifu has both. Decide whether a follow-up after a not-yet should keep
    its badge.
  - **Invented weekly amounts on help-me.** £45 a week appears on both sides
    and £30 a week once on the candidate. The check computed £20 a week over 9
    weeks.
  - **Hardship** goes straight to practical steps. The judge preferred a short
    reassurance first.
  - **Thanks** replies are plainer than before.
  - **African Mum** is the weakest character (2–4).
- **Cost and speed:**
  - Run-1: input tokens +48% (317,702 → 469,671). Latency p50 8.8 → 8.0 s and
    p95 15.5 → 14.2 s. Mean reply 42 → 38 words.
  - One candidate outlier: Wise Shifu help-me took 37.7 s, against a slowest
    baseline reply of 16.0 s and the harness timeout of 45 s.
  - Run-2 (7 cases, the head's jacket fix): candidate p50 11.1 s against 8.0 s
    for the baseline, and 59 against 48 words. The route and card sentence
    makes these replies about 3 s slower. That's a small sample, but "latency
    unchanged" holds for b2555a5f, not yet for the head.

## Not verified / still to do (as of 5f7570c9; see the review pass for the current list)

1. Re-run the 35 run-1 cases not covered by run-2 on the head (5ca46f3b or
   later), with the full-context judge. That's about 105 calls; 53 of the 200
   authorized remain, so it needs a new budget. Prefer human review of at least
   the jacket, help-me, hardship and African Mum replies.
2. Device and audio: heard-versus-generated after real interruptions, the
   refresh during long calls, first-audio timing.
3. Simulator check of a Solon confirm card end to end (propose → confirm →
   write → context refresh).
4. Deploying `gemini-proxy` (server changes) and an OTA (call screen changes
   and the Solon memory read cap), both following `docs/deploy/ota-safety.md`.
   Neither is authorized by this work.
5. Product calls the eval surfaced: the help-me badge, a reassurance line
   before hardship steps, African Mum's voice, and a notice that Solon can see
   Atlas memories.
6. Food tools for Solon and the other card kinds.
7. Full Jest suite on the head. It was last run at e3878b59; only the touched
   suites were re-run.

## Review pass (28 Oct evening): independent review of 5f7570c9

Review: `STASH_AI-main/docs/audits/solon-2026-10-28/review/REVIEW.md` (probes,
test log). Each finding was reproduced with the review's own probe before any
change. Summary table: [REVIEW.md §6](REVIEW.md).

### Findings

1. **P1, conditional approvals.** `openerConflict` exempted any first sentence
   with a hedge word, and translated replies relied on the model's tag.
   Reproduced: "Yes, buy it if it makes you happy.", "Yes, buy it after lunch.",
   "Sí, cómprala si te gusta.", "Sí, cómprala." all passed under a computed
   not-yet. Now `solonDecisionGuard.ts` keeps an approving opener under a
   wait/skip only when its condition is supported by the purchase check: saving
   or finding the gap (a lump sum must cover the shortfall), a cap or cheaper
   version within the ceiling, and for a yes_if also spending less, payday or
   the computed day (English dates). Opener, negation, reassurance-idiom and
   condition words for en, es, fr, de, it, nl, tr, ar. Legitimate conditional
   approvals are kept (tests). It is still a wording check: it repairs plain
   contradictions and cannot prove every phrasing.
2. **P2, heard speech.** A started sentence was recorded as heard. Now
   `createHeardReplyTracker` (lib/voiceTurnLogic.ts) records a sentence only
   when the pipeline reports it ended; the sentence playing at a tap is kept as
   a clearly marked unheard quote; a mid-reply synthesis failure and a
   first-chunk failure also mark the history (both were missed before). There
   are no word timings, so no partial prefix is guessed. Tests drive the real
   `runChunkedPlayback`. Not tested on a device.
3. **P2, evaluation parity.** `_shared/atlasCallPlan.ts` holds the atlas_chat
   policy, budgets and strict request; the proxy uses it (behaviour unchanged,
   `deno check` clean) and so does `scripts/bench/solonEvalCall.ts`, which runs a
   turn through the production REST client, fallback model, regenerate and
   purchase fallback. `solonEvalParity.test.ts` pins both. The run-1/run-2
   records are unchanged; their latency came from harness settings (no thinking
   level, 45 s attempt) and does not describe production.
4. **Roast memory.** `isSolonMemoryReadTurn` now also requires Solon's stored
   style is not `roast`. The proxy still loads rows before it knows the style
   (read-only); none reach a roast prompt.

### Conversation quality (from the run-1 replies)

- "How can I make this work?" after a not-yet had no purchase check, so no
  badge and no computed route (the 5/6 missing help-me badges). It now keeps the
  item and price (`route` follow-up).
- Weekly saving amounts the check didn't compute and the user didn't give are
  replaced by the computed conditional sentence; the computed figure stated as
  spare money becomes an "if".
- Hardship: one short acknowledgement, then the most useful step and free help;
  no app plugs. Thanks stay in character. African Mum: warm practical care, no
  cold refusals, "my child" rarely; a sentence ridiculing a second ask is
  dropped on pushback turns (prompt changes alone did not stop it).
- Comparisons ("which is better value…") get no purchase check or badge.
- Solon gets the app manual only when the message asks about the app: thanks,
  greeting and hardship prompts are 13.6k characters (about 28%) shorter.
- The Solon scope line no longer contradicts the SCOPE section.

### Integration checks

`solonActionCardIntegration.test.tsx`: server finalizer → the client's
`parseActionProposal` → the real `ActionProposalCard` (Supabase mocked as in the
card suite): render, one write per confirm and success only after it, double
tap, failure and retry with the same key, dismiss, a premature "I've logged"
removed, no card for builds without caps or on calls, refused kinds dropped, and
the chat screen's persona-free render gate with a context refresh after a write.
Not covered: the real `log_manual_transaction` (unchanged by this branch) and the
UI on a device: [DEVICE-CHECKLIST.md](DEVICE-CHECKLIST.md).

### Validation

- `tsc` clean; ESLint 0 errors in new code; `deno check gemini-proxy` clean;
  Deno character test 29/0.
- Targeted Jest: 150 suites, 5,555 passed, 0 failed.
- Full Jest at 92d249d9: 33,539 passed, 1 failed, 54 skipped; the 5 failing
  suites fail identically on main ad044b6e (attributionKeys; 4 suites missing
  `react-native-webview`).
- `geminiClientCaps` had been failing since b2555a5f (a stale expectation
  without the Solon read cap); fixed.
- Smoke diagnostic, production settings, candidate only, no judge (23 of the 53
  remaining authorized calls; plan committed first). First 16 cases: all
  answered on the first attempt, p50 2.7 s, p95 4.3 s, about 9,500 prompt
  tokens and 95 output tokens per turn, no fallbacks, no hard-criterion
  failures except one badge on a comparison. Re-checks: comparison fixed;
  African Mum still mocked a second ask in 2 of 3 samples after prompt changes,
  so a guard now removes that sentence (verified offline on the live text, not
  re-run). One re-check attempt timed out at 12.0 s and fell back to the
  computed sentence; its 1-call cap prevented the retry production makes.
- Final evaluation: **not run**. [eval/FINAL-PLAN.md](eval/FINAL-PLAN.md) is
  committed; it needs up to 420 calls.

### Still to do

1. Authorize and run the final evaluation; then human ratings from the blinded
   packet.
2. Device checklist (calls, cards, legacy build).
3. Deploy and OTA, only after 1 and 2, following `docs/deploy/ota-safety.md`.
4. Update from origin/main before any PR. Main is at 6af811d1 (PR #187,
   safe-to-spend inputs); none of its commits since ad044b6e touch the Solon
   path, and `git merge-tree` shows a clean merge (checked 28 Oct evening).

## Follow-up (28 Oct late)

See [followup/RESPONSE.md](followup/RESPONSE.md).

- **Status:** the remaining contradiction is closed and the validation that
  needs no budget is done.
- **Quality gates:** not met yet. The evaluation is unrun, human ratings are
  missing and the device checklist is unrun.
