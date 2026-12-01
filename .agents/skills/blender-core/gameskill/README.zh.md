## 这个 skill 做什么

这个 skill 是 Blender 5.2+ 任务的基础层：用 MCP 或命令行无头模式跑 bpy，处理 context override、按 type 找节点、枚举取值、5.x API 变化和结果验证。它本身不做具体建模或导出，而是把任务分给专门的 blender-* skill。

## 什么时候用

- 第一次在会话里驱动 Blender 或 bpy
- 无头跑 .blend 脚本、读场景数据
- 遇到 5.x API 报错（AttributeError、KeyError）需要查迁移表

## 怎么装

下载本页的 ZIP，把 `blender-core/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/blender-core/install.md

## 最小示例

`gameskill/examples/` 里 `tests/build_scene.py` 用数据 API 建一个提灯蛾场景并存成 `out/lantern_moth.blend`，`tests/inspect.py` 读回场景，`tests/run_tests.py` 跑检查，`tests/screenshot.py` 出截图；`out/` 下还有几个 `probe_*.py` 探针脚本。

## 我们怎么测的

总分 33/33。在 Blender 5.2.3 LTS 无头模式下跑检查：`build_scene.py` 用数据 API（不用 operator 建网格）写出 .blend；单位是 metric、scale_length 1.0；有显式 SM_/RIG_/CAM_ 命名；CHR_Moth 和 PROP_Garden 两个集合装对了对象；蛾身是带三角面和材质的真网格；花园石头在源文件里是非均匀缩放（需要 transform_apply）；身体挂在 RIG_Moth 下，有 ARMATURE 修改器和 body 顶点组；RIG_Moth 有 root 和 body 两根骨骼（用骨骼集合，不用骨骼层）；提灯 action 通过 channelbag 有 location fcurve（5.x action slot）；帧范围 1-60、24 fps；`env_report.py` 返回 ok JSON，含版本、引擎、单位、对象和数据计数；`run_in_blender.py --expr` 能打印版本，也能跑 `env_report.py` 并转发 JSON；`_bpyx.set_enum` 能设动态枚举，坏值会报错并列出合法值；temp_override 下 modifier_apply 返回 FINISHED 且三角面数增加；`save_as_mainfile(copy=True)` 写出备份，`//` 能被 abspath 解析；后台 `gpu.init()` 可用且 bgl 已不存在；rigify 能启用或优雅回退；最后确认存出的 .blend 存在且非零。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

托管版 `blender-export-pipelines` 和 `blender-game-optimization` 来自同一个仓库，各自只做一件事。这个 skill 是底座：负责无头跑 bpy、`_bpyx` 辅助函数、`env_report` 和 Blender 5.x API 变化，具体任务再交给专门的 skill。

## 搭配

- `blender-export-pipelines`：导出 glTF/FBX/USD 到各引擎
- `blender-asset-qa`：交付前检查网格和资产
- `blender-addon-development`：写 add-on 和扩展
