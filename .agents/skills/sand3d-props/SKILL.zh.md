# sand3d 道具（会动的游戏道具，用代码建模）

GameSkill 原创（MIT），内置 sand3d 1.6.3（Apache-2.0，原样附带）。模块：**美术与素材** · 级别：**进阶**。

sand3d（Sandflow）是一套写给大模型的建模词汇：一个道具就是一小段 Python 程序，由命名的零件、编辑和关节组成，运行在 Blender 的 `bpy` 之上，默认毫米，结果可重复。本 skill 把库原样放在 `vendor/sand3d/`，附带一个在无界面 Blender 里构建、不用安装任何东西的运行器，以及一个 GLB 检查工具。

## 步骤
1. 先读 `references/sand3d-api.md`（完整 API，约 3,600 token）和 `references/sand3d-guidelines.md`。写 `import sand3d as s3d`。
2. 写一个函数，在静止状态下建好道具并返回 `s3d.assembly(...)`；每个零件都命名；先摆放零件，再声明关节（铰链、滑轨、旋转），给出范围。
3. 构建：`python3 tools/s3d.py build my_prop.py:prop --out out/prop.glb --render out/prop.png --twice`。构建报错、网格有开口边、两次构建结果不同都会失败。
4. 看渲染图，再检查游戏要加载的 GLB：`python3 tools/glbcheck.py out/prop.glb --expect-joint lid_hinge=revolute --size 0.74,0.474,0.61 --max-tris 2000`。
5. 需要时用 `--also out/prop.urdf`（或 `.usda`、`.obj`、`.stl`）同时导出。

## 规则
- 用真实尺寸；把期望尺寸交给 glbcheck。
- 每个会动的零件都有带范围的关节；摆姿势不能超出范围（超出会构建失败）。
- 检查里写上三角面预算。
- 只做原创道具，不复刻任何现有游戏、电影或品牌里的东西。

## 示例
`example/supply_chest.py`：为一个原创俯视角生存游戏做的补给箱：带抽屉槽的底座、加金属箍的箱体、后铰链的圆角箱盖（0-110 度）、单独铰链的搭扣，以及可拉出 0-260 毫米的抽屉。`chest_open()` 把它摆成打开状态。`example/broken_pose.py` 故意把箱盖开过头，用来测试报错。

## 引擎
GLB 是 Y 轴向上、单位米；每个关节是一个空节点，`extras.s3d_joint` 里有名字、类型、轴和范围。Godot 把 extras 存为节点元数据。可搭配 `godot-blender-import-hook`（碰撞体）和 `glb-godot-acceptance`（落地测试）。

## 测试
`BLENDER=/path/to/blender python3 test/run_tests.py`：在 Blender 5.2.3 上 14 项检查。
