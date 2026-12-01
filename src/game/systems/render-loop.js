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
import { extraStructureAnchor, extraStructureKindAt } from '../../world/structures.js?v=148a';

export function updateMinimap(game) {
    const canvas = document.getElementById('minimap');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    const eye = game.getEyePosition();
    const px = eye.x, pz = eye.z;
    const scale = 1.5;
    const halfW = w / 2, halfH = h / 2;
    ctx.clearRect(0, 0, w, h);
    const cmap = { ocean:'#2d6fa3', beach:'#d7c27a', desert:'#d4b45a', plains:'#74c653', forest:'#2f7d32', taiga:'#4f7a5a', snow:'#e6edf5', mountain:'#8b949e', savanna:'#b7a44a', swamp:'#5f7a3a' };
    game._minimapBiomeCache = game._minimapBiomeCache || new Map();
    const step = 4;
    for (let sy = 0; sy < h; sy += step) {
      for (let sx = 0; sx < w; sx += step) {
        const wx = px + (sx - halfW) * scale;
        const wz = pz + (sy - halfH) * scale;
        const bx = Math.floor(wx / 4), bz = Math.floor(wz / 4);
        const ck = bx + ',' + bz;
        let col = game._minimapBiomeCache.get(ck);
        if (!col) {
          const biome = game.getBiomeAt(bx * 4, bz * 4);
          col = cmap[biome] || '#74c653';
          game._minimapBiomeCache.set(ck, col);
          if (game._minimapBiomeCache.size > 4096) game._minimapBiomeCache.delete(game._minimapBiomeCache.keys().next().value);
        }
        ctx.fillStyle = col;
        ctx.fillRect(sx, sy, step, step);
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2; ctx.beginPath();
    let started = false;
    for (const pt of game.pathTrail || []) {
      const sx = halfW + (pt.x - px) / scale;
      const sy = halfH + (pt.z - pz) / scale;
      if (sx < -10 || sy < -10 || sx > w + 10 || sy > h + 10) { started = false; continue; }
      if (!started) { ctx.moveTo(sx, sy); started = true; } else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    // Simple POI markers for nearby extra structures.
    try {
      const cell = 24;
      const pcx = Math.floor(px / cell), pcz = Math.floor(pz / cell);
      const colors = { camp:'#f59e0b', ruin:'#f87171', shrine:'#a78bfa', outpost:'#60a5fa' };
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const cx = pcx + dx, cz = pcz + dz;
        const a = extraStructureAnchor(cx * cell, cz * cell, game.seed || 1);
        if (!a) continue;
        const biome = game.getBiomeAt ? game.getBiomeAt(a.sx, a.sz) : 'plains';
        const kind = extraStructureKindAt(a.sx, a.sz, game.seed || 1, biome) || a.kind;
        const sx = halfW + (a.sx - px) / scale;
        const sy = halfH + (a.sz - pz) / scale;
        if (sx < 2 || sy < 2 || sx > w - 2 || sy > h - 2) continue;
        ctx.fillStyle = colors[kind] || '#e5e7eb';
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
      }
    } catch {}
    if (game.initialSpawn) {
      const sx = halfW + (game.initialSpawn.x - px) / scale;
      const sy = halfH + (game.initialSpawn.z - pz) / scale;
      ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.save(); ctx.translate(halfW, halfH); ctx.rotate(-game.yaw);
    ctx.fillStyle = '#fff'; ctx.beginPath();
    ctx.moveTo(0, -6); ctx.lineTo(5, 6); ctx.lineTo(0, 4); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
    const el = document.getElementById('hudPos');
    if (el) el.textContent = `XYZ ${Math.floor(px)} ${Math.floor(eye.y)} ${Math.floor(pz)}`;
  }


export function loop(game, now) {
    if (!game.running) return;
    requestAnimationFrame(game.loop);
    const frameStart = performance.now();
    const dtReal = Math.min((now - game.last) / 1000, 0.05); game.last = now;
    game.perfMark('idle');
    const simDt = game.hitStop > 0 ? 0 : dtReal;
    game.hitStop = Math.max(0, game.hitStop - dtReal);
    game.editCooldown = Math.max(0, game.editCooldown - simDt);
    game.frameMs = (game.frameMs || dtReal*1000) * 0.9 + (dtReal*1000) * 0.1;
    game.fpsTime += dtReal; game.fpsFrames++; if (game.fpsTime >= 0.5) { game.fps = Math.round(game.fpsFrames / game.fpsTime); game.fpsFrames = 0; game.fpsTime = 0; game.updateLOD(); game._updatePerfHud(); }
    game.perfMark('frameClock');
    const eye = game.getEyePosition();
    const pcx = Math.floor(eye.x / CHUNK_SIZE);
    const pcz = Math.floor(eye.z / CHUNK_SIZE);
    const pcy = Math.floor(eye.y);
    const movedChunk = pcx !== game._lastChunkX || pcz !== game._lastChunkZ;
    const movedY = Math.abs(pcy - (game._lastChunkY ?? pcy)) >= 2;
    // The first spawn snap used to count as a vertical move and remesh all nine
    // freshly built spawn chunks, producing a visible second wave.
    const settlingSpawn = game._spawnSettled && !game._spawnSettleObserved;
    if (settlingSpawn) game._spawnSettleObserved = true;
    game.chunkTimer = (game.chunkTimer || 0) - simDt;
    game.processDeferredChunkBuild(1);
    let retried = 0;
    while (game._meshRetry?.size && (game.meshPending?.size || 0) < 4 && retried++ < 3) {
      const [key, job] = game._meshRetry.entries().next().value;
      game._meshRetry.delete(key);
      if (!game.loadedChunks.has(chunkKey(job.cx, job.cz))) continue;
      game.enqueueGreedyMesh(job.cx, job.cz, { meshSy: job.meshSy, worldSy: job.worldSy });
    }
    // Vertical remeshes used to enqueue every nearby chunk in one frame. Under
    // CPU throttling that posted several dense voxel copies at once and caused
    // 700 ms hitches. Queue the work and drain a small budget per frame instead.
    game._verticalRemeshQueue = game._verticalRemeshQueue || new Map();
    const pendingLimit = (game.fps || 60) < 35 ? 2 : 6;
    const remeshBudget = (game.fps || 60) < 45 ? 1 : 3;
    let drained = 0;
    while (game._verticalRemeshQueue.size && drained < remeshBudget
        && (game.meshPending?.size || 0) < pendingLimit) {
      const [ck, job] = game._verticalRemeshQueue.entries().next().value;
      game._verticalRemeshQueue.delete(ck);
      if (!game.loadedChunks.has(ck)) continue;
      game.enqueueGreedyMesh(job.cx, job.cz);
      drained++;
    }
    game.perfMark('meshRetry');
    if (movedY && !settlingSpawn && !game._bootWarmup) {
      // Vertical movement changes the visible slice; queue the candidates with
      // a 750 ms cooldown and let the budgeted drain above stream them in.
      const nowMs = performance.now();
      if (nowMs - (game._lastYRemeshAt || 0) > 750) {
        game._lastYRemeshAt = nowMs;
        game._verticalRemeshQueue = game._verticalRemeshQueue || new Map();
        for (const ck of Array.from(game.loadedChunks)) {
          const [cx,cz] = ck.split(',').map(Number);
          if (Math.abs(cx-pcx)+Math.abs(cz-pcz) > 1) continue;
          game._verticalRemeshQueue.set(ck, { cx, cz });
        }
      }
      game._lastChunkY = pcy;
    }
    game.perfMark('yRemesh');
    if (game._bootNeedInitial || movedChunk || game.chunkTimer <= 0) {
      const n = game.loadedChunks.size < 9 ? 2 : 1;
      game.updateChunks(!!game._bootNeedInitial, n);
      game.syncChunkSubscriptions();
      game._bootNeedInitial = false;
      game._lastChunkX = pcx; game._lastChunkZ = pcz; game._lastChunkY = pcy;
      game.chunkTimer = movedChunk ? 0.08 : (game._bootWarmup ? 0.05 : 0.25);
    }
    game.perfMark('chunks');
    game.trailTimer = (game.trailTimer || 0) - simDt;
    if (game.trailTimer <= 0) { game.sampleTrail(); game.trailTimer = 0.75; }
    game._waterTimer = (game._waterTimer || 0) - simDt;
    if (game._waterTimer <= 0) { game.processWaterFlow(); game._waterTimer = 0.45; }
    game._audioTimer = (game._audioTimer || 0) - dtReal;
    if (game._audioTimer <= 0) {
      game._audioTimer = 0.5;
      const audioEye = game.getEyePosition();
      game.audio?.update(0.5, {
        biome: biomeAt(audioEye.x, audioEye.z, game.seed),
        dayPhase: game.timeOfDay,
      });
    }
    game.perfMark('world');
    game.updateDayNight(simDt);
    game.updateFX(dtReal);
    if ((game.fps || 60) > 25) game.updateDrops(simDt);
    if ((game.fps || 60) > 25) game.updateMobs(simDt);
    game.updateRemoteEntities(dtReal);
    game.updateShake(dtReal);
    game.perfMark('gameplay');
    game.minimapTimer = (game.minimapTimer || 0) - dtReal;
    if (game.minimapTimer <= 0) { game.updateMinimap(); game.minimapTimer = (game.fps||60) < 35 ? 0.6 : 0.25; }
    if (!game.paused) game.simLoop?.update(simDt);
    else game.outline.visible = false;
    // The sim owns the eye position; the view controller owns the rendered
    // camera. Keeping them separate lets third person move behind the player
    // without changing block edits, mob targeting or the saved player pose.
    game.cameraRig?.update(dtReal, {
      position: game.getEyePosition(),
      yaw: game.yaw,
      pitch: game.pitch,
      dt: dtReal,
    });
    const ps = game.playerState;
    const speed = ps ? Math.hypot(ps.vx || 0, ps.vz || 0) : 0;
    const swing = Math.max(0, Math.min(1, (game.editCooldown || 0) / 0.12));
    if (game.avatarRig) {
      if (ps) {
        game.avatarRig.group.position.set(ps.x, ps.y - (PLAYER?.height || 1.7), ps.z);
        game.avatarRig.group.rotation.y = game.yaw + Math.PI;
        game.avatarRig.update(dtReal, { moving: speed > 0.1, speed, pitch: game.pitch, swing });
      }
      game.avatarRig.group.visible = game.cameraRig?.mode === 'third';
    }
    if (game.viewModel) {
      game.viewModel.update(dtReal, {
        visible: game.cameraRig?.mode !== 'third',
        moving: speed > 0.1,
        speed,
        swing,
      });
    }
    game.camera.position.add(game.shakeOffset);
    game.camera.rotation.z += game.shakeRoll;
    game.updateVisibility();
    const fps = game.fps || 60;
    if (!game._renderCap && fps < 45) game._renderCap = true;
    else if (game._renderCap && fps > 55) game._renderCap = false;
    const renderInterval = (game._renderCap || game.lod.low) ? 1000 / 30 : 0;
    const renderNow = performance.now();
    if (!renderInterval || renderNow - (game._lastRenderAt || 0) >= renderInterval - 1) {
      game._lastRenderAt = renderNow;
      game.renderer.render(game.scene, game.camera);
    }
    game.perfMark('render');
    game.perfMark('betweenFrames');
    game.recordPerfSample(dtReal * 1000, performance.now() - frameStart);
    game.camera.rotation.z -= game.shakeRoll;
    game.camera.position.sub(game.shakeOffset);
  }


