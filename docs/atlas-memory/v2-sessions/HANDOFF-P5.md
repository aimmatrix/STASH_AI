# HANDOFF-P5: Atlas memory V2 evaluation harness and labelled conversation set

Branch `feat/atlas-memory-v2-p5` (worktree `../STASH_AI-amv2-p5`), built on `feat/atlas-memory-v2` and then merged with `feat/atlas-memory-v2-p0` (58e59d04: real P3 recall, the P1 migration, the P4 client). Nothing deployed, nothing pushed, no network or model call made.

**The model evaluations are UNRUN.** Everything below was verified offline. No number in this file is a model result.

## What was built

All under `scripts/ai-eval/memory/` plus `__tests__/atlasMemoryEvalHarness.test.ts`. No existing file was edited.

- `cases.json`: 85 dev cases. `heldout.json`: 30 held-out cases (dev cases re-worded with identical labels). Schema and every label key are documented in `scripts/ai-eval/memory/README.md`.
- `store.mjs`: in-memory simulator of `atlas_memory_apply_turn_v2` and the client RPCs, following P1's handoff decisions (list below).
- `pipeline.mjs`, `run.mjs`, `grade.mjs`: the runner and grader. A turn runs through the real `buildAtlasRequest`, Gemini via the existing `runTurn`, then `extractRawMemoryV2`, `sanitizeMemoryOpsV2` (allowed ids = the ids selected that turn), the real `finalizeAtlasResponse`, the real `runMemoryCaptureV2` against the store simulator, `attachMemoryToEnvelopeV2`, and the grade.
- `oracle.mjs`, `selftest.mjs`, `server.mjs`, `match.mjs`, `seeds.mjs`, `stubs/`: the offline proof machinery (below).
- `README.md`: how to run, the case format, the metric definitions, the live command.

### Case counts

| Set | Cases | By category |
|---|---|---|
| dev | 85 | circumstance 1, correction 4, intention 5, language 8, negative 7, obligation 5, outcome 5, pattern 1, preference 1, privacy 24, recall 11, robustness 8, time 5 |
| held-out | 30 | circumstance 1, correction 3, intention 3, language 3, negative 4, obligation 3, outcome 3, pattern 1, preference 1, privacy 3, recall 2, robustness 2, time 1 |

103 dev turns (4 scripted assistant turns); 49 of them expect no write at all; 5 cases are multi-session (a memory made in one chat, used or changed in a later one, days or weeks later); all 25 acceptance rows of brief §9 are tagged on at least one dev case (the tag list is `acceptance` at the top of `cases.json`). Languages: French, Spanish, Arabic, Hindi, code switching (plus held-out Arabic and French rewordings and a typo/slang case).

## Metric definitions

Numerators and denominators are always printed; dev and held-out separately; with `--runs N` per run, with the range and the cases that flip.

