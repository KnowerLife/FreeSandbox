// Buoy Run: a small boat on an open sea. Loads an AI-generated boat (TripoSR -> optimised Draco glb)
// asynchronously and assembles a playable scene. gameskill.dev original, MIT.
// Sections: 1 renderer  2 loading  3 world  4 water  5 colliders  6 particles  7 audio  8 loop.
// Pure maths (waves, buoyancy, steering, collisions) lives in logic.js and is unit-tested in Node.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import * as L from './logic.js';

const params = new URLSearchParams(location.search);
const AUTOPILOT = params.has('autopilot'); // tests: sail through the buoys without input
const MODEL_URL = params.get('model') || './assets/boat.glb';
const state = (window.__scene = { ready: false, frames: 0, score: 0, bumps: 0, audio: 'off', triangles: 0, extensions: [], error: null });

// ---------- 1. renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: AUTOPILOT });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#a8d8f0');
scene.fog = new THREE.Fog('#a8d8f0', 35, 110);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 300);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------- 2. async loading (Draco decoder served locally) ----------
const manager = new THREE.LoadingManager();
manager.onProgress = (_u, done, total) => { document.querySelector('#bar i').style.width = `${(done / total) * 100}%`; };
const draco = new DRACOLoader(manager).setDecoderPath('./vendor/three/addons/libs/draco/gltf/');
const gltfLoader = new GLTFLoader(manager).setDRACOLoader(draco);

function fail(e) {
  state.error = String(e?.message || e);
  document.getElementById('msg').textContent = 'Could not load the scene';
  document.getElementById('err').textContent = state.error;
  console.warn('[scene] load failed:', state.error); // warn, not error: the page itself handled it
}

/**
 * Normalise any glb: scale to a target length along +Z, sit the keel `keel` below the pivot,
 * enable shadows. The pivot is the buoyancy centre; physics moves the pivot, never the mesh.
 */
function prepareModel(root, targetLength, keel = 0.35) {
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  root.scale.setScalar(targetLength / (size.z || 1));
  box.setFromObject(root);
  const c = box.getCenter(new THREE.Vector3());
  root.position.sub(new THREE.Vector3(c.x, box.min.y + keel, c.z));
  const pivot = new THREE.Group(); pivot.rotation.order = 'YXZ'; pivot.add(root); // heading, then pitch, then roll
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; state.triangles += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
  return pivot;
}

// ---------- 3. world: lights, island, rocks, buoys ----------
scene.add(new THREE.HemisphereLight('#e4f4ff', '#4d7d88', 1.5));
const sun = new THREE.DirectionalLight('#fff0d0', 2.6);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 70 });
scene.add(sun, sun.target);
// fill light from the camera side: AI-baked albedo is dark (lighting is half baked in), and the
// water is a ShaderMaterial, so this only lifts the hull, rocks and buoys
const fill = new THREE.DirectionalLight('#fff7ea', 1.3); scene.add(fill, fill.target);

