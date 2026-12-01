// Lantern Moth: the moth strikes a hanging lantern. A heavy hit in the stylized style.
// Brief: event = moth hits lantern, weight = heavy, style = stylized, engine = three.js,
// gameplay camera 7 m away, 45 deg FOV, 540 px tall -> 540 / (2 * 7 * tan(22.5 deg)) = 93 px per metre.
// Timing at 60 fps from contact (0f): wind-up dim -8f..0f, flash 0f..+4f, hold to +6f,
// ring 0f..+20f, sparks 0f..+40f, smoke +2f..+80f, embers +6f..end, lantern lit by the hit.
// Everything is a closed-form function of one effect time t, so seek(t) gives the same frame.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const DURATION = 1.8;
const CONTACT = 0.3;
const HOT = new THREE.Color('#fff4d6');
const BODY = new THREE.Color('#ffb340');
const EDGE = new THREE.Color('#d9481c');

// seeded xorshift: the same sparks every run
let seed = 0x5eed1234;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) % 100000) / 100000; };

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0b0d14');
scene.fog = new THREE.Fog('#0b0d14', 9, 22);
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.05, 60);
const CAMS = {
  gameplay: { pos: new THREE.Vector3(0, 2.4, 7), look: new THREE.Vector3(0, 1.4, 0) },
  close: { pos: new THREE.Vector3(1.2, 1.9, 2.4), look: new THREE.Vector3(0, 1.6, 0) },
};
let camName = 'gameplay';

// the world: ground, post, lantern
scene.add(new THREE.HemisphereLight('#3a4466', '#120d0a', 0.6));
const moon = new THREE.DirectionalLight('#8fa6ff', 0.5);
moon.position.set(-3, 6, 2);
scene.add(moon);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
const wood = new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.8 });
const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 10), wood);
post.position.set(-0.55, 1.2, 0);
scene.add(post);
const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.06), wood);
arm.position.set(-0.25, 2.3, 0);
scene.add(arm);
const lanternMat = new THREE.MeshStandardMaterial({ color: '#6b4a2a', emissive: '#ff9a30', emissiveIntensity: 0.6, roughness: 0.5 });
const flash = { value: 0 };
lanternMat.onBeforeCompile = (sh) => {
  sh.uniforms.uFlash = flash;
  sh.uniforms.uFlashCol = { value: new THREE.Color('#fff1d0') };
  sh.fragmentShader = 'uniform float uFlash; uniform vec3 uFlashCol;\n' + sh.fragmentShader.replace(
    '#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, uFlashCol, uFlash);');
};
const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.42, 8), lanternMat);
const LANTERN_POS = new THREE.Vector3(0, 1.85, 0);
lantern.position.copy(LANTERN_POS);
scene.add(lantern);
const glow = new THREE.PointLight('#ff9a30', 3, 8, 2);
glow.position.copy(LANTERN_POS);
scene.add(glow);

// layer 1, primary: the core flash, an SDF disc with a hot-to-edge ramp (additive)
const flashMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uK: { value: 0 }, uHot: { value: HOT }, uBody: { value: BODY }, uEdge: { value: EDGE } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; vec4 mv = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); mv.xy += position.xy; gl_Position = projectionMatrix * mv; }',
  fragmentShader: `varying vec2 vUv; uniform float uK; uniform vec3 uHot, uBody, uEdge;
    void main(){ float d = length(vUv); float a = atan(vUv.y, vUv.x);
      float rays = 0.82 + 0.18 * sin(a * 7.0 + 1.3) * sin(a * 3.0);
      float heat = clamp(1.0 - d / rays, 0.0, 1.0);
      vec3 c = mix(uEdge, uBody, smoothstep(0.0, 0.5, heat)); c = mix(c, uHot, smoothstep(0.55, 0.95, heat));
      float aa = fwidth(d); float alpha = (1.0 - smoothstep(rays - aa, rays + aa, d)) * uK;
      if (alpha < 0.002) discard; gl_FragColor = vec4(c * (1.0 + 2.0 * heat) * alpha, alpha); }`,
});
const flashQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flashMat);
flashQuad.position.copy(LANTERN_POS);
flashQuad.frustumCulled = false;
flashQuad.renderOrder = 3;
scene.add(flashQuad);

