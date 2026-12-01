# Godot MCP（打包好的服务器）

English: `SKILL.md`。模块：**引擎** · GameSkill 出品（MIT）· 基于 Coding-Solo 的 godot-mcp（MIT）。

![agent 在 Firefly Jar 上的一次会话](shots/sheet.png)

`server/godot-mcp.mjs` 是 godot-mcp 0.1.1，由 GameSkill 连同它的两个依赖打包成一个文件（步骤见 `server/BUILD.md`），服务器代码是原作者的，没有改动。用 `node` 直接运行，**不要**用 `npx @coding-solo/godot-mcp`，也不用克隆仓库。只需要 Node.js 18 以上和 Godot 4。

## 1. 注册服务器
写这个 skill 文件夹的绝对路径。Godot 不在 PATH 上时，把 `GODOT_PATH` 设成 Godot 4 可执行文件。
```bash
# Claude Code（skill 放在 .claude/skills）
claude mcp add godot -e GODOT_PATH=/path/to/godot -- node "$PWD/.claude/skills/godot-mcp/server/godot-mcp.mjs"
# Codex（skill 放在 .agents/skills）
codex mcp add godot --env GODOT_PATH=/path/to/godot -- node "$PWD/.agents/skills/godot-mcp/server/godot-mcp.mjs"
```
Cursor 写在 `.cursor/mcp.json`，opencode 写在 `opencode.json` 的 `"mcp"` 里（`"type": "local"`，`command` 是 `["node", "<路径>"]`，`environment` 放 `GODOT_PATH`）。重启 agent 后先调用 `get_godot_version` 确认配好了。`env` 里加 `DEBUG=true` 会把每一步写到 stderr。

## 2. 工具（14 个）
- `run_project`：带窗口启动游戏（`godot -d --path ...`），同时只跑一个；`scene` 参数可指定场景。
- `get_debug_output`：返回当前运行的 `output`（stdout）和 `errors`（stderr，`push_error`、脚本错误、警告都在这里）。
- `stop_project`：结束运行，返回 `finalOutput` 和 `finalErrors`。
- `launch_editor`：打开编辑器（需要桌面）。
- `create_scene`、`add_node`、`load_sprite`、`save_scene`：建场景（根节点叫 `root`）、加节点（父节点写 `root` 或 `root/子节点`）、给 Sprite2D / Sprite3D / TextureRect 设贴图、另存一份。
- `export_mesh_library`：把一个 MeshInstance3D 子节点组成的 3D 场景导出成 GridMap 用的 MeshLibrary。
- `get_project_info`、`list_projects`、`get_godot_version`、`update_project_uids`、`get_uid`。

场景和贴图路径相对项目根目录写（`scenes/level.tscn`，不写 `res://`），带 `..` 的路径会被拒绝。

## 3. 好用的循环
1. 加了素材后先导入一次：`godot --headless --path <项目> --import`。不导入的话 `load_sprite` 会报 “No loader found for resource”。
2. 编辑：`create_scene` → `add_node`（多次）→ `load_sprite`，改完看一眼 `.tscn` 文本。
3. `run_project`，等 2-3 秒，`get_debug_output`。`errors` 和 `output` 都要看。改完代码再 `run_project`（会替换上一次运行）。
4. 结束时 `stop_project`。

## 坑（都是我们测试里实际遇到的）
- **游戏一退出，输出就没了。** 进程结束后 `get_debug_output` 只会说 “No active Godot process”。测试时别让游戏自己 `quit()`，读完输出再 `stop_project`；或者自己跑 `godot --headless --path <项目> --quit-after 300`。
- **`add_node` 只能设简单值**：字符串、数字、布尔（`text`、`rotation`、`z_index`、`visible`）。`{"x": 240, "y": 40}` 这样的对象会被**悄悄忽略**，不会转成 Vector2 或 Color。这类属性在脚本里设，或者直接改 `.tscn` 那一行（`position = Vector2(240, 40)`），再跑一次确认。
- `run_project` 会开窗口。服务器或 CI 上用虚拟显示（`xvfb-run -a`），兼容渲染器的项目用软件 OpenGL 就能跑。场景和项目类工具是无头的，不需要显示。
- `get_project_info` 返回的 `name` 是**文件夹名**，不是 `project.godot` 里的 `config/name`。
- `get_uid` 需要 `.uid` 文件，先跑 `update_project_uids`（Godot 4.4 以上）。
- 每个编辑工具都会起一个无头 Godot（约 0.5-1 秒），尽量一次改完再运行。

## 在这里自测
```bash
GODOT=/path/to/godot xvfb-run -a node --test test/mcp.test.mjs   # 在 Firefly Jar 示例上 19 项检查
GODOT=/path/to/godot xvfb-run -a node test/screenshot.mjs         # 重新生成 shots/sheet.png
```
`example/firefly-jar/` 是 GameSkill 自己做的小项目：打印三行 `FIREFLY caught N`，再故意 `push_error` 一次让 agent 去找。测试环境：Godot 4.7.2、Node 22。
