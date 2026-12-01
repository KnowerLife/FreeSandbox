## 这个 skill 做什么

把游戏的美术风格写成一张「风格卡」：可测量的硬限制（画布、颜色数和调色板、透明度、三角形数、着色方式、材质、贴图、体素网格），加一段每次要资源时都贴的说明和「不要做」列表；每个资源都用脚本按卡检查。想换风格，就换一张卡。附带 16 张卡（含 PICO-8、CGA、液晶四绿、Endesga 32 固定调色板）、只用 Python 标准库的 PNG 检查器、Blender 里的 GLB 检查器，以及把小渲染图锁到调色板的工具。

## 什么时候用

- AI 或代码做出来的资源风格不统一
- 想先看看游戏做成像素、低多边形还是体素
- 美术方向只有形容词，需要变成 agent 能检查的数字

## 怎么装

下载本页 ZIP，把 `style-cards/` 放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/style-cards/install.md

## 最小示例

同一个物件——礁石上的灯塔——用 Blender 代码做成三种风格：pixel-32 像素图（渲染后锁调色板、加描边）、low-poly-flat 低多边形 GLB、voxel-chunky 体素 GLB，各自通过自己的卡。第一版低多边形用了 7 个材质，被检查器拦下，改成 6 个后通过。

## 我们怎么测的

29 项检查：16 张卡格式完整、调色板不超过颜色上限；四张固定调色板卡用全部颜色的图块通过、改动一个像素的颜色就失败；三种风格各自通过对应的卡；未锁色的渲染图、平滑的低多边形渲染图、低多边形模型对体素卡都会被正确拒绝；合成的抖动图、四色图通过，加一个灰点、一个透明点、尺寸不对都会失败；两次构建像素完全一致。结果在 `gameskill/test-report.json`。

## 搭配

- `construct`、`codixel`、`pixelfx`：真正制作资源
