#!/usr/bin/env bash
# From work/game. Only data checks, CPU poses and limited fixture tests.
set -euo pipefail
ulimit -c 0
export NODE_OPTIONS='--max-old-space-size=72 --max-semi-space-size=2'
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1
qa=assets/people/qa
out=outputs/survival/qa
mkdir -p "$out"
: > "$out/light.tsv"
check_survival(){
 local key="$1"
 shift
 if "$@" > "$out/$key.log" 2>&1; then
  printf '%s\tPASS\n' "$key" | tee -a "$out/light.tsv"
 else
  printf '%s\tFAIL\n' "$key" | tee -a "$out/light.tsv"
  tail -25 "$out/$key.log"
  exit 1
 fi
}
survival_syntax(){
 for file in build.cjs main.js heroSkin.js bodyMotion.js air/index.js \
  release_test.mjs game_smoke.mjs isle_review_proof.mjs assets/people/survival*.js \
  assets/people/tools/check-survival.mjs "$qa"/compare.mjs "$qa"/survival*.mjs; do
  node --check "$file" || return 1
  echo "$file"
 done
}
check_survival syntax survival_syntax
check_survival header node assets/people/tools/check-survival.mjs assets/people/models/survival_character.low.glb
check_survival reproduce bash -c 'ulimit -v 262144; exec python3 -B "$@"' _ "$qa/survivalSource.py" "$@"
check_survival loader node "$qa/survival.mjs"
check_survival skin node "$qa/survivalSkin.mjs"
check_survival motion node "$qa/survivalRounds.mjs"
check_survival cars node "$qa/survivalCars.mjs"
check_survival stairs node "$qa/survivalStairs.mjs"
check_survival flight node "$qa/survivalFlight.mjs"
check_survival gait node gait_test.mjs
