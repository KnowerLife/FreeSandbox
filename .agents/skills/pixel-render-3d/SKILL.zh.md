# 3D 场景渲染成像素画

GameSkill 原创（MIT），内含 [three.js](https://threejs.org) r181（MIT）。模块：美术管线 · 进阶。

把 3D 按全分辨率渲染然后叫它像素画，结果是边缘发软、颜色几百种、像素大小不一。真正好看的做法——低多边形模型在很小的分辨率下绘制，一种描边色，固定调色板，按整数倍放大——是三个渲染 pass。这个 skill 提供这三个 pass 和一个检查器。

![Windmill Hill（风车山）：160x120、Sweetie 16 调色板、描边，放大 4 倍](shots/windmill-hill.png)

## 用法
```html
<script type="importmap">{ "imports": { "three": "./vendor/three/three.module.min.js" } }</script>
<script type="module">
  import * as THREE from 'three';
  import { PixelRenderer } from './pixel-render.js';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(1); renderer.setSize(640, 480, false);          // 美术尺寸的整数倍
  const pixel = new PixelRenderer(renderer, { width: 160, height: 120,
    palette: ['#1a1c2c', '#5d275d', /* ... 最多 32 色 */], outline: '#1a1c2c', outlineDepth: 0.02, dither: 0 });
  function frame() { pixel.render(scene, camera); requestAnimationFrame(frame); }
</script>
```
- `width`/`height`：美术分辨率。画布应是它的整数倍，否则会加黑边居中。
- `palette`：十六进制颜色按 sRGB 原值使用（不做颜色管理），最多 32 色；`null` 不锁色。
- `outline`：画在深度突变处靠近相机的一侧；`outlineDepth` 是相对深度差（0.02 = 2%）。`null` 关闭。
- `dither: 1` 在匹配调色板前加 4x4 Bayer 抖动（适合渐变、平滑着色的模型）。
- 用平直着色的低多边形模型、少量强光源；材质颜色尽量接近调色板里的颜色。
- 如果缩放的是 canvas 元素本身，CSS 加 `canvas { image-rendering: pixelated; }`。

## 检查
```bash
node tools/pixel_check.mjs path/to/index.html --art 160x120 --palette page --outline 1a1c2c [--root 目录] [--shot out.png]
```
`--palette page` 读取 `window.__pixel.palette`（也可以直接传 `HEX,HEX,...`）；`--wait` 是首帧画完后为真的 JS 表达式（默认 `window.__pixel.ready`）。逐项输出 PASS/FAIL 和修法；退出码 0、1 或 2。示例的 `?direct=1` 用普通方式渲染同一个场景：检查器会判它失败（914 个混色块），这正是要说明的。

## 规则
- 低分辨率目标永远不要用线性过滤缩放；保持 `antialias: false`、像素比 1。
- 边缘闪烁时，相机固定不动或按整美术像素移动；改为旋转模型。
- 界面文字放在上层，用美术分辨率画或用清晰的 HTML，不要经过调色板 pass。

## 自检
- 对一帧定格画面（`?t=` 或你自己的暂停）`pixel_check.mjs` 全部通过
- 画布是美术尺寸的整数倍
- 屏幕上每个颜色都来自约定的调色板

## 文件
- `pixel-render.js` 渲染器（约 250 行）；`vendor/three/` three.js r181 的 `three.module.min.js` + `three.core.min.js`，未改动，附 LICENSE
- `demo/index.html` 风车山，我们自己的场景（`?t=`、`?palette=off`、`?outline=off`、`?dither=1`、`?direct=1`）
- `tools/pixel_check.mjs` 检查器（通过 Node 22 自带 WebSocket 走 DevTools 协议，无需安装包）
- `test/run_tests.mjs` 无界面 Chrome 里的 12 项检查
