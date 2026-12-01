import * as THREE from 'three';
import { BLOCKS, BLOCK_BY_ID, PLAYER, RECIPES, key, parseKey, chunkCoord, chunkId, CHUNK_SIZE, SECTION_HEIGHT, RENDER_DISTANCE, SIMULATION_DISTANCE, MAX_MOBS, MAX_DROPS, WORLD_HEIGHT, WORLD_MIN_Y, WORLD_MAX_Y, chunkKey, sectionMeshId, sectionsForWorldEdit, worldSectionRange, meshSectionForWorld, worldSectionForMesh, meshJobKey, meshPrefixesForResult } from '../../core/constants.js?v=148a';
import { buildChunkMeshes } from '../../render/chunkMesher.js?v=148a';
import { setHud } from '../../ui/dom.js?v=148a';
import { log } from '../../core/log.js?v=148a';
import { msg } from '../../i18n/index.js?v=148a';

export function isExposed(game, x, y, z) {
    for (const [dx, dy, dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
      const nt = game.world.blockAt(x + dx, y + dy, z + dz);
      if (!nt) return true;
      const nd = game.blockById[nt];
      if (nd?.solid === false) return true;
      if (nd?.transparent) return true;
    }
    return false;
  }


export function isGreedyType(game, type) {
    const d = game.blockById[type];
    if (!d || d.solid === false || d.transparent) return false;
    const studs = game.settings.studs || 'auto';
    const q = game.settings.qualityResolved || game.settings.quality || 'auto';
    if (studs === 'off') return true;
    if (q === 'low') return true;
    // studs 'on' or auto: greedy by default for perf; stud mode only when explicitly on and fps healthy
    if (studs === 'on') return !!game.lod?.low || (game.fps || 60) < 35;
    return !!game.lod?.low || (game.fps || 60) < 55; // auto prefers greedy unless very smooth
  }


export function isSolidAt(game, x, y, z) {
    const type = game.world.blocks.get(key(x, y, z));
    return !!type && (game.blockById[type]?.solid !== false);
  }

  // v148a collision oracle: air, water and explicitly non-solid blocks never
  // count. world.blockAt() is deterministic even for unloaded chunks, so the
  // safety resolve cannot disagree with the simulation's terrain oracle.

export function isCollisionSolidAt(game, x, y, z) {
    const id = game.world.blockAt(x, y, z);
    return !!id && id !== 'air' && id !== 'water' && game.blockById[id]?.solid !== false;
  }

  // Full player AABB sample: x/z across the radius, y from the feet to the
  // head. The head is exclusive so a voxel exactly at eye level is not hit.

export function resolvePlayerPenetration(game) {
    let safety = 0;
    while (safety < 12 && game.playerCollidesAt(game.playerState.x, game.playerState.y, game.playerState.z)) {
      if (!game.playerCanRiseAt(game.playerState.x, game.playerState.y, game.playerState.z)) break;
      game.playerState.y += 1;
      game.playerState.vy = 0;
      safety++;
    }
    return safety;
  }



export function updateChunks(game, force = false, maxNew = 2) {
    const eye = game.getEyePosition();
    const pcx = Math.floor(eye.x / CHUNK_SIZE);
    const pcz = Math.floor(eye.z / CHUNK_SIZE);
    const rd = game.getRenderDistance();
    const prefetchRd = rd + 2;
    const needed = new Set();
    const toLoad = [];
    const toPrefetch = [];
    const fx = -Math.sin(game.yaw || 0), fz = -Math.cos(game.yaw || 0);
    const fastBoot = game.loadedChunks.size < 1;
    const warmup = !!game._bootWarmup;
    for (let dz = -prefetchRd; dz <= prefetchRd; dz++) for (let dx = -prefetchRd; dx <= prefetchRd; dx++) {
      const distSq = dx*dx + dz*dz;
      const cx = pcx + dx, cz = pcz + dz;
      const ck = chunkKey(cx, cz);
      if (distSq <= (rd + 0.5) * (rd + 0.5)) {
        needed.add(ck);
        if (!game.loadedChunks.has(ck)) {
          const dot = dx * fx + dz * fz;
          const score = distSq - dot * 2;
          toLoad.push({cx,cz,dist:distSq,score});
        }
      } else if (!warmup && distSq <= (prefetchRd + 0.5) * (prefetchRd + 0.5)) {
        if (!game.world.chunkManager.hasChunk(cx, cz) && !game.world.chunkManager.isPending(cx, cz)) {
          const dot = dx * fx + dz * fz;
          toPrefetch.push({cx,cz,dist:distSq,score:distSq - dot * 2});
        }
      }
    }
    toLoad.sort((a,b)=>a.score-b.score);
    toPrefetch.sort((a,b)=>a.score-b.score);

    const fps = game.fps || 60;
    // During boot request the whole spawn area at once. Workers queue the
    // generation, and onLoaded builds each mesh the moment its data arrives.
    const budget = (game._bootWarmup || fastBoot)
      ? Math.min(toLoad.length, 9)
      : (fps < 45 ? 1 : (force ? Math.min(toLoad.length, 2) : Math.max(1, maxNew)));
    let built = 0;
    for (let i=0; i<toLoad.length && built<budget; i++) {
      const {cx,cz} = toLoad[i];
      if (!game.world.chunkManager.hasChunk(cx, cz)) {
        // Always request full chunks. Surface-only boot chunks used to be
        // generated twice (partial then full) once warmup finished.
        game.world.chunkManager.requestChunk(cx, cz, { minY: WORLD_MIN_Y });
        continue;
      }
      game.loadedChunks.add(chunkKey(cx,cz));
      game.buildChunkMeshesFor(cx, cz);
      built++;
    }
    if (game.loadedChunks.size > 0) game.removeBootPlaceholder();
    if (!warmup) {
      const prefetchBudget = (game.fps || 60) < 35 ? 1 : 2;
      for (let i=0, prefetched=0; i<toPrefetch.length && prefetched < prefetchBudget; i++) {
        const {cx,cz} = toPrefetch[i];
        game.world.chunkManager.requestChunk(cx, cz, { minY: WORLD_MIN_Y });
        prefetched++;
      }
    }
    if (warmup && game.loadedChunks.size >= 9) {
      // Chunks are now always meshed at full (visible) detail the moment they
      // arrive, so there is no surface-only upgrade pass to run here.
      game._bootWarmup = false;
      game.scheduleSave();
    }
    if (!warmup) {
      let unloaded = 0;
      for (const ck of Array.from(game.loadedChunks)) {
        if (needed.has(ck)) continue;
        const [cx,cz] = ck.split(',').map(Number);
        game.unloadChunk(cx, cz);
        if (++unloaded >= 2) break;
      }
      // keep data cache bounded
      if (game.world.chunkManager.loaded.size > 220) {
        const keep = new Set(needed);
        for (const [ck] of game.world.chunkManager.loaded) {
          if (keep.has(ck)) continue;
          game.world.chunkManager.loaded.delete(ck);
          if (game.world.chunkManager.loaded.size <= 180) break;
        }
      }
    }
  }


export function getRenderDistance(game) {
    const loaded = game.loadedChunks?.size || 0;
    if (loaded < 5) return 1;
    if (loaded < 13) return 2;
    const user = Math.max(1, Math.min(8, Number(game.settings.viewDistance ?? RENDER_DISTANCE) || RENDER_DISTANCE));
    const q = game.settings.qualityResolved || game.settings.quality || 'auto';
    let base = game.settings.lod === 'low' || game.lod.low ? Math.max(1, user - 1) : user;
    if (q === 'low') base = Math.min(base, 3);
    if (q === 'medium') base = Math.min(base, 5);
    if (game.settings.lod === 'high' && q === 'high') base = Math.min(8, base + 1);
    const fps = game.fps || 60;
    if (fps < 25) base = Math.max(1, base - 2);
    else if (fps < 35) base = Math.max(1, base - 1);
    if (loaded < 25) base = Math.min(base, 2);
    return base;
  }


export function onChunkLoaded(game, cx, cz) {
    if (!game.camera || !game.loadedChunks) return;
    const ck = chunkKey(cx, cz);
    const eye = game.getEyePosition();
    const pcx = Math.floor(eye.x / CHUNK_SIZE);
    const pcz = Math.floor(eye.z / CHUNK_SIZE);
    const dx = cx - pcx, dz = cz - pcz;
    const rd = Math.max(2, game.getRenderDistance() + 1);
    if (dx * dx + dz * dz > rd * rd) return; // prefetch: keep data, skip mesh for now
    if (!game.loadedChunks.has(ck)) {
      game.loadedChunks.add(ck);
      game.buildChunkMeshesFor(cx, cz);
      game.removeBootPlaceholder();
    }
  }

export function buildChunkMeshesFor(game, cx, cz) {
    const ck = chunkKey(cx, cz);
    const cache = game.chunkMeshCache?.get(ck);
    if (cache && cache.size) {
      for (const [id, entry] of cache) {
        if (game.instanced.has(id)) continue;
        game.scene.add(entry.mesh);
        game.instanced.set(id, entry);
      }
      game.chunkMeshCache.delete(ck);
      return;
    }
    if (game.isGreedyMode()) {
      game.enqueueGreedyMesh(cx, cz);
    } else {
      game.rebuildStudChunk(cx, cz);
    }
  }


export function rebuildStudChunk(game, cx, cz) {
    const cc = chunkKey(cx, cz);
    game.invalidateChunkMeshCache(cc);
    // Greedy section meshes use `${cx},${cz}:sN:type`, while stud meshes use
    // `${cx},${cz}:type`. Removing only the stud ids left the greedy quads on
    // screen after an edit, so the broken block's texture stayed visible.
    removeChunkMeshes(game, cx, cz);
    const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE, x1 = x0 + CHUNK_SIZE, z1 = z0 + CHUNK_SIZE;
    const minY = game.visibleMinY(cx, cz);
    const eye = game.getEyePosition();
    const px = eye.x, pz = eye.z;
    const ccx = cx * CHUNK_SIZE + CHUNK_SIZE / 2, ccz = cz * CHUNK_SIZE + CHUNK_SIZE / 2;
    const far = Math.hypot(ccx - px, ccz - pz) > 24; // far chunks: only top surface for perf
    const dummy = new THREE.Object3D();
    for (const b of game.blocks) {
      if (b.transparent || b.solid === false) continue;
      const entries = [];
      for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) for (let y = minY; y < game.world.height; y++) {
        const t = game.world.blockAt(x, y, z);
        if (t !== b.id) continue;
        if (far) {
          // topmost/exposed-up only for far chunks
          const above = game.world.blockAt(x, y + 1, z);
          if (above && game.blockById[above]?.solid !== false && !game.blockById[above]?.transparent) continue;
        } else if (!game.isExposed(x, y, z)) continue;
        entries.push([x, y, z]);
      }
      if (!entries.length) continue;
      const mat = game.materials.get(b.id);
      const material = Array.isArray(mat) ? mat : mat;
      const mesh = new THREE.InstancedMesh(game.blockGeo, material, entries.length);
      mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
      mesh.userData.type = b.id; mesh.userData.chunk = [cx, cz]; mesh.userData.entries = entries;
      let minYY = Infinity, maxYY = -Infinity;
      for (let i = 0; i < entries.length; i++) {
        const [x, y, z] = entries[i];
        if (y < minYY) minYY = y; if (y > maxYY) maxYY = y;
        dummy.position.set(x + 0.5, y + 0.5, z + 0.5); dummy.rotation.set(0,0,0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = true;
      const cy = (minYY + maxYY + 1) / 2; const hy = Math.max(1, (maxYY - minYY + 1) / 2);
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx * CHUNK_SIZE + CHUNK_SIZE / 2, cy, cz * CHUNK_SIZE + CHUNK_SIZE / 2), Math.sqrt((CHUNK_SIZE / 2) ** 2 + hy * hy + (CHUNK_SIZE / 2) ** 2) + 0.8);
      mesh.renderOrder = game.renderOrderFor(b.id);
      game.scene.add(mesh);
      game.instanced.set(chunkId(cx, cz, b.id), { mesh, entries });
    }
    for (const b of game.blocks) {
      if (!b.transparent && b.solid !== false) continue;
      game.rebuildNonGreedyChunkType(cx, cz, b.id);
    }
  }


