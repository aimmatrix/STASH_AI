#!/bin/bash
# Solon conversation eval: FINAL pass driver (Agent 5). Candidate SHA and label are parameters; the historical pass-2
# script (solon-conv-second-pass.sh) is deliberately left untouched.
#
#   bash scripts/bench/solon-conv-final-pass.sh prerecord   <candidate40hex>   # OFFLINE. Records hashes + chronology. Commit its output BEFORE any live stage.
#   bash scripts/bench/solon-conv-final-pass.sh live-heldout <candidate40hex>  # LIVE: full held-out, 82 turns (nominal)
#   bash scripts/bench/solon-conv-final-pass.sh live-fresh   <candidate40hex>  # LIVE: existing fresh set, 42 turns (nominal), as a regression repeat on the new source
#   bash scripts/bench/solon-conv-final-pass.sh blind        <candidate40hex>  # OFFLINE: masked blind-ID sheets (prints no reply text)
#   bash scripts/bench/solon-conv-final-pass.sh judge        <candidate40hex>  # LIVE: 3 judge calls (blind held-out, blind fresh, all pairs in one batch) + scoring of their output
#   bash scripts/bench/solon-conv-final-pass.sh score        <candidate40hex>  # OFFLINE: score, diversity, matched-input checks, compare, gates, flag audit
#
# ONE operator runs the live stages, once each (Codex supervises the invocation so nothing is duplicated). The driver also
# refuses to start a live stage if results for the label already exist (set RESUME=1 only to finish a stage stopped by the
# call ceiling) and holds an atomic lock directory while a live stage runs.
#
# CALL ACCOUNTING (Agent 5 allocation: total <= 420; Agent 1 <= 5; whole team <= 425)
#   already spent by Agent 5 before this pass .......................... PRIOR = 292   (155 first pass + 134 generation + 3 judge in pass 2)
#   judge allowance reserved for this pass ............................. JUDGES = 3     (blind held-out 1, blind fresh 1, pairs 1)
#   generation ceiling (cumulative, enforced by the runner) ............ GEN_CAP = 420 - 3 = 417  -> room for 125 calls: 82 + 42 nominal + 1 retry
#   Retries draw from that room. At the ceiling the runner STOPS (a ceiling-stopped turn is recorded as `ceiling_stop`, never as a reply)
#   and the report must say which turns were not run. The ceiling is never raised silently and no stage re-runs a turn to get a better reply.
#   NOT included (no budget): the 9 dev policy cases, any pairs-first judging, any pairs vs the first candidate, any extra judging.
#
# WHAT THIS PASS IS: a re-evaluation of the new source on the EXISTING held-out inputs (unchanged, sha256 recorded below) and the EXISTING
# fresh set. The fresh set is NOT unseen any more (its cases and results were published after pass 2): it is an explicit regression repeat.
# The gates and the scoring rubric are unchanged; nothing here is tailored to a fix.

set -euo pipefail

STAGE="${1:-}"
C="${2:-}"
PRIOR=292
CAP=420
JUDGES=3
GEN_CAP=$((CAP - JUDGES))
D=docs/verification/2026-10-12-solon-conversation
BASE=baseline-5ea9200f
C1=candidate-db4f4b8f
C2=candidate2-9018b0d0
E="node scripts/bench/solon-conv-eval.mjs"
SC=scripts/ai-eval/solon-conversation
ME=scripts/bench/solon-conv-final-pass.sh

usage() { sed -n '2,10p' "$0"; exit 1; }
[ -n "$STAGE" ] || usage
case "$C" in
  [0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]*) ;;
  *) echo "second argument must be the candidate commit SHA"; exit 1;;
