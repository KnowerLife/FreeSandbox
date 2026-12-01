## 这个 skill 做什么

用 Go 和 Ebitengine 做 2D 游戏：从需求、可玩切片、完整循环（开始→游玩→结果→重来）到验证和交付的流程；自带锁定在 Ebitengine v2.10.5 的起步工程（场景、输入、文字、音效、暂停、脚本化截图），一个建项目脚本，一个只读的检查器（找过时 API 和 Update/Draw 用错的地方），以及 15 篇参考文档。

## 什么时候用

- 用 Go + Ebitengine 新做或修一个 2D 游戏
- 同一个游戏要出桌面版和浏览器（WebAssembly）版

## 怎么装

下载本页 ZIP，把 `ebitengine-game/` 放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/ebitengine-game/install.md

## 最小示例

`gameskill/examples/` 用 skill 自带的 `new_game.py` 新建「Lantern Hop」工程，跑规则测试、go vet 和检查器，再编译成 WebAssembly，在无头 Chrome 里运行起步工程的脚本演示并截图。

## 我们怎么测的

总分 25/25。13 项实际运行：new_game.py 建出工程且 go.mod 锁定 v2.10.5；拒绝非空目录和错误的模块路径；go mod tidy；起步工程 8 个规则测试不需要显卡就通过；go vet 干净；检查器在起步工程上 0 警告，在我们故意写进 Draw 的输入读取和过时的 DrawRect 上都报警；Windows 交叉编译成功；WebAssembly 编译成功，在无头 Chrome 里启动、画面正常、脚本演示在动、没有报错和缺失文件。其余是 skill 说明、触发词和中文说明检查。结果在 `gameskill/test-report.json`。Linux 桌面版需要 X11/OpenGL/ALSA 开发头文件，我们的测试机没有，所以桌面版没有运行；浏览器版完整运行。

## 搭配

- `game-feel`、`input-systems`、`game-ui-ux`：引擎无关的手感、输入和界面
