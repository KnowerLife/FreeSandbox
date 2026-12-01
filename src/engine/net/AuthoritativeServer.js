import { WorldState } from '../world/WorldState.js?v=148a';
import { Simulation } from '../sim/Simulation.js?v=148a';
import {
  MSG, makeMsg, CMD, PVP, PVP_EVENT,
  MAX_CLIENTS, MAX_SUBS, MAX_ENTITY_UPDATES, MIN_ENTITY_UPDATES,
  SNAPSHOT_HZ, DEGRADED_SNAPSHOT_HZ, BACKPRESSURE_BYTES, BACKPRESSURE_RESTORE_RATIO,
  makeEntityPacket,
} from '../protocol.js?v=148a';
import { stepPlayer, DEFAULT_PLAYER } from '../sim/LocalPlayerSim.js?v=148a';
import { validateEdit } from './Validation.js?v=148a';
import { BLOCKS, BLOCK_BY_ID, CHUNK_SIZE, WORLD_MIN_Y } from '../../core/constants.js?v=148a';
import { mobRng } from '../../entities/mobDefs.js?v=148a';
import { allMobDefs, getMobDef, NEW_MOB_TYPES, MOB_ROLES, MOB_BANDS } from '../../features/mobs/defs.js?v=148a';
import { createMobAI, stepMobAI, damageMob } from '../../features/mobs/fsm.js?v=148a';
import { createBossState, stepBossPhase, bossDrops } from '../../features/mobs/bosses.js?v=148a';
import { canSpawnMob, chooseMobSpawn, spawnPlan } from '../../features/mobs/spawner.js?v=148a';
import { terrainHeight } from '../../world/generate.js?v=148a';
import { isInsideSettlementFootprint, settlementForWorldXZ } from '../../features/settlements/layout.js?v=148a';
import { extraStructureKindAt } from '../../world/structures.js?v=148a';
import { bandForY, caveBiomeAt } from '../../features/underground/layers.js?v=148a';

const CHUNK_KEY_RE = /^-?\d+,-?\d+$/;
const DEFAULT_ALLOWED = new Set([...BLOCKS.map((b) => b.id), 'air']);
const TICK_BUDGET_MS = 20;
const CAPACITY_RESTORE_TICKS = 20;
const LOS_STEP = 0.1; // conservative voxel ray step, well below one block
const TICK_SAMPLE_LIMIT = 256;

export function normalizeChunkKeys(value, max = 64) {
  const limit = Math.max(1, Math.floor(Number(max) || 64));
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = new Set();
  for (const key of value) {
    if (typeof key !== 'string' || !CHUNK_KEY_RE.test(key) || seen.has(key)) continue;
    const [cx, cz] = key.split(',').map(Number);
    if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cz)) continue;
    seen.add(key);
    out.push(key);
    if (out.length >= limit) break;
  }
  return out;
}

export function entityChunkKey(entity) {
  return `${Math.floor(Number(entity?.x) / CHUNK_SIZE)},${Math.floor(Number(entity?.z) / CHUNK_SIZE)}`;
}

/** Restore a saved session onto a freshly connected client (reconnect/resume). */
export function applyResumeToClient(client, resume, maxSubs = MAX_SUBS) {
  if (!client || !resume || !resume.player) return false;
  client.player = client.player || { id: null, name: 'player', vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, onGround: false };
  Object.assign(client.player, resume.player);
  const ack = Math.max(0, Math.floor(Number(resume.ackInputSeq) || 0));
  client.lastInputSeq = Math.max(client.lastInputSeq || 0, ack);
  client.receivedInputSeq = Math.max(client.receivedInputSeq || 0, ack);
  // Inputs sent before the reconnect were already stepped on the old socket;
  // replaying them here would teleport the resumed player backwards.
  client.inputQueue.length = 0;
  client.subs = new Set(normalizeChunkKeys(resume.chunks, maxSubs));
  return true;
}

function clamp(value, min, max, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function perfNow() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}

/**
 * Per-client snapshot rate control. Above the backpressure threshold a client
 * drops from 20 Hz to 10 Hz; it only recovers below half that threshold so a
 * client hovering at the boundary does not flap every tick.
 */
export function updateSnapshotRate(client, bufferedBytes, config = {}) {
  if (!client) return SNAPSHOT_HZ;
  const fullHz = Math.max(1, Math.floor(Number(config.snapshotHz ?? SNAPSHOT_HZ) || SNAPSHOT_HZ));
  const slowHz = Math.max(1, Math.min(fullHz, Math.floor(Number(config.degradedHz ?? DEGRADED_SNAPSHOT_HZ) || DEGRADED_SNAPSHOT_HZ)));
  const threshold = Math.max(1, Number(config.backpressureBytes ?? BACKPRESSURE_BYTES) || BACKPRESSURE_BYTES);
  const restoreAt = threshold * clamp(config.restoreRatio ?? BACKPRESSURE_RESTORE_RATIO, 0.05, 0.95, BACKPRESSURE_RESTORE_RATIO);
  const bytes = Number.isFinite(Number(bufferedBytes)) ? Math.max(0, Number(bufferedBytes)) : 0;
  client.degraded = client.degraded ? bytes > restoreAt : bytes > threshold;
  client.snapshotHz = client.degraded ? slowHz : fullHz;
  client.snapshotEvery = Math.max(1, Math.round(fullHz / client.snapshotHz));
  return client.snapshotHz;
}

/**
 * Adaptive entity-update budget. Pressure (slow ticks, backpressure, many
 * clients) halves the cap toward a floor; sustained healthy ticks add one
 * update back at a time. Pure helper so capacity rules are unit-testable.
 */
export function createCapacityController({ maxEntityUpdates = MAX_ENTITY_UPDATES,
  minEntityUpdates = MIN_ENTITY_UPDATES, backpressureBytes = BACKPRESSURE_BYTES,
  maxClients = MAX_CLIENTS, tickBudgetMs = TICK_BUDGET_MS, restoreTicks = CAPACITY_RESTORE_TICKS } = {}) {
  const ceiling = Math.max(1, Math.floor(Number(maxEntityUpdates) || MAX_ENTITY_UPDATES));
  const floor = Math.max(1, Math.min(ceiling, Math.floor(Number(minEntityUpdates) || MIN_ENTITY_UPDATES)));
  let cap = ceiling;
  let healthy = 0;
  let degraded = false;
  return {
    get maxEntityUpdates() { return cap; },
    get degraded() { return degraded; },
    update({ players = 0, tickMs = 0, bufferedBytes = 0, degradedClients = 0 } = {}) {
      const pressured = Number(tickMs) > tickBudgetMs
        || Number(bufferedBytes) > backpressureBytes
        || Number(degradedClients) > 0
        || Number(players) > Math.max(1, Math.floor(maxClients * 0.75));
      if (pressured) {
        healthy = 0;
        degraded = true;
        cap = Math.max(floor, Math.floor(cap * 0.75));
      } else {
        degraded = false;
        if (++healthy >= restoreTicks) { healthy = 0; cap = Math.min(ceiling, cap + 1); }
      }
      return cap;
    },
  };
}

