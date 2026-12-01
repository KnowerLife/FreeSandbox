## 这个 skill 做什么

游戏摄像机的做法，和引擎无关：2D 跟随的死区、朝移动方向的前瞻、和帧率无关的指数平滑、限制在关卡范围内（关卡比屏幕小也不出错）；3D 第三人称环绕和碰撞拉近、第一人称俯仰限制；多目标取景（中心和缩放）；以及按“创伤值”衰减、可复现的屏幕震动。

## 什么时候用

- 做 2D 跟随摄像机
- 做第三人称环绕摄像机和碰撞
- 多人同屏取景和屏幕震动

## 怎么装

下载本页的 ZIP，把 `camera-systems/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/camera-systems/install.md

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`camera2d_follow.gd`、`camera3d_orbit.gd`、`first_person_look.gd`、`framing.gd`、`shake.gd` 都是纯数学，`main.gd` 画出关卡边界、角色、死区框、前瞻点和摄像机视野框。

## 我们怎么测的

总分 31/31。在 Godot 4.7.2 无头模式下跑 19 项检查：平滑在 30 帧和 120 帧下一秒后位置一致；死区内小幅移动摄像机不动，超出后才跟；视野不出关卡边界，关卡比视野小时居中；前瞻有缓动；环绕摄像机在背后、俯仰有限、撞墙时拉近、没撞时保持距离；第一人称俯仰有限；多目标取景中心和缩放正确；震动会衰减、同种子可复现、幅度不超上限。结果在 `gameskill/test-report.json`。

## 搭配

- `game-feel`：屏幕震动和手感
- `platformer`：跟随跳跃角色
- `godot-2d-movement`：角色移动
