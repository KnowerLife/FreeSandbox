# Godot 的 Blender 导入钩子

GameSkill 原创（MIT）。模块：引擎基础 · 入门。

在导入后的场景里手工改的东西，下次重新导入 .glb 就没了。Godot 的办法是导入后脚本（post-import script）；Blender 的自定义属性会作为 glTF extras 跟着 GLB 走。这个 skill 把两者接起来：美术在 Blender 里打标签，导出是一条无界面命令，Godot 每次导入都自动加碰撞体、分组和清理。

![导入后的园艺小屋，碰撞体用绿色显示](shots/potting-shed.png)

## 标签（Blender：物体属性 > 自定义属性）
| 属性 | 值 | Godot 结果 |
| --- | --- | --- |
| `collider` | `box` | StaticBody3D + 按网格包围盒大小的 BoxShape3D（地板、箱子） |
| `collider` | `convex` | ConvexPolygonShape3D（会动或被物理物体撞的道具） |
| `collider` | `trimesh` | ConcavePolygonShape3D（只用于静态关卡几何） |
| `group` | `lights` 或 `lights,interactable` | 持久分组，保存在场景里（`get_tree().get_nodes_in_group`） |
| `remove` | `1` | 导入时删除（布局参考线、参考平面） |

## 步骤
```bash
# 1. 在 Blender 里无界面导出（应用旋转/缩放、Y 朝上、应用修改器、带 extras）
blender -b level.blend --python blender/export_tagged.py -- --out /path/to/project/assets/level.glb
# 2. 每个项目一次：把钩子设为默认的场景导入脚本
python3 tools/hook.py install /path/to/project
# 3. 验证：无界面导入并逐个检查标签
python3 tools/hook.py check /path/to/project res://assets/level.glb --godot "$GODOT" \
    --collider Floor=box --collider Crate=convex --removed LayoutGuide --group Lamp=lights
```
钩子运行且每项预期都满足时 `check` 返回 0；有失败返回 1，每项附 `fix:`；跑不起来返回 2。`install` 之后编辑器获得焦点时会重新导入；之前已导入的文件也会指向这个钩子。

## 规则
- `trimesh` 只给永远不动的东西；运动中会被 RigidBody 撞到的用 `convex` 或 `box`。
- 标签打在物体上，不是网格数据上；物体名按游戏代码要用的来起。
- 用 `export_tagged.py` 导出（或在 glTF 导出器里勾选 Include > Custom Properties）；没有 extras 钩子什么也看不到。
- 项目已经有默认场景导入脚本时 `install` 会停下：把两个合并，或用 `--force` 替换。
- 在编辑器里设置 Blender 路径后，Godot 可以直接导入 `.blend`，钩子对它同样有效；但本 skill 测试的是 GLB 这条路。

## 自检
- `hook.py check` 对每个打了标签的物体都输出 PASS，POST_IMPORT 行里 `problems=0`
- 重新导入（删掉 `.godot/imported` 或点 Reimport）结果一样
- 导入后的场景里没有手工修改；改动都在 Blender 标签或钩子里

## 文件
- `blender/export_tagged.py` 无界面导出（`--demo`：我们的园艺小屋）
- `godot/post_import.gd` EditorScenePostImport 钩子（每个文件打印一行 `POST_IMPORT`）
- `tools/hook.py` 安装和检查；`example/project/` 一个带小屋 GLB 的空 Godot 4 项目
- `test/run_tests.py` 在 Blender 5.2.3 和 Godot 4.7.2 上的 11 项检查；`test/shot_scene.gd` 截图
