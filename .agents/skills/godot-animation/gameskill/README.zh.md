## 这个 skill 做什么

这个 skill 讲 Godot 4.7 里三种动画方式：AnimationPlayer 做关键帧片段（含 Call Method 轨道），AnimationTree 用状态机和混合空间做角色动画，Tween 用 create_tween() 做短的程序化或 UI 补间。也讲 sprite sheet 动画和从代码驱动状态切换。

## 什么时候用

- 在 .tscn 里用 AnimationPlayer 或 AnimationTree 节点
- 混合角色的 idle/run/jump 状态
- 用代码 create_tween() 做 UI 弹出、淡入淡出

## 怎么装

下载本页的 ZIP，把 `godot-animation/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/godot-animation/install.md

## 最小示例

`gameskill/examples/` 里 `clip_player.gd` 用 AnimationPlayer 播一个带 Call Method 轨道的片段，`state_tree.gd` 用 AnimationTree 状态机在 run 和 jump 间 travel，`tween_kit.gd` 用 Tween 并行改 scale 和 modulate:a。`main.tscn` 和 `main.gd` 把它们装起来，`tests/run_tests.gd` 跑检查，`tests/screenshot.gd` 出截图。

## 我们怎么测的

总分 31/31。在 Godot 4.7.2 无头模式下跑 19 项检查：AnimationPlayer 就绪、片段里有 swing 动画、正在播放，起始/中间/结束三个关键帧的值都对；Call Method 轨道真的触发了方法；AnimationTree 处于 active、anim_player 路径已设，travel 到 run 和 jump 都生效；Tween 创建成功，并行的 scale 和 modulate:a 都从 0 开始，最后 scale 和 alpha 都到目标值；再次 create_tween() 会杀掉上一个 tween，新 tween 有效；只改 modulate:a 时 scale 保持不变。审查时修了三处：方法轨道的路径是相对 AnimationPlayer 的 root_node 的，初稿指错了节点，方法从不触发；AnimationTree 要先进场景树才能设 anim_player 路径；方法轨道要用 advance() 播过关键帧，seek() 会跳过。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

GodotPrompter 的 kit 把 animation-system 和 tween-animation 分成两个技能；这个是一个独立的单技能，在一个文件里同时讲 AnimationPlayer、AnimationTree 和 Tween。

## 搭配

- `godot-nodes-scenes`：动画节点要放进 .tscn 场景里
- `game-feel`：动画节奏影响手感
- `godot-prompter`：需要整套提示词时用它
