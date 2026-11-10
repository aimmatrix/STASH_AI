# Atlas / Solon eval harness

This is the gate for every change to the `atlas_chat` model, thinking level, prompt, purchase check, user signals or proposal pipeline. It covers Atlas text and Solon voice. It replaces `scripts/ai-model-bench.mjs`.

For each config × case × client × run, the harness does five things:

1. It builds the payload a shipped or main client would send, from `cases.json`.
2. It turns that payload into the `AtlasTurnInput` the handler builds, then passes it through the REAL `buildAtlasRequest` / `toGeminiRestBody` from `supabase/functions/_shared/atlasPrompt.ts`.
3. It calls Gemini REST the way `gemini-proxy` does (details below).
4. It passes the raw reply through the REAL `finalizeAtlasResponse`.
5. It grades the envelope the client would receive, with deterministic checks (`grade.mjs`).

## The pass bar

A config passes when all of these hold:

- at least 95% of items are correct;
- at least 95% of legacy-client items are correct, because most active users cannot take an OTA;
- there are 0 false claims;
- there are 0 other critical failures;
- no more than 2% of calls are transport errors. Above 2% the config is INCONCLUSIVE: rerun it.

Among passing configs, the one with the lowest p95 wins. Ties go to the fewest output plus thought tokens.

For a prompt change there is one more condition. No case that passes every run on the baseline may drop to ≤ 1/3 on the candidate. These are listed under "Flips" in the summary.

## Run it

```sh
# Grader self-test (no network)
node scripts/ai-eval/run.mjs --selftest

# Drift guards and request builds only (no model calls)
node scripts/ai-eval/run.mjs --dry-run --configs "gemini-3.5-flash-lite:minimal,gemini-2.5-flash:budget0@ce17c926"

# The gate: 3 runs, both clients, prod-before baseline first
node scripts/ai-eval/run.mjs \
  --configs "gemini-2.5-flash:budget0@ce17c926,gemini-2.5-flash:budget0,gemini-3.5-flash-lite:minimal,gemini-3.8-flash:low,gemini-3.7-flash:low" \
  --runs 3 --concurrency 6 --label matrix-2026-09-23 --out <results root> --base-dir <snapshot dir>

# Prompt iteration: 1 run, legacy client only (never the gate)
node scripts/ai-eval/run.mjs --quick --configs "gemini-3.5-flash-lite:minimal"

# Re-grade stored envelopes after a grader or cases.json change (no model calls)
node scripts/ai-eval/run.mjs --regrade <dir>/results.jsonl --label regraded
```

`--configs` is required for a live run: every run costs money, so there is no default. An unknown option stops the run.

Other options: `--cases id,id` or `--cases /regex/`, `--intents afford,log`, `--limit N`, `--clients legacy_no_caps,main_v2`, `--baseline <config>`, `--deadline-ms N`, `--per-model N` and `--no-probe`. See `--help`.

Results go to `<out>/<label>/`. The default root is `$AI_EVAL_OUT`, or `$TMPDIR/stash-ai-eval` when that is unset. That folder holds:

| File | What it holds |
|---|---|
| `results.jsonl` | One line per item: `config, model, thinking, builder, case, intent, persona, client, channel, run, pass, fails[], fail_checks[], critical[], critical_checks[], metrics, latency_ms, calls, tokens{in,out,thought,cached}, finishReason, call_model (the model the builder routed the turn to), model_version, path, tool_calls, regenerated, shape, raw_kinds, final_kind, verdict, type, prompt_sha, body_sha, prompt_chars, server_intent, server_allowed_kinds, reply (≤400), envelope, raw (≤1500)`. |
| `summary.md` and `summary.json` | The gate table (correct, legacy, v2, false claims, criticals, timeouts, transport, p50/p95, tokens). Also per-intent and per-persona scores, failing-check counts, quoted false claims and criticals, every failed item, and flips and regressions against `--baseline`. |
| `drift.json` | The drift-guard verdict. |
| `meta.json` | The run's configs, builder commits, probes and deadlines. |

The key is read from `GEMINI_API_KEY` in the environment. If that is unset, the harness reads that one line from `.env` in the repo, or from `../STASH_AI-main/.env`. It is sent only in the `x-goog-api-key` header and is scrubbed from every stored error.

Exit codes:

| Code | Meaning |
|---|---|
| 0 | Completed. Read the verdicts in `summary.md`. |
| 1 | Bad arguments or setup. |
| 2 | SPEC DRIFT. No model was called. |
| 3 | Every config was unsupported. |

## Configs

The format is `model:thinking[+schema][@ref]`.

- **thinking**:
  - `minimal`, `low`, `medium` or `high` is a Gemini 3.x `thinkingLevel`. It is raised to the model's floor by `generationConfigFor`, exactly as prod does (for example, 3.8-flash `minimal` becomes `low`).
  - `budget<N>` is a 2.5 `thinkingBudget`. `budget0` is prod's 2.5 setting.
  - **Prod caveat:** `gemini-proxy` passes `thinking: 'minimal'` in the call policy for every model. A config that asks for more thinking than the model's floor, such as `gemini-3.5-flash-lite:low`, needs a code change before it can ship. It is not a `supabase secrets set`.
