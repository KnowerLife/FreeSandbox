## 这个 skill 做什么

这是 Ludra 引擎作者写的 skill。Ludra 是给 agent 用的游戏引擎：游戏就是普通 JSON（场景由实体和组件组成），每一步都有能读输出的命令：check 校验、play 无头模拟并打印时间线和 ASCII 地图、截图看画面、test 跑测试、review 找出让游戏显得没做完的地方。skill 教 agent 用这个循环做平台跳跃、俯视角、打砖块、物理游戏，并附一份讲关卡设计和手感的 DESIGN.md。

## 什么时候用

- 要让 agent 做一个能玩的 2D 或简单 3D 小游戏，并且证明它能通关
- 要做平台跳跃、俯视角冒险、打砖块或物理解谜这类小游戏
- 项目里已经有 ludra.json，要改、修或打磨这个游戏

## 怎么装

下载本页的 ZIP，把 `make-2d-platformer-games/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/ludra/install.md

## 最小示例

`gameskill/examples/moth-rooftops/` 是我们自己设计的关卡 Moth Rooftops：灯蛾在屋顶上收集三颗火星，跳过缺口，经过路灯存档点，踩掉乌鸦，最后到达终点灯。`tests/setup.sh` 用 Ludra 的 platformer 模板建项目，换上我们的场景和测试；`tests/run_tests.py` 依次跑 check、play、test、review 和截图。

## 我们怎么测的

总分 32/32。按 SKILL.md 的循环用 Ludra CLI 跑我们自己的关卡：DESIGN.md 和 SKILL.md 一起发布；check 通过我们的场景，改坏的副本会报出 JSON 路径和 fix 提示；play 打印时间线、事件和 ASCII 地图，按我们的路线依次收集火星、经过存档点、踩掉乌鸦、到达终点，得分 4、零死亡；test 跑我们写的 6 个测试全部通过；review 会指出没有音乐、没有反馈的草稿，完成版没有任何问题；play 在无头 Chrome 里截出 4 帧画面；blocks、add 和 components 命令都能用。上游 SKILL.md 的 description 里有冒号（“any genre: 3D platformers”），严格的 YAML 解析器（比如 GitHub Copilot）会读不出来，我们只给它加了双引号，文字没改。改动写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 搭配

- `platformer`：平台跳跃的通用设计要点，可以对照 Ludra 的实现
- `game-feel`：手感和反馈，配合 review 的建议
- `level-design-encounters`：关卡和遭遇设计
