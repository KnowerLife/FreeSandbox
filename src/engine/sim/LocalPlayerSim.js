import { CHUNK_SIZE, WORLD_HEIGHT } from '../voxel/coords.js?v=148a';

export const DEFAULT_PLAYER = { height: 1.7, radius: 0.3, speed: 5.2, jump: 8.5, gravity: 24 };

export function createPlayerState(spawn, opts = {}) {
  return {
    x: spawn.x, y: spawn.y, z: spawn.z,
    vx: 0, vy: 0, vz: 0,
    yaw: 0, pitch: 0,
    onGround: false,
    radius: opts.radius ?? DEFAULT_PLAYER.radius,
    height: opts.height ?? DEFAULT_PLAYER.height,
  };
}

function isSolid(getBlock, x, y, z) {
  const id = getBlock(x, y, z);
  return !!id && id !== 'air' && id !== 'water';
}

function collides(getBlock, x, y, z, r, h) {
  const minX = Math.floor(x - r), maxX = Math.floor(x + r);
  const minY = Math.floor(y - h), maxY = Math.floor(y);
  const minZ = Math.floor(z - r), maxZ = Math.floor(z + r);
  for (let bx = minX; bx <= maxX; bx++) for (let by = minY; by <= maxY; by++) for (let bz = minZ; bz <= maxZ; bz++) {
    if (isSolid(getBlock, bx, by, bz)) return true;
  }
  return false;
}

function inWater(getBlock, x, y, z) {
  return getBlock(Math.floor(x), Math.floor(y - 1), Math.floor(z)) === 'water';
}

export function stepPlayer(state, input, dt, getBlock, cfg = DEFAULT_PLAYER) {
  const s = state;
  s.yaw = input.yaw ?? s.yaw;
  s.pitch = Math.max(-1.4, Math.min(1.4, input.pitch ?? s.pitch));
  const forwardX = -Math.sin(s.yaw), forwardZ = -Math.cos(s.yaw);
  const rightX = Math.cos(s.yaw), rightZ = -Math.sin(s.yaw);
  let mx = (input.forward || 0) * forwardX + (input.strafe || 0) * rightX;
  let mz = (input.forward || 0) * forwardZ + (input.strafe || 0) * rightZ;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const water = inWater(getBlock, s.x, s.y, s.z);
  const speed = (cfg.speed || DEFAULT_PLAYER.speed) * (water ? 0.55 : 1);
  s.vx = mx * speed; s.vz = mz * speed;
  s.vy -= (cfg.gravity || DEFAULT_PLAYER.gravity) * dt * (water ? 0.35 : 1);
  if (water) s.vy = Math.max(s.vy, -3.2);
  if (input.jump) {
    if (water) s.vy = 3.4;
    else if (s.onGround) { s.vy = cfg.jump || DEFAULT_PLAYER.jump; s.onGround = false; }
  }
  let nx = s.x + s.vx * dt, ny = s.y + s.vy * dt, nz = s.z + s.vz * dt;
  if (!collides(getBlock, nx, s.y, s.z, s.radius, s.height)) s.x = nx; else s.vx = 0;
  if (!collides(getBlock, s.x, ny, s.z, s.radius, s.height)) { s.y = ny; s.onGround = false; }
  else { if (s.vy < 0) s.onGround = true; s.vy = 0; }
  if (!collides(getBlock, s.x, s.y, nz, s.radius, s.height)) s.z = nz; else s.vz = 0;
  if (s.y < -20) { s.y = 20; s.vy = 0; }
  s.x = Math.max(-1e6, Math.min(1e6, s.x));
  s.z = Math.max(-1e6, Math.min(1e6, s.z));
  s.y = Math.max(-30, Math.min(WORLD_HEIGHT + 20, s.y));
  return s;
}
