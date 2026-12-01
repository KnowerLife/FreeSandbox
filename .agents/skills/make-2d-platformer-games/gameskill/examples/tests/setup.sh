#!/bin/sh
# setup.sh <project> <scene>: make out/<project> from the engine's platformer template.
# The template supplies the scripts, prefabs, shader and art; our level and our tests
# replace the template's scenes and tests.
set -e
cd "$(dirname "$0")/.."
mkdir -p out && cd out && rm -rf "$1"
npx -y @ludra/cli@0.92 new "$1" --template platformer >/dev/null
cd "$1"
rm -f scenes/*.json tests/*.json
cp "../../moth-rooftops/$2" scenes/main.scene.json
cp ../../moth-rooftops/tests/*.test.json tests/
node -e 'const fs=require("fs"),f="ludra.json",j=JSON.parse(fs.readFileSync(f));j.name="Moth Rooftops";fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n")'
