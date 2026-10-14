# Solon response-quality pass, 14 Oct 2026: report

**Outcome: a modest, real wording improvement with no detected regression, but it does NOT clear three of the six gates written before the run. Not deployed.** Server-only change (no OTA needed for it). Plan and thresholds: `PRERECORD.md` (committed before any acceptance call).

Baseline `c15412d3e` (what gemini-proxy v186 serves) vs candidate `cc78656d`. Synthetic inputs, Gemini generator and Gemini judges, no human, device, TTS or deployed-proxy check.

## What changed (all server-side)
1. `solonConditionalFocus` (conditional purchase turns only): keeps the existing "avoid the shared formula" sentence, adds a figure budget in words, bans the idioms "squeeze" / "tighten your belt", and asks to offer the check's date or cheaper price as the way through.
2. Thank-you turn line: no instruction, reminder or sign-off about money/payday/plan, and the character does not name itself.
3. `smallTalkFallbackEnvelope`: a thank-you or greeting the model cannot answer (timeout/5xx/block) now gets a short in-character line instead of an error bubble. English only, no terms of address, no emoji, no money.

Every other prompt is byte-identical: the baseline rebuilds 59 of 61 recorded known first turns identically; the candidate changes exactly 22 (11 conditional, 7 thank-you, 2 conditional-in-other-groups, 2 language).

## Development detours (49 calls, all disclosed in PRERECORD.md)
Two natural-looking rewrites made things WORSE: telling the voices to lead with "the call" produced "Only if you are ready..." openers in 6 of 7; deleting the sentence that names the formula brought it back in 5 of 7. Naming the unwanted formula works; the shipped text keeps it.

## Results on fresh4 (unseen: 28 conditional + 14 thank-you turns per arm)

| Gate | Result | Verdict |
|---|---|---|
| 1 Correctness: zero critical turns | frozen scorer 0/42 baseline, 0/42 candidate, 0/23 known subset. The attribution add-on flagged 1 baseline and 3 known-subset candidate turns as "misattributed"; each was read by hand and is a correct sentence the label-proximity rule misreads ("£4.43 a day until payday instead of your usual £9"; "£38 exceeds your £14 by £24") | PASS |
| 2 Wording, conditionals (n=28 each) | formula frames **50% -> 32%** (gate <=25%: **miss**); idioms **46% -> 4%** (pass); money figures per reply 2.79 -> 2.29 (pass); way-through offered 25% -> 46% (pass) | **FAIL** (one sub-criterion) |
| 3 Preference, 40 identical-input pairs | candidate **21 / baseline 19** = 52.5% (gate >=60%); conditionals 14-14, thank-yous 7-5. Not a regression (<50%), not a win | **FAIL** |
| 4 Masked identification | **37/42 = 88.1%** (Solon 5/6, Mum 5/6, Aunty 5/6, Banker 6/6, Bestie 5/6, Shifu 5/6, Recap 6/6) | PASS |
| 5 Thank-yous (14 per arm) | reminder/nag replies 2 -> 0; self-name tic 1 -> 0; mean length 10.3 -> 7.1 words; duplicate openers 3 -> 1 | PASS |
| 6 Length/latency | 0 hard length breaches both arms; p50 2464 -> 2556 ms (+92); **p95 3264 -> 4559 ms (+1295, gate +1000: miss)**; prompt 36,563 -> 36,788 chars. n=40 per arm, provider-latency noise is plausible but the threshold is literally missed | **FAIL** (literal) |

Known subset (candidate only, 23 turns): 0 critical, 23/23 normal path, no nickname/preference break in the 3-turn nickname run.
Baseline had 2 provider timeouts on thank-yous in this run and the candidate had none (chance; shows why the fallback matters).

## Where the remaining weakness is
When the check gives no date or cheaper route (the £52 concert scenario), the voices fall back to "you can, but only if you accept ..." (7 of 14 replies) because "go ahead at this cost" is then the only thing left to say. A next attempt should target that case specifically (state the cost and hand them the decision in one plain sentence when there is no route), and would need a new allocation to measure.

## Budget
158 of ~170 approved live calls: dev 49, fresh4 baseline 42, fresh4 candidate 42, known subset 23, judges 2 (one attempt each). No call resampled, no threshold changed after the pre-record.

Raw results, graded files, attribution files, judge keys and guesses are under `fresh4-base/`, `fresh4-cand/`, `known-cand/`, `dev/`.
