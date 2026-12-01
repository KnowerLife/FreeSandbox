---
name: godot-blender-import-hook
description: Tag objects in Blender (custom properties collider = box/convex/trimesh, group = name, remove = 1), export a GLB headless with those tags as glTF extras, and let a Godot 4 post-import script turn them into StaticBody3D colliders, persistent groups and deleted helper objects on every import - no hand-editing the imported scene, and reimports keep it. Includes the Blender export script, the EditorScenePostImport hook, an installer that makes it the project's default scene import script, and a headless check that proves each tag landed. Use when Blender props or levels need colliders, groups or cleanup in Godot, or when manual post-import fixes keep getting lost on reimport. Python 3, Blender 4.2+, Godot 4.2+.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **godot-blender-import-hook 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/godot-blender-import-hook/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **godot-blender-import-hook 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Godot Blender import hook

中文说明见 `SKILL.zh.md`. Module: **Engine basics** · Tier: **Starter** · GameSkill original (MIT).

Anything you fix by hand in an imported scene is gone the next time the .glb is reimported. Godot's answer is a
post-import script; Blender's custom properties travel in the GLB as glTF extras. This skill connects them: the
artist tags objects in Blender, the export is one headless command, and Godot adds the colliders, groups and
cleanup on every import.

![the potting shed imported with its colliders tinted green](shots/potting-shed.png)

## Tags (Blender: Object Properties > Custom Properties)
| Property | Value | Godot result |
| --- | --- | --- |
| `collider` | `box` | StaticBody3D + BoxShape3D sized to the mesh bounds (floors, crates) |
| `collider` | `convex` | ConvexPolygonShape3D (props that move or are hit by physics objects) |
| `collider` | `trimesh` | ConcavePolygonShape3D (static level geometry only) |
| `group` | `lights` or `lights,interactable` | persistent groups, saved in the scene (`get_tree().get_nodes_in_group`) |
| `remove` | `1` | node deleted on import (layout guides, reference planes) |

## Steps
```bash
# 1. export from Blender headless (applies rotation/scale, Y up, modifiers, extras on)
blender -b level.blend --python blender/export_tagged.py -- --out /path/to/project/assets/level.glb
# 2. once per project: install the hook as the default scene import script
python3 tools/hook.py install /path/to/project
# 3. prove it: import headless and check each tag
python3 tools/hook.py check /path/to/project res://assets/level.glb --godot "$GODOT" \
    --collider Floor=box --collider Crate=convex --removed LayoutGuide --group Lamp=lights
```
`check` exits 0 when the hook ran and every expectation holds, 1 with a `fix:` line per failure, 2 if it could not run.
After `install`, the editor reimports on focus; files imported before it are pointed at the hook too.

## Rules
- `trimesh` only on things that never move; anything a RigidBody hits while moving should be `convex` or `box`.
- Keep tags on the object, not the mesh data, and name objects as the game code expects them.
- Export with `export_tagged.py` (or tick Include > Custom Properties in the glTF exporter); without extras the hook sees nothing.
- If the project already has a default scene import script, `install` stops: merge the two, or `--force` to replace.
- Godot can import `.blend` files directly when the Blender path is set in the editor; the hook works on those too,
  but this skill tests the GLB route.

## Self-check
- `hook.py check` prints PASS for every tagged object, and `problems=0` in the POST_IMPORT line
- a reimport (delete `.godot/imported` or click Reimport) gives the same result
- no manual edits in the imported scene; changes go in Blender tags or the hook

## Files
- `blender/export_tagged.py` headless export (and `--demo`: our potting shed)
- `godot/post_import.gd` the EditorScenePostImport hook (prints one `POST_IMPORT` line per file)
- `tools/hook.py` install and check; `example/project/` a bare Godot 4 project with the shed GLB
- `test/run_tests.py` 11 checks on Blender 5.2.3 and Godot 4.7.2; `test/shot_scene.gd` the screenshot
