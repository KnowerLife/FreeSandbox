#!/usr/bin/env bash
# Plots the guard's position from the skill's GuardAgent: patrol, then chase and attack.
set -eu
DOTNET="${DOTNET:-$(command -v dotnet || echo /home/box/tools/dotnet/dotnet)}"
[ -f build/out/BtCheck.dll ] || bash tests/run.sh >/dev/null
"$DOTNET" build/out/BtCheck.dll --trace | python3 tests/plot.py ../screenshot.png
