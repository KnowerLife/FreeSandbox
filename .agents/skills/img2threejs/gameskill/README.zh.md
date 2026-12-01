## 这个 skill 做什么

把一张物体或角色的参考图，用代码重建成可以做动画的 Three.js 程序化模型。它是分阶段的流程：先评估图片，写规格（ObjectSculptSpec），过质量闸门后才生成 TypeScript 工厂代码，再截图对照、修正、绑骨骼。全部 Python 标准库，不需要额外依赖。

## 什么时候用

- 有一张参考图，想要一个用代码搭的 Three.js 模型
- 网页游戏里要可动画的道具或角色，又不想用下载的模型
- 要一份可复查的建模规格

## 怎么装

下载本页的 ZIP，把 `img2threejs/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。需要 Python 3.10 以上；作者也提供 `npx img2threejs@latest install` 自动安装。

## 最小示例

`gameskill/examples/tests/run_tests.py` 先跑作者自带的测试，再用 `new_sculpt_spec.py "Mug"` 建一份空白规格，交给 `generate_threejs_factory.py`：它会拒绝生成代码，并写出 BLOCKED 报告，列出还缺哪些评估。

## 我们怎么测的

17 项检查全部通过（触发、运行、产出、单一职责、双语五类）。运行部分：作者自带的 1416 个测试全部通过（跳过 64 个）；安装器的 11 个测试通过；空白规格会被校验脚本标成“还是粗模”，并被 strict-quality 闸门挡下（退出码 2，11 条缺项，不写出任何代码）。注意：其中一个 Python 和 TypeScript 对照测试要 Node 22.6 以上，用 Node 20 跑会失败。没测的：从真实图片到模型的完整流程，因为每一步都要 AI 看图判断。这个 skill 是 Apache-2.0 协议，ZIP 里带了原样的 LICENSE（上游没有 NOTICE 文件）。结果在 `gameskill/test-report.json`。

## 搭配

- `threejs-game-skills`：把模型放进 Three.js 游戏
- `blender-export-pipelines`：从 Blender 走的另一条路
- `pixijs-skills`：网页 2D
