export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 64; // engine default; runtime can override
export const WORLD_MIN_Y = -32; // v147 deep floor; surface remains y=0

export function chunkKey(cx, cz) { return `${cx},${cz}`; }
export function blockKey(x, y, z) { return `${x},${y},${z}`; }
export function mod(n, m) { return ((n % m) + m) % m; }
export function worldToChunk(x, z, size = CHUNK_SIZE) {
  return { cx: Math.floor(x / size), cz: Math.floor(z / size) };
}
export function localIndex(x, y, z, size = CHUNK_SIZE, height = WORLD_HEIGHT) {
  const lx = mod(x, size);
  const lz = mod(z, size);
  if (y < 0 || y >= height) return -1;
  return y * size * size + lz * size + lx;
}
