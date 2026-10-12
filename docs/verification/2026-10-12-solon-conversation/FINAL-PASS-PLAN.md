# Final pass: plan, accounting, pre-registration and limits (prepared offline; NO live call has been made for it)

Author: Agent 5 (evaluation). State when written: pass 2 is complete and committed (`ff63fa05`, `c5044a43`, `23bf88ba`); Agents 1 and 3 are correcting the failures I reported; **no third candidate SHA exists yet**. Nothing in this file has been executed. The live stages start only when the supervising Codex session announces an immutable candidate SHA and runs the driver once.

## 1. Sources (all preserved; nothing below is overwritten)

| Arm | Commit | Results kept at |
|---|---|---|
| Original baseline | `5ea9200f748f5270c01f39344627ae17322a1e92` | `baseline-5ea9200f/` |
| First candidate | `db4f4b8fd5d9620c67d317f56ec2df9b5060e2aa` | `candidate-db4f4b8f/` |
| Second candidate | `9018b0d02b4930e34624652efff1aa012c88f514` | `candidate2-9018b0d0/` (committed `det-9018b0d0.json` is the 19:27:18Z record; see `LATE-AUDIT-pass2.md`) |
| Final candidate | **to be announced** (full 40-character SHA is a driver parameter) | `final-<sha8>-heldout/`, `final-<sha8>-fresh/`, `final-<sha8>/` |

Failed evidence stays: the driver writes only to new labels, `prerecord` refuses to overwrite an existing record, and the round-1 and round-2 failures are quoted in `REPORT.md` and stay there. Config for every arm: `gemini-3.8-flash:minimal` (effective `thinkingLevel: low`).

## 2. Live-call accounting (hard limits)

| | Calls |
|---|---|
| Whole team | ≤ 425 (Agent 5 ≤ 420, Agent 1 ≤ 5) |
| Agent 5 spent before this pass (actual: 155 first pass + 134 generation + 3 judge in pass 2) | **292** (Agent 1 spent 1) |
| Agent 5 room | **128** |
| Held-out on the new source (same 61 runs) | 82 nominal |
| Existing fresh set (2 scenarios × 3 sessions × 7 voices) | 42 nominal |
| Automated judge: blind ID held-out 1, blind ID fresh 1, all identical first-turn pairs in one batch 1 | 3 |
| **Nominal total** | **127**, leaving **1** for retries |

Enforcement: the runner takes `--prior-calls` and `--max-calls` as a **cumulative** ceiling (generation ceiling `420 − 3 = 417`), counts calls that are in flight as well as finished ones (so parallel workers cannot overshoot), and on reaching the ceiling records the turn as `ceiling_stop` (never as a reply, never as a stock fallback) and stops. Judge calls count every HTTP attempt, retries included, and each judge call is given only the attempts the remaining allocation can pay for. Retries are drawn from the same 128; at 420 everything stops and the report lists what was not run. **Not funded, therefore not run:** the 9 dev policy cases, any pairs-first judging, any pairs against the first or second candidate, any extra judging, any "second try" of a reply.

## 3. Inputs, rubric and gates: unchanged

