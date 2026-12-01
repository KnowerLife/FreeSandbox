## 这个 skill 做什么

回合制网格 roguelike 的做法：可复现的种子随机、程序生成地牢、按速度分配行动的能量回合调度、视野和已探索记忆、按权重和层数掉落的战利品表，以及永久死亡（一局的状态清空，存档只保留跨局进度）。

## 什么时候用

- 做回合制地牢爬塔或 roguelite
- 给网格地牢加视野和迷雾
- 做种子可复现的一局和掉落表

## 怎么装

下载本页的 ZIP，把 `roguelike/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/roguelike/install.md

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`dungeon.gd` 生成房间和走廊，`fov.gd` 算视野，`scheduler.gd` 是能量回合调度，`loot.gd` 是掉落表，`run_state.gd` 管一局和永久死亡，`main.gd` 画出带视野明暗的地牢。

## 我们怎么测的

总分 30/30。在 Godot 4.7.2 无头模式下跑 18 项检查：同一个种子生成同一张地牢、换种子就不同；洪水填充确认所有地板连通、楼梯走得到；视野以自身为中心、对称、不超过半径；速度快的角色行动次数更多，能量不会变负；掉落表可复现、按层数开放、只给合法物品；死亡后一局的状态清空，跨局进度保留。结果在 `gameskill/test-report.json`。

## 搭配

- `level-design`：关卡节奏和必经路线
- `godot-tilemap`：用 TileMapLayer 画地牢
- `save-systems`：保存跨局进度
