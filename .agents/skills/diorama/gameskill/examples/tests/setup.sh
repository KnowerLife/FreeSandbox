#!/bin/sh
# setup.sh <skill dir>: make out/lantern-pond from our scene plus the skill's copy-in modules,
# the way SKILL.md says to start (copy templates in, keep palette/post/camera as shipped).
set -e
SK="$1"
cd "$(dirname "$0")/.."
rm -rf out && mkdir -p out && cp -r lantern-pond out/lantern-pond && cd out/lantern-pond
mkdir -p src/core src/scene qa
cp "$SK/templates/palette.js" "$SK/templates/post.js" "$SK/templates/geometry.js" src/core/
for f in camera lighting water splash wake peopleModel poses; do cp "$SK/templates/$f.js" src/scene/; done
cp "$SK/templates/build.mjs" .
cp "$SK"/templates/qa/*.mjs "$SK"/templates/qa/*.py qa/
cp "$SK/templates/DESIGN.md" DESIGN.template.md
# our page title, not the template's sample scene
sed -i 's/Swimming Pool — a small diorama/Lantern Pond — a small diorama/; s/miniature swimming pool diorama/miniature lantern pond diorama/; s/pool-diorama\.html/lantern-pond.html/g' build.mjs
printf '{"type":"module","private":true}\n' > package.json
npm i -s --no-audit --no-fund three@0.180.0 esbuild@0.25.10 playwright-core@1.55.0 >/dev/null
