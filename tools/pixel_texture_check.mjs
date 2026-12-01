#!/usr/bin/env node
// Regression check for the pixel-art look: world atlas texels must stay 16x16,
// nearest-filtered and unshaded, and every hotbar/inventory swatch must use the
// same generated pixels instead of a flat colour or CSS gradient.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const URL_TARGET = process.argv[2] || 'http://localhost:4173/index.html?autostart=1&seed=1337';
const CHROME = process.env.CHROME || '/Applications/Yandex.app/Contents/MacOS/Yandex';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (ok, name, detail = '') => {
  results.push({ ok: !!ok, name, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`);
};

const profile = mkdtempSync(path.join(tmpdir(), 'cc-pixel-texture-'));
let chrome;
const cleanup = () => {
  try { chrome?.kill('SIGKILL'); } catch {}
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
};
chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--window-size=1200,760',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });

let port;
for (let i = 0; i < 120 && !port; i++) {
  const f = path.join(profile, 'DevToolsActivePort');
  if (existsSync(f)) port = readFileSync(f, 'utf8').split('\n')[0]; else await sleep(100);
}
if (!port) { console.log('ERROR Chrome did not start'); cleanup(); process.exit(2); }

const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let nextId = 1;
const waiting = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) {
    const { res, rej } = waiting.get(d.id);
    waiting.delete(d.id);
    d.error ? rej(new Error(d.error.message)) : res(d.result);
  }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = nextId++;
  waiting.set(id, { res, rej: (e) => rej(new Error(`${method}: ${e.message}`)) });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  for (let i = 0; ; i++) {
    try {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    } catch (e) {
      if (i >= 8 || !/navigated or closed|Execution context was destroyed/.test(e.message)) throw e;
      await sleep(150);
    }
  }
};
const waitFor = async (expr, tries = 150) => {
  for (let i = 0; i < tries; i++) {
    try { if (await evaluate(expr)) return true; } catch {}
    await sleep(100);
  }
  return false;
};

let exitCode = 0;
try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: URL_TARGET });
  await waitFor('!!navigator.serviceWorker?.controller');
  await sleep(500); // controllerchange triggers one controlled reload
  check(await waitFor("document.readyState === 'complete' && !!window.__game?.running"), 'game booted for texture inspection');

  const atlas = await evaluate(`(async () => {
    const g = window.__game;
    const blocks = g?.blocks || [];
    const readPixels = (source) => {
      const c = document.createElement('canvas');
      c.width = 16; c.height = 16;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(source, 0, 0, 16, 16);
      return Array.from(ctx.getImageData(0, 0, 16, 16).data);
    };
    const decode = (url) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(readPixels(img));
      img.onerror = () => reject(new Error('swatch decode failed'));
      img.src = url;
    });
    const urlMod = new URL('./src/render/textures.js?v=148a', location.href).href;
    const tex = await import(urlMod);
    const bad = [];
    let compared = 0;
    for (const def of blocks) {
      const full = g.fullMaterials?.get(def.id);
      const fast = g.fastMaterials?.get(def.id);
      const icon = await decode(tex.blockSwatchUrl(def.id, blocks));
      const colors = new Set();
      for (let i = 0; i < icon.length; i += 4) colors.add(icon.slice(i, i + 4).join(','));
      // The restored v145 hash only reaches the low half of every palette, so
      // water legitimately has base+dark texels; its translucency comes from
      // the material, not from extra texture colours.
      const minColors = def.id === 'water' ? 2 : 3;
      if (colors.size < minColors) bad.push(def.id + ':flat-icon');
      for (const [name, mat] of [['full', full], ['fast', fast]]) {
        const map = mat?.map;
        if (!map) { bad.push(def.id + ':' + name + ':no-map'); continue; }
        if (map.magFilter !== 1003 || map.minFilter !== 1003 || map.generateMipmaps !== false) bad.push(def.id + ':' + name + ':linear');
        const image = map.image;
        if (!image || image.width !== 16 || image.height !== 48) { bad.push(def.id + ':' + name + ':atlas-size'); continue; }
        const c = document.createElement('canvas');
        c.width = 16; c.height = 16;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(image, 0, 16, 16, 16, 0, 0, 16, 16);
        const atlasTop = Array.from(ctx.getImageData(0, 0, 16, 16).data);
        if (atlasTop.join(',') !== icon.join(',')) bad.push(def.id + ':' + name + ':top-mismatch');
      }
      compared++;
    }
    return { compared, bad: bad.slice(0, 20), badCount: bad.length };
  })()`);
  check(atlas.compared >= 28 && atlas.badCount === 0,
    'world atlas matches generated 16x16 pixel icons with nearest filtering',
    `${atlas.compared} blocks; ${atlas.badCount} issues${atlas.bad.length ? ` (${atlas.bad.join(', ')})` : ''}`);

  // Every block must own a distinct pixel face. Without this check a new
  // underground/prop block could silently fall back to the generic grey tile.
  const unique = await evaluate(`(() => {
    const g = window.__game;
    const seen = new Map();
    const duplicates = [];
    for (const def of g.blocks || []) {
      const mat = g.fullMaterials?.get(def.id);
      const image = mat?.map?.image;
      if (!image || image.width !== 16 || image.height !== 48) { duplicates.push(def.id + ':no-atlas'); continue; }
      const c = document.createElement('canvas');
      c.width = 16; c.height = 16;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 16, 16, 16, 0, 0, 16, 16);
      const sig = Array.from(ctx.getImageData(0, 0, 16, 16).data).join(',');
      if (seen.has(sig)) duplicates.push(seen.get(sig) + '==' + def.id);
      else seen.set(sig, def.id);
    }
    return { total: (g.blocks || []).length, unique: seen.size, duplicates };
  })()`);
  check(unique.total >= 28 && unique.unique === unique.total && unique.duplicates.length === 0,
    'every block has a distinct generated face pattern',
    `${unique.unique}/${unique.total} unique${unique.duplicates.length ? ` (${unique.duplicates.join(', ')})` : ''}`);

  // Glass is one blended pass with per-texel alpha: an opaque frame/glints and
  // a translucent pane. Material opacity must stay 1 so alpha is not doubled.
  const glass = await evaluate(`(() => {
    const g = window.__game;
    const mat = g.fullMaterials?.get('glass');
    const fast = g.fastMaterials?.get('glass');
    const image = mat?.map?.image;
    if (!image) return { error: 'no glass atlas' };
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const ctx = c.getContext('2d');
    ctx.drawImage(image, 0, 16, 16, 16, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    const alphaAt = (x, y) => data[(y * 16 + x) * 4 + 3];
    const border = new Set();
    for (let i = 0; i < 16; i++) {
      border.add(i + ',0'); border.add(i + ',15');
      border.add('0,' + i); border.add('15,' + i);
    }
    let borderOpaque = 0, paneAlpha = 0, paneCount = 0;
    for (const k of border) {
      const [x, y] = k.split(',').map(Number);
      if (alphaAt(x, y) === 255) borderOpaque++;
    }
    for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) {
      if (![[3,3],[4,4],[11,5],[5,11]].some(([gx,gy]) => gx === x && gy === y)) {
        paneAlpha += alphaAt(x, y); paneCount++;
      }
    }
    const props = [mat, fast].map((m) => ({
      transparent: m?.transparent === true,
      opacity: m?.opacity,
      alphaTest: m?.alphaTest ?? 0,
      depthWrite: m?.depthWrite,
    }));
    return {
      borderOpaque,
      glintsOpaque: [[3,3],[4,4],[11,5],[5,11]].every(([x,y]) => alphaAt(x,y) === 255),
      paneAlpha: +(paneAlpha / Math.max(1, paneCount)).toFixed(1),
      props,
      renderOrder: typeof g.renderOrderFor === 'function' ? g.renderOrderFor('glass') : null,
      definition: g.blockById?.glass || null,
    };
  })()`);
  check(glass.borderOpaque === 60 && glass.glintsOpaque === true && glass.paneAlpha > 0 && glass.paneAlpha < 200,
    'glass pane has translucent pixels with an opaque frame and glints',
    `border=${glass.borderOpaque}/60, glints=${glass.glintsOpaque}, paneAlpha=${glass.paneAlpha}`);
  check(glass.props?.length === 2 && glass.props.every((p) => p.transparent && p.opacity === 1 && p.alphaTest === 0 && p.depthWrite === false)
      && glass.renderOrder === 3 && glass.definition?.blend === true && glass.definition?.cutout === undefined,
    'glass stays a single blended pass with no alphaTest or doubled opacity',
    JSON.stringify({ props: glass.props, renderOrder: glass.renderOrder, blend: glass.definition?.blend, cutout: glass.definition?.cutout }));

  // Greedy quads carry UVs in block units. A quad spanning two blocks must
  // repeat the side texture twice; a vertex-side fract() collapses it to one
  // texel row, which is exactly how the pixel look was lost.
  const tiling = await evaluate(`(async () => {
    const THREE = await import('three');
    const g = window.__game;
    const r = g.renderer;
    const prevTarget = r.getRenderTarget();
    const prevClear = new THREE.Color(); r.getClearColor(prevClear);
    const prevAlpha = r.getClearAlpha();
    const rt = new THREE.WebGLRenderTarget(32, 32, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      depthBuffer: false, stencilBuffer: false,
    });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 10);
    camera.position.z = 1;
    const geo = new THREE.PlaneGeometry(1, 1);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 2);
    uv.needsUpdate = true;
    scene.add(new THREE.Mesh(geo, g.fastMaterials.get('grass')));
    r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(scene, camera);
    const buf = new Uint8Array(32 * 32 * 4);
    r.readRenderTargetPixels(rt, 0, 0, 32, 32, buf);
    const at = (y) => { const o = ((31 - y) * 32 + 16) * 4; return [buf[o], buf[o + 1], buf[o + 2]]; };
    const samples = [3, 8, 20, 28].map(at);
    const unique = new Set(samples.map((c) => c.join(','))).size;
    r.setRenderTarget(prevTarget); r.setClearColor(prevClear, prevAlpha);
    rt.dispose(); geo.dispose();
    return { samples, unique };
  })()`);
  check(tiling.unique >= 2 && tiling.samples[0][1] > tiling.samples[0][0] && tiling.samples[3][0] > tiling.samples[3][1],
    'atlas row repeats per block inside a greedy quad',
    `samples ${tiling.samples.map((c) => c.join('/')).join(' ')}`);

  const ui = await evaluate(`(() => {
    const swatches = [...document.querySelectorAll('.block-swatch')];
    window.__inventoryModal?.open?.();
    window.__inventoryModal?.setTab?.('crafting');
    const all = [...document.querySelectorAll('.block-swatch')];
    const withPixel = all.filter((e) => /data:image\\/png/i.test(getComputedStyle(e).backgroundImage));
    const gradients = all.filter((e) => /gradient/i.test(getComputedStyle(e).backgroundImage));
    const notPixelated = all.filter((e) => !/pixelated|crisp-edges/.test(getComputedStyle(e).imageRendering));
    window.__inventoryModal?.setTab?.('inventory');
    window.__inventoryModal?.close?.();
    return { hotbar: swatches.length, total: all.length, withPixel: withPixel.length, gradients: gradients.length, notPixelated: notPixelated.length };
  })()`);
  check(ui.hotbar > 0 && ui.withPixel === ui.total && ui.gradients === 0 && ui.notPixelated === 0,
    'hotbar and inventory swatches use pixel icons, not flat colours/gradients',
    `${ui.withPixel}/${ui.total} pixel swatches (${ui.hotbar} in hotbar), ${ui.gradients} gradients`);
} catch (e) {
  exitCode = 2;
  console.log(`ERROR ${e.stack || e.message || e}`);
} finally {
  if (results.some((r) => !r.ok)) exitCode = 1;
  ws.close();
  cleanup();
}
process.exit(exitCode);
