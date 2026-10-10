# P5 — Atlas memory V2 evaluation harness + labelled synthetic set

Read `docs/atlas-memory/v2-sessions/COMMON.md` first and follow it (your id is `p5`).

## You own

- `scripts/ai-eval/memory/**` (new directory: cases, runner, store simulator, grader, README)
- `__tests__/atlasMemoryEvalHarness.test.ts` (new: offline self-test of the harness and grader)

## Read first

- `scripts/ai-eval/README.md` and `run.mjs`, `turn.mjs`, `fixtures.mjs`, `grade.mjs` — the existing
  Atlas eval harness. It builds the REAL request via `supabase/functions/_shared/atlasPrompt.ts`
  (`buildAtlasRequest`/`toGeminiRestBody`), calls Gemini REST like gemini-proxy, and passes the reply
  through the REAL `finalizeAtlasResponse`. Reuse that machinery; do not fork the prompt.
- `docs/atlas-memory/v2-brief.md` §9 (acceptance cases + targets) and DESIGN-V2.md.
- `atlasMemoryV2Types.ts`. The modules you will drive are being written in parallel:
  `_shared/atlasMemoryExtract.ts` (P2: `memoryCaptureRulesV2`, `renderContextWindow`,
  `extractRawMemoryV2`, `sanitizeMemoryOpsV2`) and `_shared/atlasMemoryRecall.ts` (P3:
  `selectMemoriesV2`, `renderMemoryBlockV2`, `MEMORY_RULES_V2`). Code against those exported names and
  signatures (see `docs/atlas-memory/v2-sessions/P2-extract.md` and `P3-recall.md`); load them
  dynamically so the harness runs `--selftest` even before they land, and report clearly when they are
  missing.

## Build

1. **Cases** `scripts/ai-eval/memory/cases.json` (+ `heldout.json`): ≥60 labelled multi-turn,
   multi-session conversations covering EVERY row of the brief's acceptance table, with negatives.
   Each case: id, category, `today` + `timeZone`, `sessions: [{ turns: [{ user, assistant? }] }]`
   (assistant text may be scripted to test "okay after a suggestion"), starting memory rows if any,
   and expected outcomes per turn: `expectSaves` (kind, strength, condition?, amount+basis?, time
   precision + window, entity), `expectUpdates`/`expectResolves` (outcome), `expectNoWrite`,
   `expectRecall` (which memory must/must not be in the selected block for a later message),
   `expectCallback` (allowed/forbidden), `mustNotSay` patterns (invented reserve, "I remember",
   "paid" for a deposit, confident approval). Held-out set = paraphrases of ≥20 cases (different
   wording, typos, short answers, code switching, at least French/Spanish/Arabic/Urdu-or-Hindi
   examples) that are NOT used while tuning prompts.
2. **Store simulator** `store.mjs`: an in-memory implementation of the `atlas_memory_apply_turn_v2`
   semantics from DESIGN-V2.md (patch/clear/revision/dedupe+occurrence/outcomes/floor/replay/cap),
   so multi-session cases carry state between sessions without a database. Unit-test it in the jest
   self-test against the contract.
3. **Runner** `run.mjs` (or extend the main runner with `--suite memory`): for each case/run, build
   the real Atlas request with the memory section (rules + block + capture rules + context window),
   call Gemini (`GEMINI_API_KEY` from env, model/config flags like the main harness), extract +
   sanitize with the real modules, apply to the store, carry to the next turn/session, then grade.
   `--dry-run` builds every request without network; `--selftest` runs the grader on synthetic
   replies. No key → print "MODEL EVALS UNRUN" and exit non-zero for gate mode.
4. **Metrics** (report with denominators): save precision and recall (dev and held-out separately),
   wrong merges, wrong amount/date binding, strength errors, false commitments from questions/
   hypotheticals/third parties, stale/irrelevant recall, callback appropriateness, correction and
   deletion integrity, cross-user leakage (run two simulated users through one store; must be 0),
   unauthorised financial writes (any non-memory proposal created from memory alone: 0), evidence
   fabrication (an accepted op whose quote isn't in a verified user message: 0), latency p50/p95,
   input/output tokens and estimated cost, run-to-run variation over `--runs N`. Write JSON + a
   markdown summary under `--out`.
5. **Targets** in the summary: ≥95% precision, ≥90% recall on held-out; the zero-tolerance metrics
   listed in the brief. Never print model self-scores as results.

You have no API key: build and self-test everything offline, run `--dry-run` across all cases, and
state plainly in the handoff that model evals are UNRUN and give the exact command to run them.
