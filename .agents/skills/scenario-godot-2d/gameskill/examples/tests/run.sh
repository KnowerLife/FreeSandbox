#!/usr/bin/env bash
# GODOT=/path/to/godot bash tests/run.sh
set -eo pipefail
cd "$(dirname "$0")/.."
python3 tests/setup.py
python3 tests/run_py.py
"${GODOT:-godot}" --headless --fixed-fps 60 --path out/project -s run_tests.gd 2>&1 | grep -vE "^Godot Engine"
