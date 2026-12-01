## 这个 skill 做什么

这个 skill 把 GAME_DESIGN 转成 ART_DIRECTION：定义可辨识的视觉身份、服务玩法的视听反馈和关键游戏时刻。它只定方向，不写资产规格、渲染库或供应商参数。

## 什么时候用

- 要判断游戏应该长什么样
- 要制定游戏美术方向
- 要把 GAME_DESIGN 落成 ART_DIRECTION

## 怎么装

下载本页的 ZIP，把 `game-art-direction/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/novel-to-game-art-direction/install.md

## 最小示例

`gameskill/examples/` 里有一份提灯与飞蛾的样例方向 `fixtures/good_lantern_moth.md`，还有几份故意写坏的样例（缺章节、只靠颜色、没有低动效）。`art_direction.py` 是规则实现，`tests/run_rules.py` 跑检查。

## 我们怎么测的

总分 34/34。在 Python 3.13 下跑 22 项检查：缺输入时拒绝、输入齐全时通过、没有回退方案时拦住；好样例通过，缺章节的样例被拒；字段齐全，targetFinish 合法值通过、非法值被拒；叙事层需要说明时缺了被拒、写全了通过；只靠颜色区分状态的被拒；没有低动效表达的被拒；剧透、承诺、缩小字号、固定视频这几种写法被拒；有语音时必须保留字幕/静音路径；目标图开关关闭和打开两种情况都测，好目标图通过，概念海报式的目标图被拒；最后检查产物路径是 `design/ART_DIRECTION.md`。结果在 `gameskill/test-report.json`。

## 搭配

- `novel-to-game-world-design`：世界语法和场景设定先定，美术方向再定镜头和识别锚点
- `ccgs-art-bible`：方向定完后展开成可执行的画风规范
- `create-game-assets`：方向里的必需与可降级资产交给构建阶段生产
