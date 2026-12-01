# 用代码做游戏宣传片和商店素材

English: `SKILL.md`。模块：**发布与运营** · 层级：**入门** · GameSkill 出品（MIT）。

`tools/make-trailer.mjs` 把正在运行的游戏和一份 `trailer.json` 剪辑表，变成 `trailer_en.mp4`、`trailer_zh.mp4`、两份字幕（SRT）、5 张截图、9 张商店和库图片、商店页动图（GIF + WebP）和一张逐秒总览图。`tools/check-trailer.mjs` 按 Steam 规则给出 PASS 或 FAIL。示例用的是我们自己的游戏《灯蛾》（来自 `mechanic-one-button-flight`）。

## 运行
```bash
npm ci                                             # puppeteer-core；另外需要 Chrome 和 ffmpeg
node tools/make-trailer.mjs example/trailer.json   # 约 60 秒，输出到 out/
node tools/check-trailer.mjs out/trailer_zh.mp4 --srt out/trailer_zh.srt --assets out/store
node tools/rhythm.mjs out/trailer_en.mp4 --cutlist example/trailer.json   # 剪辑点、静止段、卡拍
node tools/rhythm.mjs --plan example/trailer.json  # 让每个剪辑点都落在拍子上的镜头时长
npm test                                           # 12 个 Node 测试
npm run test:browser                               # 13 项端到端检查
```

## Steam 规则（2026-10-28 核对，上架前请再核对一次）
| 项目 | 规则 |
|---|---|
| 预告片 | 最高 1920x1080（建议 1920x1080 或 1280x720），30/29.97 或 60/59.94 fps，码率 5000 kbps 以上，mp4/mov，H.264 + AAC，44.1 或 48 kHz |
| 第一个预告片 | 以实机画面为主，保留 HUD，静音也能看懂；前两个预告片排在截图前面 |
| Microtrailer | Steam 从第一个预告片里截 6 段、每段 1 秒，拼成 6 秒循环，开发者不能指定 |
| 商店图 | header 920x430、small 462x174、main 1232x706、vertical 748x896、page background 1438x810（可选）；除游戏名外不能有文字 |
| 库图片 | capsule 600x900、header 920x430、hero 3840x1240（不能有文字）、logo 1280x720 透明 PNG |
| 截图 | 至少 5 张，1920x1080 以上，16:9，只能是实机画面，不能放概念图、奖项或宣传语 |