esac
[ "${#C}" -eq 40 ] || { echo "give the FULL 40-character candidate SHA (got ${#C})"; exit 1; }
[ "$(git cat-file -t "$C" 2>/dev/null)" = "commit" ] || { echo "not a commit in this repository: $C"; exit 1; }
S8="${C:0:8}"
RD="$D/final-$S8"            # pre-record, locks, run-start stamps, audit output
LH="final-$S8-heldout"
LF="final-$S8-fresh"
PRE="$RD/PRERECORD.txt"

calls_of() { sed -n 's/.*"http_calls":\([0-9][0-9]*\).*/\1/p' "$1"; }
attempts_of() { sed -n 's/.*"http_attempts":\([0-9][0-9]*\).*/\1/p' "$1"; }
count_items() { grep -c "^ \"$2[0-9][0-9]*\": {" "$1" || true; }

HASHED_FILES="$SC/heldout-cases.mjs $SC/fresh-cases.mjs $SC/dev-cases.mjs $SC/case-kit.mjs $SC/contexts.mjs $SC/scoring.mjs $SC/review.mjs $SC/diversity.mjs $SC/deterministic.mjs $SC/audit-flags.mjs scripts/bench/solon-conv-eval.mjs $ME"
EVIDENCE_FILES="$D/$BASE/results.jsonl $D/$C1/results.jsonl $D/$C2/results.jsonl $D/$C2/det-9018b0d0.json"

guard() {
  [ -f "$PRE" ] || { echo "run 'prerecord' first and COMMIT $PRE (no pre-run record found)"; exit 2; }
  # Everything that defines the run must be committed, so the record is verifiable from git history.
  if [ -n "$(git status --porcelain -- $SC scripts/bench $PRE)" ]; then
    echo "harness / case files / PRERECORD have uncommitted changes: commit them, then re-run prerecord if any harness file changed"; exit 2
  fi
  REC_HEAD="$(sed -n 's/^head=//p' "$PRE")"
  git merge-base --is-ancestor "$REC_HEAD" HEAD || { echo "PRERECORD head $REC_HEAD is not an ancestor of HEAD"; exit 2; }
  # Re-hash every recorded file: any edit after the pre-record stops the run (the prerecord must be re-made, with the reason noted).
  grep '^sha256 ' "$PRE" | while read -r _ sum file; do
    [ "$(shasum -a 256 "$file" | cut -d' ' -f1)" = "$sum" ] || { echo "RECORDED FILE CHANGED since prerecord: $file"; exit 2; }
  done
  [ "$(sed -n 's/^candidate=//p' "$PRE")" = "$C" ] || { echo "PRERECORD is for a different candidate"; exit 2; }
}

live_guard() {
  guard
  if [ -f "$D/$1/results.jsonl" ] && [ "${RESUME:-0}" != "1" ]; then
    echo "results already exist for $1: refusing a second invocation (RESUME=1 only to finish a ceiling-stopped stage)"; exit 2
  fi
  if [ "${RESUME:-0}" = "1" ]; then
    mkdir -p "$RD/LOCK-$STAGE"
  else
    mkdir "$RD/LOCK-$STAGE" 2>/dev/null || { echo "another invocation holds $RD/LOCK-$STAGE (or it ran before): refusing"; exit 2; }
  fi
  echo "stage=$STAGE resume=${RESUME:-0} start=$(date -u +%Y-%m-%dT%H:%M:%SZ) head=$(git rev-parse HEAD)" >> "$RD/RUN-START-$STAGE.txt"
}

