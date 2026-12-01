#!/usr/bin/env node
// Deterministic avatar rig gate. Node builtins only; no browser, no npm.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const ARTIFACT = path.join(ROOT, 'artifacts', 'avatar-148a.json');
const results = [];
let failed = 0;

function pass(name, detail) {
  results.push({ ok: true, name, detail });
  console.log(`PASS ${name}${detail ? ` - ${detail}` : ''}`);
}
function fail(name, detail) {
  results.push({ ok: false, name, detail });
  failed += 1;
  console.log(`FAIL ${name}${detail ? ` - ${detail}` : ''}`);
}
function check(ok, name, detail) {
  if (ok) pass(name, detail);
  else fail(name, detail);
  return ok;
}

class Vec3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
}
class Euler {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; this.order = 'XYZ'; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(e) { this.x = e.x; this.y = e.y; this.z = e.z; this.order = e.order; return this; }
}

function mat4Identity() { return [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; }
function mat4Mul(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[0 * 4 + r] * b[c * 4 + 0] + a[1 * 4 + r] * b[c * 4 + 1] + a[2 * 4 + r] * b[c * 4 + 2] + a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}
function mat4FromTRS(pos, rot, scl) {
  const cx = Math.cos(rot.x), sx = Math.sin(rot.x);
  const cy = Math.cos(rot.y), sy = Math.sin(rot.y);
  const cz = Math.cos(rot.z), sz = Math.sin(rot.z);
  // XYZ order
  const m00 = cy * cz;
  const m01 = cx * sz + sx * sy * cz;
  const m02 = sx * sz - cx * sy * cz;
  const m10 = -cy * sz;
  const m11 = cx * cz - sx * sy * sz;
  const m12 = sx * cz + cx * sy * sz;
  const m20 = sy;
  const m21 = -sx * cy;
  const m22 = cx * cy;
  return [
    m00 * scl.x, m10 * scl.x, m20 * scl.x, 0,
    m01 * scl.y, m11 * scl.y, m21 * scl.y, 0,
    m02 * scl.z, m12 * scl.z, m22 * scl.z, 0,
    pos.x, pos.y, pos.z, 1,
  ];
}
function mat4Apply(m, v) {
  const x = v[0], y = v[1], z = v[2];
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

class Object3D {
  constructor() {
    this.name = '';
    this.children = [];
    this.parent = null;
    this.position = new Vec3();
    this.rotation = new Euler();
    this.scale = new Vec3(1, 1, 1);
    this.visible = true;
    this.userData = {};
  }
  add(child) {
    if (!child) return this;
    if (child.parent) child.parent.remove(child);
    child.parent = this;
    this.children.push(child);
    return this;
  }
  remove(child) {
    const i = this.children.indexOf(child);
    if (i >= 0) {
      this.children.splice(i, 1);
      child.parent = null;
    }
    return this;
  }
  clear() {
    for (const c of [...this.children]) this.remove(c);
    return this;
  }
  traverse(fn) {
    fn(this);
    for (const c of this.children) c.traverse(fn);
  }
  updateWorldMatrix(parentMatrix = mat4Identity()) {
    this.matrixWorld = mat4Mul(parentMatrix, mat4FromTRS(this.position, this.rotation, this.scale));
    for (const c of this.children) c.updateWorldMatrix(this.matrixWorld);
  }
}

class Group extends Object3D {
  constructor() { super(); this.isGroup = true; }
}

class BoxGeometry {
  constructor(width = 1, height = 1, depth = 1) {
    this.type = 'BoxGeometry';
    this.parameters = { width, height, depth };
    this.disposeCount = 0;
  }
  dispose() { this.disposeCount += 1; }
}

class MaterialBase {
  constructor(params = {}) {
    this.color = params.color;
    this.map = params.map || null;
    this.disposeCount = 0;
  }
  dispose() { this.disposeCount += 1; }
}
class MeshBasicMaterial extends MaterialBase {
  constructor(params = {}) { super(params); this.type = 'MeshBasicMaterial'; this.isMeshBasicMaterial = true; }
}
class MeshLambertMaterial extends MaterialBase {
  constructor(params = {}) { super(params); this.type = 'MeshLambertMaterial'; this.isMeshLambertMaterial = true; }
}

class Mesh extends Object3D {
  constructor(geometry, material) {
    super();
    this.isMesh = true;
    this.geometry = geometry;
    this.material = material;
  }
}

class Texture {
  constructor() {
    this.magFilter = 1006; // LinearFilter
    this.minFilter = 1008; // LinearMipmapLinearFilter
    this.generateMipmaps = true;
  }
}

const THREE = {
  Group,
  Mesh,
  BoxGeometry,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Texture,
  NearestFilter: 1003,
  LinearFilter: 1006,
  NearestMipmapNearestFilter: 1001,
  LinearMipmapLinearFilter: 1008,
};

function collectMeshes(root) {
  const meshes = [];
  root.traverse((obj) => { if (obj.isMesh) meshes.push(obj); });
  return meshes;
}
function collectGeometries(root) {
  const set = new Set();
  root.traverse((obj) => { if (obj.geometry) set.add(obj.geometry); });
  return set;
}
function collectMaterials(root) {
  const set = new Set();
  root.traverse((obj) => {
    if (!obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) if (m) set.add(m);
  });
  return set;
}
function computeBounds(root) {
  root.updateWorldMatrix(mat4Identity());
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const mesh of collectMeshes(root)) {
    const p = mesh.geometry?.parameters || {};
    const hw = (p.width || 0) / 2, hh = (p.height || 0) / 2, hd = (p.depth || 0) / 2;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const [x, y, z] = mat4Apply(mesh.matrixWorld, [sx * hw, sy * hh, sz * hd]);
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
  }
  if (minX === Infinity) return { min: [0,0,0], max: [0,0,0], size: [0,0,0] };
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ], size: [maxX - minX, maxY - minY, maxZ - minZ] };
}

