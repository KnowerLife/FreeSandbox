## 这个 skill 做什么

教 agent 写程序化的 GLSL 片元着色器（Shadertoy 的 `mainImage`、WebGL2 / GLSL ES 3.00）：SDF 光线步进、2D 距离场、噪声和 fBm、地形、水面、云、光照和色调映射。附一套测过的 GLSL 函数库（20 个文件、186 个函数，每个标明精确 / 下界 / 近似距离），一个只用 Python 标准库的工具：按关键词查函数、把着色器用到的函数打包成可直接粘贴的代码、检查 WebGL 常见错误（装了 glslangValidator 还会编译）。另有 11 个渲染验证过的模板和 14 篇参考说明。

## 什么时候用

- 网页游戏的动态标题画面、菜单背景、传送门、拾取物、天空和水面
- 着色器在一种显卡上正常、换一种就出错（sin 哈希、整数字面量、NaN）
- 把 Shadertoy 风格的效果搬进游戏，并带上调试视图和命名的美术参数

## 怎么装

下载本页的 ZIP，把 `shader-art-coding/` 文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。工具只需要 Python 3；想让检查同时编译，再装 glslangValidator（`apt install glslang-tools` 或 `brew install glslang`）。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/shader-art-coding/install.md

## 最小示例

`gameskill/examples/` 里是我们为一个原创洞穴探索游戏写的标题背景「晶环」：一圈发光的水晶环悬在流动的雾上，下面有星点闪烁。源文件只按名字调用库函数（`fbm`、`sdCircle`、`sdStar`、`rot2`、`tonemapAgX`、`linearToSrgb`、`ditherTPDF` 等），`bundle` 把它们内联成一个可粘贴的文件，再 `check` 通过。`player.html` 是十几行的 WebGL2 外壳，提供 `iTime`、`iResolution`、`iFrame`，任何网页游戏都能照抄。

## 我们怎么测的

- skill 自带的 `check` 对整个库和模板 0 错误，并用 glslang 16.6.0 编译全部 186 个单元；
- 我们的着色器打包后检查通过、编译通过，打包结果只含用到的函数；
- 在无界面 Chrome（WebGL2，SwiftShader）里编译并渲染全部 11 个模板和我们的着色器：无编译错误、画面不是纯色、没有 NaN 黑块，动画前后帧不同；DEBUG_MODE 视图能切换；
- 故意写进 sin 哈希、`gl_FragColor`、`#version`、整数参与浮点运算，`check` 都能报出来。

结果在 `gameskill/test-report.json`，截图是我们的「晶环」标题背景。

## 搭配

- `godot-shaders`：Godot 自己的着色语言
- `pixelfx`：像素风特效做成 sprite sheet
- `game-trailer-from-code`：把着色器背景录成宣传片
