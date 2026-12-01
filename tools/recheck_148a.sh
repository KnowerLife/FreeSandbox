#!/bin/bash
# Reproducible final gate sweep for v148a. No npm, no build step.
set -uo pipefail
cd "$(dirname "$0")/.."

GAME_URL='http://localhost:4173/index.html?autostart=1&seed=1337'
export CHROME="${CHROME:-/Applications/Yandex.app/Contents/MacOS/Yandex}"
failures=0
summary='artifacts/recheck-148a-summary.txt'
: > "$summary"

run_log() {
  local label="$1" log="$2"
  shift 2
  printf 'RUN %s\n' "$label" >> "$summary"
  if "$@" > "$log" 2>&1; then
    printf 'GATE_OK %s\n' "$label" >> "$summary"
  else
    local rc=$?
    printf 'GATE_FAIL %s exit=%s log=%s\n' "$label" "$rc" "$log" >> "$summary"
    failures=$((failures + 1))
  fi
}

# Syntax check every project JS/ESM source, excluding vendored Three.js.
syntax_files=()
while IFS= read -r file; do
  syntax_files+=("$file")
done < <(find src server tools tests locales -path src/vendor -prune -o -type f \( -name '*.js' -o -name '*.mjs' \) -print | sort)
syntax_files+=('sw.js' 'vite.config.js')
syntax_errors=0
: > artifacts/syntax-148a.txt
for file in "${syntax_files[@]}"; do
  if ! node --check "$file" >> artifacts/syntax-148a.txt 2>&1; then
    syntax_errors=$((syntax_errors + 1))
    printf 'SYNTAX_FAIL %s\n' "$file" >> "$summary"
    failures=$((failures + 1))
  fi
done
printf 'checked=%s errors=%s\n' "${#syntax_files[@]}" "$syntax_errors" >> artifacts/syntax-148a.txt
printf 'GATE_%s syntax checked=%s errors=%s\n' "$([ "$syntax_errors" -eq 0 ] && echo OK || echo FAIL)" "${#syntax_files[@]}" "$syntax_errors" >> "$summary"

