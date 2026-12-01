## 这个 skill 做什么

卡牌游戏的规则骨架：卡牌数据（费用、类型、效果都写成数据）、牌库、手牌、弃牌堆、消耗区等区域（每张卡同一时间只在一个区域）、洗牌和抽牌（牌库空了把弃牌洗回去）、回合结构、费用检查和按顺序结算的效果队列。适合构筑类、集换式卡牌和 roguelike 构筑。

## 什么时候用

- 做构筑类卡牌战斗
- 设计抽牌、弃牌、洗回的规则
- 让卡牌效果按固定顺序结算

## 怎么装

下载本页的 ZIP，把 `card-game/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/card-game/install.md

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`cards.gd` 是卡牌数据和效果操作，`battle.gd` 管区域、种子洗牌、回合和效果队列，`main.gd` 画出手牌和各区域张数。卡牌名都是我们自己编的。

## 我们怎么测的

总分 30/30。在 Godot 4.7.2 无头模式下跑检查：抽牌、弃牌、洗回前后卡牌总数守恒；同一张卡不会同时出现在两个区域；同一个种子洗出同样的顺序；费用不够时不能出牌；效果按队列顺序结算。审查时我们发现初稿里同名卡共用一份数据（改一张会影响所有副本），已改成每张卡一个独立实例并加了检查。结果在 `gameskill/test-report.json`。

## 搭配

- `ccgs-balance-check`：检查卡牌数值平衡
- `game-ui-ux`：手牌和目标选择的界面
- `save-systems`：保存一局的牌组
