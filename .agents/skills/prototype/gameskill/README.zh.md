## 这个 skill 做什么

Claude Code Game Studios（CCGS）里做概念原型的 skill。在写设计文档（GDD）之前，用一次性的 HTML、引擎或纸面原型去验证一个核心问题，分 9 个阶段：定问题、读概念、选路线、计划、实现、试玩复盘、写报告、创意总监审查、总结。最后只给 PROCEED（继续）、PIVOT（转向）、KILL（放弃）或 NOT ASSESSED 四种结论之一。还有一个 `--spike` 模式，用来在开发中途单独验证某个机制。

## 什么时候用

- 有了游戏点子，想先验证核心玩法好不好玩
- 写 GDD 之前先决定这个方向值不值得做
- 开发中途想单独试一个机制

## 怎么装

下载本页的 ZIP，把 `prototype/` 整个文件夹放进项目的 `.claude/skills/`。这个 skill 一开始会运行 `.claude/hooks/yaml-helper.sh` 读项目配置，还会读 `.claude/docs/` 里的几份说明，所以要把 `prototype/upstream-support/.claude/` 里的 `hooks/` 和 `docs/` 合并到项目的 `.claude/` 里（ZIP 里带了这 6 个文件，都是原样）。不合并的话，开头那条命令会直接失败。它是为 Claude Code 写的（用到 `${CLAUDE_SKILL_DIR}` 和 Agent 子代理）；在 Codex、Cursor 里也要按同样的 `.claude/` 结构放。重启 agent。

## 最小示例

`gameskill/examples/sample-prototype-report.md` 是我们按这个 skill 的报告模板写的示例原型报告。`tests/check_install.py` 在一个临时 git 项目里模拟安装，检查 10 个阶段文件都在、开头的配置命令、模板标题和示例里只有一个允许的结论。

## 我们怎么测的

总分 38/38。运行部分全部通过：SKILL.md 指向的 10 个 references 文件都在；单独安装时配置命令失败（退出码 127），合并 upstream-support 后正常；默认值按文档回落（review_mode 是 solo）；skill 要读的 5 个 .claude 文件都在；solo 模式跳过创意总监审查，不需要 CCGS 的子代理；报告模板有假设、最冒险的假设、结果、结论 4 个标题，示例报告各部分齐全，只写了一个允许的结论。没测的：真正让 agent 做一个原型并试玩。原版 description 没写什么时候用，我们在开头补了一句 “Use when …”，作者原句保留在后面；这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。协议是 MIT，ZIP 里带了原样的 LICENSE。结果在 `gameskill/test-report.json`。

## 搭配

- `ccgs-brainstorm`：先想点子
- `ccgs-balance-check`：原型通过后检查数值
- `ccgs-playtest-report`：整理试玩反馈
