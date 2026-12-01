## 这个 skill 做什么

这个 skill 覆盖免费游戏经济、战斗通行证和外观商店的设计，并给出反掠夺性付费的硬性约束。内容包括三种付费模型、双轨通行证进度、软硬双货币与回收、轮换商店和直购。产出是一份 `MONETIZATION-SPEC.md` 规格。

## 什么时候用

- 设计战斗通行证或赛季进度
- 设计游戏内货币、定价或商店
- 检查付费方案是否有 P2W、暗改概率或逼氪

## 怎么装

下载本页的 ZIP，把 `game-monetization/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/game-monetization/install.md

## 最小示例

`gameskill/examples/` 里用提灯蛾（lantern moth）做了一份规格 `fixtures/spec_lantern_moth.md`，配一份合格数据 `fixtures/good_lantern_moth.json` 和三份问题数据（P2W、概率、刷时长）。`monetization.py` 是规则实现，`tests/run_rules.py` 跑检查。

## 我们怎么测的

总分 32/32。在 Python 3.13 下跑 20 项检查：路由能识别战斗通行证类需求、不会把 SaaS 需求误判进来；规格文件命名正确、包含全部章节、缺章节能被发现；模型符合伦理（无 P2W）；买断价落在 20–70 美元区间；概率步长到 0.01% 且错误步长会被拒；通关时长落在 50–70 小时；通行证返还足够买下一季；软货币收支平衡；价格阶梯递增；所有外观支持直购；宝石与美元换算正确；能算出收入估算；合格方案通过，P2W、坏概率、坏刷时长三份数据分别被拒。结果在 `gameskill/test-report.json`。

## 搭配

- `game-design-gdd`：先把玩法和经济目标写进 GDD
- `steam-launch-check`：上线前核对商店页与定价
- `ccgs-launch-checklist`：按 CCGS 清单过一遍发行项
