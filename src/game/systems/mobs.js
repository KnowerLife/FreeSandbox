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
import { isInsideSettlementFootprint, settlementForWorldXZ, SETTLEMENT_CELL } from '../../features/settlements/layout.js?v=148a';
import { caveBiomeAt } from '../../features/underground/layers.js?v=148a';
import { extraStructureKindAt } from '../../world/structures.js?v=148a';
import { damageFor, miningSpeedFor } from '../../features/equipment/rules.js?v=148a';

export function spawnMob(game, x, y, z, typeId = null) {
    const rng = game.mobRandom();
    const defs = allMobDefs();
    const def = getMobDef(typeId) || defs[Math.floor(rng() * defs.length)] || defs[0];
    if (!def) return null;
    const biome = biomeAt(Math.floor(x), Math.floor(z), game.seed);
    const insideSettlement = isInsideSettlementFootprint(Math.floor(x), Math.floor(z), game.seed, biome);
    const body = createMobMesh(def.id);
    game._mobSerial = (game._mobSerial || 0) + 1;
    const ai = createMobAI(def, game.seed || 1, `${def.id}:${game._mobSerial}`);
    body.position.set(x, y, z);
    const data = {
      ...body.userData,
      type: def.id,
      mobType: def.id,
      def,
      ai,
      vx: 0, vz: 0, vy: 0,
      dir: rng() * Math.PI * 2,
      turn: def.turnMin + rng() * (def.turnMax - def.turnMin),
      age: 0,
      speed: def.speed,
      hop: 0,
      chase: false,
      aiState: ai.state,
      insideSettlement,
      bossPhase: def.role === MOB_ROLES.BOSS ? ai.phase : 0,
      hp: ai.hp,
      telegraph: false,
      telegraphUntil: 0,
    };
    if (def.role === MOB_ROLES.RESIDENT) {
      const settlement = settlementForWorldXZ(Math.floor(x), Math.floor(z), game.seed, biome);
      if (settlement) {
        const originX = settlement.cx * SETTLEMENT_CELL;
        const originZ = settlement.cz * SETTLEMENT_CELL;
        const market = { x: settlement.centerX + 0.5, z: settlement.centerZ + 0.5 };
        let home = market;
        let best = Infinity;
        for (const lot of settlement.lots) {
          const tx = originX + lot.x + 0.5, tz = originZ + lot.z + 0.5;
          const d = (tx - x) * (tx - x) + (tz - z) * (tz - z);
          if (d < best) { best = d; home = { x: tx, z: tz }; }
        }
        data.settlementTargets = { day: market, night: home, guard: market };
      }
    }
    body.userData = data;
    body.rotation.y = data.dir;
    game.scene.add(body);
    game.mobs.push(body);
    return body;
  }

  // Finds a clear standing cell near the player using the same band/role rules
  // as the authoritative spawner. Underground and settlement pockets are used
  // when the player is already there, or occasionally from the surface.

