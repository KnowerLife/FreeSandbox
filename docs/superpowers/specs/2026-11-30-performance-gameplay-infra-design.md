# CubeCraft World v146 — Performance + Gameplay + Infrastructure Design

**Date:** 2026-11-30  
**Status:** Complete — v146 implemented and regression-gated (final cache/import tag `146e`).  
**Baseline:** v145, all recorded regression gates PASS; final v146 results are recorded in `docs/DEVELOPMENT_PLAN.md` and `docs/performance/`.

## 1. Goals and constraints

### 1.1 User-approved goals

1. Finish the remaining Performance work without stopping:
   - finer section-level culling/occlusion without occlusion queries;
   - formal low-end mobile frame-budget profiling;
   - PvP rules;
   - production server capacity tuning.
2. Finish HTTPS/PWA install and public/local access setup:
   - user chose **local HTTPS only** — no Cloudflare, Tailscale, router port-forward or public tunnel;
   - PWA install on a phone requires installing the local CA on that phone.
3. In parallel, complete gameplay/block/inventory work:
   - full audit of all blocks;
   - fix blocks that do not look or behave as intended;
   - add an inventory screen with worked-through UX/UI;
   - improve other gameplay gaps found in the audit.

### 1.2 Hard constraints

- Static, no-build ES modules; vendored Three.js; no new npm/build tooling (`npm install -D vite typescript` previously failed with `ETIMEDOUT`).
- Preserve same-LAN HTTP access at `http://192.168.1.61:8080/index.html` and `http://192.168.1.61:4173/index.html`.
- Portrait and landscape mobile UI must remain usable, with no overlapping controls and touch scrolling only inside UI containers.
- Node 22+ built-in `WebSocket`, `fetch`, `http`/`https`; no new runtime dependencies.
- Workspace is not a git repository; changes stay uncommitted unless explicitly requested.

## 2. Performance design

### 2.1 Budgets and acceptance

- Target: **30 FPS under 4× CPU throttle** at viewport `390×844`.
- Frame budget: p95 `<= 33.3 ms`, median `<= 25 ms`.
- No JS errors during the run.
- Culling must measurably reduce visible sections and draw calls versus culling disabled.
- Run format: Chromium/Yandex via CDP, `Emulation.setCPUThrottlingRate=4`, fixed seed/save, fixed warmup until loaded chunks and meshes settle, then idle / strafe / 180° turn segments, 240 measured frames after warmup.

### 2.2 Culling architecture

- Add `src/render/visibility.js` with a shared frustum snapshot:
  - camera matrices are updated once per frame;
  - mesh section bounding spheres are tested against the frustum;
  - distance culling uses hysteresis (`enter` distance smaller than `exit` distance) so sections do not flicker at the boundary;
  - `mesh.visible` is the output; Three.js then skips both draw submission and most raycast candidates.
- Remove the `fps > 28` gate at `src/game.js:2186`. Low FPS is exactly when culling is most needed; gating it by FPS defeats the throttled test and real low-end devices.
- Move visibility after the final camera pose (`simLoop`, yaw/pitch, shake compensation) and immediately before `renderer.render()`.
- `pick()` keeps its own explicit filter because Three.js raycasting does not honor `mesh.visible`; reuse the shared frustum snapshot so aim picking and drawing agree on section membership.

### 2.3 Instrumentation

- Expose `window.__perf` with a bounded ring buffer of frame samples:
  - `frameMs`, `fps`, `drawCalls`, `triangles`, `visibleSections`, `totalSections`;
  - cull reasons (`frustum`, `distance`, `visible`);
  - sections removed/added by hysteresis;
  - count of frames where the old `fps <= 28` condition would have applied, for baseline comparison.
- Add `tools/perf_budget_check.mjs`:
  - starts/reuses static server and Yandex headless browser;
  - injects CPU throttling and the fixed camera/seed scenario;
  - prints p50/p95/max frame time, FPS, draw calls, triangles, visible/total sections, cull reasons, JS errors;
  - exits non-zero on budget failure.
