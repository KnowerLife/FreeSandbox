## 这个 skill 做什么

Claude Code Game Studios（CCGS）里做试玩报告的 skill：`new` 输出空白试玩报告模板；`analyze` 读试玩笔记，填进模板，把崩溃、卡死、掉帧这类缺陷放进“Bugs”表而不是“痛点”，再把发现分成设计修改、数值调整、Bug、打磨四类并指向对应的 CCGS 命令；完整评审模式下请创意总监按 CD-PLAYTEST 关卡评估，最后保存到 `production/qa/playtests/`。

## 什么时候用

- 整理一次试玩的笔记
- 需要一份结构化的试玩报告模板
- 把试玩发现分给设计、数值、Bug 和打磨

## 怎么装

下载本页的 ZIP，把 `playtest-report/` 整个文件夹放进项目的 `.claude/skills/`。这个 skill 是为 Claude Code Game Studios（CCGS）模板写的：开头会运行 `.claude/hooks/yaml-helper.sh` 读项目配置，还会读 `.claude/docs/` 里的几份说明，所以要把 `playtest-report/upstream-support/.claude/` 里的 `hooks/` 和 `docs/` 合并到项目的 `.claude/` 里（ZIP 里带了这 5 个文件，都是原样）。不合并的话，开头那条命令会直接失败。它用到 `${CLAUDE_SKILL_DIR}` 和 Agent 子代理，最适合 Claude Code；在其他 agent 里也要按同样的 `.claude/` 结构放。重启 agent。

## 最小示例

`gameskill/examples/playtest.py` 把 SKILL.md 里的模式、模板结构、分类和路由、评审关卡、保存路径和结论写成代码，`fixtures/` 是我们自己编的《Lantern Moth》的几份试玩笔记和设计文档；`tests/run_rules.py` 逐条检查，`tests/check_install.py` 检查安装和开头的配置命令。

## 我们怎么测的

总分 51/51。安装检查：单独安装时开头的配置命令失败，合并 upstream-support 后正常，没有 project.yaml 时按文档回落到默认值，skill 读的 docs 和 hooks 文件都在。规则检查：没参数时先问，`new` 只输出模板、不保存，模板各节齐全；缺陷进 Bugs 表、不进痛点；四类发现各自指向正确的命令；solo、lean 跳过 CD-PLAYTEST，full 才评估；没有 game-concept.md 时用 game-brief 的一句话代替支柱，两者都没有时明确说没有支柱；NOT ASSESSED 不算通过；保存路径正确。注意判断某条笔记是不是缺陷靠的是笔记里的标签，这是代替 agent 判断的写法，不是 agent 实际跑的结果。原版 description 没写什么时候用，我们在开头补了一句 “Use when …”，作者原句保留在后面；这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 搭配

- `ccgs-balance-check`：处理数值调整
- `ccgs-prototype`：做原型再试玩
- `ccgs-launch-checklist`：上线前检查
