## 这个 skill 做什么

这个 skill 覆盖关卡设计里的遭遇规划：每个战斗遭遇要有进入阅读时间、至少两种战术路线和退路；节奏曲线要和实测时间对得上；灰盒签核之前不做美术；关键路径要能走通。

## 什么时候用

- 设计遭遇空间或关卡布局
- 排节奏曲线、检查紧张和释放的分布
- 在灰盒阶段评审关卡，决定能不能开始做美术

## 怎么装

下载本页的 ZIP，把 `level-design-encounters/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/level-design-encounters/install.md

## 最小示例

`gameskill/examples/` 里有一个提灯蛾的遭遇计划：`fixtures/good_lantern_moth.json` 是合格样例，`fixtures/bad_*.json` 分别缺退路、美术先于灰盒、节奏漂移、死路没标记；`level_design.py` 是检查逻辑，`tests/run_rules.py` 跑检查。

## 我们怎么测的

总分 36/36。在 Python 3.13 下跑 24 项检查：先确认计划里必需的段落和遭遇字段都在，缺段落能被检出；战斗遭遇必须有退路、至少两种战术路线和最短阅读时间，非战斗遭遇豁免；灰盒没签核时挡住美术，签核后放行；节奏时间和实测偏差在 20% 以内，超过被拒，正好在边界上通过，缺时间数据被拒；观察记录里两种路线算通过，只有一种被拒；关键路径可达，死路没标记被拒，不可达节点被拒，连到未知节点的边被拒；合格计划通过，缺退路、美术先于灰盒、节奏漂移、死路没标记这四份坏计划分别被拒。站内已经有一个同名的 `level-design`（另一个作者），两个同名 skill 放进同一个 skills 文件夹会冲突，所以这份把 SKILL.md 的 name 改成 `level-design-encounters`，和文件夹一致；正文没改。这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

hosted 的 `level-design`（awesome-gamedev-agent-skills）讲的是从 blockout 到成品的关卡手艺，包括度量、动线和门控；这个 skill 是遭遇计划清单，带灰盒签核门、20% 节奏容差和可达性检查，作者也不同。

## 搭配

- `level-design`：做从 blockout 到成品的关卡手艺，这里只做遭遇计划检查
- `ccgs-team-level`：团队协作的关卡流程
- `game-design-gdd`：把计划写进 GDD 文档
