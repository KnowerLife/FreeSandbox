## 这个 skill 做什么

这个 skill 讲视觉小说的类型层：分支脚本的数据模型、路线和 flag、文本框与选项的呈现，以及存档、回滚、已读跳过、自动前进和 backlog 这些阅读便利功能。它不重讲对话引擎和 UI 节点，而是组合 `dialogue-systems`、`game-ui-ux`、`save-systems` 等 skill。

## 什么时候用

- 游戏主要是读分支文本，带立绘和背景：视觉小说、恋爱模拟、分支互动小说
- 设计选项和路线结构、剧情 flag，或让后面的台词和选项读取之前的决定
- 要做存档、回滚、backlog、跳过已读、自动前进这些阅读便利功能

## 怎么装

下载本页的 ZIP，把 `visual-novel/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/visual-novel/install.md

## 最小示例

`gameskill/examples/` 是一个 Godot 视觉小说小例子：`vn.gd` 是脚本模型和阅读状态，`main.gd` 和 `main.tscn` 是文本框、选项和 backlog 的界面，`tests/run_tests.gd` 是检查，`tests/screenshot.gd` 渲染截图。

## 我们怎么测的

总分 33/33。在 Godot 4.7.2 无头模式下跑 21 项检查：脚本能解析，开局停在第一行；打字机效果先只显示一部分，按键后整行显示完；一行显示完才进 backlog，已读文本被记录；推进一行，行没显示完时先补全再推进；选项列出可选分支，选中后设置 flag 并跳到目标行；回滚恢复上一行的位置和状态，没有可回滚内容时不出错；存档再读档恢复脚本位置和变量；跳过只快进已读文本，遇到未读文本停下；backlog 有长度上限；被 flag 锁住的选项不出现；flag 分支能走到对应内容；最后能走到结局。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

站内的 dialogue-systems 是对话引擎，管台词、分支和条件；这个 skill 是视觉小说的类型层，管脚本格式、路线、回滚、跳过已读和 backlog。引擎本身不重讲，这里只定义脚本模型和阅读便利功能。

## 搭配

- `dialogue-systems`：分支脚本引擎，负责台词、条件和变量
- `save-systems`：存档槽、已读数据和设置
- `ccgs-localize`：文本放数据里，留好本地化路径
