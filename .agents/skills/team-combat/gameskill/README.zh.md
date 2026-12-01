## 这个 skill 做什么

这个 skill 编排战斗团队（game-designer、gameplay-programmer、ai-programmer、technical-artist、sound-designer、qa-tester），从设计到实现再到验证走一条固定流程。它先解析配置（review_mode、automation、team.size、workflow），按 team.size 决定实际启动哪些 agent，并在每个阶段切换时用 AskUserQuestion 收集决定。

## 什么时候用

- 要设计并实现一个战斗机制（如近战格挡、远程武器散布）
- 需要多个角色分工走设计、实现、验证的完整流程
- 想按 team.size 控制实际启动的 agent 数量

## 怎么装

下载本页的 ZIP，把 `team-combat/` 整个文件夹放进项目的 `.claude/skills/`。这个 skill 一开始会运行 `.claude/hooks/yaml-helper.sh` 读项目配置，还会读 `.claude/docs/` 里的几份说明，所以要把 `team-combat/upstream-support/.claude/` 里的 `hooks/`、`docs/`和 `agents/`（这个 skill 要启动的子代理定义）合并到项目的 `.claude/` 里（ZIP 里带了这 11 个文件，都是原样）。不合并的话，开头那条命令会直接失败。它是为 Claude Code 写的（用到 `${CLAUDE_SKILL_DIR}` 和 Agent 子代理）；在 Codex、Cursor 里也要按同样的 `.claude/` 结构放。重启 agent。

## 最小示例

`gameskill/examples/` 里是 `team_combat.py` 和 `tests/` 下的检查脚本，`fixtures/` 放了 `valid_small.json`、`valid_studio.json`、`valid_individual.json` 和两个坏样例 `bad_missing_section.json`、`bad_blocked_phase.json`。

## 我们怎么测的

总分 49/49。在 bash 5.2 和 Python 3.13 下跑 36 项检查：frontmatter 的 name 与文件夹 team-combat 一致，description 已设置且长度 165 小于 1024，allowed-tools 列出 helper 调用且路径模式指向安装目录 .claude/skills/team-combat/，SKILL.md 引用的 references/*.md 都在（0 个引用，缺失 []），只有一个动态上下文命令；单独安装时该命令因缺 helper 失败（exit 127），合并 upstream-support 后退出 0；没有 project.yaml 时回退到文档默认值，review_mode 默认 solo、automation 默认 collaborative、team.size 默认 individual；skill 读取的 .claude/docs 和 hooks 文件都在（4 个，缺失 []），要启动的 6 个 subagent 定义都已安装（缺失 []）。流程检查覆盖：空参数停止、有效参数继续、阶段顺序 1_2_3_5_6、只有 1_2 有 gate、individual/individual_ai/small/studio 四种 active set、announce 不启动、路由到最近核心 agent、collaborative 会提示、guided 自动推进、autonomous 记录日志、blocked 停止全部、always_ask 覆盖模式、标准章节含与不含公式、valid_small 通过、缺章节和 blocked 阶段被拒、引擎校验不评估、studio 报告结构。原版 SKILL.md 的 description 没写什么时候用，我们在开头补了一句 “Use when …”（内容取自 skill 正文已经讲的），作者原句保留在后面；这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 搭配

- `ccgs-balance-check`：检查战斗数值是否平衡
- `game-feel`：调整打击手感和反馈
- `ccgs-playtest-report`：整理试玩结果成报告
