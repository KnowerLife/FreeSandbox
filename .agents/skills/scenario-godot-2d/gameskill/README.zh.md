## 这个 skill 做什么

Godot 4.7 的 2D 游戏专家 skill：平台跳跃和俯视角角色手感（土狼时间、跳跃缓冲、跳跃高度、角落修正）、用代码搭 TileMapLayer 和 TileSet、地形自动图块、dual grid、镜头抖动、像素画模糊、整数缩放、2D 光影、y-sort 和视差。它的特点是每个结论都有实测数字，并带一套可以直接放进工程的 GDScript 工具（addons/agentkit/2d）和 Python 辅助函数。

## 什么时候用

- 平台跳跃或俯视角角色手感不对
- TileSet、地形自动图块选错图块
- 像素画模糊、缩放不均、镜头抖动

## 怎么装

下载本页的 ZIP，把 `scenario-godot-2d/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/tests/setup.py` 按 skill 的方式建一个临时工程：用 `gd_2d.install_kit()` 把工具装进 `addons/agentkit/2d/`，用 `gd_2d.make_blob47_atlas()` 生成 47 块的地形图集；`tests/run_tests.gd` 在 Godot 里逐条测 SKILL.md 里写的数字。

## 我们怎么测的

28 项检查。Python 部分 8 项：跳跃公式、整数缩放（640×360 和 320×180 在 720p 到 4K 都是整数倍无黑边、4K 少 1 像素就从 6 倍掉到 5 倍、1366×768 下 4 倍加 43/24 像素黑边）。Godot 4.7.2 部分 20 项，和 SKILL.md 的数字对得上：补偿后跳跃高度 56.25 像素、不补偿 53.51（写的是 53.5）、镜头领先 15.98 像素（写的是 16）；离开平台后第 1 到 6 个 tick 仍能起跳、第 7 个不行；头顶擦到天花板角 3 像素时会被推开 4 像素继续上升；俯视角两种模式都限速 120、停下时不变号；47 块地形图集刷出的区域 0 处错配；dual grid 的索引和半格偏移正确；场景审计能找出镜头平滑方式、没有贴图的光源、没有遮挡物的阴影、碰撞掩码为 0。发现一处不一致：跳跃缓冲和土狼时间都是 0.1 秒（6 tick），但按下的那个 tick 已经开始倒数，所以缓冲实际只有 5 个 tick。这个 skill 需要同作者的 scenario-godot-expert 提供 gd_env、gd_run 等工具；我们只测了能单独运行的 GDScript 工具和 Python 函数。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-2d-movement`：更基础的 2D 移动写法
- `scenario-godot-vfx`：同作者的特效 skill
- `physics-tuning`：物体物理参数
