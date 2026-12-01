# Three.js 加载 glb 并装配场景

模块：**引擎基础** · 层级：**入门** · gameskill.dev 原创（MIT）。英文版见 `SKILL.md`。

## 什么时候用
- 想在 three.js 里加载 glb / gltf 模型（包括 Draco 压缩过的）；
- 遇到 `DRACOLoader`、解码器 404、模型看不见这类问题；
- 想搭第一个网页 3D 游戏场景：海上开船、水面着色器、浮力和漂浮物、简单碰撞、粒子、浏览器里合成的声音。

## 示例：Buoy Run（海上追浮标）
开一条小船在开阔海面上航行，依次穿过随浪起伏的浮标，绕开小岛和礁石。W/S 油门，A/D 转舵。
船是真实的 AI 生成模型（TripoSR 原始 277,732 面），经 `multiview-to-web-3d-asset` 压到 2,908 面、239 KB。
接线代码在 `src/main.js`（8 个编号小节），不依赖引擎的逻辑在 `src/logic.js`，由 Node 测试覆盖。
效果见 `shots/scene.gif`。

## 运行
```bash
node test/serve.mjs            # 或者 python3 -m http.server 8766
# 打开 http://localhost:8766/   （glb 和 wasm 必须走 http://，直接双击 file:// 打不开）
```
three.js r186 和 Draco 解码器已经放在 `vendor/` 里，可以离线运行。想用 CDN，把 `index.html`
导入映射里的两项换成 jsdelivr 的 `three@0.186.1` 地址，解码器路径换成 `.../examples/jsm/libs/draco/gltf/`。

## 步骤
1. **加载器**（第 2 节）：一个 `LoadingManager` 管进度；`DRACOLoader().setDecoderPath(...)` 指向放着
   `draco_decoder.wasm` 和 `draco_wasm_wrapper.js` 的目录；再 `gltfLoader.setDRACOLoader(draco)`。
   用 `await Promise.all([loader.loadAsync(url), ...])` 异步加载，加载完才开始玩法；出错显示在画面上。
2. **统一模型**（`prepareModel`）：用 `Box3` 量尺寸，按船长缩放（船头朝 +Z），浮心放在龙骨上方一点，
   打开投影，外面套一个旋转顺序为 `YXZ` 的父节点（先航向、再俯仰、再横摇）。物理只动父节点，不动网格。
   不要相信文件自带的尺寸。
3. **碰撞体**（第 5 节）：小岛和礁石都用水平面上的圆 `{x, z, r}`，`resolveCircle` 把船推出去
   （第一次接触时反推一下并播撞击声）。圆形适合船：没有棱角会卡住，满速也不会穿过去（有测试）。
4. **水面**（第 4 节）：200 米的平面加 `ShaderMaterial`，按整格跟着相机移动（无边海面，顶点不会游动）。
   顶点着色器和 `logic.waveHeight` 用同一张波浪表。片元里有深浅色、菲涅尔、太阳高光、浪尖白沫、
   每个碰撞体周围的浪花圈（和碰撞圆共用一张表）以及船头浪。改波浪只改 `WAVES` 一处。
5. **浮力**（`buoyancyStep`）：在船头、船尾、左舷、右舷四个探测点取波高，船身弹簧拉向平均水线减吃水，
   船头船尾、左右舷的高度差转成俯仰和横摇弹簧。每帧 4 次采样，20 fps 也稳定。浮标用单点的 `floatStep`。
6. **操船**（`boatStep`）：油门加二次方和线性阻力；有速度舵才有效；转弯时稍微侧倾。`steerTo` 是浏览器测试用的自动驾驶。
7. **灯光**：半球光，加一盏阴影框跟着船走的平行光当太阳，再加一盏从相机方向打的补光（AI 烘焙的颜色偏暗）。
   sRGB 输出加 ACES 色调映射，自定义着色器最后加 `#include <colorspace_fragment>`。
8. **粒子**（第 6 节）：一个 `Points` 加固定大小的粒子池，用于船尾浪花（速度越快越多）和拾取爆发；
   死掉的粒子移到画面外，每帧只更新一次，循环里不分配内存。
