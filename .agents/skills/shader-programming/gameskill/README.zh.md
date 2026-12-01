## 这个 skill 做什么

让 AI 从跨引擎的基础写游戏 shader：顶点到片元的流程、坐标空间、UV 运算，以及常见的 2D/3D 效果（染色、UV 滚动、溶解、描边、菲涅尔边缘光、暗角、调色），用 GLSL 写并给出 HLSL 对照。

## 什么时候用

- 写或看懂顶点 / 片元 shader，弄清 UV 和坐标空间
- 做溶解、描边、边缘光、暗角、贴图滚动这类效果
- 把 shader 从 GLSL 改成 HLSL，或者从一个引擎搬到另一个引擎（three.js、PixiJS、Unity、Unreal、Godot）

## 怎么装

下载本页的 ZIP，把 `shader-programming/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

ZIP 里的 `gameskill/examples/tests/` 会直接从 SKILL.md 和 `references/effects.md` 取出 7 段 GLSL，在离屏 OpenGL 里渲染并检查像素；`save_sheet.py` 把 7 个效果并排画成一张图。需要 Python 3 加 `moderngl numpy pillow`，以及 Khronos 的 `glslangValidator`。

## 我们怎么测的

把 skill 里的 7 段 GLSL 原样取出：全部以 `#version 330` 通过 glslangValidator 16.6.0；按 skill 的说法验证 GLSL ES 3.00 拒绝 uniform 初始值、去掉后能通过；再用 Mesa llvmpipe（OpenGL 3.3 core，EGL 离屏）逐个渲染，对照算出来的像素值检查染色、UV 滚动按时间回绕、溶解在 0 时没有亮点、在 1 时全部消失、边缘光带的颜色、菲涅尔只在轮廓处变亮、描边只画在边上、暗角中心不变边缘变暗、调色恒等和 Rec.709 灰度、`smoothstep` 没有写反。测试中发现：默认 edge 0.05 时 float32 把 amount=1 的阈值算成 0.99999994，噪声正好为 1.0 的像素没有消失，我们加了一处小修改（见 CHANGES.md）。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-shaders`：Godot 着色语言的写法和内置变量
- `scenario-godot-vfx`：在 Godot 里做完整特效
- `game-feel`：受击闪白、溶解消失这类反馈