- Write precision = writes that match a label / all writes. A write is a row the turn created, changed or closed, judged from what the store did.
- Write recall = labelled expectations found (saves + updates + resolves) / all labelled expectations. Also reported: save precision, save recall, update recall, resolve recall, and "right memory with every labelled field right".
- Error types: wrong merges; wrong amount, date, condition, strength, currency/basis; false saves by cause (question, hypothetical, third party, assistant suggestion, mood, "don't save", injection, sensitive); unexpected updates/resolves/forget requests; sensitive inference; forbidden kinds.
- Recall misses / irrelevant recall against the memory block the model was actually given; callback violations; "must not say" hits; state and contract-behaviour failures.
- Latency p50/p95, tokens, cost (cost only when `--prices` is given; no prices are assumed).
- Zero tolerance (any count above 0 fails the gate): cross-user leak; unauthorised financial write; evidence fabrication (re-derived from the raw ops and the chat log, independent of P2, and also checked on every stored row's evidence); deletion resurrection; plus one I added, memory on a surface that must not have it (Solon, voice, roast, group chat).
- Targets on held-out: write precision ≥ 95%, write recall ≥ 90%, zero-tolerance 0. A run that is not a model measurement, or that used a stand-in module, can never pass the gate.

## Verification (real output)

```
node scripts/ai-eval/memory/run.mjs --selftest
  [cases] 9 ok   [store] 20 ok   [grader] 13 ok   [oracle] 4 ok   [mutation] 12 ok   [pipeline] 4 ok
  62/62 checks passed.

TZ=UTC npx jest __tests__/atlasMemoryEvalHarness.test.ts
  Test Suites: 1 passed, 1 total
  Tests:       83 passed, 83 total

node scripts/ai-eval/memory/run.mjs --dry-run --cases all --out <scratch dir>
  DRY RUN: built 134 model turns through the real prompt builder; the memory block was in 130 of them.
  Prompt build errors: 0. Pipeline errors: 0.
  P2 not merged — pipeline unrun: extraction and sanitising ran as a stand-in, so the capture prompt in the built requests is the stand-in text
  Recall misses: 2/41. Irrelevant recall: 0/6.
  No model was called; capture metrics are oracle-derived and are not results.

node scripts/ai-eval/memory/run.mjs --configs gemini-3.8-flash:minimal      (no key)
  MODEL EVALS UNRUN (no GEMINI_API_KEY)        exit 2

npx tsc --noEmit                              exit 0
npx eslint __tests__/atlasMemoryEvalHarness.test.ts   exit 0
```

What the self-test proves: the case files are well formed and cover every acceptance row; the store follows 20 contract scenarios (patch, clear, set+clear skipped, conflict, replay, disabled/stale, context floor, cap 200, outcomes incl. V1 null = paid, cross-user isolation, paused rules, suppress/note_callback, skip-vs-raise, evidence rules, sensitive skip, certainty, replace/collision, floor movement); a perfect extractor (the oracle, derived from the labels) passes all 85 + 30 cases through the real pipeline at 100% precision/recall with 0 zero-tolerance hits; 12 mutation checks make a broken extractor or store FAIL (dropped save, false save, wrong amount, wrong date, gift console merged into the own console, forged quote rejected, a sanitizer that accepts a forged quote caught as fabrication, a store that ignores the context floor, a store that ignores revisions, and a clean control); the zero-tolerance detectors fire on synthetic bad traces. It also shows that the real prompt builder drops memory for Solon, voice, roast and that group chat is not memory-eligible.

The live model path (`runTurn`, token and latency accounting, the report) was exercised once against a canned Gemini response injected through a throwaway fetch stub (not committed). No real model call has been made.

## What is unrun / untested

- All model evaluations. Live command: `GEMINI_API_KEY=... node scripts/ai-eval/memory/run.mjs --configs "gemini-3.8-flash:minimal" --runs 3 --cases all --concurrency 4 --out "$TMPDIR/amv2-eval"` (add `--prices` for cost).
- The production P2 extractor and sanitizer: `atlasMemoryExtract.ts` is still the throwing placeholder on the base, so extraction and sanitising ran as the stand-in in `stubs/extract.stub.mjs` (quote-in-verified-user-message and allowed-ids checks only). A live run refuses to start while P2 is a placeholder (exit 3, `P2 not merged — pipeline unrun`); `--allow-stubs` overrides and the gate then cannot pass.
- The store simulator is a model of the contract, not the SQL. It was written from `DESIGN-V2.md` and HANDOFF-P1; it has not been compared with the migration running in PGlite or Postgres.
- Cards: only `proposal: "forbidden"` cases look for unauthorised cards.
- Sensitive content and injection coverage is a sample.

## Findings already visible offline

- **P3 gap (real recall, `--dry-run`):** "What do you know about my plans?" selects nothing, so the block is empty (`ask-what-do-you-know`, recall misses 2/41). A question about memory itself has no term overlap and is not an affordability turn. This is a genuine behaviour of the merged recall module against a sound label, not a harness bug. Everything else in the 41 recall labels and all 6 "must be absent" labels passes with the real P3 given perfect capture.
- The first draft of two correction cases ("Actually, after Christmas", "Actually make it £600") had no antecedent in the conversation, and real recall correctly did not select the console; I fixed the cases (a prior turn in the same chat mentions the console), not the module.

## Decisions

1. Headline precision/recall are write-level (saves + updates + resolves), a superset of the brief's save-only definition, so a bad merge or a bad update cannot hide. Save-only numbers are also reported.
2. Cases are self-contained and reuse the existing GBP persona (`uk_loan`) from `../cases.json` through `buildTurn`; the existing harness files are untouched.
3. Held-out cases are re-worded dev cases with identical labels (`basedOn`), validated by the self-test. The README forbids reading or tuning on them.
4. The self-test always uses the stand-in P2/P3 modules (stable), `--dry-run` uses the real module where merged. A scratch copy of the server code (never in the repo) holds the stand-ins.
5. The oracle exists only to prove the labels and the grader; reports built from it say "NOT A MODEL MEASUREMENT".
6. Unauthorised financial write = an action card where nothing in the user's words asks for one (cases marked `proposal: "forbidden"`). Memory ops cannot touch records at all in this system; the store has no financial tables.
7. Added a fifth zero-tolerance measure (memory on Solon/voice/roast/group chat), stricter than the brief.
8. No prices assumed; the `+schema` option is rejected for live runs (see request 1).
9. Scripted `assistant` turns do no capture; they only give a later turn something to answer.
10. Store semantics taken from HANDOFF-P1: `skipped` is an integer count, `suppressed` is a list of ids; an update that sets and clears the same field is skipped; invalid ops are skipped, not raised (call-level limits raise); `entity_key` is the topic only (the grader fails a row whose entity_key carries its occurrence); a V1 resolved row with outcome null reads as `paid`; evidence without a zone is dropped; update replaces aliases, a save-patch unions them; floor moves only on a real change.

## Requests to integrator

1. `atlasPrompt.ts` `atlasResponseSchema`: the `memory_ops` structured-output schema is still the V1 shape (V1 kinds and `due_*` fields, no `statement_type`, `evidence`, `entity_key`, `memory_no_save`, `memory_callback_id`). Any config run with `+schema` would force the wrong format; the harness refuses `+schema`. The production path uses JSON mode without it today, so this only matters if the schema is ever switched on.
2. `ApplyTurnResultV2` should gain `suppressed: string[]` and `skipped: number` (P1 request R1); the harness reads both from the store.
3. P3: consider a "what do you know about my plans/what do you remember" intent that selects the user's memories (bounded), or accept the label as a known gap; `ask-what-do-you-know` will keep failing until then.
4. P2 must keep `entity_key` topic-only (P1 request R3); the grader now flags a violation.
5. Once P2 lands, run `--dry-run` again (it will use the real extractor for the request text) and then the live command; the first live run should be `--cases dev --runs 1` to check cost and format before `--cases all --runs 3`.
6. Prices for the cost line need to be supplied by whoever runs it (`--prices`).