export function enqueueGreedyMesh(game, cx, cz, opts = {}) {
    game.initMeshWorker();
    const worldSy = Number.isInteger(opts.worldSy) ? opts.worldSy : null;
    const meshSy = Number.isInteger(opts.meshSy) ? opts.meshSy
      : (worldSy == null ? null : meshSectionForWorld(worldSy));
    const key = meshJobKey(cx, cz, meshSy);
    game._meshRetry = game._meshRetry || new Map();
    if (game.meshPending.has(key)) return;
    if (!game.meshWorker) {
      // The sync path is the stud mesher; calling enqueueGreedyMesh again here
      // used to recurse forever when the worker could not be created.
      game._meshRetry.delete(key);
      game.rebuildStudChunk(cx, cz);
      return;
    }
    const pendingLimit = (game.fps || 60) < 35 ? 2 : (game._bootWarmup ? 3 : 6);
    if ((game.meshPending?.size || 0) >= pendingLimit) { game.noteMeshRetry(cx, cz, meshSy, worldSy); return; }
    game._meshRetry.delete(key);
    const chunk = game.world.chunkManager.getChunk(cx, cz, WORLD_MIN_Y, false);
    if (!chunk) { game.noteMeshRetry(cx, cz, meshSy, worldSy); return; } // worker still generating
    const dataMinY = chunk.voxel?.minY ?? game.world.minY ?? WORLD_MIN_Y;
    const visible = Math.max(dataMinY, game.visibleMinY(cx, cz));
    let y0 = visible, y1 = game.world.height;
    if (worldSy != null) {
      const valid = worldSectionRange(dataMinY, game.world.maxY ?? WORLD_MAX_Y, SECTION_HEIGHT);
      if (!valid.includes(worldSy)) return;
      const bandY0 = worldSy * SECTION_HEIGHT;
      const bandY1 = Math.min(game.world.height, bandY0 + SECTION_HEIGHT);
      if (bandY1 <= visible) return; // hidden deep band: remesh on descent
      y0 = Math.max(bandY0, visible); y1 = bandY1;
    }
    // Full detail on first mesh: a partial surface mesh followed by a second
    // full remesh produced a visible pop and doubled work during boot.
    const surfaceOnly = false;
    // The mesher needs the real voxels just outside this chunk: wrapping them
    // to the local array hides edge faces and breaks picking at chunk borders.
    // Generated neighbours come from the seed in the worker; only edited edge
    // voxels need to be sent explicitly.
    const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
    const edgeOverrides = [];
    for (const [k, v] of game.changes) {
      const [x, , z] = k.split(',').map(Number);
      const near = x >= x0 - 1 && x <= x0 + CHUNK_SIZE && z >= z0 - 1 && z <= z0 + CHUNK_SIZE;
      const outside = x < x0 || x >= x0 + CHUNK_SIZE || z < z0 || z >= z0 + CHUNK_SIZE;
      if (near && outside) edgeOverrides.push([k, v]);
    }
    const id = ++game.meshWorkerReq;
    const version = meshSy == null ? (game._meshGlobalVersion || 0) : (game._meshVersions.get(key) || 0);
    game.meshPending.add(key);
    game.meshWorkerQueue.set(id, { surfaceOnly, sy: meshSy, worldSy, key, version, y0, y1, cb: opts.cb });
    // Prefer dense voxel payload (transferable) for hot path; fallback to entries.
    const transfers = [];
    const payload = { id, cx, cz, seed: game.seed, height: game.world.height, greedy: true, minY: dataMinY, visibleMinY: y0, surfaceOnly, edgeOverrides };
    if (worldSy != null) { payload.y0 = y0; payload.y1 = y1; payload.sy = meshSy; }
    if (chunk?.voxel?.data && chunk.voxel.palette) {
      const dense = {
        size: chunk.size,
        height: chunk.height,
        minY: chunk.voxel.minY,
        palette: chunk.voxel.palette,
        data: chunk.voxel.data.slice(), // transferable copy
        deepData: chunk.voxel.deepData.slice(),
      };
      payload.dense = dense;
      transfers.push(dense.data.buffer, dense.deepData.buffer);
    } else {
      payload.blocksArr = chunk.toEntries ? chunk.toEntries() : Array.from(chunk.blocks.entries());
    }
    game.meshWorker.postMessage(payload, transfers);
  }


