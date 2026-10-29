> **Superseded (29 Oct 2026).** Kept as the record of its date. Current status, results and open items are in [COMPLETION-2026-10-29.md](../COMPLETION-2026-10-29.md); claims below about the decision guard, card persistence, the evaluation harness and readiness are out of date.

# Response to the completion check (28 Oct 2026, late)

Responds to the follow-up review of `b005fd35` (`review/FOLLOWUP.md` in the main
checkout). Branch `feat/solon-audit-improvements`, local only: nothing pushed,
merged, deployed or published. No paid model calls were made for this work.

Commits: `ad342ca6` (guard), `66a3ebbd` (database and playback tests),
`d13ed1f1` (evaluation harness), then this report.

## 1. The remaining contradiction

**Before (`b005fd35`)**, through the real finalizer, £180 jacket, ceiling £70,
£110 short, `not_yet`:

> Model: "Yes, buy the £180 jacket if you keep lunch under £5."
> Delivered unchanged, badge `skip`, path `normal`.

**After (`d13ed1f1`)**, same probe (`followup-probe.cjs` →
`followup-probe-after.json`):

> "Not yet: that's £110 more than the £70 you can spend before your next money
> comes in. If you can spare £20 a week, you'd have it in 9 weeks." Badge `skip`,
> path `verdict_prose_repair`.

