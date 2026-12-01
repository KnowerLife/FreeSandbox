## 这个 skill 做什么

生存建造游戏的循环：采集资源（资源点会耗尽再刷新）、有堆叠上限的格子背包、配方合成（材料不够或放不下产物时整次合成都不发生）、科技树前置解锁、饥饿口渴体温随时间下降、为零时扣血，以及在网格上放建筑并拒绝重叠。

## 什么时候用

- 做饥饿、口渴、体温等生存数值
- 设计合成配方和科技树
- 做采集和基地建造

## 怎么装

下载本页的 ZIP，把 `survival-crafting/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/survival-crafting/install.md

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`survival.gd` 里是数据驱动的物品、配方、科技、需求和建造网格，`main.gd` 画出背包格子、需求条和基地网格。

## 我们怎么测的

总分 38/38。在 Godot 4.7.2 无头模式下跑检查：单格堆叠上限 20，多出的进下一格，背包满了拒收；没解锁科技不能合成，解锁后可以，材料扣掉、产物到手；科技前置不满足不能解锁；需要工作台的配方在工作台才行；背包放不下产物时整次合成取消、材料不扣；空手采不了石头；资源点耗尽后按计时刷新；需求按时间下降、口渴比饥饿快、为零时持续扣血；建筑不能重叠、不能出界，放下时扣材料。结果在 `gameskill/test-report.json`。

## 搭配

- `save-systems`：保存背包和基地
- `game-ui-ux`：背包和制作界面
- `ccgs-balance-check`：资源和消耗平衡
