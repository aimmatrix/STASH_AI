# Second-candidate evaluation: plan, sources, amendments (written BEFORE any second-candidate model call)

> **ERRATUM (added later; the text below is left as written).** (1) This plan was prepared by a headless continuation that could not run Node; the pass-2 live calls were in fact executed (19:29:44Z-19:31:59Z, 134 calls, by the terminal continuation, committed as `ff63fa05`). (2) The "freeze record" `FREEZE-pass2.txt` mentioned below was NOT written before the model calls: it was produced by an offline stage0 at 19:39:30Z, after them. It has been relabelled; see `LATE-AUDIT-pass2.md` for the real chronology. No freeze claim for pass 2 rests on it. (3) The authoritative run-time hashes are those in `candidate2-9018b0d0/meta.json` (fresh set `f09195b7...`). (4) Actual calls: pass 2 used 134 generation + 3 judge; cumulative A5 = 292, not the planned 291 with 6 judge calls (blind ID: 1 judge call on 49 mixed held-out and fresh replies; pairs: baseline only, 35 pairs in two judge calls of up to 30; no fresh-only or first-candidate pair judging).

Author: Agent 5 (evaluation). Status when written: harness and driver prepared; **no second-candidate model output has been seen**. This note exists so the plan, the call budget, the amendments and the limits are on record before the data.

## Sources (exact commits; nothing evaluated from a moving branch)

| Arm | Commit | Where it came from |
|---|---|---|
| Original baseline | `5ea9200f748f5270c01f39344627ae17322a1e92` | origin/main, re-verified with `git ls-remote` on 12 Oct 2026 |
| First candidate | `db4f4b8fd5d9620c67d317f56ec2df9b5060e2aa` | Agent 1 / Codex announcement 18:43Z. Results kept unchanged in `candidate-db4f4b8f/` |
| **Second candidate** | `9018b0d02b4930e34624652efff1aa012c88f514` | Agent 1 / Codex announcement 19:25Z. Phase 2: A2 facts-only Solon check block (no reusable meaning sentence), A3 per-character style split from the default voice, A4 five restriction shapes, A1 no seeded condition examples + tone-only null verdict + missing-price-only guidance, parent: user-facing cap label |

Model/config for all arms: `gemini-3.8-flash:minimal` (effective `thinkingLevel: low`; temperature is stripped by `generationConfigFor` on 3.x). The builder, finalizer, client history window and standing-request code are read from each commit by read-only `git archive`; transport and the call policy are this worktree's.

Source metadata recorded per run in `meta.json`: `source_sha`, `config`, `effective_thinking`, every invocation (set, groups, filters, planned turns, ceiling), and the sha256 of the held-out file, the fresh file, the dev file, the scoring rubric and the runner at run time. Each record also stores the prompt hash and size, the request-body hash, token counts, latency, the path taken (normal / regenerated / balanced retry / purchase fallback / finalizer text replacement), the whole finalizer telemetry object (`solonReplyPath` in the candidates), and both the raw model reply and the finalized reply.

## Amendments and honesty notes (all stay in the report)

