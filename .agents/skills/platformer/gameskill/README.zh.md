## 这个 skill 做什么

2D 平台跳跃的操作手感：由跳跃高度和到顶时间推出重力和起跳速度、下落时加重重力、顶点附近减轻重力、土狼时间（离开平台后的短暂可跳窗口）、跳跃缓冲、松键截短跳跃、贴墙下滑和蹬墙跳，以及危险区重生。

## 什么时候用

- 调平台跳跃的手感
- 加土狼时间、跳跃缓冲和可变跳高
- 做贴墙下滑和蹬墙跳

## 怎么装

下载本页的 ZIP，把 `platformer/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/platformer/install.md

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`player.gd` 是 CharacterBody2D 控制器（`step()` 方法可以直接驱动，测试不依赖输入单例），`hazard.gd` 是危险区，`main.gd` 画出地面、墙和跳跃弧线。

## 我们怎么测的

总分 31/31。在 Godot 4.7.2 无头模式、60 Hz 物理下跑 19 项检查：重力和起跳速度符合公式，实测跳高接近设计值；松键的小跳比满跳低；走出平台边缘后的 0.1 秒内还能跳，超过窗口就不能；落地前按跳会在落地时起跳；贴墙下滑限制下落速度；蹬墙跳往墙的反方向弹出；同样 0.05 秒的输入，在 60 Hz 和 20 Hz 下加速到同一速度。初稿里的土狼时间和帧率测试写错了（角色根本没离开平台），我们重写了这两项。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-2d-movement`：Godot 2D 移动的基础
- `level-design`：按跳跃参数排平台间距
- `game-feel`：落地和跳跃的反馈
