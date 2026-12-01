import * as THREE from 'three';
import { PixelPost } from './core/post.js';
import { createMaterials, timeUniform } from './core/materials.js';
import { createCamera, updateCamera } from './scene/camera.js';

import { createLighting } from './scene/lighting.js';
import { createWater } from './scene/water.js';
import { createSplash } from './scene/splash.js';
import { buildPerson, setPose } from './scene/peopleModel.js';
import { STAND, REACH, mixPose, walkPose } from './scene/poses.js';
import { POOL, SCENE, clamp, smooth } from './config.js';

/**
 * Lantern Pond (GameSkill's own example): a lamplighter walks the deck to the
 * lantern by the pond, reaches up and lights it, a moth comes to the light, a
 * fish jumps, and the lamplighter walks home. Everything is a function of t,
 * the loop is 14 s and its end matches its start.
 */
const canvas = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
scene.background = null;
scene.userData.aquatic = true;
const { hx: SX, hz: SZ } = SCENE.slab;
// fit points for this slab (the template's default list is for a 21 x 14 m slab)
const FIT = [];
for (const [x, z] of [[-SX, -SZ], [SX, -SZ], [SX, SZ], [-SX, SZ]]) {
  FIT.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, -SCENE.slab.thick, z));
}
FIT.push(new THREE.Vector3(4.7, 2.5, 3.0));
const camera = createCamera(1.16, FIT);
const post = new PixelPost(renderer, 1600);
const { hx, hz, thick } = SCENE.slab;
const CLIP = [
  new THREE.Plane(new THREE.Vector3(1, 0, 0), hx + 0.05),
  new THREE.Plane(new THREE.Vector3(-1, 0, 0), hx + 0.05),
  new THREE.Plane(new THREE.Vector3(0, 0, 1), hz + 0.05),
  new THREE.Plane(new THREE.Vector3(0, 0, -1), hz + 0.05),
];
createLighting(renderer, scene);
const mats = createMaterials();

const box = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
  return m;
};

// ---- slab, deck frame around the pond, basin -------------------------------
box(hx * 2, thick, hz * 2, mats.slabEdge, 0, -thick / 2, 0);
for (const [w, d, x, z] of [
  [hx * 2, hz - POOL.hz, 0, (POOL.hz + hz) / 2],
  [hx * 2, hz - POOL.hz, 0, -(POOL.hz + hz) / 2],
  [hx - POOL.hx, POOL.hz * 2, (POOL.hx + hx) / 2, 0],
  [hx - POOL.hx, POOL.hz * 2, -(POOL.hx + hx) / 2, 0],
]) box(w, 0.04, d, mats.deck, x, 0.02, z);
box(POOL.hx * 2, 0.1, POOL.hz * 2, mats.tile, 0, POOL.bottomY, 0);
for (const [w, d, x, z] of [
  [POOL.hx * 2, 0.12, 0, POOL.hz],
  [POOL.hx * 2, 0.12, 0, -POOL.hz],
  [0.12, POOL.hz * 2, POOL.hx, 0],
  [0.12, POOL.hz * 2, -POOL.hx, 0],
]) box(w, -POOL.bottomY, d, mats.stone, x, POOL.bottomY / 2, z);

// a short jetty: seven planks on two stringers, one plank missing (story detail)
for (let i = 0; i < 8; i++) {
  if (i === 5) continue;
  box(0.9, 0.05, 0.2, i % 2 ? mats.plank : mats.plankDark, -1.6, 0.1, POOL.hz - 0.15 - i * 0.24);
}
for (const sx of [-0.35, 0.35]) box(0.08, 0.08, 1.9, mats.plankDark, -1.6 + sx, 0.04, POOL.hz - 0.95);
for (const [x, z] of [[-1.95, 0.25], [-1.25, 0.25]]) box(0.1, 1.2, 0.1, mats.plankDark, x, -0.45, z);

// reeds in two clumps
for (let i = 0; i < 14; i++) {
  const r = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.5 + (i % 4) * 0.12, 5), mats.reed);
  const cx = i < 7 ? 2.9 : -3.1;
  r.position.set(cx + Math.sin(i * 2.3) * 0.25, 0.25, -1.4 + Math.cos(i * 1.7) * 0.25);
  r.rotation.z = Math.sin(i) * 0.12;
  r.castShadow = true;
  scene.add(r);
}

