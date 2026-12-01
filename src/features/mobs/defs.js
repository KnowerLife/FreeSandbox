// v147 mob records. Pure data only: no THREE, no DOM, no engine imports, so
// the same records can be loaded by Node (server/tests) and the browser.
// Shape follows src/entities/mobDefs.js (body/face/palette) and adds the v147
// role/band/time, combat and drop fields used by AI, spawner and bosses.

const part = (name, size, pos, pattern = 'plain') => ({ name, size, pos, pattern });

const legs = (w, d, y, h = 0.3, thickness = 0.16) => [
  [-w, y, -d], [w, y, -d], [-w, y, d], [w, y, d],
].map((p, i) => part(`leg${i}`, [thickness, h, thickness], p, 'leg'));

// 16x16 face grids are built from the same palette letters as the existing
// mobDefs.js (b = body, d = dark, l = light, e = eye, n = nose, w = white).
// Each style below paints a different readable silhouette.
function makeFace(style) {
  const rows = Array.from({ length: 16 }, () => 'bbbbbbbbbbbbbbbb');
  const set = (x, y, ch) => {
    if (x >= 0 && x < 16 && y >= 0 && y < 16) rows[y] = rows[y].slice(0, x) + ch + rows[y].slice(x + 1);
  };
  const rect = (x0, y0, x1, y1, ch) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, ch);
  };
  const eyes = (x0, x1, y0, y1) => {
    rect(x0, y0, x0 + 1, y1, 'e');
    rect(x1 - 1, y0, x1, y1, 'e');
  };

  switch (style) {
    case 'longEars': // rabbit
      rect(3, 0, 4, 6, 'l'); rect(11, 0, 12, 6, 'l');
      eyes(4, 12, 7, 8); rect(6, 10, 9, 12, 'w'); rect(7, 11, 8, 11, 'n');
      break;
    case 'beak': // chicken
      rect(2, 1, 3, 3, 'l'); rect(12, 1, 13, 3, 'l');
      eyes(4, 12, 5, 6); rect(6, 8, 9, 11, 'n'); rect(7, 13, 8, 14, 'd');
      break;
    case 'mane': // horse
      rect(5, 0, 10, 3, 'd'); rect(2, 4, 3, 7, 'l');
      eyes(4, 12, 6, 7); rect(6, 10, 9, 13, 'n'); rect(5, 14, 10, 14, 'w');
      break;
    case 'fangs': // wolf
      rect(3, 0, 5, 2, 'd'); rect(10, 0, 12, 2, 'd');
      eyes(4, 12, 5, 7); rect(6, 9, 9, 11, 'n'); set(5, 12, 'w'); set(10, 12, 'w');
      break;
    case 'bearMuzzle': // bear
      rect(3, 1, 5, 3, 'l'); rect(10, 1, 12, 3, 'l');
      eyes(4, 12, 6, 7); rect(5, 9, 10, 13, 'w'); rect(7, 10, 8, 11, 'n');
      break;
    case 'slimSnout': // fox
      rect(3, 2, 5, 4, 'l'); rect(10, 2, 12, 4, 'l');
      eyes(4, 12, 6, 7); rect(6, 9, 9, 12, 'w'); rect(7, 13, 8, 14, 'n');
      break;
    case 'undead': // zombie
      rect(3, 2, 5, 4, 'l'); rect(10, 2, 12, 4, 'l');
      eyes(4, 12, 6, 7); rect(6, 10, 9, 11, 'd'); set(6, 13, 'w'); set(9, 13, 'w');
      break;
    case 'skull': // skeleton
      rect(2, 1, 13, 2, 'l'); rect(2, 13, 13, 14, 'l');
      rect(4, 5, 6, 7, 'e'); rect(9, 5, 11, 7, 'e'); rect(7, 9, 8, 10, 'd');
      break;
    case 'manyEyes': // spider
      for (const x of [2, 5, 10, 13]) rect(x, 4, x + 1, 5, 'e');
      eyes(5, 11, 7, 8); rect(6, 10, 9, 12, 'n');
      break;
    case 'wings': // bat
      rect(0, 2, 3, 6, 'd'); rect(12, 2, 15, 6, 'd');
      eyes(5, 11, 6, 7); rect(6, 9, 9, 11, 'w'); set(6, 12, 'n'); set(9, 12, 'n');
      break;
    case 'gel': // cave_slime
      rect(4, 1, 11, 3, 'l'); eyes(4, 12, 6, 8);
      rect(6, 10, 9, 12, 'w'); rect(5, 13, 10, 13, 'd');
      break;
    case 'hunter': // cave_spider
      for (const x of [3, 12]) rect(x, 3, x + 1, 6, 'd');
      eyes(4, 12, 5, 7); rect(6, 9, 9, 12, 'n'); rect(5, 14, 10, 14, 'w');
      break;
    case 'ghost': // wraith
      rect(4, 0, 11, 2, 'd'); eyes(4, 12, 5, 8);
      rect(5, 10, 10, 13, 'l'); rect(3, 14, 4, 15, 'd'); rect(11, 14, 12, 15, 'd');
      break;
    case 'guardian': // deep_guardian
      rect(3, 0, 5, 3, 'l'); rect(10, 0, 12, 3, 'l'); rect(6, 1, 9, 2, 'w');
      eyes(4, 12, 5, 8); rect(5, 10, 10, 13, 'd'); rect(7, 11, 8, 12, 'n');
      break;
    case 'crown': // ruin_king
      rect(3, 0, 4, 3, 'n'); rect(7, 0, 8, 2, 'n'); rect(11, 0, 12, 3, 'n');
      rect(2, 4, 13, 4, 'n'); eyes(4, 12, 6, 8); rect(6, 11, 9, 12, 'l');
      break;
    case 'villager': // resident
      rect(3, 1, 12, 3, 'l'); eyes(4, 12, 6, 7);
      rect(6, 9, 9, 10, 'n'); rect(5, 12, 10, 13, 'w');
      break;
    default:
      eyes(4, 12, 5, 7); rect(6, 10, 9, 11, 'n');
  }
  return rows;
}

