## 这个 skill 做什么

这是 Pyxel（Python 复古游戏引擎）作者写的 skill：教 agent 怎么做、改、调试和验证 Pyxel 游戏。它要求配合 pyxel-mcp 服务器，用 validate 查代码，用 run 带着预设按键和随机种子无头跑帧、抓状态和画面，再用 read_image、read_audio、diff_frames 等工具核对图像和声音。重点是用观察到的结果来证明游戏能用，而不是凭感觉。

## 什么时候用

- 要用 Python 做一个复古像素小游戏，并且想用 Pyxel
- 要改或修一个现有的 Pyxel 游戏，并证明改动真的生效
- 要无头跑 Pyxel 游戏，按预设输入检查状态、画面和声音

## 怎么装

下载本页的 ZIP，把 `pyxel-skill/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/pyxel-skill/install.md

## 最小示例

`gameskill/examples/lantern_moth.py` 是我们自己写的小游戏 Lantern Moth：方向键控制灯蛾去点亮三盏灯，躲开来回飞的蝙蝠，R 键重开。`tests/run_tests.py` 按 SKILL.md 给的命令启动 pyxel-mcp，再逐项调用它的工具检查。

## 我们怎么测的

总分 35/35。按 SKILL.md 的命令 `uvx --from 'pyxel-mcp>=1.3.1' pyxel-mcp` 启动服务器，跑我们自己的游戏：服务器提供 SKILL.md 列出的 8 个工具，版本不低于 1.3.1；validate 通过我们的游戏并报出改坏的副本；不按键时灯蛾不动；按下 18 帧点亮下方的灯；种子 2 加预设路线三盏灯全亮、游戏胜利，until 在结束时停下；同样种子两次状态和画面完全相同；种子 1 下蝙蝠撞上灯蛾，按 R 重开；screen_image 尺寸正确，diff_frames 能区分开头和结尾；read_image 读出的像素和我们代码画的灯蛾完全一致；read_audio 渲染出三个有声的音效。结果在 `gameskill/test-report.json`。

## 搭配

- `pygame-core`：同样是 Python，但用 pygame-ce，适合不想受 Pyxel 分辨率和调色板限制的游戏
- `gamedev-router`：还没定引擎时先用它选
- `claude-pxl`：做像素美术素材
