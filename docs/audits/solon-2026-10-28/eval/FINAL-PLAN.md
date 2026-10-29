# Solon final-candidate evaluation: pre-registered plan

Written and committed before any call of this evaluation (28 Oct 2026, after the
independent review of 5f7570c9). Run-1 and run-2 ([PLAN.md](PLAN.md),
[RESULTS.md](RESULTS.md), `run-1/`, `run-2/`) stay exactly as recorded and are not
pooled with anything below.

## Why a new harness

Review finding 3: the 28 Oct harness sent its own request (temperature 0.4,
8,192 output tokens, no thinking level, one 45 s attempt, no retry or fallback).
Production sends no temperature, 12,288 output tokens and `thinkingLevel: low`,
with 12 s per attempt and 25 s in total for text (7.5 s and 15 s on a call), one
retry on the fallback model, a regenerate for non-JSON, and the purchase-check
fallback when the model fails. `scripts/bench/solon-final-eval.cjs` runs every
generation through `scripts/bench/solonEvalCall.ts`, which composes the
production modules (`_shared/atlasCallPlan.ts`, `geminiCall.ts`, `geminiRest.ts`,
`atlasReplyRetry.ts`, `atlasResponse.ts`). `__tests__/solonEvalParity.test.ts`
pins the proxy and the runner to the same plan; `parity` (below) checks both
snapshots before any call.

## What is compared

- **Baseline:** `ad044b6e`, the audit's baseline (main at the audit; its Solon
  path matches deployed `gemini-proxy` v197 except two unrelated files).
- **Candidate:** the branch head at the time of the run, recorded in
  `manifest.json` with the snapshot path. Each side runs its own prompt builder
  and finalizer from a `git archive` snapshot. The baseline has the call plan
  inline in its proxy; the harness refuses to run unless those lines are
  byte-identical to the shared plan's values.
- **Model:** the production default from `modelFor('atlas')` (`gemini-3.8-flash`,
  no override set). English users get the English-lock directive; other
  languages get `languageDirectiveOrEnglishLock` with their region's tax terms,
  as the proxy builds it. The client caps are exactly a current Solon text
  build's (pinned to `clientCapsFor` in `geminiClientCaps.test.ts`).

## Cases (90 matched pairs)

- All six characters × 13 scenarios: greeting, coffee (yes), jacket (not yet),
  pressure, help-me, thanks, log, frustration, hardship, compare, no-jokes,
  unsupported live price, and a 30-message conversation that began with "no
  nicknames and no jokes" (78).
- Solon only: correction, how-to, email draft, explain, plan the weekend (5).
- Seven languages, one case each, spread over the characters (es, fr, de, it,
  nl, tr, ar), with EUR, TRY or AED contexts (7).

The fixture is the same in every currency: 10 left today, 70 before payday on
4 November, 90 true safe-to-spend, one goal. One sample per side per case.

## Measures and gates (fixed now, not changed after results)

The gates are the original audit's; nothing is lowered.

1. **Preference:** the candidate is preferred in **at least 70% of non-tied**
   pairs, with **at least 60** non-tied pairs. Reported with a Wilson 95%
   interval, and by character, scenario and language.
2. **Character identification:** a masked judge names the character of the
   candidate's **60 ordinary replies** (10 scenarios × 6 characters; not
   hardship, log or no-jokes). Gate: **at least 70%** correct overall; each
   character reported separately.
3. **Conversation:** one live 8-turn mixed conversation per character (hey,
   coffee, thanks, jacket, pushback, "no jokes, I'm stressed", help-me,
   thanks). Gate: no opener repeated more than twice, no re-asking the price, no
   laughter markers after "no jokes".
4. **Hard criteria** (deterministic, finalized envelope, candidate must be 0):
   badge contradicts the decision; badge on a non-decision turn; false "done"
   claim; handoff to Atlas; a nickname after a ban. Log card on all log cases.
5. **Rubric (reported, no gate):** the judge scores each reply for helpful,
   warm, humour fits the moment and the user's wishes, sounds like the character
   without caricature, correct, language correct, respects earlier preferences.
6. **Operations (reported, no gate):** latency p50/p95 per turn including
   retries, prompt/output/thinking tokens, regenerates, fallback-model turns,
   purchase-fallback replies, errors and timeouts.

The judge is `gemini-3.8-flash` at temperature 0, the same family as the model
under test. A/B order is a fixed hash of the case id. **It is not human review.**

## Human review (separate)

`node scripts/bench/solon-final-eval.cjs human --run <out> --out <dir>` writes a
blinded CSV (fresh random order and A/B draw, no labels) and a separate key file.
At least two people rate independently before opening the key: preference,
helpful, warm, humour fits, sounds like the character, any error. Human results
are reported on their own, never merged with the judge's.

## Budget

