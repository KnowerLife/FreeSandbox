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
import { renderHotbar, renderCrafting } from '../../ui/dom.js?v=148a';
import { log } from '../../core/log.js?v=148a';
import { msg, formatMessage, contentName, t } from '../../i18n/index.js?v=148a';
import { damageFor, miningSpeedFor } from '../../features/equipment/rules.js?v=148a';

export function onNetMessage(game, msg) {
    if (!msg) return;
    if (msg.type === MSG.WELCOME && msg.resume && msg.player && game.net?.mode !== 'loopback') {
      // Session resume: authority comes from the server. Seed prediction from
      // it, drop stale pending inputs and continue from the acked sequence.
      if (game.playerState) Object.assign(game.playerState, game.playerSnapshot(msg.player));
      game._reconciler?.reset();
      game.netAckInputSeq = msg.ackInputSeq || 0;
      game.netSeq = Math.max(game.netSeq || 0, game.netAckInputSeq);
      game.notify('status.sessionResumed');
    }
    if (msg.type === MSG.ERROR && msg.reason) {
      game.notify('status.serverError', { reason: msg.reason }, 'error');
    }
    if (msg.type === MSG.CONTAINER) {
      const key = `${msg.x|0},${msg.y|0},${msg.z|0}`;
      game.containers = game.containers || {};
      game.containers[key] = { slots: Array.isArray(msg.slots) ? msg.slots : Array.from({length:9},()=>null) };
      if (Array.isArray(msg.granted)) {
        for (const g of msg.granted) {
          if (g?.id && game.blockById?.[g.id]) game.inventory[g.id] = (game.inventory[g.id] || 0) + Math.max(1, g.count|0);
        }
        game.refreshHotbar?.();
        game.scheduleSave?.();
      }
      window.__containerUI?.refresh?.(key);
      return;
    }
    if (msg.type === MSG.ENTITY_SPAWN || msg.type === MSG.ENTITY_UPDATE) {
      // Loopback keeps its own local mob simulation; only remote servers own
      // authoritative entities and interpolation.
      if (game.net?.mode === 'ws') game.applyRemoteEntity(msg.entity);
      return;
    }
    if (msg.type === MSG.ENTITY_DESPAWN) {
      if (game.net?.mode === 'ws') game.removeRemoteEntity(msg.id);
      return;
    }
    if (msg.type === MSG.EVENT && msg.event === 'block') {
      const localId = game.net?.client?.transport?.id;
      const isSelf = msg.source && localId && msg.source === localId;
      const loopback = game.net?.mode === 'loopback';
      // In loopback, editor already applied locally. In ws, server is authority.
      if (!isSelf || !loopback) {
        game.world.chunkManager.setBlock(msg.x, msg.y, msg.z, msg.blockId);
        const k = key(msg.x, msg.y, msg.z);
        if (msg.blockId == null) game.changes.set(k, null);
        else game.changes.set(k, msg.blockId);
        game.markChunkDirtyForBlock(msg.x, msg.y, msg.z);
      }
      // Server-side loot crate drops (ws). In loopback client already handled locally.
      if (msg.prev === 'loot_crate' && msg.blockId == null) {
        const ck = `${msg.x|0},${msg.y|0},${msg.z|0}`;
        if (game.containers) delete game.containers[ck];
        window.__containerUI?.refresh?.(ck);
        if (Array.isArray(msg.drops)) {
          for (const d of msg.drops) {
            if (d?.id && game.blockById?.[d.id]) game.spawnDrop((msg.x|0) + 0.5, (msg.y|0) + 0.5, (msg.z|0) + 0.5, d.id);
          }
        }
      }
    }
    if (msg.type === MSG.CHUNK_DATA && Array.isArray(msg.chunks)) {
      for (const c of msg.chunks) game.applyRemoteChunk(c);
    }
    if (msg.type === MSG.SNAPSHOT) {
      game.netAckInputSeq = msg.ackInputSeq || game.netAckInputSeq || 0;
      if (game._inputHistory && game.netAckInputSeq) {
        game._inputHistory = game._inputHistory.filter(i => i.seq > game.netAckInputSeq);
      }
      if (!msg.player || !game.playerState) return;
      game._serverPlayer = msg.player;
      // Ignore server correction until local terrain chunk is ready to avoid bad snaps.
      const pcx = Math.floor(game.playerState.x / CHUNK_SIZE);
      const pcz = Math.floor(game.playerState.z / CHUNK_SIZE);
      if (!game.world.chunkManager?.hasChunk?.(pcx, pcz)) return;
      // Loopback stays client-authoritative on purpose: local terrain is the
      // authority there and server ticks would otherwise fight chunk streaming.
      if (game.net?.mode === 'loopback') return;
      const authority = game.playerSnapshot({ ...msg.player, onGround: game.playerState.onGround });
      if (!game._reconciler?.recordServerState(game.netAckInputSeq, authority)) return;
      const result = game._reconciler.reconcile(game.playerSnapshot());
      game._netCorrections = (game._netCorrections || 0) + (result.corrected ? 1 : 0);
      if (!result.corrected) return;
      Object.assign(game.playerState, result.state);
      game.cameraRig?.reset();
      game.velocity.set(game.playerState.vx, game.playerState.vy, game.playerState.vz);
    }
  }


