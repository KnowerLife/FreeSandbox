#!/usr/bin/env bash
# Page screenshot from the scratch project (run tests/run.sh first).
set -eo pipefail
cd "$(dirname "$0")/.."
OUT="$(cd .. && pwd)/screenshot.png"
xvfb-run -a -s "-screen 0 1280x720x24" "${GODOT:-godot}" --path out/project --rendering-driver opengl3 --audio-driver Dummy --resolution 1280x720 -s screenshot.gd -- "$OUT" 2>&1 | grep SCREENSHOT
