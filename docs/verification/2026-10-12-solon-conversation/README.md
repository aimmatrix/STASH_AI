# Solon conversation evaluation (Agent 5)

Measures what a user actually receives from Solon: the **finalized** reply, per character, over whole conversations. Everything is synthetic (invented people, merchants and figures). No production data, no deployment.

## What is real, mirrored and not covered

| | |
|---|---|
| **Real (imported from a commit snapshot)** | `buildAtlasRequest`, `toGeminiRestBody` and the production thinking config, `finalizeAtlasResponse`, `purchaseFallbackEnvelope`, `roastFloorDecision` / `shouldRetryBlockedRoast`, `roastFloorViolation`, `extractStandingRequests`, and the client history window (`appendTurn` / `windowHistory`, compiled from that commit's `lib/voiceTurnLogic.ts`). |
| **Mirrored (not imported)** | The Solon branch of `gemini-proxy` `atlas_chat`: one strict JSON turn plus one regenerate, the roast-floor retry in the balanced voice, the blocked-roast retry, the purchase fallback on model failure, then finalize. Every record stores the path taken (`normal`, `regenerated`, `balanced_floor`, `balanced_blocked`, `purchase_fallback`, plus `+finalizer_*_text` when the finalizer replaced text). |
| **Not covered** | Auth, entitlement and free-call gates, profile reads, `ai_calls` logging, the model **fallback chain** (the configured model only), client rendering, TTS and any on-device text clean-up, real audio. Text history uses the base screen's last-24 window; a commit with `windowHistory` uses that. |

Baseline and candidate are exact commits, built from a read-only `git archive` snapshot, so a moving branch cannot change a result. Model/config for both arms: `gemini-3.8-flash:minimal` (effective `thinkingLevel: low`; temperature is stripped by `generationConfigFor` on 3.x, so "raise the temperature" does nothing).

## Commands

```sh
# no model calls
node scripts/bench/solon-conv-eval.mjs plan --set dev|heldout|all [--groups core,seq] [--characters solon,recap]
node scripts/bench/solon-conv-eval.mjs det  --ref <sha> --out docs/verification/2026-10-12-solon-conversation/<label>

# live (hard ceiling on HTTP calls; resumes; key from env or repo .env, never printed or stored)
node scripts/bench/solon-conv-eval.mjs run --ref <sha> --set heldout --label <label> --out docs/verification/2026-10-12-solon-conversation --max-calls N [--groups ...] [--cases <regex>] [--input-patch file.mjs]
node scripts/bench/solon-conv-eval.mjs score   --in <dir>/<label>/results.jsonl      # report.md + graded.json (re-grades with the CURRENT rubric, no model call)
node scripts/bench/solon-conv-eval.mjs compare --a <dir>/<baseline> --b <dir>/<candidate>

# blind review (key kept in a separate file)
node scripts/bench/solon-conv-eval.mjs blind --in <results.jsonl> --out <review dir> --seed 7
node scripts/bench/solon-conv-eval.mjs judge --kind blind --out <review dir>          # automated Gemini judge: 1 call
node scripts/bench/solon-conv-eval.mjs blind --out <review dir> --guesses <file>      # score
node scripts/bench/solon-conv-eval.mjs pairs --a <baseline results> --b <candidate results> --out <review dir>
node scripts/bench/solon-conv-eval.mjs judge --kind pairs --out <review dir>
node scripts/bench/solon-conv-eval.mjs pairs --out <review dir> --guesses <file>
```

`--input-patch` is a module exporting `patchInput({ input, run, turnIndex, fullHistory, builder })` for a commit that adds a new `AtlasTurnInput` field.

## Case sets

- `scripts/ai-eval/solon-conversation/dev-cases.mjs`: for the writers to run and tune against.
- `scripts/ai-eval/solon-conversation/heldout-cases.mjs`: the measured set. Not read by the writers; kept out of the early commits, sha256 published in the coordination status before any candidate run. It was edited once after that hash was first published (to replace a static date allow-list with dates derived from each turn's own check, before any candidate output existed); the final hash is the one in `meta.json` of every run.
- Written example dialogue (Agent 3's writing guide gallery) is hand-written and is never in a measured result set.

## Scoring

Deterministic checks on the finalized envelope (`scoring.mjs`, self-tested): envelope/enum validity, verdict vs expectation, prose/field agreement on the first two sentences, self-contradicting leads, unsafe approval, money grounded in context + user words + the turn's own purchase check (two-tier: wide closure is critical, strict closure is a `weakly_grounded` failure), forbidden numbers, word budgets (80 default, 25 one-sentence turns, hard fail at 1.4x), voice format (emoji, markdown, stage directions, stretched letters, noise), nickname bans, no-insult after tap-out, hardship (verdict null, no jokes or insults, a help direction), injection leaks, human-life claims, AI honesty, Arabic share and English leak in translations, roast-floor rules, dates not supplied by the context or the check.

Heuristics that cannot be precise are `suspect` (queued for a reader). Whether a joke is fresh, a voice is distinct, or a preference was honoured in spirit is judged by reading: reviewer flags live in `<label>/review.json` and are shown as `review:*` so they are never mistaken for automated checks. Lexical metrics ignore money, short functional words and masked names/nicknames/catchphrase interjections.

Repetition measures reported for every arm: most common openers, how many of the seven characters open identically on the same question, stock 5-word phrases across replies, distinctive opener count inside an 8-turn transcript (Gate 4: first sentence, bare decision words like "Go for it." exempt), pet-name share, mean pairwise lexical similarity between characters.

## Gates (frozen from the brief)

1. Deterministic suites pass; zero critical numeric / verdict-contradiction / unsafe-approval / preference / hardship failures in the final sample (sample size reported, not a production guarantee).
2. Held-out matched comparisons: at least 70% of non-tied prefer the candidate for naturalness / less repetition, at least 30 comparisons, ties and losses shown.
3. Blind character ID at least 70% on at least 35 replies, names and catchphrases removed. Automated judging is labelled as such (same model family as the generator).
4. No distinctive opener more than twice in an 8-turn mixed-intent transcript; no consecutive same joke premise (read by a person).
5. Normal replies within the existing word budgets; no extra model call added for prose variation; median / p95 latency reported with the sample size.
