## 这个 skill 做什么

这个 skill 是 Blender 资产的检查关卡：对新建或改过的网格跑 qa_check，查 z-fighting、悬空部件、法线反向或不一致、非流形、退化面、重复顶点、n-gon、未应用缩放、UV 问题、蒙皮权重，并渲染多角度检查图。检查通过前不要当作完成。

## 什么时候用

- 在 Blender 里做完或改完一个网格，交付前要检查
- 导出前确认没有 z-fighting、悬空部件、法线问题
- 要按 game、render、print、roblox 某个 profile 判断资产是否合格

## 怎么装

下载本页的 ZIP，把 `blender-asset-qa/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/blender-asset-qa/install.md

## 最小示例

`gameskill/examples/` 里用 `tests/build_scene.py` 建场景，`tests/fix_bad.py` 修坏资产，`tests/inspect.py` 和 `tests/screenshot.py` 出检查图，结果写到 `out/fixed.blend`、`out/review.png`、`out/wire.png` 等文件。

## 我们怎么测的

总分 34/34。在 Blender 无头模式下跑 25 项检查：场景能建好并保存；Lantern 落地 z=0、有 UV 和材质；Moth 有骨架和顶点组；BadProp 有未应用缩放；qa_check 让 Lantern、Stone、Moth 通过 game profile，并对 BadProp 报出未应用缩放、法线朝内、缺 UV、n-gon、悬空岛、z-fighting，返回 pass=false；open shade 在 game profile 下通过（跳过边界，n-gon 只算警告）；print profile 要求水密（边界规则）；roblox profile 拒绝 n-gon；review_shots 的 random 和 wire 模式各写出一张图；修复脚本能跑，修好的 BadProp 通过 game profile；全程退出码 0、无脚本错误；screenshot.png 渲染成功；自检清单至少 3 项。结果在 `gameskill/test-report.json`。

## 搭配

- `blender-game-optimization`：检查通过后再做减面和性能优化
- `blender-export-pipelines`：QA 通过后再走导出流程
- `blender-core`：基础建模操作，本 skill 只做检查
