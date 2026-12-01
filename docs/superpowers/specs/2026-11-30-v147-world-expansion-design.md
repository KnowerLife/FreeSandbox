# v147 World Expansion — Design Spec

**Date:** 2026-11-30  
**Status:** Designed, awaiting user spec review. No implementation code has been written.  
**Supersedes:** v146 final tag `146e`.

## 1. Contract

| Field | Value |
|---|---|
| DELIVERABLE | Playable v147 browser game with deeper world, procedural settlements, visible avatar + full RPG equipment, and 12+ new mobs including 2 bosses, all preserving v146 gates. |
| RUNTIME | Static no-build ES modules + vendored Three.js in the browser; Node authoritative WebSocket server; Python static HTTP server. No npm/build tooling. |
| SCOPE-IN | (1) underground layers y=-32..24 with ores/hazards/entrances; (2) hamlets→villages→towns→cities with districts, roads, residents, trading and schedules; (3) toggleable first/third-person procedural avatar with 6 equipment sockets; (4) full RPG equipment: tiers, durability, repair, enchantments, set bonuses, weight, XP/levels; (5) 12+ new mobs + 2 bosses with FSM AI and drops; (6) server-authoritative multiplayer for new entity/equipment data; (7) save schema v4 migration and regression tests. |
| SCOPE-OUT | Public hosting/tunnels/router forwarding; new build tooling or npm installs; external generated 3D assets; raid/wave events; full fluid simulation for lava; Safari/real-device manual certification. |
| ACCEPT | All v146 gates hold: syntax clean; `node --test` 100% pass; main-thread work p95 ≤ 33.3 ms and median ≤ 25 ms under 4× CPU throttle; 32 clients @ 20 Hz with tick p95 ≤ 20 ms; 0 JS errors; pixel texture check passes for every block/icon; mobile layout 49/49 equivalent; deterministic seed and save round-trip for new systems. |
| BUDGET | No new dependencies. Draw calls and visible sections must stay within the v146 measured envelope (`~22` draw calls, `~20` visible sections in the quiet scene). New heavy systems are feature-flagged and LOD-limited. |

## 2. Decisions confirmed with user

1. All four requested modules are delivered together as one program with staged gates.
2. Camera is a toggle: first person remains default; third person shows the full avatar. Key `V` plus a HUD button.
3. “Underground world” means deeper layers in the current world, not a separate dimension.
4. Settlements include villages, small towns, full cities with districts, residents, simple trading and NPC schedules.
5. Equipment is full RPG, not cosmetic-only.
6. Mobs: 12+ new types including 2 bosses. No raids/waves in this version.
7. v146 performance and capacity gates remain mandatory.
8. Architecture: modular features on top of the existing core, not an ECS rewrite or total generator rewrite.

## 3. Architecture

### 3.1 Module layout

```text
src/features/
  registry.js          # init/update/render/onSave/onLoad hooks
  context.js           # seed, RNG, world query, inventory, event contracts
  underground/
    layers.js          # y bands, cave/tunnel/ore functions, entrance placement
    blocks.js          # new block definitions
  settlements/
    layout.js          # cell -> settlement type/districts/lots/roads
    buildings.js       # pure block query for houses/wells/lights
    residents.js       # spawn descriptors, trade tables, schedules
  avatar/
    rig.js             # procedural pixel rig + sockets
    camera.js          # first/third-person controller
    viewmodel.js       # first-person hands/tool
  equipment/
    items.js           # item registry, tiers, stats, durability, enchant defs
    rules.js           # equip, repair, enchant, set bonus, weight, XP/level
    ui.js              # inventory tab, slots, stats, compare, actions
  mobs/
    defs.js            # 12+ new mob records + 2 bosses
    fsm.js             # shared AI state machine
    bosses.js          # phase/telegraph logic
    spawner.js         # biome/depth/time/distance spawn rules
```

`src/game.js` remains the orchestrator. It instantiates the registry, passes a single context object, and routes save/load/render/update events. Existing files under `src/world`, `src/render`, `src/entities`, `src/ui` are extended through narrow adapters rather than replaced.

### 3.2 Data flow

```text
seed/time/player position
  -> WorldGenContext
  -> underground.query(x,y,z) / settlement.query(x,y,z)
  -> chunk worker -> mesher -> sections
  -> renderer with existing SectionVisibility frustum/distance culling + settlement LOD

inventory/equipment state
  -> EquipmentRules (pure)
  -> avatar sockets + first-person viewmodel + UI stats
  -> player state -> protocol on change only

mob registry + spawner
  -> server authoritative AI
  -> entity packets -> client interpolation -> mobMesh/rig
```

### 3.3 Feature flags

`FeatureFlags` lives in `src/features/registry.js` and exposes `underground`, `settlements`, `avatar`, `equipment`, `mobs`, and `bosses`. Tests can disable any subset. Production defaults all on. Perf harnesses use the quiet scene with flags as in v146, plus a new full-feature scene that must still meet the accepted work-ms gate.

