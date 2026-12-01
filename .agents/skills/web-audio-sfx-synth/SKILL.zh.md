---
name: web-audio-sfx-synth
description: 用 Web Audio API 在浏览器里用代码生成游戏音效，不需要任何音频文件：12 个现成配方（射击、激光、爆炸、受击、跳跃、拾取、金币、强化、界面点击/确认、脚步、雷声），由振荡器、噪声缓冲、滤波器和包络组成；带压缩器和静音的总线；在第一次用户操作时解锁（自动播放策略）；随机音高和音量变化；立体声声像和距离衰减；限制同时发声数量，避免一帧 20 发子弹叠成噪音。用户想给网页 / HTML5 游戏加声音但没有音频素材、问为什么点一下之前没声音、想要 jsfxr 那样的程序化音效，或遇到破音、叠加刺耳、声音太重复时使用。
---
# Web Audio 程序化音效

English: `SKILL.md`。模块：**音频** · 层级：**入门** · gameskill.dev 原创（MIT）。

`src/sfx.js` 是一个没有依赖的文件：配方（数据）+ 数学（Node 测试覆盖）+ 一个排程 Web Audio 节点的小播放器。`index.html` 是一个音效面板：离线渲染每个配方、画出波形、点击播放。截图见 `shots/soundboard.png`。

## 运行
```bash
node test/serve.mjs              # 打开 http://localhost:8770/ ，点任意卡片
npm test                         # 12 个 Node 测试：配方、包络、随机变化、声像、距离、限流
npm ci && npm run test:browser   # 无头 Chrome 20 项检查（离线渲染全部 12 个音效）
```

## 在游戏里用
```js
import { createSfx } from './sfx.js';
const sfx = createSfx();
addEventListener('pointerdown', () => sfx.unlock());   // 自动播放策略
addEventListener('keydown', () => sfx.unlock());
sfx.play('shoot');                                                         // 居中
sfx.play('explosion', { x: enemy.x, listenerX: camera.x, halfWidth: 480 }); // 按位置左右声像
sfx.play('footstep', { distance: 12, ref: 2, max: 30 });                   // 越远越小
```

## Agent 步骤
1. **在用户操作里解锁**：浏览器创建的 `AudioContext` 默认是 `suspended`。要在 `pointerdown` / `keydown` 处理函数里创建或 `resume()`；解锁之前 `play()` 返回 `{ ok: false, reason: 'locked' }`。
2. **一条总线**：每个声音 → 自己的音量 → `StereoPanner` → 总音量 → 压缩器 → 扬声器。静音只改总音量，不用重新创建任何东西。
3. **配方就是数据**：一层包括 `src`（sine/square/sawtooth/triangle/noise）、`freq` 频率滑动或 `notes`（以 `base` 为基准的半音，每 `step` 秒一个）、`dur`、`attack`、`gain`，可选 `filter` 滤波滑动和 `vibrato` 颤音。用振荡器做“主体”，再叠一层很短的噪声做“起音”，声音会更有分量。新配方先跑 `validateRecipe`：它会拦下超范围的参数，以及各层音量加起来超过 1.4 的情况。
4. **包络**：线性起音到该层音量，再指数衰减到 0.0001。不要指数衰减到 0（会报错），也不要一开始就是满音量（会有爆音）。
5. **随机变化**：`vary()` 每次播放把音高随机移动 ±60 音分、音量 ±1.5 dB，带种子可复现。
6. **限流**：`VoiceLimiter` 对每种声音限制同时数量和最短间隔（`LIMITS`），全局最多 24 个；满了就用 10 毫秒淡出停掉最早的那个。
7. **空间感**：2D 用 `panFor(x, listenerX, halfWidth)`，距离衰减用 `distanceGain(d, ref, max)`。
8. **每个声音都离线检查**：用 `OfflineAudioContext` 渲染，确认峰值大于 0.05（听得见）、小于 0.99（不破音）、没有 NaN、最后 10 毫秒是静音（结尾没有咔哒声）。浏览器测试对 12 个音效全部做了这项检查。

## 测试（2026-10-28）
- `npm test`：12 个 Node 测试（配方合法、校验器能抓 6 类错误、包络形状、半音和分贝换算、随机变化范围和种子、声像、距离、限流的间隔/抢占/过期/全局上限、雷声只能同时一个、音效时长）。
- `npm run test:browser`：20 项检查：12 个配方离线渲染并测量、用户操作前不发声、点击能播放、连点 10 次脚步会被限流、左右声像、静音、没有控制台错误。

## 常见坑
- 页面加载时就创建 context：一直是 `suspended`，什么都不响（Chrome、Safari、iOS）。
- `exponentialRampToValueAtTime(0, …)` 会报错，用 0.0001。
- 每次开枪都新建噪声缓冲：会造成垃圾回收卡顿；这里按 context 缓存了一份。
- 同一个声音很多份同时叠加超过 1.0：用限流器和压缩器。

## 致谢
思路参考了 stackloomdev 的 [Last Beacon](https://github.com/stackloomdev/last-beacon)（MIT）、jackroc 的 [THUNDERFALL](https://github.com/MartinDelophy/awesome-gpt-6-astra/tree/main/works/thunderfall)（CC0-1.0）和 Hiraeth010 的 [BLACKWATER](https://github.com/Hiraeth010/blackwater)（MIT）里的合成音效：噪声和振荡器分层、按位置声像和距离衰减。没有复制代码；配方、代码和文字都是我们写的，详见 `CREDITS.md`。
