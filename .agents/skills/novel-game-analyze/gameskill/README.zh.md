## 这个 skill 做什么

把原始小说、拆文库或写作工程压缩成一份 SOURCE_BIBLE，提取世界规则、玩家动词、空间、角色意志、系统和视觉锚点，每条关键事实带原文证据。此阶段只建立事实层，不评价文笔，也不提前选游戏类型。

## 什么时候用

- 要分析一本小说能不能改编成游戏，先做游戏化拆书
- 已有拆文只覆盖黄金三章或快速预览，需要补全书覆盖
- 要为核心幻想涉及的动作、关系、场面取证，并标出设计空白

## 怎么装

下载本页的 ZIP，把 `novel-game-analyze/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/novel-to-game-analyze/install.md

## 最小示例

`gameskill/examples/` 里用 `analyze.py` 跑拆解，`fixtures/good_lantern_moth.md` 是能通过的样例，`fixtures/bad_*.md` 是各类不合格样例，`fixtures/units.json` 是来源单元，`tests/run_rules.py` 和 `tests/card.py` 是检查。

## 我们怎么测的

总分 34/34。在 Python 3.13 下跑 22 项检查：必需章节齐全、缺章节被拒；改编边界表头精确、边界类型只用四种标签；事实表表头精确；涉及名分或次序时必须有名册行，缺名册被拒；全书覆盖表头写明来源单元数与成功数，成功数不超过总数；下游发明物被拒；合格样例通过；覆盖门禁全量通过、部分覆盖被挡；概念门禁挡住部分覆盖、限定范围时放行；设计空白要写明「原作无系统化的对应体系，属下游发明」；推断必须标成推断；断言不能当成世界事实；冲突要标成 conflicted；关键事实必须有证据位置；一次性事件不能当核心循环；身份动作要记录执行阻力。结果在 `gameskill/test-report.json`。

## 搭配

- `novel-to-game-concept`：在事实层上选定改编段落和游戏类型
- `narrative-design`：把原作事实转成叙事结构
- `ccgs-brainstorm`：用世界规则和系统候选做玩法点子
