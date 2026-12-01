## 这个 skill 做什么

这个 skill 讲怎么用 Python 在 Blender 里搭程序化节点系统：Geometry Nodes 生成器和修改器、Shader Node 材质、模拟区和重复区、解析式动画、合成器效果。节点组要命名清楚、可读，暴露少量美术控制项，并且能在新的输入几何上工作。附带 nodekit（图构建和检查工具）、测试过的 NK 节点组库、模板和检查脚本。

## 什么时候用

- 用户要一个 Geometry Nodes 设置或程序化资产/生成器
- 用户要写 bpy 脚本创建节点树、节点材质或节点效果
- 用户要把参考图、视频或描述重建成可编辑的节点系统

## 怎么装

下载本页的 ZIP，把 `procedural-blender-nodes/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/video-to-blender/install.md

## 最小示例

`gameskill/examples/` 是一个提灯小径生成器：`lantern_path.py` 用 nodekit 搭节点组并保存 `out/lantern_path.blend`，`tests/run_tests.py` 跑检查，`tests/screenshot.py` 出图，`tests/probe.py` 探测修改器输入。输出在 `out/` 下，包括 `out/docs/GRAPH.md`、`out/docs/CONTROLS.md`、`out/sweep.mp4` 和 `out/validate/report.json`。

## 我们怎么测的

总分 30/30。在 Blender 5.2 无头模式下跑 18 项检查：`nodes_tools search` 能把 lamp posts 排到 NK Curve Samples 组；`nodes_tools index --check` 确认 library-index.md 是最新的；`nodes_tools check` 确认库里每个组都能在 Blender 里构建，0 个问题；构建脚本能跑并保存 .blend（STATS verts 1796 faces 2000 warnings []）；生成器求值出真实几何且没有节点警告；`nodekit lint`（check_groups）在我们的组里 0 个问题；修改器按名字暴露 Path、Spacing、Stones Per Gap 等输入；Spacing 是真控制项（密 3876 面、默认 2000 面、疏 1000 面）；Stones Per Gap 设 0 时踏步石消失（1440 面）；换成一条直线新输入路径也能跑且无警告（1164 面，[]）；重新打开保存的文件后 lint 仍然干净；重建两次得到相同的图 dump（确定性）；`validate.py` 报告 FAILURES 0；`validate.py` 在 Lantern Path 对象上看到 0 个警告；`render.py` 写出静帧；`sweep.py` 渲染 Spacing 扫描；`graph_doc.py` 写出 GRAPH.md 和 CONTROLS.md（3 个面板，层级里 2 个组）；`video.py assemble` 生成 mp4。结果在 `gameskill/test-report.json`。

## 搭配

- `blender-core`：基础建模和场景操作
- `procedural-lowpoly-building`：低多边形建筑的程序化生成
- `blender-export-pipelines`：导出和管线设置
