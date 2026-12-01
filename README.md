# FreeSandbox

Browser-based voxel sandbox prototype inspired by Minecraft, with stylized pixel blocks.

## Run

Static ES modules + local vendored Three.js (no install/build required).

```bash
cd <repo-root>
python3 -m http.server 4173
```

Open `http://localhost:4173`

## Controls

### Desktop
- Click canvas: capture mouse
- `WASD`: move
- `Space`: jump
- `Mouse`: look
- `LMB`: break block
- `RMB`: place selected block
- `1-8` / `Q E` / wheel: select block
- `F5`: chunk debug wireframe
- `Esc`: pause/menu

### Mobile / Touch
- Left joystick: move
- Drag right side: look
- Buttons: Jump / Break / Place / Menu
- Tap hotbar: select block

## Current Status

- Seeded procedural terrain generation with simple biomes (plains/forest/desert/hills), trees, leaves, water, and stylized blocks
- First-person movement with gravity/collision, water movement, block breaking/placing, item drops/pickup, and passive mobs
- 10 block types, inventory counts, expanded crafting, hotbar with `1-8`/`Q E`/wheel
- Chunked rendering (16x16): greedy meshing for opaque blocks, instanced transparent/non-solid blocks, frustum/distance culling, `F5` debug
- Game feel: trauma camera shake, hit-stop, block particles, reduce-motion/shake settings
- Persistence v3: IndexedDB save with localStorage migration/fallback, compact save changes, export/import/reset, `.freesandbox` CCW3 binary export/import (gzip when available)
- PWA shell: manifest, service worker cache, update prompt with save-before-reload, online/offline HUD, install button hook
- Mod API: block/recipe registries, event bus, data-pack loader, `window.FreeSandboxModAPI`
- Desktop and mobile controls, pause/settings/crafting UI, live 3D world preview on home screen
- Dev checks: `package.json`, `tsconfig`, `vite.config.js` scaffold; Node syntax checks and `node --test` save tests

## Project Structure

```text
index.html
src/
  main.js               # app bootstrap / UI wiring / PWA
  game.js               # legacy browser gameplay (migration source)
  engine/               # NEW: platform-agnostic voxel engine core
    voxel/              # VoxelChunk, coords, dense storage
    world/              # WorldState, authoritative commands/changes
    sim/                # fixed-step simulation shell
    net/                # transport/protocol abstractions
    protocol.js         # network message schema
  platform/             # browser/node adapters (target)
  server/               # dedicated server skeleton
  core/constants.js     # blocks, recipes, world/player config
  world/generate.js     # seeded terrain generation
  world/storage.js      # IndexedDB/localStorage save/export/import
  render/               # Three.js rendering/meshing
  input/controller.js   # keyboard/mouse/touch input
  ui/dom.js             # HUD/hotbar/preview/crafting UI
  mod/api.js            # mod registries/event bus
docs/
  VOXEL_ENGINE_ARCHITECTURE.md
```

## Roadmap Status

1. **Vite + TypeScript migration** — **partial/scaffolded**: added `package.json`, `tsconfig.json` (`allowJs`+`checkJs`), `vite.config.js`, `src/types.d.ts`; full Vite/TS dependency install blocked by npm registry timeout in this environment. No-build static ES module flow remains functional and verified.
2. **Chunk system/greedy meshing/LOD** — **implemented**: 16x16 chunked rendering, greedy meshing for opaque blocks, instanced meshes for transparent blocks, frustum + distance culling, auto/high/low LOD setting, `F5` chunk debug. Remaining: texture atlas and worker meshing (scaffold files added).
3. **Persistence v2 binary/compression** — **implemented**: v3 compact deltas, IndexedDB + localStorage migration/fallback, CCW3 `.freesandbox` binary export/import with gzip when available, format module + tests. Remaining: dedicated chunk-delta binary layout/benchmarks, corruption recovery fuzz tests.
4. **Gameplay** — **implemented**: inventory counts, expanded crafting, drops/pickup, passive mobs, water, simple biomes, small structures, day/night. Remaining: hostile mobs/AI, richer physics, more structures/biomes.
5. **Mod API** — **implemented (safe mode)**: block/recipe registries, event bus, runtime hooks, validated data-pack loader (`loadDataPack`), sandboxed-script guard (`runScript` disabled by design), `window.FreeSandboxModAPI`. Remaining: mod UI/permissions, full versioned data-pack docs.
6. **PWA polish** — **mostly implemented**: manifest/SW cache, update prompt with save-before-reload, install prompt hook/status, online/offline HUD. Remaining: full install UX/offline audit, state-preserving update flow, real mobile device verification.

## Verification

- `node --check` on core modules
- `node --test` (6/6 pass: storage migration, CCW3 format, mod schema)
- Browser smoke (clean SW/cache/IDB): clean boot, no console/boot errors, play world, greedy chunk meshes, biomes/mobs, Mod API data-pack load, sandbox guard

## Notes

- Vite/TypeScript full dependency install is environment-blocked (`npm install` ETIMEDOUT). The app remains fully playable as no-build static ES modules.
- Sandboxed arbitrary JS mods are intentionally disabled; use validated data packs via `FreeSandboxModAPI.loadDataPack`.
- Hard refresh/clear SW after updates (current shell cache is versioned in `sw.js`).
