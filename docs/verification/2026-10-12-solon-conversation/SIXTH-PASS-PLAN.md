# Sixth source verification, before live calls (single-session finish, 13 Oct 2026)

Operator: one Claude Code session (Opus 5.5) acting alone. No workers, no Codex monitor, no competing live script (no process had a cwd in any solon-conv worktree at start).

## Why there is a new run
Round five (source 1d3dffdb, `identity-1d3dffdb-heldout/`) failed Gate 2 (16/16/3, 50%) and Gate 3 (18/35, Recap 0/5). Reading its 82 delivered replies showed one shared frame in every voice: a verdict followed by "£X safe to spend today, so £Y leaves £Z". The £30 conditional also came out as "You can X only if you keep spending low until payday" for all seven characters. There were three causes in the assembled prompt:
1. A shared style rule required every decision to be explained "with the one or two numbers".
2. The Solon purchase-check header said "state the verdict and at most two of these numbers".
3. The same-sentence conditional rule was restated four times: HOW TO ANSWER, the playbook, the verdict field and the block hint.

Source `95cd8ca60adbe4b53966c885b6015e12c2518732` changes those causes. The conditional substance is unchanged: there must be no stand-alone yes before the condition. Every selected character now gets a short structural delivery reminder. Financial engine, decision mapping, consent, roast, schema and Atlas are unchanged. The offline deterministic suite (`sixth-95cd8ca6-det/`) is identical to round five apart from the prompt-text audit.

## What runs (identical to round five except the source)
- `run --ref 95cd8ca6… --set heldout --label sixth-95cd8ca6-heldout --concurrency 3`: 82 turns, config `gemini-3.8-flash:minimal` (effective thinking low), same history window 24.
- Masked identification: `blind --seed 7 --per-char 5` (35 items), then one Gemini judge call.
- Naturalness: `pairs --a baseline-5ea9200f --b sixth --seed 11 --identical --max 40`, then one Gemini judge call with `--batch 40`.
- Offline: score, compare, matched, gates, audit-flags.

The inputs are known regression cases, not unseen held-out generalisation. The judges are automated Gemini (same family), not human. No device, TTS, auth, entitlement or provider-fallback coverage. Gates and thresholds are unchanged. Previous replies are not resampled, and failures will be kept.

## Budget (recorded before the first call)
Ledger at start: a5 596 + a1 1 = 597, which is the whole-team ceiling of 600 less 3.
This session's bounded increment is at most 100 HTTP calls (generation, retries and judges), giving a new whole ceiling of 697. Generation runs with `--prior-calls 597 --max-calls 695`, which reserves 2 judge attempts. Judge attempts are capped at 1 each when the remaining allowance is under 3. No second run of this source.
