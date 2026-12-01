## 这个 skill 做什么

这个 skill 讲 Godot 4.7 里 2D 和 3D 的物理体和检测：RigidBody、StaticBody、Area、CharacterBody 怎么选，碰撞层和遮罩怎么配，接触和重叠信号怎么接，射线怎么打（RayCast 节点和直接空间查询）。3D 项目还要先确认跑的是 Jolt Physics 还是 GodotPhysics3D。

## 什么时候用

- 配碰撞层和遮罩，搞不清谁该撞谁
- 用 Area2D/Area3D 做触发区或受击框
- 给 RigidBody 加力或冲量，或者打射线做视线、地面检测

## 怎么装

下载本页的 ZIP，把 `godot-physics/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/godot-physics/install.md

## 最小示例

`gameskill/examples/` 里是一个 2D 小场景：`main.gd` 和 `main.tscn` 放玩家、地面、墙和道具，`physics_world.gd` 管物理设置，`tests/run_tests.gd` 是检查，`tests/screenshot.gd` 出截图。

## 我们怎么测的

总分 30/30。在 Godot 4.7.2 无头模式下跑 18 项检查：玩家在 layer 1、遮罩扫世界层和原始层；墙在墙层且不扫玩家；道具带碰撞形状，会下落并落地；加冲量后速度改变；玩家站在地面上；射线打到地面且碰撞体是地面，遮罩能过滤掉不该打的东西；点查询能打到墙；Area 的 body_entered 会触发且 monitoring 开着；道具开了 CCD；射线排除自身。审查时去掉了初稿给静态地面和墙设的检测遮罩（静态体不需要检测别人），并修了射线排除自身的写法。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

GodotPrompter 的 kit 里包含 physics-system，范围更宽；站内的 physics-tuning 是引擎无关的手感调参。这个 skill 只讲 Godot 的物理体类型、层和遮罩、以及射线和重叠查询。

## 搭配

- `physics-tuning`：调手感，时间步、质量、抖动
- `godot-2d-movement`：CharacterBody2D 的 move_and_slide 控制器
- `godot-prompter`：它的 kit 里带 physics-system，可对照
