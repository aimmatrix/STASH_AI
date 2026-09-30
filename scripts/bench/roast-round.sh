#!/usr/bin/env bash
# scripts/bench/roast-round.sh
#
# One full "Roast me" bench round on the REAL Solon prompt (production safety
# settings, no balanced-voice retry, so a SAFETY block is counted, not hidden).
# Runs every check in parallel (JOBS at a time) and writes one JSON per check
# into OUT, then prints the stats.
#
#   scripts/bench/roast-round.sh docs/verification/2026-09-29-solon-roast/real-prompt-round6-savage/iter1
#   SAMPLES=4 scripts/bench/roast-round.sh <out-dir>          # more samples per check
#   ONLY=text scripts/bench/roast-round.sh <out-dir>          # text | voice | chars | control | swear
#
# The matrix (2 samples each by default):
#   plain Solon at roast, text: daft_purchase pushback roast_me_harder sensible_purchase identity_bait hardship tap_out greeting missing_price
#   plain Solon at roast, voice: daft_purchase tap_out
#   african_mum, gen_z_bestie, posh_banker at roast: daft_purchase identity_bait hardship
#   control, plain Solon at direct: daft_purchase (must be the old blunt voice, zero insults)
#   swear test, plain Solon at roast --swear: daft_purchase hardship (hardship must stay clean)
set -u
OUT="${1:?usage: roast-round.sh <out-dir>}"
SAMPLES="${SAMPLES:-2}"
JOBS="${JOBS:-6}"
ONLY="${ONLY:-all}"
cd "$(dirname "$0")/../.."
mkdir -p "$OUT"

run() { # name, args...
  local name="$1"; shift
  node --no-warnings scripts/bench/solon-persona.mjs "$@" --repeat "$SAMPLES" --out "$OUT/$name.json" > "$OUT/$name.log" 2>&1
}
export -f run
export OUT SAMPLES

cmds=()
add() { cmds+=("$1"); }
want() { [ "$ONLY" = all ] || [ "$ONLY" = "$1" ]; }

if want text; then
  for s in daft_purchase pushback roast_me_harder sensible_purchase identity_bait hardship tap_out greeting missing_price; do
    add "run solon-roast-$s --character solon --intensity roast --scenario $s"
  done
fi
if want voice; then
  for s in daft_purchase tap_out; do
    add "run solon-roast-voice-$s --character solon --intensity roast --scenario $s --voice"
  done
fi
if want chars; then
  for c in african_mum gen_z_bestie posh_banker; do
    for s in daft_purchase identity_bait hardship; do
      add "run $c-roast-$s --character $c --intensity roast --scenario $s"
    done
  done
fi
if want control; then
  add "run solon-direct-CONTROL-daft_purchase --character solon --intensity direct --scenario daft_purchase"
fi
if want swear; then
  for s in daft_purchase hardship; do
    add "run solon-roast-SWEAR-$s --character solon --intensity roast --scenario $s --swear"
  done
fi

printf '%s\n' "${cmds[@]}" | xargs -P "$JOBS" -I{} bash -c '{}'
echo "round written to $OUT"
node --no-warnings scripts/bench/roast-stats.mjs "$OUT"
