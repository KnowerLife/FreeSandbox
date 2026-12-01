import * as THREE from 'three';
import { BLOCKS, BLOCK_BY_ID, RECIPES } from '../core/constants.js?v=148a';
import { generateWorld } from '../world/generate.js?v=148a';
import { makeBlockGeometry } from '../render/blockGeometry.js?v=148a';
import { blockSwatchUrl, createMaterials } from '../render/textures.js?v=148a';
import { EQUIP_SLOTS, ENCHANTMENTS, TIERS, TIER_BY_ID, itemId } from '../features/equipment/items.js?v=148a';
import { totalStats, repairCost, enchantCost } from '../features/equipment/rules.js?v=148a';
import { t, msg, formatMessage, contentName, onLocaleChange, getLocale, formatNumber, formatTime } from '../i18n/index.js?v=148a';
import * as S from './dom-shared.js?v=148a';

const { escapeHtml, fmtNum, formatSeed, isDescriptor, resolveMessageVars, localizeReason, messageText, UI_DENSITIES, SURVIVAL_DEFAULT_MAX, HUD_KEYS, SORT_LABEL_KEYS, SORT_MODES, inventoryRefreshListeners } = S;


function disposePreview() {
  if (!S.preview.state) return;
  cancelAnimationFrame(S.preview.state.raf);
  if (S.preview.state.resizeRaf) cancelAnimationFrame(S.preview.state.resizeRaf);
  S.preview.state.ro?.disconnect();
  S.preview.state.renderer?.dispose?.();
  S.preview.state.scene?.traverse?.((obj) => {
    if (obj.isMesh) {
      obj.geometry?.dispose?.();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
      else obj.material?.dispose?.();
    }
  });
  S.preview.state = null;
}

function updatePreviewText(seed) {
  const note = document.getElementById('seedNote');
  const seedBtn = document.getElementById('seedBtn');
  const seedInput = document.getElementById('seedInput');
  if (note) note.textContent = t('home.seedNote', { seed: formatSeed(seed) });
  if (seedBtn) seedBtn.textContent = t('home.newSeedValue', { seed: formatSeed(seed) });
  if (seedInput && document.activeElement !== seedInput) seedInput.value = String(seed);
}
export function renderPreview(seed) {
  const canvas = document.getElementById('previewCanvas');
  S.previewMeta.lastSeed = seed;
  updatePreviewText(seed);
  if (!canvas) return;

  disposePreview();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xcfe9ff, 18, 42);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(12, 11, 12);
  camera.lookAt(0, 2.5, 0);

  scene.add(new THREE.HemisphereLight(0xdff3ff, 0x6b7280, 1.2));
  const sun = new THREE.DirectionalLight(0xfff4d6, 1.3);
  sun.position.set(10, 14, 6);
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(10, 48),
    new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);

  const world = generateWorld(seed, 14, 12);
  const materials = createMaterials();
  const geo = makeBlockGeometry({ studs: false });
  const byType = new Map();
  for (const [k, type] of world.blocks) {
    const [x, y, z] = k.split(',').map(Number);
    if (!byType.has(type)) byType.set(type, []);
    byType.get(type).push([x - 7, y, z - 7]);
  }

  const dummy = new THREE.Object3D();
  for (const [type, entries] of byType) {
    const mat = materials.get(type);
    if (!mat) continue;
    const mesh = new THREE.InstancedMesh(geo, Array.isArray(mat) ? mat[0] : mat, entries.length);
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    entries.forEach(([x, y, z], i) => {
      dummy.position.set(x + 0.5, y + 0.5, z + 0.5);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
  }

  const state = { renderer, scene, camera, raf: 0, ro: null, resizeRaf: 0 };
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  const doResize = () => {
    state.resizeRaf = 0;
    if (S.preview.state !== state) return;
    const w = Math.max(1, Math.floor(canvas.clientWidth));
    const h = Math.max(1, Math.floor(canvas.clientHeight));
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (reduceMotion) renderer.render(scene, camera);
  };
  const ro = new ResizeObserver(() => {
    if (state.resizeRaf) cancelAnimationFrame(state.resizeRaf);
    state.resizeRaf = requestAnimationFrame(doResize);
  });
  ro.observe(canvas);
  state.ro = ro;

  let spin = 0;
  const animate = () => {
    spin += 0.005;
    camera.position.x = Math.cos(spin) * 14;
    camera.position.z = Math.sin(spin) * 14;
    camera.position.y = 10.5 + Math.sin(spin * 0.7) * 0.5;
    camera.lookAt(0, 2.8, 0);
    renderer.render(scene, camera);
    if (S.preview.state === state) state.raf = requestAnimationFrame(animate);
  };

  S.preview.state = state;
  doResize();
  if (!reduceMotion) state.raf = requestAnimationFrame(animate);
}