**Cause.** `conditionSupported` took `Math.min` of every amount in the sentence
for a cap, and `amounts.some(≥ gap)` for saving. Any small number made a cap
pass. Any large number, including the price itself, made a saving pass ("save £5
on lunch" passed because £180 ≥ £110).

**Fix** (`supabase/functions/_shared/solonDecisionGuard.ts`). Each condition now
reads only its own amount, and only when it is about the purchase:

- A **cap** reads the amount attached to the cap word ("under **£70**"; Turkish
  "**70 TL**'nin altında"). It is about the purchase only when the nearest named
  thing before it in the same clause is the item, "one", "it", "version" and
  similar, or when nothing is named. The amount must also be a believable price:
  within the ceiling and at least a fifth of the cost.
- **"Cheaper"** must refer to the purchase ("a cheaper one", not "cheaper
  lunches"). Any amount in its clause must fit the same price test.
- **Saving** reads the amount attached to the saving verb. "Save on lunch" (and
  "ahorras en", "économises sur", "beim Mittagessen sparst") means cutting back,
  not covering the gap.
- A cap or saving that is **about something else** counts as spending less.
  That is a valid route for a `yes_if` and never for a `not_yet`.
- **Dates (English):** every day named must be a computed date. "Friday or
  Monday" fails when only Friday is computed. The same check now applies to
  payday conditions as well as "wait".
- When the relationship can't be established (an unknown noun, or an amount not
  attached to its cap word), the grounded decision sentence is used.

This uses each language's own clause words, articles and reference words, not
new phrase patterns. Its limit: the guard is still lexical. An unknown noun in
front of a cap makes it fall back to the grounded sentence (safe but less
specific). A non-English item is matched only when the purchase check extracted
it in that language.

**Regressions**: `__tests__/solonConditionBinding20261028.test.ts`, 56 tests, all
through `finalizeAtlasResponse` with the real purchase check:

- **Unrelated amounts:** lunch, coffee, takeaways, "the rest of the week".
- **Multiple amounts:** price plus cap, two caps, save plus cap.
- **Not a believable price:** "keep it under £5", "under £5 a day on it".
- **Saving:** too small, saving on something else, and the price used as the
  saving.
- **Dates under `not_yet`:** repaired.
- **Valid cheaper alternatives (kept word for word):** "find one under £70",
  "a jacket under £65 instead of the £180 one", "on sale for £60", "a cheaper
  one", "only up to £70". Also saving the other £110, a £20-a-week plan, and an
  approval followed by a longer explanation.
- **`yes_if`:** spend-less, wait and payday routes kept; wrong or extra days
  repaired.
- **All seven non-English languages:** an unrelated cap repaired and a real
  cheaper or saving route kept, with saving-on-something-else in es, fr and de.

Against `b005fd35`, 22 of the 56 fail, and every one of those is a "repair"
case. Every "keep" case passes on both versions, so nothing that used to be
allowed was tightened by mistake.

**Not made robotic.** All 121 recorded live model replies (run-1 and run-2,
both sides, plus all smoke runs) were replayed through the old and new
finalizer: **0 changed** (`replay-recorded-replies.cjs` / `.json`).

## 2. Validation

| Check | Result |
|---|---|
| `tsc --noEmit` (whole project) | clean |
| ESLint, changed files | 0 errors. The 24 `Array<T>` warnings in purchaseCheck.ts were already there; none were added |
| Solon/Atlas/voice/eval/purchase suites (120) | 4,325 passed, 0 failed |
| `npm run test:release` | 25/25 |
| Full Jest at `66a3ebbd` | 33,616 passed, 1 failed, 54 skipped. The 5 failing suites (attributionKeys, stashBotWidgetScene, 3 stashPet suites) fail identically on `b005fd35` |
| Evaluation parity (offline) | baseline and candidate: 90 requests each, production generation config |

**Action cards against a real database**
(`__tests__/solonActionCardPersistence.db.test.tsx`, 9/9):

- **Setup:** the real `ActionProposalCard` write path ran against a throwaway
  local Postgres (Supabase image, container `solon-card-db-test`, now stopped).
  It had the repo's unchanged `log_manual_transaction` and
  `atlas_apply_plan_action` migrations and was called as the signed-in user
  (role `authenticated`, `auth.uid()` from the JWT claim).
- **Covered:** confirm, double tap, the same key sent concurrently, a failure
  before the write, a lost response after a commit, dismiss, a reopened chat
  after a cold start, a goal card with a lost response, and a goal in a changed
  currency.
- **Checked:** the rows and wallet balance read back from the database.
- **Mutation check:** with a non-idempotent write function, 3 tests fail.
- **Limit:** the tables carry only the columns those functions use (no RLS or
  triggers), so this proves the payloads against the real SQL, not the live
  schema.
- **Rerun:** `scripts/verification/solon-card-db/setup.cjs`. The suite skips
  without `SOLON_TEST_DB_URL`.

**Interruption through the real playback path**
(`__tests__/solonCallPlaybackHeard.test.ts`, 6/6):

- **What runs:** the real `playVoiceTtsChunked`, `stopVoicePlayback` and the
  playback-end signal, with only expo-av, the file system and the TTS request
  faked. The callbacks are wired as `app/solon-call.tsx` wires them.
- **Covered:** a tap in sentence 1, a tap in sentence 2, played to the end
  (including a late tap), sentence 2 failing to synthesize, and sentence 1
  failing.
- **New finding, not fixed (pre-existing, outside this branch):** when the
  first sentence fails while the second is still synthesizing,
  `runChunkedPlayback` waits for the second request before raising the error.
  The call can stay silent for up to `VOICE_HTTP_TIMEOUT_MS` (30 s) before the
  error and re-listen. What is recorded as heard is still correct.

## 3. Evaluation and device gates

**The pre-registered baseline does not match production.** Deployed
`gemini-proxy` is v197 (26 Oct 19:52 UTC, read-only `functions list` and
`functions download`).

- Its source matches **no commit** in the repo: neither its `atlasResponse.ts`
  nor its `index.ts` blob exists in any ref.
- It already contains much of the Solon conversation work that is not on main,
  for example `solonTurnKind.ts`, standing requests and character changes.
- Lines that differ from the deployed source: `ad044b6e` (the plan's baseline)
  1,656; this branch 779 (`production-source.md`).
- The plan's statement that "its Solon path matches deployed v197 except two
  unrelated files" is wrong. Comparing against `ad044b6e` would measure the
  branch against code users do not have.
- A baseline built from the deployed source passes the harness parity check
  (its inline call plan is identical to the shared plan).

**The harness would have lost the paid run.** An offline rehearsal of the full
`run` (every request answered locally; any non-Gemini URL refused) found three
problems, now fixed in `d13ed1f1`:

1. After all 90 pairs (about 360 calls), the conversation stage crashed.
   `pairs.jsonl` was written through an unflushed stream, so it came out empty:
   **every paid result lost**, no summary.
2. A reused `--out` would mix runs. It is now refused.
3. `calls_used` reported 468 for 378 real requests, because the parallel
   baseline and candidate counted each other's calls. It is now exact.

After the fix, the rehearsal used exactly 378 requests under `--max-calls 420`,
and `--max-calls 50` stopped at exactly 50. `human` produced 90 blinded rows
with a separate key.

**The quality gates are unchanged:** ≥70% preference with ≥60 non-tied pairs,
≥70% character identification, the conversation checks, and zero hard-criterion
failures. Earlier results stay as recorded.

**Simulator and device checks were not run.** Every item on
[DEVICE-CHECKLIST.md](../DEVICE-CHECKLIST.md) depends on this branch's server
code. The simulators reach production v197, so they would test the old code
(and card confirms would write to the production database). Running the branch
server needs a deploy or a locally served function with paid model and TTS
calls, and neither is authorized. Five booted simulators belong to other
sessions and were not touched.

## 4. Status

**Implemented and independently tested**

- The guard binds each amount and day to its own condition: 56 finalizer
  regressions, a 121-reply replay with 0 changes, the probe repaired.
- Action-card persistence against the real SQL functions in a throwaway
  database.
- Interruption and audio-failure history through the real playback module.
- The evaluation harness: crash, data loss, output reuse and call counting
  fixed, with an offline full-run rehearsal and the human packet.
- The production source reconciled read-only, with a parity-checked live
  baseline built from it.

**Implemented but awaiting validation**

- The quality targets: the final matched evaluation and human ratings.
- The device checklist: calls, cards and legacy builds on real hardware.
- Card persistence against the live schema (RLS, triggers): it has only been
  checked against the real functions with reduced tables.

**Not implemented or blocked**

- The final evaluation needs a new budget (below).
- Human ratings need two people.
- The device checklist needs a deploy to a non-production function (or an
  authorized deploy) and a release device.
- Before any proxy deploy, the live v197-only changes must be reconciled into
  the deploy folder (`production-source.md`). Deploying this branch as it stands
  would drop whatever v197 has that the branch lacks.
- Out of scope, as before: Solon food tools and more card kinds.
- Chunk-0 failure silence: reported, not fixed.

## Proposed paid run (needs your authorization)

```
node scripts/bench/solon-final-eval.cjs run --base <live-v197 tree> --cand <snapshot of the head> --out docs/audits/solon-2026-10-28/eval/final-run --max-calls 420
```

- **Calls:** 378 minimum (180 generations, 90 judge, 60 character ID, 48
  conversation turns). Cap **420**, enforced and verified offline.
- **Tokens, estimated from recorded usage:** about 2.2 M input and 0.15 M
  output/thinking. Cost = 2.2 M × the current gemini-3.8-flash input price +
  0.15 M × its output price. No price list is in the repo, so no currency
  figure is given.
- **Baseline: needs your decision.** Option A, recommended: the deployed v197
  source, so the candidate is compared with what users have. Option B: `ad044b6e`,
  as pre-registered, which is not what users have. A live-v197 tree is built
  with `git archive ad044b6e`, then `supabase functions download gemini-proxy
  --use-api` copied over it (recipe in `production-source.md`).
- **Then:** `human --run … --out …` for the two-person blinded rating.