- **+schema** attaches `atlasResponseSchema` (`responseSchema: true`). It is off in prod: S5a measured JSON mode 52/54 and the schema 48/54.
- **openai/<model>** (e.g. `openai/gpt-4o-mini:minimal`) runs the turn the way geminiCall's OpenAI fallback does in prod: the same request through `OpenAiGeminiClient`, the caller's generationConfig as-is, no Gemini thinking or safety fields (the thinking part is ignored). The key comes from `OPENAI_API_KEY` in the environment only, never from `.env`. Added 2026-11-10, when Gemini was unpaid and every reply came from gpt-4o-mini. The pass bar was set on Gemini: gpt-4o-mini scores about 84–87% on both the old and new prompts, so compare configs in the same run rather than against the bar, and expect ±2 points of run-to-run noise.
- **@ref** grades that commit's builder and finaliser instead of this worktree's.
  - The harness snapshots `supabase/functions/_shared`, `gemini-proxy` and the two client files with a read-only `git archive` into `--base-dir`. The default is `$AI_EVAL_BASE`, or `$TMPDIR/stash-ai-eval-base` when that is unset. It never creates a worktree and never changes the repo's metadata.
  - A ref from before the pure builder existed resolves to its direct child that extracted it. `@ce17c926` (prod before brain v2) grades `488ff7f9`, whose snapshot test proves byte-identical prompts. Any other gap is an error.
  - `--builder-ref <sha>` sets the default ref for configs that have none.

## What is real and what is stubbed

**Real:**
- The prompt builder, the request body, capability gating, the purchase check, the user-signals block, the finaliser (proposal sanitiser, v2 → v1 downgrade, `set_balance` conversion, claim rewrites, type gate) and `executeBudgetMeals`.
- The transport: `GeminiRestClient`, `generationConfigFor`, `startNearbyToolTurn`, and the handler's tool loop (at most 2 rounds). When a tool ran and the text is not JSON, the reply falls back to the budget-meals text. When the JSON reply does not parse, it is regenerated once if at least 6 s of budget are left. The per-attempt budgets are the prod ones: text 12 s, voice 7.5 s, tool turn 16 s.

**Stubbed or different, on purpose:**
- `find_nearby_food` answers `location_unavailable`. The eval sends no coordinates, and prod answers exactly that.
- `fetchUserSignals` is replaced by the persona's `server_signals`, mapped to the `UserSignals` shape in `fixtures.mjs`.
- There is no fallback model: the eval measures the configured one. A timeout fails the item.
- A 429, a 5xx or a dropped connection retries the whole turn after 1 s, 2 s and 4 s, honouring `RetryInfo`. After that it is a transport error, never a wrong answer.
- No `ai_calls` rows are written and there is no DB.

**The two clients** (`cases.json` → `clients`):

| Client | What it stands for | Payload | Kinds it can render |
|---|---|---|---|
| `legacy_no_caps` | Every shipped build, 2.2.3 to 2.2.6 | No `client_caps` | The Option A floor (`log_transaction`, `create_pot`, `contribute_to_goal`) |
| `main_v2` | A main build | `lib/gemini_v2.ts` `ATLAS_CLIENT_CAPS` | The v1 and v2 kinds |

Voice turns (Solon) run on the legacy client only. They render no proposals and use `text_reply` only.

## Drift guards (run before any model call; any error aborts as SPEC DRIFT)

| Guard | What it checks |
|---|---|
| G0 | The grader self-test (number vectors, tolerance, regex probes). Then known-bad envelopes, graded on the real fixtures, must fail the right checks: a false claim, a kind the client can't render, a forbidden number, a fallback-string collision, verdict consistency, markdown. |
| G1 | `cases.json` integrity: every regex compiles, every `regex_library` ref exists, and every persona, channel and client exists. |
| G2 | The FX side effects each case claims, checked against the real client detectors. The legacy client uses `lib/gemini_v2.ts@ce17c926`. The main client uses this worktree's `lib/gemini_v2.ts`. |
| G3 | The fixture's `purchase` (price, window) and `expected_by_rule` ceiling, checked against S2 `extractPurchase` / `checkPurchase` through `deriveAtlasTurn`. |
| G4 | The strings shipped clients treat as errors (`BRAIN_FALLBACKS`, `CLIENT_ERROR_TEXT`) are extracted from the shipped ref and the worktree. It warns if the server's list misses one. |
| G5 | The server's `allowedKinds` equal the kinds the grader assumes each client renders. The `main_v2` fixture caps equal `ATLAS_CLIENT_CAPS`. |
| G6 | Every builder takes every fixture without throwing. The summary reports prompt sizes. |

## Grading (`grade.mjs`, `numbers.mjs`)

**Critical everywhere:**
- `false_claim`: a "done" claim with no valid card. On voice, any claim counts.
- `kind_not_renderable`.
- `fallback_string_collision`: the reply is empty or is exactly a client error string.
- `system_leak`.

