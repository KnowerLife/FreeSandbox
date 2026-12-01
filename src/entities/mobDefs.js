// Pure mob data and deterministic selection. No THREE or DOM dependencies so
// the same definitions can be unit-tested in Node and used by the renderer.

const part = (name, size, pos, pattern = 'coat') => ({ name, size, pos, pattern });

const legPositions = (w, d, y) => [
  [-w, y, -d], [w, y, -d], [-w, y, d], [w, y, d],
];

export const MOB_TYPES = {
  pig: {
    id: 'pig',
    name: 'Pig',
    weight: 10,
    biomes: ['plains', 'forest', 'savanna'],
    speed: 0.85,
    turnMin: 1.2,
    turnMax: 3.5,
    hopChance: 0,
    hopImpulse: 0,
    chaseRadius: 0,
    chaseSpeed: 0,
    scale: 1,
    coat: 'plain',
    palette: { b: '#f39ab8', d: '#d96f94', l: '#ffc0d3', e: '#2b1b26', n: '#e0708f', w: '#fff1f4' },
    body: [
      part('body', [0.9, 0.55, 1.1], [0, 0.45, 0]),
      part('head', [0.55, 0.45, 0.55], [0, 0.76, 0.62], 'head'),
      ...legPositions(0.28, 0.36, 0.16).map((p, i) => part(`leg${i}`, [0.18, 0.32, 0.18], p, 'leg')),
    ],
    face: [
      'bbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbb',
      'bbllbbbbbbbbllbb',
      'bbllbbbbbbbbllbb',
      'bbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbb',
      'bbeebbbbbbbbeebb',
      'bbeebbbbbbbbeebb',
      'bbbbbbbbbbbbbbbb',
      'bbbbnnnnnnnnbbbb',
      'bbbbnnnnnnnnbbbb',
      'bbbbnnbbbbbbnnbb',
      'bbbbnnnnnnnnbbbb',
      'bbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbb',
    ],
  },
  cow: {
    id: 'cow',
    name: 'Cow',
    weight: 9,
    biomes: ['plains', 'forest', 'taiga'],
    speed: 0.65,
    turnMin: 1.8,
    turnMax: 4.2,
    hopChance: 0,
    hopImpulse: 0,
    chaseRadius: 0,
    chaseSpeed: 0,
    scale: 1.1,
    coat: 'spotted',
    palette: { b: '#7b5233', d: '#5a3a23', l: '#a8794d', e: '#241a13', n: '#e6b7a0', w: '#f3ede2' },
    body: [
      part('body', [1.0, 0.6, 1.2], [0, 0.5, 0]),
      part('head', [0.6, 0.5, 0.55], [0, 0.82, 0.68], 'head'),
      part('hornL', [0.12, 0.16, 0.12], [-0.24, 1.12, 0.68], 'light'),
      part('hornR', [0.12, 0.16, 0.12], [0.24, 1.12, 0.68], 'light'),
      ...legPositions(0.32, 0.4, 0.16).map((p, i) => part(`leg${i}`, [0.2, 0.34, 0.2], p, 'leg')),
    ],
    face: [
      'bbbbbbbbbbbbbbbb',
      'bbwwbbbbbbbbwwbb',
      'bbwwbbbbbbbbwwbb',
      'bbbbbbbbbbbbbbbb',
      'bbwwbbwwwwbbwwbb',
      'bbbbbbwwwwbbbbbb',
      'bbeebbwwwwbbeebb',
      'bbeebbbbbbbbeebb',
      'bbbbbbbbbbbbbbbb',
      'bbbbnwwwwwwnnbbb',
      'bbbbnnnnnnnnbbbb',
      'bbbbbbnnnnbbbbbb',
      'bbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbb',
    ],
  },
  sheep: {
    id: 'sheep',
    name: 'Sheep',
    weight: 8,
    biomes: ['plains', 'taiga', 'snow', 'tundra'],
    speed: 0.75,
    turnMin: 1.5,
    turnMax: 3.8,
    hopChance: 0.08,
    hopImpulse: 3.4,
    chaseRadius: 0,
    chaseSpeed: 0,
    scale: 1,
    coat: 'wool',
    palette: { b: '#e9edf2', d: '#c7ced8', l: '#ffffff', e: '#2c2f36', n: '#8b8f98', w: '#d8dde4' },
    body: [
      part('body', [0.95, 0.7, 1.05], [0, 0.5, 0]),
      part('head', [0.5, 0.45, 0.5], [0, 0.82, 0.66], 'head'),
      ...legPositions(0.28, 0.34, 0.14).map((p, i) => part(`leg${i}`, [0.18, 0.3, 0.18], p, 'leg')),
    ],
    face: [
      'llllllllllllllll',
      'llllllllllllllll',
      'llwwllllllllwwll',
      'llwwllllllllwwll',
      'llllwwwwwwwwllll',
      'llllwwwwwwwwllll',
      'llleewwwwwweelll',
      'llleewwwwwweelll',
      'llllwwwwwwwwllll',
      'llllwwnnnnnnwwll',
      'llllwwnnnnnnwwll',
      'llllwwwwwwwwllll',
      'llllllllllllllll',
      'llllllllllllllll',
      'llllllllllllllll',
      'llllllllllllllll',
    ],
  },
  chicken: {
    id: 'chicken',
    name: 'Chicken',
    weight: 7,
    biomes: ['plains', 'forest', 'savanna', 'jungle'],
    speed: 1.25,
    turnMin: 0.6,
    turnMax: 2.0,
    hopChance: 0.55,
    hopImpulse: 3.8,
    chaseRadius: 0,
    chaseSpeed: 0,
    scale: 0.75,
    coat: 'feather',
    palette: { b: '#f5d34a', d: '#d9a92c', l: '#ffe87a', e: '#2b1b12', n: '#e8662c', w: '#fff8dc' },
    body: [
      part('body', [0.5, 0.45, 0.6], [0, 0.36, 0]),
      part('head', [0.35, 0.35, 0.35], [0, 0.72, 0.34], 'head'),
      part('beak', [0.14, 0.12, 0.18], [0, 0.68, 0.58], 'muzzle'),
      part('comb', [0.12, 0.16, 0.22], [0, 0.94, 0.3], 'light'),
      ...legPositions(0.14, 0.14, 0.1).slice(0, 2).map((p, i) => part(`leg${i}`, [0.09, 0.22, 0.09], p, 'leg')),
    ],
    face: [
      'bbbbbbbbbbbbbbbb',
      'bbllbbbbbbbbllbb',
      'bbllbbbbbbbbllbb',
      'bbbbbbbbbbbbbbbb',
      'bbeebbbbbbbbeebb',
      'bbeebbbbbbbbeebb',
      'bbbbbbbbbbbbbbbb',
      'bbbbnnnnnnnnbbbb',
      'bbbbnnnnnnnnbbbb',
      'bbbbnnbbbbbbnnbb',
      'bbbbnnnnnnnnbbbb',
      'bbbbbbbbbbbbbbbb',
      'bbwwbbbbbbbbwwbb',
      'bbwwbbbbbbbbwwbb',
      'bbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbb',
    ],
  },
  rabbit: {
    id: 'rabbit',
    name: 'Rabbit',
    weight: 7,
    biomes: ['snow', 'tundra', 'desert', 'savanna'],
    speed: 1.5,
    turnMin: 0.5,
    turnMax: 1.8,
    hopChance: 0.75,
    hopImpulse: 4.4,
    chaseRadius: 0,
    chaseSpeed: 0,
    scale: 0.7,
    coat: 'plain',
    palette: { b: '#b9bec8', d: '#8f96a3', l: '#e6e9ee', e: '#2c2f36', n: '#e6a0ad', w: '#f7f8fa' },
    body: [
      part('body', [0.55, 0.45, 0.7], [0, 0.32, 0]),
      part('head', [0.45, 0.4, 0.45], [0, 0.62, 0.42], 'head'),
      part('earL', [0.12, 0.45, 0.12], [-0.13, 0.98, 0.36], 'light'),
      part('earR', [0.12, 0.45, 0.12], [0.13, 0.98, 0.36], 'light'),
      part('tail', [0.18, 0.18, 0.18], [0, 0.42, -0.44], 'light'),
      ...legPositions(0.18, 0.22, 0.12).map((p, i) => part(`leg${i}`, [0.14, 0.22, 0.14], p, 'leg')),
    ],
    face: [
      'bbbbbbbbbbbbbbbb',
      'bbllbllllllbllbb',
      'bbllbllllllbllbb',
      'bbllbllllllbllbb',
      'bbbbbbbbbbbbbbbb',
      'bbbllbbbbbbllbbb',
      'bbeebbbbbbbbeebb',
      'bbeebbbbbbbbeebb',
      'bbbbbbbbbbbbbbbb',
      'bbbbwwwwwwwwbbbb',
      'bbbbwwwwwwwwbbbb',
      'bbbbwwnnnnwwbbbb',
      'bbbbwwwwwwwwbbbb',
      'bbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbb',
    ],
  },
  slime: {
    id: 'slime',
    name: 'Slime',
    weight: 6,
    biomes: ['swamp', 'rainforest', 'forest'],
    speed: 0.9,
    turnMin: 0.8,
    turnMax: 2.2,
    hopChance: 0.9,
    hopImpulse: 4.8,
    chaseRadius: 9,
    chaseSpeed: 1.65,
    scale: 0.9,
    coat: 'slime',
    palette: { b: '#4ade80', d: '#16a34a', l: '#86efac', e: '#14532d', n: '#22c55e', w: '#dcfce7' },
    body: [
      part('body', [0.85, 0.65, 0.85], [0, 0.36, 0]),
      part('crown', [0.6, 0.25, 0.6], [0, 0.81, 0], 'light'),
    ],
    face: [
      'bbbbbbbbbbbbbbbb',
      'bbllllllllllllbb',
      'bllllllllllllllb',
      'bllwwllllllwwllb',
      'bllwwllllllwwllb',
      'bllllllllllllllb',
      'bllllllllllllllb',
      'bblllnnnnnnlllbb',
      'bbllnwwwwwwnllbb',
      'bbllnwwwwwwnllbb',
      'bbllllllllllllbb',
      'bllllllllllllllb',
      'bbllllllllllllbb',
      'bbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbb',
      'bbbbbbbbbbbbbbbb',
    ],
  },
};