// layer 2, secondary: a shockwave ring on the ground plane under the lantern
const ringMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uR: { value: 0 }, uK: { value: 0 }, uCol: { value: BODY } },
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `varying vec2 vP; uniform float uR, uK; uniform vec3 uCol;
    void main(){ float d = abs(length(vP) - uR); float w = 0.05 + 0.1 * uR; float a = (1.0 - smoothstep(0.0, w, d)) * uK;
      if (a < 0.002) discard; gl_FragColor = vec4(uCol * 1.6 * a, a); }`,
});
const ring = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), ringMat);
ring.rotation.x = -Math.PI / 2;
ring.position.set(0, 0.02, 0);
ring.renderOrder = 2;
scene.add(ring);

// layer 3, secondary: 48 sparks, closed-form ballistic, velocity-stretched instanced quads
const N = 48;
const sparkGeo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
const dir = new Float32Array(N * 3), speed = new Float32Array(N), life = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const th = rnd() * Math.PI * 2, up = 0.15 + rnd() * 0.85;
  const r = Math.sqrt(1 - up * up);
  dir.set([Math.cos(th) * r, up, Math.sin(th) * r], i * 3);
  speed[i] = 3 + rnd() * 4; life[i] = 0.35 + rnd() * 0.45;
}
sparkGeo.setAttribute('aDir', new THREE.InstancedBufferAttribute(dir, 3));
sparkGeo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(speed, 1));
sparkGeo.setAttribute('aLife', new THREE.InstancedBufferAttribute(life, 1));
sparkGeo.instanceCount = N;
const sparkMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uAge: { value: -1 }, uOrigin: { value: LANTERN_POS }, uHot: { value: HOT }, uEdge: { value: EDGE }, uVh: { value: window.innerHeight } },
  vertexShader: `attribute vec3 aDir; attribute float aSpeed, aLife; uniform float uAge, uVh; uniform vec3 uOrigin;
    varying float vK; varying vec2 vUv;
    vec3 at(float t){ float drag = 3.0; vec3 v = aDir * aSpeed; return uOrigin + v * (1.0 - exp(-drag * t)) / drag + vec3(0.0, -4.9, 0.0) * t * t * 0.6; }
    void main(){ float t = max(uAge, 0.0); float k = uAge < 0.0 ? 0.0 : clamp(1.0 - t / aLife, 0.0, 1.0); vK = k * k; vUv = uv;
      vec3 p = at(t); vec3 q = at(max(t - 0.035, 0.0)); vec4 a = viewMatrix * vec4(p, 1.0); vec4 b = viewMatrix * vec4(q, 1.0);
      vec2 dirv = a.xy - b.xy; float len = max(length(dirv), 1e-4); vec2 f = dirv / len; vec2 s = vec2(-f.y, f.x);
      float worldPerPx = -a.z * 2.0 * tan(radians(22.5)) / uVh; float w = max(0.025, 2.0 * worldPerPx);
      vec4 mv = mix(b, a, uv.y); mv.xy += s * (uv.x - 0.5) * w * k; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying float vK; varying vec2 vUv; uniform vec3 uHot, uEdge;
    void main(){ float e = 1.0 - abs(vUv.x - 0.5) * 2.0; float a = vK * e; if (a < 0.003) discard;
      gl_FragColor = vec4(mix(uEdge, uHot, vK) * 2.0 * a, a); }`,
});
const sparks = new THREE.Mesh(sparkGeo, sparkMat);
sparks.frustumCulled = false;
sparks.renderOrder = 4;
scene.add(sparks);

// layer 4, residue: smoke puffs (alpha-blended, lit by the scene and by the fire from below)
const PUFFS = 10;
const puffs = [];
const puffMat0 = new THREE.MeshStandardMaterial({ color: '#3b3634', transparent: true, depthWrite: false, roughness: 1 });
for (let i = 0; i < PUFFS; i++) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), puffMat0.clone());
  m.userData = { dx: (rnd() - 0.5) * 0.9, dz: (rnd() - 0.5) * 0.6, rise: 0.4 + rnd() * 0.5, size: 0.12 + rnd() * 0.1, delay: rnd() * 0.08 };
  m.renderOrder = 1;
  scene.add(m);
  puffs.push(m);
}
// layer 5, residue: embers that drift up and blink out one by one
const EMBERS = 14;
const embers = [];
for (let i = 0; i < EMBERS; i++) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffb340', transparent: true }));
  m.userData = { ph: rnd() * 6.28, dx: (rnd() - 0.5) * 1.2, rise: 0.25 + rnd() * 0.5, end: 0.9 + rnd() * 0.85 };
  scene.add(m);
  embers.push(m);
}

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { samples: 4, type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.9, 0.5, 0.85);
bloom.highPassUniforms.smoothWidth.value = 0.13;
composer.addPass(bloom);
composer.addPass(new OutputPass());