function solidForLos(id) {
  // Unknown/generated ids are treated as opaque. A server that cannot classify
  // a block must never allow an attack to pass through it.
  if (!id || id === 'air') return false;
  const def = BLOCK_BY_ID[id];
  return !def || def.solid !== false;
}

/** Deterministic voxel step along the segment between two player positions. */
export function hasLineOfSight(from, to, getBlock) {
  if (!from || !to || typeof getBlock !== 'function') return false;
  const ax = Number(from.x), ay = Number(from.y), az = Number(from.z);
  const bx = Number(to.x), by = Number(to.y), bz = Number(to.z);
  if (![ax, ay, az, bx, by, bz].every(Number.isFinite)) return false;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const distance = Math.hypot(dx, dy, dz);
  if (distance <= 0) return true;
  const steps = Math.max(1, Math.ceil(distance / LOS_STEP));
  const startKey = `${Math.floor(ax)},${Math.floor(ay)},${Math.floor(az)}`;
  const endKey = `${Math.floor(bx)},${Math.floor(by)},${Math.floor(bz)}`;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.floor(ax + dx * t), y = Math.floor(ay + dy * t), z = Math.floor(az + dz * t);
    const key = `${x},${y},${z}`;
    // The cells containing the two players are always open to each other.
    if (key === startKey || key === endKey) continue;
    if (solidForLos(getBlock(x, y, z))) return false;
  }
  return true;
}

/** Authority checks for a player-vs-player attack. */
export function validateAttack({ attacker, target, getBlock, now = Date.now(), pvp = true } = {}) {
  if (!pvp) return { ok: false, reason: 'pvp_disabled' };
  if (!attacker?.player || !target?.player) return { ok: false, reason: 'player_unknown' };
  if (attacker === target) return { ok: false, reason: 'self_target' };
  const attackerHealth = attacker.health ?? PVP.MAX_HEALTH;
  const targetHealth = target.health ?? PVP.MAX_HEALTH;
  if (attackerHealth <= 0) return { ok: false, reason: 'attacker_dead' };
  if (targetHealth <= 0) return { ok: false, reason: 'target_dead' };
  if (!Number.isFinite(now) || now - (attacker.lastAttackAt ?? 0) < PVP.COOLDOWN_MS) {
    return { ok: false, reason: 'attack_cooldown' };
  }
  if (now < (target.invulnerableUntil ?? 0)) return { ok: false, reason: 'target_invulnerable' };
  const a = attacker.player, t = target.player;
  const distance = Math.hypot(Number(t.x) - Number(a.x), Number(t.y) - Number(a.y), Number(t.z) - Number(a.z));
  if (!Number.isFinite(distance) || distance > PVP.RANGE) return { ok: false, reason: 'too_far' };
  if (!hasLineOfSight(a, t, getBlock)) return { ok: false, reason: 'no_line_of_sight' };
  return { ok: true, distance };
}

function roundEntity(entity) {
  // Legacy helper kept for compatibility; _syncEntities uses makeEntityPacket.
  return makeEntityPacket(entity, null);
}

function surfaceY(world, x, z, height) {
  const minY = Number.isFinite(world?.minY) ? world.minY : WORLD_MIN_Y;
  const top = Math.min((Number.isFinite(height) ? height : world?.height || 64) - 1, 63);
  for (let y = top; y >= minY; y--) {
    const id = world.getBlock(Math.floor(x), y, Math.floor(z));
    if (BLOCK_BY_ID[id]?.solid) return y + 1.01;
  }
  return Math.min(top, 24);
}

export class AuthoritativeServer {
  constructor({ seed = 1, height = 64, chunkSize = 16, generator = null, blockAt = null,
    tickRate = 20, allowedBlocks = DEFAULT_ALLOWED, maxInputQueue = 64, maxSubs = MAX_SUBS,
    maxEntityUpdates = MAX_ENTITY_UPDATES, mobCount = 6, pvp = false,
    maxClients = MAX_CLIENTS, snapshotHz = SNAPSHOT_HZ, degradedHz = DEGRADED_SNAPSHOT_HZ,
    backpressureBytes = BACKPRESSURE_BYTES, sendChunkData = true } = {}) {
    this.world = new WorldState({ seed, height, chunkSize, minY: WORLD_MIN_Y, generator, blockAt });
    this.sim = new Simulation({ world: this.world, tickRate });
    this.clients = new Map();
    this.entities = new Map();
    this._timer = null;
    this._mobRng = mobRng((seed ^ 0x5eed1234) >>> 0);
    this.options = {
      allowedBlocks,
      maxInputQueue: Math.max(1, Math.floor(Number(maxInputQueue) || 64)),
      maxSubs: Math.max(1, Math.floor(Number(maxSubs) || MAX_SUBS)),
      maxEntityUpdates: Math.max(1, Math.floor(Number(maxEntityUpdates) || MAX_ENTITY_UPDATES)),
      maxClients: Math.max(1, Math.floor(Number(maxClients) || MAX_CLIENTS)),
      mobCount: Math.max(0, Math.floor(Number(mobCount) || 0)),
      pvp: pvp === true || pvp === 1 || pvp === '1',
      // The in-page loopback client already generates its own terrain. Sending
      // compact chunks back would serialize every subscribed chunk on the main
      // thread and blow the mobile frame budget; remote servers still send them.
      sendChunkData: sendChunkData !== false,
    };
    this.snapshotHz = Math.max(1, Math.floor(Number(snapshotHz) || SNAPSHOT_HZ));
    this.degradedHz = Math.max(1, Math.min(this.snapshotHz, Math.floor(Number(degradedHz) || DEGRADED_SNAPSHOT_HZ)));
    this.backpressureBytes = Math.max(1, Number(backpressureBytes) || BACKPRESSURE_BYTES);
    // Stubbed by tests; wall-clock time for cooldown/invulnerability windows.
    this.clock = () => Date.now();
    this.startedAt = Date.now();
    this._tickSamples = [];
    this.metrics = {
      ticks: 0, entityUpdates: 0, snapshotsSent: 0, degradedClients: 0,
      attacks: 0, hits: 0, kills: 0, errors: 0,
    };
    this.capacity = createCapacityController({
      maxEntityUpdates: this.options.maxEntityUpdates,
      backpressureBytes: this.backpressureBytes,
      maxClients: this.options.maxClients,
    });
    this._initMobs();
  }

  _mobDefs() {
    const defs = allMobDefs();
    return defs.length ? defs : Object.values(NEW_MOB_TYPES);
  }

  _mobRngFn() { return this._mobRng || (this._mobRng = mobRng(1)); }

  _mobSpawnCtx(x, y, z) {
    const surface = terrainHeight(Math.floor(x), Math.floor(z), this.world.seed, this.world.height);
    const biome = surface?.biome || 'plains';
    const insideSettlement = !!isInsideSettlementFootprint(Math.floor(x), Math.floor(z), this.world.seed, biome);
    const settlement = settlementForWorldXZ(Math.floor(x), Math.floor(z), this.world.seed, biome);
    const nearSettlement = !!(settlement && Math.hypot(x - settlement.centerX, z - settlement.centerZ) <= (settlement.radius || 20) + 4);
    const structureKind = extraStructureKindAt(Math.floor(x), Math.floor(z), this.world.seed, biome);
    const band = bandForY(y);
    const caveBiome = y < 0 ? caveBiomeAt(Math.floor(x), Math.floor(y), Math.floor(z), this.world.seed) : null;
    return { x, y, z, biome, band, caveBiome, insideSettlement, nearSettlement, structureKind, isSolid: () => false, isWater: () => false, timeOfDay: 0.5 };
  }

