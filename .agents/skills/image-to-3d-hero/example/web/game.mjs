// Third-person WASD for a rigged hero GLB: Shift runs, Space jumps, E plays the action clip.
// ?model=hero.glb (default) or any GLB; ?height=1.8. Facing, scale and clip names are fixed
// at load by hero-kit.mjs, and anything it had to fix is shown in the HUD.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mapClips, normalizeHero } from "./hero-kit.mjs";

const q = new URLSearchParams(location.search);
const MODEL = q.get("model") ?? "hero.glb";
const HEIGHT = Number(q.get("height") ?? 1.8);
const WALK = 1.6, RUN = 4.2, JUMP_V = 4.2, G = 12; // m/s, m/s, m/s, m/s^2

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a2030);
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a2f28, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(3, 6, 4);
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x4a3b2e }));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
scene.add(new THREE.GridHelper(40, 40, 0x6b5643, 0x5a4838));
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
const hud = document.getElementById("hud");

const aliases = await (await fetch("clip-aliases.json")).json();
const gltf = await new GLTFLoader().loadAsync(MODEL);
const hero = normalizeHero(gltf.scene, { height: HEIGHT });
scene.add(hero.root);
const roles = mapClips(gltf.animations, aliases);
const mixer = new THREE.AnimationMixer(hero.root);
const actions = {};
for (const [role, name] of Object.entries(roles)) {
  actions[role] = mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, name));
  if (role === "jump" || role === "action") { actions[role].setLoop(THREE.LoopOnce, 1); actions[role].clampWhenFinished = true; }
}
for (const role of aliases.roles) if (!actions[role]) hero.warnings.push(`no ${role} clip`);

const keys = new Set();
addEventListener("keydown", (e) => { keys.add(e.code); if (e.code === "KeyE") state.wantAction = true; if (e.code === "Space") state.wantJump = true; });
addEventListener("keyup", (e) => keys.delete(e.code));
const state = { clip: null, vy: 0, wantJump: false, wantAction: false, actionLeft: 0, played: [] };
function play(role) {
  if (state.clip === role || !actions[role]) return;
  const next = actions[role];
  next.reset().play();
  if (state.clip && actions[state.clip]) actions[state.clip].crossFadeTo(next, 0.15, false);
  state.clip = role;
  state.played.push(role);
}
play("idle");

function update(dt) {
  const p = hero.root.position;
  const dir = new THREE.Vector3((keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0), 0, (keys.has("KeyS") ? 1 : 0) - (keys.has("KeyW") ? 1 : 0));
  const grounded = p.y <= 0;
  if (state.wantJump && grounded) { state.vy = JUMP_V; play("jump"); }
  state.wantJump = false;
  if (state.wantAction && grounded && dir.lengthSq() === 0) { state.actionLeft = actions.action ? actions.action.getClip().duration : 0; play("action"); }
  state.wantAction = false;
  state.vy -= G * dt;
  p.y = Math.max(0, p.y + state.vy * dt);
  if (p.y === 0) state.vy = 0;
  const running = keys.has("ShiftLeft") || keys.has("ShiftRight");
  if (dir.lengthSq() > 0) {
    dir.normalize();
    p.addScaledVector(dir, (running ? RUN : WALK) * dt);
    hero.root.rotation.y = Math.atan2(dir.x, dir.z); // model faces +Z after normalizeHero
    state.actionLeft = 0;
  }
  state.actionLeft = Math.max(0, state.actionLeft - dt);
  if (p.y === 0 && state.actionLeft === 0) play(dir.lengthSq() === 0 ? "idle" : running ? "run" : "walk");
  mixer.update(dt);
  camera.position.set(p.x, p.y + 2.4, p.z + 5);
  camera.lookAt(p.x, p.y + 1.1, p.z);
  hud.textContent = `${MODEL}  ${hero.height.toFixed(2)} m  faces ${hero.facing}\nclip: ${state.clip}   WASD move, Shift run, Space jump, E ${roles.action ?? "-"}` +
    (hero.warnings.length ? `\nfixed at load: ${hero.warnings.join("; ")}` : "");
}

let last = performance.now();
renderer.setAnimationLoop((now) => { update(Math.min(0.05, (now - last) / 1000)); last = now; renderer.render(scene, camera); });

window.__hero = {
  ready: true,
  /** Stop the clock and show one clip at a fixed time, for repeatable screenshots. */
  freeze(role, t) {
    renderer.setAnimationLoop(null);
    mixer.stopAllAction();
    hero.root.position.set(0, 0, 0);
    hero.root.rotation.y = 0;
    const a = actions[role];
    a.reset().play();
    mixer.setTime(t);
    state.clip = role;
    camera.position.set(0, 2.4, 5);
    camera.lookAt(0, 1.1, 0);
    update(0);
    renderer.render(scene, camera);
  },
  info: () => ({ height: hero.height, feetY: hero.feetY, facing: hero.facing, warnings: hero.warnings, roles,
    pos: hero.root.position.toArray(), yaw: hero.root.rotation.y, clip: state.clip, played: [...state.played] }),
};
