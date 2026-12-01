---
name: godot4-guard
description: Stop Godot 3 code and silent script errors from landing in a Godot 4 project - one command lints every .gd, .tscn and project.godot for Godot 3 API (export/onready/yield/setget, KinematicBody2D, move_and_slide with arguments, connect with strings, rand_range, deg2rad, .instance(), change_scene and more) with the Godot 4 form, auto-fixes the mechanical renames, then has Godot 4 headless load every script and play a scene for N frames, failing on any parse error, SCRIPT ERROR or missing expected output even when Godot exits 0. Use after an agent writes or edits GDScript, when porting from Godot 3, or as a pre-commit / CI gate. Python 3 and Godot 4.2+.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **godot4-guard 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/godot4-guard/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **godot4-guard 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Godot 4 guard

中文说明见 `SKILL.zh.md`. Module: **Engine basics** · Tier: **Starter** · GameSkill original (MIT).

Coding agents learned GDScript from years of Godot 3 tutorials, so they keep writing `export var`, `yield`,
`KinematicBody2D` and `move_and_slide(velocity, Vector2.UP)`. And Godot itself exits 0 when a script fails to load
or a node is missing at runtime, so "it ran" proves nothing. `tools/guard.py` turns both into a gate.

![Beacon Keeper, the example project, after the guarded run](shots/beacon-keeper.png)

## Run it
```bash
python3 tools/guard.py path/to/project                                  # lint only, no Godot needed
python3 tools/guard.py path/to/project --godot "$GODOT" --run res://main.tscn --frames 600 --expect "LEVEL READY"
python3 tools/guard.py path/to/project --fix                            # rewrite the mechanical renames in place
python3 tools/guard.py path/to/project --godot "$GODOT" --json guard.json
```
Exit 0 = `GUARD CLEAN`, 1 = problems (each with a `fix:` line), 2 = could not run. `GODOT` env works instead of `--godot`.

1. **lint** (.gd, .tscn, project.godot; comments and strings ignored) - the rules below.
2. **parse** - copies the project to a temp folder, `godot --headless --import`, then loads every script and
   checks it can be instantiated; any `Parse Error`, `SCRIPT ERROR` or `ERROR:` fails.
3. **run** (`--run`) - plays the scene headless for `--frames` frames; any error fails. `--expect TEXT` also
   requires that line in the game's output: have the game `print()` something when it reaches the state you
   care about, so the run proves the game works, not only that it starts.

## Rules (auto = `--fix` rewrites it)
| Rule | Godot 3 | Godot 4 |
| --- | --- | --- |
| export-var (auto) | `export var x = 1` | `@export var x: int = 1` |
| onready-var (auto), tool-keyword (auto) | `onready var`, `tool` | `@onready var`, `@tool` |
| yield (auto) | `yield(t, "timeout")` | `await t.timeout` |
| connect-3 (auto) | `connect("sig", self, "m")` | `sig.connect(m)` |
| instance (auto), change-scene (auto) | `.instance()`, `change_scene(p)` | `.instantiate()`, `change_scene_to_file(p)` |
| rand_range, deg2rad, stepify, empty, os-ticks, update-redraw (auto) | `rand_range`, `deg2rad`, `stepify`, `.empty()`, `OS.get_ticks_msec`, `update()` | `randf_range`, `deg_to_rad`, `snapped`, `.is_empty()`, `Time.get_ticks_msec`, `queue_redraw()` |
| setget | `var x setget s` | `var x = 0: set = s` or a `set(value):` block |
| node-renames | `KinematicBody2D`, `Spatial`, `Position2D`, `Sprite`, `Area`... | `CharacterBody2D`, `Node3D`, `Marker2D`, `Sprite2D`, `Area3D`... |
| move-and-slide-args | `move_and_slide(v, up)` | `velocity = v; up_direction = up; move_and_slide()` |
| file-new, funcref, pool-array, rect-props | `File.new()`, `funcref`, `PoolStringArray`, `rect_size` | `FileAccess.open`, `Callable`, `PackedStringArray`, `size` |
| engine-3-config, tscn-format | `config_version=4`, `format=2` | open and re-save in Godot 4 |

The non-auto rules change behaviour or types; fix them by hand, then run the guard again.

## Agent loop
1. After writing or editing GDScript, run the guard with `--godot` and `--run` on the main scene.
2. For a Godot 3 port: `--fix` first, then fix the remaining FAILs by hand, then run with Godot until CLEAN.
3. Report `GUARD CLEAN` with the frame count and the `--expect` line; never "it runs" without it.

## Self-check
- `guard.py ... --godot ... --run ...` prints `GUARD CLEAN`
- `--expect` is a line the game prints only when it actually works
- no `--fix` left to apply (a second `--fix` changes nothing)

## Files
- `tools/guard.py` lint, fix, parse and run (Python 3 standard library)
- `example/beacon-keeper/` our own tiny Godot 4 project; `example/godot3-habits/` the same game written with
  Godot 3 habits (15 findings); `example/runtime-error/` parses fine, fails at runtime
- `test/run_tests.py` 12 checks on Godot 4.7.2; `test/screenshot.py` Movie Maker render