export const MOB_ROLES = Object.freeze({
  PASSIVE: 'passive',
  NEUTRAL: 'neutral',
  HOSTILE: 'hostile',
  UNDERGROUND: 'underground',
  NIGHT: 'night',
  BOSS: 'boss',
  RESIDENT: 'resident',
});

export const MOB_BANDS = Object.freeze({
  SURFACE: 'surface',
  SHALLOW: 'shallow',
  DEEP: 'deep',
  CORE: 'core',
  SETTLEMENT: 'settlement',
});

const drop = (id, chance, count = 1) => ({ id, chance, count });

const COMMON_LAND = ['plains', 'forest', 'savanna', 'taiga', 'snow', 'tundra', 'swamp', 'badlands', 'mountains'];
const NIGHT_LAND = ['plains', 'forest', 'savanna', 'taiga', 'snow', 'tundra', 'swamp', 'badlands', 'mountains', 'jungle'];

export const NEW_MOB_TYPES = Object.freeze({
  rabbit: {
    id: 'rabbit', name: 'Rabbit', weight: 7, biomes: ['plains', 'forest', 'snow', 'tundra', 'desert', 'savanna'],
    speed: 1.5, turnMin: 0.5, turnMax: 1.8, hopChance: 0.75, hopImpulse: 4.4,
    chaseRadius: 0, chaseSpeed: 0, scale: 0.7, coat: 'plain',
    palette: { b: '#b9bec8', d: '#8f96a3', l: '#e6e9ee', e: '#2c2f36', n: '#e6a0ad', w: '#f7f8fa' },
    body: [part('body', [0.55, 0.45, 0.7], [0, 0.32, 0]), part('head', [0.45, 0.4, 0.45], [0, 0.62, 0.42], 'head'),
      part('earL', [0.12, 0.45, 0.12], [-0.13, 0.98, 0.36], 'light'), part('earR', [0.12, 0.45, 0.12], [0.13, 0.98, 0.36], 'light'),
      part('tail', [0.18, 0.18, 0.18], [0, 0.42, -0.44], 'light'), ...legs(0.18, 0.22, 0.12, 0.22, 0.14)],
    face: makeFace('longEars'),
    role: MOB_ROLES.PASSIVE, band: MOB_BANDS.SURFACE, activeTime: 'day',
    damage: 0, health: 6, xp: 2, drops: [drop('apple', 0.25)], attackCooldown: 0, minDistance: 4, maxDistance: 48,
  },
  chicken: {
    id: 'chicken', name: 'Chicken', weight: 7, biomes: ['plains', 'forest', 'savanna', 'jungle', 'snow', 'tundra'],
    speed: 1.25, turnMin: 0.6, turnMax: 2, hopChance: 0.55, hopImpulse: 3.8,
    chaseRadius: 0, chaseSpeed: 0, scale: 0.75, coat: 'feather',
    palette: { b: '#f5d34a', d: '#d9a92c', l: '#ffe87a', e: '#2b1b12', n: '#e8662c', w: '#fff8dc' },
    body: [part('body', [0.5, 0.45, 0.6], [0, 0.36, 0]), part('head', [0.35, 0.35, 0.35], [0, 0.72, 0.34], 'head'),
      part('beak', [0.14, 0.12, 0.18], [0, 0.68, 0.58], 'muzzle'), part('comb', [0.12, 0.16, 0.22], [0, 0.94, 0.3], 'light'),
      ...legs(0.14, 0.14, 0.1, 0.22, 0.09).slice(0, 2)],
    face: makeFace('beak'),
    role: MOB_ROLES.PASSIVE, band: MOB_BANDS.SURFACE, activeTime: 'day',
    damage: 0, health: 5, xp: 2, drops: [drop('apple', 0.35), drop('bread', 0.1)], attackCooldown: 0, minDistance: 4, maxDistance: 48,
  },
  horse: {
    id: 'horse', name: 'Horse', weight: 5, biomes: ['plains', 'savanna', 'forest', 'taiga'],
    speed: 2.4, turnMin: 1.4, turnMax: 3.2, hopChance: 0.12, hopImpulse: 4,
    chaseRadius: 0, chaseSpeed: 0, scale: 1.35, coat: 'spotted',
    palette: { b: '#8b5a2b', d: '#5a3a1c', l: '#c48a4a', e: '#241a13', n: '#3b2617', w: '#f3ede2' },
    body: [part('body', [1.2, 0.75, 1.5], [0, 0.65, 0]), part('head', [0.55, 0.55, 0.65], [0, 1.1, 0.85], 'head'),
      part('mane', [0.28, 0.35, 0.8], [0, 1.45, 0.2], 'light'), part('tail', [0.2, 0.5, 0.2], [0, 0.8, -0.85], 'leg'),
      ...legs(0.38, 0.5, 0.3, 0.58, 0.2)],
    face: makeFace('mane'),
    role: MOB_ROLES.PASSIVE, band: MOB_BANDS.SURFACE, activeTime: 'day',
    damage: 0, health: 18, xp: 4, drops: [drop('bread', 0.4)], attackCooldown: 0, minDistance: 5, maxDistance: 48,
  },
  wolf: {
    id: 'wolf', name: 'Wolf', weight: 6, biomes: ['forest', 'taiga', 'snow', 'tundra', 'plains'],
    speed: 1.9, turnMin: 0.7, turnMax: 2.4, hopChance: 0.2, hopImpulse: 3.6,
    chaseRadius: 7, chaseSpeed: 2.8, scale: 1, coat: 'spotted',
    palette: { b: '#7d8794', d: '#4b5563', l: '#cbd5e1', e: '#f59e0b', n: '#1f2937', w: '#f8fafc' },
    body: [part('body', [0.85, 0.55, 1.1], [0, 0.48, 0]), part('head', [0.5, 0.45, 0.55], [0, 0.82, 0.66], 'head'),
      part('earL', [0.14, 0.25, 0.12], [-0.18, 1.12, 0.6], 'light'), part('earR', [0.14, 0.25, 0.12], [0.18, 1.12, 0.6], 'light'),
      part('tail', [0.18, 0.3, 0.35], [0, 0.7, -0.7], 'leg'), ...legs(0.3, 0.38, 0.2, 0.34, 0.17)],
    face: makeFace('fangs'),
    role: MOB_ROLES.NEUTRAL, band: MOB_BANDS.SURFACE, activeTime: 'always',
    damage: 4, health: 12, xp: 5, drops: [drop('coal_ore', 0.3)], attackCooldown: 1.2, minDistance: 6, maxDistance: 48,
  },
  bear: {
    id: 'bear', name: 'Bear', weight: 4, biomes: ['forest', 'taiga', 'snow', 'tundra', 'mountains'],
    speed: 1.3, turnMin: 1.6, turnMax: 3.6, hopChance: 0, hopImpulse: 0,
    chaseRadius: 6, chaseSpeed: 2.4, scale: 1.5, coat: 'plain',
    palette: { b: '#6b4b35', d: '#3f2c1e', l: '#a97f5c', e: '#17120e', n: '#241a13', w: '#efe2d2' },
    body: [part('body', [1.15, 0.85, 1.4], [0, 0.6, 0]), part('head', [0.65, 0.6, 0.6], [0, 1, 0.8], 'head'),
      part('earL', [0.18, 0.2, 0.15], [-0.3, 1.35, 0.7], 'light'), part('earR', [0.18, 0.2, 0.15], [0.3, 1.35, 0.7], 'light'),
      ...legs(0.42, 0.5, 0.26, 0.48, 0.24)],
    face: makeFace('bearMuzzle'),
    role: MOB_ROLES.NEUTRAL, band: MOB_BANDS.SURFACE, activeTime: 'always',
    damage: 7, health: 24, xp: 8, drops: [drop('apple', 0.5), drop('iron_ore', 0.2)], attackCooldown: 1.5, minDistance: 7, maxDistance: 48,
  },
  fox: {
    id: 'fox', name: 'Fox', weight: 5, biomes: ['forest', 'taiga', 'snow', 'tundra', 'plains'],
    speed: 2.1, turnMin: 0.5, turnMax: 1.9, hopChance: 0.3, hopImpulse: 4.2,
    chaseRadius: 8, chaseSpeed: 3, scale: 0.9, coat: 'feather',
    palette: { b: '#e2762c', d: '#a34212', l: '#f6c48a', e: '#2b1b12', n: '#1f2937', w: '#fff4e2' },
    body: [part('body', [0.7, 0.45, 0.95], [0, 0.38, 0]), part('head', [0.45, 0.42, 0.5], [0, 0.72, 0.55], 'head'),
      part('earL', [0.13, 0.3, 0.12], [-0.16, 1.02, 0.48], 'light'), part('earR', [0.13, 0.3, 0.12], [0.16, 1.02, 0.48], 'light'),
      part('tail', [0.25, 0.3, 0.65], [0, 0.52, -0.72], 'light'), ...legs(0.24, 0.3, 0.16, 0.3, 0.13)],
    face: makeFace('slimSnout'),
    role: MOB_ROLES.NEUTRAL, band: MOB_BANDS.SURFACE, activeTime: 'always',
    damage: 3, health: 10, xp: 4, drops: [drop('apple', 0.3)], attackCooldown: 1, minDistance: 6, maxDistance: 48,
  },
  zombie: {
    id: 'zombie', name: 'Zombie', weight: 6, biomes: NIGHT_LAND,
    speed: 0.95, turnMin: 1.2, turnMax: 3, hopChance: 0.05, hopImpulse: 2.5,
    chaseRadius: 14, chaseSpeed: 2.1, scale: 1, coat: 'plain',
    palette: { b: '#6b8f5a', d: '#3f5c37', l: '#93b87e', e: '#1f2937', n: '#4a6a3c', w: '#c9d7b8' },
    body: [part('body', [0.75, 0.85, 0.45], [0, 0.7, 0]), part('head', [0.5, 0.5, 0.5], [0, 1.4, 0.08], 'head'),
      part('armL', [0.16, 0.65, 0.16], [-0.5, 0.75, 0.35], 'leg'), part('armR', [0.16, 0.65, 0.16], [0.5, 0.75, 0.35], 'leg'),
      ...legs(0.22, 0.14, 0.24, 0.45, 0.18)],
    face: makeFace('undead'),
    role: MOB_ROLES.HOSTILE, band: MOB_BANDS.SURFACE, activeTime: 'night',
    damage: 6, health: 16, xp: 7, drops: [drop('iron_ore', 0.4), drop('bread', 0.1)], attackCooldown: 1.2, minDistance: 8, maxDistance: 48,
  },
  skeleton: {
    id: 'skeleton', name: 'Skeleton', weight: 5, biomes: NIGHT_LAND,
    speed: 1.1, turnMin: 0.9, turnMax: 2.6, hopChance: 0.05, hopImpulse: 2.5,
    chaseRadius: 15, chaseSpeed: 2.3, scale: 1, coat: 'spotted',
    palette: { b: '#d8d3c4', d: '#918b7d', l: '#f6f2e8', e: '#27272a', n: '#b6b0a1', w: '#ffffff' },
    body: [part('body', [0.5, 0.8, 0.35], [0, 0.7, 0]), part('head', [0.5, 0.5, 0.5], [0, 1.35, 0.05], 'head'),
      part('ribL', [0.08, 0.5, 0.1], [-0.25, 0.85, 0.22], 'light'), part('ribR', [0.08, 0.5, 0.1], [0.25, 0.85, 0.22], 'light'),
      ...legs(0.18, 0.12, 0.24, 0.45, 0.14)],
    face: makeFace('skull'),
    role: MOB_ROLES.HOSTILE, band: MOB_BANDS.SURFACE, activeTime: 'night',
    damage: 5, health: 14, xp: 7, drops: [drop('coal_ore', 0.6), drop('gold_ore', 0.15)], attackCooldown: 1.4, minDistance: 8, maxDistance: 48,
  },
  spider: {
    id: 'spider', name: 'Spider', weight: 6, biomes: ['forest', 'jungle', 'rainforest', 'swamp', 'taiga', 'plains', 'badlands'],
    speed: 1.6, turnMin: 0.6, turnMax: 2, hopChance: 0.25, hopImpulse: 4,
    chaseRadius: 12, chaseSpeed: 2.7, scale: 0.85, coat: 'spotted',
    palette: { b: '#3f3f46', d: '#1f2024', l: '#71717a', e: '#ef4444', n: '#52525b', w: '#d4d4d8' },
    body: [part('body', [0.7, 0.5, 0.8], [0, 0.35, -0.25]), part('head', [0.55, 0.45, 0.5], [0, 0.4, 0.4], 'head'),
      part('legL1', [0.1, 0.1, 0.7], [-0.55, 0.4, 0.1], 'leg'), part('legR1', [0.1, 0.1, 0.7], [0.55, 0.4, 0.1], 'leg'),
      part('legL2', [0.1, 0.1, 0.6], [-0.5, 0.4, -0.35], 'leg'), part('legR2', [0.1, 0.1, 0.6], [0.5, 0.4, -0.35], 'leg')],
    face: makeFace('manyEyes'),
    role: MOB_ROLES.HOSTILE, band: MOB_BANDS.SURFACE, activeTime: 'night',
    damage: 4, health: 12, xp: 6, drops: [drop('coal_ore', 0.45)], attackCooldown: 1, minDistance: 7, maxDistance: 48,
  },
  bat: {
    id: 'bat', name: 'Bat', weight: 6, biomes: ['*'],
    speed: 1.9, turnMin: 0.4, turnMax: 1.4, hopChance: 0.25, hopImpulse: 2.8,
    chaseRadius: 7, chaseSpeed: 2.4, scale: 0.6, coat: 'plain',
    palette: { b: '#4c3f5c', d: '#2b2233', l: '#7a6b8d', e: '#f87171', n: '#31283c', w: '#d8cde5' },
    body: [part('body', [0.45, 0.4, 0.5], [0, 0.35, 0]), part('head', [0.4, 0.35, 0.4], [0, 0.6, 0.28], 'head'),
      part('wingL', [0.5, 0.08, 0.5], [-0.55, 0.45, 0], 'leg'), part('wingR', [0.5, 0.08, 0.5], [0.55, 0.45, 0], 'leg'),
      part('earL', [0.1, 0.22, 0.1], [-0.13, 0.9, 0.24], 'light'), part('earR', [0.1, 0.22, 0.1], [0.13, 0.9, 0.24], 'light')],
    face: makeFace('wings'),
    role: MOB_ROLES.UNDERGROUND, band: MOB_BANDS.SHALLOW, activeTime: 'always',
    damage: 2, health: 6, xp: 3, drops: [drop('coal_ore', 0.35)], attackCooldown: 1, minDistance: 5, maxDistance: 48,
  },
  cave_slime: {
    id: 'cave_slime', name: 'Cave Slime', weight: 7, biomes: ['*'],
    speed: 0.85, turnMin: 0.8, turnMax: 2.2, hopChance: 0.9, hopImpulse: 4.8,
    chaseRadius: 9, chaseSpeed: 1.65, scale: 0.9, coat: 'slime',
    palette: { b: '#3f8f6b', d: '#1d5a41', l: '#7bc9a0', e: '#0f2e20', n: '#54b487', w: '#dff8ea' },
    body: [part('body', [0.85, 0.65, 0.85], [0, 0.36, 0], 'slime'), part('crown', [0.6, 0.25, 0.6], [0, 0.81, 0], 'light')],
    face: makeFace('gel'),
    role: MOB_ROLES.UNDERGROUND, band: MOB_BANDS.DEEP, activeTime: 'always',
    damage: 4, health: 14, xp: 5, drops: [drop('iron_ore', 0.45), drop('gold_ore', 0.1)], attackCooldown: 1.2, minDistance: 5, maxDistance: 48,
  },
  cave_spider: {
    id: 'cave_spider', name: 'Cave Spider', weight: 5, biomes: ['*'],
    speed: 1.7, turnMin: 0.5, turnMax: 1.8, hopChance: 0.2, hopImpulse: 3.5,
    chaseRadius: 11, chaseSpeed: 2.6, scale: 0.95, coat: 'spotted',
    palette: { b: '#3b2f4a', d: '#1c1626', l: '#6b5a80', e: '#a3e635', n: '#4b3a5e', w: '#ddd6fe' },
    body: [part('body', [0.75, 0.55, 0.85], [0, 0.4, -0.25]), part('head', [0.55, 0.45, 0.5], [0, 0.45, 0.4], 'head'),
      part('legL1', [0.1, 0.1, 0.8], [-0.6, 0.45, 0.05], 'leg'), part('legR1', [0.1, 0.1, 0.8], [0.6, 0.45, 0.05], 'leg'),
      part('legL2', [0.1, 0.1, 0.65], [-0.52, 0.45, -0.4], 'leg'), part('legR2', [0.1, 0.1, 0.65], [0.52, 0.45, -0.4], 'leg')],
    face: makeFace('hunter'),
    role: MOB_ROLES.UNDERGROUND, band: MOB_BANDS.DEEP, activeTime: 'always',
    damage: 6, health: 16, xp: 8, drops: [drop('gold_ore', 0.35), drop('coal_ore', 0.4)], attackCooldown: 1.1, minDistance: 5, maxDistance: 48,
  },
  wraith: {
    id: 'wraith', name: 'Wraith', weight: 4, biomes: ['swamp', 'forest', 'taiga', 'mountains', 'badlands', 'plains'],
    speed: 1.4, turnMin: 0.7, turnMax: 2.2, hopChance: 0.1, hopImpulse: 3,
    chaseRadius: 18, chaseSpeed: 3.1, scale: 1.2, coat: 'plain',
    palette: { b: '#5b6b8c', d: '#2e3752', l: '#9fb2d6', e: '#22d3ee', n: '#3d4a68', w: '#e2e8f0' },
    body: [part('body', [0.75, 1.05, 0.5], [0, 0.85, 0]), part('head', [0.55, 0.55, 0.5], [0, 1.55, 0.05], 'head'),
      part('shroudL', [0.3, 0.8, 0.3], [-0.55, 0.7, 0], 'light'), part('shroudR', [0.3, 0.8, 0.3], [0.55, 0.7, 0], 'light')],
    face: makeFace('ghost'),
    role: MOB_ROLES.NIGHT, band: MOB_BANDS.SURFACE, activeTime: 'night',
    damage: 9, health: 20, xp: 12, drops: [drop('gold_ore', 0.5), drop('enchant_dust', 0.2)], attackCooldown: 1.6, minDistance: 10, maxDistance: 48,
  },
  deep_guardian: {
    id: 'deep_guardian', name: 'Deep Guardian', weight: 1, biomes: ['*'],
    speed: 1, turnMin: 1.5, turnMax: 3, hopChance: 0, hopImpulse: 0,
    chaseRadius: 16, chaseSpeed: 1.8, scale: 2.4, coat: 'spotted',
    palette: { b: '#31572f', d: '#17321a', l: '#7fae55', e: '#facc15', n: '#22552e', w: '#dcfce7' },
    body: [part('body', [1.5, 1.7, 1.3], [0, 1.2, 0]), part('head', [1, 0.95, 0.95], [0, 2.3, 0.5], 'head'),
      part('crownL', [0.3, 0.6, 0.3], [-0.45, 2.95, 0.4], 'light'), part('crownR', [0.3, 0.6, 0.3], [0.45, 2.95, 0.4], 'light'),
      part('core', [0.45, 0.45, 0.2], [0, 1.35, 0.72], 'muzzle'), ...legs(0.6, 0.45, 0.35, 0.7, 0.36)],
    face: makeFace('guardian'),
    role: MOB_ROLES.BOSS, band: MOB_BANDS.CORE, activeTime: 'always',
    damage: 16, health: 180, xp: 120, drops: [drop('diamond', 1), drop('gold_ore', 0.8), drop('enchant_dust', 0.6)],
    telegraphMs: 900, spawnChance: 0.05, attackCooldown: 2.2, minDistance: 16, maxDistance: 64,
    phases: [
      { at: 1, telegraphMs: 800, durationMs: 6000, damage: 14 },
      { at: 0.66, telegraphMs: 900, durationMs: 5000, damage: 18 },
      { at: 0.33, telegraphMs: 1000, durationMs: 4000, damage: 24 },
    ],
    phaseDrops: { 2: { id: 'diamond', count: 1 }, 3: { id: 'diamond_armor', count: 1 } },
  },
  ruin_king: {
    id: 'ruin_king', name: 'Ruin King', weight: 1, biomes: ['*'],
    speed: 1.2, turnMin: 1.1, turnMax: 2.8, hopChance: 0, hopImpulse: 0,
    chaseRadius: 18, chaseSpeed: 2.2, scale: 2.1, coat: 'spotted',
    palette: { b: '#7c5a9c', d: '#3f2d55', l: '#b79bd4', e: '#f97316', n: '#58406f', w: '#f5e8ff' },
    body: [part('body', [1.35, 1.6, 1.1], [0, 1.15, 0]), part('head', [0.9, 0.85, 0.85], [0, 2.2, 0.45], 'head'),
      part('crown', [1, 0.4, 0.9], [0, 2.8, 0.4], 'light'), part('cloakL', [0.35, 1.2, 0.35], [-0.85, 0.9, -0.2], 'leg'),
      part('cloakR', [0.35, 1.2, 0.35], [0.85, 0.9, -0.2], 'leg'), ...legs(0.45, 0.35, 0.3, 0.6, 0.28)],
    face: makeFace('crown'),
    role: MOB_ROLES.BOSS, band: MOB_BANDS.SETTLEMENT, activeTime: 'always',
    damage: 13, health: 140, xp: 100, drops: [drop('diamond', 1), drop('diamond_sword', 0.7), drop('enchant_dust', 0.8)],
    telegraphMs: 750, spawnChance: 0.04, attackCooldown: 1.9, minDistance: 14, maxDistance: 64,
    phases: [
      { at: 1, telegraphMs: 700, durationMs: 5500, damage: 12 },
      { at: 0.5, telegraphMs: 900, durationMs: 4200, damage: 20 },
    ],
    phaseDrops: { 2: { id: 'enchant_dust', count: 2 } },
  },
  resident: {
    id: 'resident', name: 'Resident', weight: 6, biomes: ['*'],
    speed: 1, turnMin: 1, turnMax: 3, hopChance: 0, hopImpulse: 0,
    chaseRadius: 0, chaseSpeed: 0, scale: 1, coat: 'plain',
    palette: { b: '#d6b27c', d: '#9a7546', l: '#f0d9ad', e: '#3b2a1a', n: '#b57a55', w: '#fff7e6' },
    body: [part('body', [0.7, 0.85, 0.45], [0, 0.65, 0]), part('head', [0.5, 0.5, 0.5], [0, 1.35, 0.05], 'head'),
      part('hat', [0.65, 0.18, 0.6], [0, 1.65, 0.02], 'light'),
      ...legs(0.2, 0.13, 0.24, 0.42, 0.16)],
    face: makeFace('villager'),
    role: MOB_ROLES.RESIDENT, band: MOB_BANDS.SETTLEMENT, activeTime: 'day',
    damage: 0, health: 12, xp: 1, drops: [drop('bread', 0.5), drop('apple', 0.4)], attackCooldown: 0, minDistance: 3, maxDistance: 64,
    schedule: { day: 'market', night: 'home', guard: 'guard' },
  },
});

export function getMobDef(id) {
  return NEW_MOB_TYPES[id] || null;
}

export function allMobDefs() {
  return Object.values(NEW_MOB_TYPES);
}
