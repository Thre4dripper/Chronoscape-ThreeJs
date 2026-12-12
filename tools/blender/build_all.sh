#!/usr/bin/env bash
# Rebuild all landmark GLBs headlessly. Blender is found by scripts/find-blender.mjs ($BLENDER, PATH, or the usual
# install locations); `pnpm check-setup` says whether this machine has it.
set -euo pipefail
cd "$(dirname "$0")/../.."
BLENDER="$(node scripts/find-blender.mjs)"
export CHRONOSCAPE_ROOT="$PWD"
"$BLENDER" -b -P tools/blender/build_all.py -- "${1:-}"