// ---- the lantern post ------------------------------------------------------
const LAMP = { x: 4.7, z: 3.0, h: 2.3 };
box(0.36, 0.12, 0.36, mats.stone, LAMP.x, 0.08, LAMP.z);
box(0.09, LAMP.h, 0.09, mats.iron, LAMP.x, LAMP.h / 2 + 0.1, LAMP.z);
box(0.42, 0.05, 0.05, mats.iron, LAMP.x - 0.18, LAMP.h + 0.05, LAMP.z);
const cage = new THREE.Group();
cage.position.set(LAMP.x - 0.36, LAMP.h - 0.18, LAMP.z);
scene.add(cage);
const glass = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.2), mats.glassOn);
glass.castShadow = false;
cage.add(glass);
for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.03), mats.iron);
  bar.position.set(sx * 0.11, 0, sz * 0.11);
  cage.add(bar);
}
const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 4), mats.iron);
cap.position.y = 0.2;
cap.rotation.y = Math.PI / 4;
cage.add(cap);
const lampLight = new THREE.PointLight(0xffc27a, 0, 5.5, 2);
lampLight.position.copy(cage.position);
scene.add(lampLight);

// ---- moth -----------------------------------------------------------------
const moth = new THREE.Group();
for (const s of [-1, 1]) {
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.18), mats.moth);
  wing.position.x = s * 0.14;
  wing.name = s < 0 ? 'wingL' : 'wingR';
  moth.add(wing);
}
moth.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.16), mats.iron));
moth.name = 'moth';
const MOTH_PERCH = { x: 2.95, y: 0.72, z: -1.35 };
scene.add(moth);

// ---- water and splash ------------------------------------------------------
// water.js is sized for a 13 x 7 m pool; scale it to this pond
const water = createWater();
water.scale.set((POOL.hx * 2) / 12.94, 1, (POOL.hz * 2) / 6.94);
scene.add(water);
const splash = createSplash();
scene.add(splash.group);
const FISH = { t: 9.6, x: 0.9, z: -0.4 };
const fish = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.2, 4, 8), mats.suits.coral);
fish.name = 'fish';
scene.add(fish);

// ---- lamplighter ----------------------------------------------------------
const person = buildPerson(mats, { skin: mats.skinTones[1], hair: mats.hair[0], suit: mats.suits.slate, suitStyle: 'onepiece' });
person.group.name = 'lamplighter';
scene.add(person.group);
const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 6), mats.plankDark);
pole.position.set(0, -0.3, 0.05);
person.joints.wristR?.add(pole);

const LOOP = 14.0;
const PATH = { x0: -5.6, x1: 3.95, z: 3.0, out: [0.2, 5.9], back: [7.6, 13.3] };
const LEG = 0.82;
const AMP = 0.32;
const STRIDE = (2 * LEG * Math.sin(AMP)) / Math.PI; // metres per radian of phase

function lamplighterAt(t) {
  const [o0, o1] = PATH.out;
  const [b0, b1] = PATH.back;
  let x;
  let yaw;
  let moving = false;
  if (t < o0) [x, yaw] = [PATH.x0, Math.PI / 2];
  else if (t < o1) {
    x = PATH.x0 + (PATH.x1 - PATH.x0) * smooth((t - o0) / (o1 - o0));
    yaw = Math.PI / 2;
    moving = true;
  } else if (t < b0) [x, yaw] = [PATH.x1, Math.PI / 2];
  else if (t < b1) {
    x = PATH.x1 + (PATH.x0 - PATH.x1) * smooth((t - b0) / (b1 - b0));
    yaw = -Math.PI / 2;
    moving = true;
  } else [x, yaw] = [PATH.x0, Math.PI / 2];
  // the turn at the lantern and at home is eased, never a snap
  if (t >= b0 - 0.5 && t < b0) yaw = Math.PI / 2 - Math.PI * smooth((t - (b0 - 0.5)) / 0.5);
  if (t >= b1 && t < b1 + 0.6) yaw = -Math.PI / 2 + Math.PI * smooth((t - b1) / 0.6);
  return { x, z: PATH.z, yaw, moving };
}