case "$STAGE" in
prerecord)
  mkdir -p "$RD"
  if [ -n "$(git status --porcelain -- $SC scripts/bench)" ]; then
    echo "commit the harness/case files first, so the record's head= contains exactly what will run"; exit 2
  fi
  [ -f "$PRE" ] && { echo "$PRE already exists: not overwriting (a second record would blur the chronology). Move it aside with a note if you truly must redo it."; exit 2; }
  # Offline checks (no model call). If preflight fails nothing is recorded.
  $E preflight --ref "$C"
  $E det --ref "$C" --out "$D/final-$S8-det"
  {
    echo "# Pre-run record for the FINAL pass, candidate $C"
    echo "# Written BEFORE any final-pass model call by this driver. Chronology is verifiable only from this file's commit time versus"
    echo "# $LH/meta.json and $LF/meta.json (first invocation times). It claims nothing retroactively."
    echo "written_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    echo "head=$(git rev-parse HEAD)"
    echo "candidate=$C"
    echo "candidate_subject=$(git log -1 --format=%s "$C")"
    echo "prior_calls_agent5=$PRIOR"
    echo "cap_agent5=$CAP"
    echo "judge_allowance=$JUDGES"
    echo "generation_ceiling_cumulative=$GEN_CAP"
    echo "source_note=held-out inputs unchanged; fresh set is an explicit regression repeat (cases already published after pass 2); gates and rubric unchanged"
    for f in $HASHED_FILES; do echo "sha256 $(shasum -a 256 "$f" | cut -d' ' -f1) $f"; done
    for f in $EVIDENCE_FILES; do echo "evidence_sha256 $(shasum -a 256 "$f" | cut -d' ' -f1) $f"; done
  } > "$PRE"
  cat "$PRE"
  echo
  echo "NEXT: git add $PRE $D/final-$S8-det && git commit, THEN run live-heldout (the guard refuses uncommitted state)."
  ;;
live-heldout)
  live_guard "$LH"
  $E run --ref "$C" --set heldout --label "$LH" --out "$D" --max-calls "$GEN_CAP" --prior-calls "$PRIOR" --concurrency 3
  echo "cumulative calls after held-out: $(calls_of "$D/$LH/calls.json") of $CAP (judges still to come: $JUDGES)"
  ;;
live-fresh)
  live_guard "$LF"
  [ -f "$D/$LH/calls.json" ] || { echo "run live-heldout first"; exit 2; }
  HC="$(calls_of "$D/$LH/calls.json")"
  # The fresh ceiling is the SAME cumulative ceiling; its prior is everything spent so far in this evaluation.
  $E run --ref "$C" --set fresh --label "$LF" --out "$D" --max-calls "$GEN_CAP" --prior-calls "$HC" --concurrency 3
  echo "cumulative calls after fresh: $(calls_of "$D/$LF/calls.json") of $CAP (judges still to come: $JUDGES)"
  ;;
blind)
  # Prints no reply text. Held-out: 5 per voice = 35 (the minimum the gate needs). Fresh: 6 per voice = 42.
  $E blind --in "$D/$LH/results.jsonl" --out "$D/$LH/review" --seed 7 --per-char 5
  $E blind --in "$D/$LF/results.jsonl" --out "$D/$LF/review" --seed 7 --per-char 6
  for d in "$LH" "$LF"; do
    n="$(count_items "$D/$d/review/blind-items.json" B)"
    echo "$d: $n masked replies in the blind sheet (gate needs >= 35)"
    [ "$n" -ge 35 ] || echo "COVERAGE UNMET for $d: fewer than 35 blind replies; the judge stage will skip it and the report must say so"
  done
  echo "Optional: a Claude (not human) manual blind pass may be written to blind-guesses-agent5.json beside each sheet BEFORE opening any key or labelled output. It never replaces the 3 judge calls and never waives a gate."
  ;;