export function isGreedyMode(game) {
    const studs = game.settings.studs || 'off';
    if (studs === 'on') return !!game._bootWarmup || (game.fps || 60) < 30;
    return true; // pixel default: always greedy for perf
  }


export function removeBootPlaceholder(game) {
    if (!game.bootPlaceholder) return;
    game.scene.remove(game.bootPlaceholder);
    game.bootPlaceholder.geometry?.dispose?.();
    game.bootPlaceholder.material?.dispose?.();
    game.bootPlaceholder = null;
  }


export function initMeshWorker(game) {
    if (game.meshWorker) return;
    game.meshWorkerReq = 0;
    game.meshWorkerQueue = new Map();
    game.meshPending = new Set(); // job keys: `cx,cz` for full, `cx,cz:sN` for a section
    game._meshVersions = new Map();
    game._meshGlobalVersion = 0;
    try {
      game.meshWorker = new Worker(new URL('../../render/meshWorker.js?v=148a', import.meta.url), { type: 'module' });
      game.meshWorker.onmessage = (e) => {
        const { id, ok, cx, cz, result, sy } = e.data || {};
        const ck = chunkKey(cx, cz);
        const job = game.meshWorkerQueue.get(id);
        game.meshWorkerQueue.delete(id);
        const meshSection = Number.isInteger(job?.sy) ? job.sy : null; // worker band u0..u6
        const worldSection = Number.isInteger(job?.worldSy) ? job.worldSy : null;
        game.meshPending.delete(meshJobKey(cx, cz, meshSection));
        if (!ok || !game.loadedChunks.has(ck)) return;
        // Results produced before an edit land after it; drop them and retry
        // with fresh chunk data instead of flashing a stale section.
        if (job) {
          const current = meshSection == null ? (game._meshGlobalVersion || 0) : (game._meshVersions.get(job.key) || 0);
          if (job.version !== current) { game.noteMeshRetry(cx, cz, meshSection, worldSection); return; }
        }
        game.applyGreedyResult(cx, cz, result, { sy: worldSection });
        if (typeof job?.cb === 'function') job.cb();
      };
    } catch (_) { game.meshWorker = null; }
  }

