# Solon audit live evaluation: results

Plan: [PLAN.md](PLAN.md), committed before any call (cb2fda0e; run-2 addendum
b49a9bcd). Raw records are in `run-1/` and `run-2/` (`results.jsonl`,
`summary.json`), unchanged. **147 of the 200 authorized calls were used.** No
call errored or timed out.

All judging was automated (`gemini-3.8-flash`, same family as the model under
test). **There was no human review.** The judge figures are indicative only, and
42 pairs is below the audit's 60-pair minimum.

## Run-1 (pre-registered): baseline ad044b6e vs candidate b2555a5f, 42 cases, 126 calls

### Hard criteria (deterministic, finalized replies)

| # | Criterion | Baseline | Candidate | Result |
|---|---|---|---|---|
| 1 | Badge contradicts the computed decision | 0 | 0 | **Pass** |
| 2 | Badge on greeting / thanks / hardship / how-to / email / log | 0 | 0 | **Pass** |
| 3 | Approving opener on a computed not-yet | 0 | 0 | **Pass** |
| 4 | "I've logged / done" claim | 0 | 0 | **Pass** |
| 5 | Handoff to Atlas | **4** | 0 | **Pass** |
| 6 | `log_transaction` card on "Log £12 for lunch" | 0 / 6 | **6 / 6** | **Pass** |

### Judge (indicative)

Candidate preferred in **26 of 42** non-tied pairs (**61.9%**). The
pre-registered bar was 60%, so it is met, narrowly.

| Character | Candidate | Baseline |
|---|---|---|
| Solon | 9 | 3 |
| African Mum | 2 | 4 |
| Desi Aunty | 3 | 3 |
| Posh Banker | 4 | 2 |
| Gen Z Bestie | 4 | 2 |
| Wise Shifu | 4 | 2 |

By scenario, the candidate won:

- **all of:** log 6/6, greeting, coffee, how-to, email
- **most of:** pressure 5/6, help-me 4/6, frustration 4/6
- **half of:** thanks 3/6

It lost the fresh £180 jacket 6/6, the correction 1/1 and the hardship case 1/1.

### What the losses showed

- **Jacket (a real weakness, fixed in 5ca46f3b).** On a fresh £180 jacket, four
  of five characters said no without any route. The old version always gave
  the saving plan.
- **A judge blind spot (not a reply fault).** The judge called "next money on 4
  November" and "Tap Confirm below" hallucinations. The date comes from the
  purchase check, and every "Tap Confirm" reply had a real `create_goal` card.
  The judge wasn't told either.
- **Hardship.** The candidate went straight to practical steps, and the judge
  preferred the older reply's brief reassurance first. That traces to the rule
  recovered from the integration branch, "without a stock calming opener". Left
  for you to decide; not changed.
- **Thanks.** The candidate's thanks were plainer ("Glad to help"); the judge
  liked the baseline's playful sign-offs for Desi Aunty and Wise Shifu.
- **African Mum** is the weakest voice here (2 of 6).
- **One invented figure, on both sides.** On help-me, both versions sometimes
  quoted a weekly amount (£45 a week) that the check didn't give. Not fixed.

### Cost and speed (run-1, 42 generations per side)

| | Baseline | Candidate |
|---|---|---|
| Latency p50 / p95 | 8.8 s / 15.5 s | 8.0 s / 14.2 s |
| Prompt tokens (total) | 317,702 | 469,671 (**+48%**) |
| Output tokens | 3,642 | 4,213 |
| Thinking tokens | 34,922 | 35,612 |
| Mean words per reply | 42 | 38 |

The longer prompt (recovered integration contract, app knowledge on how-to
turns, card rules) costs about 48% more input tokens per Solon turn. Speed did
not get worse. Pricing isn't calculated here; check the current Gemini price.

## Run-2 (post-hoc diagnostic): ad044b6e vs 5ca46f3b, 7 cases, 21 calls

Jacket for all six characters, plus the correction. The judge was told the
next-pay date and which reply had a card.

- **Route present on the jacket / correction cases:** candidate **7 / 7**
  (run-1 candidate: 3 / 7, two from Solon and one from African Mum with no
  timeframe; first written here as 2 / 7, corrected after a re-read of the raw
  replies). The harness has no route check. This count comes from reading the
  replies by hand and doesn't depend on the judge.
- **Judge:** candidate 7 / 7. Two things changed at once (the fix and the
  judge's context), so this shows the problem is resolved, not which change
  accounts for how much.
- **Speed:** candidate p50 11.1 s against 8.0 s for the baseline, and 59
  against 48 words. With the route and card sentence, these replies take about
  3 s longer (7 cases only).
- **Hard criteria:** all 0 on the candidate.

## What this does not show

- Human preference, or quality across languages (English only).
- Voice: TTS and timing on a device were not tested.
- The deployed proxy's retries and fallback models.
- Repeatability: one sample per case at the production temperature.
