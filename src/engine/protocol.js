/**
 * Cross-platform network protocol. JSON today, binary codec later.
 * Designed for authoritative server + client prediction.
 */
// Protocol 2 keeps the v146 JSON envelope but adds signed Y, mob/AI state and
// change-only equipment on entity packets. Capacity and tick-rate are defined
// below and are deliberately unchanged from v146.
export const PROTOCOL_VERSION = 2;
export const LEGACY_PROTOCOL_VERSION = 1;

export const MSG = Object.freeze({
  HELLO: 'hello',
  WELCOME: 'welcome',
  JOIN: 'join',
  PING: 'ping',
  PONG: 'pong',
  INPUT: 'input',           // client -> server: movement/actions
  CMD: 'cmd',               // client -> server: block edit/craft/etc, validated server-side
  SNAPSHOT: 'snapshot',     // server -> client: full/partial state
  CHUNK_DATA: 'chunk_data', // server -> client
  CHUNK_SUB: 'chunk_sub',
  CHUNK_UNSUB: 'chunk_unsub',
  ENTITY_SPAWN: 'entity_spawn',
  ENTITY_UPDATE: 'entity_update',
  ENTITY_DESPAWN: 'entity_despawn',
  EVENT: 'event',           // reliable game events
  ERROR: 'error',
  CONTAINER: 'container', // server -> client: container state
});

export function encode(msg) { return JSON.stringify(msg); }
export function decode(text) {
  try { return JSON.parse(text); } catch { return null; }
}

export function makeMsg(type, payload = {}, seq = 0) {
  return { v: PROTOCOL_VERSION, type, seq, t: Date.now(), ...payload };
}

// Entity packets are the only place protocol 2 differs on the wire. Equipment
// is omitted unless the caller passes a different map than last acknowledged
// for that client; this keeps the 20 Hz snapshot budget unchanged.
export function equipmentSignature(equipment) {
  if (!equipment || typeof equipment !== 'object') return '';
  return Object.keys(equipment).sort().map((slot) => `${slot}:${equipment[slot] ?? ''}`).join('|');
}

export function makeEntityPacket(entity, previous = null) {
  const packet = {
    id: entity.id,
    kind: entity.kind,
    type: entity.type,
    ownerId: entity.ownerId || null,
    x: Math.round(entity.x * 1000) / 1000,
    y: Math.round(entity.y * 1000) / 1000,
    z: Math.round(entity.z * 1000) / 1000,
    yaw: Math.round(entity.yaw * 1000) / 1000,
    pitch: Math.round(entity.pitch * 1000) / 1000,
  };
  if (entity.mobType != null) packet.mobType = entity.mobType;
  if (entity.aiState != null) packet.aiState = entity.aiState;
  if (entity.telegraphMs != null) packet.telegraphMs = entity.telegraphMs;
  if (entity.bossPhase != null) packet.bossPhase = entity.bossPhase;
  if (entity.hp != null && Number.isFinite(entity.hp)) packet.hp = Math.round(entity.hp * 100) / 100;
  if (entity.equipment && typeof entity.equipment === 'object') {
    const signature = equipmentSignature(entity.equipment);
    if (signature !== equipmentSignature(previous?.equipment)) packet.equipment = { ...entity.equipment };
  }
  return packet;
}

// Server capacity defaults. The WS host and tests import these so limits stay
// in one place; the values are intentionally conservative for 20 Hz ticking.
export const MAX_CLIENTS = 32;
export const MAX_SUBS = 64;
export const MAX_ENTITY_UPDATES = 32;
export const MIN_ENTITY_UPDATES = 4;
export const SNAPSHOT_HZ = 20;
export const DEGRADED_SNAPSHOT_HZ = 10;
export const BACKPRESSURE_BYTES = 256 * 1024;
export const BACKPRESSURE_RESTORE_RATIO = 0.5;

// Commands carried by MSG.CMD: { cmd: { type, ... } }.
export const CMD = Object.freeze({
  SET_BLOCK: 'set_block',
  ATTACK: 'attack',
  CONTAINER_OPEN: 'container_open',
  CONTAINER_TAKE: 'container_take',
  CONTAINER_TAKE_ALL: 'container_take_all',
});

// Reliable MSG.EVENT names for opt-in PvP.
export const PVP_EVENT = Object.freeze({
  HIT: 'pvp_hit',
  KILL: 'pvp_kill',
});

export const PVP = Object.freeze({
  DAMAGE: 4,
  MAX_HEALTH: 20,
  RANGE: 3.5,
  COOLDOWN_MS: 600,
  INVULNERABILITY_MS: 500,
});

/** Client-side helper: build the MSG.CMD payload for an attack. */
export function makeAttackCmd(targetId) {
  const cmd = { type: CMD.ATTACK };
  if (typeof targetId === 'string' && targetId) cmd.targetId = targetId;
  return cmd;
}

export function isAttackCmd(value) {
  const cmd = value?.cmd || value;
  return !!cmd && cmd.type === CMD.ATTACK;
}

// Input command shape for prediction/reconciliation
export function makeInputCmd({ seq, dt, forward=0, strafe=0, jump=false, yaw=0, pitch=0, actions=[] }) {
  return { seq, dt, forward, strafe, jump, yaw, pitch, actions };
}
