## 这个 skill 做什么

这个 skill 编排关卡团队，按 team.size 决定实际启动哪些子代理：individual 只启动 level-designer，small 加 systems-designer、art-director、qa-tester，studio 再加 narrative-director、world-builder、accessibility-specialist。流程分 5 个阶段，每个阶段以 AskUserQuestion 决策点结束，最后把工作稿汇总成 design/levels/[level-name].md。

## 什么时候用

- 要为一个关卡或区域做完整设计（布局、叙事、美术、系统、测试）
- 想按 team.size 控制启动几个子代理
- 需要按 review_mode 和 automation 控制每步是否停下来问用户

## 怎么装

下载本页的 ZIP，把 `team-level/` 整个文件夹放进项目的 `.claude/skills/`。这个 skill 一开始会运行 `.claude/hooks/yaml-helper.sh` 读项目配置，还会读 `.claude/docs/` 里的几份说明，所以要把 `team-level/upstream-support/.claude/` 里的 `hooks/`、`docs/`和 `agents/`（这个 skill 要启动的子代理定义）合并到项目的 `.claude/` 里（ZIP 里带了这 11 个文件，都是原样）。不合并的话，开头那条命令会直接失败。它是为 Claude Code 写的（用到 `${CLAUDE_SKILL_DIR}` 和 Agent 子代理）；在 Codex、Cursor 里也要按同样的 `.claude/` 结构放。重启 agent。

## 最小示例

`gameskill/examples/` 里用 `team_level.py` 跑这个 skill 的规则，`fixtures/` 下有 `good_layout.md`、`good_studio_narrative.md`、`good_visual_direction.md` 和两个坏样例 `bad_layout_missing_heading.md`、`bad_layout_unresolved_adjacent.md`；检查在 `tests/run_rules.py`，配置在 `tests/config.json`。

## 我们怎么测的

总分 49/49。在 bash 5.2 和 Python 3.13 下跑 36 项检查：frontmatter 的 name 与文件夹一致（team-level），description 已设置且 151 字符未超 1024，allowed-tools 列出 helper 调用且路径模式指向安装目录 .claude/skills/team-level/，SKILL.md 引用的 references/*.md 都在（0 个引用，缺失 []），SKILL.md 只有一条动态上下文命令；单独安装时该命令因缺 helper 失败（exit 127），合并 upstream-support 后退出 0；没有 project.yaml 时回落到文档默认值，review_mode 默认 solo、automation 默认 collaborative、team.size 默认 individual；skill 读取的 .claude/docs 和 hooks 文件都在（3 个，缺失 []），要启动的 7 个子代理定义都已安装；team.size 三种取值分别只启动对应代理，individual 时非核心代理经核心代理转达，启动前会声明哪些代理不启动；5 个阶段顺序为 1 到 5，每个阶段都是 gate，collaborative 下等待确认、guided 下自动前进、autonomous 下记录 log_decision；非核心代理经核心代理路由，phase1 在 individual 下全部路由，phase2 在 individual 下启动 level-designer；--review 覆盖配置，配置默认值正确，美术步骤写到第 4 步路径；slugify 正确；好的叙事和布局样例通过，缺标题的坏布局被拒，未解决的相邻引用被报出、已解决的通过；空参数输出用法说明。原版 SKILL.md 的 description 没写什么时候用，我们在开头补了一句 “Use when …”（内容取自 skill 正文已经讲的），作者原句保留在后面；这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 搭配

- `level-design`：负责空间布局、节奏和遭遇设计
- `ccgs-map-systems`：负责地图系统和区域连接
- `ccgs-art-bible`：负责视觉主题、配色和光照