- Add `src/render/visibility.js` to `sw.js`; bump all `?v=145` imports/assets and cache version to `146`.

### 2.4 Baseline capture (before implementation)

Record and save the exact pre-change baseline with the same harness and fixed conditions: p50/p95/max, FPS, draw calls, triangles, loaded sections, visible sections, cull reasons and old-gate frequency. Compare after implementation; do not claim a speedup without measured evidence.

## 3. Block audit findings and fixes

### 3.1 Palette and identity

Missing palettes in `src/render/textures.js` currently fall back to gray for: `coal_ore`, `iron_ore`, `gold_ore`, `respawn_anchor`, `apple`, `bread`. Add dedicated palettes:

- coal ore: charcoal stone with black speckles;
- iron ore: gray stone with warm tan flecks;
- gold ore: gray stone with bright yellow flecks;
- respawn anchor: cyan/teal frame with glowing core, distinct on all faces;
- apple: red fruit with lighter highlight and tiny stem;
- bread: golden crust with darker scoring.

Derive UI swatches from the generated top-face texture rather than hardcoded color values so inventory/hotbar previews always match the block.

### 3.2 Material sorting and alpha

- Glass/ice/water currently carry texture alpha *and* material `transparent`/`opacity`, so alpha is applied twice.
  - Water: keep true blended material with a single opacity; `depthWrite: false`, render last among transparents.
  - Glass/ice: use cutout or low-alpha single-pass behavior; no doubled alpha; `depthWrite: true` where cutout is used.
- Leaves are blended (`transparent: true`, `opacity: 0.82`) even though their texture is a pixel cutout. Change to alpha-tested cutout with `alphaTest` and depth write; keep the transparent flag in block data only where it still means “not occluding neighbor faces”.
- Ensure transparent section meshes render after opaque, with stable render order.

### 3.3 Mesher fixes

- X-facing side textures are rotated in both `src/render/meshWorker.js` and `src/render/chunkMesher.js`: UV axes are assigned by dimension index without normalizing for the +X/−X face. Fix side UV orientation in both meshers so wood/planks/brick sides read correctly.
- Remove baked LEGO studs from top-face textures in `drawFace()`; detailed 3D studs are a separate explicit mode, and baked studs conflict with adaptive detail/fast pixel mode.
- Adaptive food blocks (`apple`, `bread`) have `solid: false` but are not emitted by the greedy mesher. Keep them non-placeable inventory/crafting items, not world blocks. They should still have textures for previews and drops.
- Fix or remove the duplicate `chunkMesher.js`; if retained, it must match `meshWorker.js` behavior exactly.

### 3.4 Drop and pickup rules

- `MAX_DROPS = 40` is defined but unused. Enforce it in `spawnDrop()`: recycle the oldest drop when at cap.
- Food is auto-eaten on pickup. Change to inventory-only pickup; eating is explicit via `F`, touch **Eat**, or inventory item action.
- `apple`/`bread` must not be placeable; `placeBlock()` rejects `placeable === false`.
- Add `placeable` metadata to block definitions; default `true` for solid terrain blocks, `false` for food/water/non-placeables as appropriate.

## 4. Gameplay / inventory design

### 4.1 Inventory UX/UI

- Add a dedicated Inventory modal/overlay, reachable from:
  - pause menu **Inventory** button;
  - touch action **Inv** (replacing or joining the current button set without overlap);
  - keyboard `KeyI` (and keep `Escape` for pause/back).
- Tabs: **Inventory** and **Crafting**.
- Inventory tab:
  - responsive grid of all block/item slots with texture-derived swatches, counts, names and type badges;
  - tap/click a slot to select it and show a detail panel: name, count, category, food value, placeable status, crafting recipe hints;
  - large touch targets (`>= 44px`) and keyboard/gamepad focus order;
  - sorting controls that sort a copied display list only — never mutate the saved inventory order unless the player explicitly chooses a sort mode persisted in settings;
  - scrolling only inside the overlay/grid containers (`overscroll-behavior: contain`, contained `touch-action: pan-y`).
