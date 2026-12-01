export const BIOMES = {
  ocean:        { label: 'Ocean',        top: 'sand',  sub: 'sand',  stone: 'stone',  color: '#2563eb', temp: 0.5, moist: 1.0 },
  beach:        { label: 'Beach',        top: 'sand',  sub: 'sand',  stone: 'stone',  color: '#f5deb3', temp: 0.6, moist: 0.5 },
  desert:       { label: 'Desert',       top: 'sand',  sub: 'sand',  stone: 'stone',  color: '#e6c35c', temp: 0.95, moist: 0.1 },
  savanna:      { label: 'Savanna',      top: 'grass', sub: 'dirt',  stone: 'stone',  color: '#b7c35a', temp: 0.85, moist: 0.25 },
  jungle:       { label: 'Jungle',       top: 'grass', sub: 'dirt',  stone: 'stone',  color: '#2f7d32', temp: 0.9, moist: 0.9 },
  rainforest:   { label: 'Rainforest',   top: 'grass', sub: 'mud',   stone: 'stone',  color: '#1f6b2a', temp: 0.8, moist: 0.95 },
  plains:       { label: 'Plains',       top: 'grass', sub: 'dirt',  stone: 'stone',  color: '#74c653', temp: 0.55, moist: 0.45 },
  forest:       { label: 'Forest',       top: 'grass', sub: 'dirt',  stone: 'stone',  color: '#4d7c0f', temp: 0.55, moist: 0.65 },
  taiga:        { label: 'Taiga',        top: 'grass', sub: 'dirt',  stone: 'stone',  color: '#5f8a5b', temp: 0.3, moist: 0.7 },
  tundra:       { label: 'Tundra',       top: 'snow',  sub: 'dirt',  stone: 'stone',  color: '#cfe3ef', temp: 0.15, moist: 0.35 },
  snow:         { label: 'Snow',         top: 'snow',  sub: 'dirt',  stone: 'stone',  color: '#edf5fb', temp: 0.05, moist: 0.5 },
  mountains:    { label: 'Mountains',    top: 'stone', sub: 'stone', stone: 'stone',  color: '#8b949e', temp: 0.35, moist: 0.4 },
  swamp:        { label: 'Swamp',        top: 'grass', sub: 'mud',   stone: 'stone',  color: '#6b7f3a', temp: 0.65, moist: 0.85 },
  badlands:     { label: 'Badlands',     top: 'clay',  sub: 'clay',  stone: 'stone',  color: '#c46a2b', temp: 0.8, moist: 0.15 },
};

function hash(seed, x, z) {
  let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(seed, x, z, scale) {
  const sx = x / scale, sz = z / scale;
  const x0 = Math.floor(sx), z0 = Math.floor(sz), x1 = x0 + 1, z1 = z0 + 1;
  const tx = sx - x0, tz = sz - z0;
  const ux = tx * tx * (3 - 2 * tx), uz = tz * tz * (3 - 2 * tz);
  const a = hash(seed, x0, z0), b = hash(seed, x1, z0), c = hash(seed, x0, z1), d = hash(seed, x1, z1);
  return (a * (1 - ux) + b * ux) * (1 - uz) + (c * (1 - ux) + d * ux) * uz;
}

function fbm(seed, x, z, scale, oct = 4) {
  let v = 0, amp = 1, sum = 0, sc = scale;
  for (let i = 0; i < oct; i++) {
    v += smoothNoise(seed + i * 1013, x, z, sc) * amp;
    sum += amp; amp *= 0.5; sc *= 0.5;
  }
  return v / sum;
}

export function climateAt(x, z, seed) {
  // latitude-like gradient from world z, distorted by noise
  const lat = Math.abs(smoothNoise(seed ^ 0x99, x, z, 220) - 0.5) * 2; // 0 equator, 1 polar
  const temp = Math.max(0, Math.min(1, 1 - lat * 0.95 + (fbm(seed ^ 0x11, x, z, 90, 3) - 0.5) * 0.35));
  const moist = Math.max(0, Math.min(1, fbm(seed ^ 0x22, x, z, 80, 4)));
  const elev = Math.max(0, Math.min(1, fbm(seed ^ 0x33, x, z, 70, 4)));
  const continent = fbm(seed ^ 0x44, x, z, 160, 4);
  return { temp, moist, elev, continent };
}

export function biomeAt(x, z, seed) {
  const { temp, moist, elev, continent } = climateAt(x, z, seed);
  const sea = continent < 0.42;
  if (sea && elev < 0.45) return 'ocean';
  if (!sea && continent < 0.46) return 'beach';
  if (elev > 0.78) return 'mountains';
  if (temp < 0.18) return 'snow';
  if (temp < 0.28) return 'tundra';
  if (temp < 0.38 && moist > 0.45) return 'taiga';
  if (temp > 0.78 && moist < 0.22) return 'desert';
  if (temp > 0.72 && moist < 0.38) return 'badlands';
  if (temp > 0.72 && moist < 0.55) return 'savanna';
  if (temp > 0.72 && moist > 0.75) return 'jungle';
  if (temp > 0.6 && moist > 0.82) return 'rainforest';
  if (moist > 0.78) return 'swamp';
  if (moist > 0.58) return 'forest';
  return 'plains';
}

export function surfaceForBiome(biome) {
  const b = BIOMES[biome] || BIOMES.plains;
  return { top: b.top, sub: b.sub, stone: b.stone };
}

export function biomeInfo(biome) {
  return BIOMES[biome] || BIOMES.plains;
}
