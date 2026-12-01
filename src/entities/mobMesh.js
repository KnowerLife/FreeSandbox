import * as THREE from 'three';
import { MOB_TYPES, bodyTextureRows } from './mobDefs.js?v=148a';
import { getMobDef } from '../features/mobs/defs.js?v=148a';

// Small 16x16 canvases and simple boxes are shared by every mob of a type.
// Only the Group/Mesh instances are per-mob, so spawn/despawn stays cheap.
const textureCache = new Map();
const materialCache = new Map();
const geometryCache = new Map();

function makePixelTexture(key, colorRows) {
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      ctx.fillStyle = colorRows[y]?.[x] || '#ffffff';
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, texture);
  return texture;
}

function getMaterial(key, colorRows, side = THREE.FrontSide) {
  const cacheKey = key + (side === THREE.DoubleSide ? ':double' : '');
  if (materialCache.has(cacheKey)) return materialCache.get(cacheKey);
  const material = new THREE.MeshLambertMaterial({
    map: makePixelTexture(key, colorRows),
    side,
    transparent: false,
    depthWrite: true,
  });
  materialCache.set(cacheKey, material);
  return material;
}

function getBoxGeometry(w, h, d) {
  const key = `b:${w}:${h}:${d}`;
  if (!geometryCache.has(key)) geometryCache.set(key, new THREE.BoxGeometry(w, h, d));
  return geometryCache.get(key);
}

function getPlaneGeometry(w, h) {
  const key = `p:${w}:${h}`;
  if (!geometryCache.has(key)) geometryCache.set(key, new THREE.PlaneGeometry(w, h));
  return geometryCache.get(key);
}

function paletteColor(def, ch, fallback = 'b') {
  const palette = (def && def.palette) || {};
  return palette[ch] || palette[fallback] || palette.b || Object.values(palette)[0] || '#ffffff';
}

function faceColorRows(def) {
  const face = (def && Array.isArray(def.face)) ? def.face : [];
  return Array.from({ length: 16 }, (_, y) =>
    Array.from({ length: 16 }, (_, x) => paletteColor(def, face[y]?.[x] || 'b')),
  );
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function v147Noise(seed, x, y) {
  let h = hashSeed(seed);
  h = Math.imul(h ^ x, 16777619);
  h = Math.imul(h ^ y, 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function v147FallbackLetter(seed, x, y, palette) {
  const letters = ['b', 'd', 'l', 'n', 'w', 'e'].filter((ch) => palette[ch]);
  if (!letters.length) return Object.keys(palette)[0] || 'b';
  const n = v147Noise(`${seed}:fallback`, x, y);
  return letters[Math.floor(n * letters.length) % letters.length];
}

// Deterministic 16x16 body textures for the v147 patterns. Only letters that
// exist in def.palette are emitted, and unknown patterns still get a stable
// derived pattern instead of throwing or falling back to a legacy lookup.
export function v147BodyRows(def, pattern) {
  const palette = (def && def.palette) || {};
  const seed = `${def && def.id}:${pattern}`;
  const rows = [];

  for (let y = 0; y < 16; y++) {
    const row = [];
    for (let x = 0; x < 16; x++) {
      const n = v147Noise(seed, x, y);
      let ch = 'b';

      switch (pattern) {
        case 'plain':
          ch = y > 12 && n < 0.4 ? 'd' : (x + y) % 9 === 0 ? 'l' : 'b';
          break;
        case 'coat':
          ch = y % 6 === 0 ? 'd' : n > 0.82 ? 'l' : n < 0.16 ? 'd' : 'b';
          break;
        case 'leg':
          ch = x % 4 === 0 || y < 2 ? 'd' : n > 0.9 ? 'l' : 'b';
          break;
        case 'head':
          ch = y < 4 ? 'l' : y > 11 && n > 0.45 ? 'd' : 'b';
          break;
        case 'light':
          ch = n > 0.86 ? 'w' : 'l';
          break;
        case 'muzzle':
          ch = x >= 4 && x <= 11 && y >= 7 && y <= 12 ? 'n'
            : (y < 3 || n > 0.92 ? 'l' : 'b');
          break;
        case 'wool':
          ch = (x + y) % 3 === 0 ? 'w' : n > 0.6 ? 'l' : n < 0.18 ? 'd' : 'b';
          break;
        case 'spotted': {
          const spots = [[3, 4, 3], [11, 8, 4], [6, 13, 2]];
          ch = 'b';
          for (const [cx, cy, radius] of spots) {
            if ((x - cx) ** 2 + (y - cy) ** 2 <= radius + (n > 0.7 ? 1 : 0)) {
              ch = 'd';
              break;
            }
          }
          if (ch === 'b' && n > 0.94) ch = 'w';
          break;
        }
        case 'feather':
          ch = (x + y) % 4 === 0 ? 'l' : (x - y + 16) % 8 === 0 ? 'd' : 'b';
          break;
        case 'slime':
          ch = x === 0 || x === 15 || y === 15 ? 'd'
            : x < 6 && y < 5 && n > 0.3 ? 'l'
              : y > 11 && n > 0.7 ? 'w' : 'b';
          break;
        default:
          ch = v147FallbackLetter(seed, x, y, palette);
      }

      row.push(paletteColor(def, ch));
    }
    rows.push(row);
  }
  return rows;
}

export function createMobMesh(typeId) {
  const v147Def = getMobDef(typeId);
  const def = v147Def || MOB_TYPES[typeId] || MOB_TYPES.pig;
  if (!v147Def && !MOB_TYPES[typeId]) console.warn('[mob] unknown type, using pig:', typeId);

  const isV147 = !!v147Def;
  // Keep legacy cache keys untouched; namespace v147 keys so overlapping ids
  // (rabbit/chicken) never reuse a legacy face or body material.
  const cachePrefix = isV147 ? `v147:${def.id}` : def.id;

  const group = new THREE.Group();
  group.userData = {
    type: def.id,
    isMob: true,
    parts: [],
    face: null,
    mobType: def.id,
    v147: isV147,
  };

  const bodyParts = Array.isArray(def.body) ? def.body : [];
  const faceHost = bodyParts.find((spec) => spec.name === 'head')
    || bodyParts.find((spec) => spec.name === 'body');

  for (const spec of bodyParts) {
    const [sx, sy, sz] = spec.size;
    const pattern = spec.pattern || 'plain';
    const colorRows = isV147 ? v147BodyRows(def, pattern) : bodyTextureRows(def, pattern);
    const material = getMaterial(`${cachePrefix}:${pattern}`, colorRows);
    const mesh = new THREE.Mesh(getBoxGeometry(sx, sy, sz), material);
    mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    mesh.userData.part = spec.name;
    group.add(mesh);
    group.userData.parts.push(mesh);

    // Faceless species (slime/cave_slime) put the face on their main body box.
    if (spec === faceHost) {
      const face = new THREE.Mesh(
        getPlaneGeometry(sx * 0.86, sy * 0.86),
        getMaterial(`${cachePrefix}:face`, faceColorRows(def), THREE.DoubleSide),
      );
      face.position.set(0, 0, sz / 2 + 0.012);
      face.userData.isMobFace = true;
      face.userData.type = def.id;
      mesh.add(face);
      group.userData.face = face;
    }
  }

  group.scale.setScalar(def.scale || 1);
  return group;
}

// Geometries, textures and materials are cached for the page lifetime. Removing
// a mob only needs to detach it; disposing shared assets would break siblings.
export function disposeMobMesh(group) {
  if (!group) return;
  group.parent?.remove(group);
  group.clear();
}