## 4. World and generation

### 4.1 Depth model

- Add `WORLD_MIN_Y = -32`; keep `WORLD_TOP_Y = 24`.
- `WORLD_HEIGHT` stays `24` as the legacy surface-top alias to avoid breaking existing callers.
- Section index: `Math.floor((y - WORLD_MIN_Y) / SECTION_HEIGHT)` with `SECTION_HEIGHT = 8`.
- Update chunk generation, chunk worker, mesher, visibility, DDA pick, collision bounds, save validation and server coordinate validation for negative `y`.
- The player spawns on the surface as before; underground is reached through generated shafts/cave mouths.

### 4.2 Underground layers

| Band | Y range | Content |
|---|---|---|
| surface | 0..24 | unchanged surface biomes, entrances, village foundations |
| shallow | -1..-12 | wider caves, coal/iron, abandoned mine shafts |
| deep | -13..-24 | tunnels, gold/iron, cave mobs, ruined corridors |
| core | -25..-32 | diamond ore, lava pockets, boss arena for `deep_guardian` |

Generation is pure and worker-safe: `isUndergroundCaveAt`, `undergroundBlockAt`, `oreAtDepth`, `entranceAt`. New block ids: `deepstone`, `stone_bricks`, `lava`, `torch`, `ladder`, `diamond_ore`. Lava is a static damaging block in this version; it does not flow.

### 4.3 Settlements

- Settlement cell size: 64×64 world blocks. `settlementAt(cx, cz, seed)` uses the existing deterministic hash pattern.
- Type thresholds: roll `<0.25` hamlet, `<0.5` village, `<0.75` town, else city.
- Cities contain 2–4 districts with 2–3 building levels, roads, wells, lamps and market squares.
- Pure functions: `isInsideSettlementFootprint`, `settlementBlockAt`, `settlementResidentAt`.
- Buildings snap to terrain; no floating blocks. Water/ocean cells are skipped.
- LOD: settlements farther than 2 chunks from the player render only foundations/silhouettes; full interiors are generated within 2 chunks.
- Residents are spawn descriptors consumed by the mob system. Trade tables use existing resources plus `diamond`; schedules are day/night position targets (`market`, `home`, `guard`).

### 4.4 Save and protocol

- Logical save schema becomes 4: `{ version: 4, minY: -32, maxY: 24, changes, inventory, equipment, xp, level, settlementOverrides }`. The CCW3 binary container header stays at container version 3; only the JSON schema version advances from v3 to v4.
- Migration from schema 1/2/3: block coordinates are unchanged; `minY/maxY`, equipment defaults, `xp/level` defaults and settlement overrides are added. No coordinate shift.
- Protocol version becomes 2. Entity packets carry `mobType`, `aiState`, `y` as a signed value, and an `equipment` map of item ids. Equipment is sent on change only, not every tick.
- `/health` and `/metrics` gain counters for active mobs, bosses, residents and underground-loaded sections. v146 capacity limits remain.

## 5. Avatar, camera and equipment

### 5.1 Camera and rig

- Key `V` and a HUD button toggle first/third person; the choice persists in settings.
- Third-person camera distance `4.2`, raycast collision against solid voxels, smoothed follow, crosshair switches to a world-space reticle.
- First-person hands/tool overlay remains the default; the full body is hidden except the held weapon/tool.
- Avatar rig is built from procedural boxes using the same 16×16 pixel palette as blocks. Sockets: `head`, `chest`, `legs`, `feet`, `weapon`, `tool`.
- Remote players use the same rig; equipment updates only on change.

### 5.2 Item registry and tiers

Items are separate from block ids and have generated 16×16 pixel icons through the same atlas pipeline. Tiers and requirements:

| Tier | Level requirement | Base durability | Enchant slots |
|---|---|---|---|
| wood | 1 | 40 | 1 |
| stone | 2 | 80 | 1 |
| iron | 4 | 150 | 2 |
| gold | 6 | 100 | 2 |
| diamond | 8 | 300 | 3 |

Slots: `head`, `chest`, `legs`, `feet`, `weapon`, `tool`. New resources: `diamond` item from `diamond_ore`. Armor pieces provide defense; weapon provides damage; tool provides mining speed. Each tier has one set id, so matching pieces activate set bonuses.

### 5.3 RPG rules

- XP: mining, crafting and kills grant XP. `level = 1 + floor(sqrt(xp / 100))`. Explicit thresholds: level 2 at 100 XP, 3 at 400, 4 at 900, 6 at 2500, 8 at 4900.
- Durability: each successful hit or mined block costs 1; `unbreaking` reduces cost by 1 with probability `0.2 * level`.
- Repair: `ceil(maxDurability * 0.1)` of the tier resource restores full durability at a crafting bench. Gold uses `diamond` as repair resource.
- Enchantments: `sharpness` (+1 damage/level), `efficiency` (+15% mining speed/level), `protection` (+1 defense/level), `unbreaking` as above. Each enchant has max level 3 and consumes resources plus XP.
- Set bonuses: 2 matching pieces give +10% move speed; 4 pieces give +15% damage reduction.
- Weight: each item has a weight; total weight multiplies movement speed by `1 - min(0.3, totalWeight / 200)`.
- All rules are pure functions in `equipment/rules.js` and unit-tested without DOM/THREE.

