#!/usr/bin/env bash
# Build the two trees the final Solon evaluation compares, and check them offline.
#
#   base  = the deployed gemini-proxy v197 source: ad044b6e with the 63 downloaded v197
#           files laid over it (docs/audits/solon-2026-10-28/eval/baseline-v197.tar.gz),
#           every file checked against followup/v197.sha256
#   cand  = a snapshot of the release candidate at the commit given
#
# Then runs the harness's parity check (every request answered on loopback; no paid
# call, no outside network). Prints the paid-run command; it does NOT run it.
#
#   scripts/bench/solon-final-eval-prepare.sh <candidate commit> <scratch folder outside the repo>
set -euo pipefail

CAND_COMMIT=${1:?usage: solon-final-eval-prepare.sh <candidate commit> <scratch folder>}
OUT=${2:?usage: solon-final-eval-prepare.sh <candidate commit> <scratch folder>}
ROOT=$(git rev-parse --show-toplevel)
AUDIT="$ROOT/docs/audits/solon-2026-10-28"
CAND_FULL=$(git -C "$ROOT" rev-parse --verify "$CAND_COMMIT^{commit}")
B="$OUT/base-live197"
C="$OUT/cand-${CAND_FULL:0:8}"

case "$OUT" in "$ROOT"*) echo "The scratch folder must be outside the repository." >&2; exit 1 ;; esac
rm -rf "$B" "$C"
mkdir -p "$B" "$C"

git -C "$ROOT" archive ad044b6e | tar -x -C "$B"
tar -xzf "$AUDIT/eval/baseline-v197.tar.gz" -C "$B"
(cd "$B" && shasum -a 256 -c "$AUDIT/followup/v197.sha256" --quiet)
echo "base: ad044b6e + deployed v197 files, 63/63 SHA-256 match"

git -C "$ROOT" archive "$CAND_FULL" | tar -x -C "$C"
echo "$CAND_FULL" > "$C/.solon-eval-candidate-commit"
echo "cand: $CAND_FULL"

ln -s "$ROOT/node_modules" "$B/node_modules"
ln -s "$ROOT/node_modules" "$C/node_modules"

node "$C/scripts/bench/solon-final-eval.cjs" parity --base "$B" --cand "$C"

cat <<EOF

Offline checks passed. Before the paid run, confirm gemini-proxy is still version 197
(supabase functions list) and that ATLAS_GEMINI_MODEL is not set on the project.
Paid run (owner-authorized only; cap enforced by the harness):

  node "$C/scripts/bench/solon-final-eval.cjs" run --base "$B" --cand "$C" --out "$AUDIT/eval/final-run" --max-calls 420

EOF