function draw(T) {
  const t = ((T % LOOP) + LOOP) % LOOP;
  timeUniform.value = t;
  const p = lamplighterAt(t);
  person.group.position.set(p.x, 0.04, p.z);
  person.group.rotation.y = p.yaw;
  // phase from distance travelled, so the feet never skate
  const travelled = Math.abs(p.x - PATH.x0);
  let pose = p.moving ? walkPose(travelled / STRIDE, { amp: AMP }) : STAND;
  const reach = clamp(Math.min((t - 6.0) / 0.5, (7.2 - t) / 0.5), 0, 1);
  if (reach > 0) pose = mixPose(STAND, REACH, smooth(reach));
  setPose(person, pose);

  // lantern: lit at 6.6 s, out at 13.6 s (before the loop restarts dark)
  const on = clamp((t - 6.6) / 0.25, 0, 1) * clamp((13.6 - t) / 0.3, 0, 1);
  lampLight.intensity = 16 * on;
  mats.glassOn.emissiveIntensity = 1.6 * on;

  // the moth rests on the east reeds, flies to the light once it is lit,
  // circles it, and flies back to the same reed before the lamp goes out
  const m = clamp((t - 7.0) / 2.0, 0, 1) * clamp((13.4 - t) / 2.0, 0, 1);
  const ang = t * 3.1;
  const k = smooth(m);
  const ox = cage.position.x + Math.cos(ang) * 0.45;
  const oy = cage.position.y + 0.05 + Math.sin(t * 5.3) * 0.06;
  const oz = cage.position.z + Math.sin(ang) * 0.45;
  moth.position.set(
    MOTH_PERCH.x + (ox - MOTH_PERCH.x) * k,
    MOTH_PERCH.y + (oy - MOTH_PERCH.y) * k + Math.sin(Math.PI * k) * 0.6,
    MOTH_PERCH.z + (oz - MOTH_PERCH.z) * k
  );
  moth.rotation.y = -ang * k;
  const flap = m > 0 ? Math.sin(t * 38) * 0.7 : 0;
  moth.children[0].rotation.z = flap;
  moth.children[1].rotation.z = -flap;
  moth.visible = true;

  // fish: a 0.7 s arc out of the water and back, with a splash at both ends
  const u = (t - FISH.t) / 0.7;
  if (u > 0 && u < 1) {
    fish.position.set(FISH.x + (u - 0.5) * 0.6, POOL.waterY + Math.sin(u * Math.PI) * 0.45, FISH.z);
    fish.rotation.set(0, 0, Math.PI / 2 - (u - 0.5) * 2.2);
  } else fish.position.set(FISH.x, POOL.waterY - 0.5, FISH.z);
  splash.reset();
  // splash.js reset() clears drops but not their spin, so a freeze after another
  // freeze kept the old angles (12 pixels differed); zero it so every frame is a
  // pure function of t, as the QA determinism check demands
  for (const c of splash.group.children) c.rotation.set(0, 0, 0);
  const dt = 1 / 30;
  for (let s = FISH.t - 0.05; s < t && s < FISH.t + 3; s += dt) {
    if (Math.abs(s - FISH.t) < dt / 2) splash.trigger(FISH.x - 0.3, FISH.z, 0.6, 7);
    if (Math.abs(s - (FISH.t + 0.7)) < dt / 2) splash.trigger(FISH.x + 0.3, FISH.z, 0.9, 11);
    splash.update(dt);
  }
  post.render(scene, camera, CLIP);
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return;
  updateCamera(camera, Math.max(0.3, rect.width / rect.height), FIT);
  post.setSize(rect.width, rect.height);
}
resize();
window.addEventListener('resize', resize);

let frozen = null;
let origin = performance.now();
function tick(now) {
  if (frozen == null) draw((now - origin) / 1000);
  requestAnimationFrame(tick);
}
draw(0);
resize();
requestAnimationFrame(tick);

window.__diorama = {
  THREE, scene, camera, renderer, post, CLIP, LOOP,
  lamplighterAt,
  freeze(t) { frozen = t; draw(t); },
  play() { origin = performance.now() - (frozen ?? 0) * 1000; frozen = null; },
  view(pos, target) {
    if (!pos) { resize(); return; }
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.lookAt(target[0], target[1], target[2]);
    camera.updateProjectionMatrix();
  },
};
window.__diorama.entities = { lamplighter: person.group, moth };
window.__diorama.audit = {
  loop: LOOP,
  slab: { x0: -hx, x1: hx, z0: -hz, z1: hz, margin: 0.35 },
  movers: [
    { name: 'lamplighter', group: person.group, required: true, allowSpawn: false },
    { name: 'moth', group: moth, required: true, allowSpawn: false },
  ],
};
window.__dioramaReady = true;
