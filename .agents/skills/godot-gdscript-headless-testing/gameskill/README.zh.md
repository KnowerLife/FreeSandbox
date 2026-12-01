## 这个 skill 做什么

在命令行用 `godot --headless` 跑 GDScript 测试并拿到真实的退出码，让 CI 能在测试失败时拦住合并：用 SceneTree 脚本当测试运行器、自己计数并显式 `quit(1)`、不用裸 `assert()`、需要帧或计时器的测试先等一帧、新检出的项目先 `--import`、CI 步骤加超时。

## 什么时候用

- 没有测试插件，想在终端跑 GDScript 测试
- 配 GitHub Actions 让失败的测试拦住合并
- `godot --headless` 卡住不退出，或失败了还返回 0

## 怎么装

下载本页的 ZIP，把 `godot-gdscript-headless-testing/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/godot-gdscript-headless-testing/install.md

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`combo.gd` 是被测的小逻辑，`runners/` 里有 6 个运行器（通过、失败、运行时错误、异步计时器、裸 assert、class_name），`tests/run_tests.gd` 像 CI 一样用子进程加超时逐个启动它们，检查退出码和输出。

## 我们怎么测的

总分 26/26。14 项检查都通过：通过的运行器退出 0，失败的退出 1 且失败后的测试照样跑；测试里出现运行时错误时，靠 skill 说的 `-> bool` 检查计为失败，去掉这个检查同一次运行会返回 0（证明这个坑是真的）；异步计时器测试正常结束；裸 `assert()` 让进程永远不退出，只能被超时杀掉（退出码 124）；`--script` 用绝对路径也行；把项目复制成一个没有 `.godot/` 的新检出，不 `--import` 时 class_name 运行器失败，`--import` 之后通过。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-export`：命令行导出
- `performance-optimization`：性能检查
- `godot-nodes-scenes`：被测的节点和场景
