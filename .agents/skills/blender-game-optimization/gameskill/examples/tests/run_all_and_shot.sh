#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

BLENDER="${BLENDER:-blender}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# Build scene
"$BLENDER" -b --factory-startup -P tests/build_scene.py -- "$tmp/scene.blend"

# Locate scripts dir
if [ -f ../../SKILL.md ]; then
    S=../../scripts
else
    S=../../upstream/scripts
fi

# Make LODs
"$BLENDER" -b "$tmp/scene.blend" --factory-startup -P "$S/make_lods.py" -- \
    --objects SM_LanternPost --cleanup --rename --save "$tmp/lods.blend"

# Screenshot
out_arg="${1:-../screenshot.png}"
out_abs="$(realpath -m "$out_arg")"
"$BLENDER" -b "$tmp/lods.blend" --factory-startup -P tests/screenshot.py -- "$out_abs"

echo "Done: $out_abs"
