## 这个 skill 做什么

这个 skill 覆盖游戏设计文档（GDD）的写法：每个机制写清目的、玩家体验目标、输入、输出、边界情况和失败状态；经济变量都要有理由，不能出现魔法数字；所有数值先写成 `[PLACEHOLDER]`，等试玩后再定。还包括核心循环（瞬间、单局、长期）和玩家动机优先的设计顺序。

## 什么时候用

- 要写或补一份 GDD，把机制字段写全
- 检查经济数值有没有魔法数字、是否资不抵债
- 给机制定占位数值，等试玩后再替换

## 怎么装

下载本页的 ZIP，把 `game-design/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/game-design-gdd/install.md

## 最小示例

`gameskill/examples/` 里是一份提灯萤火虫的 GDD：`fixtures/good_lantern_moth.json` 是合格样例，`fixtures/bad_missing_field.json`、`fixtures/bad_magic_number.json`、`fixtures/bad_insolvent.json` 是三种反例；`gdd.py` 是检查逻辑，`tests/run_rules.py` 跑规则，`tests/card.py` 生成卡片。

## 我们怎么测的

总分 31/31。在 Python 3.13 下跑 19 项检查：机制字段齐全的样例通过，缺字段的样例被拒；经济变量带理由的通过；占位数值通过，魔法数字被拒；经济在所有路径下都资不抵债的样例被拒；标题缺失被拒；判定结果为 accept 的通过，缺判定、含魔法数字、资不抵债的都被拒；已试玩过的占位数值允许保留；路由检查确认该触发的样例触发、不该触发的样例不触发；裸数字能被识别，占位符不会被误判为裸数字。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

托管的 `ccgs-brainstorm` 负责找概念，`ccgs-map-systems` 负责在 CCGS 里拆系统；这个 skill 不找概念也不拆 CCGS 系统，而是写一份与引擎无关的 GDD，把机制字段写全、数值先占位，并检查经济是否资不抵债。

## 搭配

- `ccgs-quick-design`：先快速出概念，再落到完整 GDD
- `ccgs-balance-check`：GDD 定完后做数值平衡检查
- `level-design`：机制定好后做关卡布局
