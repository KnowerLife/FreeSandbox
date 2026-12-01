## 这个 skill 做什么

GameSkill 原创（MIT），内置 sand3d 1.6.3（Sandflow，Apache-2.0，原样附带）。sand3d 是写给大模型的建模词汇：一个道具就是一小段 Python 程序，由命名的零件、布尔、圆角、抽壳、材质和关节（铰链、滑轨、旋转）组成，在无界面 Blender 里构建。附带运行器（不用安装任何东西，网格有开口边就失败，两次构建必须一致，可渲染静帧）和 GLB 检查工具（零件、关节、尺寸、三角面预算）。

## 什么时候用

- 箱子、门、栅栏门、拉杆、抽屉、吊车等带活动部件的道具
- 想让 agent 写、人能读懂并改尺寸重跑的道具
- 确认导出的 GLB 真的带有游戏需要的关节和尺寸

## 怎么装

下载本页的 ZIP，把 `sand3d-props/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。需要 Python 3 和 Blender 4.5 或 5.2 LTS；sand3d 已内置，不需要 pip。

## 最小示例

1. `python3 tools/s3d.py build example/supply_chest.py:chest_open --out out/chest.glb --render out/chest.png --twice`
2. `python3 tools/glbcheck.py out/chest.glb --expect-joint lid_hinge=revolute --expect-joint drawer_slide=prismatic`

## 我们怎么测的

示例是为一个原创俯视角生存游戏做的补给箱：底座带抽屉槽、抽壳箱体加金属箍、后铰链的圆角箱盖、单独铰链的搭扣和滑动抽屉。`test/run_tests.py` 在 Blender 5.2.3 上 14 项检查：内置库与清单一致；构建出 5 个零件、3 个关节；全部闭合；两个新进程构建结果一致；GLB 里有 3 个关节、尺寸 0.74 x 0.474 x 0.61 米、面数在预算内；URDF 里 2 个旋转和 1 个滑动关节；打开姿势下箱盖向上向后转、抽屉正好拉出 180 毫米、没有关节的零件不动；超出范围的姿势会报错且不写 GLB；检查工具能发现错误的关节类型、尺寸和非 GLB 文件；没有 Blender 时给出提示。截图是打开状态的补给箱。

## 致谢

sand3d 由 Sandflow 开发（Apache-2.0），库和文档原样附带。示例、工具和文字是我们自己的。

## 搭配

- `godot-blender-import-hook`：导入 Godot 时自动加碰撞体
- `glb-godot-acceptance`：检查模型能否用于游戏
- `construct`：只用 Python 标准库、用数据描述的简单道具
