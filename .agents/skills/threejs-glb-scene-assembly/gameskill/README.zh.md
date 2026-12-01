## 这个 skill 做什么

GameSkill 原创（MIT）。在 three.js 里异步加载 glb（包括 Draco 压缩过的），并围绕它搭一个能玩的小场景：海上开一条小船。包括带进度条和错误提示的 GLTFLoader + DRACOLoader、模型尺寸和朝向统一、正弦叠加的水面着色器（菲涅尔、高光、浪尖白沫、礁石浪花圈、船头浪）加上一致的 CPU 浮力（四个探测点算起伏、俯仰、横摇）、油门和舵、圆形碰撞、太阳光加半球光和阴影、对象池船尾浪花，以及用 WebAudio 实时合成的环境声、音乐和音效（不需要音频文件）。

## 什么时候用

- 想在 three.js 里加载 glb / gltf 模型
- 遇到 `DRACOLoader`、解码器 404、模型看不见、颜色发灰发黑这类问题
- 想搭第一个网页 3D 游戏场景：海上开船、水面着色器、浮力、简单碰撞、粒子、浏览器里合成的声音

## 怎么装

下载本页的 ZIP，把 `threejs-glb-scene-assembly/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。three.js r186 和 Draco 解码器已经在 `vendor/` 里，可以离线运行。

## 最小示例

示例叫 Buoy Run（海上追浮标）：W/S 油门、A/D 转舵，开小船依次穿过随浪起伏的浮标，绕开小岛和礁石。`node test/serve.mjs` 启动后打开 `http://localhost:8766/`。接线代码在 `src/main.js`（8 个编号小节），不依赖引擎的逻辑在 `src/logic.js`。换自己的模型：地址后面加 `?model=./assets/your.glb`（Y 朝上、船头朝 +Z）。船是我们用 TripoSR 现生成的真实 AI 模型（原始 277,732 面、14.19 MB），用 `multiview-to-web-3d-asset` 压到 2,908 面、239 KB。

## 我们怎么测的

`npm test` 跑 18 个 Node 测试：波浪高度有界、随时间连续变化、法线朝上；浮标落到水面并跟着浪走；船在静水中按吃水停稳且水平，有浪时起伏、俯仰、横摇且 20 fps 不发散，浪面上船头抬起；油门限速、阻力停船、没速度舵无效；自动驾驶转向正确；圆形碰撞把船推出去、满速也不穿透；粒子池复用；音乐只用五声音阶、排程窗口不漏不重。`npm run test:browser` 在无头 Chrome（SwiftShader WebGL）里做 11 项检查：异步解码 Draco glb（2,908 个三角形）、渲染循环在跑、画面里有海水和船身的颜色、按键后 AudioContext 变成 running、页面里实测浮力（起伏 0.59 米、俯仰 0.33 弧度、横摇 0.12 弧度）、自动驾驶能拾取浮标、满油门撞礁石会被挡住、没有控制台错误和失败请求、glb 缺失时画面上显示错误而不是抛异常。结果在 `gameskill/test-report.json`。

## 致谢

流程灵感来自 X 上 @gkxspace 分享的工作流。代码和文字是我们自己写的。船模型由 TripoSR（MIT，© 2024 Tripo AI & Stability AI）生成。three.js（MIT）和 Draco 解码器（Apache-2.0）连同各自的协议一起附带，详见 `CREDITS.md`。

## 搭配

- `multiview-to-web-3d-asset`（进阶）：先把 glb 压到预算内（示例里的船就是它的输出）
- `threejs-game-skills`：场景跑通后，用它的 Vite + TypeScript 脚手架做完整游戏
- `game-feel`：给撞礁石、过浮标加震屏和停顿