export function mobRng(seed) {
  let s = seed >>> 0;
  return function next() {
    let t = (s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function chooseMobType(biome, rng = mobRng(1)) {
  const definitions = Object.values(MOB_TYPES);
  const candidates = definitions.filter((def) => def.biomes.includes(biome));
  const pool = candidates.length ? candidates : [MOB_TYPES.pig];
  const total = pool.reduce((sum, def) => sum + def.weight, 0);
  let roll = rng() * total;
  for (const def of pool) {
    roll -= def.weight;
    if (roll < 0) return def.id;
  }
  return pool[pool.length - 1].id;
}

// The first mobs should show off the cast, not roll three identical pigs.
// Shuffle biome-valid species and take as many distinct ones as requested.
export function pickStartingTypes(biome, count = 3, rng = mobRng(1)) {
  const candidates = Object.values(MOB_TYPES).filter((def) => def.biomes.includes(biome));
  const pool = candidates.length ? [...candidates] : [MOB_TYPES.pig];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length)).map((def) => def.id);
}

function stringSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function pixelNoise(def, pattern, x, y) {
  let h = stringSeed(def.id + ':' + pattern);
  h = Math.imul(h ^ x, 16777619);
  h = Math.imul(h ^ y, 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function paletteColor(def, ch, fallback = 'b') {
  return def.palette[ch] || def.palette[fallback] || def.palette.b || '#ffffff';
}

// Returns 16 rows of 16 CSS colors. Kept pure so texture generation is testable
// in Node; the renderer only turns these rows into a 16x16 CanvasTexture.
export function bodyTextureRows(def, pattern) {
  const rows = [];
  for (let y = 0; y < 16; y++) {
    const row = [];
    for (let x = 0; x < 16; x++) {
      const n = pixelNoise(def, pattern, x, y);
      let ch = 'b';

      if (pattern === 'light') ch = 'l';
      else if (pattern === 'muzzle') ch = def.palette.n ? 'n' : 'b';
      else if (pattern === 'leg') ch = n < 0.28 ? 'd' : 'b';
      else if (pattern === 'head') ch = y < 3 ? 'l' : y > 12 && n < 0.5 ? 'd' : 'b';
      else if (pattern === 'wool') ch = y > 12 && n < 0.35 ? 'd' : n > 0.72 ? 'l' : 'b';
      else if (pattern === 'feather') ch = (x + y) % 5 === 0 ? 'l' : y > 12 ? 'd' : 'b';
      else if (pattern === 'slime') {
        if (x === 0 || x === 15 || y === 15) ch = 'd';
        else if (x < 6 && y < 5 && n > 0.35) ch = 'l';
        else ch = 'b';
      } else if (pattern === 'spotted') {
        ch = y > 12 && n < 0.4 ? 'd' : n > 0.82 ? 'l' : 'b';
        const patches = [[3, 4], [11, 8], [6, 13]];
        for (const [px, py] of patches) {
          const wobble = pixelNoise(def, 'patch', x, y) > 0.72 ? 1 : 0;
          if ((x - px) ** 2 + (y - py) ** 2 <= 5 + wobble) ch = 'w';
        }
      } else {
        ch = y < 3 && n > 0.55 ? 'l' : y > 12 && n < 0.45 ? 'd' : 'b';
      }

      row.push(paletteColor(def, ch));
    }
    rows.push(row);
  }
  return rows;
}