function allDisposed(set) {
  for (const item of set) if ((item.disposeCount || 0) < 1) return false;
  return true;
}

async function main() {
  const rigPath = path.join(ROOT, 'src', 'features', 'avatar', 'rig.js');
  check(fs.existsSync(rigPath), 'rig file exists', rigPath);

  let createPlayerRig;
  try {
    const mod = await import(pathToFileURL(rigPath).href);
    createPlayerRig = mod.createPlayerRig;
    pass('rig module imports', 'createPlayerRig exported');
  } catch (e) {
    fail('rig module imports', String(e?.stack || e));
  }

  let rig;
  if (createPlayerRig) {
    try {
      rig = createPlayerRig(THREE, {});
      pass('createPlayerRig returns', typeof rig);
    } catch (e) {
      fail('createPlayerRig returns', String(e?.stack || e));
    }
  }

  const expectedSlots = ['head', 'chest', 'legs', 'feet', 'weapon', 'tool'];
  const expectedNames = ['playerRig', 'hips', 'torso', 'head', 'armL', 'armR', 'legL', 'legR'];

  if (rig) {
    check(rig.group?.name === 'playerRig', 'group name is playerRig', rig.group?.name);
    check(typeof rig.setEquipment === 'function', 'setEquipment is function');
    check(typeof rig.update === 'function', 'update is function');
    check(typeof rig.dispose === 'function', 'dispose is function');
    check(rig.sockets && typeof rig.sockets === 'object', 'sockets object exists');

    for (const slot of expectedSlots) {
      const node = rig.sockets?.[slot];
      check(!!node, `socket exists: ${slot}`, node?.name);
      check(node?.name === `socket:${slot}`, `socket name: ${slot}`, node?.name);
    }

    for (const name of expectedNames) {
      let found = false;
      rig.group.traverse((n) => { if (n.name === name) found = true; });
      check(found, `hierarchy contains ${name}`);
    }

    check(rig.group.userData?.isPlayerRig === true, 'userData.isPlayerRig');
    check(rig.group.userData?.sockets === rig.sockets, 'userData.sockets references sockets');
    check(rig.group.userData?.pixelated === true, 'userData.pixelated is true');
    check(Array.isArray(rig.group.userData?.pixelPalette), 'userData.pixelPalette is array', String(rig.group.userData?.pixelPalette?.length));
    check(Number.isFinite(rig.group.userData?.pixelCount) && rig.group.userData.pixelCount > 0, 'userData.pixelCount > 0', String(rig.group.userData?.pixelCount));

    const meshes = collectMeshes(rig.group);
    const geos = collectGeometries(rig.group);
    const mats = collectMaterials(rig.group);
    const pixelMeshes = meshes.filter((m) => m.userData?.pixelAccent === true);
    const basicPixelMeshes = pixelMeshes.filter((m) => m.material?.isMeshBasicMaterial);
    check(pixelMeshes.length >= 12, 'pixel accent mesh count >= 12', String(pixelMeshes.length));
    check(basicPixelMeshes.length === pixelMeshes.length, 'all pixel accents use MeshBasicMaterial', `${basicPixelMeshes.length}/${pixelMeshes.length}`);
    check(pixelMeshes.length === rig.group.userData.pixelCount, 'pixelCount matches pixel meshes', `${rig.group.userData.pixelCount} vs ${pixelMeshes.length}`);

    const palette = rig.group.userData.pixelPalette || [];
    const paletteOk = palette.length >= 6 && palette.every((c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c));
    check(paletteOk, 'pixelPalette has hex colors', String(palette.length));

    // Texture filter check - no textures expected, but gate enforces requirement.
    let textureIssues = [];
    for (const mat of mats) {
      const tex = mat.map;
      if (tex) {
        if (tex.magFilter !== THREE.NearestFilter) textureIssues.push('magFilter!=NearestFilter');
        if (tex.minFilter !== THREE.NearestFilter && tex.minFilter !== THREE.NearestMipmapNearestFilter) textureIssues.push('minFilter not nearest');
        if (tex.generateMipmaps !== false) textureIssues.push('generateMipmaps!=false');
      }
    }
    check(textureIssues.length === 0, 'textures use NearestFilter/no mipmaps when present', textureIssues.join(',') || 'no textures');

    const before = computeBounds(rig.group);
    const size = before.size.map((n) => +n.toFixed(4));
    check(size[0] > 0.4 && size[0] < 1.6, 'bbox width reasonable', String(size[0]));
    check(size[1] > 1.2 && size[1] < 2.6, 'bbox height reasonable', String(size[1]));
    check(size[2] > 0.2 && size[2] < 1.6, 'bbox depth reasonable', String(size[2]));

    // Pose/update sanity
    try {
      rig.update(0.016, { moving: true, speed: 2, pitch: 0.2, swing: 0.5 });
      rig.update(0.016, { moving: false, speed: 0, pitch: 0, crouching: true });
      rig.update(0.016, {});
      pass('update accepts movement/idle/crouch poses');
    } catch (e) {
      fail('update accepts movement/idle/crouch poses', String(e?.stack || e));
    }

    // Equipment attachment behavior
    const equipState = {
      slots: {
        head: { id: 'iron_head', tier: 'iron', slot: 'head' },
        chest: { id: 'iron_chest', tier: 'iron', slot: 'chest' },
        legs: { id: 'iron_legs', tier: 'iron', slot: 'legs' },
        feet: { id: 'iron_feet', tier: 'iron', slot: 'feet' },
        weapon: { id: 'iron_weapon', tier: 'iron', slot: 'weapon' },
        tool: { id: 'iron_tool', tier: 'iron', slot: 'tool' },
      }
    };
    try {
      rig.setEquipment(equipState);
      const meshesAfterEquip = collectMeshes(rig.group).length;
      rig.setEquipment({ slots: { head: equipState.slots.head } });
      const meshesAfterPartial = collectMeshes(rig.group).length;
      rig.setEquipment(null);
      const meshesAfterClear = collectMeshes(rig.group).length;
      check(meshesAfterEquip > meshes.length, 'setEquipment adds attachment meshes', `${meshes.length}->${meshesAfterEquip}`);
      check(meshesAfterPartial < meshesAfterEquip, 'setEquipment clears removed slots', `${meshesAfterEquip}->${meshesAfterPartial}`);
      check(meshesAfterClear === meshes.length, 'setEquipment(null) restores base mesh count', `${meshesAfterClear}==${meshes.length}`);
      pass('equipment attachment behavior');
    } catch (e) {
      fail('equipment attachment behavior', String(e?.stack || e));
    }

    // Disposal correctness
    const geosBeforeDispose = new Set(collectGeometries(rig.group));
    const matsBeforeDispose = new Set(collectMaterials(rig.group));
    try {
      rig.setEquipment(equipState);
      const geosWithEquip = new Set(collectGeometries(rig.group));
      const matsWithEquip = new Set(collectMaterials(rig.group));
      rig.dispose();
      check(rig.group.children.length === 0, 'dispose clears group children', String(rig.group.children.length));
      check(allDisposed(geosWithEquip), 'dispose disposes geometries', `${geosWithEquip.size}`);
      check(allDisposed(matsWithEquip), 'dispose disposes materials', `${matsWithEquip.size}`);
      // Base resources also disposed.
      check(allDisposed(geosBeforeDispose), 'base geometries disposed');
      check(allDisposed(matsBeforeDispose), 'base materials disposed');
    } catch (e) {
      fail('dispose correctness', String(e?.stack || e));
    }

    // Record measured numbers from a fresh rig for artifact (dispose destroyed prior).
    let measured = null;
    try {
      const rig2 = createPlayerRig(THREE, {});
      rig2.update(0, {});
      const m2 = collectMeshes(rig2.group);
      const b2 = computeBounds(rig2.group);
      measured = {
        meshCount: m2.length,
        geometryCount: collectGeometries(rig2.group).size,
        materialCount: collectMaterials(rig2.group).size,
        pixelAccentCount: m2.filter((m) => m.userData?.pixelAccent).length,
        pixelated: rig2.group.userData?.pixelated === true,
        pixelPalette: rig2.group.userData?.pixelPalette || [],
        pixelCount: rig2.group.userData?.pixelCount || 0,
        bbox: {
          min: b2.min.map((n) => +n.toFixed(4)),
          max: b2.max.map((n) => +n.toFixed(4)),
          size: b2.size.map((n) => +n.toFixed(4)),
        },
        sockets: expectedSlots,
        hierarchy: expectedNames,
      };
      rig2.dispose();
    } catch (e) {
      fail('measurement rig creation', String(e?.stack || e));
    }

    const artifact = {
      gate: 'avatar-148a',
      ok: failed === 0,
      checks: results.map((r) => ({ ok: r.ok, name: r.name, detail: r.detail || '' })),
      measured,
    };
    fs.mkdirSync(path.dirname(ARTIFACT), { recursive: true });
    fs.writeFileSync(ARTIFACT, JSON.stringify(artifact, null, 2) + '\n');
    console.log(`ARTIFACT ${path.relative(ROOT, ARTIFACT)}`);
  }

  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(`FAIL avatar gate crashed - ${String(e?.stack || e)}`);
  process.exit(1);
});