const ease = (x) => 1 - Math.pow(1 - x, 3);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

function pose(t) {
  const a = t - CONTACT; // seconds from contact
  const f = a * 60;
  // hit stop: hold the first 3 frames after contact
  const h = f > 0 && f < 3 ? 0 : (f >= 3 ? a - 3 / 60 : a);
  // wind-up: the lantern dims for 8 frames before contact
  const dim = f < 0 && f > -8 ? 1 - 0.5 * (1 + f / 8) * 0 - 0.4 * clamp01((f + 8) / 8) : 1;
  const flashK = f < 0 ? 0 : (f < 4 ? 1 : (f < 6 ? 1 : Math.exp(-(f - 6) / 6)));
  flashMat.uniforms.uK.value = flashK;
  const fs = f < 0 ? 0 : 0.35 + 0.85 * ease(clamp01(f / 6));
  flashQuad.scale.setScalar(fs);
  flash.value = f < 0 ? 0 : Math.exp(-f / 10);
  lanternMat.emissiveIntensity = 0.6 * dim + (f < 0 ? 0 : 3.0 * Math.exp(-f / 14));
  glow.intensity = 3 * dim + (f < 0 ? 0 : 40 * Math.exp(-f / 12));
  const rr = f < 0 ? 0 : ease(clamp01(f / 20));
  ringMat.uniforms.uR.value = 0.2 + 2.6 * rr;
  ringMat.uniforms.uK.value = f < 0 ? 0 : (1 - rr) * (f < 20 ? 1 : 0);
  sparkMat.uniforms.uAge.value = a < 0 ? -1 : h;
  for (const p of puffs) {
    const u = p.userData; const s = h - 2 / 60 - u.delay;
    const k = s < 0 ? 0 : clamp01(s / 1.3);
    p.visible = s >= 0 && k < 1;
    const grow = ease(clamp01(s / 0.5));
    p.scale.setScalar(u.size * (0.4 + 1.6 * grow + 0.6 * k));
    p.position.set(LANTERN_POS.x + u.dx * grow, LANTERN_POS.y + 0.1 + u.rise * k, LANTERN_POS.z + u.dz * grow);
    p.material.opacity = 0.55 * (1 - k) * (1 - k);
    p.material.emissive = new THREE.Color('#ff7a20').multiplyScalar(Math.exp(-s * 6) * 0.8);
  }
  for (const e of embers) {
    const u = e.userData; const s = h - 6 / 60;
    e.visible = s >= 0 && s < u.end;
    e.position.set(LANTERN_POS.x + u.dx * ease(clamp01(s / 0.6)) + 0.05 * Math.sin(u.ph + s * 5), LANTERN_POS.y + u.rise * s, 0.05 * Math.cos(u.ph + s * 4));
    e.material.opacity = clamp01(1.2 - s / u.end);
  }
  // camera shake: 6 frames after contact, decaying, deterministic
  const c = CAMS[camName];
  camera.position.copy(c.pos);
  if (f >= 0 && f < 8) {
    const k = (1 - f / 8) * 0.06;
    camera.position.x += Math.sin(f * 2.7) * k;
    camera.position.y += Math.cos(f * 3.1) * k;
  }
  camera.lookAt(c.look);
}

let clockT = 0, playing = true, last = performance.now(), bloomOn = true;
function draw() {
  pose(clockT);
  if (bloomOn) composer.render(); else renderer.render(scene, camera);
}
function loop(now) {
  if (playing) { clockT = (clockT + (now - last) / 1000) % DURATION; }
  last = now;
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

window.fx = {
  duration: DURATION,
  contact: CONTACT,
  pause() { playing = false; },
  play() { playing = true; },
  seek(t) { clockT = Math.min(Math.max(t, 0), DURATION); draw(); },
  setCamera(name) { if (CAMS[name]) { camName = name; draw(); } },
  setBloom(on) { bloomOn = !!on; draw(); },
};
