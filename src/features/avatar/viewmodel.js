// First-person hands / held item overlay. The returned group is parented to
// the camera by the integrator; it uses only boxes and injected THREE.

import { TIER_BY_ID } from '../equipment/items.js';

const FALLBACK_COLOR = '#a87443';

function shade(hex, amount) {
  const value = typeof hex === 'string' && hex.startsWith('#') ? hex.slice(1) : '888888';
  const channels = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16) || 0);
  const target = amount >= 0 ? 255 : 0;
  return `#${channels
    .map((channel) => Math.round(channel + (target - channel) * Math.abs(amount)).toString(16).padStart(2, '0'))
    .join('')}`;
}

export function createViewModel(THREE, opts = {}) {
  const group = new THREE.Group();
  group.name = 'viewmodel';
  const palette = {
    skin: '#e8b98a',
    sleeve: '#4f7bd8',
    dark: '#15151a',
    ...(opts.palette || {}),
  };
  const base = {
    x: Number.isFinite(opts.x) ? opts.x : 0.34,
    y: Number.isFinite(opts.y) ? opts.y : -0.3,
    z: Number.isFinite(opts.z) ? opts.z : -0.62,
  };
  group.position.set(base.x, base.y, base.z);

  const geometries = new Set();
  const materials = new Set();
  const boxes = [];
  const geo = (w, h, d) => {
    const value = new THREE.BoxGeometry(w, h, d);
    geometries.add(value);
    return value;
  };
  const texCache = new Map();
  const pixelTex = (hex) => {
    const key = String(hex);
    if (texCache.has(key)) return texCache.get(key);
    const size = 16; const c = document.createElement('canvas'); c.width=size; c.height=size;
    const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
    const base = key.startsWith('#') ? key : '#888888';
    const r=parseInt(base.slice(1,3),16)||136, g=parseInt(base.slice(3,5),16)||136, b=parseInt(base.slice(5,7),16)||136;
    for(let y=0;y<size;y++) for(let x=0;x<size;x++){ const n=((x*37+y*17+r)%13)-6; ctx.fillStyle=`rgb(${Math.max(0,Math.min(255,r+n))},${Math.max(0,Math.min(255,g+n))},${Math.max(0,Math.min(255,b+n))})`; ctx.fillRect(x,y,1,1); }
    const t = new THREE.CanvasTexture(c); t.magFilter=THREE.NearestFilter; t.minFilter=THREE.NearestFilter; t.generateMipmaps=false; t.colorSpace=THREE.SRGBColorSpace;
    texCache.set(key,t); return t;
  };
  const mat = (color) => {
    const value = new THREE.MeshBasicMaterial({ map: pixelTex(color) });
    materials.add(value);
    return value;
  };
  const addBox = (parent, w, h, d, color, x, y, z, owned = boxes) => {
    const mesh = new THREE.Mesh(geo(w, h, d), mat(color));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    if (owned) owned.push(mesh);
    return mesh;
  };

  const leftHand = new THREE.Group();
  leftHand.position.set(-0.3, -0.02, 0.06);
  group.add(leftHand);
  const rightHand = new THREE.Group();
  rightHand.position.set(0.1, -0.06, 0);
  group.add(rightHand);
  addBox(leftHand, 0.17, 0.15, 0.24, palette.sleeve, 0, -0.1, 0.08);
  addBox(leftHand, 0.14, 0.12, 0.16, palette.skin, 0, 0, 0);
  addBox(rightHand, 0.17, 0.15, 0.24, palette.sleeve, 0, -0.1, 0.08);
  addBox(rightHand, 0.14, 0.12, 0.16, palette.skin, 0, 0, 0);

  const heldR = new THREE.Group();
  heldR.position.set(0, 0.02, -0.02);
  rightHand.add(heldR);
  const heldL = new THREE.Group();
  heldL.position.set(0, 0.02, -0.02);
  leftHand.add(heldL);
  let heldBoxesR = [];
  let heldBoxesL = [];

  function clearHeldList(list) {
    for (const mesh of list) {
      mesh.parent?.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.map?.dispose?.();
      mesh.material.dispose();
      geometries.delete(mesh.geometry);
      materials.delete(mesh.material);
    }
    list.length = 0;
  }
  function clearHeld() { clearHeldList(heldBoxesR); clearHeldList(heldBoxesL); }

  function buildHeld(parent, item, out) {
    if (!item) return;
    const color = TIER_BY_ID[item.tier]?.color || FALLBACK_COLOR;
    const light = shade(color, 0.35);
    const dark = shade(color, -0.45);
    const add = (w, h, d, tint, x, y, z) => addBox(parent, w, h, d, tint, x, y, z, out);
    if (item.slot === 'weapon') {
      add(0.07, 0.28, 0.07, palette.dark, 0, 0.06, -0.02); // handle
      add(0.28, 0.06, 0.08, dark, 0, 0.22, -0.02); // guard
      add(0.08, 0.52, 0.05, light, 0, 0.52, -0.02); // blade up
      add(0.05, 0.48, 0.04, color, 0, 0.52, -0.01);
    } else if (item.slot === 'tool') {
      add(0.06, 0.50, 0.06, palette.dark, 0, 0.16, -0.02); // handle
      add(0.34, 0.10, 0.10, color, 0, 0.44, -0.02); // head
      add(0.10, 0.14, 0.10, light, -0.16, 0.44, -0.02);
      add(0.10, 0.14, 0.10, light, 0.16, 0.44, -0.02);
    } else {
      add(0.20, 0.20, 0.20, color, 0, 0.02, -0.18);
      add(0.22, 0.04, 0.22, light, 0, 0.14, -0.18);
    }
  }

  function setItem(itemOrEq) {
    clearHeld();
    // Accept full equipment state or a single item
    if (itemOrEq && typeof itemOrEq === 'object' && itemOrEq.slots) {
      const slots = itemOrEq.slots;
      // User requested: sword/weapon in left hand, tool in right hand
      buildHeld(heldL, slots.weapon || null, heldBoxesL);
      buildHeld(heldR, slots.tool || null, heldBoxesR);
      return;
    }
    const item = itemOrEq || null;
    if (!item) return;
    if (item.slot === 'weapon') buildHeld(heldL, item, heldBoxesL);
    else buildHeld(heldR, item, heldBoxesR);
  }

  let time = 0;
  function update(dt, pose = {}) {
    const step = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
    time += step;
    const moving = !!pose.moving || (Number.isFinite(pose.speed) && pose.speed > 0.1);
    const speed = Number.isFinite(pose.speed) ? pose.speed : moving ? 1 : 0;
    const bob = moving ? Math.sin(time * 9) * Math.min(0.018, 0.006 + speed * 0.002) : Math.sin(time * 1.6) * 0.003;
    const sway = Number.isFinite(pose.sway) ? Math.max(-1, Math.min(1, pose.sway)) : 0;
    const swing = Math.max(0, Math.min(1, Number(pose.swing) || 0));
    const aiming = pose.aiming ? 0.06 : 0;
    group.position.set(base.x + sway * 0.012 - aiming, base.y + bob, base.z + swing * 0.06);
    group.rotation.set(sway * 0.02 - swing * 0.18, -sway * 0.03, sway * 0.015 + swing * 0.1);
    leftHand.position.x = -0.3 + (moving ? Math.sin(time * 9 + Math.PI) * 0.01 : 0);
    leftHand.rotation.x = -swing * 1.05;
    rightHand.rotation.x = -swing * 0.35;
    heldL.rotation.z = swing * 0.4;
    heldR.rotation.z = -swing * 0.25;
    group.visible = pose.visible !== false;
  }

  function dispose() {
    clearHeld();
    for (const mesh of boxes) {
      mesh.parent?.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.map?.dispose?.();
      mesh.material.dispose();
      geometries.delete(mesh.geometry);
      materials.delete(mesh.material);
    }
    boxes.length = 0;
    for (const geoValue of geometries) geoValue.dispose();
    for (const materialValue of materials) { materialValue.map?.dispose?.(); materialValue.dispose(); }
    for (const t of texCache.values()) t.dispose?.();
    texCache.clear();
    geometries.clear();
    materials.clear();
    group.clear();
  }

  update(0, {});
  return { group, setItem, update, dispose };
}