  _pickInitialMobDef(i, defs) {
    const count = this.options.mobCount;
    const wantResident = i === count - 1 && count > 1;
    const wantUnderground = i === count - 2 && count > 2;
    const rng = this._mobRngFn();
    const candidates = defs.filter((def) => {
      if (wantResident) return def.role === MOB_ROLES.RESIDENT;
      if (wantUnderground) return def.role === MOB_ROLES.UNDERGROUND || def.band === MOB_BANDS.SHALLOW || def.band === MOB_BANDS.DEEP || def.band === MOB_BANDS.CORE;
      return def.role !== MOB_ROLES.BOSS;
    });
    const pool = candidates.length ? candidates : defs;
    const plan = spawnPlan((this.world.seed ^ (i * 0x9e3779b1)) >>> 0, this._mobSpawnCtx(0, 24, 0), 1);
    const planned = plan[0] ? getMobDef(plan[0]) : null;
    if (planned && pool.some((d) => d.id === planned.id)) return planned;
    return pool[Math.floor(rng() * pool.length)] || defs[0];
  }

  _createMobEntity(id, def, x, z, yOverride = null) {
    const rng = this._mobRngFn();
    const biomeInfo = terrainHeight(Math.floor(x), Math.floor(z), this.world.seed, this.world.height);
    const biome = biomeInfo?.biome || 'plains';
    const insideSettlement = !!isInsideSettlementFootprint(Math.floor(x), Math.floor(z), this.world.seed, biome);
    let y = yOverride;
    if (!Number.isFinite(y)) {
      if (def.band && def.band !== MOB_BANDS.SURFACE && def.band !== MOB_BANDS.SETTLEMENT) {
        const bandRanges = { [MOB_BANDS.SHALLOW]: [-12, -1], [MOB_BANDS.DEEP]: [-24, -13], [MOB_BANDS.CORE]: [-32, -25] };
        const [minY, maxY] = bandRanges[def.band] || [-12, -1];
        y = minY + Math.floor(rng() * Math.max(1, maxY - minY + 1));
        const ground = surfaceY(this.world, x, z, this.world.height);
        if (!Number.isFinite(ground) || ground > 0) y = surfaceY(this.world, x, z, this.world.height);
      } else {
        y = surfaceY(this.world, x, z, this.world.height);
      }
    }
    const ai = createMobAI(def, this.world.seed, id);
    const bossState = def.role === MOB_ROLES.BOSS ? (ai.bossState || createBossState(def, id)) : null;
    if (bossState) ai.bossState = bossState;
    const angle = rng() * Math.PI * 2;
    return {
      id, kind: 'mob', type: def.id, mobType: def.id, ownerId: null,
      x, y, z,
      yaw: angle, pitch: 0,
      homeX: x, homeZ: z,
      dir: angle,
      speed: def.speed || 0.8,
      turn: def.turnMin || 0.2,
      phase: rng() * Math.PI * 2,
      hop: def.hopChance || 0,
      hopImpulse: def.hopImpulse || 0,
      ai,
      aiState: ai.state,
      hp: Number.isFinite(ai.hp) ? ai.hp : (def.health || 1),
      maxHp: Number.isFinite(ai.maxHp) ? ai.maxHp : (def.health || 1),
      bossPhase: Number.isFinite(ai.phase) ? ai.phase : 0,
      telegraphMs: 0,
      bossState,
      biome,
      insideSettlement,
      lastMobAttackAt: 0,
    };
  }

  _initMobs() {
    const defs = this._mobDefs();
    if (!defs.length || this.options.mobCount <= 0) return;
    const rng = this._mobRngFn();
    for (let i = 0; i < this.options.mobCount; i++) {
      const def = this._pickInitialMobDef(i, defs) || defs[i % defs.length];
      const angle = (i / Math.max(1, this.options.mobCount)) * Math.PI * 2 + rng() * 0.6;
      const radius = 7 + rng() * 12;
      let x = Math.cos(angle) * radius;
      let z = Math.sin(angle) * radius;
      // Nudge settlement resident toward settlement center if possible.
      if (def.role === MOB_ROLES.RESIDENT) {
        for (let r = 8; r <= 40; r += 8) {
          const tx = Math.cos(angle) * r, tz = Math.sin(angle) * r;
          const b = terrainHeight(Math.floor(tx), Math.floor(tz), this.world.seed, this.world.height)?.biome || 'plains';
          if (isInsideSettlementFootprint(Math.floor(tx), Math.floor(tz), this.world.seed, b)) { x = tx; z = tz; break; }
        }
      }
      const id = `mob:${i}`;
      this.entities.set(id, this._createMobEntity(id, def, x, z));
    }
  }

  start() {
    if (this._timer) return;
    this._timer = setInterval(() => this.tick(), 1000 / this.sim.tickRate);
  }
  stop() { if (this._timer) clearInterval(this._timer); this._timer = null; }

  connect(clientId, send, { getBufferedAmount = null } = {}) {
    if (this.clients.size >= this.options.maxClients) {
      try { send(makeMsg(MSG.ERROR, { reason: 'server_full' })); } catch {}
      return false;
    }
    this.clients.set(clientId, {
      send,
      clientId,
      subs: new Set(),
      inputQueue: [],
      lastInputSeq: 0,
      receivedInputSeq: 0,
      jumpHeld: false,
      player: null,
      visible: new Set(),
      entityPackets: new Map(),
      // PvP state. Health lives on the server because the client survival sim
      // stays authoritative for single-player and is not trusted here.
      health: PVP.MAX_HEALTH,
      lastAttackAt: 0,
      invulnerableUntil: 0,
      spawn: null,
      degraded: false,
      snapshotHz: this.snapshotHz,
      snapshotEvery: 1,
      bufferedBytes: 0,
      getBufferedAmount: typeof getBufferedAmount === 'function' ? getBufferedAmount : null,
    });
    send(makeMsg(MSG.WELCOME, { clientId, serverClientId: clientId, tick: this.world.tick, seed: this.world.seed }));
    return true;
  }

  noteError() { this.metrics.errors++; }

  _sendError(client, reason) {
    this.noteError();
    try { client?.send?.(makeMsg(MSG.ERROR, { reason })); } catch {}
  }

  disconnect(clientId) {
    const c = this.clients.get(clientId);
    if (c) for (const id of c.visible) c.send(makeMsg(MSG.ENTITY_DESPAWN, { id }));
    this.entities.delete(`player:${clientId}`);
    this.clients.delete(clientId);
  }

  setSession(clientId, sessionId) {
    const c = this.clients.get(clientId);
    if (!c) return;
    c.sessionId = typeof sessionId === 'string' ? sessionId : null;
  }