export function removeChunkMeshes(game, cx, cz, prefixes = `${chunkKey(cx, cz)}:`) {
    const list = Array.isArray(prefixes) ? prefixes : [prefixes];
    for (const [id, old] of Array.from(game.instanced.entries())) {
      if (!list.some((prefix) => id.startsWith(prefix))) continue;
      game.scene.remove(old.mesh);
      old.mesh.geometry?.dispose?.();
      old.mesh.dispose?.();
      game.instanced.delete(id);
    }
  }


export function applyGreedyResult(game, cx, cz, result, opts = {}) {
    const ck = chunkKey(cx, cz);
    const sy = Number.isInteger(opts.sy) ? opts.sy : null;
    // A section job replaces only its own 8-block band; other bands stay live.
    // Full-chunk meshes use the reserved section id `s-1` and cover every band,
    // so they must be purged before any section result is installed. Otherwise
    // an edit leaves the old full mesh (and the broken block's texture) on screen.
    const prefixes = meshPrefixesForResult(cx, cz, sy);
    removeChunkMeshes(game, cx, cz, prefixes);
    const bucket = game.chunkMeshCache?.get(ck);
    if (bucket) {
      for (const [id, entry] of Array.from(bucket.entries())) {
        if (!prefixes.some((prefix) => id.startsWith(prefix))) continue;
        entry.mesh?.geometry?.dispose?.();
        entry.mesh?.dispose?.();
        bucket.delete(id);
      }
      if (!bucket.size) game.chunkMeshCache.delete(ck);
    }
    for (const [type, data] of Object.entries(result || {})) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(data.pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(data.norm, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2));
      geo.setIndex(new THREE.BufferAttribute(data.idx, 1));
      // The face rows are selected in the material shader from vertex normals,
      // so geometry groups would only split one mesh into three draw calls.
      geo.computeBoundingSphere();
      const mat = game.materials.get(type);
      const mesh = new THREE.Mesh(geo, Array.isArray(mat) ? mat[0] : mat);
      // Greedy geo is already in world space (mesh at origin). Mirror the
      // geometry sphere onto the mesh so distance/frustum culling and pick()
      // actually skip off-screen chunks instead of raycasting every chunk.
      mesh.boundingSphere = geo.boundingSphere;
      mesh.userData.type = type; mesh.userData.chunk = [cx, cz];
      mesh.userData.greedy = true; mesh.userData.section = sy;
      mesh.frustumCulled = true;
      mesh.renderOrder = game.renderOrderFor(type);
      game.scene.add(mesh);
      game.instanced.set(sectionMeshId(cx, cz, sy == null ? -1 : sy, type), { mesh, entries: [], greedy: true });
    }
  }


