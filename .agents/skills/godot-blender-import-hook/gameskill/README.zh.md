## 这个 skill 做什么

GameSkill 原创（MIT）。把游戏标签从 Blender 带到 Godot 4：在 Blender 里用自定义属性设置 collider、group 或 remove，无界面导出 GLB（标签作为 glTF extras），Godot 的导入后脚本在每次导入时自动加 StaticBody3D 碰撞体、持久分组，并删掉辅助物体，重新导入也不会丢。附带 Blender 导出脚本、EditorScenePostImport 钩子、安装器和无界面检查。

## 什么时候用

- Blender 做的关卡和道具在 Godot 里需要碰撞体、分组或清理
- 导入后手工修的东西每次重新导入都丢
- agent 在 Blender 里搭场景，需要不点编辑器就能在 Godot 里用

## 怎么装

下载本页的 ZIP，把 `godot-blender-import-hook/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。需要 Python 3、用于导出的 Blender 4.2 以上和用于导入与检查的 Godot 4.2 以上。

## 最小示例

1. `blender -b --factory-startup --python blender/export_tagged.py -- --demo --out example/project/assets/potting-shed.glb`
2. `python3 tools/hook.py install example/project`
3. `python3 tools/hook.py check example/project res://assets/potting-shed.glb --godot "$GODOT" --collider ShedFloor=box --removed LayoutGuide --group Lantern=lights`，全部 PASS。

## 我们怎么测的

示例是我们自己做的「园艺小屋」：地板、两面墙、工作台、一盏灯和一张布局参考面，每个都打了标签。`test/run_tests.py` 共 11 项检查，用 Blender 5.2.3 和 Godot 4.7.2 跑：Blender 无界面导出带 extras 的 GLB；安装器设置默认导入脚本且可重复运行；Godot 导入后 4 个碰撞体类型正确、参考面被删除、3 个分组都在（10/10）；没装钩子时检查失败并给出修法；已经导入过的 GLB 也能被指向钩子并通过；未知的碰撞体标签会被报告；已有其他导入脚本时不加 `--force` 拒绝覆盖，加了干净替换。截图是 Godot 渲染的导入结果，碰撞体用绿色显示。结果在 `gameskill/test-report.json`。

## 致谢

"在 Godot 导入时做 Blender 后处理"的思路来自 X 上 @ashlee3dee 的帖子（只放链接，没有使用任何代码或文字）。代码、示例和文字都是我们自己的。

## 搭配

- `glb-godot-acceptance`：检查模型是否能用于游戏
- `blender-export-pipelines`：Blender 到各引擎的导出设置
- `godot4-guard`：Godot 4 代码守卫
