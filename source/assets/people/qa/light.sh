#!/usr/bin/env bash
# Run from work/game. Each check exits before the next starts.
set -euo pipefail
ulimit -c 0
export NODE_OPTIONS='--max-old-space-size=72 --max-semi-space-size=2'
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1
qa=assets/people/qa
out=outputs/assets/qa
mkdir -p "$out"
: > "$out/light.tsv"
check_people(){
 local key=$1
 shift
 if "$@" > "$out/$key.log" 2>&1; then
  printf '%s\tPASS\n' "$key" | tee -a "$out/light.tsv"
 else
  printf '%s\tFAIL\n' "$key" | tee -a "$out/light.tsv"
  tail -24 "$out/$key.log"
  exit 1
 fi
}
syntax_people(){
 for file in build.cjs crowd.js crowdSkin.js gait.js heroSkin.js packedModel.js \
    release_test.mjs realistic_crowd_test.mjs game_smoke.mjs isle_review_proof.mjs \
    assets/people/*.js assets/people/tools/*.*js "$qa"/*.mjs; do
  node --check "$file" || return 1
  echo "$file"
 done
}
check_people syntax syntax_people
check_people conversion python3 "$qa/reproduce.py"
for key in model motion shore survival; do
 check_people "$key" node "$qa/$key.mjs"
done
check_people gait node gait_test.mjs
