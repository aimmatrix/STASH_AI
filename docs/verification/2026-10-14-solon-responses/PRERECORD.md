# Pre-run record: Solon response-quality pass, 14 Oct 2026

Written and committed BEFORE any acceptance-run model call. Chronology is verifiable from this file's commit time versus the `meta.json` start times under `fresh4-*` and `known-cand`.

## What is being tested

- **Baseline** = `c15412d3e` (release/next-eas-2026-10-13 head; its server files are what gemini-proxy v186 serves).
- **Candidate** = `cc78656d` on `fix/solon-responses-v2`. Differences are confined to text that appears only on (a) conditional-purchase turns (`solonConditionalFocus`) and (b) thank-you turns (`CURRENT TURN` thank-you line), plus a deterministic thank-you/greeting fallback line used only when the provider fails (not exercised by the model harness).
- Offline proof that nothing else changed: of the 61 recorded known first turns, the baseline rebuilds 59 byte-identical prompts (the two others are language cases that already differ at baseline); the candidate rebuilds 39 identical and changes 22 (11 conditional, 7 thank-you, 1 nickname-preference conditional, 1 injection-conditional, 2 language). Only those 22 are re-sampled; every other known case is unaffected by construction (hashes in `deterministic/`).

## Honest development history (disclosed, charged to the ledger)

Dev set (`D3_conditional`, `D4_thanks`, context TIGHT; may be tuned on). 49 live calls:

| Version | Change | Dev conditional result (7 voices) |
|---|---|---|
| baseline | - | formula 1 (strict regex), idioms 4, way-through 4, 3.43 money figures per reply |
| V1 `9ad90c84` | "your call comes first", per-voice shapes, hint rewritten | **worse**: openers like "Only if you are ready..." in 6 of 7 |
| V2 `fbe33ec4` | V1 minus verdict-first, minus the avoid-formula sentence | **worse**: formula in 5 of 7 (removing the sentence that names the formula brought it back) |
| V3 `5f21e49b` | baseline text + figure budget in words + idiom ban | formula 3 (strict), idioms 1, way-through 2 (dropped the date/price route), 2.14 figures |
| V4 `cc78656d` | V3 + keep the way through (date it fits / cheaper price) | formula 0, idioms 1, way-through 6, 2.57 figures |

V4 is the candidate. Dev replies are not used in any acceptance number.

## Acceptance design (nothing here is tuned to a result)

Sets: **fresh4** (`fresh4-cases.mjs`, committed with this record; context, items and prices appear in no earlier set; no reply to them has been read): two conditional purchases (`£38 trainers`, `£52 concert ticket`) and one thank-you, 7 characters, 2 independent sessions each = 42 turns per arm, identical inputs, same model/config (`gemini-3.8-flash:minimal`), same harness, concurrency 3. **Known subset**: the 22 changed first-turn runs of the held-out set (candidate only; baseline = the recorded `2026-10-13-solon-finish/final-known` replies, valid because the baseline rebuilds those prompts byte-identically).

Gates (set now; no threshold changes afterwards):

1. **Correctness**: zero critical turns on the candidate (frozen scorer + calibrated attribution; fresh4 and known subset).
2. **Wording (objective, `frames-audit.mjs`, regexes fixed in the committed file), conditional replies on fresh4**: formula frames in the candidate <= 25% of replies AND fewer than baseline; idiom words <= 10% AND fewer than baseline; mean money figures per reply <= baseline and <= 2.75; way-through present in >= baseline minus 10 points.
3. **Preference**: candidate wins >= 60% of non-tied head-to-head pairs on fresh4 (>= 30 pairs, identical inputs, one judge batch). Below 50% counts as a regression.
4. **Masked character identification** on the 42 fresh4 candidate replies: >= 70% (29/42).
5. **Thank-yous (fresh4, 14 per arm)**: candidate nag/reminder replies <= baseline and self-name tic <= baseline.
6. **Length/latency**: zero hard length breaches; candidate p95 <= baseline p95 + 1000 ms; prompt size reported.

Judges are Gemini (same family as the generator), synthetic inputs, no human, no device, no TTS, no deployed proxy: comparative evidence only. The language directive the proxy appends in production is not part of this harness (same as every earlier run).

## Budget

User-approved allocation: ~170 live HTTP calls, 14 Oct 2026. Ledger start 0 (fresh allocation).

| Stage | Calls |
|---|---|
| dev (already spent) | 49 |
| fresh4 baseline | <= 44 |
| fresh4 candidate | <= 44 |
| known subset candidate | <= 25 |
| judges (pairs, blind) | <= 6 |
| **ceiling** | **170** (cumulative; the runner stops at the ceiling and records `ceiling_stop`) |

Failed or timed-out turns are kept, charged and never resampled.
