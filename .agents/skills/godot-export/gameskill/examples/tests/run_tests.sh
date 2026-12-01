#!/usr/bin/env bash
# Real exports with the Godot 4.7.2 export templates, then runs the builds.
# Usage: GODOT=/path/to/godot bash tests/run_tests.sh   (from examples/)
set -u
G="${GODOT:?set GODOT}"
pass=0; fail=0
check() { if [ "$2" = "0" ]; then pass=$((pass+1)); echo "PASS $1"; else fail=$((fail+1)); echo "FAIL $1: ${3:-}"; fi; }
ctx() { "$1" --headless "${@:2}" 2>/dev/null | sed -n 's/^CONTEXT //p'; }
has() { python3 -c "import json,sys; d=json.loads(sys.argv[1] or '{}'); v={'True': True, 'False': False}[sys.argv[3]]; sys.exit(0 if d.get(sys.argv[2]) is v else 1)" "$1" "$2" "$3"; }
rm -rf build && mkdir -p build/linux build/demo build/web build/debug build/ro
"$G" --headless --path . --import >/dev/null 2>&1

# Pattern 1: headless CLI export.
"$G" --headless --path . --export-release "Linux" build/linux/game.x86_64 >build/linux.log 2>&1
check "export-release \"Linux\" exits 0 and writes an executable" $([ -x build/linux/game.x86_64 ] && [ -f build/linux/game.pck ]; echo $?)
"$G" --headless --path . --export-release "linux" build/wrong.x86_64 >build/wrong.log 2>&1; code=$?
check "a preset name with the wrong case fails (names are case-sensitive)" $([ $code -ne 0 ] && [ ! -e build/wrong.x86_64 ]; echo $?) "exit $code"
"$G" --headless --path . --export-debug "Linux" build/debug/game.x86_64 >/dev/null 2>&1
"$G" --headless --path . --export-release "Linux Demo" build/demo/game.x86_64 >/dev/null 2>&1
"$G" --headless --path . --export-pack "Linux" build/game.pck >/dev/null 2>&1
check "export-pack writes only the data pack" $([ -f build/game.pck ] && [ ! -e build/game.x86_64 ]; echo $?)
cp data/levels.json build/levels.bak
echo '{"levels": 4, "title": "patched"}' > data/levels.json
"$G" --headless --path . --export-patch "Linux" build/patch1.pck --patches build/game.pck >/dev/null 2>&1
cp build/levels.bak data/levels.json
check "export-patch writes a patch smaller than the full pack" $([ -f build/patch1.pck ] && [ $(stat -c%s build/patch1.pck) -lt $(stat -c%s build/game.pck) ]; echo $?) "$(stat -c%s build/patch1.pck 2>/dev/null) vs $(stat -c%s build/game.pck)"
"$G" --headless --path . --export-release "Web" build/web/index.html >/dev/null 2>&1
check "Web export writes index.html, .wasm and .pck" $([ -f build/web/index.html ] && ls build/web/*.wasm >/dev/null 2>&1 && ls build/web/*.pck >/dev/null 2>&1; echo $?)
T="$HOME/.local/share/godot/export_templates/4.7.2.stable/web_nothreads_release.zip"
check "Web preset with thread support off ships the no-threads engine (no COOP/COEP needed)" $([ -f "$T" ] && [ "$(unzip -p "$T" godot.wasm | sha256sum | cut -c1-64)" = "$(cat build/web/index.wasm | sha256sum | cut -c1-64)" ]; echo $?)

# Pattern 3: build context at runtime.
c=$(ctx build/linux/game.x86_64)
check "release build: template feature on, editor off, not debug" $(has "$c" template True && has "$c" editor False && has "$c" debug False; echo $?) "$c"
check "headless run reports the headless display server" $(has "$c" headless True; echo $?)
check "non-resource .txt is in the build because of include_filter *.txt" $(has "$c" txt_included True; echo $?) "$c"
d=$(ctx build/demo/game.x86_64)
check "custom feature tag \"demo\" is on only in the demo preset" $(has "$d" demo True && has "$c" demo False; echo $?)
check "the demo preset without the filter leaves the .txt out" $(has "$d" txt_included False; echo $?) "$d"
check "measured: .json ships even without a filter (Godot 4 imports it as a resource)" $(has "$d" json_included True; echo $?) "$d"
g=$(ctx build/debug/game.x86_64)
check "export-debug build reports a debug build" $(has "$g" debug True; echo $?)
# Official templates are built without --main-pack; a template loads the
# .pck that shares its file name.
mkdir -p build/packtest && cp build/linux/game.x86_64 build/packtest/mygame.x86_64 && cp build/game.pck build/packtest/mygame.pck
p=$(ctx build/packtest/mygame.x86_64)
check "an export-pack .pck runs when named after the executable" $(has "$p" template True; echo $?) "$p"

# Pattern 4: write paths. Install the build read-only, as a store or package would.
cp build/linux/game.x86_64 build/linux/game.pck build/ro/ && chmod a-w build/ro
r=$(ctx build/ro/game.x86_64)
chmod u+w build/ro
check "user:// is writable from an installed build" $(has "$r" user_write True; echo $?) "$r"
check "res:// is not writable when the install folder is read-only" $(has "$r" res_write False; echo $?) "$r"
check "measured: with a separate .pck, res:// writes land next to the executable" $(has "$c" res_write True && [ -f build/linux/write_test.txt ]; echo $?)

# Pattern 2: headless run that quits after N frames.
timeout 60 "$G" --headless --path . --quit-after 60 >/dev/null 2>&1
check "--headless --quit-after 60 exits 0" $?

echo "RESULT $pass/$((pass+fail))"
[ $fail -eq 0 ]
