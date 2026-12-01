## 这个 skill 做什么

pygame（pygame-ce）游戏的基本结构：初始化、事件、更新、绘制的主循环，按时间步长移动（并限制卡顿时的超大步长），Surface 和 Rect 绘制，键盘鼠标输入，Sprite 和 Group 的管理和碰撞，以及标题、游戏、结束几个画面状态。

## 什么时候用

- 用 Python 和 pygame 写小游戏
- 修 pygame 里移动速度随帧率变化的问题
- 用 Sprite 和 Group 做碰撞

## 怎么装

下载本页的 ZIP，把 `pygame-core/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/pygame-core/install.md

## 最小示例

`gameskill/examples/` 是一个 pygame-ce 小游戏：`game.py` 里提灯收集萤火虫（全部用形状画，没有素材文件），测试不需要真实窗口；`tests/run_tests.py` 是检查，`tests/screenshot.py` 渲染截图。

## 我们怎么测的

总分 29/29。在 Python 3.13 + pygame-ce 2.5.8（SDL 无窗口模式）下跑检查：30 帧和 120 帧一秒后移动距离一致；很小的步长不会被整数 Rect 吞掉（位置用浮点单独存）；卡顿时的超大步长被限制；斜向移动不会更快；QUIT 和 ESC 结束循环；通过 event.post 投递的事件会被处理；鼠标点击开始游戏；碰撞后萤火虫被收集，kill() 会从所有 Group 移除；收完进入结束画面；同种子结果一致；用了 convert_alpha()。结果在 `gameskill/test-report.json`。

## 搭配

- `game-feel`：手感和反馈
- `audio-design`：音效设计
- `input-systems`：输入映射
