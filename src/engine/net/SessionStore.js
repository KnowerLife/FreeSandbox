import { MSG, PROTOCOL_VERSION, makeMsg } from '../protocol.js?v=148a';

export const SNAPSHOT_VERSION = 1;

const PLAYER_FIELDS = ['vx', 'vy', 'vz', 'yaw', 'pitch'];

function sanitizePlayer(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const pos = Array.isArray(src.pos) ? src.pos : null;
  const x = Number(pos ? pos[0] : src.x);
  const y = Number(pos ? pos[1] : src.y);
  const z = Number(pos ? pos[2] : src.z);
  if (![x, y, z].every(Number.isFinite)) return null;
  const player = { x, y, z };
  for (const field of PLAYER_FIELDS) {
    const value = Number(src[field]);
    player[field] = Number.isFinite(value) ? value : 0;
  }
  return player;
}

function normalizeSnapshot(playerId, snapshot, now) {
  if (!snapshot || typeof snapshot !== 'object') return null;
  const version = snapshot.version === undefined ? SNAPSHOT_VERSION : Number(snapshot.version);
  // v0 snapshots stored as { pos:[x,y,z] } are migrated to the v1 player shape.
  if (!Number.isInteger(version) || version < 0 || version > SNAPSHOT_VERSION) return null;
  const player = sanitizePlayer(snapshot.player || snapshot);
  if (!player) return null;
  const lastInputSeq = Number(snapshot.lastInputSeq);
  const tick = Number(snapshot.tick);
  const updatedAt = Number(snapshot.updatedAt);
  return {
    playerId: String(playerId),
    version: SNAPSHOT_VERSION,
    updatedAt: Number.isFinite(updatedAt) ? updatedAt : now,
    tick: Number.isFinite(tick) ? Math.max(0, Math.floor(tick)) : 0,
    lastInputSeq: Number.isFinite(lastInputSeq) ? Math.max(0, Math.floor(lastInputSeq)) : 0,
    player,
    chunks: Array.isArray(snapshot.chunks) ? snapshot.chunks.filter((k) => typeof k === 'string') : [],
  };
}

function copySnapshot(snapshot) {
  return { ...snapshot, player: { ...snapshot.player }, chunks: [...snapshot.chunks] };
}

/** In-memory authoritative session snapshots for disconnect/reconnect resync. */
export class SessionStore {
  constructor({ now = () => Date.now() } = {}) {
    this.sessions = new Map(); // playerId -> normalized snapshot
    this.now = now;
  }

  saveSession(playerId, snapshot) {
    if (playerId === null || playerId === undefined) return false;
    const normalized = normalizeSnapshot(playerId, snapshot, this.now());
    if (!normalized) return false;
    this.sessions.set(normalized.playerId, normalized);
    return true;
  }

  loadSession(playerId) {
    const snapshot = this.sessions.get(String(playerId));
    return snapshot ? copySnapshot(snapshot) : null;
  }

  clearSession(playerId) {
    return this.sessions.delete(String(playerId));
  }

  hasSession(playerId) {
    return this.sessions.has(String(playerId));
  }

  /** Backward-compatible WELCOME packet carrying everything needed to resync. */
  makeResumePacket(playerId, extra = {}) {
    const snapshot = this.sessions.get(String(playerId));
    if (!snapshot) return null;
    const tick = Number(extra.tick);
    const seed = Number(extra.seed);
    return makeMsg(MSG.WELCOME, {
      clientId: snapshot.playerId,
      // The saved player id is stable across reconnects, but entity ownership
      // must follow the live socket. Send both so clients can prefer the latter.
      serverClientId: typeof extra.serverClientId === 'string' ? extra.serverClientId : undefined,
      resume: true,
      tick: Number.isFinite(tick) ? Math.floor(tick) : snapshot.tick,
      seed: Number.isFinite(seed) ? Math.floor(seed) : 0,
      ackInputSeq: snapshot.lastInputSeq,
      player: { ...snapshot.player },
      chunks: [...snapshot.chunks],
    });
  }
}

export function createSessionStore(options) {
  return new SessionStore(options);
}
