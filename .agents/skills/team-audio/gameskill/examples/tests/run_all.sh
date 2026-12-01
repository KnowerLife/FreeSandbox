#!/usr/bin/env bash
# install checks (alone vs with upstream-support), then the skill's decision rules
set -euo pipefail
cd "$(dirname "$0")/.."
python3 tests/check_install.py tests/config.json
python3 tests/rules.py
