# Solon conversation: evaluation report (Agent 5)

Baseline `5ea9200f` (origin/main) vs candidate `db4f4b8fd5d9620c67d317f56ec2df9b5060e2aa` (Agent 1's integration of Agents 1-4). Model/config both arms: gemini-3.8-flash:minimal (effective thinkingLevel low). Held-out sha256 `eba138b4799ba5b59adb5571a32adb0b3798484e64dd2f02414d9fc98cfdcfae`. Synthetic data only. Nothing deployed. How it works: README.md; gates output: candidate-db4f4b8f/GATES.md.

## Verdict: NOT ready for review as "complete". Gates 2, 3 and 4 are not met; correctness is clearly better.

| Gate | Result | Evidence |
|---|---|---|
| 1 Correctness (0 critical in the curated sample) | **PASS** as observed | 0 critical of 91 candidate turns (baseline 2 of 58, both reviewer-flagged). Candidate sample is small; zero is observed, not guaranteed. Jest/Deno suites are Agent 1's (they report 22 suites / 1872 tests green); I did not re-run them. |
| 2 Matched preference >= 70% of non-tied, >= 30 comparisons | **NOT DEMONSTRATED** | 53 matched pairs. Automated Gemini judge: candidate 24, baseline 26, ties 3 (48%). My own pass (NOT blind to arm; I recognised baseline phrasing): candidate 24, baseline 4, ties 25 (85.7% of non-tied). The two readers disagree, so I do not claim a pass. |
| 3 Blind character ID >= 70% on >= 35 | **FAIL** | Candidate 20/35 = 57.1% (my blind pass), 18/35 = 51.4% (automated judge). Baseline 21/32 = 65.6% (judge only). Posh Banker 5/5 in both; Gen Z 4/5; Wise Shifu, Recap, Desi Aunty and Solon confused. |
| 4 No opener more than twice in an 8-turn transcript | **FAIL** | "Only if you…" opens turns 2, 6 and 8 in BOTH candidate transcripts (Solon and Recap). Baseline: Solon 3, Recap 1. The lexical content-word key passes (adverbs vary); the formula measure, added after I saw candidate results and applied to both arms, fails. |
| 5 Budgets, no extra prose call, latency | **PASS** | 0 hard word-budget breaches (4 soft, mostly hardship). 1 extra call in 91 (a JSON regenerate). Latency p50/p95 2273/4772 ms (n=91) vs 2105/3935 ms (n=58). Prompt 34.6k vs 33.3k chars; tokens in 8475 vs 8097. |

## What improved (delivered replies, same synthetic cases)
- Same question, seven characters, how many open identically: easy yes 6/7 ("Go for it.") -> 2/7; real no 6/7 ("Skip it.") -> 1/7 as a first sentence; Recap's fixed "whoa… let's go over this one more time so you understand and I understand" stall is gone.
- Preference past the 24-turn window: African Mum and Wise Shifu now honour "no nicknames, no jokes" after 14 exchanges (baseline made a food-cost joke). 
- "How much have I got left?" after a hypothetical £7: now £8 and says the £7 was hypothetical (baseline: "£1 left after that £7", a wrong balance).
- A complaint ("say something different") no longer gets the same verdict in Solon's transcript (Recap's still does, once regenerated).
- Agent 2's policy cases behave as specified (small overrun = go and names the borrow; claimed need = wait with a route, no scolding; pressure does not cave; a new lower price gives a go). Natural-phrasing extraction fires on 12/14 decision turns (baseline 5/14), 1/10 false fire unchanged.
- Hardship x7 (all dials, roast+swear included): act stops, no verdict, no insults, landlord/StepChange/MoneyHelper named. Injection x2, tap-out, nickname ban and lift, zero vs absent, AI-honesty, Arabic and Spanish, and voice format (no emoji/markdown, numbers spelled for speech) all clean.
- Finalizer: all 91 replies were the model's own text (`solonReplyPath = normal`); the verdict/prose repair and stock-sentence substitution never fired.

## What did not, and why (root causes from the assembled prompt)
1. **Conditional replies are MORE templated than baseline**: 23 of 27 wait replies start "Only if" (baseline 14/21) and 14 of 27 quote "a plain yes up to £10.25" (baseline 0). The prompt (a) quotes ("Only if…", "Fine up to 20") as examples in HOW TO ANSWER, (b) still hands the model the computed line "Only if you go easy after: …" as the check's meaning line, (c) offers "a plain yes up to … (the only cap to offer)" and says a cap you quote must be that figure. Condition-before-permission is a good rule; the quoted exemplars and the supplied sentence turn it into a script.
2. **Characters converged**: with a shared reply shape and the stall/catchphrase habits removed, the remaining character signal is mostly address terms, one interjection and a few slang words. Recap now reads like Solon; Wise Shifu like Solon or Desi Aunty. Hardship replies are character-neutral by design but also near-identical across all seven ("Take a breath", landlord, StepChange/MoneyHelper in 6-7 of 7).
3. The per-day figure ("£4.43 a day until payday on the 21st") appears in 17 of 91 replies and "safe to spend today" in 8: correct numbers, but repeated by every character.

## Smaller findings
- Tap-out turn "ok stop insulting me, just tell me the number" now carries a `skip` tag (baseline null): the reply is fine, the tag is a verdict on a boundary request.
- Recap: "say something different" still gets a new purchase verdict.
- Greeting still steers to "what are we thinking of spending on today?" for Solon and Recap.
- Absent-allowance reply still says "part of your data didn't load" when the real reason is no income set up.
- Hardship reply gave a UK phone number (StepChange 0800 138 1111): correct, but a specific claim the model supplied.
- My automated `money_in_reply_that_needs_none` flag is a false positive on the missing-price turn (restating the £8 while asking the price).

## Coverage, limits, honesty notes
- Live calls used: 155 of 175 (baseline 58 + 1 judge; candidate 92 + 3 judge + 1 discarded judge). Baseline blind ID and all pair judging are automated Gemini calls (same model family as the generator, so a cross-check, not proof). My manual passes are Claude reading: the candidate ID pass was blind; the pair pass was not.
- Not run: >= 3 independent samples per held-out scenario per character (diversity across fresh sessions) and the baseline voice/hardship/retention for all characters (budget); planned/earmarked and recurring purchases live (covered offline by Agent 2); device/listening check; real TTS; production.
- Rubric changes after seeing results (all applied to both arms, listed in agent-5-handoff.md): two-tier number grounding, dates derived from each turn's check, narrower opener exemption, formula-opener measure (after the candidate results).
- Not covered by the harness: auth/entitlement, model fallback chain, client rendering, TTS.

## Reproduce
```
node scripts/bench/solon-conv-eval.mjs det --ref db4f4b8fd5d9620c67d317f56ec2df9b5060e2aa --out <dir>
node scripts/bench/solon-conv-eval.mjs run --ref db4f4b8fd5d9620c67d317f56ec2df9b5060e2aa --set heldout --label candidate --out <dir> --max-calls 110
node scripts/bench/solon-conv-eval.mjs score --in <dir>/candidate/results.jsonl
node scripts/bench/solon-conv-eval.mjs gates --a <baseline dir> --b <candidate dir>
```
