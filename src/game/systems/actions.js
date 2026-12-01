import * as THREE from 'three';
import { BLOCKS, BLOCK_BY_ID, PLAYER, RECIPES, key, parseKey, chunkCoord, chunkId, CHUNK_SIZE, SECTION_HEIGHT, RENDER_DISTANCE, SIMULATION_DISTANCE, MAX_MOBS, MAX_DROPS, WORLD_HEIGHT, WORLD_MIN_Y, WORLD_MAX_Y, chunkKey, sectionMeshId, sectionsForWorldEdit, worldSectionRange, meshSectionForWorld, worldSectionForMesh, meshJobKey, meshPrefixesForResult } from '../../core/constants.js?v=148a';
import { biomeAt } from '../../world/biomes.js?v=148a';
import { mobRng } from '../../entities/mobDefs.js?v=148a';
import { createMobMesh, disposeMobMesh } from '../../entities/mobMesh.js?v=148a';
import { MOB_ROLES, MOB_BANDS, getMobDef, allMobDefs } from '../../features/mobs/defs.js?v=148a';
import { createMobAI, stepMobAI, damageMob } from '../../features/mobs/fsm.js?v=148a';
import { createBossState, stepBossPhase, bossDrops } from '../../features/mobs/bosses.js?v=148a';
import { canSpawnMob, chooseMobSpawn } from '../../features/mobs/spawner.js?v=148a';
import { stepPlayer } from '../../engine/sim/LocalPlayerSim.js?v=148a';
import { CompatChunk } from '../../engine/voxel/ChunkCompat.js?v=148a';
import { decodeCompactChunkEntries } from '../../net/chunkDecode.js?v=148a';
import { MSG } from '../../engine/protocol.js?v=148a';
import { createInterest } from '../../engine/net/Interest.js?v=148a';
import { tickSurvival, revive, MAX_HEALTH, MAX_HUNGER, MAX_OXYGEN } from '../../engine/sim/Survival.js?v=148a';
import { renderHotbar, renderCrafting, setHud } from '../../ui/dom.js?v=148a';
import { log } from '../../core/log.js?v=148a';
import { msg, formatMessage, contentName, t } from '../../i18n/index.js?v=148a';
import { damageFor, miningSpeedFor } from '../../features/equipment/rules.js?v=148a';

export function pick(game) {
    const aim = (game.pointerLocked || !game.hasMouse) ? game.center : game.mouse;
    game.raycaster.far = 8;
    game.camera.updateMatrixWorld();
    game.raycaster.setFromCamera(aim, game.camera);
    const ray = game.raycaster.ray;
    const o = ray.origin, d = ray.direction;
    if (game.cameraRig?.mode === 'third') {
      const eye = game.getEyePosition();
      o.set(eye.x, eye.y, eye.z);
    }
    let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
    const sx = d.x > 0 ? 1 : d.x < 0 ? -1 : 0;
    const sy = d.y > 0 ? 1 : d.y < 0 ? -1 : 0;
    const sz = d.z > 0 ? 1 : d.z < 0 ? -1 : 0;
    const ax = Math.abs(d.x), ay = Math.abs(d.y), az = Math.abs(d.z);
    const tdx = sx ? 1 / ax : Infinity;
    const tdy = sy ? 1 / ay : Infinity;
    const tdz = sz ? 1 / az : Infinity;
    let tmx = sx > 0 ? (x + 1 - o.x) / ax : sx < 0 ? (o.x - x) / ax : Infinity;
    let tmy = sy > 0 ? (y + 1 - o.y) / ay : sy < 0 ? (o.y - y) / ay : Infinity;
    let tmz = sz > 0 ? (z + 1 - o.z) / az : sz < 0 ? (o.z - z) / az : Infinity;
    let nx = 0, ny = 0, nz = 0;
    if (ax >= ay && ax >= az) nx = -sx;
    else if (ay >= az) ny = -sy;
    else nz = -sz;

    const cm = game.world.chunkManager;
    let chunk = null, chunkCx = NaN, chunkCz = NaN;
    for (let step = 0; step < 96; step++) {
      // Read the dense chunk data instead of blockTypeAt(): the procedural
      // fallback scans a 7x7 tree neighbourhood for every air voxel and caused
      // a 100 ms hitch when the aim ray crossed open sky under 4x throttling.
      const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE);
      let type;
      if (cm?.hasChunk(cx, cz)) {
        if (cx !== chunkCx || cz !== chunkCz) {
          chunk = cm.loaded.get(chunkKey(cx, cz)); chunkCx = cx; chunkCz = cz;
        }
        type = y < (chunk?.minY || 0) ? cm.blockAt(x, y, z) : chunk?.voxel?.get(x, y, z);
      } else {
        type = game.changes?.get(key(x, y, z)) || null;
        if (!type) break; // no mesh exists there, so there is nothing to target
      }
      if (type && type !== 'air' && game.blockById[type]?.solid !== false) {
        const face = { normal: new THREE.Vector3(nx, ny, nz) };
        game.outline.position.set(x + 0.5, y + 0.5, z + 0.5);
        game.outline.visible = true;
        setHud({ target: `${type} (${x}, ${y}, ${z})` });
        return { x, y, z, type, face };
      }
      const t = Math.min(tmx, tmy, tmz);
      if (!Number.isFinite(t) || t > 8) break;
      if (t === tmx) { x += sx; tmx += tdx; nx = -sx; ny = 0; nz = 0; }
      else if (t === tmy) { y += sy; tmy += tdy; nx = 0; ny = -sy; nz = 0; }
      else { z += sz; tmz += tdz; nx = 0; ny = 0; nz = -sz; }
    }
    game.outline.visible = false; setHud({ target: 'No block' }); return null;
  }


