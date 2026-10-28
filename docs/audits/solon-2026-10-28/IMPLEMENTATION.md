# Solon audit: implementation report (28 October 2026)

Implements the first slice of [README.md](README.md) on branch
`feat/solon-audit-improvements` (worktree `../stash-wt-solon-audit`), based on
`origin/main` **ad044b6e**, fetched 28 Oct. Commits are local only. Nothing has
been pushed, merged, deployed or published, and no production configuration or
database was changed.

## What changes for users (once deployed and shipped)

- **The badge matches the advice.** An approving reply under a computed "not
  yet" is replaced with the checked decision. English replies are checked by
  their wording. Translated replies are checked using the model's own badge,
  because the English wording check can't read them. Greetings, thanks, "I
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
  between turns. A failed refresh never replaces good numbers.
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
| (this report) | Report, progress note, after-probes |

## Verification

All offline. No live model generation, no device or audio test and no deploy.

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
- Deno test `supabase/functions/_shared/solonCharacters_test.ts`: **not run**.
  Deno isn't installed here; checked by hand for Recap leftovers (none).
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
6. **Low.** Mid-word triple letters are no longer collapsed (German). Still
   open: the pinned lead-in can push a trimmed history slightly over its
   character cap.

Also noticed, not changed (Atlas code from main, 8a82c546 and 8438921e): the
thin-data caveat and two memory notes in `atlasResponse.ts` use the same "no
directive" test. They may never run for English users in production. Worth a
separate check.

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
- **Cross-conversation memory for Solon is not enabled.** It needs a client
  change (OTA), read-only handling of the proxy's memory write paths (callbacks,
  forget), and a product decision you'd need to make. Memories saved with Atlas
  (managed in Profile → Atlas memory) would start appearing in Solon, which
  could surprise users without consent copy. Within a conversation, continuity
  is fixed (preferences across trimming, corrected purchases).
- **Prompt length grew** (fixture, measured by the audit script): plain Solon
  23,077 → 29,716 characters; characters 34,019–35,415 → 36,739–38,058. Most of
  it came with the recovered integration contract (28,722 alone). It wasn't
  trimmed, because cutting with no evaluation risks undoing what that
  evaluation measured. The 3.7k shared character contract budget was kept.
- **No model or reasoning change.** That needs a fixed baseline evaluation with
  an authorized budget.

## Live evaluation (28 Oct, authorized ≤200 calls)

See [eval/RESULTS.md](eval/RESULTS.md).
- **Calls:** 147 used.
- **Hard criteria:** all six pass.
- **Judge (automated, no human review):** candidate preferred in 26 of 42 cases (61.9%).
- **Jacket route:** a fresh not-yet gave no route; fixed in 5ca46f3b, and the diagnostic re-run is 7/7.
- **Cost and speed:** input tokens +48%, latency unchanged.

## Not verified / still to do

1. Live model evaluation of this branch: helpfulness, naturalness, character
   identification, latency and cost against the frozen baseline, with a
   bounded, authorized budget. Prefer human review alongside any model judge.
2. Device and audio: heard-versus-generated after real interruptions, the
   refresh during long calls, first-audio timing.
3. Simulator check of a Solon confirm card end to end (propose → confirm →
   write → context refresh).
4. Deploying `gemini-proxy` (server changes) and an OTA (call screen changes),
   both following `docs/deploy/ota-safety.md`. Neither is authorized by this
   work.
5. Solon memory (product decision above), food tools for Solon, and the other
   card kinds.
6. Run the Deno character test where Deno is available.