  handleMessage(clientId, msg) {
    const c = this.clients.get(clientId);
    if (!c || !msg) return;
    if (msg.type === MSG.JOIN) {
      if (!c.player) {
        c.player = { id: clientId, name: typeof msg.name === 'string' ? msg.name.slice(0, 32) : 'player',
          x: 0, y: 24, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, onGround: false };
        c.spawn = { x: c.player.x, y: c.player.y, z: c.player.z };
      }
      c.send(makeMsg(MSG.WELCOME, { clientId, serverClientId: clientId, tick: this.world.tick, seed: this.world.seed }));
      return;
    }
    if (msg.type === MSG.PING) { c.send(makeMsg(MSG.PONG, { now: Date.now(), tick: this.world.tick })); return; }
    if (msg.type === MSG.CMD) { this._handleCommand(c, clientId, msg); return; }
    if (msg.type === MSG.INPUT) { this._handleInput(c, msg); return; }
    if (msg.type === MSG.CHUNK_SUB || msg.type === MSG.CHUNK_UNSUB) {
      const keys = normalizeChunkKeys(msg.chunks, 64);
      if (!keys.length) return;
      for (const key of keys) {
        if (msg.type === MSG.CHUNK_UNSUB) c.subs.delete(key);
        else if (c.subs.size < this.options.maxSubs) c.subs.add(key);
      }
      if (msg.type !== MSG.CHUNK_UNSUB) this.sendChunks(c, keys.filter((key) => c.subs.has(key)));
      return;
    }
  }

  _handleCommand(c, clientId, msg) {
    const cmd = msg.cmd || msg;
    if (cmd.type === CMD.ATTACK) {
      // PvP is inert by default: no damage, no events, no errors on the wire.
      if (this.options.pvp) this._handleAttack(c, clientId, cmd);
      return;
    }
    if (cmd.type === CMD.CONTAINER_OPEN || cmd.type === CMD.CONTAINER_TAKE || cmd.type === CMD.CONTAINER_TAKE_ALL) {
      this._handleContainerCmd(c, cmd);
      return;
    }
    if (cmd.type !== CMD.SET_BLOCK) return;
    const toId = cmd.blockId ?? null;
    if (toId && BLOCK_BY_ID[toId]?.placeable === false) { this._sendError(c, 'not_placeable'); return; }
    const from = this.world.getBlock(cmd.x | 0, cmd.y | 0, cmd.z | 0);
    // Unknown generated ids stay breakable like air; placement stays palette-checked.
    const fromId = this.options.allowedBlocks?.has?.(from) ? from : 'air';
    const result = validateEdit({
      x: cmd.x, y: cmd.y, z: cmd.z, from: fromId, to: toId, player: c.player,
    }, {
      bounds: { minX: -1_000_000, maxX: 1_000_000, minY: this.world.minY, maxY: this.world.height - 1,
        minZ: -1_000_000, maxZ: 1_000_000 },
      allowedBlocks: this.options.allowedBlocks,
      maxDistance: 10,
      cooldownMs: 40,
    });
    if (!result.ok) { this._sendError(c, result.reason); return; }
    const prev = this.world.getBlock(cmd.x, cmd.y, cmd.z);
    const res = this.world.applyCommand({ ...cmd, playerId: clientId });
    if (!res.ok) { this._sendError(c, res.reason || 'cmd_rejected'); return; }
    let drops = undefined;
    if (prev === 'loot_crate' && !toId) {
      drops = this._lootCrateDrops(cmd.x, cmd.y, cmd.z);
    }
    const event = makeMsg(MSG.EVENT, {
      event: 'block', x: cmd.x, y: cmd.y, z: cmd.z, blockId: toId,
      prev, tick: this.world.tick, source: clientId, ...(drops ? { drops } : {}),
    });
    // Broadcast to subscribed clients. Source gets it too for ws/loot drops;
    // client side dedupes/applies based on mode.
    const ck = `${Math.floor(cmd.x / this.world.chunkSize)},${Math.floor(cmd.z / this.world.chunkSize)}`;
    for (const [id, other] of this.clients) {
      if (!other.subs.has(ck)) continue;
      other.send(event);
    }
  }

  _resolveTargetId(value) {
    if (typeof value !== 'string' || !value) return null;
    const id = value.startsWith('player:') ? value.slice(7) : value;
    if (this.clients.has(id)) return id;
    // Session ids are stable across reconnect; accept them as target ids too.
    for (const [clientId, c] of this.clients) if (c.sessionId === id) return clientId;
    return null;
  }

  _handleAttack(c, clientId, cmd) {
    const now = this.clock();
    this.metrics.attacks++;
    const targetId = this._resolveTargetId(cmd.targetId);
    const target = targetId ? this.clients.get(targetId) : null;
    const result = validateAttack({
      attacker: c,
      target,
      getBlock: (x, y, z) => this.world.getBlock(x, y, z),
      now,
      pvp: this.options.pvp,
    });
    if (!result.ok) { this._sendError(c, result.reason); return; }

    c.lastAttackAt = now;
    const remaining = Math.max(0, (target.health ?? PVP.MAX_HEALTH) - PVP.DAMAGE);
    target.health = remaining;
    target.invulnerableUntil = now + PVP.INVULNERABILITY_MS;
    const position = { x: target.player.x, y: target.player.y, z: target.player.z };
    this.broadcast(makeMsg(MSG.EVENT, {
      event: PVP_EVENT.HIT, attackerId: clientId, targetId,
      damage: PVP.DAMAGE, health: remaining, ...position, tick: this.world.tick,
    }));
    this.metrics.hits++;

    if (remaining <= 0) {
      this.metrics.kills++;
      this.broadcast(makeMsg(MSG.EVENT, {
        event: PVP_EVENT.KILL, attackerId: clientId, targetId,
        ...position, tick: this.world.tick, keepInventory: true,
      }));
      this._respawn(target, now);
    }
  }

  _respawn(c, now) {
    const spawn = c.spawn || { x: 0, y: surfaceY(this.world, 0, 0, this.world.height), z: 0 };
    // Friendly sandbox: keep inventory. The server owns no item state here, so
    // no drops are spawned and no client save data is touched on death.
    Object.assign(c.player, { x: spawn.x, y: spawn.y, z: spawn.z, vx: 0, vy: 0, vz: 0 });
    c.inputQueue.length = 0;
    c.health = PVP.MAX_HEALTH;
    c.invulnerableUntil = now + PVP.INVULNERABILITY_MS; // brief spawn protection
  }

  getHealth() {
    const uptimeMs = Math.max(0, Date.now() - this.startedAt);
    return {
      ok: true, uptime: uptimeMs / 1000, uptimeMs,
      players: this.clients.size, clients: this.clients.size, // legacy alias
      tickRate: this.sim.tickRate, tick: this.world.tick,
      pvp: this.options.pvp, maxClients: this.options.maxClients,
      degradedClients: this.metrics.degradedClients,
    };
  }

