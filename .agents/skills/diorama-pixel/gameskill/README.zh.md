## 这个 skill 做什么

diorama-pixel 用来做会动的像素小场景：一个低分辨率的等距小地方，放大后依然清晰，每个表面都有有序抖动，木板、茅草、地砖、草地和水都是程序生成，地面渐渐融进白色页面，还有柔和投影和循环动作的小人。产出是一个不依赖任何库的 HTML 文件（不用 three.js 和 WebGL，2D canvas 软件渲染，约 50 KB），适合落地页、博客或卡片。

## 什么时候用

- 要给落地页、博客或卡片做一个像素风的小场景
- 要做复古或 16 位风格的等距小插画，带循环动画和点击互动
- 要一个离线、没有依赖、体积很小的单文件像素动画

## 怎么装

下载本页的 ZIP，把 `diorama-pixel/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/diorama-educlopez/install.md

## 最小示例

`gameskill/examples/lantern-corner.js` 是我们自己的场景：Lantern Moth 游戏里的路灯一角，点击点灯人，他用长杆把火传到灯上。`tests/run_tests.py` 用 skill 自带的 build.mjs、validate.mjs 和 look.mjs 构建、校验并截图，输出在 `examples/out/`。

## 我们怎么测的

总分 48/48。用 skill 自带的脚本跑我们自己的场景：build.mjs 生成一个自包含页面，同一场景两次构建字节相同；validate.mjs 通过我们的场景和作者的三个示例，并拒绝用了 Math.random 和外部链接的场景，以及内核被改过的页面；look.mjs 在禁网的无头 Chromium 里通过全部检查（填充、动作、循环接缝、指针、悬停、点击、减少动画、帧耗时、手机宽度、无报错、离线），并写出静帧、四个循环时刻、悬停、点击和手机截图。上游 SKILL.md 的 description 写的是 “Use it whenever …”，我们改成 “Use this skill whenever …”，让 agent 能识别使用时机，别的字没动。改动写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 搭配

- `claude-pxl`：做单个像素精灵，本 skill 做整幅小场景
- `img2threejs`：要真正的 3D 场景时用它
- `pixelwright`：把图片变成像素画、做精灵动画
