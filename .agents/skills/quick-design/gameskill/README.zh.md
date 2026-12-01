## 这个 skill 做什么

这个 skill 处理小改动的轻量设计文档：调数值、小行为调整、给已有系统加小机制，以及一周内能做完的独立小系统。产出写到 `design/quick-specs/[name]-[date].md`，不写完整 GDD。改动太大时停下，转到 `/design-system`。

## 什么时候用

- 改动太小不值得写完整 GDD，但不写理由又说不清
- 调数值或平衡值，行为不变
- 给已有系统加 1-2 个新状态的小机制

## 怎么装

下载本页的 ZIP，把 `quick-design/` 整个文件夹放进项目的 `.claude/skills/`。这个 skill 一开始会运行 `.claude/hooks/yaml-helper.sh` 读项目配置，还会读 `.claude/docs/` 里的几份说明，所以要把 `quick-design/upstream-support/.claude/` 里的 `hooks/`、`docs/`合并到项目的 `.claude/` 里（ZIP 里带了这 2 个文件，都是原样）。不合并的话，开头那条命令会直接失败。它是为 Claude Code 写的（用到 `${CLAUDE_SKILL_DIR}` 和 Agent 子代理）；在 Codex、Cursor 里也要按同样的 `.claude/` 结构放。重启 agent。

## 最小示例

`gameskill/examples/` 里是 `quick_design.py` 和 `fixtures/` 下的几个 JSON 输入：调跳跃高度、加格挡弹反窗口、加昼夜小系统、跨系统改动、超过一周的改动。`tests/run_rules.py` 是检查，`tests/check_install.py` 查安装，`tests/card.py` 和 `tests/config.json` 是测试配置。

## 我们怎么测的

总分 49/49。在 bash 5.2 和 Python 3.13 下跑 36 项检查：frontmatter 的 name 和文件夹一致（quick-design），description 已设置且 119 字符，allowed-tools 列出 helper 调用且路径指向安装目录 `.claude/skills/quick-design/`，SKILL.md 引用的 references 文件都在（0 个引用，缺失 []），SKILL.md 有一条动态上下文命令；单独安装时该命令因 helper 缺失失败（exit 127），合并 upstream-support 后退出 0；没有 project.yaml 时回退到文档里的默认值，automation 默认 collaborative，workflow 默认 minimal，skill 读取的 `.claude/docs` 和 hooks 文件都在（1 个文件，缺失 []）。分类检查：调数值、加机制、新小系统分别归类正确，调数值带行为变化被拒，加机制要求 1 或 2 个状态，跨系统改动和超过一周的改动被重定向，一周上限生效，一周内的小系统可以完整走完。规格检查：三类规格都合法，缺章节被拒，缺 Motivation 章节被拒，新小系统必须有 JSON 数据，knob 行合法，knob 类别写错被拒，knob 默认值超出范围被拒，调数值映射在范围内通过、超出范围需要解释，规格路径是 kebab 加日期，上下文在没有 GDD 和索引时回退，上下文会点名之前的规格，fixtures 的预期和实际结果一致。原版 SKILL.md 的 description 没写什么时候用，我们在开头补了一句 “Use when …”（内容取自 skill 正文已经讲的），作者原句保留在后面；这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 搭配

- `ccgs-brainstorm`：先想清楚改动要解决什么问题
- `ccgs-prototype`：规格写完后做可玩原型验证
- `ccgs-balance-check`：Tuning 改动写完后核对数值范围
