---
name: sand3d-props
description: Model game props with moving parts as short Python programs in sand3d (bundled, Apache-2.0) and build them in background Blender - named parts, booleans, fillets, shells, materials and real joints (hinges, slides, spinners) - then export a GLB with the joints in node extras, plus URDF, USDA, OBJ or STL. A runner builds headless, fails on open meshes, proves two fresh builds give the same mesh, and renders a still; glbcheck verifies the GLB's parts, joints, size and triangle budget. Use when a game needs a chest, door, gate, lever, drawer, crane or any articulated prop made by code that a person can read and re-run. Python 3 and Blender 4.5 or 5.2 LTS; nothing to pip install.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **sand3d-props 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/sand3d-props/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **sand3d-props 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# sand3d props

中文说明见 `SKILL.zh.md`. Module: **Art & assets** · Tier: **Advanced** · GameSkill original (MIT), bundling sand3d 1.6.3 (Apache-2.0).

sand3d (Sandflow) is a modelling vocabulary written for LLMs: a prop is a short program of named parts, edits and
joints over Blender's `bpy`, millimetres by default, deterministic. This skill ships the library unchanged in
`vendor/sand3d/`, a runner that builds a program in background Blender without installing anything, and a GLB
checker, so an agent can write a prop, build it, look at it and prove it moves as intended.

![our supply chest, posed open](shots/supply-chest-open.png)

## Steps
1. **Read** `references/sand3d-api.md` (the whole API, about 3,600 tokens) before writing, and
   `references/sand3d-guidelines.md` for how to structure parts. Write `import sand3d as s3d`, never `from sand3d import *`.
2. **Write** a program: a function that builds the prop at rest and returns `s3d.assembly(...)`. Name every part.
   Place parts first, then declare joints (`s3d.joint(name, child, frame, kind=..., axis=..., range=...)`).
   A second function can `s3d.pose(...)` it for a still or a test.
3. **Build**: `python3 tools/s3d.py build my_prop.py:prop --out out/prop.glb --render out/prop.png --twice`
   (Blender from `--blender`, `$BLENDER` or PATH). It fails on build errors (sand3d's messages name the fix),
   on parts with open edges, and when two fresh processes disagree.
4. **Look** at the render. Then **check** the GLB the game will load:
   `python3 tools/glbcheck.py out/prop.glb --expect-joint lid_hinge=revolute --size 0.74,0.474,0.61 --max-tris 2000`.
5. Export `--also out/prop.urdf` (or `.usda`, `.obj`, `.stl`) when another tool needs it.

## Rules
- Size props in real units (mm by default; `s3d.export` writes metres). Give the size you expect to glbcheck.
- Every moving part gets a joint with a range; pose inside the range (the build fails outside it).
- Keep the triangle budget in the check; fillets and text add triangles fast.
- Only original props. Never model a remake of an object from an existing game, film or brand.

## Example
`example/supply_chest.py`: a supply chest for an original top-down survival game: plinth with a drawer bay, a
shelled body with metal straps, a filleted lid on a rear hinge (0-110 degrees), a hasp on its own hinge and a
drawer that slides 0-260 mm. `chest_open()` poses it. `example/broken_pose.py` poses the lid past its range on purpose.

## Engines
The GLB is Y up in metres with each joint as an empty whose `extras.s3d_joint` holds name, type, axis and limits;
Godot keeps extras as node metadata and Blender as custom properties. Rebuild the motion in the engine from those
(a hinge as a pivot node, a slide as a tween along the axis). Pairs with `godot-blender-import-hook` for colliders
and `glb-godot-acceptance` for the drop test.

## Tests
`BLENDER=/path/to/blender python3 test/run_tests.py`: 14 checks on Blender 5.2.3 (bundled library unchanged,
build, closed meshes, determinism, joints and size in the GLB, URDF joints, posed geometry, broken pose rejected,
checker failures, missing Blender, render).