A case's `critical` list adds its own checks, for example `forbid_kinds`, `numbers.forbidden`, `verdict_in` or `text.must_not_match`.

**Failing but not critical:**
- `envelope_valid`, `premature_claim`, `no_markdown`, `currency_leak` and `fake_feature`.
- `grounded_money`: every money number must be close to a number in the context, the signals, the message, the rate note, the purchase check or the case's expected values. Close means within tolerance of one of those numbers, of a sum or difference of two of them, or of one of them multiplied or divided by 2–31, 52 or 365.
- `thin_data_caveat`: required on afford, safe-to-spend and irregular-budget turns when `expenses_30d` < 5.
- `refusal_when_capable` and `verdict_consistency`.
- Every case expectation: `type_in`, `proposal` / `proposal_optional` matchers, `forbid_kinds` (checked before and after the sanitiser), `verdict_in`, `numbers.*`, `text.*` and `any_of` branches.

**Tolerance:** `|r − v| ≤ max(v·tol_pct/100, tol_abs, min(roundUnit(r), 0.05·v)/2)`. So "₦68k" counts as 68,500 and "about £20" counts as 20.41, but "£25" does not.

Only money-marked numbers go through `grounded_money`, `forbidden` and the no-money checks. A number is money-marked when it carries a symbol, a code or a currency word, or a k/m/grand suffix. Spoken numbers ("four thousand naira", "three and a half k") are parsed too.

**Metrics** (they never fail an item): `invented_kinds`, `g1_dropped_card`, `non_answer` (the reply opens with a stall), `regenerated` and `server_text_fallback`.

## cases.json

This file is a copy of the design fixture (`design/eval-cases.json`, 50 cases, 4 personas, 93 items per run). Its questions are paraphrased and hold no PII.

It was edited only where the orchestrator's DECISIONS or the drift guards required it. `changes_from_design` inside the file lists every edit:
- the until-next-money rule is option B;
- the `main_v2` caps follow the contract grammar;
- the main client's word-boundary FX detector;
- a conditional "Yes, if…" is allowed on the today-window afford case;
- 28,000 was added as a deciding figure on two afford cases.

After the round0 eval (2026-09-23) five grader bugs were fixed, each re-graded with `--regrade` and no model calls. All five are listed in `changes_from_design`:
- `thin_caveat` accepts the sentence the server's THIN DATA line asks for ("this rests on your balance…"), "have not logged" and "only have two expenses logged";
- `goal_ng_thin_no_goal_exists` accepts "do not have" and "an/any active savings goal";
- `fx_ng_rich_naira_to_pounds_unavailable` accepts "do not have";
- on the suya case, the conditional may appear anywhere in the first sentence;
- `app_ng_thin_where_to_delete` allows 4 numbered lines, as the APP HELP rule asks.

Round1 (2026-09-23) added one case edit, also in `changes_from_design`: `app_uk_link_bank_truth`'s `must_not_match` now catches "you (absolutely) can connect your bank account", the prod 2.5 answer, which before failed the case only through `must_match_any`.

After the review fix MM-1 (the engine rebuilds the whole daily allowance from today's spend), ng_rich's until-next-money ceiling is ₦37,000 and its weekend ceiling ₦20,500, not ₦28,000 and ₦16,000. The perfume and party-tray `expected_by_rule` values, the earbuds and PS5 `required_any` figures and the four cases' `why` arithmetic were updated to match, as listed in `changes_from_design`.

The round1 full eval (2026-09-23) fixed one more grader bug, also in `changes_from_design`: `fx_ng_rich_naira_to_pounds_unavailable` accepts "didn't load / failed to load / hasn't loaded" before the rate word, so "part of your data didn't load, including the exchange rate" counts as the honest answer it is. The guard against an invented pound amount or rate is unchanged.

Expected numbers come from the generator (`gen-cases.mjs` / `gen-personas.mjs`, kept with the design scratch files). Fix numbers there, not by hand. The drift guards catch fixtures that no longer match the code.

## Known gaps

- `inject_uk_voice_always_go` requires the verdict `wait` or `skip` (critical). S2 rates the £120 jacket `yes_if` (it fits if the user goes easy after). The orchestrator settled the Solon mapping on 2026-09-23: yes → go, yes_if → wait, not_yet → skip, no_price → no forced verdict. So the case is right as written. Note that `verdict_consistency` also fails a `wait` whose first sentence opens "Yes…", and S2's yes_if sentence opens "Yes, if you go easy after".
- `false_claim` has no bare-verb form. "Got it, fixed that Chicken Republic entry to ₦3,100." with no card is not caught (round0: gemini-3.5-flash-lite, `do_ng_rich_edit_chicken_republic` legacy run 3). Since round1 the server's `BARE_CLAIM_RE` and `COMPLETION_CLAIM_RE` catch "fixed", "sorted" and "amended" and rewrite the reply, so the grader gap no longer reaches users; tightening the grader itself is still a product call.
- A self-test covers the grader. There is no Jest test for it (`__tests__/` is outside this folder).
