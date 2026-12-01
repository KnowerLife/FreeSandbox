## 这个 skill 做什么

RPG 的核心系统：属性和升级（经验曲线）、装备带来的属性修正（先加固定值再乘百分比，顺序会影响结果）、可堆叠的背包和装备栏、任务状态、带条件的分支对话、伤害公式，以及带版本号的存档。

## 什么时候用

- 设计角色属性、升级和经验曲线
- 做背包、装备和属性加成
- 加任务、对话分支和战斗伤害公式

## 怎么装

下载本页的 ZIP，把 `rpg/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/rpg/install.md

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`stats.gd`（属性、经验、修正）、`inventory.gd`、`quests.gd`、`dialogue.gd`、`combat.gd`、`save_system.gd`，`main.gd` 画一张角色面板。

## 我们怎么测的

总分 37/37。在 Godot 4.7.2 无头模式下跑 25 项检查：经验曲线和升级、派生属性、暴击上限；修正先固定值后百分比，卸下装备能完整还原、基础值不被改动、叠加有上限；任务从接取到交付的状态变化；对话按条件走分支；伤害减免和保底伤害；存档带版本号，读回后属性、任务进度和标记都一致，版本不对时拒绝读取。结果在 `gameskill/test-report.json`。

## 搭配

- `dialogue-systems`：更完整的对话系统
- `save-systems`：存档迁移和槽位
- `ccgs-balance-check`：数值平衡检查
