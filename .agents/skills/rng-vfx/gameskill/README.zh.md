## 这个 skill 做什么

rng-vfx 让 agent 像一名资深特效师那样做实时游戏特效：从玩法需求出发，讲清火、烟、火花、碎片的物理，溶解和流动贴图等着色器技巧，材质与 HDR、贴图制作和各平台预算，并对应到 Unity、Unreal 和 three.js。它强调快速到达、短暂停留、长而不均匀的消散，以及世界对特效的反应，最后用 `scripts/capture_strip.py` 出逐帧检查图来验证。

## 什么时候用

- 要做打击、斩击、爆炸、火焰、魔法、弹道、拖尾等实时特效
- 现有特效看起来廉价、发虚、太亮或看不清，需要改
- 要按 Unity、Unreal 或 three.js 落地特效，并用逐帧截图检查节奏

## 怎么装

下载本页的 ZIP，把 `rng-vfx/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/rng-vfx/install.md

## 最小示例

`gameskill/examples/lantern-burst/` 是我们自己的 three.js 特效：Lantern Moth（灯蛾）撞上一盏灯笼，带种子随机、`window.fx` 控制接口和两个机位。`tests/run_tests.py` 装好 three，检查节奏和亮度，再用 skill 自带的 capture_strip.py 出检查图，结果在 `examples/out/review/`。

## 我们怎么测的

总分 37/37。在无头 Chromium 里跑我们自己的 three.js 特效：skill 的引擎参考文件都在，SKILL.md 里的屏幕尺寸算式成立（10 米外 1.8 米约 270 像素）；页面无报错，`window.fx` 提供 SKILL.md 说的接口；接触帧比前两帧亮两倍以上，停留两帧仍有九成亮度，消散又长又不均匀，最后回到初始；seek 同一时刻两次画面相同，开 bloom 世界会变亮，近景机位画面不同；skill 自带的 capture_strip.py 正常退出，输出两张 10 帧的检查图和 37 帧的运动图。结果在 `gameskill/test-report.json`。

## 搭配

- `game-feel`：顿帧、震屏这类手感，和特效一起调
- `godot-shaders`：在 Godot 里写特效用的着色器
- `threejs-fps-weapon-feel`：three.js 射击游戏的武器手感，配合枪口和命中特效
