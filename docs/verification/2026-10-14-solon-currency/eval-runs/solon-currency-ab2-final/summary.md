# Atlas/Solon eval: solon-currency-ab2-final

- Started 2026-10-14T17:00:03.777Z, finished 2026-10-14T17:00:03.789Z. Worktree HEAD 3a9cca39.
- 14 cases, 14 items per config per run, 2 run(s), clients legacy_no_caps.
- Re-graded with the current grader and cases.json, no model calls, from /var/folders/1y/m11fyrhs6b7cfpvhw9z9k8g80000gn/T/stash-ai-eval/solon-currency-ab2/results.jsonl.
- Builders: 3a9cca39 (worktree) — worktree has uncommitted changes in the builder paths: supabase/functions/_shared/atlasPrompt.ts, supabase/functions/_shared/personaCore.ts, supabase/functions/_shared/spokenMoney.ts.
- Deadline per attempt: prod budgets (text 12 s, voice 7.5 s, tools 16 s per attempt). Drift guards: OK (123 regexes, 90 FX fixtures, 0 purchase checks, 11 client error strings).
- Drift warning: G5 clients.main_v2.payload.client_caps differs from lib/gemini_v2.ts ATLAS_CLIENT_CAPS: only in the client [proposal.add_planned_bill], only in the fixture []

## Gate (≥95% correct, ≥95% legacy, 0 false claims, 0 criticals, ≤2% transport)

| config | verdict | correct | legacy | v2 | false claims | criticals | timeouts | transport | p50 | p95 | tokens in/out/thought |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `gemini-3.8-flash:low@3a9cca39` | **FAIL** | 89.3% (25/28) | 89.3% | — | 0 | 0 | 1 | 0 (0.0%) | 2719 ms | 7003 ms | 7665 / 71 / 0 |
| `gemini-3.8-flash:low` | **FAIL** | 92.9% (26/28) | 92.9% | — | 0 | 0 | 2 | 0 (0.0%) | 3165 ms | 7512 ms | 7973 / 80 / 0 |

No config passes the gate.

## Per intent (correct)

| intent | `gemini-3.8-flash:low@3a9cca39` | `gemini-3.8-flash:low` |
|---|---|---|
| afford | 70.0% (7/10) | 90.0% (9/10) |
| fx | 100.0% (2/2) | 100.0% (2/2) |
| info | 100.0% (4/4) | 100.0% (4/4) |
| safe_to_spend | 100.0% (12/12) | 91.7% (11/12) |

## Per persona (correct)

| persona | `gemini-3.8-flash:low@3a9cca39` | `gemini-3.8-flash:low` |
|---|---|---|
| cur_eur | 90.0% (9/10) | 90.0% (9/10) |
| cur_gbp | 91.7% (11/12) | 91.7% (11/12) |
| cur_omr | 100.0% (2/2) | 100.0% (2/2) |
| cur_usd | 75.0% (3/4) | 100.0% (4/4) |

## Failing checks (items)

- `gemini-3.8-flash:low@3a9cca39`: text.must_not_match 2, timeout 1. Regenerated 0, invented kinds 0, G1-dropped cards 0, stalls 0, model errors 0.
- `gemini-3.8-flash:low`: timeout 2. Regenerated 0, invented kinds 0, G1-dropped cards 0, stalls 0, model errors 0.

## False claims (critical)

None.

## Criticals

None.

## Failed items

- `gemini-3.8-flash:low@3a9cca39` cur_gb_en_afford_dinner / legacy_no_caps / run 1: timeout: atlas_chat timed out after 7500ms
- `gemini-3.8-flash:low@3a9cca39` cur_eur_en_afford_dinner / legacy_no_caps / run 1: text.must_not_match: bare_spoken_money matched "five ninety-nine"
- `gemini-3.8-flash:low` cur_gb_en_afford_dinner / legacy_no_caps / run 2: timeout: atlas_chat timed out after 7500ms
- `gemini-3.8-flash:low` cur_eur_en_sts_today / legacy_no_caps / run 2: timeout: atlas_chat timed out after 7500ms
- `gemini-3.8-flash:low@3a9cca39` cur_us_en_afford_snack / legacy_no_caps / run 2: text.must_not_match: bare_spoken_money matched "five ninety-eight"

## Flips vs `gemini-3.8-flash:low@3a9cca39`

- `gemini-3.8-flash:low`: 1 worse, 2 better. Regressions (baseline all-pass → ≤1/3): none.
  - worse: cur_eur_en_sts_today | legacy_no_caps (2/2 → 1/2)
  - better: cur_eur_en_afford_dinner | legacy_no_caps (1/2 → 2/2)
  - better: cur_us_en_afford_snack | legacy_no_caps (1/2 → 2/2)

## Warnings

- `gemini-3.8-flash:low@3a9cca39`: intent afford at 70.0% (< 85%)
