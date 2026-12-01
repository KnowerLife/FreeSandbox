## 这个 skill 做什么

这个 skill 讲程序化生成的核心算法：带种子的确定性 RNG、value/Perlin/Simplex 噪声和 fBm 高度图、房间加走廊和 BSP 和随机游走洞穴和 WFC 的地牢布局、按权重抽取的战利品表。算法与引擎无关，生成结果先写进普通数据网格，再由别的代码去画。

## 什么时候用

- 要按种子生成地图、地牢、地形高度图或掉落表
- 结果必须能从种子复现（调试、每日挑战、分享世界）
- 按权重随机抽结果，比如稀有度和刷怪表

## 怎么装

下载本页的 ZIP，把 `procedural-gen/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/procedural-gen/install.md

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 示例：`gen.gd` 放生成函数，`main.gd` 和 `main.tscn` 把结果画出来，`tests/run_tests.gd` 是检查，`tests/screenshot.gd` 渲染截图。

## 我们怎么测的

总分 34/34。在 Godot 4.7.2 无头模式下跑 22 项检查：高度图同种子结果一致、换种子结果不同；fBm 落在 0..1 内，在整数坐标上也有变化；生物群系有种类，并且能出现海洋、雪地、沙漠；洞穴同种子一致、连通、边界是实心；BSP 同种子一致、房间不重叠、能产出房间；Poisson disk 满足最小间距、有采样点、同种子一致；WFC 同种子一致、满足约束、填满整个网格、权重分布合理；RNG 保存 state 后能接着往下取。初稿的生成函数没有声明为 static，测试无法直接调用，已修正。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

Hosted roguelike 只用一种地牢生成器；GodotPrompter 有一个 Godot 的程序化生成 skill。这个 skill 是与引擎无关的工具箱：噪声、元胞自动机、BSP、Poisson disk、WFC。

## 搭配

- `roguelike`：地牢布局和掉落表供 roguelike 使用
- `godot-tilemap`：把生成的网格画进 TileMap
- `level-design`：程序生成和手工节奏互补
