## 这个 skill 做什么

pixelwright 是 3 个 skill 加一个只依赖 numpy 和 Pillow 的命令行脚本 `pxw.py`，不用 AI 模型、不联网。`pixelwright` 是入口，判断该走哪条路并检查环境；`pixelwright-make` 把 AI 渲染图、PixelLab 输出或手绘图变成真正的像素画：找出真实网格（包括非整数倍放大）、清背景、锁定调色板（PICO-8、.hex、.gpl 或已有精灵的颜色）、清杂点、加描边、裁剪、做无缝贴图；`pixelwright-animate` 在不重画的前提下给一张静态精灵做动画：在区域蒙版里用代码生成发光、闪烁、火花、蒸汽、部件移动等效果，区域外的像素一帧都不变。每一步都有 gates 检查，不合格就报错。

## 什么时候用

- 把 AI 生成的“伪像素图”变成网格对齐、颜色受控的真像素画
- 要统一一套精灵的调色板，或把贴图做成无缝
- 给建筑、机器、道具精灵做使用动画、放置动画或精灵表

## 怎么装

用本页的命令把 ZIP 直接解压进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`。解压后 `pixelwright/`、`pixelwright-make/`、`pixelwright-animate/` 三个文件夹各自落在下一层，另有一个 `pixelwright-pack/` 放 LICENSE、ATTRIBUTION.md、我们的测试 `gameskill/`，以及作者插件根目录的 CHANGELOG、RESEARCH 等文件（`upstream-support/`）。然后 `python -m pip install numpy pillow`，重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/pixelwright/install.md

## 最小示例

`gameskill/examples/tests/make_inputs.py` 画了我们自己的《Lantern Moth》测试图：一张 5 倍放大、带偏移和噪点的“假 AI 渲染”蛾子，一根路灯柱，一块有接缝的草地贴图。`tests/run_tests.py` 用 `pxw.py` 把蛾子变成 32×32 的 PICO-8 像素画、给路灯做 8 帧使用动画、修好贴图接缝，并检查每一步的结果。

## 我们怎么测的

总分 49/49。先按 ZIP 安装后的平铺结构检查：三个 skill 里所有相对链接都能找到文件，`pixelwright-make` 和 `pixelwright-animate` 按 `../pixelwright/scripts/pxw.py` 能找到脚本，旧名 `sw.py` 也能跑。然后实际运行：doctor 正常；snap 找到 5 倍网格和 (3, 2) 偏移；make 输出的 32×32 精灵透明度只有 0 和 255、每个颜色都在 PICO-8 里、和我们画的原图 99% 以上像素一致；手绘风格的图会被正确判为不是像素画；animate 的 8 帧动画第 0 帧和原图完全一样、灯以外的像素每帧都不变、灯确实变亮；把亮度调弱后“不够明显”的 gate 会失败并返回 1；tile 修好接缝且没加新颜色；swap、palettes、pack、review 都能用；同一份 recipe 跑两次字节相同。

我们改了作者 3 个 SKILL.md 里的两处：description 里的 “Use on …” 改成 “Use for …”，让 agent 认得出使用时机（长度仍不超过 1024）；文末指向插件根目录 `../../RESEARCH.md` 等文件的链接，安装后会跑到 skills 文件夹外面，改成指向 `../pixelwright-pack/upstream-support/` 里的同一份文件。改动写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 搭配

- `diorama-educlopez`：做整幅像素小场景
- `sprite-gen`：先生成精灵图，再用本 skill 变成真像素画
- `claude-pxl`：从零画单个像素精灵