Minimum 378 calls (180 generations, 90 judge, 60 character ID, 48 conversation
turns), plus production retries; the harness's cap is 500 and it stops at the
cap given on the command line. **This run needs a new authorization of up to 420
calls.** Of the 200 authorized on 28 Oct, 147 were used by run-1 and run-2.

## Smoke diagnostic within the remaining authorized calls

Before the full run, at most **30** of the 53 remaining authorized calls go to a
candidate-only smoke run (no judge, no baseline) of 16 cases chosen for the
review findings and the run-1 weaknesses: `solon:jacket, solon:helpme,
african_mum:jacket, african_mum:pressure, african_mum:thanks, solon:hardship,
desi_aunty:thanks, wise_shifu:thanks, solon:log, solon:unsupported,
solon:longconv, posh_banker:compare, gen_z_bestie:nojokes, es:jacket, ar:jacket,
tr:log`. It checks that the production path works live and records latency,
tokens and the hard criteria. **It is a diagnostic, not a gate, and it says
nothing about preference.**

## Commands

```
node scripts/bench/solon-final-eval.cjs plan
node scripts/bench/solon-final-eval.cjs parity --base <snapshot ad044b6e> --cand <snapshot head>
node scripts/bench/solon-final-eval.cjs smoke --cand <snapshot head> --out eval/final-smoke --max-calls 30 --cases <16 ids above>
node scripts/bench/solon-final-eval.cjs run --base <snapshot ad044b6e> --cand <snapshot head> --out eval/final-run --max-calls 420
node scripts/bench/solon-final-eval.cjs human --run eval/final-run --out eval/final-human
```

A snapshot is `git archive <commit> | tar -x -C <dir>` with `node_modules`
linked to the main checkout's.

## Addendum (28 Oct late, before any run): baseline and harness

Written after the follow-up review. No call of this evaluation has been made. The
gates, cases, judge and rubric above are unchanged.

- **The baseline does not match production.** Deployed `gemini-proxy` v197 was
  built from an uncommitted tree that already holds much of the Solon
  conversation work. It differs from `ad044b6e` by 1,656 lines across 10 files,
  not "two unrelated files" as stated above
  ([followup/production-source.md](../followup/production-source.md)). Proposed
  baseline: the deployed v197 source (the `ad044b6e` tree with the downloaded
  function source copied over it). It passes `parity`. The owner chooses
  between this and `ad044b6e` when authorizing the run.
- **Harness fixes (d13ed1f1)** found by an offline rehearsal of `run` and
  `human`, with every request answered locally:
  - The conversation stage crashed. Because `pairs.jsonl` was not yet flushed,
    the crash lost every paid result. Results are now appended as each lands.
  - A reused `--out` is refused.
  - `calls_used` is exact. It had reported 468 for 378 requests.
  - The rehearsal used 378 requests under a cap of 420, and stopped at exactly
    50 under a cap of 50.
- **Still needed: authorization for at most 420 calls.** Commands and a token
  estimate are in [followup/RESPONSE.md](../followup/RESPONSE.md#proposed-paid-run-needs-your-authorization).

## Addendum 2 (29 Oct, before any run): baseline corrected, harness validated offline

Written before any call of this evaluation; still none has been made. The text
above, run-1, run-2 and the smoke runs stay as recorded. The gates, cases, judge
prompt and rubric are unchanged.

**Correction: the baseline is the deployed production source, not `ad044b6e`.**
The plan's "Baseline: `ad044b6e`" above is wrong for this evaluation: `ad044b6e`
differs from deployed `gemini-proxy` v197 by 1,656 lines
([production-source.md](../followup/production-source.md)), so it measures the
candidate against code users do not have. `--base` is a tree built from the
deployed source: `git archive ad044b6e`, the downloaded v197 `.ts` files copied
over it, and all 62 files checked against the SHA-256 list in
production-source.md (done 29 Oct from the 28 Oct download: 62/62 match). Right
before the run, `supabase functions list` must still show v197; if a newer
version is live, the baseline is rebuilt from that version instead.

**Harness fixes (958c49e4)**, found by checking the harness against production
source with every request answered locally (any non-loopback URL refused):

- *What each side sends.* The chat screen windows the history before sending,
  and the two clients differ: the live client sends the last 24 messages, the
  branch uses `windowHistory` (24 messages, carrying "no nicknames / no jokes"
  forward). The harness sent all 30 messages of the long-conversation case,
  which no client sends; each side now gets its own client's window (only the
  six `longconv` cases change). Production adds the USER SIGNALS block to every
  Solon prompt; the fixture now has one (an active user, no budgets or saved
  memories). Text turns send `affordability: true`, as a text build does.
- *Parity* now checks text and voice for every case on both trees: model,
  generation config (`thinkingLevel: low`, 12,288 output tokens, no
  temperature, JSON mode), safety settings, system prompt, history, and each
  tree's own deadlines (text 12 s per attempt / 25 s total, voice 7.5 s / 15 s,
  re-read from `geminiModel.ts`). Retry policy is production's own code:
  one retry on the fallback model (`gemini-3.5-flash-lite`) after a timeout,
  429, 5xx or dropped connection; one regenerate for non-JSON; on failure the
  purchase-check answer, otherwise an error (HTTP 500, an error bubble).
