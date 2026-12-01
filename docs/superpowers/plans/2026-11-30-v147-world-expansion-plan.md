# v147 World Expansion — Implementation Plan

**Spec:** `docs/superpowers/specs/2026-11-30-v147-world-expansion-design.md`  
**Status:** Approved by user 2026-11-30. Implementation starts at stage 1.  
**Version tag:** `147a` (bump on any source change after first evidence run).

## Ownership

| Owner | Files |
|---|---|
| Lead | `src/core/constants.js`, `src/world/saveFormat.js`, `src/world/storage.js`, `src/engine/protocol.js`, `src/engine/net/*`, `src/game.js`, `src/main.js`, `src/ui/dom.js`, `src/styles.css`, `index.html`, `sw.js`, all `tools/*`, docs/evidence |
| Worker A — world | `src/features/underground/**`, `src/features/settlements/**`, `tests/underground.test.js`, `tests/settlements.test.js` |
| Worker B — avatar/equipment | `src/features/avatar/**`, `src/features/equipment/**`, `tests/equipment.test.js` |
| Worker C — mobs | `src/features/mobs/**`, `tests/mobs.test.js` |

Workers must not edit shared files. They export pure functions and report integration contracts to the lead.

## Stage 1 — Core plumbing

**Artifact:** constants, feature registry, save schema v4 migration, protocol v2.  
**Tasks:**
1. Add `WORLD_MIN_Y=-32`, `WORLD_MAX_Y=24`, keep `WORLD_HEIGHT=24`; section helpers offset by `minY`; add new block ids `deepstone`, `stone_bricks`, `lava`, `torch`, `ladder`, `diamond_ore`.
2. Add `src/features/registry.js` and `context.js`.
3. Add logical save schema v4 migration with v1/v2/v3 fixtures; preserve block coordinates; keep CCW3 container header at 3.
4. Bump protocol version and add signed `y` plus equipment map; keep 20 Hz/degradation rules.
5. Bump cache/import tag `146e → 147a` everywhere.
**Gate:** `node --check` all JS/MJS; `node --test` existing suites pass; `pwa_check` expects `147a`.

## Stage 2 — Underground

**Artifact:** worker-safe underground generator and new atlas textures.  
**Tasks:** layers, caves, tunnels, ores, entrances, static lava hazard; block atlas icons; wire into `generate.js`/chunk worker/mesher/pick/collision.  
**Gate:** `tools/underground_check.mjs` proves deterministic seed, reachable entrances, no floating blocks, negative-y sections; `pixel_texture_check` covers 28 blocks; perf gate unchanged.

## Stage 3 — Settlements

**Artifact:** deterministic hamlet/village/town/city generator with residents/trade/schedules.  
**Tasks:** layout, buildings, roads, LOD, resident descriptors; wire into generate/query paths.  
**Gate:** `tools/settlement_check.mjs` proves type thresholds, no floating blocks, LOD draw-call budget, mobile layout unchanged.

## Stage 4 — Avatar and equipment

**Artifact:** camera toggle, procedural rig, 6 sockets, full RPG rules and UI tab.  
**Tasks:** rig/viewmodel/camera, item registry, durability/repair/enchant/set/weight/XP, equipment UI, server sync on change.  
**Gate:** `tools/equipment_check.mjs` + unit tests; input check includes `V`; mobile layout includes equipment tab.

## Stage 5 — Mobs and bosses

**Artifact:** 12+ mobs, 2 bosses, FSM, spawner, authoritative server integration.  
**Tasks:** defs, FSM, boss phases, resident schedule, drops/XP, entity packets, metrics counters.  
**Gate:** `tools/mob_ai_check.mjs`; boss cycle test; capacity 32/32 @20Hz with tick p95 ≤20 ms.

## Stage 6 — Integration and evidence

**Artifact:** `artifacts/final-evidence.md` with measured values and screenshots.  
**Tasks:** cross-browser smoke, full-feature perf run, PWA/LAN/HTTPS status, screenshots (surface, underground, settlement, third-person, equipment).  
**Gate:** every ACCEPT item in the spec has a named artifact and measured value; no JS errors; user visual confirmation where subjective.

## Failure handling

- One artifact per stage; do not start the next stage before its gate passes.
- Two failures of the same gate on the same cause: stop and revise the design assumption, not the parameter.
- Feature flags allow isolating a regression to one module without reverting unrelated work.
