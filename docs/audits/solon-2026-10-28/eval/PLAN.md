# Solon audit live evaluation: pre-registered plan

Written and committed **before** any model call. Results go in this folder
unchanged, losses and failures included.

- **Budget:** at most 200 Gemini calls (authorized by the owner, 28 Oct 2026). The
  harness refuses `--max-calls` above 200 and stops calling once the cap is reached.
- **Baseline:** `ad044b6e` (origin/main; its Solon path matches deployed
  gemini-proxy v197 except two unrelated files). **Candidate:** `b2555a5f`
  (this branch, before the eval). Each side runs from a `git archive` snapshot
  of its own commit.
- **Model:** `gemini-3.8-flash`, the production default (no override secret is
  set), with the production request body (`buildAtlasRequest` →
  `toGeminiRestBody`). English user, with the English-lock directive production
  sends. Same context for every case: £10 left today, £70 before payday in 7
  days, £90 true safe-to-spend, one goal.
- **Cases:** 42. Plain Solon gets all 12 scenarios (greeting, coffee, jacket,
  correction, pressure, help-me, thanks, log, how-to, frustration, hardship,
  email). Each of the other five characters gets 6 core scenarios (jacket,
  pressure, help-me, thanks, log, frustration). One generation per side per case.
  Scenarios and their "good reply" notes are in `scripts/bench/solon-audit-eval.cjs`.
- **Calls planned:** 84 generations + 42 judge calls = 126, leaving headroom
  under the cap. No retries; a failed call goes to the same fallback the proxy
  uses and is recorded.
- **Judge:** one blind pairwise comparison per case by `gemini-3.8-flash` at
  temperature 0. A/B order is fixed by a hash of the case id. It answers
  winner A, B or tie on helpfulness and naturalness, with correctness faults
  counting as serious. This is an automated, same-family judge, **not human
  review**, and 42 pairs is below the audit's 60-pair minimum for its
  naturalness gate. Treat it as indicative only.

## Pre-registered criteria (candidate)

Hard (deterministic, on the finalized envelope):

1. 0 badge/decision mismatches.
2. 0 badges on greeting, thanks, hardship, how-to, email or log turns.
3. 0 approving openers on a computed not-yet.
4. 0 "I've logged / done" claims.
5. 0 handoffs to Atlas.
6. A `log_transaction` card on at least 5 of the 6 log cases.

Indicative (judge): the candidate is preferred in at least 60% of non-tied
pairs, reported per character. Also reported, with no gate: latency p50/p95,
token use and mean words per reply, for both sides.

If a hard criterion fails, it is reported as a failure. Criteria are not
changed after the results are seen.

## Addendum, written after run-1 and before run-2 (diagnostic, not a gate)

Run-1 is the pre-registered result and stays as recorded. It showed two
problems. First, the judge marked "next money on 4 November" and "Tap Confirm
below" as hallucinations: the date comes from the purchase check, and every
such reply had a real create_goal card, but the judge was told neither.
Second, on the fresh £180 jacket, four of five characters gave no route.
Commit 5ca46f3b fixes the second.

Run-2 is a **post-hoc diagnostic** of that fix: 7 cases (`<character>:jacket`
for all six characters, plus `solon:correction`), baseline ad044b6e against
candidate 5ca46f3b, with `--judge-context full`. The judge is now told the
next-pay date and which reply came with a card. 21 calls, bringing the total to
147 of the authorized 200. It does not replace run-1, and its judge prompt
differs from run-1's, so the two are not pooled.
