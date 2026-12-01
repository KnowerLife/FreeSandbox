## 这个 skill 做什么

这个 skill 讲怎么把 Gaussian splat 场景重建为可编辑的 Blender 原生 Geometry Nodes 网格和 Shader Node 材质。它用 splat 做测量和视觉证据，交付原生源文件、参数和多视角对比。这是 agent 引导的实测流程，不是自动 splat-to-mesh 转换。

## 什么时候用

- 要把 splat 场景重建成可编辑的 Blender 节点场景
- 要按匹配相机做参考与 Blender 渲染的对比
- 要审计 blend 里是否真的存在程序化几何

## 怎么装

下载本页的 ZIP，把 `gaussian-splat-to-blender-nodes/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/gaussian-splat-to-blender-nodes/install.md

## 最小示例

`gameskill/examples/` 里是一个提灯蛾场景：`out/lantern_splat.ply` 是输入，`out/lantern_moth.blend` 是重建结果，`out/orbit_native/` 和 `out/comparison/` 是渲染与对比图，`tests/run_tests.py` 是检查。

## 我们怎么测的

总分 34/34。在 Blender 5.0+ 无头模式下跑 22 项检查：测试场景能构建并保存；`inspect_asset` 把 PLY 头解析为 binary_little_endian，识别 opacity/scale/rot/f_dc 字段，记录 sha256 和字节大小，并带只验证头部的免责声明；`cameras` 写出请求帧数的 orbit 清单，扫描相机在单位变换下与世界相机一致，收尾姿态不重复（loop 标志、位置不同），反射帧因行列式不为 +1 被拒绝；`projection_config` 能加载有效映射配置，object_id 超出 1..32766 被拒绝；`audit_blend` 让原生场景通过结构审计，移除并计数参考对象，移除后求值几何不变，清单列出三个带 GN 组的程序化宿主，且审计不保存 blend（mtime 不变）；`render_manifest` 把每个世界姿态渲染成 PNG，`render.json` 记录引擎和每视角 sha256；`starter.py` 模板在无扫描时也能无头运行并保存 .blend；`compare.py` 配对等尺寸帧并写出 `evidence.json`；程序化宿主求值出非空网格/实例（Lantern_Body 258 顶点 272 面，Moth_Body 24 顶点 12 面，Garden_Stone 0 顶点 0 面 14 个实例）；`GS_REFERENCE` 集合在渲染中隐藏。注意：`Material.use_nodes` 预计在 Blender 6.0 移除，会出现 ionWarning。结果在 `gameskill/test-report.json`。

## 搭配

- `video-to-blender`：从视频得到 splat 和相机，作为本 skill 的输入
- `blender-core`：Blender 场景、节点和渲染的基础操作
- `blender-export-pipelines`：把重建好的场景导出到其他格式