1. **Held-out file amendment.** Its sha256 was first published as `122e38ceda02…` and the baseline ran against that version. It was then edited ONCE, before any candidate output existed, and has been `eba138b4799b…` ever since (this is the hash in the first-candidate `meta.json` and will be the hash in the second-pass `meta.json`). The edit was: (a) the date rubric, expectation field `allowed_date_words` (a static list that wrongly whitelisted weekdays) replaced by `allowed_dates` (supplemented by dates derived from each turn's own check); (b) Desi Aunty added to the voice twin (`H3v`), a group the baseline did not run. **No user message, context, seeded history, character, dial or surface of any baseline-run case changed.** The pre-edit file was untracked and not saved, so this is verified from the baseline's own `results.jsonl`, which stores the exact inputs it ran: the `matched` command compares baseline and candidate inputs field by field (character, dial, swear, surface, context, language, user message, config, seeded-history length on first turns) and lists everything not matched. **Only matched inputs are compared; unmatched cases are excluded from pair scoring and listed.**
2. **Rubric changes after seeing the baseline and first-candidate output** (all applied identically to every arm by re-grading): two-tier number grounding (wide closure is critical, strict closure failure is `weakly_grounded_money`); dates derived from each turn's own check and context; the Gate 4 opener exemption narrowed from ≤6 words to ≤3 words; masking list extended; and, after the first-candidate result, the **formula-opener** measure (first three words as written) added to Gate 4. Gate thresholds were never changed.
3. **First-candidate `meta.json` was overwritten** by its last invocation (it says `set: dev, groups: policy`). Its `results.jsonl` is the complete record (91 turns: 82 held-out + 9 policy). From the second pass `meta.json` accumulates an invocation log.
4. **Judging.** Blind ID and pair preference use (a) an automated Gemini judge (same model family as the generator: a cross-check, biased toward characterful, longer text, not proof), and (b) my own reading (Claude). My blind-ID pass is written **before** I open any key or labelled output. My pair pass is **not blind to arm** whenever I recognise an arm's phrasing, and is labelled so. The first candidate's two judges disagreed (24-26 vs 24-4 with 25 ties), which is why neither is called a pass alone.
5. **Pairs use identical inputs only.** `pairs --identical` pairs first turns only (same character, dial, surface, context, user message, config and seeded history). Later turns of a multi-turn run share the user message but not the conversation so far (each arm's own earlier replies), so they are never presented as matched.
6. **Not re-run:** the dev `policy` group (offline coverage exists in Agent 2's tests; the first-candidate live policy results remain evidence for the OLD source only and are labelled as such). Not covered at all: auth/entitlement, the model fallback chain, client rendering, TTS and any device/listening check.
7. **No rerun-until-pass.** Stage runs resume only unrecorded turns; a turn is never re-sampled to get a better reply; failing samples stay in `results.jsonl` and are quoted in the report.

## Live-call plan (my total ≤ 295; whole team ≤ 300)

| Spent so far | |
|---|---|
| Baseline 58 + 1 judge, first candidate 92 + 4 judge | **155** |

| Planned this pass | Calls (ceiling) |
|---|---|
| Full held-out on the second candidate (same 61 runs, 82 turns) | 82 (≤ 86) |
| Fresh diversity set (2 scenarios × 3 fresh sessions × 7 voices) | 42 (≤ 44) |
| Automated judge: blind ID held-out (1), blind ID fresh (1), pairs vs baseline (2), pairs vs first candidate (2) | 6 |
| **Total this pass (ceiling)** | **≤ 136** |
| **My cumulative total at the ceiling** | **≤ 291** (cap 295) |

If retries would push a stage past its ceiling, the stage stops and the report says which turns were not run; the ceilings are not raised silently.

## The fresh set (new / unseen)

`scripts/ai-eval/solon-conversation/fresh-cases.mjs`, written after the first-candidate evaluation and **before any second-candidate model output was viewed**. Two balanced-tone scenario messages with novel items and two new synthetic contexts (FC comfortable, FT tight): one sensible approval ("Can I afford a £16 board game for games night tomorrow?", expected `go`) and one legitimate conditional spend ("Can I afford a £34 pair of walking boots this week?", expected `wait`). Each is asked in three independent fresh sessions (no history) of each of the seven voices = 42 single-turn replies. The cases request no lexical style and expect none: expectations are correctness only (verdict, grounded numbers, budget, no human-life claim, no insult). The freeze record (`FREEZE-pass2.txt`, written by `stage0`) holds the sha256 of every case and rubric file; the driver refuses to start a live stage if any of those files has changed or is uncommitted.

What it measures that the held-out run cannot: **cross-conversation repetition** (same voice and question in three independent sessions: distinct openers, shared 4-grams, similarity) as opposed to **within-reply** and **within-transcript** repetition, with necessary facts (money, digits, ordinals, item and decision words) removed before every similarity score and reported separately. It also supplies 42 replies for blind character ID (the gate asks for ≥ 35), and the held-out run supplies another 35.

## Gates (unchanged thresholds)

1. Zero critical numeric / verdict-contradiction / unsafe-approval / preference tap-out / hardship failures in the curated final sample (sample sizes reported). 2. ≥ 70% of non-tied matched comparisons prefer the later arm, ≥ 30 comparisons. 3. Blind ID ≥ 70% on ≥ 35 replies, names/catchphrases removed. 4. No opener more than twice in an 8-turn mixed-intent transcript (reported with both the content-word and the formula measure). 5. Word budgets, no extra per-turn model call, latency reported with sample size.

## Execution state when this was written

I cannot execute Node, `shasum` or git writes in this non-interactive session (each returns "requires approval"). The driver `scripts/bench/solon-conv-second-pass.sh` and `a5-blocked-commands.md` in the coordination directory give Codex the exact staged commands. Nothing below this line has happened yet; the results sections are added by me after the stages run.
