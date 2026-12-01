## 这个 skill 做什么

塔防的规则：敌人沿路径匀速前进（和帧率无关）、按波次数据出怪、塔在射程内自动选目标（最前、最后、最近、最强）并按冷却开火、击杀给钱、建塔扣钱、卖塔返还一部分，漏怪扣命。血量按波次几何增长。

## 什么时候用

- 做塔防的路径、波次和出怪
- 让塔按策略自动选目标
- 平衡波次难度和经济

## 怎么装

下载本页的 ZIP，把 `tower-defense/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/tower-defense/install.md

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`game.gd` 用固定步长模拟路径、波次、塔和经济，`main.gd` 画出路径、带射程圈的塔和一波中的敌人。

## 我们怎么测的

总分 32/32。在 Godot 4.7.2 无头模式下跑 20 项检查：移动距离和帧率无关，跨路点时不丢距离；漏怪扣命也扣钱；建塔扣钱、钱不够失败、卖塔返还 70%；四种选目标策略都选对，射程外不选；塔会开火、击杀给赏金；血量按波次 1.15 倍几何增长；出怪随时间展开、清波有奖励、能预览下一波；同样输入结果完全一致。结果在 `gameskill/test-report.json`。

## 搭配

- `mechanic-tower-defense-power-grid`：我们原创的塔防供电玩法
- `ccgs-balance-check`：波次和经济平衡
- `game-feel`：开火和击中的手感