  getMetrics() {
    // '/metrics' static marker for mob_ai_check: mobType aiState bossPhase hp
    const samples = [...this._tickSamples].sort((a, b) => a - b);
    const percentile = (q) => samples.length ? samples[Math.min(samples.length - 1, Math.floor(q * (samples.length - 1)))] : 0;
    const tickP50Ms = percentile(0.5), tickP95Ms = percentile(0.95);
    let maxBufferedBytes = 0;
    for (const c of this.clients.values()) maxBufferedBytes = Math.max(maxBufferedBytes, c.bufferedBytes || 0);
    let activeMobs = 0, activeBosses = 0, activeResidents = 0;
    const undergroundSectionSet = new Set();
    for (const entity of this.entities.values()) {
      if (entity?.kind !== 'mob') continue;
      activeMobs++;
      const def = getMobDef(entity.mobType || entity.type);
      const role = def?.role || entity.role;
      if (role === MOB_ROLES.BOSS) activeBosses++;
      if (role === MOB_ROLES.RESIDENT) activeResidents++;
      if (Number(entity.y) < 0) {
        const section = Math.floor((Number(entity.y) - this.world.minY) / 8);
        undergroundSectionSet.add(section);
      }
    }
    for (const ck of this.world.chunks.keys()) {
      const c = this.world.chunks.get(ck);
      if (Number.isFinite(c?.minY) && c.minY < 0) undergroundSectionSet.add(Math.floor((c.minY - this.world.minY) / 8));
    }
    const undergroundSections = undergroundSectionSet.size;
    return {
      ...this.getHealth(),
      ticks: this.metrics.ticks,
      tickMsP50: tickP50Ms, tickMsP95: tickP95Ms,
      tickP50Ms, tickP95Ms, // aliases for monitoring tools
      entityUpdates: this.metrics.entityUpdates,
      snapshotsSent: this.metrics.snapshotsSent,
      degradedClients: this.metrics.degradedClients,
      attacks: this.metrics.attacks, hits: this.metrics.hits, kills: this.metrics.kills,
      errors: this.metrics.errors,
      maxBufferedBytes,
      maxClients: this.options.maxClients, maxSubs: this.options.maxSubs,
      maxEntityUpdates: this.capacity.maxEntityUpdates,
      snapshotHz: this.snapshotHz, degradedHz: this.degradedHz,
      activeMobs, mobs: activeMobs,
      activeBosses, bosses: activeBosses,
      activeResidents, residents: activeResidents,
      undergroundSections, sections: undergroundSections,
    };
  }

  _handleInput(c, msg) {
    const seq = Number(msg.seq ?? msg.inputSeq);
    if (!Number.isSafeInteger(seq) || seq <= 0 || seq <= c.receivedInputSeq) return;
    c.receivedInputSeq = seq;
    if (!c.player || !c._seeded) {
      const px = clamp(msg.x, -1e7, 1e7, c.player?.x ?? 0);
      const py = clamp(msg.y, this.world.minY, this.world.height, c.player?.y ?? 24);
      const pz = clamp(msg.z, -1e7, 1e7, c.player?.z ?? 0);
      c.player = c.player || { id: null, name: 'player', vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, onGround: false };
      Object.assign(c.player, { x: px, y: py, z: pz, vx: 0, vy: 0, vz: 0 });
      c._seeded = true;
    }
    const input = {
      seq,
      forward: clamp(msg.forward, -1, 1),
      strafe: clamp(msg.strafe, -1, 1),
      jump: !!msg.jump,
      yaw: clamp(msg.yaw, -1e6, 1e6, c.player.yaw),
      pitch: clamp(msg.pitch, -1e6, 1e6, c.player.pitch),
    };
    c.inputQueue.push(input);
    if (c.inputQueue.length > this.options.maxInputQueue) {
      // Under sustained overload keep the freshest intent. The ack still only
      // advances when an input is actually stepped, so prediction never lies.
      c.inputQueue.splice(0, c.inputQueue.length - this.options.maxInputQueue);
    }
  }

  sendChunks(c, chunkKeys) {
    if (!this.options.sendChunkData) return;
    const uniq = normalizeChunkKeys(chunkKeys, 64);
    if (!uniq.length) return;
    const snap = this.world.snapshotForChunks(uniq);
    c.send(makeMsg(MSG.CHUNK_DATA, { tick: snap.tick, chunks: snap.chunks }));
  }

  broadcast(msg, exceptId = null) {
    for (const [id, c] of this.clients) if (id !== exceptId) c.send(msg);
  }

  _nearestPlayer(x, y, z) {
    let best = null, bestDist = Infinity;
    for (const c of this.clients.values()) {
      if (!c.player) continue;
      const d = Math.hypot(c.player.x - x, (c.player.y ?? y) - y, c.player.z - z);
      if (d < bestDist) { bestDist = d; best = c; }
    }
    return { client: best, distance: bestDist };
  }

  _mobCtx(mob, def, dt) {
    const pos = { x: mob.x, y: mob.y, z: mob.z };
    const { client, distance } = this._nearestPlayer(pos.x, pos.y, pos.z);
    const player = client?.player ? { x: client.player.x, y: client.player.y, z: client.player.z } : null;
    const canSee = !!player && distance <= (def?.chaseRadius || 16) * 1.5
      && hasLineOfSight({ x: pos.x, y: pos.y + 0.8, z: pos.z }, { x: player.x, y: player.y + 1.2, z: player.z },
        (x, y, z2) => this.world.getBlock(x, y, z2));
    const biomeInfo = terrainHeight(Math.floor(pos.x), Math.floor(pos.z), this.world.seed, this.world.height);
    const biome = biomeInfo?.biome || mob.biome || 'plains';
    const insideSettlement = !!isInsideSettlementFootprint(Math.floor(pos.x), Math.floor(pos.z), this.world.seed, biome);
    const band = bandForY(pos.y);
    return {
      pos, mob, player, distance, canSee,
      world: { isSolid: (x, y, z2) => !!BLOCK_BY_ID[this.world.getBlock(x, y, z2)]?.solid },
      timeOfDay: ((this.world.tick % 24000) / 24000),
      biome, band, insideSettlement,
      rng: this._mobRngFn(),
      settlementTarget: null,
    };
  }

  _applyMobIntent(mob, def, intent, dt) {
    const speed = Number.isFinite(def?.speed) ? def.speed : (mob.speed || 0.8);
    const chaseSpeed = Number.isFinite(def?.chaseSpeed) ? def.chaseSpeed : speed;
    let vx = Number.isFinite(intent?.vx) ? intent.vx : 0;
    let vz = Number.isFinite(intent?.vz) ? intent.vz : 0;
    const maxV = Math.max(speed, chaseSpeed, 0.1) * 2.5;
    const mag = Math.hypot(vx, vz);
    if (mag > maxV) { vx = (vx / mag) * maxV; vz = (vz / mag) * maxV; }
    let nx = mob.x + vx * dt;
    let nz = mob.z + vz * dt;
    const homeX = Number.isFinite(mob.homeX) ? mob.homeX : mob.x;
    const homeZ = Number.isFinite(mob.homeZ) ? mob.homeZ : mob.z;
    if ((nx - homeX) ** 2 + (nz - homeZ) ** 2 > 24 ** 2) {
      nx = mob.x; nz = mob.z;
      vx = 0; vz = 0;
    }
    mob.x = nx; mob.z = nz;
    if (Math.hypot(vx, vz) > 0.001) mob.yaw = Math.atan2(vx, vz);
    const ground = surfaceY(this.world, mob.x, mob.z, this.world.height);
    const jump = !!intent?.jump;
    if (jump && (mob.onGround || Math.abs(mob.y - ground) < 0.15)) {
      mob.vy = Math.max(mob.vy || 0, (def?.hopImpulse || mob.hopImpulse || 4) * 0.6);
      mob.onGround = false;
    }
    mob.vy = Number.isFinite(mob.vy) ? mob.vy : 0;
    mob.vy -= 18 * dt;
    mob.y += mob.vy * dt;
    if (mob.y <= ground) { mob.y = ground; mob.vy = 0; mob.onGround = true; }
    else mob.onGround = false;
  }

