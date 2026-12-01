## 这个 skill 做什么

让 AI 用 Godot 4.7 的 `CharacterBody2D` 写 2D 角色移动：平台跳跃（重力、跳跃、斜坡）、俯视角八方向移动、读取碰撞结果，以及土狼时间（刚离开平台边缘的一小段时间内仍可起跳）。

## 什么时候用

- 写 2D 玩家或敌人的移动控制器
- `move_and_slide()` 没反应、角色穿过地面、`is_on_floor()` 一直是 false
- 从 Godot 3 迁移，旧的 `move_and_slide(velocity)` 写法报错

## 怎么装

下载本页的 ZIP，把 `godot-2d-movement/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

ZIP 里的 `gameskill/examples/` 是一个 Godot 4.7 工程：方向键移动，空格跳，左边是平台角色，右边是俯视角角色。用 Godot 4.7 打开 `project.godot` 直接运行。

## 我们怎么测的

在 Godot 4.7.2 无头模式下跑 13 项检查：落地、按速度奔跑且没有被 delta 拖慢、松手减速停下、起跳、空中不能二段跳、土狼跳、俯视角斜向速度归一化等；再用 OpenGL 渲染一张截图。命令和结果都在 `gameskill/test-report.json`。

## 搭配

- `input-systems`：可重新绑定的按键和输入缓冲
- `physics-tuning`：手感参数、固定步长
- `game-feel` 和 GameSkill 的 hit-juice：落地和受击反馈