### 5.4 UI

A new `Equipment` tab is added to the existing inventory modal. It shows 6 slots, item tooltips, total stats, weight, set progress, repair and enchant buttons, and level requirement warnings. The block hotbar and crafting tab remain unchanged. Touch targets follow the existing mobile rules; no overlapping panels in portrait or landscape.

## 6. Mobs, AI and bosses

### 6.1 New mob records

Existing `pig`, `cow`, `sheep` remain. Add 12+ new types:

- passive: `rabbit`, `chicken`, `horse`
- neutral: `wolf`, `bear`, `fox`
- hostile: `zombie`, `skeleton`, `spider`
- underground: `bat`, `cave_slime`, `cave_spider`
- night: `wraith`
- bosses: `deep_guardian` (core layer), `ruin_king` (city district)

Each record defines biome, band, active time, speed, turn rates, chase radius, damage, health, XP, drops and procedural pixel body parts, following the current `mobDefs.js` shape.

### 6.2 FSM

Shared states: `idle → wander → alert → chase → attack → flee/return`. Hostile mobs use line-of-sight and distance; passive mobs flee after damage; traders use `schedule` instead of combat. Steering is simple seek/avoid with jump support. Spawn rules reject solid cells, water cells and settlement interiors unless the record is a resident or underground mob.

### 6.3 Bosses

Two bosses with 2–3 phases. Attacks are telegraphed for 0.6–1.0 s (visual marker + audio cue), then resolve. `deep_guardian` guards the core diamond chamber; `ruin_king` spawns in city district ruins. Drops include diamond gear, enchant resources and large XP. No raid/wave system is included.

### 6.4 Multiplayer

The authoritative server owns spawn, AI ticks, damage, drops and experience. Clients interpolate entity transforms from snapshots. Mob defs and equipment rules are pure modules imported by both Node and the browser. Snapshot degradation from v146 stays: 20 Hz normally, 10 Hz when `bufferedAmount > 256 KB`. `MAX_CLIENTS=32`, `MAX_SUBS=64`, adaptive `MAX_ENTITY_UPDATES` unchanged.

## 7. Verification plan

| Stage | Artifact | Gate |
|---|---|---|
| 0 | this spec | no placeholders, user approval |
| 1 | core plumbing | `node --check` clean; save v1/v2/v3→v4 round-trip test |
| 2 | underground | deterministic generation, reachable entrances, no floating blocks, pixel check includes new blocks |
| 3 | settlements | deterministic layout, no floating blocks, LOD draw-call budget, mobile layout |
| 4 | avatar/equipment | equip/unequip, durability, repair, enchant, set bonus, weight, XP tests; camera toggle input test |
| 5 | mobs/bosses | FSM tests, boss cycle test, spawn rule tests, capacity check 32/32 |
| 6 | integration | cross-browser smoke, full-feature perf run, evidence log |

New tools: `tools/underground_check.mjs`, `tools/settlement_check.mjs`, `tools/equipment_check.mjs`, `tools/mob_ai_check.mjs`. Extended tools: `pixel_texture_check`, `perf_budget_check`, `net_capacity_check`, `pwa_check`, `mobile_layout_check`, `block_break_check`.

Version tag for the first implementation pass is `147a`. Any source change after the first evidence run bumps it to `147b`, and so on.

## 8. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Save v1 migration breaks worlds | pure migration test with fixtures; old block `y` unchanged |
| Cities/mobs exceed frame budget | feature flags, LOD, entity caps, perf gate after each stage |
| Texture count grows and loses pixel identity | all new blocks/icons go through the same 16×16 nearest atlas; `pixel_texture_check` extended |
| Server authority drifts from client | shared pure defs/rules; protocol version bump; capacity test |
| Mobile UI crowded by equipment tab | new tab instead of new overlay; reuse existing modal scroll containers |
| Scope creep into raids/fluids/public hosting | explicit SCOPE-OUT restated at each stage gate |

## 9. Acceptance evidence

At completion, produce `artifacts/final-evidence.md` linking:

- spec and phase gates;
- save migration fixture result;
- underground and settlement deterministic report JSON;
- equipment/mob/boss unit test output;
- pixel texture and PWA check output;
- perf JSON with p50/p95 work and draw calls;
- capacity JSON with 32/32 clients and tick p95;
- mobile/input/firefox smoke logs;
- screenshots of surface, underground, settlement, third-person avatar and equipment UI.

Task is not called done until every ACCEPT line has a named artifact and measured value.
