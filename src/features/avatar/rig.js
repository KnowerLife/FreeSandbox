// Procedural blocky avatar. THREE is injected so this module stays importable
// in Node tests and shares the exact THREE instance used by the game.
// Coordinates: +Y up, +Z forward (same face direction as mob meshes).

import { TIER_BY_ID } from '../equipment/items.js';

const TIERS_FALLBACK = '#a87443';

const DEFAULT_PALETTE = {
  skin: '#f0c8a0',
  hair: '#4a3428',
  shirt: '#5b8def',
  pants: '#4a5568',
  boots: '#6b4423',
  eye: '#1a1a2e',
  metal: '#d6dde5',
};

function shade(hex, amount) {
  const value = typeof hex === 'string' && hex.startsWith('#') ? hex.slice(1) : '888888';
  const channels = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16) || 0);
  const target = amount >= 0 ? 255 : 0;
  return `#${channels
    .map((channel) => Math.round(channel + (target - channel) * Math.abs(amount)).toString(16).padStart(2, '0'))
    .join('')}`;
}

export function createPlayerRig(THREE, opts = {}) {
  const group = new THREE.Group();
  group.name = 'playerRig';
  const palette = { ...DEFAULT_PALETTE, ...(opts.palette || {}) };
  const scale = Number.isFinite(opts.scale) ? opts.scale : 1;
  group.scale.setScalar(scale);

  const geometries = new Set();
  const materials = new Set();
  const texCache = new Map();
  const attachments = new Map();

  const makeTex = (key, rows) => {
    if (texCache.has(key)) return texCache.get(key);
    const size = 16;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      ctx.fillStyle = rows[y]?.[x] || '#808080';
      ctx.fillRect(x, y, 1, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, t);
    return t;
  };

  const solidRows = (hex, noise = 8) => {
    const base = typeof hex === 'string' && hex.startsWith('#') ? hex : '#888888';
    const br = parseInt(base.slice(1, 3), 16) || 136;
    const bg = parseInt(base.slice(3, 5), 16) || 136;
    const bb = parseInt(base.slice(5, 7), 16) || 136;
    return Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => {
      const n = ((x * 37 + y * 17 + br) % (noise * 2 + 1)) - noise;
      const clamp = (v) => Math.max(0, Math.min(255, v + n)).toString(16).padStart(2, '0');
      return `#${clamp(br)}${clamp(bg)}${clamp(bb)}`;
    }));
  };

  const S = palette.skin, H = palette.hair, E = palette.eye;
  const W = '#f4f4f4', M = '#d97b73', B = shade(S, -0.08), BL = '#5aa2ff';
  const faceRows = () => {
    // 16x16 front face: hair fringe, eyes with highlights, small nose shade, mouth
    const r = Array.from({ length: 16 }, () => Array.from({ length: 16 }, () => S));
    // hair top + fringe
    for (let x = 0; x < 16; x++) { r[0][x] = shade(H, -0.2); r[1][x] = H; r[2][x] = H; r[3][x] = H; }
    for (let x = 1; x < 15; x++) r[4][x] = H;
    for (const x of [1,2,4,7,8,11,13,14]) r[5][x] = H;
    for (const x of [1,14]) r[6][x] = H;
    // eyebrows
    for (const x of [4,5,6]) r[6][x] = shade(H, -0.15);
    for (const x of [9,10,11]) r[6][x] = shade(H, -0.15);
    // eyes
    for (const x of [4,5]) { r[8][x] = E; r[9][x] = E; }
    for (const x of [10,11]) { r[8][x] = E; r[9][x] = E; }
    r[8][5] = W; r[8][11] = W; // highlights
    // cheeks
    r[10][3] = shade(M, 0.35); r[10][12] = shade(M, 0.35);
    // nose
    r[10][7] = B; r[10][8] = B;
    // mouth
    r[12][6] = M; r[12][7] = M; r[12][8] = M; r[12][9] = M;
    r[13][7] = shade(M, -0.2); r[13][8] = shade(M, -0.2);
    // side shading
    for (let y = 0; y < 16; y++) { r[y][0] = shade(S, -0.12); r[y][15] = shade(S, -0.12); }
    r[15][0] = shade(S, -0.2); r[15][15] = shade(S, -0.2);
    for (let x = 1; x < 15; x++) r[15][x] = shade(S, -0.08);
    return r;
  };

  const headSideRows = (flip = false) => {
    const r = solidRows(S, 4);
    for (let x = 0; x < 16; x++) { r[0][x] = shade(H, -0.2); r[1][x] = H; r[2][x] = H; r[3][x] = H; r[4][x] = H; }
    for (let x = 0; x < 16; x++) r[15][x] = shade(S, -0.08);
    const earX = flip ? 12 : 3;
    r[8][earX] = B; r[9][earX] = B;
    return r;
  };
  const headBackRows = () => {
    const r = solidRows(S, 4);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 16; x++) r[y][x] = (y < 2 ? shade(H, -0.2) : H);
    for (let x = 2; x < 14; x++) r[10][x] = H;
    for (let x = 4; x < 12; x++) r[11][x] = shade(H, 0.1);
    for (let x = 0; x < 16; x++) r[15][x] = shade(S, -0.08);
    return r;
  };
  const headTopRows = () => {
    const r = solidRows(H, 5);
    for (let x = 0; x < 16; x++) { r[0][x] = shade(H, -0.15); r[15][x] = shade(H, -0.15); }
    return r;
  };

  const shirtRows = () => {
    const r = solidRows(palette.shirt, 6);
    const dark = shade(palette.shirt, -0.18), light = shade(palette.shirt, 0.12);
    for (let x = 6; x < 10; x++) r[0][x] = light;
    for (let y = 1; y < 6; y++) { r[y][7] = dark; r[y][8] = dark; }
    for (let x = 2; x < 14; x++) r[14][x] = shade(palette.shirt, -0.25); // belt line
    r[15][7] = '#c9a227'; r[15][8] = '#c9a227';
    return r;
  };
  const pantsRows = () => {
    const r = solidRows(palette.pants, 5);
    const dark = shade(palette.pants, -0.2);
    for (let y = 0; y < 16; y++) { r[y][7] = dark; r[y][8] = dark; }
    return r;
  };

  const matTex = (key, rows, basic = false) => {
    const t = makeTex(key, rows);
    const m = basic ? new THREE.MeshBasicMaterial({ map: t }) : new THREE.MeshLambertMaterial({ map: t });
    materials.add(m);
    return m;
  };
  const matColor = (color, basic = false) => matTex(`c:${basic ? 'b' : 'l'}:${color}`, solidRows(color, 6), basic);

  const geo = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d); geometries.add(g); return g; };
  const box = (parent, w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(geo(w, h, d), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  };
  const groupAt = (parent, name, x, y, z) => { const n = new THREE.Group(); n.name = name; n.position.set(x, y, z); parent.add(n); return n; };

  // Body proportions (blocky but friendly)
  const hips = groupAt(group, 'hips', 0, 0.82, 0);
  box(hips, 0.52, 0.22, 0.30, matTex('pants-top', solidRows(palette.pants, 5)), 0, 0, 0);

  const torso = groupAt(group, 'torso', 0, 1.22, 0);
  // torso core
  box(torso, 0.58, 0.68, 0.32, matColor(palette.shirt), 0, 0, 0);
  // shirt front detail
  box(torso, 0.58, 0.68, 0.01, matTex('shirt-front', shirtRows()), 0, 0, 0.165);
  // shirt back
  box(torso, 0.58, 0.68, 0.01, matTex('shirt-back', solidRows(shade(palette.shirt, -0.08), 6)), 0, 0, -0.165);

  // Head with per-face pixel textures
  const head = groupAt(torso, 'head', 0, 0.58, 0);
  const headMats = [
    matTex('head-r', headSideRows(false)), // +X
    matTex('head-l', headSideRows(true)),  // -X
    matTex('head-top', headTopRows()),     // +Y
    matTex('head-bot', solidRows(shade(S, -0.15), 4)), // -Y
    matTex('head-front', faceRows()),      // +Z
    matTex('head-back', headBackRows()),   // -Z
  ];
  headMats.forEach(m => materials.add(m));
  const headMesh = new THREE.Mesh(geo(0.48, 0.48, 0.48), headMats);
  head.add(headMesh);
  // hair volume on top
  box(head, 0.50, 0.10, 0.50, matColor(shade(H, -0.05)), 0, 0.24, 0);

  // Arms with visible hands
  const makeArm = (side, name) => {
    const x = side * 0.42;
    const arm = groupAt(torso, name, x, 0.22, 0);
    // upper arm/sleeve
    box(arm, 0.20, 0.34, 0.22, matColor(palette.shirt), 0, -0.12, 0);
    box(arm, 0.20, 0.34, 0.01, matTex(`${name}-sleeve`, solidRows(palette.shirt, 5)), 0, -0.12, 0.115);
    // forearm
    box(arm, 0.18, 0.22, 0.20, matColor(shade(S, 0.02)), 0, -0.38, 0);
    // hand
    box(arm, 0.20, 0.12, 0.22, matColor(S), 0, -0.54, 0);
    // thumb nub
    box(arm, 0.06, 0.08, 0.08, matColor(shade(S, -0.05)), side * 0.12, -0.52, 0.08);
    return arm;
  };
  const armL = makeArm(-1, 'armL');
  const armR = makeArm(1, 'armR');

  // Legs with boots
  const makeLeg = (side, name) => {
    const x = side * 0.14;
    const leg = groupAt(hips, name, x, -0.02, 0);
    box(leg, 0.24, 0.44, 0.26, matColor(palette.pants), 0, -0.24, 0);
    box(leg, 0.24, 0.44, 0.01, matTex(`${name}-front`, pantsRows()), 0, -0.24, 0.135);
    // boot
    box(leg, 0.26, 0.18, 0.30, matColor(palette.boots), 0, -0.55, 0.02);
    box(leg, 0.26, 0.06, 0.32, matColor(shade(palette.boots, -0.2)), 0, -0.62, 0.03);
    return leg;
  };
  const legL = makeLeg(-1, 'legL');
  const legR = makeLeg(1, 'legR');

  // Sockets for equipment
  const sockets = {
    head: groupAt(head, 'socket:head', 0, 0, 0),
    chest: groupAt(torso, 'socket:chest', 0, 0, 0),
    legs: groupAt(hips, 'socket:legs', 0, 0, 0),
    feet: groupAt(hips, 'socket:feet', 0, -0.72, 0.02),
    weapon: groupAt(armL, 'socket:weapon', 0, -0.56, 0.08),
    tool: groupAt(armR, 'socket:tool', 0, -0.56, 0.08),
  };
  group.userData = { ...(group.userData || {}), sockets, isPlayerRig: true, pixelated: true };

  const clearSlot = (slot) => {
    const prev = attachments.get(slot);
    if (!prev) return;
    for (const mesh of prev) {
      mesh.parent?.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.map?.dispose?.();
      mesh.material.dispose();
      geometries.delete(mesh.geometry);
      materials.delete(mesh.material);
    }
    attachments.delete(slot);
  };

  function addSlot(slot, build) {
    clearSlot(slot);
    const made = [];
    const add = (w, h, d, color, x, y, z) => {
      const m = box(sockets[slot], w, h, d, matColor(color), x, y, z);
      made.push(m);
      return m;
    };
    build(add);
    attachments.set(slot, made);
  }

  function setEquipment(equipmentState) {
    const slots = equipmentState?.slots || equipmentState || {};
    for (const slot of Object.keys(sockets)) {
      const item = slots[slot];
      if (!item) { clearSlot(slot); continue; }
      const color = TIER_BY_ID[item.tier]?.color || TIERS_FALLBACK;
      const light = shade(color, 0.35);
      const dark = shade(color, -0.35);
      addSlot(slot, (add) => {
        if (slot === 'head') {
          // helmet
          add(0.54, 0.22, 0.54, color, 0, 0.22, 0);
          add(0.56, 0.08, 0.56, dark, 0, 0.14, 0);
          add(0.54, 0.30, 0.08, color, 0, 0.04, -0.24); // back
          add(0.08, 0.30, 0.54, color, -0.24, 0.04, 0);  // sides
          add(0.08, 0.30, 0.54, color, 0.24, 0.04, 0);
          add(0.54, 0.06, 0.10, light, 0, 0.08, 0.24); // visor
        } else if (slot === 'chest') {
          add(0.64, 0.72, 0.38, color, 0, 0, 0);
          add(0.66, 0.12, 0.40, dark, 0, -0.30, 0);
          add(0.18, 0.20, 0.40, light, -0.22, 0.24, 0); // shoulder
          add(0.18, 0.20, 0.40, light, 0.22, 0.24, 0);
          add(0.30, 0.08, 0.40, dark, 0, 0.22, 0);
        } else if (slot === 'legs') {
          add(0.28, 0.50, 0.30, color, -0.14, -0.20, 0);
          add(0.28, 0.50, 0.30, color, 0.14, -0.20, 0);
          add(0.30, 0.10, 0.32, dark, -0.14, -0.40, 0);
          add(0.30, 0.10, 0.32, dark, 0.14, -0.40, 0);
        } else if (slot === 'feet') {
          add(0.30, 0.20, 0.36, color, -0.14, 0.0, 0.02);
          add(0.30, 0.20, 0.36, color, 0.14, 0.0, 0.02);
          add(0.32, 0.08, 0.38, dark, -0.14, -0.08, 0.03);
          add(0.32, 0.08, 0.38, dark, 0.14, -0.08, 0.03);
        } else if (slot === 'weapon') {
          // handle in hand, blade pointing upward
          add(0.08, 0.30, 0.08, palette.boots, 0, -0.02, 0); // handle
          add(0.24, 0.06, 0.10, dark, 0, 0.14, 0); // guard
          add(0.10, 0.52, 0.06, light, 0, 0.42, 0); // blade
          add(0.06, 0.48, 0.05, color, 0, 0.42, 0.01);
        } else if (slot === 'tool') {
          add(0.07, 0.50, 0.07, palette.boots, 0, 0.08, 0); // handle
          add(0.32, 0.12, 0.10, color, 0, 0.38, 0); // head
          add(0.36, 0.08, 0.12, dark, 0, 0.34, 0);
          add(0.10, 0.14, 0.12, light, -0.14, 0.38, 0);
        }
      });
    }
  }

  const baseTorsoY = torso.position.y;
  let time = 0;
  function update(dt, pose = {}) {
    const step = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
    time += step;
    const moving = !!pose.moving || (Number.isFinite(pose.speed) && pose.speed > 0.1);
    const speed = Number.isFinite(pose.speed) ? pose.speed : (moving ? 1 : 0);
    const stride = Math.sin(time * (moving ? 8.5 + Math.min(speed, 6) * 0.35 : 1.8));
    const amount = moving ? Math.min(0.75, 0.3 + speed * 0.045) : 0.03;
    legL.rotation.x = stride * amount;
    legR.rotation.x = -stride * amount;
    armL.rotation.x = -stride * amount * 0.75;
    armR.rotation.x = stride * amount * 0.75;
    // subtle idle breathing
    torso.position.y = baseTorsoY + (moving ? Math.abs(stride) * 0.03 : Math.sin(time * 1.8) * 0.01);
    torso.rotation.z = moving ? stride * 0.02 : Math.sin(time * 1.2) * 0.006;
    head.rotation.x = Math.max(-0.45, Math.min(0.45, Number(pose.pitch) || 0)) * 0.25;
    head.rotation.y = Math.sin(time * 0.7) * (moving ? 0.02 : 0.01);
    const swing = Math.max(0, Math.min(1, Number(pose.swing) || 0));
    armL.rotation.x -= swing * 1.2;
    armL.rotation.z = swing * 0.15;
    sockets.weapon.rotation.z = swing * 0.4;
    sockets.tool.rotation.z = -swing * 0.25;
    group.scale.y = scale * (pose.crouching ? 0.86 : 1);
  }

  function dispose() {
    for (const meshList of attachments.values()) for (const mesh of meshList) mesh.parent?.remove(mesh);
    attachments.clear();
    for (const g of geometries) g.dispose();
    for (const m of materials) { m.map?.dispose?.(); m.dispose(); }
    for (const t of texCache.values()) t.dispose?.();
    texCache.clear(); geometries.clear(); materials.clear(); group.clear();
  }

  setEquipment(null);
  update(0, {});
  return { group, setEquipment, update, sockets, dispose };
}