run_log tests artifacts/tests-148a.txt node --test tests/*.test.js
run_log server-invariants artifacts/server-148a.txt node --test tests/server-invariants.test.js
run_log i18n-catalog artifacts/i18n-148a-check.txt node tools/i18n_check.mjs
run_log i18n-runtime artifacts/i18n-runtime-148a.txt node tools/i18n_runtime_check.mjs
run_log collision-toast artifacts/collision-toast-148a-check.txt node tools/collision_toast_check.mjs
run_log ux-layout artifacts/ux-layout-148a.txt node tools/ux_layout_check.mjs
run_log rmb-look artifacts/rmb-look-148a.txt node tools/rmb_look_check.mjs
run_log avatar artifacts/avatar-148a-check.txt node tools/avatar_check.mjs
run_log equipment artifacts/equipment-148a-check.txt node tools/equipment_check.mjs
run_log mob-ai artifacts/mob-ai-148a-check.txt node tools/mob_ai_check.mjs
run_log underground artifacts/underground-148a-check.txt node tools/underground_check.mjs --seed 1337 --json artifacts/underground-148a.json
run_log settlements artifacts/settlements-148a-check.txt node tools/settlement_check.mjs --seed 1337 --json artifacts/settlements-148a.json

# HTTPS is deliberately setup-only: mkcert/certs are absent and public hosting
# is scope-out. Record the SKIP report but do not count it as a failed gate.
node tools/https_check.mjs --json artifacts/https-148a.json > artifacts/https-148a.txt 2>&1 || true
printf 'GATE_SKIP https status=setup (local certs absent)\n' >> "$summary"

# Capture clean server endpoints before the load tests deliberately generate
# validation rejections (which increment /metrics errors).
run_log no-build-artifact artifacts/no-build-148a-check.txt node -e "const fs=require('node:fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));const html=fs.readFileSync('index.html','utf8');const out={tag:'148a',packageDependencies:p.dependencies||{},packageDevDependencies:p.devDependencies||{},nodeModulesPresent:fs.existsSync('node_modules'),indexHtmlModuleScripts:html.split('type=\"module\"').length-1,vendoredThree:fs.existsSync('src/vendor/three.module.js')};fs.writeFileSync('artifacts/no-build-148a.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out));"
run_log net-health artifacts/net-health-148a-check.txt node -e "const fs=require('node:fs');(async()=>{const h=await(await fetch('http://localhost:8788/health')).json();fs.writeFileSync('artifacts/net-health-148a.json',JSON.stringify(h,null,2)+'\n');console.log(JSON.stringify(h));})().catch(e=>{console.error(String(e));process.exit(1);});"
run_log net-metrics artifacts/net-metrics-148a.txt node -e "const fs=require('node:fs');(async()=>{const m=await(await fetch('http://localhost:8788/metrics')).json();fs.writeFileSync('artifacts/net-metrics-148a.json',JSON.stringify(m,null,2)+'\n');console.log(JSON.stringify(m));})().catch(e=>{console.error(String(e));process.exit(1);});"
run_log http-codes artifacts/net-http-codes-148a.txt node -e "(async()=>{for(const u of ['http://localhost:8788/health','http://localhost:8788/metrics','http://localhost:4173/index.html']){const r=await fetch(u);console.log(r.status+' '+u+' '+(await r.arrayBuffer()).byteLength);}})().catch(e=>{console.error(String(e));process.exit(1);});"
run_log lan-http artifacts/lan-http-148a-check.txt node -e "const fs=require('node:fs');(async()=>{const targets=[];for(const url of ['http://192.168.1.131:8080/index.html','http://192.168.1.131:4173/index.html']){try{const r=await fetch(url);targets.push({url,status:r.status,bytes:(await r.arrayBuffer()).byteLength});}catch(e){targets.push({url,status:0,bytes:0,error:String(e)});}}const out={tag:'148a',targets};fs.writeFileSync('artifacts/lan-http-148a.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out));})().catch(e=>{console.error(String(e));process.exit(1);});"

run_log input artifacts/input-148a.txt node tools/input_check.mjs "$GAME_URL" --text '#hudSeedInput' --json artifacts/input-148a.json
run_log camera artifacts/camera-148a.txt node tools/camera_check.mjs "$GAME_URL" --json artifacts/camera-148a.json
run_log mobile-layout artifacts/mobile-148a.txt node tools/mobile_layout_check.mjs "$GAME_URL"
run_log block-break artifacts/block-break-148a.txt node tools/block_break_check.mjs "$GAME_URL"
run_log pixel-texture artifacts/pixel-texture-148a.txt node tools/pixel_texture_check.mjs "$GAME_URL"
run_log pwa artifacts/pwa-148a-check.txt node tools/pwa_check.mjs "$GAME_URL" --json artifacts/pwa-148a.json
if node tools/debug_visual.mjs "$GAME_URL" > artifacts/debug-visual-148a.json 2> artifacts/debug-visual-148a.err; then
  printf 'GATE_OK debug-visual\n' >> "$summary"
else
  debug_rc=$?
  printf 'GATE_FAIL debug-visual exit=%s log=artifacts/debug-visual-148a.err\n' "$debug_rc" >> "$summary"
  failures=$((failures + 1))
fi
run_log firefox artifacts/firefox-148a.txt node tools/firefox_smoke.mjs "$GAME_URL"
run_log capacity artifacts/capacity-148a.txt node tools/net_capacity_check.mjs --url ws://localhost:8788 --json artifacts/capacity-148a.json
run_log net-stress artifacts/net-stress-148a.txt node tools/net_stress.mjs ws://localhost:8788

# Isolated PVP=1 server, then restore the non-PVP default server state.
pvp_pid=''
cleanup_pvp() {
  if [ -n "$pvp_pid" ]; then
    kill "$pvp_pid" 2>/dev/null || true
    wait "$pvp_pid" 2>/dev/null || true
  fi
}
trap cleanup_pvp EXIT
PVP=1 PORT=8789 node server/ws-server.mjs > artifacts/pvp-server-8789-148a.log 2>&1 &
pvp_pid=$!
pvp_ready=0
for _ in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:8789/health >/dev/null 2>&1; then pvp_ready=1; break; fi
  sleep 0.1
done
if [ "$pvp_ready" -ne 1 ]; then
  printf 'GATE_FAIL pvp-server not ready\n' >> "$summary"
  failures=$((failures + 1))
else
  run_log pvp-health artifacts/net-health-pvp-148a-check.txt node -e "const fs=require('node:fs');(async()=>{const h=await(await fetch('http://127.0.0.1:8789/health')).json();fs.writeFileSync('artifacts/net-health-pvp-148a.json',JSON.stringify(h,null,2)+'\n');console.log(JSON.stringify(h));})().catch(e=>{console.error(String(e));process.exit(1);});"
  run_log pvp-metrics artifacts/net-metrics-pvp-148a.txt node -e "const fs=require('node:fs');(async()=>{const m=await(await fetch('http://127.0.0.1:8789/metrics')).json();fs.writeFileSync('artifacts/net-metrics-pvp-148a.json',JSON.stringify(m,null,2)+'\n');console.log(JSON.stringify(m));})().catch(e=>{console.error(String(e));process.exit(1);});"
  run_log pvp-http-codes artifacts/net-http-codes-pvp-148a.txt node -e "(async()=>{for(const u of ['http://127.0.0.1:8789/health','http://127.0.0.1:8789/metrics']){const r=await fetch(u);console.log(r.status+' '+u+' '+(await r.arrayBuffer()).byteLength);}})().catch(e=>{console.error(String(e));process.exit(1);});"
fi
cleanup_pvp
pvp_pid=''
trap - EXIT

printf 'TOTAL_GATE_FAILURES=%s\n' "$failures" >> "$summary"
printf 'v148a recheck: %s gate failures; see %s\n' "$failures" "$summary"
exit "$failures"
