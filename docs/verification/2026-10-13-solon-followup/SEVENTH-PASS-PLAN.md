# Seventh verification (follow-up to the 13 Oct independent review): plan, recorded before any model call

Operator: one Claude Code session (Opus 5.5), alone. No agents, workers, monitors or other sessions.

## What is frozen
- **Production source under test:** `9acc9e9764834a914c57471428cf71c0d61a58f6` (F1–F5 fixes e9c9ab07 + quality changes 9acc9e97). No source change between this record and the end of acceptance sampling. A failed run will be kept; a later source correction would be a new frozen source with its own record.
- **Baseline:** `5ea9200f748f5270c01f39344627ae17322a1e92` (original comparison base).
- **Model settings (both arms):** `gemini-3.8-flash:minimal` (effective thinkingLevel low), the production REST body and call budgets, history window 24, `--concurrency 3`.
- **Inputs:**
  - Regression continuity: the 82-turn held-out set, `heldout-cases.mjs` sha256 `eba138b4799ba5b59adb5571a32adb0b3798484e64dd2f02414d9fc98cfdcfae` (unchanged). These are KNOWN regression cases (seen and read during tuning), not unseen data.
  - Unseen: `fresh2-cases.mjs` sha256 `4cbb7e50215d02085b676c0c57c28d015d36e573c97e429a591b025a892724f8`, written for this pass after the source was frozen, never used for tuning: F2C (a £38 gig ticket tonight; computed verdict yes_if on both arms) and F2S (a thank-you after a hypothetical approval, identical seeded history), 2 scenarios × 7 characters × 3 independent fresh-session samples = 42 turns per arm. The file records one pre-run observation: the candidate's lexical classifier does not route F2S's wording to its thank-you line.
- **Scoring:** the frozen `scoring.mjs` sha256 `f3caf1467ccd49c1ac78a1a194cd079de66f67da4ae8643fdb634295efb4d488` (unchanged since round six) for the gates. Added and reported separately for BOTH arms: `attribution.mjs` (`attribution-v2-2026-10-13`, sha256 `cdf4ee9ccbf6dd082be7b9e74af74dfbc73729a6707dcef4dafb4841aaec91be`) via `attribution-score.mjs` (sha256 `b20830488feaded4f5adae06266ccb54fffabc4fb8d94732eafe1b08f9951fac`). Already applied to baseline 5ea9200f and round six 95cd8ca6 (attribution.json beside each; earlier results untouched).
- **Harness:** `solon-conv-eval.mjs` sha256 `8ac9c59d9c98113b68865750b2806f2bc8a9470f46f1c171e53813574a5037f1` (adds only the `fresh2` set and its hash); `review.mjs` sha256 `6a58fd9ef7998fbd7e85f19a13f6f6a28c558f8d895ea68832dc50a4232acc64` (unchanged).
- **Offline checks done before this record:** 24 Jest suites 2051 (2048 pass / 3 skip / 17 snapshots), Deno-style twin 29/29, tsc = the 2 baseline diagnostics, preflight OK for both arms, deterministic suite `seventh-9acc9e97-det/` identical to round six except the prompt-text audit.

## Reuse of recorded baseline outputs
The regression preference comparison reuses `baseline-5ea9200f/` replies only for FIRST turns (`pairs --identical`). Verified offline (`verify-reuse.mjs`, SLICE24=1): all 40 recorded baseline first-turn system prompts rebuild byte-identically from today's fixtures at 5ea9200f (the held-out file hash changed after the baseline run, so this was checked, not assumed). Same model config. Later turns of a conversation carry each arm's own generated history and are never called identical-input comparisons.

## Call allocation (new follow-up allocation, at most 200 HTTP requests)
Reconciled ledger at start: raw records in this checkout = 664 generation + 16 judge attempts = 680; the documented 682 also counts two calls with no raw record here (A1's single call, one A5 call). Starting from the conservative **682**; whole ceiling for this pass **882**.

| Step | Command (abridged) | Turns | Worst-case HTTP |
|---|---|---:|---:|
| 1 regression candidate | `run --ref 9acc9e97 --set heldout --label seventh-9acc9e97-heldout --prior-calls 682 --max-calls 772` | 82 | 90 |
| 2 fresh2 baseline | `run --ref 5ea9200f --set fresh2 --label fresh2-baseline-5ea9200f --prior-calls <after 1> --max-calls <+46>` | 42 | 46 |
| 3 fresh2 candidate | `run --ref 9acc9e97 --set fresh2 --label fresh2-candidate-9acc9e97 --prior-calls <after 2> --max-calls <+46>` | 42 | 46 |
| 4 judges | pairs regression (`--seed 11 --identical --max 40 --batch 40`), blind regression (`--seed 7 --per-char 5`), pairs fresh2 (`--seed 11 --identical --max 42 --batch 42`), blind fresh2 (`--seed 7 --per-char 6`); each `--attempts 2` | — | 8 |
| **Total** | | 166 | **≤190** |

No exploratory calls: the acceptance run is the whole spend. If a run stops at its ceiling, missing turns stay missing and are reported; nothing is resampled. No second run of this source.

## Acceptance (thresholds unchanged)
- **G1** 0 automated critical turns in the candidate sample (regression 82 + fresh2 42), frozen scorer.
- **G2** candidate preferred ≥70% of non-tied matched comparisons, ≥30 comparisons. Declared: BOTH the regression first-turn set (≤40, reused verified baseline) AND the fresh2 identical-input set (42) must pass; each is reported separately with per-kind results.
- **G3** masked identification ≥70% on ≥35 replies. Declared: BOTH regression (35) AND fresh2 (42) must pass; per-character results reported, and a character at ≤2/5 (or ≤3/6) is called out even if the aggregate passes.
- **G4** no more than 2 repeated openers in either 8-turn chat (both measures as in round six).
- **G5** 0 hard length-budget breaches; latency p50/p95 and prompt size reported against baseline.
- Also reported, not gates: attribution-v2 criticals/inexact/approx for both arms, delivery flags (deprivation, shared money, assumed purchase, greeting agenda, complaint invitation, only-if lead, ready/prepared condition), cross-character opener convergence, fallback/repair path counts.

Automated judges are Gemini (same family as the generator): automated evidence, not human testing. No device, TTS, auth, entitlement, production or provider-fallback coverage in this pass.
