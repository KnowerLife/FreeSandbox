# Game progress — v148a modularization/UX pass

Updated: 2026-11-30T20:42:58+03:00

## Current intent and constraints
- User directive: keep going until finished. User said "подтверждаю" earlier, but final visual acceptance remains **PENDING explicit confirmation on the fresh 148a visual evidence bundle generated in this pass**.
- Runtime/contract preserved: static no-build ES modules, vendored Three.js, no npm installs/new build tooling. PVP opt-in (`PVP=1`), `MAX_CLIENTS=32`, `MAX_SUBS=64`, 20 Hz snapshots with degrade, `/health`, `/metrics`, LAN HTTP, local HTTPS/PWA only.
- Tag discipline: active tag `148a`. Old visual artifacts are historical; this pass generated fresh `148a` screenshots.
- Folder is not a git repository; no commit/push possible.

## Contract
- DELIVERABLE: modular frontend, RU/EN i18n selector, collision/toast/HUD fixes, hold-RMB look, pixelated avatar, configurable HUD, music/background volume split, inventory/HUD layout fixes, fresh 148a evidence.
- RUNTIME: static browser ES modules + vendored Three.js; Node WS server.
- ACCEPT: syntax/tests/gates pass, perf budgets pass, 10+ fresh `148a` visual scenes, explicit user visual confirmation.
- BUDGET: main-thread `workMs` p95 `<=33.3 ms`, median `<=25 ms`; 32 clients @20 Hz server tick p95 `<=20 ms`.

## Completed in this pass
- **Modularization**: `src/game/Game.js` delegated to `src/game/systems/{actions,chunks,mobs,net,render-loop}.js`; `src/game.js` remains stable facade. UI split into `src/ui/dom-shared/dom-hud/dom-preview/dom-hotbar/dom-inventory.js` with `src/ui/dom.js` barrel. Styles split into `src/styles/{base,hud,inventory}.css`; `src/styles.css` imports them. SW precache updated.
- **Runtime regressions fixed**: restored chunk mesh build/visibility (`updateVisibility` call in render loop), HUD render, preview circular import, missing constructor state, `setBlock`, `removeMob`, `findMobSpawnPosition`, `isExposed`, `invalidateChunkMeshCache`, `refreshNeighborhood`, `rebuildNonGreedyChunkType`, `sendEdit`, `swatchStyle`/`itemChip`/`itemDescription`/`isPlaceable` in inventory, `getRecipeCounts` import, `eventKeyCode/isTextEntry` in inventory, editable-target fallback in input controller.
- **i18n-runtime flake fixed**: `tools/i18n_runtime_check.mjs` waits for EN switch stabilization and accepts dynamic non-Cyrillic status/net.
- **Gates**: `artifacts/recheck-148a-summary.txt` -> `TOTAL_GATE_FAILURES=0`. Syntax `149/149`, `node --test` `154/154`, server invariants `7/7`. Key checks PASS: i18n-catalog/runtime, collision-toast 24/24, ux-layout 41/41, rmb-look 17/17, avatar 51/51, equipment 26/26, mob-ai 26/26, underground, settlements, input 12/12, camera, mobile-layout 49/49, block-break, pixel-texture, pwa, debug-visual, firefox, capacity, net-stress, pvp checks. HTTPS `GATE_SKIP` (setup, local certs absent).
- **Perf (frozen runtime, 4x CPU, CHROME Yandex)**: baseline `artifacts/perf-148a-baseline.json` - `228/240` frames, `p50WorkMs=2.1`, `p95WorkMs=7.7`, culling `43.9/257.2`, no JS errors. Full `artifacts/perf-148a-full.json` - `228/240`, `p50WorkMs=2.5`, `p95WorkMs=7.0`, culling `50.5/228.5`, no JS errors. Both within budget (<=25/33.3ms).
- **Fresh visual evidence**: `node tools/v148_screenshots.mjs ... --tag 148a --json artifacts/visual-148a.json` generated 16 PNG scenes + `docs/screenshots/v148-visual-evidence-148a.html`.

## Visual evidence
- Artifact page: `docs/screenshots/v148-visual-evidence-148a.html`
- JSON: `artifacts/visual-148a.json`
- Scenes: `v148-surface, v148-third-person, v148-pixel-avatar, v148-rmb-look, v148-inventory-filter, v148-crafting-groups, v148-equipment, v148-landscape-inventory, v148-toast-stack, v148-underground, v148-settlement, v148-mobs-a, v148-mobs-b, v148-bosses, v148-home-en, v148-home-ru` (all `docs/screenshots/*-148a.png`).

## Pending / blockers
- **Explicit user visual confirmation required** on fresh 148a evidence. Do not mark complete until user confirms after reviewing `docs/screenshots/v148-visual-evidence-148a.html`.
- Screenshot tool internal check failures observed during capture (not recheck gates): mob scenes reported not all 16 mob types rendered; boss scene reported not both bosses rendered. The three requested scenes (`inventory-filter`, `equipment`, `landscape-inventory`) are PASS in latest run.
- HTTPS local cert setup scope-out (`status=setup`).
- `mob_kill` authoritative player->mob attack ingress caveat remains.
- Vendored Three.js may emit non-fatal headless `texImage3D` warning.
- Not a git repo; no commit/push.

## Next actions
1. User reviews `docs/screenshots/v148-visual-evidence-148a.html`.
2. On explicit confirmation, record quote in `artifacts/final-evidence.md` and mark COMPLETE.
3. If changes requested, bump tag/rerun affected gates/regenerate visuals.
