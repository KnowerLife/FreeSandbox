---
name: glb-godot-acceptance
description: Decide whether a 3D model is actually done by importing it into Godot 4 the way a game does and checking it - Godot import errors, triangle budget, size in metres with Y up, origin at the base, materials, colliders from the file, the animation clips the code plays, a drop test on a floor and runtime errors - with a fix for every failure. Use after exporting a GLB from Blender, an image-to-3D model or any asset pipeline, before calling it finished or putting it in a level, or when a model comes in huge, floating, sinking, without collisions or without its animation. Works on any .glb; Godot 4.2+ and Python 3, no add-ons.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **glb-godot-acceptance 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/glb-godot-acceptance/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **glb-godot-acceptance 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# GLB -> Godot acceptance

中文说明见 `SKILL.zh.md`. Module: **Engine basics** · Tier: **Starter** · GameSkill original (MIT).

A model is not done when its render looks good. It is done when the game can use it: the right size, standing on
the ground, with colliders and the clips the code calls, and no errors when it runs. This skill makes that a
command. `tools/accept.py` builds a throwaway Godot project, imports the GLB like any file in `res://`, runs the
checks in `tools/accept.gd`, and prints PASS / FAIL with a fix for each failure.

![the moss mailbox accepted in Godot](shots/accept.png)

## Run it
```bash
python3 tools/accept.py model.glb --size 0.46,1.4,0.33 --tris 3000 --clips open   # exit 0 accepted, 1 failed, 2 could not run
python3 tools/accept.py model.glb --json --report report.json                      # machine-readable
python3 tools/accept.py model.glb --collider auto                                  # prototype: convex hulls if the file has none
python3 tools/accept.py model.glb --clips open --shot accept.png                   # render it (xvfb-run on a headless box)
```
Set `GODOT=/path/to/godot` if `godot` is not on PATH. Godot 4.2+ (tested on 4.7.2), Python 3 standard library.
`--size` is width, height, depth in metres on Godot's axes (X, Y up, Z). Leave out what you do not know: the check
then only reports (WARN) instead of failing.

## The checks
| id | Passes when | Usual cause when it fails |
|---|---|---|
| import | Godot imports the file with no errors | texture not packed into the .glb, Draco / meshopt compression |
| loads | the GLB opens as a scene | not glTF 2.0 Binary |
| tris | visible triangles <= `--tris` | AI-generated mesh at 100k-1M faces |
| size | bounding box within `--tol` (5%) of `--size` | modelled in centimetres (100x), wrong unit scale |
| ground | lowest point at y = 0 (2 cm or 2%) | origin in the middle: the prop floats or sinks |
| centred | origin under the object | origin left at an old position: it rotates around the wrong point |
| materials | every surface has a material | an unassigned slot renders grey |
| colliders | the file brings CollisionShape3D nodes | no `-convcolonly` / `-colonly` proxies in Blender |
| clips | every name in `--clips` exists | clip still called `Action.001` or `NlaTrack` |
| physics | dropped on a floor it rests: no sinking, < 10° tilt, still after 120 frames | colliders outside the mesh, narrow base, bad origin |
| errors | Godot prints no errors while the checks run | broken scripts or resources in the file |

## Agent steps
1. **Ask what the game expects** before exporting: size in metres, triangle budget for the platform, clip names
   the code plays, static or physics object.
2. **Export** from Blender as glTF 2.0 Binary, Y up, scale applied, origin at the base. For colliders add simple
   proxy meshes named `name-convcolonly` (moving props) or `name-colonly` (static level pieces). Name each clip
   (action or NLA track) exactly as the code calls it.
3. **Run** `accept.py` with what you know. Read every FAIL and its `fix` line; fix the source file, not the import.
4. **Repeat** until it prints `ACCEPTED`. Only then say the model is done, and quote the report line for size,
   triangles and clips.
5. For a generated model, decimate first (Blender Decimate modifier, ratio = budget / current), then accept.

## Example
`example/moss-mailbox.glb` is an invented garden prop: a post, a box with a moss roof, a front flap and a side
flag, 164 triangles, 1.395 m tall, with an `open` clip and two convex collider proxies. `blender/make_mailbox.py`
builds it (`--broken` builds a copy with the usual mistakes: centimetres, origin in the middle, no colliders, clip
called `NlaTrack`, roof over budget). `example/moss-mailbox.report.json` is the accepted report.
```bash
blender -b --factory-startup -P blender/make_mailbox.py -- --out out/mailbox.glb [--broken]
GODOT=/path/to/godot BLENDER=/path/to/blender python3 test/run_tests.py    # 24 checks
```

## Limits
- The drop test treats the whole model as one rigid body. Hinged parts and ragdolls need their own joints.
- Trimesh colliders (`-col`, `-colonly`) are tested through their convex hull, because Godot cannot move a trimesh.
- It checks what Godot sees, not how good the model looks. Look at the `--shot` render as well.
