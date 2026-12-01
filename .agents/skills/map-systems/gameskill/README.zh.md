## 这个 skill 做什么

这个 skill 把游戏概念拆成一个个系统，标出系统之间的依赖，排出设计顺序，并写出 systems index。它还会检查依赖里有没有循环，找出被很多系统依赖的瓶颈系统。

## 什么时候用

- 概念文档写好了，要拆成具体系统
- 要排系统之间的依赖和设计顺序
- 要更新已有的 systems index 或挑下一个要设计的系统

## 怎么装

下载本页的 ZIP，把 `map-systems/` 整个文件夹放进项目的 `.claude/skills/`。这个 skill 一开始会运行 `.claude/hooks/yaml-helper.sh` 读项目配置，还会读 `.claude/docs/` 里的几份说明，所以要把 `map-systems/upstream-support/.claude/` 里的 `hooks/`、`docs/`合并到项目的 `.claude/` 里（ZIP 里带了这 9 个文件，都是原样）。不合并的话，开头那条命令会直接失败。它是为 Claude Code 写的（用到 `${CLAUDE_SKILL_DIR}` 和 Agent 子代理）；在 Codex、Cursor 里也要按同样的 `.claude/` 结构放。重启 agent。

## 最小示例

`gameskill/examples/` 里有一个提灯蛾的小例子：`fixtures/good_lantern_moth.json` 是完整输入，`fixtures/good_minimal_brief.json` 是最小输入，`fixtures/bad_cycle.json`、`fixtures/bad_extra_column.json`、`fixtures/bad_missing_concept.json` 是三种错误输入；`map_systems.py` 是检查脚本，`tests/run_rules.py` 跑规则。

## 我们怎么测的

总分 57/57。在 bash 5.2 和 Python 3.13 下跑 44 项检查：先看 SKILL.md 的 frontmatter，name 和文件夹一致（map-systems），description 有值且不超过 1024 字符（113），allowed-tools 里有 helper 调用，路径指向安装目录 `.claude/skills/map-systems/`，SKILL.md 引用的 references 文件都在（0 个引用，缺 []），只有一个动态上下文命令；单独安装时该命令因缺 helper 失败（exit 127），合并 upstream-support 后退出 0（exit 0）；没有 project.yaml 时用文档里的默认值，review_mode 默认 solo，automation 默认 collaborative，workflow 默认 minimal，docs.density 默认 terse；skill 读的 `.claude/docs` 和 hooks 文件都在（8 个，缺 []）。配置和门禁：默认 review 是 solo，automation 是 collaborative，review 可覆盖；full 跑两个门禁，solo 和 lean 都跳过，solo 跳过时写说明。阶段和流程：所有模式都跑全部阶段，standard 要求 index，minimal 不要求。概念和 index：缺概念报错，minimal 读 brief；index 必须有固定小节，缺了被拒；枚举表列固定，多一列被拒；依赖有环能检出，好输入无环；层从 foundation 开始，层顺序合法；瓶颈是 light-core，叶子是 hud；设计顺序 MVP 从 foundation 开始；优先级合法；verdict 为 reject 时阻断，concerns 继续，not assessed 归一化；index 里 not assessed 有说明；index 和 system GDD 的路径正确。原版 SKILL.md 的 description 没写什么时候用，我们在开头补了一句 “Use when …”（内容取自 skill 正文已经讲的），作者原句保留在后面；这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 搭配

- `ccgs-quick-design`：概念还没成形时先快速出设计
- `ccgs-balance-check`：系统拆完后检查数值平衡
- `ccgs-brainstorm`：没有概念文档时先生成概念