judge)
  guard
  [ -f "$D/$LH/calls.json" ] && [ -f "$D/$LF/calls.json" ] || { echo "both live stages must have run"; exit 2; }
  # The judge stage spends live calls: it may run only once (a second run would silently double the judge spend).
  mkdir "$RD/LOCK-judge" 2>/dev/null || { echo "judge stage already ran (or is running): refusing"; exit 2; }
  USED="$(calls_of "$D/$LF/calls.json")"
  JUSED=0
  run_judge() {  # $1 = kind, $2 = review dir, extra judge flags after
    local kind="$1" dir="$2"; shift 2
    local remaining=$((CAP - USED - JUSED))
    [ "$remaining" -ge 1 ] || { echo "STOP: no allocation left for the $kind judge (cumulative $((USED + JUSED)) of $CAP)"; return 1; }
    local att=$remaining; [ "$att" -le 3 ] && : || att=3
    $E judge --kind "$kind" --out "$dir" --attempts "$att" "$@"
    local a; a="$(attempts_of "$dir/judge-log-$kind.json")"
    JUSED=$((JUSED + ${a:-1}))
    echo "judge HTTP attempts so far: $JUSED (cumulative evaluation calls $((USED + JUSED)) of $CAP)"
  }
  mkdir -p "$RD"
  echo "judge start=$(date -u +%Y-%m-%dT%H:%M:%SZ) cumulative_before=$USED" >> "$RD/RUN-START-judge.txt"
  for d in "$LH" "$LF"; do
    n="$(count_items "$D/$d/review/blind-items.json" B)"
    if [ "$n" -ge 35 ]; then
      run_judge blind "$D/$d/review"
      $E blind --out "$D/$d/review" --guesses "$D/$d/review/blind-guesses-judge.json"
      [ -f "$D/$d/review/blind-guesses-agent5.json" ] && $E blind --out "$D/$d/review" --guesses "$D/$d/review/blind-guesses-agent5.json" || true
    else
      echo "SKIPPED blind judge for $d ($n < 35 replies): gate 3 coverage unmet there"
    fi
  done
  # Pairs: identical-seeded FIRST turns only, final held-out vs the ORIGINAL baseline, all in ONE batch (one judge call).
  $E pairs --a "$D/$BASE/results.jsonl" --b "$D/$LH/results.jsonl" --out "$D/$LH/review" --seed 11 --identical --max 40
  np="$(count_items "$D/$LH/review/pairs-items.json" P)"
  echo "identical first-turn pairs: $np (gate needs >= 30; one batch holds up to 40)"
  if [ "$np" -ge 30 ]; then
    run_judge pairs "$D/$LH/review" --batch 40
    $E pairs --out "$D/$LH/review" --guesses "$D/$LH/review/pairs-guesses-judge.json"
    [ -f "$D/$LH/review/pairs-guesses-agent5.json" ] && $E pairs --out "$D/$LH/review" --guesses "$D/$LH/review/pairs-guesses-agent5.json" || true
  else
    echo "SKIPPED pairs judge: fewer than 30 identical pairs; gate 2 coverage unmet"
  fi
  echo "judge HTTP attempts total: $JUSED; evaluation cumulative: $((USED + JUSED)) of $CAP"
  ;;
score)
  for d in "$LH" "$LF"; do $E score --in "$D/$d/results.jsonl" > /dev/null; done
  $E diversity --in "$D/$LF/results.jsonl" > /dev/null
  $E matched --a "$D/$BASE/results.jsonl" --b "$D/$LH/results.jsonl"
  $E matched --a "$D/$C2/results.jsonl" --b "$D/$LH/results.jsonl"
  $E matched --a "$D/$C2/results.jsonl" --b "$D/$LF/results.jsonl"
  $E compare --a "$D/$BASE" --b "$D/$LH"
  $E compare --a "$D/$C2" --b "$D/$LH"
  $E gates --a "$D/$BASE" --b "$D/$LH" --in "$D/$LH/review"
  $E gates --b "$D/$LF" --in "$D/$LF/review"
  # Overrides: read the quotes for ALL arms side by side; see the override policy in FINAL-PASS-PLAN.md.
  node $SC/audit-flags.mjs "$D/$BASE" "$D/$C1" "$D/$C2" "$D/$LH" "$D/$LF" > "$RD/AUDIT-FLAGS.txt"
  echo "flag audit written to $RD/AUDIT-FLAGS.txt"
  ;;
*)
  usage;;
esac
