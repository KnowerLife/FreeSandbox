## 这个 skill 做什么

这个 skill 讲 Blender 5.2 里的面部绑定和形态键：ARKit 52 个 blendshape、口型 viseme、雕刻表情、把对称形状拆成 Left/Right、镜像、修正和组合形状、驱动器与控制绑定、骨骼加 blendshape 的混合方案，以及导出到 Unity、Unreal、Roblox、VRM/web。

## 什么时候用

- 做面部表情或 ARKit 52 形态键
- 做口型同步的 viseme
- 拆分、镜像形态键或加驱动器

## 怎么装

下载本页的 ZIP，把 `blender-facial-shapekeys/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/blender-facial-shapekeys/install.md

## 最小示例

`gameskill/examples/` 里用 `tests/build_scene.py` 建一个头部场景，`tests/run_tests.py` 跑检查，`tests/inspect.py` 查看结果，`tests/screenshot.py` 出截图；输出在 `out/` 下，如 `out/arkit.blend`、`out/visemes.blend`、`out/drivers.blend`、`out/mirror.blend`、`out/split.blend`。

## 我们怎么测的

总分 36/36。在 Blender 5.2 无头模式下跑 27 项检查：先确认场景能建好并保存；用 skill 脚本在我们的场景上依次执行 create arkit（多次）、report（多次）、sculpt helper、split（多次）、mirror（多次）、drivers（多次）、create visemes 和 rule（多次）；最后确认脚本退出码为 0 且没有脚本错误，`screenshot.png` 渲染成功，自检清单至少有 3 项。结果在 `gameskill/test-report.json`。

## 搭配

- `blender-character-rigging`：身体绑定，面部绑定在其上做
- `blender-animation`：表情和口型的关键帧动画
- `blender-export-pipelines`：把形态键导出到引擎
