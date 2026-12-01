#!/usr/bin/env bash
# Runs the exported Linux build (from run_tests.sh) in a virtual display.
set -eu
[ -x build/linux/game.x86_64 ] || { echo "run tests/run_tests.sh first"; exit 1; }
xvfb-run -a -s "-screen 0 1280x720x24" build/linux/game.x86_64 --rendering-driver opengl3 --audio-driver Dummy -- --shot="$PWD/../screenshot.png"
