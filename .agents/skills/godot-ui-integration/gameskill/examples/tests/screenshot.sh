#!/usr/bin/env bash
# Page screenshot: the skill's own parity audit (reference | runtime | overlay | difference).
set -e
cd "$(dirname "$0")/.."
ROOT=../..; [ -f "$ROOT/SKILL.md" ] && S=$ROOT/scripts || S=$ROOT/upstream/scripts
mkdir -p out && touch out/.gdignore
run() { xvfb-run -a -s "-screen 0 2000x1200x24" "${GODOT:-godot}" --path . --rendering-driver opengl3 --audio-driver Dummy -s tests/capture.gd -- "$@" >/dev/null 2>&1; }
run reference out/reference.png
run runtime out/runtime.png
python3 "$S/reference_parity_audit.py" --reference out/reference.png --runtime out/runtime.png --out ../screenshot.png --panel-width 640