来源：Steamworks 文档 [Trailers](https://partner.steamgames.com/doc/store/trailer)、[Store assets](https://partner.steamgames.com/doc/store/assets/standard)、[Library assets](https://partner.steamgames.com/doc/store/assets/libraryassets)。

## Agent 步骤
1. **只用用户自己游戏的画面**，不用别的游戏的画面、音乐、标志或角色。
2. **让采集可复现**：`tools/capture.mjs` 在页面脚本运行前替换 `performance.now`、`Date.now`、`requestAnimationFrame` 和 `Math.random`，每帧前进 1/fps 再截图，所以每次结果都一样。游戏需要演示或自动驾驶模式，并在 `window.__game` 暴露状态（分数、拍翅次数、状态），音效才能跟着事件走。原生引擎：录制固定步长的回放，再交给同一份剪辑表。
3. **写剪辑表**：`shots` 里每段写 `{ from, dur, caption: { en, zh } }`，另外写结尾 `card`、截图时间、key art 时间和动图范围。`validateCutList` 会检查下面的 15 秒规则。
4. **生成**：字幕、结尾卡和 capsule 都是 HTML 渲染成透明 PNG，中文字体直接可用。key art 用 `?clean` 隐藏 HUD 后重新截。
5. **检查到 PASS 为止**（`check-trailer.mjs`），再**量节奏**（`rhythm.mjs`，见下文）。你看不了视频：报告量出来的数，不说「很流畅」。然后请用户静音看一遍、手机尺寸看一遍。
6. **AI 披露**：Steam 内容调查问卷问的是游戏里用了哪些 AI 生成的内容，而且 Steam 会核对游戏和宣传是否一致。预告片或商店图里出现 AI 生成的素材，也在问卷里一并写明（见 `steam-launch-check`）。这套流程只用游戏画面和合成音效。

## 经得起 microtrailer 的 15 秒实机预告片
- 第一帧就是游戏画面，不放标志、工作室卡或黑场（检查项 `opening`）。
- 6 个镜头，每个 1.2–4 秒，Steam 截的任意 1 秒最多只有一个剪辑点。
- 每一秒都有亮度和动作（`microtrailer`），画面静止不超过 1 秒（`freeze`）。
- 展示核心操作、一次失败和重来、进度（分数），保留 HUD。
- 字幕要短到手机上能看清（英文 ≤ 42 字符，中文 ≤ 18 字），每个镜头最多一条，离剪辑点留 0.1 秒。
- 结尾卡 ≤ 2 秒，叠在仍在运动的画面上：游戏名加一句行动号召（“加入愿望单”）。
- 每秒一个关键帧（`-g fps`），方便截取。

## 分阶段确认
下面每一步都停下来等用户点头，没确认的不往下做：
1. **简报**：第一秒给人看什么、核心操作、失败和重来的那一拍、行动号召。
2. **剪辑表和卡拍方案**：`trailer.json` 加上 `rhythm.mjs --plan` 的结果（哪些剪辑点要挪、挪多少）。
3. **草图**：整片之前每个镜头先出一张静帧（`capture.mjs` 的 `only` 取每段 `from` 那一帧，或者把 `screenshots` 设成每段开头），镜头不对只浪费一帧，不浪费 60 秒的出片。
4. **出片和看片**：每一版存到新文件夹（`--out out/r2`），说清改了什么、在第几秒，每一版都重跑两个检查器。故事被否就回到第 1 步。

## 节奏：剪辑点卡拍，没有空镜
`tools/rhythm.mjs` 用 240 像素宽的灰度帧量成片：
- **剪辑点**：相邻帧差大于 6，并且大于前后几帧中位数的 2 倍。加 `--cutlist` 会把剪辑表里计划的剪辑点（画面跳开的镜头边界；接着上一段画面继续播的镜头没有可见的剪辑点）和量到的对上。**计划外**的剪辑点可能是游戏里的复活、换场景，也可能是硬切或丢帧，要去看那几帧。《灯蛾》失误后重新开始（5.77 秒）会出现在这里，这是预期的。`--strict-cuts` 让它们判 FAIL。
- **静止段**：连续 1 秒以上几乎不动的帧（帧差小于 0.5），比如撞击后的空镜、暂停的菜单。判 FAIL。
- **黑帧**：平均亮度小于 8。判 FAIL，除非加 `--allow-black`。
- **卡拍**：每个剪辑点对照底乐的拍点网格（`audio.bpm`、`--offset`）或 `--beats` 文件，容差为 0.07 秒和 1.5 帧中较大的那个。不卡拍给 WARN（`--strict-beats` 判 FAIL）。`--plan` 给出新的镜头时长，让每个剪辑点落在最近的拍子上（`--step 0.5` 是半拍），对齐到整帧，镜头保持 1.2–4 秒、总长不变，原本连续的接点仍然连续。《灯蛾》现在的 4 个剪辑点只有 1 个在 112 BPM 的拍子上，按方案改后 4 个都在。
手绘音乐 MV 那种硬切用 `--cut 18`（music-mv 的阈值）；同一个游戏世界里的剪辑点更柔和。

## 声音
`src/sound.js` 合成一段安静的四和弦底乐，再在游戏事件上叠音效（`audio.rules`），事件时间按剪辑表换算，只有留在片子里的帧才会响。编码时响度标准化到 -14 LUFS、真峰值 -3 dBTP，因为 AAC 编码会让真峰值升高约 1 dB（我们第一次生成就因为 -0.9 dBTP 没通过）。响度区间（-18 到 -12 LUFS，峰值 ≤ -1 dBTP）是我们的建议，Steam 没有公布标准。

## 常见坑
- 1024x576、25 fps 或 22 kHz 音频：Steam 处理会失败或改时间，按上表来。
- 实时录屏会丢帧、每次都不一样；虚拟时钟不会。
- 采集的 960x540 画布用 lanczos 放大；能让游戏直接按 1920x1080 渲染更好。
- capsule 或截图里放宣传语、评分或评测引用，会被 Steam 退回。
- ZIP 里不带视频：输出在 `out/`（已忽略），母版放在仓库外面。

## 致谢
质检思路（黑场、静止画面、响度、开头几秒）和分阶段检查参考了 win4r 的 [video-director](https://github.com/win4r/video-director)（MIT），没有复制代码或文字。`tools/rhythm.mjs` 改写自 Winhao 的 [music-mv](https://github.com/Win-Hao/music-mv)（MIT，许可证见 `licenses/music-mv-LICENSE`）里 `video_rhythm.py` 的剪辑点、黑帧和卡拍容差规则；分阶段确认来自它的六步流程。采集、剪辑表、Steam 检查、卡拍方案、音效和文字都是我们写的。详见 `CREDITS.md`。