const SEA_R = 34, TOP = L.maxWaveHeight() + 0.3;
const sand = new THREE.MeshStandardMaterial({ color: '#e6d29a', roughness: 0.95 });
const rockMat = new THREE.MeshStandardMaterial({ color: '#76808c', roughness: 0.85, flatShading: true });
// ---------- 5. colliders: circles on the water plane {x, z, r} ----------
const colliders = [];
{ // island with two palms in the middle of the bay
  const island = new THREE.Mesh(new THREE.CylinderGeometry(4, 6.5, 2.4, 40), sand); island.position.set(0, TOP - 1.2, 0); island.receiveShadow = true; scene.add(island);
  const trunk = new THREE.MeshStandardMaterial({ color: '#8a6a43', roughness: 0.9 }), leaf = new THREE.MeshStandardMaterial({ color: '#3f9a4f', roughness: 0.7, flatShading: true });
  for (const [x, z, h] of [[-1, 0.5, 3.2], [1.3, -0.8, 2.6]]) {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, h, 8), trunk); tr.position.set(x, TOP + h / 2, z); tr.rotation.z = x * 0.08; tr.castShadow = true; scene.add(tr);
    for (let k = 0; k < 5; k++) { const lf = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.8, 4), leaf); lf.position.set(x + Math.cos(k * 1.26) * 0.7, TOP + h, z + Math.sin(k * 1.26) * 0.7); lf.rotation.set(Math.sin(k * 1.26) * 1.3, 0, -Math.cos(k * 1.26) * 1.3); lf.castShadow = true; scene.add(lf); }
  }
  colliders.push({ x: 0, z: 0, r: 6.2 });
}
for (const [x, z, s] of [[11, 6, 1.6], [-9, 12, 1.3], [-14, -6, 1.8], [7, -13, 1.2], [18, -4, 1.1]]) {
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
  rock.position.set(x, s * 0.35, z); rock.scale.y = 1.3; rock.castShadow = rock.receiveShadow = true; scene.add(rock);
  colliders.push({ x, z, r: s * 0.95, mesh: rock });
}
// buoys to sail through: red/white floats with a light on top (procedural, no extra assets)
const buoyMat = [new THREE.MeshStandardMaterial({ color: '#e8412f', roughness: 0.5 }), new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.5 })];
const lamp = new THREE.MeshStandardMaterial({ color: '#ffe27a', emissive: '#ffcc33', emissiveIntensity: 1.4 });
const BUOY_SPOTS = [[0, 14], [14, 12], [20, -10], [0, -18], [-16, -12], [-20, 6]];
const buoys = BUOY_SPOTS.map(([x, z]) => {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.6, 16), buoyMat[0]); base.position.y = 0.1;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.5, 16), buoyMat[1]); band.position.y = 0.65;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.28, 0.45, 12), buoyMat[0]); cap.position.y = 1.1;
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), lamp); light.position.y = 1.4;
  for (const m of [base, band, cap]) { m.castShadow = true; g.add(m); } g.add(light);
  scene.add(g);
  return { g, x, z, y: 0, vy: 0, r: 0.7, active: true };
});
let next = 0; // index of the buoy to collect
buoys.forEach((b, i) => { b.g.visible = i === next; });

