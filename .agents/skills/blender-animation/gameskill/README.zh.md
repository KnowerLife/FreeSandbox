## 这个 skill 做什么

这个 skill 讲 Blender 5.2 里的动画：slotted/layered action 和 channelbag API、Python 打关键帧、F-curve、游戏循环、NLA 片段、pose library、用约束做 mocap/BVH 重定向、把控制 rig 烘焙到导出骨架、root motion、按片段导出。

## 什么时候用

- 在 Blender 里给角色或道具打关键帧、做循环动画
- 把控制 rig 烘焙成游戏骨架并按片段导出
- 导入 mocap 或 BVH 并重定向到目标 rig

## 怎么装

下载本页的 ZIP，把 `blender-animation/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/blender-animation/install.md

## 最小示例

`gameskill/examples/` 里用 `tests/build_scene.py` 建一个飞蛾 rig 和灯笼，`tests/run_tests.py` 跑检查，`tests/inspect.py` 打开烘焙后的 `out/baked.blend` 读 action，`tests/screenshot.py` 出截图。

## 我们怎么测的

总分 31/31。在 Blender 5.2 无头模式下跑 19 项检查：测试场景能建好并保存；`bake_action --list` 报出 Fly/Glide/LanternSway 及其 slots 和 fcurves；自烘焙每个片段返回一个烘焙 action；烘焙后的 .blend 能打开并报出 action；烘焙 action 带 fake user 能存活保存；场景是 30 fps；翅膀骨骼用 QUATERNION 旋转模式；Fly 首尾关键帧相同且标为 cyclic；每个烘焙 action 至少有一个 slot；烘焙 action 通过 channelbag 暴露 fcurves；Fly 烘焙范围覆盖 1..25；对象 action 能烘焙到 rig 上成为 RIG_Moth|LanternSway；每个片段一条静音的 CLIP_ NLA 轨道并引用烘焙 action；烘焙后目标约束被静音；`--follow` 返回 following=True 并清掉 action；`--root-motion xy` 报 root 携带位移；内置 Rigify 插件能启用或正常缺失。结果在 `gameskill/test-report.json`。

## 搭配

- `blender-character-rigging`：骨骼和 IK 在那边搭，这里只做动画
- `blender-export-pipelines`：FBX/glTF 导出设置交给它
- `godot-animation`：烘焙好的片段在引擎里播放