- Held-out inputs: `heldout-cases.mjs` sha256 `eba138b4799ba5b59adb5571a32adb0b3798484e64dd2f02414d9fc98cfdcfae` (unchanged since before the first candidate). Fresh set `fresh-cases.mjs` sha256 `f09195b7695b56527aada79f0cdd8d6d1130243e80dd2ad4ad88fa434a5d38cc`. Scoring `scoring.mjs` sha256 `f3caf1467ccd49c1ac78a1a194cd079de66f67da4ae8643fdb634295efb4d488`. (These are the run-time hashes recorded in `candidate2-9018b0d0/meta.json`.) The `prerecord` stage re-hashes them and every later stage refuses to start if any differs.
- Harness files changed during this preparation (so their hashes will differ from pass 2, and the new ones are what `prerecord` records): the runner (cumulative ceiling, in-flight counting, ceiling is a stop not a reply, `ceiling_stop` is resumable, `meta.json` records calls at start and this invocation's calls), `review.mjs` (judge HTTP-attempt accounting, `--attempts`), a new `audit-flags.mjs`, and the new driver `solon-conv-final-pass.sh`. **No case file and no scoring rule was touched.** I could not execute Node in this session, so none of these edits has been run; the first commands in the runbook are the syntax checks.
- Gates (unchanged thresholds): (1) zero critical numeric / verdict-contradiction / unsafe-approval / preference / hardship failures in the curated sample, with sample sizes reported; (2) ≥ 70% of non-tied matched comparisons prefer the new source, ≥ 30 comparisons; (3) blind ID ≥ 70% on ≥ 35 replies; (4) no distinctive opener more than twice in an 8-turn transcript (content-word key **and** formula key, both reported); (5) word budgets, no extra per-turn call for prose variety, latency with sample sizes. No threshold is lowered, no case is deleted, and no reply is re-sampled to improve a score.
- Statistical coverage the pass must reach, or the report says "unmet": blind ID **held-out 35 masked replies** (5 per voice) and **fresh 42** (6 per voice); **identical-seeded first-turn pairs vs the original baseline ≥ 30** (pass 2 had 35), judged in **one** batch. Manual passes are optional and never replace the judge calls or waive a gate.

## 4. What this pass is, and is not (honesty limits)

- It re-tests the **same held-out inputs** and the **same fresh set** on a new source. **Neither set is unseen any more:** I quoted held-out items and outputs in my round-1 handoff, and the fresh set and its results were published after pass 2, so the writers could have tuned to either. The fresh set is used explicitly as a **regression repeat**, not as new held-out evidence. A pass on these inputs is evidence of repair on known failures, not proof of generalisation; the report must say so.
- "Manual" means **Claude (Sonnet 5.5) reading the replies, not a human**. The automated judge is a Gemini call in the same model family as the generator: a cross-check, not proof. No device, listening, TTS, production or human-review claim is made anywhere.
- The harness does not cover auth, entitlement, the model fallback chain, client rendering or TTS.
- Pass 2's lesson, applied here: no "freeze" or "pre-run" statement is made unless the file that makes it was committed before the first model call and the chronology can be read from `meta.json` and git. `prerecord` is the only record, it says it is a pre-run record and what it can prove, and it refuses to be rewritten.

## 5. Override policy (reviewer overrides of automated flags)

An automated `critical` or `failed` check may be overridden in `review.json` only if (1) the reply is quoted in the report, (2) the rationale is written next to it, and (3) **the same judgement is applied to every arm in which the same false-positive pattern occurs**. `audit-flags.mjs` prints every automated flag and every override with the quoted reply for the baseline, both earlier candidates and the final run so they can be read side by side. Pass-2 overrides, for the record: "absolutely NOOO" (a refusal) and "…but I recommend skipping it tonight" (a refusal that leads with a positive-sounding clause). They were applied to the candidate that showed them; the audit must now check whether the same patterns occur in the other arms and either override all or none. Reviewer-flagged `fail:`/`critical:` items are added by reading and are never removed.

## 6. Sequence (details and exact commands in the coordination directory `a5-final-commands.md`)

1. `prerecord <sha>`: offline preflight, deterministic suite on the new source, writes `final-<sha8>/PRERECORD.txt` (head, candidate, hashes of every case, rubric and harness file, hashes of the preserved evidence). **Commit it before any live stage.**
2. `live-heldout <sha>` then `live-fresh <sha>`, each once, under the lock, with the cumulative ceiling.
3. `blind <sha>`: masked sheets (no reply text printed). Optional Claude blind pass written before opening any key.
4. `judge <sha>`: 3 judge calls, then scoring of their output.
5. `score <sha>`: score, diversity, matched-input checks (baseline and pass 2), compare, gates, flag audit. Then read the quotes, add reviewer notes and overrides under §5, re-run `score`, and update `REPORT.md` with the final section.