export function placeBlock(game) {
    if (game.editCooldown > 0) { log.warn('place.cooldown'); return; }
    const def = game.blockById[game.selected];
    if (def?.placeable === false) {
      log.warn('place.not_placeable', { type: game.selected });
      game.notify('content.placeableNo', { name: contentName('block', def?.id || game.selected) }, 'warn');
      return;
    }
    if ((game.inventory[game.selected] ?? 0) <= 0) {
      log.warn('place.empty', { type: game.selected });
      game.notify('status.noBlockLeft', { name: contentName('block', game.selected) }, 'warn');
      return;
    }
    const hit = game.pick();
    if (!hit || !hit.face) { log.action('place.miss'); return; }
    if (hit.type === 'loot_crate') {
      game.openContainer?.(hit.x, hit.y, hit.z);
      return;
    }
    const { x, y, z } = hit; const n = hit.face.normal;
    const nx = x + Math.round(n.x), ny = y + Math.round(n.y), nz = z + Math.round(n.z);
    const floorY = game.world.minY ?? WORLD_MIN_Y;
    if (ny < floorY || ny >= game.world.height) { log.warn('place.oob', { x:nx,y:ny,z:nz }); return; }
    const k = key(nx, ny, nz);
    if (game.world.blocks.has(k)) { log.warn('place.occupied', { x:nx,y:ny,z:nz }); return; }
    const eye = game.getEyePosition();
    const px = eye.x, py = eye.y, pz = eye.z;
    const minX = Math.floor(px - PLAYER.radius), maxX = Math.floor(px + PLAYER.radius);
    const minY = Math.floor(py - PLAYER.height), maxY = Math.floor(py - 0.1);
    const minZ = Math.floor(pz - PLAYER.radius), maxZ = Math.floor(pz + PLAYER.radius);
    if (nx >= minX && nx <= maxX && ny >= minY && ny <= maxY && nz >= minZ && nz <= maxZ) { log.warn('place.player_collision', { x:nx,y:ny,z:nz }); return; }
    const prev = game.selected;
    if (game.net?.enabled && game.net.client && game.net.mode !== 'loopback') {
      game.net.client.sendEdit({ action: 'place', x: nx, y: ny, z: nz, type: prev });
    } else {
      if (game.net?.client && game.net.mode === 'loopback') game.net.client.sendEdit({ action: 'place', x: nx, y: ny, z: nz, type: prev });
      game.setBlock(nx, ny, nz, prev);
      game.inventory[prev] = Math.max(0, (game.inventory[prev] ?? 0) - 1);
      game.refreshHotbar();
      game.scheduleSave();
    }
    game.audio?.play?.('place');
    game.editCooldown = 0.12;
    log.action('place.ok', { x:nx, y:ny, z:nz, type: prev });
  }


