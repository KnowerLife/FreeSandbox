# Pixel Mobs Design — CubeCraftWorld v134

## Goal
Replace the single placeholder green wandering box with a small cast of distinct pixel-voxel mobs: five peaceful animals and one non-damaging "hostile" slime that hops toward the player. Mobs must read as part of the existing pixel-voxel world and stay cheap enough for the current chunk-streaming performance budget.

## Decisions
- Rendering: hybrid voxel body + pixel-art face sprite on the front face. Bodies are composed of small `THREE.BoxGeometry` parts; faces are small planes with 16×16 `CanvasTexture` generated from ASCII art palettes. All textures use `THREE.NearestFilter`, no mipmaps, no external image files.
- Randomness: mob spawning, turning and hop timing use a seeded RNG derived from world seed + coordinates + spawn sequence. Visual effects and unrelated FX may keep `Math.random()`.
- Scope: no damage, no combat, no mob drops, no taming, no saving mob entities. Mob variety is world flavor and light pressure, not a new progression system.

## Components
### `src/entities/mobDefs.js` (pure, no Three.js)
- Exports `MOB_TYPES`, `mobRng(seed)` and `chooseMobType(biome, rng)`.
- Each definition contains: `id`, `name`, `weight`, `biomes`, `speed`, `turnMin/Max`, `hopChance`, `hopImpulse`, `scale`, `body` part layout, `faces` ASCII patterns and `palette`.
- Roster:
  - `pig` — pink, plains/forest/savanna, slow wander.
  - `cow` — brown with white patches, plains/forest/taiga, slowest.
  - `sheep` — white wool, gray face, plains/taiga/snow/tundra.
  - `chicken` — small yellow/white, fast, frequent hops, plains/forest/savanna.
  - `rabbit` — small gray/white, fast hops, snow/tundra/desert/savanna.
  - `slime` — bright green, swamp/rainforest/forest, hops toward the player within 9 blocks; no damage.

### `src/entities/mobMesh.js` (Three.js)
- Exports `createMobMesh(typeId, THREE?)` and `disposeMobMesh(group)`.
- Builds a `THREE.Group` from cached box geometries and cached pixel textures.
- Adds a front-facing plane with the mob's 16×16 face texture; face plane is parented to the head so it rotates with the body.
- Sets `userData.type`, `userData.parts`, `userData.face`; uses `MeshLambertMaterial` for pixel/flat lighting consistency.
- Textures and box geometries are cached by mob id + part and reused across all mobs of that type; `disposeMobMesh()` only removes the group from the scene and clears the group's material references. The shared cache lives for the lifetime of the page.

### `src/game.js`
- Imports new modules; removes the old inline green mob builder.
- `spawnMob(x, y, z, typeId)` chooses a type if omitted, creates the mesh via factory, and initializes `userData` with `type`, `vy`, `dir`, `turn`, `age`, `speed`, `hop`, `chase` fields.
- `updateMobs(dt)` keeps distance-based despawn and ground snapping, delegates type-specific motion:
  - peaceful mobs wander with seeded turn timers;
  - chicken/rabbit/slime hop on ground contact;
  - slime steers toward the player inside 9 blocks and hops faster there;
  - no player damage or inventory effects.
- Initial spawn: after boot warmup ends, if no mobs exist, spawn 3 near the player on valid solid, non-water surface. Later spawns occur every 6–12 seconds up to `MAX_MOBS = 8`.
- Water/air/leaves are invalid spawn surfaces.

### Versioning and docs
- Bump all `?v=133` imports, cache/title strings and service worker version to v134.
- Add new module files to `sw.js` precache list.
- Update `docs/DEVELOPMENT_PLAN.md` to mention the expanded mob roster and hybrid pixel rendering.

## Data flow
1. `Game.updateMobs()` sees a spawn opportunity and picks a world position.
2. `chooseMobType(biomeAt(x,z,seed), rng)` returns a weighted type id.
3. `createMobMesh(typeId)` returns a blocky `THREE.Group` with pixel textures and face plane.
4. `Game` stores it in `this.mobs` with motion state in `userData`.
5. Each simulation tick updates direction, ground contact, hop velocity and optional slime chase; the renderer draws the group like any other scene object.
6. On despawn/reset/exit, the group is removed and `disposeMobMesh()` releases resources.

## Error handling and edge cases
- Invalid spawn surface (air/water/non-solid) → skip spawn and retry on next timer tick.
- Unknown mob id → factory falls back to `pig` and logs a warning.
- Missing face pattern → factory uses a neutral 16×16 face texture.
- Texture creation is synchronous and small (16×16 canvases); no async asset loading, so no boot race.
- Old saves contain no mob state, so loading/import/reset need no migration.

## Testing
### Node (`node --test`)
- `MOB_TYPES` has exactly the six planned ids with non-empty palettes, faces and positive weights.
- `mobRng(seed)` is deterministic for the same seed and differs for different seeds.
- `chooseMobType()` only returns types whose `biomes` include the given biome (with a valid fallback biome).

### Browser smoke (v134)
- Cold cache, click Play, wait for spawn: no boot error, no console errors.
- At least 3 mobs exist with at least 2 distinct `userData.type` values.
- Every mob group contains a face plane with a `CanvasTexture` using `NearestFilter`.
- Place the player near a slime and verify the slime's horizontal distance decreases over ~2 seconds while it hops (position.y changes).
- Exit/restart still leaves 0 → 2 → 0 live workers.
- HUD remains responsive; no new repeated errors during chunk streaming.

## Acceptance criteria
- Six visually distinct mob types are present in code and can be spawned by type in the browser.
- Mobs have crisp 16×16 pixel faces and blocky pixel-textured bodies; no smooth/blurry sprite filtering.
- Slime follows the player without dealing damage; other mobs wander and hop according to type.
- Performance baseline and worker lifecycle from v133 remain intact.
- All `node --check`, `node --test` and browser smoke checks pass after the v134 version bump.

## Non-goals
- Combat, damage, health, taming, breeding, drops, mob saving, pathfinding beyond ground snapping and simple steering, audio, external art assets.
