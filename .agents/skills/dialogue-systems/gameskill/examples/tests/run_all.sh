#!/usr/bin/env bash
# Python runner from references/runner.md, then the Godot 4.7 port, then a
# line-for-line parity check between the two.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 tests/test_runner.py
: "${GODOT:?set GODOT to a Godot 4.7 binary}"
out=$(mktemp)
"$GODOT" --headless --path godot -s tests/run_tests.gd | tee "$out"
python3 tests/parity.py "$out"
rm -f "$out"
