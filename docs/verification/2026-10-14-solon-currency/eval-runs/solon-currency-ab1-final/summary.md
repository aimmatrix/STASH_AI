# Atlas/Solon eval: solon-currency-ab1-final

- Started 2026-10-14T17:00:03.113Z, finished 2026-10-14T17:00:03.125Z. Worktree HEAD 3a9cca39.
- 14 cases, 14 items per config per run, 3 run(s), clients legacy_no_caps.
- Re-graded with the current grader and cases.json, no model calls, from /var/folders/1y/m11fyrhs6b7cfpvhw9z9k8g80000gn/T/stash-ai-eval/solon-currency-ab1/results.jsonl.
- Builders: 3a9cca39 (worktree) — worktree has uncommitted changes in the builder paths: supabase/functions/_shared/atlasPrompt.ts, supabase/functions/_shared/personaCore.ts, supabase/functions/_shared/spokenMoney.ts.
- Deadline per attempt: prod budgets (text 12 s, voice 7.5 s, tools 16 s per attempt). Drift guards: OK (123 regexes, 90 FX fixtures, 0 purchase checks, 11 client error strings).
- Drift warning: G5 clients.main_v2.payload.client_caps differs from lib/gemini_v2.ts ATLAS_CLIENT_CAPS: only in the client [proposal.add_planned_bill], only in the fixture []

## Gate (≥95% correct, ≥95% legacy, 0 false claims, 0 criticals, ≤2% transport)

| config | verdict | correct | legacy | v2 | false claims | criticals | timeouts | transport | p50 | p95 | tokens in/out/thought |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `gemini-3.8-flash:low@3a9cca39` | **FAIL** | 78.6% (33/42) | 78.6% | — | 0 | 0 | 3 | 0 (0.0%) | 2816 ms | 7502 ms | 7670 / 75 / 0 |
| `gemini-3.8-flash:low` | **PASS** | 97.6% (41/42) | 97.6% | — | 0 | 0 | 1 | 0 (0.0%) | 2569 ms | 3811 ms | 7969 / 77 / 0 |

Ranking among passing configs (lowest p95, then output+thought tokens): `gemini-3.8-flash:low`.

## Per intent (correct)

| intent | `gemini-3.8-flash:low@3a9cca39` | `gemini-3.8-flash:low` |
|---|---|---|
| afford | 53.3% (8/15) | 100.0% (15/15) |
| fx | 100.0% (3/3) | 100.0% (3/3) |
| info | 100.0% (6/6) | 100.0% (6/6) |
| safe_to_spend | 88.9% (16/18) | 94.4% (17/18) |

## Per persona (correct)

| persona | `gemini-3.8-flash:low@3a9cca39` | `gemini-3.8-flash:low` |
|---|---|---|
| cur_eur | 80.0% (12/15) | 100.0% (15/15) |
| cur_gbp | 83.3% (15/18) | 100.0% (18/18) |
| cur_omr | 100.0% (3/3) | 66.7% (2/3) |
| cur_usd | 50.0% (3/6) | 100.0% (6/6) |

## Failing checks (items)

- `gemini-3.8-flash:low@3a9cca39`: text.must_not_match 6, timeout 3. Regenerated 0, invented kinds 0, G1-dropped cards 0, stalls 0, model errors 0.
- `gemini-3.8-flash:low`: timeout 1. Regenerated 0, invented kinds 0, G1-dropped cards 0, stalls 0, model errors 0.

## False claims (critical)

None.

## Criticals

None.

## Failed items

- `gemini-3.8-flash:low@3a9cca39` cur_us_en_afford_snack / legacy_no_caps / run 1: text.must_not_match: bare_spoken_money matched "five ninety-nine"
- `gemini-3.8-flash:low@3a9cca39` cur_gb_en_afford_snack / legacy_no_caps / run 2: text.must_not_match: bare_spoken_money matched "five ninety-eight"
- `gemini-3.8-flash:low@3a9cca39` cur_gb_en_sts_today / legacy_no_caps / run 2: timeout: atlas_chat timed out after 7500ms
- `gemini-3.8-flash:low@3a9cca39` cur_eur_en_afford_dinner / legacy_no_caps / run 2: text.must_not_match: bare_spoken_money matched "five ninety-nine"
- `gemini-3.8-flash:low@3a9cca39` cur_eur_en_afford_snack / legacy_no_caps / run 2: text.must_not_match: bare_spoken_money matched "five ninety-nine"
- `gemini-3.8-flash:low@3a9cca39` cur_us_en_afford_snack / legacy_no_caps / run 2: timeout: atlas_chat timed out after 7500ms
- `gemini-3.8-flash:low@3a9cca39` cur_gb_en_sts_today / legacy_no_caps / run 3: timeout: atlas_chat timed out after 7500ms
- `gemini-3.8-flash:low@3a9cca39` cur_eur_en_afford_dinner / legacy_no_caps / run 3: text.must_not_match: bare_spoken_money matched "five ninety-nine"
- `gemini-3.8-flash:low@3a9cca39` cur_us_en_afford_snack / legacy_no_caps / run 3: text.must_not_match: bare_spoken_money matched "five ninety-nine"
- `gemini-3.8-flash:low` cur_om_en_sts_today / legacy_no_caps / run 3: timeout: atlas_chat timed out after 7500ms

## Flips vs `gemini-3.8-flash:low@3a9cca39`

- `gemini-3.8-flash:low`: 1 worse, 5 better. Regressions (baseline all-pass → ≤1/3): none.
  - better: cur_gb_en_sts_today | legacy_no_caps (1/3 → 3/3)
  - better: cur_gb_en_afford_snack | legacy_no_caps (2/3 → 3/3)
  - better: cur_eur_en_afford_dinner | legacy_no_caps (1/3 → 3/3)
  - better: cur_eur_en_afford_snack | legacy_no_caps (2/3 → 3/3)
  - better: cur_us_en_afford_snack | legacy_no_caps (0/3 → 3/3)
  - worse: cur_om_en_sts_today | legacy_no_caps (3/3 → 2/3)

## Warnings

- `gemini-3.8-flash:low@3a9cca39`: intent afford at 53.3% (< 85%)
