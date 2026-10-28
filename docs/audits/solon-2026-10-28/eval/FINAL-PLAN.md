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