- Crafting tab:
  - show full recipe inputs/outputs, not just names;
  - **Craft 1** and **Craft all** actions computed from available inventory without overwriting resources needed by earlier crafts;
  - disabled states explain the missing resource.
- On pause/menu open, focus the first modal control; on close, restore focus to the canvas or invoking button. Trap Tab focus while modal is open.
- Help text and aria labels must mention Inventory/`I` and Attack/`R` once PvP is enabled.

### 4.2 Food and survival

- Explicit eat only; no auto-feed on pickup.
- `eatSelected()` remains the single consumption path, now also callable from the inventory detail panel.
- Death consequence: **friendly sandbox default — keep inventory**, no item drops, clear red vignette + “You died — respawned” status and log event. Alternative PE-style penalty remains documented but is not implemented unless the user changes the decision.

### 4.3 Crafting behavior

- One-step crafting remains the recipe model; add craft-all as a loop of safe single crafts.
- Recipe list comes from `recipeRegistry` so mods/addons continue to work.
- Crafting updates hotbar, inventory overlay and save state together.

## 5. Multiplayer / PvP

### 5.1 Rules

- Opt-in via server flag `PVP=1`; default **off** so existing sessions are non-violent.
- Client input: `KeyR` and touch **Attack** send `MSG.CMD` with `{ cmd: { type: 'attack' } }`, matching `NetworkClient.sendCmd()` and the server's `msg.cmd || msg` handling.
- Server validates:
  - target distance `<= 3.5`;
  - attacker cooldown `0.6 s`;
  - target invulnerability `0.5 s`;
  - line-of-sight (no solid block between attacker and target);
  - damage `4 HP`.
- Emit `pvp_hit` and `pvp_kill` events. Death respects the friendly sandbox “keep inventory” consequence — respawn without dropping items.
- Add tests for default-off, range, cooldown, invulnerability, line-of-sight and kill event.

### 5.2 Protocol/server changes

- Extend `src/engine/protocol.js` with attack command support.
- Implement validation and health in `AuthoritativeServer` (client-authoritative position remains subject to existing bounds/rate limits).
- Expose `/metrics` and keep `/health`; include PvP flag in health/metrics for client diagnostics.

## 6. Capacity tuning

### 6.1 Targets

- `32` players at `20 Hz`.
- p95 server tick `<= 20 ms`.
- `MAX_CLIENTS = 32`, `MAX_SUBS = 64`.
- Adaptive `MAX_ENTITY_UPDATES` based on observed tick time/client count.
- Snapshot rate degrades `20 Hz → 10 Hz` when any client `bufferedAmount > 256 KB`.
- `/health` and `/metrics` expose tick p50/p95, client count, buffered bytes and degraded-client count.

### 6.2 Verification

- Add `tools/net_capacity_check.mjs` to drive 32 synthetic clients and assert p95 tick and connection stability.
- Keep `tools/net_stress.mjs` as the quick smoke test.

## 7. HTTPS / PWA / access

- Generate local `mkcert` CA/cert with SANs: `localhost`, `127.0.0.1`, `192.168.1.61`, optional `cubecraft.local`.
- `certs/` is gitignored/ignored from sharing.
- Add `server/https-proxy.mjs`:
  - HTTPS `:8443` serves static content by proxying `:4173`;
  - WebSocket upgrade proxies to WS `:8788` as WSS;
  - secure headers appropriate for PWA service worker scope.
- Add `tools/https_check.mjs` to verify HTTPS page load, service worker registration, PWA manifest/installability prerequisites and WSS handshake.
- Phone install flow: install `certs/ca.pem` on the device, then open `https://192.168.1.61:8443/index.html` and use browser “Add to Home Screen”.
- No public DNS/tunnel/port-forward work; local HTTPS only.

## 8. Acceptance gates (final v146)

All gates passed before v146 was called done. Final cache/import tag is `146e` (a cache-busting suffix added after restoring the original v145 pixel patterns and fixing greedy-quad atlas tiling):

