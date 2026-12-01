## 这个 skill 做什么

让 agent 按一个站得住的顺序做 Godot 4 游戏：先建参考图文件夹和风格 JSON，再做灰盒，然后一个提示只加一个机制，每个机制一个脚本、一组无界面试玩测试，加新机制前重跑之前所有测试。附带模板、参考文件夹和项目结构的检查器，以及一个测过的 2D 示例（跑跳，再加滑翔过坑），它的测试能抓到坏掉的机制。

## 什么时候用

- 用 agent 开始做 Godot 游戏，希望每一步都被证明后再往下做
- 加了新机制，旧机制却悄悄坏了
- 手里有一堆参考图，想让 agent 按它搭出世界

## 怎么装

下载本页 ZIP，把 `godot-one-mechanic/` 放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/godot-one-mechanic/install.md

## 最小示例

「悬崖滑翔」灰盒：机制 1 跑和跳，机制 2 下落时按住跳跃滑翔。300 像素的坑，普通跳过不去，滑翔能过去；还有参考图文件夹（代码画的调色板和轮廓草图）和写好的 `style.json`。

## 我们怎么测的

在 Godot 4.7.2 无界面模式下跑 14 项试玩测试（机制 1、机制 2、打开机制 2 后重跑机制 1）；检查参考文件夹和项目结构的规则；再做两个坏掉的副本：太弱的滑翔被「滑翔过坑」测试抓到，上升也被限速的滑翔只在重跑机制 1 时暴露。最后用 xvfb 截图。结果在 `gameskill/test-report.json`。

## 搭配

- `glb-godot-acceptance`：上美术时检查 3D 模型
- `game-feel`：机制稳定后调手感
- `style-cards`：把风格写成可检查的限制
