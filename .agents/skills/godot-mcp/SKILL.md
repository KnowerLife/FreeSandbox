---
name: godot-mcp
description: Set up and use the godot-mcp server (Coding-Solo, MIT) that GameSkill ships pre-built in this folder, so an agent can drive Godot 4 over MCP. It runs the game and reads its printed output and errors, stops it, launches the editor, creates scenes, adds nodes, puts textures on sprites, saves scene copies, exports a MeshLibrary and reads project info and resource UIDs. Use when the user wants their agent connected to Godot through MCP, wants the agent to run a Godot project and read the debug output or errors, or wants scenes and nodes made through MCP tools. Needs only Node.js 18+ and Godot 4; nothing is installed from npm or GitHub.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **godot-mcp 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/godot-mcp/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **godot-mcp 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Godot MCP (bundled server)

中文说明见 `SKILL.zh.md`. Module: **Engine** · GameSkill 出品 (MIT) · Based on godot-mcp by Coding-Solo (MIT).

![an agent session on Firefly Jar](shots/sheet.png)

`server/godot-mcp.mjs` is godot-mcp 0.1.1, built once by GameSkill into a single file with its two
dependencies (see `server/BUILD.md`). The server code is the author's, unchanged. Run it with `node`;
do **not** use `npx @coding-solo/godot-mcp` or clone the repo.

## 1. Register the server
Use the absolute path of this skill folder. Set `GODOT_PATH` to the Godot 4 executable unless `godot` is on PATH.
```bash
# Claude Code (skill in .claude/skills)
claude mcp add godot -e GODOT_PATH=/path/to/godot -- node "$PWD/.claude/skills/godot-mcp/server/godot-mcp.mjs"
# Codex (skill in .agents/skills)
codex mcp add godot --env GODOT_PATH=/path/to/godot -- node "$PWD/.agents/skills/godot-mcp/server/godot-mcp.mjs"
```
Cursor, `.cursor/mcp.json` (opencode: `"mcp": {"godot": {"type": "local", "command": ["node", "<path>"], "environment": {...}}}` in `opencode.json`):
```json
{ "mcpServers": { "godot": { "command": "node",
  "args": ["/abs/path/.agents/skills/godot-mcp/server/godot-mcp.mjs"],
  "env": { "GODOT_PATH": "/path/to/godot" } } } }
```
Restart the agent, then call `get_godot_version` to check the setup. `DEBUG=true` in `env` logs every step to stderr.

## 2. Tools (14)
| Tool | What it does |
|---|---|
| `run_project` (`projectPath`, optional `scene`) | starts the game with a window (`godot -d --path ...`), one run at a time |
| `get_debug_output` | `{output, errors}`: stdout and stderr lines (`print`, `push_error`, script errors) of the current run |
| `stop_project` | kills the run, returns `finalOutput` / `finalErrors` |
| `launch_editor` | opens the Godot editor on the project (needs a desktop) |
| `create_scene` (`scenePath`, `rootNodeType`) | new `.tscn`, root node named `root` |
| `add_node` (`parentNodePath`, `nodeType`, `nodeName`, `properties`) | adds a node; parent `root` or `root/Child` |
| `load_sprite` (`nodePath`, `texturePath`) | sets the texture of a Sprite2D / Sprite3D / TextureRect |
| `save_scene` (optional `newPath`) | resaves a scene, or saves a copy |
| `export_mesh_library` (`outputPath`) | a 3D scene of MeshInstance3D children → a MeshLibrary file (`tiles.meshlib`) for GridMap |
| `get_project_info`, `list_projects`, `get_godot_version` | project facts, find `project.godot` folders |
| `update_project_uids`, `get_uid` | resave resources so `.uid` files exist, then read a file's `uid://` |
Paths for scenes and textures are relative to the project (`scenes/level.tscn`, not `res://`). Paths with `..` are refused.

## 3. The loop that works
1. Import once after adding assets: `godot --headless --path <project> --import`. Without it `load_sprite` fails
   with "No loader found for resource".
2. Edit: `create_scene` → `add_node` (repeat) → `load_sprite`. Check the `.tscn` text after a change.
3. `run_project`, wait 2-3 s, `get_debug_output`. Read `errors` as well as `output`: `push_error`, script errors
   and warnings land there. Fix the code, then `run_project` again (it replaces the old run).
4. `stop_project` when done.

## Gotchas (all seen in our tests)
- **Output disappears when the game quits.** Once the process exits, `get_debug_output` says "No active Godot
  process" and the lines are gone. For a test run, keep the game open (no `get_tree().quit()`), read the output,
  then `stop_project`. Or run Godot yourself: `godot --headless --path <project> --quit-after 300`.
- **`add_node` only sets plain values**: strings, numbers, booleans (`text`, `rotation`, `z_index`, `visible`). An
  object like `{"x": 240, "y": 40}` is **silently ignored**: there is no Vector2 / Color conversion. Set those in the
  node's script, or edit the `.tscn` line (`position = Vector2(240, 40)`) and check it with a run.
- `run_project` opens a window. On a server or CI use a virtual display (`xvfb-run -a`); a Compatibility-renderer
  project runs on software OpenGL. Scene and project tools are headless and need no display.
- `get_project_info` returns the **folder name** as `name`, not `config/name` from `project.godot`.
- `get_uid` needs `.uid` files: run `update_project_uids` first (Godot 4.4+).
- Each edit tool starts a headless Godot (about 0.5-1 s). Batch edits in one scene before running.

## Check it here
```bash
GODOT=/path/to/godot xvfb-run -a node --test test/mcp.test.mjs   # 19 checks on our Firefly Jar example
GODOT=/path/to/godot xvfb-run -a node test/screenshot.mjs         # rebuilds shots/sheet.png
```
`example/firefly-jar/` is GameSkill's own project: it prints three `FIREFLY caught N` lines and one deliberate
`push_error` for the agent to find. Tested with Godot 4.7.2 and Node 22.
