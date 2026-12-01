## 这个 skill 做什么

这个 skill 把已选定的概念收束成一份 `design/GAME_DESIGN.md`，写清玩家承诺、核心循环、世界如何回应、真正需要的系统、关卡节奏、反馈、失败，以及一个完整可玩切片的设计合同。它不写世界观百科、工程方案或美术方向。

## 什么时候用

- 概念已选定，要写游戏设计文档
- 要深化玩法和关卡节奏
- 要设计互动叙事的场景、对白与分支因果

## 怎么装

下载本页的 ZIP，把 `game-world-design/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/novel-to-game-world-design/install.md

## 最小示例

`gameskill/examples/` 里用 `fixtures/good_lantern_moth.md` 和 `fixtures/good_numeric.json` 作为合格输入，`fixtures/bad_*.md` 和 `fixtures/bad_numeric.json` 是各类不合格样例；`world_design.py` 是检查逻辑，`tests/run_rules.py` 跑检查，`tests/card.py` 生成结果卡片。

## 我们怎么测的

总分 35/35。在 Python 3.13 下跑 23 项检查：输入是否齐全（`inputs_required`、`inputs_all_present`）；结构是否完整、缺第 5 节是否被拒（`structure_good`、`structure_missing_section5`）；第 1 节是否要求 `experienceProfile`（`section1_good`、`section1_requires_experienceProfile`）；叙事写 N/A 是否放行、不完整是否被拒（`narrative_na_ok`、`narrative_incomplete_rejected`）；切片是否完整、缺字段是否被拒（`slice_good`、`slice_missing_field`）；混合形态是否要求表格、纯叙事是否跳过、表格判定值是否合法、坏判定是否被拒（`shell_hybrid_needs_table`、`shell_narrative_skips`、`shell_table_verdicts`、`shell_bad_verdict`）；`signature_command` 是否补齐结构、未选时是否放行（`signature_groups_required`、`signature_absent_ok`）；数值设计是否完整、缺反馈是否被拒、读取点未声明是否被拒（`numeric_good`、`numeric_missing_feedback`、`numeric_readpoint_undeclared`）；漂移是否要求判定、adopt 是否放行（`drift_requires_verdict`、`drift_adopt_ok`）；纯叙事路线是否不写 shell（`route_narrative_no_shell`）；产物语言是否跟随对话（`fallback_language_follows_conversation`）。结果在 `gameskill/test-report.json`。

## 搭配

- `novel-to-game-concept`：先定概念，本 skill 再收束成设计合同
- `novel-to-game-art-direction`：设计合同里的玩家效果交给美术方向
- `narrative-design`：叙事承载体验时按叙事方法展开场景与分支
