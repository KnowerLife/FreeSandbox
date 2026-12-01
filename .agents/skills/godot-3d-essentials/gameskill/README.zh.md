## 这个 skill 做什么

这个 skill 讲 Godot 4.7 里搭一个能跑的 3D 场景：Node3D 的 Transform3D（位置、旋转、缩放），Camera3D 的 current 和 fov，DirectionalLight3D/OmniLight3D 灯光和阴影，WorldEnvironment 的天空、环境光、tonemap 和 glow，MeshInstance3D 上的 StandardMaterial3D，以及用 GridMap 摆方块关卡。

## 什么时候用

- 在 Godot 项目里新建或修一个 3D 场景
- 放相机、加灯光、配 WorldEnvironment 和后期
- 给 MeshInstance3D 指定材质，或用 GridMap 搭关卡

## 怎么装

下载本页的 ZIP，把 `godot-3d-essentials/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/godot-3d-essentials/install.md

## 最小示例

`gameskill/examples/` 是一个 3D 小场景：`main.gd` 和 `main.tscn` 搭场景，`player_body.gd` 是玩家，`ray_probe.gd` 向下打射线测地面，`scene_builder.gd` 用代码加太阳、环境和材质；`tests/run_tests.gd` 是检查，`tests/screenshot.gd` 出截图。

## 我们怎么测的

总分 31/31。在 Godot 4.7.2 无头模式下跑 19 项检查：设 global_position 后读回一致；rotate_y 90 度后 -Z 朝向 -X；look_at 朝向目标；look_at 目标与自身同位置时不报错；太阳节点被加进场景且 shadow_enabled 为真；Environment 的 background_mode 是天空、tonemap 是 filmic、glow 打开；material_override 已设置，albedo 和 emission 颜色对；相机 current 为真；跟随相机每帧向目标位置靠近；玩家落到地面上，y 接近地面顶部；向下射线打到地面，命中点接近地面顶部；相机在场景树里是 current。审查时修了两处：节点在第一帧之前还不在场景树里，测试先等一帧再读全局坐标；向下的射线会先打到站在原点的玩家，改成排除玩家再测地面。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

GodotPrompter kit 是站内的大合集，59 个 skill，里面有一个 3d-essentials；这个是另一位作者的单 skill 独立安装，篇幅更短，只针对 Godot 4.7。

## 搭配

- `camera-systems`：第三人称环绕和第一人称视角的相机 rig
- `fps-shooter`：把 3D 移动、输入和 AI 组成完整射击游戏
- `godot-prompter`：托管的大合集，里面也有 3d-essentials
