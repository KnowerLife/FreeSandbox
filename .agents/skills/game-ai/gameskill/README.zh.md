## 这个 skill 做什么

这个 skill 讲 NPC 和敌人的决策与移动：有限状态机（FSM）、行为树、转向行为（seek、arrive、flee、separation）和 A* 寻路，都是与引擎无关的算法，再配合引擎自己的导航 API 使用。

## 什么时候用

- 写敌人的巡逻、追击、逃跑、搜索等状态逻辑
- 在网格或路点图上做 A* 寻路，或驱动引擎的导航代理
- 用 seek、arrive、flee、separation 做平滑移动和群体避让

## 怎么装

下载本页的 ZIP，把 `game-ai/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/game-ai/install.md

## 最小示例

`gameskill/examples/` 里是一个 Godot 4 小场景：`enemy_fsm.gd` 管巡逻、追击、搜索状态，`grid_path.gd` 在网格上跑 A*，`steering.gd` 和 `perception.gd` 分别做转向和视野、听觉判断，`main.gd` 和 `main.tscn` 把它们接起来。`tests/run_tests.gd` 是检查，`tests/screenshot.gd` 渲染截图。

## 我们怎么测的

总分 34/34。在 Godot 4.7.2 无头模式下跑 22 项检查：A* 直线路径从起点出发、到终点结束，遇到墙会绕开且不穿墙，斜向路径正确；octile 启发值不超过 8 方向网格上的真实最短代价；seek 指向目标且受 max_force 限制，arrive 在远处全速、靠近减速，flee 远离威胁，separation 对对称位置互相抵消；感知上，锥形视野内能看到目标，背后和超出距离看不到，近处能听到、远处听不到；FSM 从巡逻开始，看到目标转追击，追击短暂保持，丢失目标转搜索，搜索超时回巡逻。初稿把“启发值不超过直线距离”当成可采纳性，这是错的；改成和 8 方向网格上的真实最短代价比较。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

站内的 ai-behavior-trees-utility-ai 讲行为树和效用评分；这个 skill 讲 FSM、A* 寻路、转向和感知，我们的示例也只测这几部分。

## 搭配

- `ai-behavior-trees-utility-ai`：行为树和效用评分的深入设计
- `fps-shooter`：射击游戏里的敌人 AI 组合
- `tower-defense`：塔防里沿路移动的敌人
