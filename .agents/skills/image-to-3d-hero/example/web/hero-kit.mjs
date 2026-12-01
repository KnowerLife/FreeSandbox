// Load-time safety net for a rigged hero in three.js: scale to a height, feet on y=0, centred,
// turned to face +Z, and clips mapped to roles (idle, walk, run, jump, action).
// Works on raw image-to-3D output too, so a bad export shows up as a warning, not a giant.
import * as THREE from "three";

export function mapClips(clips, aliases) {
  const map = {};
  const names = clips.map((c) => c.name);
  for (const role of aliases.roles) {
    for (const p of aliases.patterns[role]) {
      const hit = names.find((n) => !Object.values(map).includes(n) && new RegExp(p, "i").test(n.split("|").pop()));
      if (hit) { map[role] = hit; break; }
    }
  }
  return map;
}

function findBone(root, re) {
  let hit = null;
  root.traverse((o) => { if (!hit && o.isBone && re.test(o.name)) hit = o; });
  return hit;
}

/** Which way the model faces, from its left hand and hips: "+Z", "-Z", "+X", "-X" or null. */
export function facingOf(root) {
  root.updateMatrixWorld(true);
  const hand = findBone(root, /(left.?hand|hand.?l(eft)?)$|hand[._]?l\b/i) ?? findBone(root, /left.*(arm|shoulder)|(arm|shoulder).*[._]?l$/i);
  const hips = findBone(root, /hips|pelvis|root/i);
  if (!hand || !hips) return null;
  const a = hips.getWorldPosition(new THREE.Vector3()), b = hand.getWorldPosition(new THREE.Vector3());
  const L = new THREE.Vector3(b.x - a.x, 0, b.z - a.z);
  const F = new THREE.Vector3(-L.z, 0, L.x); // left x up
  return Math.abs(F.x) > Math.abs(F.z) ? (F.x > 0 ? "+X" : "-X") : F.z > 0 ? "+Z" : "-Z";
}

const YAW = { "+Z": 0, "+X": -Math.PI / 2, "-Z": Math.PI, "-X": Math.PI / 2 };

/** Wraps the loaded scene in a group that is 'height' tall, grounded, centred and facing +Z. */
export function normalizeHero(scene, { height = 1.8 } = {}) {
  const warnings = [];
  const inner = new THREE.Group();
  inner.add(scene);
  const before = facingOf(scene);
  if (before && before !== "+Z") { inner.rotation.y = YAW[before]; warnings.push(`faced ${before}, turned to +Z`); }
  if (!before) warnings.push("could not tell which way it faces");
  inner.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(inner, true);
  const h = box.max.y - box.min.y;
  if (h < 0.5 || h > 3) warnings.push(`was ${h.toFixed(2)} units tall, scaled to ${height}`);
  inner.scale.setScalar(height / h);
  inner.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(inner, true);
  if (Math.abs(box.min.y) > 0.05) warnings.push(`feet were at y=${box.min.y.toFixed(2)}, moved to 0`);
  inner.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  const outer = new THREE.Group();
  outer.add(inner);
  outer.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(outer, true);
  return { root: outer, warnings, height: box.max.y - box.min.y, feetY: box.min.y, facing: facingOf(outer) };
}