// ---------- 4. water shader (same sum-of-sines as logic.js) ----------
const W = L.WAVES.map((w) => { const l = Math.hypot(...w.dir); return new THREE.Vector4(w.dir[0] / l, w.dir[1] / l, w.amp, (2 * Math.PI) / w.len); });
const waterMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 }, uWaves: { value: W }, uSpeed: { value: L.WAVES.map((w) => w.speed) },
    uDeep: { value: new THREE.Color('#0b4f7a') }, uShallow: { value: new THREE.Color('#33b6cf') },
    uObst: { value: colliders.map((c) => new THREE.Vector3(c.x, c.z, c.r)) }, uWake: { value: new THREE.Vector3(0, 0, 0) },
    uSunDir: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() }, uFogColor: { value: scene.fog.color }, uFogNear: { value: scene.fog.near }, uFogFar: { value: scene.fog.far },
  },
  vertexShader: /* glsl */`
    uniform float uTime; uniform vec4 uWaves[3]; uniform float uSpeed[3];
    varying vec3 vWorld; varying vec3 vNormal; varying float vH;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      float h = 0.0; vec2 grad = vec2(0.0);
      for (int i = 0; i < 3; i++) {
        float ph = uWaves[i].w * dot(uWaves[i].xy, wp.xz) + uSpeed[i] * uTime;
        h += uWaves[i].z * sin(ph);
        grad += uWaves[i].z * uWaves[i].w * cos(ph) * uWaves[i].xy;
      }
      wp.y += h; vH = h; vWorld = wp.xyz; vNormal = normalize(vec3(-grad.x, 1.0, -grad.y));
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: /* glsl */`
    uniform vec3 uDeep, uShallow, uSunDir, uFogColor, uWake; uniform vec3 uObst[${colliders.length}]; uniform float uFogNear, uFogFar, uTime;
    varying vec3 vWorld; varying vec3 vNormal; varying float vH;
    void main() {
      vec3 n = normalize(vNormal); vec3 v = normalize(cameraPosition - vWorld);
      float shore = 0.0, foam = smoothstep(0.42, 0.56, vH) * 0.5;            // crest foam
      for (int i = 0; i < ${colliders.length}; i++) {
        float d = length(vWorld.xz - uObst[i].xy) - uObst[i].z;              // distance to rock / island edge
        shore = max(shore, smoothstep(5.0, 0.0, d));
        foam += smoothstep(0.9, 0.1, d) * (0.6 + 0.4 * sin(d * 9.0 - uTime * 3.0));
      }
      float wake = smoothstep(1.4, 0.0, length(vWorld.xz - uWake.xy)) * uWake.z;  // bow wave under the boat
      vec3 col = mix(uDeep, uShallow, clamp(shore * 0.8 + vH * 1.2, 0.0, 1.0));
      float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
      col = mix(col, vec3(0.78, 0.9, 0.98), fres * 0.35);
      float spec = pow(max(dot(reflect(-uSunDir, n), v), 0.0), 90.0);
      col += spec * 0.9 + clamp(foam + wake, 0.0, 1.0) * 0.45;
      float fog = smoothstep(uFogNear, uFogFar, length(cameraPosition - vWorld));
      gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
      #include <colorspace_fragment>
    }`,
});
// 200 m sheet that follows the camera in whole grid steps (no swimming vertices)
const WATER_SIZE = 200, WATER_SEG = 200;
const water = new THREE.Mesh(new THREE.PlaneGeometry(WATER_SIZE, WATER_SIZE, WATER_SEG, WATER_SEG).rotateX(-Math.PI / 2), waterMat);
water.frustumCulled = false; scene.add(water);

// ---------- 6. particles (wake spray behind the boat + pickup burst) ----------
const ps = L.createParticles(600); const rand = L.rng(11);
const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(ps.pos, 3).setUsage(THREE.DynamicDrawUsage));
const dot = document.createElement('canvas'); dot.width = dot.height = 32;
{ const g = dot.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#fff0'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.28, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#e8fbff' }));
points.frustumCulled = false; scene.add(points);

// ---------- 7. audio: everything synthesised with WebAudio, no files ----------
const audio = {
  ctx: null, master: null, next: 0, timer: 0, notes: L.phrase(7, 16),
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext()); this.master = ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(ctx.destination);
    // ocean: looping noise -> lowpass, gain swells with a slow LFO
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = buf.getChannelData(0); const r = L.rng(5);
    for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    const swell = ctx.createGain(); swell.gain.value = 0.08;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.12; const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.06;
    lfo.connect(lfoAmt).connect(swell.gain); noise.connect(lp).connect(swell).connect(this.master); noise.start(); lfo.start();
    // music: look-ahead scheduler (setInterval 25 ms, schedule 120 ms ahead)
    this.t0 = ctx.currentTime + 0.05; this.next = 0;
    this.timer = setInterval(() => {
      const now = ctx.currentTime - this.t0;
      for (const s of L.stepsInWindow(this.next, now + 0.12, 96, 16)) { const m = this.notes[s.step]; if (m != null && s.step % 2 === 0) this.pluck(L.midiToHz(m), this.t0 + s.time, 0.07); }
      this.next = now + 0.12;
    }, 25);
    state.audio = ctx.state; ctx.onstatechange = () => { state.audio = ctx.state; document.getElementById('audio').textContent = 'sound ' + ctx.state; };
    document.getElementById('audio').textContent = 'sound ' + ctx.state;
  },
  pluck(freq, when, vol = 0.1, type = 'triangle', len = 0.5) {
    const { ctx } = this; if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vol, when + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, when + len);
    o.connect(g).connect(this.master); o.start(when); o.stop(when + len + 0.05);
  },
  chime() { if (!this.ctx) return; const t = this.ctx.currentTime; [74, 79, 86].forEach((m, i) => this.pluck(L.midiToHz(m), t + i * 0.07, 0.15, 'sine', 0.6)); },
  bump() { if (!this.ctx) return; this.pluck(110, this.ctx.currentTime, 0.12, 'square', 0.08); },
};
state.where = () => ({ boat: { ...boat }, buoy: { x: buoys[next].x, z: buoys[next].z } });
state.teleport = (x, z, heading = 0) => { Object.assign(boat, { x, z, heading, speed: 0 }); }; // test hook
const unlock = () => audio.start();
addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);

// ---------- input ----------
const keys = {};
const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
addEventListener('keydown', (e) => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = true; });
addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });

// ---------- assemble after async load ----------
const boat = L.createBoat(0, 9, Math.PI / 2); const BOAT_R = 1.3;
let boatMesh = null;

async function init() {
  const [gltf] = await Promise.all([gltfLoader.loadAsync(MODEL_URL)]); // add more assets to this array
  state.extensions = gltf.parser.json.extensionsUsed || [];
  boatMesh = prepareModel(gltf.scene, 3.2);
  scene.add(boatMesh);
  state.ready = true; document.getElementById('overlay').classList.add('hidden');
}

// ---------- 8. loop ----------
const clock = new THREE.Clock(); let t = 0, wakeAcc = 0, reverseUntil = 0;
const camPos = new THREE.Vector3(-7.5, 4, 9); // starts behind the boat (heading +X)
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 1 / 20); t += dt; waterMat.uniforms.uTime.value = t;
  if (state.ready) {
    const target = buoys[next];
    let input = { throttle: (keys.up ? 1 : 0) - (keys.down ? 1 : 0), turn: (keys.left ? 1 : 0) - (keys.right ? 1 : 0) };
    if (AUTOPILOT) input = t < reverseUntil ? { throttle: -1, turn: 0.6 } : L.steerTo(boat, target.x, target.z);
    L.boatStep(boat, input, dt);
    for (const c of colliders) {
      if (L.resolveCircle(boat, BOAT_R, c)) { if (!c.touching) { state.bumps++; audio.bump(); boat.speed *= -0.3; reverseUntil = t + 0.8; } c.touching = true; } else c.touching = false;
    }
    if (L.clampToDisc(boat, SEA_R)) boat.speed *= 0.5;
    L.buoyancyStep(boat, t, dt);
    boatMesh.position.set(boat.x, boat.y, boat.z);
    boatMesh.rotation.set(-boat.pitch, boat.heading, -boat.roll);
    // wake: spray from the stern quarters, more with speed; bow wave in the shader
    const sp = Math.abs(boat.speed); wakeAcc += dt * sp;
    while (wakeAcc > 0.18) { wakeAcc -= 0.18; const side = rand() < 0.5 ? -0.55 : 0.55, s = Math.sin(boat.heading), c = Math.cos(boat.heading);
      L.emit(ps, { x: boat.x - s * 1.2 + c * side, y: boat.y + 0.15, z: boat.z - c * 1.2 - s * side }, 2, rand, { speed: 0.9, up: 1.6, life: 0.7 }); }
    waterMat.uniforms.uWake.value.set(boat.x + Math.sin(boat.heading) * 1.1, boat.z + Math.cos(boat.heading) * 1.1, Math.min(1, sp / 5));
    // buoys bob with the same waves
    for (const b of buoys) { L.floatStep(b, b.x, b.z, t, dt, { draft: 0.25 }); const n = L.waveNormal(b.x, b.z, t); b.g.position.set(b.x, b.y, b.z); b.g.rotation.set(n[2] * 0.9, 0, -n[0] * 0.9); }
    if (L.spheresOverlap(boat, BOAT_R, target, target.r)) {
      state.score++; document.getElementById('score').textContent = state.score; audio.chime();
      L.emit(ps, { x: target.x, y: target.y + 1, z: target.z }, 80, rand, { speed: 3, up: 5, life: 1.2 });
      target.g.visible = false; next = (next + 1) % buoys.length; buoys[next].g.visible = true;
    }
    state.boat = { y: +boat.y.toFixed(3), pitch: +boat.pitch.toFixed(4), roll: +boat.roll.toFixed(4), speed: +boat.speed.toFixed(3) };
  }
  L.updateParticles(ps, dt); pGeo.attributes.position.needsUpdate = true;
  // chase camera: behind and above the boat, eased; water sheet snaps to the camera in grid steps
  const s = Math.sin(boat.heading), c = Math.cos(boat.heading);
  camPos.lerp(new THREE.Vector3(boat.x - s * 7.5 - c * 2.5, 4, boat.z - c * 7.5 + s * 2.5), 1 - Math.exp(-3 * dt)); // a little off the stern quarter
  camera.position.copy(camPos); camera.lookAt(boat.x + s * 3, 0.5, boat.z + c * 3);
  const step = WATER_SIZE / WATER_SEG; water.position.set(Math.round(camPos.x / step) * step, 0, Math.round(camPos.z / step) * step);
  sun.position.set(boat.x + 14, 22, boat.z + 9); sun.target.position.set(boat.x, 0, boat.z);
  fill.position.copy(camPos).add(new THREE.Vector3(0, 3, 0)); fill.target.position.set(boat.x, 0, boat.z);
  renderer.render(scene, camera); state.frames++;
});

init().catch(fail);