export function trySpawnMob(game, nearPlayer = false, typeId = null) {
    // On a remote authoritative server, mobs come from entity packets instead.
    if (game.net?.mode === 'ws') return false;
    if (game.mobs.length >= MAX_MOBS) return false;
    const rng = game.mobRandom();
    const eye = game.getEyePosition();
    const sim = game.getSimulationDistance() * CHUNK_SIZE;
    const forced = typeId ? getMobDef(typeId) : null;
    const minR = nearPlayer ? Math.max(4, Number(forced?.minDistance) || 4) : 8;
    const maxR = nearPlayer ? Math.max(minR + 4, sim * 0.55) : Math.max(12, sim - 6);
    const playerBiome = biomeAt(Math.floor(eye.x), Math.floor(eye.z), game.seed);
    const playerInside = isInsideSettlementFootprint(Math.floor(eye.x), Math.floor(eye.z), game.seed, playerBiome);
    const playerBand = game.mobBandForY(Math.floor(eye.y), playerInside);

    for (let attempt = 0; attempt < 8; attempt++) {
      const a = rng() * Math.PI * 2;
      const r = minR + rng() * Math.max(1, maxR - minR);
      const x = Math.floor(eye.x + Math.cos(a) * r);
      const z = Math.floor(eye.z + Math.sin(a) * r);
      const biome = biomeAt(x, z, game.seed);
      const insideSettlement = isInsideSettlementFootprint(x, z, game.seed, biome);
      let band = playerBand;
      if (forced) band = forced.band;
      else if (nearPlayer) band = playerBand;
      else {
        const roll = rng();
        if (playerBand === MOB_BANDS.SURFACE || playerBand === MOB_BANDS.SETTLEMENT) {
          if (insideSettlement) band = roll < 0.72 ? MOB_BANDS.SETTLEMENT : MOB_BANDS.SURFACE;
          else band = roll < 0.2 ? MOB_BANDS.SHALLOW : MOB_BANDS.SURFACE;
        } else if (roll < 0.72) {
          band = playerBand;
        } else if (playerBand === MOB_BANDS.SHALLOW) {
          band = roll < 0.86 ? MOB_BANDS.DEEP : MOB_BANDS.SURFACE;
        } else if (playerBand === MOB_BANDS.DEEP) {
          band = roll < 0.86 ? MOB_BANDS.CORE : MOB_BANDS.SHALLOW;
        } else {
          band = MOB_BANDS.DEEP;
        }
      }
      const pos = game.findMobSpawnPosition(x, z, band, rng);
      if (!pos) continue;
      const gy = Math.floor(pos.y);
      const block = game.world.blockAt(x, gy, z);
      const settlement = settlementForWorldXZ(x, z, game.seed, biome);
      const nearSettlement = !!(settlement && Math.hypot(x - settlement.centerX, z - settlement.centerZ) <= (settlement.radius || 20) + 4);
      const structureKind = extraStructureKindAt(x, z, game.seed, biome);
      const caveBiome = gy < 0 ? caveBiomeAt(x, gy, z, game.seed) : null;
      const ctx = {
        x, y: gy, z,
        biome,
        band,
        caveBiome,
        timeOfDay: game.timeOfDay,
        insideSettlement,
        nearSettlement,
        structureKind,
        isSolid: game.isSolidAt(x, gy, z),
        isWater: block === 'water',
        distanceToPlayer: Math.hypot(pos.x - eye.x, pos.y - eye.y, pos.z - eye.z),
        rareRoll: rng(),
        capCurrent: game.mobs.length,
        capMax: MAX_MOBS,
      };
      if (forced && !canSpawnMob(forced, ctx)) continue;
      const def = forced || chooseMobSpawn(game.seed, allMobDefs(), ctx, rng);
      if (!def) continue;
      if (game.spawnMob(pos.x, pos.y, pos.z, def.id)) return true;
    }
    return false;
  }


export function updateDrops(game, dt) {
    const eye = game.getEyePosition();
    const px = eye.x, py = eye.y - 1.2, pz = eye.z;
    const sim = game.getSimulationDistance() * CHUNK_SIZE;
    const simSq = sim * sim;
    for (let i = game.drops.length - 1; i >= 0; i--) {
      const d = game.drops[i];
      const sdx = d.position.x - px, sdz = d.position.z - pz;
      if (sdx * sdx + sdz * sdz > simSq * 1.6) { game.scene.remove(d); d.geometry?.dispose?.(); d.material?.dispose?.(); game.drops.splice(i, 1); continue; }
      d.userData.age += dt;
      d.userData.vy -= 12 * dt;
      d.position.y += d.userData.vy * dt;
      d.rotation.y += dt * 2.2;
      d.position.y = Math.max((game.world.minY ?? WORLD_MIN_Y) + 0.2, d.position.y);
      const gy = Math.floor(d.position.y - 0.15);
      const below = game.world.blocks.get(key(Math.floor(d.position.x), gy, Math.floor(d.position.z)));
      if (below && game.blockById[below]?.solid !== false) {
        d.position.y = gy + 1.15;
        d.userData.vy = 0;
      }
      const dx = px - d.position.x, dy = py - d.position.y, dz = pz - d.position.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 2.2) {
        d.position.x += dx * dt * 5;
        d.position.y += dy * dt * 5;
        d.position.z += dz * dt * 5;
      }
      if (dist < 0.9 || d.userData.age > 60) {
        if (dist < 0.9) {
          const itemType = d.userData.type;
          game.inventory[itemType] = (game.inventory[itemType] ?? 0) + 1;
          // Food goes to inventory only; eating is an explicit action.
          renderHotbar(game.selected, (id) => game.setSelected(id), game.inventory, game.blocks);
          game.scheduleSave?.();
          const def = game.blockById[itemType];
          const hint = def?.food ? ` - press F/Eat to eat` : '';
          const pickedName = def?.name || itemType;
          game.notify('status.picked', { name: contentName('block', itemType) || pickedName });
          setHud({ hunger: game.survival.hunger });
          game.audio?.play('pickup');
        }
        game.scene.remove(d); d.geometry?.dispose?.(); d.material?.dispose?.();
        game.drops.splice(i, 1);
      }
    }
  }

  // Water spreads one bounded step at a time around edited cells. The budget
  // keeps a large edit from turning into a frame-long flood simulation.

