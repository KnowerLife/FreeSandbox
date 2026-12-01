## 这个 skill 做什么

用 Lua 搭建和调试 Defold 游戏的核心：game.project 设置、collection、game object 和组件、脚本生命周期和 self 状态、go.property、输入焦点和绑定、URL 和消息传递、factory、collection factory 和 collection proxy，以及用 Bob 构建并无头运行冒烟测试。附带一个只读的资源引用检查脚本，不需要安装 Defold。

## 什么时候用

- 在 Defold 项目里新增或修改 game object、脚本、输入、消息、生成物体或关卡加载
- Bob 报资源找不到、main collection 找不到、require 找不到模块
- on_input 不触发、proxy 加载的关卡没有输入、proxy 一直不发 proxy_loaded

## 怎么装

下载本页 ZIP，把 `defold-core/` 放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/defold-core/install.md

检查脚本只要 Python 3.10+；构建要 JDK 25 和与项目版本一致的 bob.jar（示例用 Defold 1.14.0）。

## 最小示例

`gameskill/examples/lantern-drop/` 是原创的小项目「灯笼掉落」：loader 用 collection proxy 加载关卡，关卡里的 spawner 每 0.25 秒用 factory 生成一盏灯笼，灯笼带 go.property 下落，落地后发消息回 spawner 并删除自己。冒烟测试的 bootstrap 跑 3 秒后打印结果并退出。

## 我们怎么测的

总分 29/29，结果在 `gameskill/test-report.json`。用 OpenJDK 25 和 Bob 1.14.0（skill 写明的版本）：skill 的检查脚本对干净项目报 0 错误，对埋了错的副本（game.project 少了后缀 c、factory 指向不存在的文件、路径大小写不对、require 不存在的模块）都退出 1 并指出文件；Bob 构建成功，埋错时报出 skill 说的那几行错误；无头包运行 3 秒，日志里有 6 盏灯笼全部落地、关卡通过 proxy 加载并卸载、没有 ERROR 行。另外验证了两条 skill 写的坑：proxy 加载的 collection 和主世界同名时报 socket 冲突、关卡不运行；Lua 运行时错误打印 ERROR:SCRIPT 和行号而引擎继续运行。无头引擎没有键盘，所以输入没有测到。

## 搭配

- `love2d-core`：另一个 Lua 引擎
- `input-systems`：按键重绑和手柄
