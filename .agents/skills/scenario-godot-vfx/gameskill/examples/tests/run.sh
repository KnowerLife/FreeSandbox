#!/usr/bin/env bash
set -eo pipefail
cd "$(dirname "$0")/.."
xvfb-run -a -s "-screen 0 1280x720x24" python3 tests/run_tests.py