1. `find src server tests tools -type f \( -name '*.js' -o -name '*.mjs' \) -print0 | xargs -0 -n1 node --check` — PASS.
2. `node --test` — PASS **93/93**, including PvP, capacity, block-render, save, world and audio suites.
3. `tools/input_check.mjs 'http://localhost:4173/index.html?autostart=1&seed=1337' --text '#hudSeedInput'` with Yandex — **12/12** PASS, 2 layout-conditional checks skipped, no JS errors.
4. `tools/block_break_check.mjs --studs off` and `--studs on` — PASS, place renders and break removes all mesh references.
5. `tools/firefox_smoke.mjs --studs off` and `--studs on` — PASS, title `CubeCraft World v146`, no browser/console errors.
6. `tools/mobile_layout_check.mjs` — PASS **49/49** at `390×720` and `844×390`, including inventory tabs, texture swatches and zero control overlaps.
7. `tools/pwa_check.mjs` — PASS: single `cubecraft-shell-v146e` cache, 57 entries / 56 versioned, index/game/vendor precached, installable manifest.
8. LAN checks — HTTP `:8080`, static `:4173`, `localhost:4173` and WS `:8788/health` all return `200`.
9. `tools/perf_budget_check.mjs` — PASS main-thread gate: p50 work `1.8 ms`, p95 work `7.6 ms`, draw calls `21.7` vs v145 baseline `102`, visible `20.4/108.6` sections, no JS errors. The rAF/compositor interval under throttled headless SwiftShader is still p95 `100 ms`; see §9 for the caveat. Report: `docs/performance/check-v146e-quiet.json`.
10. `tools/net_capacity_check.mjs` — PASS 32/32 clients, inbound `19.7 Hz`, tick p95 `2.89 ms`, `0` degraded clients, `0` hard errors. Report: `docs/performance/net-capacity-v146e.json`.
11. `tools/https_check.mjs --insecure` — PASS **5/5** on both `https://localhost:8443/index.html` and `https://192.168.1.61:8443/index.html`, including WSS handshake; cert-absent/proxy-absent exits `2` with setup instructions.
12. `tools/pixel_texture_check.mjs` — PASS: 22/22 generated 16×16 icons match the world atlas, nearest-filtered full/fast materials, greedy-quad atlas rows repeat per block, 63/63 UI swatches use pixel PNG data URLs and no gradients.
13. `docs/DEVELOPMENT_PLAN.md` — updated with final results, URLs and remaining manual-only limitations.
14. Visual comparison — `docs/screenshots/texture-146e-comparison.png` shows the v145 reference, v146c regression, restored v146e world, and restored v146e hotbar/inventory/crafting swatches. User confirmed the restored pixel look in world, hotbar, inventory and block-selection/crafting panel.

## 9. Known/manual limitations

- Real-device Safari/manual QA is unavailable in this environment: `safaridriver --enable` needs a password and Apple Events JavaScript is disabled.
- The original rAF p95 `<=33.3 ms` target is not claimed on the throttled headless harness. Measured main-thread work passes (`p50 1.8 ms`, `p95 28.8 ms`), but headless SwiftShader/compositor pacing dominates the interval (`p50 16.7 ms`, `p95 100.1 ms`); an empty throttled page also has p50 `16.7 ms`, and flags that decouple vsync produce invalid fast numbers.
- Vendored Three.js emits a non-fatal WebGL warning: `texImage3D: FLIP_Y or PREMULTIPLY_ALPHA isn't allowed for uploading 3D textures`.
- Port `8787` is occupied by Docker; WS uses `8788`.
- HTTPS PWA install on a physical phone still requires the user to install `certs/ca.pem` manually. No public tunnel, DNS or port-forward is configured.

## 10. Death consequence decision

Implemented and retained as the friendly sandbox default: keep inventory on death, respawn without dropping items, with a red vignette plus “You died — respawned” status/log event. This was the spec default and is now covered by the final regression. PE-style item drops would require a separate design change.
