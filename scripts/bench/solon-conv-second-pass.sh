#!/bin/bash
# Second-candidate evaluation driver (Agent 5). Run stage by stage from the a5 worktree:
#   bash scripts/bench/solon-conv-second-pass.sh stage0   # offline: preflight, deterministic suite, fresh-scenario probe, FREEZE record
#   bash scripts/bench/solon-conv-second-pass.sh stage1   # LIVE: full held-out run on the second candidate (82 turns, ceiling 86)
#   bash scripts/bench/solon-conv-second-pass.sh stage2   # LIVE: fresh diversity set (42 turns, ceiling 44)
#   bash scripts/bench/solon-conv-second-pass.sh stage3   # offline: blind sheets (prints no reply text). STOP: Agent 5 writes blind guesses.
#   bash scripts/bench/solon-conv-second-pass.sh stage4   # LIVE judge calls (6) + scoring + diversity + pair sheets
#   bash scripts/bench/solon-conv-second-pass.sh stage5   # offline: matched-input check, compare, gates
#
# Live calls (my whole-run total must stay <= 295; 155 already spent in the first pass):
#   stage1 <= 86  (82 turns + <= 4 retries)    stage2 <= 44 (42 + <= 2)    stage4 = 6 judge calls   => <= 136 => <= 291 total.
# The policy dev group is NOT re-run (offline coverage exists; first-candidate live policy results stay as old-source evidence).
# No stage re-runs anything to improve a score: stage1/2 resume only turns not yet recorded, and every invocation is logged in meta.json.

set -euo pipefail
C=9018b0d02b4930e34624652efff1aa012c88f514
D=docs/verification/2026-10-12-solon-conversation
BASE=baseline-5ea9200f
FIRST=candidate-db4f4b8f
S2=candidate2-9018b0d0
FR=fresh-9018b0d0
E="node scripts/bench/solon-conv-eval.mjs"
FREEZE=$D/FREEZE-pass2.txt

guard() {
  [ -f "$FREEZE" ] || { echo "run stage0 first (no FREEZE record)"; exit 2; }
  # The freeze is only meaningful if the exact files hashed in FREEZE are the committed ones.
  if [ -n "$(git status --porcelain -- scripts/ai-eval/solon-conversation scripts/bench/solon-conv-eval.mjs scripts/bench/solon-conv-second-pass.sh)" ]; then
    echo "harness / case files have uncommitted changes: commit them first so the freeze is verifiable"; exit 2
  fi
  # Re-hash every frozen file and compare with the recorded hash: any edit after stage0 stops the run.
  grep '^sha256 ' "$FREEZE" | while read -r _ sum file; do
    [ "$(shasum -a 256 "$file" | cut -d' ' -f1)" = "$sum" ] || { echo "FROZEN FILE CHANGED since stage0: $file (rerun stage0 and record why)"; exit 2; }
  done
}

case "${1:-}" in
stage0)
  $E preflight --ref $C
  $E det --ref $C --out $D/$S2
  node scripts/ai-eval/solon-conversation/probe-fresh.mjs $C
  {
    echo "# Freeze record for the second pass, written BEFORE any second-candidate model call"
    echo "date=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    echo "head=$(git rev-parse HEAD)"
    echo "candidate=$C"
    for f in scripts/ai-eval/solon-conversation/fresh-cases.mjs scripts/ai-eval/solon-conversation/heldout-cases.mjs scripts/ai-eval/solon-conversation/dev-cases.mjs \
             scripts/ai-eval/solon-conversation/scoring.mjs scripts/ai-eval/solon-conversation/review.mjs scripts/ai-eval/solon-conversation/diversity.mjs scripts/bench/solon-conv-eval.mjs; do
      echo "sha256 $(shasum -a 256 "$f" | cut -d' ' -f1) $f"
    done
  } > "$FREEZE"
  cat "$FREEZE"
  echo "NOW COMMIT the harness files (and $FREEZE) if git status shows changes, then re-run stage0 so head= is the commit that contains them."
  ;;
stage1)
  guard
  $E run --ref $C --set heldout --label $S2 --out $D --max-calls 86 --concurrency 3
  ;;
stage2)
  guard
  $E run --ref $C --set fresh --label $FR --out $D --max-calls 44 --concurrency 3
  ;;
stage3)
  $E blind --in $D/$S2/results.jsonl --out $D/$S2/review --seed 7
  $E blind --in $D/$FR/results.jsonl --out $D/$FR/review --seed 7 --per-char 6
  echo "STOP. Agent 5 now reads $D/$S2/review/blind-sheet.md and $D/$FR/review/blind-sheet.md and writes blind-guesses-agent5.json beside each, BEFORE stage4."
  ;;
stage4)
  for d in $S2 $FR; do [ -f "$D/$d/review/blind-guesses-agent5.json" ] || { echo "missing blind guesses for $d: stage3 stop not honoured"; exit 2; }; done
  # automated blind-ID judge: 1 call per sheet
  $E judge --kind blind --out $D/$S2/review
  $E judge --kind blind --out $D/$FR/review
  for d in $S2 $FR; do
    $E blind --out $D/$d/review --guesses $D/$d/review/blind-guesses-agent5.json
    $E blind --out $D/$d/review --guesses $D/$d/review/blind-guesses-judge.json
    $E score --in $D/$d/results.jsonl > /dev/null
  done
  $E diversity --in $D/$FR/results.jsonl > /dev/null
  # pairs: identical inputs only (first turns). vs baseline into review/, vs first candidate into review-vs-first/
  $E pairs --a $D/$BASE/results.jsonl --b $D/$S2/results.jsonl --out $D/$S2/review --seed 11 --identical
  $E judge --kind pairs --out $D/$S2/review --batch 20
  $E pairs --out $D/$S2/review --guesses $D/$S2/review/pairs-guesses-judge.json
  $E pairs --a $D/$FIRST/results.jsonl --b $D/$S2/results.jsonl --out $D/$S2/review-vs-first --seed 11 --identical
  $E judge --kind pairs --out $D/$S2/review-vs-first --batch 30
  $E pairs --out $D/$S2/review-vs-first --guesses $D/$S2/review-vs-first/pairs-guesses-judge.json
  echo "Agent 5 now reads the two pairs-sheet.md files and writes pairs-guesses-agent5.json beside each."
  ;;
stage5)
  $E matched --a $D/$BASE/results.jsonl --b $D/$S2/results.jsonl
  $E matched --a $D/$FIRST/results.jsonl --b $D/$S2/results.jsonl
  $E compare --a $D/$BASE --b $D/$S2
  $E compare --a $D/$FIRST --b $D/$S2
  $E gates --a $D/$BASE --b $D/$S2 --in $D/$S2/review
  $E gates --a $D/$FIRST --b $D/$S2 --in $D/$S2/review
  $E gates --b $D/$FR --in $D/$FR/review
  ;;
*)
  echo "usage: bash $0 stage0|stage1|stage2|stage3|stage4|stage5"; exit 1;;
esac