export function updateMobs(game, dt) {
    const rng = game.mobRandom();
    const eye = game.getEyePosition();
    const now = performance.now();
    game.mobSpawnTimer -= dt;
    const sim = game.getSimulationDistance() * CHUNK_SIZE;
    const simSq = sim * sim;
    const maxMobs = game._bootWarmup ? 0 : MAX_MOBS;
    if (maxMobs > 0 && !game._initialMobsSpawned) {
      // Spawn a mixed set once the spawn chunks are ready: passive plus an
      // active threat for the current time of day.
      game._initialMobsSpawned = true;
      const night = game.timeOfDay < 0.2 || game.timeOfDay > 0.8;
      const start = game.mobs.length;
      for (const type of night ? ['zombie', 'spider', 'wolf'] : ['rabbit', 'chicken', 'wolf']) {
        if (game.mobs.length >= start + 3) break;
        game.trySpawnMob(true, type);
      }
      // Biome or settlement rules may reject every preferred type; the seeded
      // chooser still guarantees at least one local mob on the first frame.
      if (game.mobs.length === start) game.trySpawnMob(true);
      game.mobSpawnTimer = 6 + rng() * 6;
    }
    if (maxMobs > 0 && game.mobs.length < maxMobs && game.mobSpawnTimer <= 0) {
      game.mobSpawnTimer = 6 + rng() * 6;
      game.trySpawnMob(false);
    }

    const worldSolid = (x, y, z) => {
      const id = game.world.blockAt(Math.floor(x), Math.floor(y), Math.floor(z));
      if (!id || id === 'leaves' || id === 'water') return false;
      return game.blockById[id]?.solid !== false;
    };
    for (let i = game.mobs.length - 1; i >= 0; i--) {
      const m = game.mobs[i];
      const def = m.userData.def || getMobDef(m.userData.mobType || m.userData.type);
      const ai = m.userData.ai;
      if (!def || !ai) { game.removeMob(i); continue; }
      const mdx = m.position.x - eye.x, mdz = m.position.z - eye.z;
      const distSq = mdx * mdx + mdz * mdz;
      m.userData.age += dt;
      if (distSq > simSq * 1.8 || m.position.y < (game.world.minY ?? WORLD_MIN_Y) - 2 || m.userData.age > 180) {
        game.removeMob(i);
        continue;
      }
      const distance = Math.hypot(mdx, m.position.y - eye.y, mdz);
      const sight = Math.max(def.chaseRadius || 0, def.role === MOB_ROLES.BOSS ? 16 : 4);
      const canSee = distance <= sight && Math.abs(m.position.y - eye.y) < 8;
      let settlementTarget = null;
      if (def.role === MOB_ROLES.RESIDENT && m.userData.settlementTargets) {
        const day = game.timeOfDay >= 0.2 && game.timeOfDay <= 0.8;
        settlementTarget = m.userData.settlementTargets[day ? 'day' : 'night'] || null;
      }
      const ctx = {
        pos: { x: m.position.x, y: m.position.y, z: m.position.z },
        player: eye,
        distance,
        canSee,
        rng,
        world: { isSolid: worldSolid },
        timeOfDay: game.timeOfDay,
        band: game.mobBandForY(Math.floor(m.position.y), m.userData.insideSettlement === true),
        settlementTarget,
      };
      const intent = def.role === MOB_ROLES.BOSS
        ? game.stepLocalBoss(m, ai, def, ctx, dt)
        : stepMobAI(ai, def, ctx, dt);

      // Apply the FSM intent through the existing collision/grounding path.
      const vx = Number(intent.vx) || 0, vz = Number(intent.vz) || 0;
      m.userData.vx = vx;
      m.userData.vz = vz;
      if (vx !== 0 || vz !== 0) {
        const footY = Math.floor(m.position.y - 0.2);
        const canStand = (nx, nz) => {
          const below = game.world.blockAt(Math.floor(nx), footY, Math.floor(nz));
          const head = game.world.blockAt(Math.floor(nx), footY + 1, Math.floor(nz));
          const floorOk = !!below && below !== 'leaves' && game.blockById[below]?.solid !== false;
          const headOk = !head || head === 'leaves' || game.blockById[head]?.solid === false;
          return floorOk && headOk;
        };
        const nx = m.position.x + vx * dt, nz = m.position.z + vz * dt;
        if (canStand(nx, nz)) {
          m.position.x = nx; m.position.z = nz;
        } else if (canStand(nx, m.position.z)) {
          m.position.x = nx;
        } else if (canStand(m.position.x, nz)) {
          m.position.z = nz;
        }
        const targetDir = Math.atan2(vx, vz);
        let delta = ((targetDir - m.userData.dir + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        const maxTurn = Math.max(0.5, m.userData.turn || 2) * dt * 2;
        m.userData.dir += Math.max(-maxTurn, Math.min(maxTurn, delta));
      }
      m.rotation.y = m.userData.dir;
      m.userData.vy -= 14 * dt;
      m.position.y += m.userData.vy * dt;
      const gx = Math.floor(m.position.x), gz = Math.floor(m.position.z), gy = Math.floor(m.position.y - 0.01);
      const below = game.world.blockAt(gx, gy, gz);
      let grounded = false;
      if (below && game.blockById[below]?.solid !== false && below !== 'leaves') {
        m.position.y = gy + 1.01;
        grounded = m.userData.vy <= 0;
        if (grounded) m.userData.vy = 0;
      }
      m.userData.hop = Math.max(0, (m.userData.hop || 0) - dt * 4);
      if (grounded && intent.jump && (def.hopImpulse || 0) > 0) {
        m.userData.vy = def.hopImpulse;
        m.position.y += 0.02;
        m.userData.hop = 1;
        const listener = game.getEyePosition();
        const audioDist = Math.hypot(m.position.x - listener.x, m.position.y - listener.y, m.position.z - listener.z);
        if (audioDist < 16) {
          game.audio?.play(def.id === 'slime' || def.id === 'cave_slime' ? 'slimeHop' : 'mobStep', {
            volume: Math.max(0.05, 1 - audioDist / 16),
            pan: Math.max(-1, Math.min(1, (m.position.x - listener.x) / 16)),
          });
        }
      }
      m.userData.aiState = ai.state;
      m.userData.bossPhase = ai.phase || 0;
      m.userData.hp = ai.hp;
      m.userData.telegraph = !!intent.telegraph;
      m.userData.telegraphUntil = intent.telegraph ? now + 350 : 0;
      m.userData.chase = ai.state === 'chase' || ai.state === 'attack' || ai.state === 'phase';
      const scale = (def.scale || 1) * ((m.userData.telegraphUntil > now) ? 1.05 : 1);
      if (Math.abs(m.scale.x - scale) > 0.001) m.scale.setScalar(scale);
      if (intent.attack && distance < 2.2 && (def.damage > 0 || def.role === MOB_ROLES.BOSS)) {
        const phase = ai.bossState?.phases?.[(ai.phase || 1) - 1];
        const attackDamage = phase?.damage || def.damage;
        const taken = game.damagePlayer(attackDamage, `${def.id}_mob_attack`);
        if (taken > 0) {
          game.audio?.play('hurt', { volume: 0.7 });
          game.addTrauma(0.28);
          const actor = def.name;
          game.notify('status.attackedBy', { actor }, 'warn');
        }
      }
    }
  }

  // Local melee resolution. Uses the v147 damage rules, then folds drops and
  // XP into the existing inventory/equipment systems. Raycasting happens only
  // in breakBlock() on a click, never during the frame update.

export function attackMob(game, mesh, damage) {
    if (!mesh || !game.mobs.includes(mesh)) return false;
    const data = mesh.userData;
    const def = data.def || getMobDef(data.mobType || data.type);
    const ai = data.ai;
    if (!def || !ai || !ai.alive) return false;
    const rng = game.mobRandom();
    const phase = ai.phase || 1;
    const result = damageMob(ai, damage);
    data.hp = ai.hp;
    data.aiState = ai.state;
    data.bossPhase = ai.phase || 0;

    const bx = Math.floor(mesh.position.x), by = Math.floor(mesh.position.y), bz = Math.floor(mesh.position.z);
    game.spawnBlockFX(bx, by, bz, def.drops?.[0]?.id || 'stone', result.died ? 12 : 6);
    game.audio?.play('hurt', { volume: result.died ? 0.85 : 0.55, rate: 0.8 + rng() * 0.25 });
    game.addTrauma(result.died ? 0.24 : 0.12);
    game.triggerHitStop(result.died ? 45 : 25);
    const actor = def.name;
    if (result.died) game.notify('status.defeated', { actor });
    else game.notify('status.hit', { actor, hp: Math.ceil(ai.hp) });

    if (!result.died) {
      game.editCooldown = 0.12;
      return true;
    }

    const drops = def.role === MOB_ROLES.BOSS
      ? bossDrops(def, phase, rng)
      : (def.drops || []).filter((entry) => rng() < (Number(entry.chance) || 0));
    let pickedUp = 0;
    for (const entry of drops) {
      const id = entry.id;
      const count = Math.max(1, Math.floor(Number(entry.count) || 1));
      game.inventory[id] = (game.inventory[id] || 0) + count;
      pickedUp += count;
    }
    if (pickedUp) renderHotbar(game.selected, (id) => game.setSelected(id), game.inventory, game.blocks);
    const mobKillXp = Math.max(1, Number(def.xp) || 1);
    game.grantXp(mobKillXp, 'mob_kill');
    const index = game.mobs.indexOf(mesh);
    if (index >= 0) game.removeMob(index);
    game.editCooldown = 0.18;
    log.action('mob.kill', { id: def.id, x: bx, y: by, z: bz, xp: mobKillXp, drops: pickedUp });
    game.events?.emit?.('mob:kill', { id: def.id, x: bx, y: by, z: bz, xp: mobKillXp });
    return true;
  }