9. **声音**（第 7 节）：第一次按键或点击时才创建 `AudioContext`（浏览器自动播放限制）。
   白噪声 → 低通 → LFO 调音量做海浪声；25 ms 的预排程（`stepsInWindow`）播放五声音阶拨弦；拾取和撞击各一个短音效。全部合成，不需要音频文件。
10. **主循环**：`dt` 限制在 50 ms 以内，切回后台标签页时物体不会瞬移；追尾相机从船尾斜后方平滑跟随。
11. 跑 `npm test`（逻辑）和 `npm run test:browser`（无头 Chrome）。往 `logic.js` 加机制时同时加测试。

## 换成自己的模型
网址加 `?model=./assets/your.glb`，或改 `MODEL_URL`。模型要 Y 朝上、船头朝 +Z：先用 `multiview-to-web-3d-asset`
处理（`--rotate` 扶正歪的 AI 模型，预设控制预算）。船身不是约 2.6 × 1.3 米时，把 `HULL.probes` 挪到船头、船尾和两舷。

## 测试（2026-10-28）
- `npm test`：18 个 Node 测试，覆盖波浪、浮力（静水中按吃水停稳且水平；有浪时起伏、俯仰、横摇，20 fps 不发散；
  浪面上船头抬起）、油门、阻力、舵效、自动驾驶、圆形碰撞（不穿透）、粒子、音乐排程。
- `npm run test:browser`（Chrome 156 无头，SwiftShader WebGL）：11 项检查，包括 Draco glb 异步加载（2,908 面）、
  渲染循环在跑、画面里有海水和船身的颜色、真实按键后 AudioContext 是 `running`、页面里实测浮力
  （我们这次 1.8 秒内起伏 0.59 米、俯仰 0.33 弧度、横摇 0.12 弧度）、自动驾驶拾取浮标（得分 ≥ 2）、
  满油门撞礁石会被挡住、**没有控制台错误、页面错误和失败的请求**，以及模型缺失时画面显示错误而不是抛异常。

## 常见坑
- `draco_decoder.wasm` 404：解码器路径错，或者用了 `file://`。
- 模型看不见：多半是尺寸问题（AI 模型可能是 1 单位也可能是 100 单位），或相机在模型里面。`prepareModel` 两个都处理了。
- 自定义着色器发黑或发灰：少了 `colorspace_fragment`，或者色调映射叠了两次。
- 阴影糊或没有：平行光阴影相机的框太大，框住游玩区域就行。
- 没有声音：AudioContext 在用户操作前创建，一直是 `suspended`。要在 `pointerdown` / `keydown` 里创建或 resume。
- 水面和浮力对不上：CPU 和 GPU 的波浪代码不一致。保持一张波浪表，并写测试。
- 船抖或翻：探测点弹簧对帧时间来说太硬，或者探测点在船身外面。`tilt` 30 左右、阻尼 7 左右，并限制 `dt`；测试按 20 fps 跑。
- 船横着走：模型船头不在 +Z。改文件（`--rotate`），不要改物理。
- 海面到头了：水面平面按整格跟着相机移动。

## 自检清单
见 `CHECKLIST.md`。

## 搭配建议
- `multiview-to-web-3d-asset`（进阶）：先把 glb 压到预算内，这里的船就是它从 TripoSR 原始模型优化出来的。
- 打击感 / 手感 skill：给拾取加震屏和顿帧。
- 音频设计 skill：之后把合成的占位音换成正式音效。
- 性能优化 skill：场景变大后用 LOD 文件并控制 draw call。

## 致谢
灵感来自 @gkxspace 在 X 上分享的流程（https://x.com/gkxspace/status/2114923036516471083）。
代码和文字是我们自己写的。船：我们自己用 TripoSR（MIT）生成、再用 `multiview-to-web-3d-asset` 优化的模型（gameskill.dev，MIT）。
three.js（MIT）和 Draco 解码器（Apache-2.0）连同各自的协议一起放在 vendor 里。详见 `CREDITS.md`。
