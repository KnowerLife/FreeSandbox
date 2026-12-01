## 这个 skill 做什么

GameSkill 出品（MIT），基于 Coding-Solo 的 godot-mcp（MIT）。我们把 godot-mcp 0.1.1 服务器连同两个依赖打包成一个 Node 文件放进 ZIP，代码原样未改。agent 通过 MCP 驱动 Godot 4：
- 运行游戏，读它打印的输出和错误，再停掉；
- 打开编辑器；
- 建场景、加节点、给精灵设贴图、另存场景；
- 导出 GridMap 用的 MeshLibrary，读项目信息和资源 UID。

不从 npm 或 GitHub 装任何东西，只需要 Node.js 18 以上和 Godot 4。

## 什么时候用

- 想让 agent 连上 Godot，自己跑游戏、看报错、改代码
- 不打开编辑器，用 MCP 工具搭简单场景
- 环境里不能用 npx 或访问 GitHub

## 怎么装

1. 下载本页的 ZIP，把 `godot-mcp/` 放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor）。
2. 注册服务器，比如 Claude Code：`claude mcp add godot -e GODOT_PATH=/path/to/godot -- node "$PWD/.claude/skills/godot-mcp/server/godot-mcp.mjs"`。Codex 用 `codex mcp add godot --env GODOT_PATH=... -- node <路径>`；Cursor 和 opencode 的配置写法见 SKILL.zh.md。
3. 重启 agent，先调用 `get_godot_version` 确认配好了。

## 好用的循环

1. 加了素材先跑一次 `godot --headless --path <项目> --import`。
2. `create_scene` → `add_node` → `load_sprite`，改完看一眼 `.tscn`。
3. `run_project`，等 2-3 秒，`get_debug_output`，`errors` 和 `output` 都看。
4. 改完再 `run_project`，最后 `stop_project`。

## 我们实测发现的坑

- 游戏一退出，输出就没了，`get_debug_output` 只会说没有进程。读完输出再 `stop_project`。
- `add_node` 只能设字符串、数字、布尔。`{"x": 240, "y": 40}` 这类对象会被悄悄忽略，不会变成 Vector2。
- `run_project` 会开窗口，服务器上要用 `xvfb-run`。
- `get_project_info` 返回的名字是文件夹名。
- `get_uid` 之前要先跑 `update_project_uids`。

## 我们怎么测的

在我们自己的 Firefly Jar 小项目上，用一个最小的 MCP 客户端走 stdio 测了 19 项：握手和 14 个工具、建场景加节点、设贴图、另存、导出 MeshLibrary、UID、运行并读到三行输出和一条故意的错误、停止、拒绝不安全路径，最后确认改过的场景还能在 Godot 里加载运行。Godot 4.7.2，Node 22。

## 致谢

服务器是 Solomon Elias（Coding-Solo）的 godot-mcp，MIT 许可，原样打包；@modelcontextprotocol/sdk 和 zod 也是 MIT。许可证全文在 ZIP 的 `server/` 里，CREDITS.md 列出所有来源。
