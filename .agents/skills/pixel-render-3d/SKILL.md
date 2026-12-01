---
name: pixel-render-3d
description: Render a three.js 3D scene as true pixel art for a browser game - a drop-in pixel-render.js (three.js, MIT, bundled) draws the scene into a small target (for example 160x120), adds a depth-edge outline, locks every pixel to a palette of up to 32 colours (optional Bayer dither) and upscales by a whole number with nearest filtering; plus tools/pixel_check.mjs, which loads the page in headless Chrome and proves the canvas is real pixel art (whole-number scale, every block one colour, palette only, outline present). Use for 3D-rendered pixel-art games, turning low-poly scenes into a retro look, or checking that a "pixel" WebGL game is not secretly smooth. Node 22+ and Chrome for the checker; no npm packages.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **pixel-render-3d 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/pixel-render-3d/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **pixel-render-3d 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Pixel render 3D

中文说明见 `SKILL.zh.md`. Module: **Art pipeline** · Tier: **Advanced** · GameSkill original (MIT), bundling
[three.js](https://threejs.org) r181 (MIT).

Rendering 3D at full resolution and calling it pixel art gives soft edges, hundreds of colours and pixels of
different sizes. The look that works - low-poly models drawn at a tiny resolution, one outline colour, a fixed
palette, scaled up by a whole number - is three render passes. This skill gives you those passes and a check.

![Windmill Hill: 160x120, Sweetie 16, outline, shown 4x](shots/windmill-hill.png)

## Use it
```html
<script type="importmap">{ "imports": { "three": "./vendor/three/three.module.min.js" } }</script>
<script type="module">
  import * as THREE from 'three';
  import { PixelRenderer } from './pixel-render.js';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(1); renderer.setSize(640, 480, false);          // a whole multiple of the art size
  const pixel = new PixelRenderer(renderer, { width: 160, height: 120,
    palette: ['#1a1c2c', '#5d275d', /* ... up to 32 */], outline: '#1a1c2c', outlineDepth: 0.02, dither: 0 });
  function frame() { pixel.render(scene, camera); requestAnimationFrame(frame); }
</script>
```
- `width`/`height`: the art resolution. The canvas should be a whole multiple; otherwise it is letterboxed.
- `palette`: hex colours used as exact sRGB values (no colour management), max 32; `null` keeps raw colours.
- `outline`: drawn on the near side of depth edges; `outlineDepth` is the relative depth jump (0.02 = 2%). `null` disables.
- `dither: 1` adds a 4x4 Bayer offset before palette matching (gradients, smooth-shaded models).
- Use flat-shaded, low-poly models and few strong lights; colour the materials close to palette entries.
- CSS: `canvas { image-rendering: pixelated; }` if you scale the canvas element itself.

## Check it
```bash
node tools/pixel_check.mjs path/to/index.html --art 160x120 --palette page --outline 1a1c2c [--root DIR] [--shot out.png]
```
`--palette page` reads `window.__pixel.palette` (or pass `HEX,HEX,...`); `--wait` is a JS expression that is true
once the first frame is drawn (default `window.__pixel.ready`). Prints PASS/FAIL with a fix; exit 0, 1 or 2.
The demo's `?direct=1` renders the same scene the usual way: the checker fails it (914 mixed blocks), which is
the point.

## Rules
- Never resize the low-res target with linear filtering, and keep `antialias: false` and pixel ratio 1.
- Keep the camera fixed or move it in whole art pixels if you see edges shimmer; rotate models instead.
- UI text goes on top at the art resolution or as crisp HTML, not through the palette pass.

## Self-check
- `pixel_check.mjs` passes all checks for a frozen frame (`?t=` or your own pause)
- the canvas is a whole multiple of the art size
- every colour on screen is from the agreed palette

## Files
- `pixel-render.js` the renderer (~250 lines); `vendor/three/` three.js r181 `three.module.min.js` + `three.core.min.js`, unchanged, with its LICENSE
- `demo/index.html` Windmill Hill, our own scene (`?t=`, `?palette=off`, `?outline=off`, `?dither=1`, `?direct=1`)
- `tools/pixel_check.mjs` the checker (DevTools protocol over Node 22's WebSocket, no packages)
- `test/run_tests.mjs` 12 checks in headless Chrome