export function processDeferredChunkBuild(game, budget = 1) {
    const q = game._deferredChunkBuilds;
    if (!q || !q.length) return 0;
    let done = 0;
    while (q.length && done < budget && (game.meshPending?.size || 0) < 4) {
      const job = q.shift();
      if (!job) break;
      const ck = chunkKey(job.cx, job.cz);
      if (!game.loadedChunks?.has(ck)) continue;
      game.enqueueGreedyMesh(job.cx, job.cz, job.opts || {});
      done++;
    }
    return done;
  }

export function unloadChunk(game, cx, cz) {
    const ck = chunkKey(cx, cz);
    const cache = game.chunkMeshCache || (game.chunkMeshCache = new Map());
    const bucket = cache.get(ck) || new Map();
    const prefix = `${ck}:`;
    for (const [id, old] of Array.from(game.instanced.entries())) {
      if (!id.startsWith(prefix)) continue;
      game.scene.remove(old.mesh);
      old.mesh?.geometry?.dispose?.();
      old.mesh?.dispose?.();
      bucket.set(id, old);
      game.instanced.delete(id);
    }
    if (bucket.size) cache.set(ck, bucket); else cache.delete(ck);
    game.loadedChunks.delete(ck);
  }


export function updateVisibility(game) {
    if (!game.visibility || !game.camera) return;
    const fog = Math.max(30, game.settings.fog + (game.lod.low ? -10 : 10));
    game.visibility.update(game.instanced, game.camera, { fog, low: game.lod.low, cameraFar: game.camera.far });
  }

  // Kept for existing tests/callers; the render loop now calls the culling
  // update after the final camera pose instead of gating it by FPS.

export function updateChunkVisibility(game) {
    return updateVisibility(game);
  }

export function markChunkDirtyForBlock(game, x, y, z) {
    const [cx, cz] = chunkCoord(x, z);
    // The y=0 placeholder used to remesh only the surface section, leaving
    // edits in caves and upper sections visually stale.
    // Ensure the chunk is considered loaded before scheduling the rebuild.
    game.loadedChunks.add(chunkKey(cx, cz));
    game.refreshNeighborhood(x, y, z);
  }

  // Compact, stable shape for prediction snapshots. Server snapshots carry the
  // same position/velocity/orientation fields, so reconciliation compares equal
  // keys instead of flagging a permanent correction on `onGround`.

