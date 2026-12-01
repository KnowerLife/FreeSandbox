## 这个 skill 做什么

这个 skill 从小说出发做游戏概念设计：读 `SOURCE_BIBLE.md` 和 `PRODUCT_BRIEF.md`，在 brief 还没锁定的维度上比较有效替代方案，用硬否决和关键取舍选出一个可玩方向。它不写代码、数值表或逐场关卡脚本。

## 什么时候用

- 判断这本小说适合做成什么游戏
- 比较几个游戏方案，选一个方向
- 决定该不该做成互动叙事

## 怎么装

下载本页的 ZIP，把 `game-concept/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/novel-to-game-concept/install.md

## 最小示例

`gameskill/examples/` 里有两个通过的候选：`fixtures/good_lantern_moth.json` 和 `fixtures/good_system_led.json`，另有 `fixtures/bad_locked_conflict.json` 等反例；`concept.py` 是规则实现，`tests/run_rules.py` 跑检查。

## 我们怎么测的

总分 35/35。在 Python 3.13 下跑 23 项检查：缺 `PRODUCT_BRIEF.md` 时 gate 停止，两份输入都在时通过；产物路径是 `concepts/CONCEPT.md`，七个章节齐全，缺章节能被检出；概念卡字段齐全，缺字段被标记；`experienceProfile` 按枚举校验；`signature_command` 允许 `N/A`，写值时字段必填；`narrative-led` 或 `hybrid` 必须有分支结构和内容预算，`system-led` 不需要分支；付费铁路式否决会触发，全部被否决时报告没有可行方向；`quick` 自动选证据最强的方向，`director` 只给推荐并等待用户；锁定值冲突被检出，继承锁定值正常；切片时长不超过上限，超出被标记；整条 pipeline 对好输入通过、对锁定冲突拒绝；产物语言跟随 brief。结果在 `gameskill/test-report.json`。

## 搭配

- `novel-to-game-analyze`：先分析原作，产出 `SOURCE_BIBLE.md`
- `novel-to-game-world-design`：概念选定后做世界设定
- `ccgs-brainstorm`：需要更多玩法点子时先发散
