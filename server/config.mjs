/**
 * Environment-derived configuration for the dedicated authoritative server.
 * There are no CLI flags in the legacy entry point: parsing here is env-only
 * and deliberately preserves the original `process.env.X || default` semantics.
 */
import { BLOCKS, WORLD_MIN_Y } from '../src/core/constants.js';
import {
  MAX_CLIENTS, MAX_SUBS, MAX_ENTITY_UPDATES, SNAPSHOT_HZ,
  DEGRADED_SNAPSHOT_HZ, BACKPRESSURE_BYTES,
} from '../src/engine/protocol.js';
import { makeChunk } from './ws/chunks.mjs';

const palette = new Set([...BLOCKS.map((b) => b.id), 'air']);

export function loadConfig(env = process.env) {
  let authRegistry = {};
  try { authRegistry = JSON.parse(env.AUTH_TOKENS || '{}'); } catch { authRegistry = {}; }
  const hasAuth = authRegistry && typeof authRegistry === 'object' && Object.keys(authRegistry).length > 0;

  return {
    seed: Number(env.SEED || 1337),
    height: 24,
    chunkSize: 16,
    generator: makeChunk,
    tickRate: SNAPSHOT_HZ,
    allowedBlocks: palette,
    // Opt-in PvP: anything other than PVP=1 leaves existing sessions non-violent.
    pvp: env.PVP === '1',
    maxClients: MAX_CLIENTS,
    maxSubs: MAX_SUBS,
    maxEntityUpdates: MAX_ENTITY_UPDATES,
    snapshotHz: SNAPSHOT_HZ,
    degradedHz: DEGRADED_SNAPSHOT_HZ,
    backpressureBytes: BACKPRESSURE_BYTES,
    // Hardening is opt-in/additive: legacy clients without tokens keep working.
    authRegistry,
    hasAuth,
    maxMsgsPerSec: Number(env.MAX_MSGS_PER_SEC || 200),
    maxEditsPerSec: Number(env.MAX_EDITS_PER_SEC || 30),
    // 8787 is occupied by Docker on the dev LAN; 8788 is the active WS port.
    port: Number(env.PORT || 8788),
    minY: WORLD_MIN_Y,
  };
}
