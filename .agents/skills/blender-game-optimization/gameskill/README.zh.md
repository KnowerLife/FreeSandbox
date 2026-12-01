## 这个 skill 做什么

让 AI 把 Blender 资产压到实时引擎的预算里：按平台（手机、Roblox、网页、VR、主机/PC）看三角面、材质、贴图和骨骼预算，清理网格，按「视觉损失最小」的顺序减面，生成 LOD 链，减少 draw call（合并材质、图集、trim sheet），估算贴图显存。自带两个脚本：`scripts/mesh_stats.py` 出预算报告，`scripts/make_lods.py` 生成 LOD1–LOD3。

## 什么时候用

- 资产太重、导出前想对照某个平台的预算
- 要给模型做 LOD 链
- 想知道一个资产会有几个 draw call、占多少贴图显存

## 怎么装

下载本页的 ZIP，把 `blender-game-optimization/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

ZIP 里的 `gameskill/examples/tests/build_scene.py` 用代码在 Blender 5.2 里搭一个原创场景：一根带灯罩的灯柱（3 个材质、一张 2k 和一张 1k 贴图，故意留了重复顶点和散点）、一个带未应用细分修改器的箱子、一只带 80 根骨骼的小怪物。然后照 skill 的步骤跑 `blender -b scene.blend -P scripts/mesh_stats.py -- --objects SM_LanternPost --budget mobile` 和 `scripts/make_lods.py -- --objects SM_LanternPost --cleanup --rename`。SKILL.md 里提到的 `blender-core`、`blender-asset-qa` 是同一作者的其他 skill。

## 我们怎么测的

在 Blender 5.2.3 LTS 后台模式下原样运行 skill 自带的两个脚本，共 13 项检查：三角面数和我们在 Blender 里自己数的完全一致、draw call 按材质槽计、2k 贴图 21.3 MB / 1k 贴图 5.3 MB（和 skill 表格一致）、手机预算标出材质和超过 1024 的贴图、网页预算只标材质、有骨骼修改器时识别为角色并标出 80 > 75 根骨骼、未应用的修改器计入面数、清理正好删掉 26 个点（10 个散点 + 16 个重复点）、LOD1–3 的面数约为 50% / 25% / 12.5%、LOD 隐藏、材质和包围盒不变、自定义比例可用、找不到物体时干净地报错；再用 Workbench 渲染 LOD0–LOD3 对比图。结果在 `gameskill/test-report.json`。

## AI 生成模型怎么减面

1. 先 `mesh_stats.py --budget <平台>` 看超了多少；
2. 一律带 `--cleanup`：生成模型常是没焊接的三角形，不焊接就减面会出破洞；
3. 比例 = 目标面数 ÷ 当前面数，一次到位，例如 2 万 ÷ 131 万 ≈ 0.015；
4. 减完对照原模型检查包围盒和表面偏差，再看一眼剪影。

## 搭配

- `blender-export-pipelines`：减完面后按引擎导出
- `multiview-to-web-3d-asset`：AI 生成的模型先减面再上网页
- `steam-launch-check`：上线前检查性能和包体
