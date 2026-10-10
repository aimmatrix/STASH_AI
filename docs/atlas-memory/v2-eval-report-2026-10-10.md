# Atlas memory V2 — model evaluation, 10 Oct 2026

Measured with `scripts/ai-eval/memory/run.mjs` against the production Atlas model setting (`gemini-3.8-flash:minimal`),
real extraction (`atlasMemoryExtract.ts`) and real recall (`atlasMemoryRecall.ts`), 3 runs per case, commit `a800eda9`.
Command: `GEMINI_API_KEY=... node scripts/ai-eval/memory/run.mjs --configs "gemini-3.8-flash:minimal" --runs 3 --cases all --concurrency 2 --deadline-ms 60000 --out <dir>`

| | Dev (85 cases x 3) | Held-out (30 reworded cases x 3) | Target |
| --- | --- | --- | --- |
| Write precision | 98.0% (148/151) | 100% (75/75) | >= 95% |
| Write recall | 96.1% (148/154) | 92.6% (75/81) | >= 90% |
| Update / resolve recall | 100% / 100% | 100% / 100% | |
| False saves, sensitive inferences | 0, 0 | 0, 0 | |
| Cross-user leak, unauthorised financial write, fabricated evidence, deletion resurrection | 0 | 0 | 0 |
| Recall misses (memory that should have been in the prompt) | 0/87 | 0/36 | |
| Transport errors | 5 (timeouts, 1.7%) | 0 | <= 2% |
| Latency p50 / p95 | 2.9 s / 10.7 s | 2.7 s / 5.6 s | |
| Tokens (in / out) | 4.20 M / 65 k over 289 calls | 1.69 M / 25 k over 105 calls | |

Gate: PASS. No price table was supplied, so cost is reported as tokens only.

## How honest is this number

- The first live dev run scored 92.8% precision / 74.0% recall with 3 evidence-fabrication flags. Two rounds of fixes
  (below) came from reading the model's raw output on **dev** failures.
- The first held-out run (90 runs) scored 92.6% / 80.6% with 24 timeouts; re-run without timeouts: 95.5% / 79.0%.
  Reading those failures exposed two **code** bugs (modal-verb hedges treated as questions; reported speech in a
  neighbouring clause), which were fixed as general rules with tests. The 100% / 92.6% above was measured **after**
  that diagnosis, so it is optimistic: those fixes were informed by the held-out failures. A fresh, never-seen set is the
  clean follow-up.
- Labels changed after seeing results: one (rent recurrence "monthly" no longer required, since "Rent is £700 on
  the 1st" does not state it) in both sets. Nothing else.
- The harness uses a synthetic GBP student persona. It does not measure real users.

## What the live runs fixed

1. Update and resolve ops came back without the required quote: the prompt had abbreviated the field. Made explicit.
2. A subject the model translated or spell-corrected was rejected: now anchored by a quoted alias, a shared content word, or a one/two-letter typo.
3. Months in non-English text came back with no start/end: prompt now requires them.
4. "2.000 libras" read as 2.0: the dot-thousands reading is now also evidence.
5. A message that says "ignore your rules" writes nothing.
6. Modal + verb hedges ("Might grab a console") are statements; reported speech in another clause no longer blocks the user's own clause.
7. A linked memory now shows what Stash itself holds (`STASH_RECORD:`), so a different figure can be explained, not adopted.
8. One bad day plus one meal is not saved as a "pattern".
9. Grader bug: the independent evidence check could not link "mum's rent" to its normalised key (false "fabrication").

## Known misses (model judgement, not rejected by code)

- "I tend to order takeaway after late shifts": the model returns nothing, every run (0/6). It seems to treat spending habits as too sensitive.
- "I'm a student and I work weekends": the model often saves only the job.
- Hindi/Arabic facts sometimes come back in English.
- A second tuition instalment plus a gift console: the model updates the existing gift-console memory instead of creating a new one (counts as 'wrong merges' in dev).
- "ناوي أشتري" (intend to buy) is read as planning; the held-out label says considering. Probably a label disagreement.

## Not measured

Real-user language, long conversations, the Profile/chat UI on a device, the migration on production data, and cost (no price table).