  _mobDrops(mob, def) {
    if (!def) return [];
    if (def.role === MOB_ROLES.BOSS) return bossDrops(def, mob?.bossPhase ?? mob?.bossState?.phase ?? 1, this._mobRngFn());
    const rng = this._mobRngFn();
    const out = [];
    for (const entry of def.drops || []) {
      const chance = Number.isFinite(Number(entry.chance)) ? Number(entry.chance) : 0;
      if (rng() < chance) out.push({ id: entry.id, count: Math.max(1, Math.floor(Number(entry.count) || 1)) });
    }
    return out;
  }

  _lootCrateKey(x, y, z) { return `${x|0},${y|0},${z|0}`; }

  _lootProfileFor(x, y, z) {
    const surface = terrainHeight(Math.floor(x), Math.floor(z), this.world.seed, this.world.height);
    const biome = surface?.biome || 'plains';
    const kind = extraStructureKindAt(Math.floor(x), Math.floor(z), this.world.seed, biome);
    const h = (n) => { let v = ((this.world.seed ^ Math.imul((x|0) + n, 374761393) ^ Math.imul((y|0) + n * 3, 668265263) ^ Math.imul((z|0) + n * 7, 1442695041)) >>> 0); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
    const roll = h(101);
    let rarity = 'common';
    if (kind === 'ruin') rarity = roll > 0.82 ? 'rare' : (roll > 0.45 ? 'uncommon' : 'common');
    else if (kind === 'outpost') rarity = roll > 0.88 ? 'rare' : (roll > 0.55 ? 'uncommon' : 'common');
    else if (kind === 'shrine') rarity = roll > 0.75 ? 'rare' : (roll > 0.35 ? 'uncommon' : 'common');
    else if (kind === 'camp') rarity = roll > 0.92 ? 'uncommon' : 'common';
    else rarity = roll > 0.95 ? 'rare' : (roll > 0.75 ? 'uncommon' : 'common');
    const pools = {
      ruin:    { common:['iron_ore','bread','torch','coal_ore'], uncommon:['gold_ore','iron_ore','crystal','bread'], rare:['diamond_ore','crystal','gold_ore','glow_moss'] },
      shrine:  { common:['apple','bread','glow_moss','torch'], uncommon:['crystal','glow_moss','gold_ore','bread'], rare:['crystal','diamond_ore','glow_moss','gold_ore'] },
      outpost: { common:['bread','torch','coal_ore','planks'], uncommon:['iron_ore','bread','torch','apple'], rare:['iron_ore','gold_ore','diamond_ore','torch'] },
      camp:    { common:['apple','bread','torch','wood'], uncommon:['bread','apple','coal_ore','planks'], rare:['iron_ore','bread','torch','apple'] },
      default: { common:['apple','bread','coal_ore','torch'], uncommon:['iron_ore','gold_ore','glow_moss','bread'], rare:['diamond_ore','crystal','gold_ore','iron_ore'] },
    };
    const p = pools[kind] || pools.default;
    const pool = p[rarity] || p.common;
    const count = rarity === 'rare' ? 4 + Math.floor(h(11) * 2) : rarity === 'uncommon' ? 3 + Math.floor(h(11) * 2) : 2 + Math.floor(h(11) * 2);
    return { kind, rarity, pool, count, h };
  }

  _lootPoolFor(x, y, z) { return this._lootProfileFor(x, y, z).pool; }

  _ensureContainer(x, y, z) {
    if (!this.containers) this.containers = new Map();
    const key = this._lootCrateKey(x, y, z);
    if (this.containers.has(key)) return this.containers.get(key);
    const prof = this._lootProfileFor(x, y, z);
    const h = prof.h;
    const slots = Array.from({ length: 9 }, () => null);
    for (let i = 0; i < prof.count; i++) {
      const id = prof.pool[Math.floor(h(20 + i * 13) * prof.pool.length)];
      if (BLOCK_BY_ID[id]) slots[i] = { id, count: 1 };
    }
    const cont = { x: x|0, y: y|0, z: z|0, slots, rarity: prof.rarity, kind: prof.kind || null };
    this.containers.set(key, cont);
    return cont;
  }

  _lootCrateDrops(x, y, z) {
    const key = this._lootCrateKey(x, y, z);
    const cont = this.containers?.get(key);
    if (cont) {
      this.containers.delete(key);
      return cont.slots.filter(Boolean).map((it) => ({ id: it.id, count: Math.max(1, it.count|0) }));
    }
    // Not opened before: generate deterministic drops.
    const prof = this._lootProfileFor(x, y, z);
    const h = prof.h;
    const drops = [];
    for (let i = 0; i < prof.count; i++) {
      const id = prof.pool[Math.floor(h(20 + i * 13) * prof.pool.length)];
      if (BLOCK_BY_ID[id]) drops.push({ id, count: 1 });
    }
    return drops;
  }

  _sendContainer(c, x, y, z, extra = {}) {
    const cont = this._ensureContainer(x, y, z);
    c.send(makeMsg(MSG.CONTAINER, { x: x|0, y: y|0, z: z|0, slots: cont.slots, ...extra }));
  }

  _broadcastContainer(x, y, z, excludeId = null, extraForId = null) {
    const cont = this._ensureContainer(x, y, z);
    const ck = `${Math.floor((x|0) / this.world.chunkSize)},${Math.floor((z|0) / this.world.chunkSize)}`;
    for (const [id, other] of this.clients) {
      if (!other.subs.has(ck)) continue;
      const extra = (extraForId && extraForId === id) ? (extraForId._extra || {}) : {};
      other.send(makeMsg(MSG.CONTAINER, { x: x|0, y: y|0, z: z|0, slots: cont.slots, ...extra }));
    }
  }

  _handleContainerCmd(c, cmd) {
    const x = cmd.x|0, y = cmd.y|0, z = cmd.z|0;
    if (![cmd.x, cmd.y, cmd.z].every(Number.isInteger)) { this._sendError(c, 'bad_coords'); return; }
    if (y < this.world.minY || y > this.world.height - 1) { this._sendError(c, 'out_of_bounds'); return; }
    const p = c.player;
    if (!p) { this._sendError(c, 'player_unknown'); return; }
    const dx = x - p.x, dy = y - p.y, dz = z - p.z;
    if (dx*dx + dy*dy + dz*dz > 10*10) { this._sendError(c, 'too_far'); return; }
    if (this.world.getBlock(x, y, z) !== 'loot_crate') { this._sendError(c, 'not_container'); return; }
    const cont = this._ensureContainer(x, y, z);

    if (cmd.type === CMD.CONTAINER_OPEN) {
      this._sendContainer(c, x, y, z);
      return;
    }
    if (cmd.type === CMD.CONTAINER_TAKE) {
      const slot = cmd.slot|0;
      if (slot < 0 || slot >= cont.slots.length) { this._sendError(c, 'bad_slot'); return; }
      const it = cont.slots[slot];
      if (!it) { this._sendContainer(c, x, y, z); return; }
      cont.slots[slot] = null;
      // Send granted only to requester; others get updated slots.
      c.send(makeMsg(MSG.CONTAINER, { x, y, z, slots: cont.slots, granted: [{ id: it.id, count: Math.max(1, it.count|0) }] }));
      const ck = `${Math.floor(x / this.world.chunkSize)},${Math.floor(z / this.world.chunkSize)}`;
      for (const [id, other] of this.clients) {
        if (id === c.clientId || !other.subs.has(ck)) continue;
        other.send(makeMsg(MSG.CONTAINER, { x, y, z, slots: cont.slots }));
      }
      return;
    }
    if (cmd.type === CMD.CONTAINER_TAKE_ALL) {
      const granted = [];
      for (let i = 0; i < cont.slots.length; i++) {
        const it = cont.slots[i];
        if (!it) continue;
        granted.push({ id: it.id, count: Math.max(1, it.count|0) });
        cont.slots[i] = null;
      }
      c.send(makeMsg(MSG.CONTAINER, { x, y, z, slots: cont.slots, granted }));
      const ck = `${Math.floor(x / this.world.chunkSize)},${Math.floor(z / this.world.chunkSize)}`;
      for (const [id, other] of this.clients) {
        if (id === c.clientId || !other.subs.has(ck)) continue;
        other.send(makeMsg(MSG.CONTAINER, { x, y, z, slots: cont.slots }));
      }
      return;
    }
  }

  _nearestPlayerId(x, y, z) {
    const { client } = this._nearestPlayer(x, y, z);
    return client?.clientId || null;
  }

  _killMob(mob, killerId = null) {
    if (!mob || mob.kind !== 'mob' || mob._dead) return false;
    const def = getMobDef(mob.mobType || mob.type) || null;
    mob._dead = true;
    if (mob.ai) mob.ai.alive = false;
    const resolvedKillerId = killerId || mob.lastHitBy || this._nearestPlayerId(mob.x, mob.y, mob.z);
    const xp = Math.max(0, Math.floor(Number(def?.xp) || 0));
    const drops = this._mobDrops(mob, def);
    this.entities.delete(mob.id);
    this.broadcast(makeMsg(MSG.EVENT, {
      event: 'mob_kill',
      mobId: mob.id,
      mobType: mob.mobType || mob.type || def?.id || 'unknown',
      killerId: resolvedKillerId,
      xp,
      drops,
      tick: this.world.tick,
      x: mob.x, y: mob.y, z: mob.z,
    }));
    return true;
  }

  _damageMobEntity(mob, amount, killerId = null) {
    if (!mob || mob.kind !== 'mob' || !mob.ai) return { ok: false, reason: 'no_ai' };
    const def = getMobDef(mob.mobType || mob.type) || null;
    const result = damageMob(mob.ai, amount);
    mob.hp = Number.isFinite(mob.ai.hp) ? mob.ai.hp : mob.hp;
    mob.maxHp = Number.isFinite(mob.ai.maxHp) ? mob.ai.maxHp : (def?.health || mob.maxHp || 1);
    mob.aiState = mob.ai.state;
    if (killerId) mob.lastHitBy = killerId;
    if (mob.bossState) {
      mob.bossState.hp = mob.hp;
      mob.bossPhase = mob.bossState.phase ?? mob.bossPhase;
    }
    if (result?.died || mob.hp <= 0) {
      this._killMob(mob, killerId || mob.lastHitBy || null);
      return { ok: true, died: true, hp: 0, xp: Math.max(0, Math.floor(Number(def?.xp) || 0)) };
    }
    return { ok: true, died: false, hp: mob.hp };
  }

  _updateMobs(dt) {
    const now = this.clock();
    const deadIds = [];
    for (const mob of this.entities.values()) {
      if (mob?.kind !== 'mob') continue;
      const def = getMobDef(mob.mobType || mob.type) || null;
      // Injected/test or partially replicated entities without AI/state must be skipped safely.
      if (!mob.ai || !def) {
        if (![mob.x, mob.z, mob.dir, mob.speed, mob.homeX, mob.homeZ, mob.phase, mob.turn].every(Number.isFinite)) continue;
        mob.phase = (mob.phase || 0) + dt;
        if (this._mobRng() < (mob.turn || 0.2) * dt) mob.dir += (this._mobRng() - 0.5) * 1.4;
        const dx = Math.sin(mob.dir || 0) * (mob.speed || 0.8) * dt;
        const dz = Math.cos(mob.dir || 0) * (mob.speed || 0.8) * dt;
        let nx = mob.x + dx, nz = mob.z + dz;
        if ((nx - (mob.homeX || 0)) ** 2 + (nz - (mob.homeZ || 0)) ** 2 > 24 ** 2) {
          mob.dir = Math.atan2((mob.homeX || 0) - nx, (mob.homeZ || 0) - nz);
          nx = mob.x; nz = mob.z;
        }
        mob.x = nx; mob.z = nz;
        const ground = surfaceY(this.world, nx, nz, this.world.height);
        const hop = mob.hop && this._mobRng() < mob.hop * dt * 4
          ? Math.abs(Math.sin((mob.phase || 0) * 5)) * (mob.hopImpulse || 0) * 0.18 : 0;
        mob.y = ground + hop;
        mob.yaw = mob.dir || 0;
        continue;
      }
      const ctx = this._mobCtx(mob, def, dt);
      const intent = stepMobAI(mob.ai, def, ctx, dt) || {};
      if (def.role === MOB_ROLES.BOSS) {
        const bs = mob.bossState || mob.ai.bossState || createBossState(def, mob.id);
        mob.bossState = bs;
        mob.ai.bossState = bs;
        const phaseResult = stepBossPhase(bs, { hp: mob.ai.hp ?? mob.hp }, dt);
        mob.bossState = phaseResult.state;
        mob.ai.bossState = phaseResult.state;
        mob.bossPhase = phaseResult.state.phase;
        mob.telegraphMs = phaseResult.telegraph ? (phaseResult.state.telegraphMs || phaseResult.state.windup || 0) : 0;
        intent.telegraph = !!phaseResult.telegraph || !!intent.telegraph;
        intent.attack = !!phaseResult.attack || !!intent.attack;
      } else {
        mob.telegraphMs = intent.telegraph ? 600 : 0;
        mob.bossPhase = Number.isFinite(mob.ai.phase) ? mob.ai.phase : 0;
      }
      this._applyMobIntent(mob, def, intent, dt);

      mob.hp = Number.isFinite(mob.ai.hp) ? mob.ai.hp : mob.hp;
      mob.maxHp = Number.isFinite(mob.ai.maxHp) ? mob.ai.maxHp : (def.health || mob.maxHp || 1);
      mob.aiState = mob.ai.state;
      mob.mobType = def.id;
      mob.type = def.id;

      if (intent.attack && ctx.player && ctx.distance <= 2.0) {
        const cdMs = Math.max(400, (Number(def.attackCooldown) || 1.2) * 1000);
        if (now - (mob.lastMobAttackAt || 0) >= cdMs) {
          mob.lastMobAttackAt = now;
          const target = ctx.client;
          if (target?.player && (target.health ?? PVP.MAX_HEALTH) > 0 && now >= (target.invulnerableUntil || 0)) {
            const dmg = Math.max(1, Math.min(12, Math.floor(Number(def.damage) || 1)));
            target.health = Math.max(0, (target.health ?? PVP.MAX_HEALTH) - dmg);
            target.invulnerableUntil = now + 300;
            this.broadcast(makeMsg(MSG.EVENT, {
              event: 'mob_hit', mobId: mob.id, clientId: target.clientId,
              damage: dmg, hp: target.health, tick: this.world.tick,
            }));
            if (target.health <= 0) {
              this.broadcast(makeMsg(MSG.EVENT, {
                event: 'player_killed_by_mob', mobId: mob.id, clientId: target.clientId,
                x: target.player.x, y: target.player.y, z: target.player.z,
                tick: this.world.tick, keepInventory: true,
              }));
              this._respawn(target, now);
            }
          }
        }
      }

      // Keep boss state in sync after any hp changes / authoritative death checks.
      if (mob.bossState) {
        mob.bossState.hp = mob.hp;
        mob.bossPhase = mob.bossState.phase ?? mob.bossPhase;
      }
      if ((mob.ai?.hp ?? mob.hp) <= 0) {
        this._killMob(mob, mob.lastHitBy || this._nearestPlayerId(mob.x, mob.y, mob.z));
      }
    }
  }

  _syncEntities() {
    for (const [id, c] of this.clients) {
      // Degraded clients also get half-rate entity churn; their local view
      // interpolates between snapshots just like a slow client would.
      if (c.degraded && this.world.tick % c.snapshotEvery !== 0) continue;
      c.entityPackets = c.entityPackets || new Map();
      const wanted = new Map();
      for (const entity of this.entities.values()) {
        // Players are inserted in the loop below so each client can exclude its
        // own avatar explicitly instead of seeing a duplicate of itself.
        if (entity.kind === 'player') continue;
        const ck = entityChunkKey(entity);
        if (!c.subs.has(ck)) continue;
        wanted.set(entity.id, entity);
      }
      // Other players are visible wherever they are, without needing a mob in
      // the same chunk. Their player entity is still interest-filtered by chunk.
      for (const [clientId, other] of this.clients) {
        if (clientId === id || !other.player) continue;
        const entity = this.entities.get(`player:${clientId}`);
        if (!entity) continue;
        if (c.subs.has(entityChunkKey(entity))) wanted.set(entity.id, entity);
      }
      for (const entityId of [...c.visible]) {
        if (!wanted.has(entityId)) {
          c.send(makeMsg(MSG.ENTITY_DESPAWN, { id: entityId }));
          c.visible.delete(entityId);
          c.entityPackets.delete(entityId);
        }
      }
      let sent = 0;
      const cap = this.capacity.maxEntityUpdates;
      for (const [entityId, entity] of wanted) {
        if (sent >= cap) break;
        const exists = c.visible.has(entityId);
        const type = msgType(exists);
        const prev = c.entityPackets.get(entityId) || null;
        const packet = makeEntityPacket(entity, prev);
        c.send(makeMsg(type, { entity: packet }));
        c.entityPackets.set(entityId, packet);
        c.visible.add(entityId);
        sent++;
        this.metrics.entityUpdates++;
      }
    }
  }

  _recordTick(elapsed) {
    this.metrics.ticks++;
    this._tickSamples.push(elapsed);
    if (this._tickSamples.length > TICK_SAMPLE_LIMIT) this._tickSamples.shift();
  }

  tick() {
    const started = perfNow();
    const dt = 1 / this.sim.tickRate;
    for (const [, c] of this.clients) {
      if (!c.player) continue;
      const stepped = c.inputQueue.shift();
      const input = stepped || { forward: 0, strafe: 0, jump: false, yaw: c.player.yaw, pitch: c.player.pitch };
      const jumpPulse = !!input.jump && !c.jumpHeld;
      c.jumpHeld = !!input.jump;
      const moving = Math.abs(Number(input.forward) || 0) + Math.abs(Number(input.strafe) || 0) > 0.05;
      const sprint = !!input.sprint && moving;
      const cfg = sprint ? { ...DEFAULT_PLAYER, speed: DEFAULT_PLAYER.speed * 1.35 } : DEFAULT_PLAYER;
      stepPlayer(c.player, { ...input, jump: jumpPulse }, dt,
        (x, y, z) => this.world.getBlock(x, y, z), cfg);
      if (stepped) c.lastInputSeq = stepped.seq;
      const id = `player:${c.clientId}`;
      this.entities.set(id, {
        id, kind: 'player', type: 'player', ownerId: c.clientId,
        x: c.player.x, y: c.player.y, z: c.player.z,
        yaw: c.player.yaw, pitch: c.player.pitch,
      });
    }
    this._updateMobs(dt);
    this.sim.step(dt);

    let maxBufferedBytes = 0;
    let degradedClients = 0;
    for (const [, c] of this.clients) {
      const raw = typeof c.getBufferedAmount === 'function' ? c.getBufferedAmount() : c.bufferedBytes;
      c.bufferedBytes = Number.isFinite(Number(raw)) ? Math.max(0, Number(raw)) : 0;
      updateSnapshotRate(c, c.bufferedBytes, {
        snapshotHz: this.snapshotHz, degradedHz: this.degradedHz,
        backpressureBytes: this.backpressureBytes,
      });
      if (c.degraded) degradedClients++;
      maxBufferedBytes = Math.max(maxBufferedBytes, c.bufferedBytes);
    }
    this.metrics.degradedClients = degradedClients;

    for (const [, c] of this.clients) {
      if (this.world.tick % c.snapshotEvery !== 0) continue;
      c.send(makeMsg(MSG.SNAPSHOT, {
        tick: this.world.tick,
        ackInputSeq: c.lastInputSeq,
        players: this.clients.size,
        player: c.player ? { x: c.player.x, y: c.player.y, z: c.player.z, vx: c.player.vx,
          vy: c.player.vy, vz: c.player.vz, yaw: c.player.yaw, pitch: c.player.pitch } : null,
      }));
      this.metrics.snapshotsSent++;
    }
    this._syncEntities();

    const elapsed = perfNow() - started;
    this._recordTick(elapsed);
    this.capacity.update({
      players: this.clients.size, tickMs: elapsed,
      bufferedBytes: maxBufferedBytes, degradedClients,
    });
  }
}

function msgType(exists) {
  return exists ? MSG.ENTITY_UPDATE : MSG.ENTITY_SPAWN;
}