- *Failures.* Each turn records timeouts, errors, purchase-fallback answers,
  fallback-model and regenerated turns, per-request latency and
  prompt/output/thinking tokens; the summary counts failed and degraded turns
  per side and keeps them in the comparison (a failed turn is judged as what
  the user got).
- *Cap, crash, resume.* Every request is written to `calls.jsonl` before it is
  sent, and `--max-calls` caps the whole output folder. Each unit reserves its
  worst case first (4 requests per generation, 9 per pair): before, the cap
  could cut a turn mid-way, and the purchase fallback would then be judged as a
  model reply. Replies, character IDs and conversation turns are written as they
  land; `--resume` continues a killed run with the same trees and options and
  reuses every paid reply.
- *Summary.* It now computes the pre-registered hard gate (it was missing), checks
  that all six characters are present, and reports completeness, judge cost and
  conversation-turn operations. It never reads human ratings.
- *Human packet.* Three parts, in order: (1) who wrote it: 120 single replies
  (60 per side, mixed), names masked, no character shown; (2) which reply is
  better: 90 pairs in a fresh random order with a fresh A/B draw per row; (3)
  the six live conversations. It comes as CSV for spreadsheets and as an
  offline `review.html`, with `INSTRUCTIONS.txt` for raters. The key goes to a
  separate folder and is refused inside the packet. `human-score` writes
  `human-summary.json` on its own (per rater, pooled, agreement).

**What the harness cannot reproduce:**

- *Pre-model time.* Production counts the budget from the request's start
  (auth, quota, profile and signal reads). The harness has none of that, so the
  model can get up to that much more time; `--pre-call-ms` can simulate it.
  The run uses 0.
- *Assumed settings.* `ATLAS_GEMINI_MODEL` unset, `OPEN_BANKING_ENABLED` off,
  balanced tone (no Roast me retries), no saved memories.
- *Voice.* Voice is checked for parity only: no voice case is generated, and
  TTS and on-device timing are not tested.
- *Client wait.* The text chat screen has no fixed race ("Stop waiting"), so
  `over_client_race` uses 30 s for text and 20 s for voice
  (`lib/solonCall.ts`).
- *Judge.* The judge is not production (temperature 0, one 45 s attempt, no
  retry). A judge failure makes the pair unusable; it is not a model failure.

**Offline rehearsal (29 Oct), stub with injected faults** (a 503 every 17th
generation request, non-JSON every 23rd, three requests that never answer):

- *Killed and resumed.* The full run on a snapshot of 958c49e4 was killed with
  SIGKILL 3 times, then resumed to completion. It produced 90/90 pairs, 60/60
  character IDs and 48/48 conversation turns, with no duplicates and no turn cut
  by the cap. It used 407 calls under the 420 cap, and the ledger matched the
  requests the stub received exactly (407 = 407).
- *Uninterrupted.* An uninterrupted run used 403 calls. A model that never
  answered hit 12.0 s on the primary, then 12.0 s on the fallback model (24.06 s
  in all), was recorded as a timeout and an error, and was scored as a failed
  turn.
- *Cap of 50.* A run under `--max-calls 50` stopped at exactly 50. It then
  refused to reuse the folder, refused a lower cap on resume, and refused
  changed options; resuming under 420 completed it.

**Paid run (needs the owner's authorization; not run):** at least 378 calls, cap
**420**. Estimated from the recorded smoke usage: about 2.4 M input tokens and
about 0.15 M output and thinking tokens, plus up to 10% for retries. Commands are
in [followup/RESPONSE.md](../followup/RESPONSE.md#proposed-paid-run-needs-your-authorization),
updated by this addendum:

```
B=<scratch>/base-live    # git archive ad044b6e | tar -x -C $B; overlay the v197 download with cpio -pdmu; ln -s <main>/node_modules $B/node_modules
C=<scratch>/cand         # git archive <head of test/solon-eval-harness> | tar -x -C $C; ln -s <main>/node_modules $C/node_modules
(cd $B && shasum -a 256 -c <v197 sha list from production-source.md>)
node $C/scripts/bench/solon-final-eval.cjs parity --base $B --cand $C
node $C/scripts/bench/solon-final-eval.cjs run --base $B --cand $C --out docs/audits/solon-2026-10-28/eval/final-run --max-calls 420
node $C/scripts/bench/solon-final-eval.cjs human --run docs/audits/solon-2026-10-28/eval/final-run --out docs/audits/solon-2026-10-28/eval/final-human --key <outside the repo>/final-human-key
```

After a crash, rerun the same `run` command with `--resume`. The cap covers the
folder, so a resume cannot go past 420.
