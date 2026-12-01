---
name: image-to-3d-hero
description: Turn one character image into a playable third-person 3D hero with free, open-source tools only - front A-pose sheet, image-to-3D mesh (TripoSR or TRELLIS.2, MIT), auto-rig (UniRig, MIT, or Blender), five animations (Quaternius Universal Animation Library, CC0), then a Blender fix step and a three.js WASD controller. Ships a GLB acceptance check (scale, feet, facing from the hand bones, clip roles, size), a headless Blender script that fixes scale, ground, facing and clip names, a three.js hero kit that also fixes raw files at load, and a tested example. Paid tools (Meshy, Tripo, Mixamo) are listed as alternatives only. Use when the user has a character picture and wants it walking in a 3D game, asks how to rig or animate an AI-generated model, or has a GLB that is huge, faces backwards, sinks into the floor or has clip names the game cannot find.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **image-to-3d-hero 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/image-to-3d-hero/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **image-to-3d-hero 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Image to 3D hero

中文说明见 `SKILL.zh.md`. Module: **Art** · Tier: **Advanced** · GameSkill original (MIT).

From one picture to a hero you can walk around with WASD, using only free and open-source tools. The hard
part is rarely the mesh; it is the hand-off: the model is 100 times too big, faces away from the camera,
floats or sinks, and its clips are called `Armature|mixamo.com|Layer0`. This skill makes every hand-off checked.

## Free route (licences checked 2026-11-03)

| Step | Free tool | Licence | Runs on |
|---|---|---|---|
| 1. Front A-pose sheet | your own drawing, or an image model you may use commercially | yours | any |
| 2. Image to mesh | [TripoSR](https://github.com/VAST-AI-Research/TripoSR) | MIT (code and weights) | CPU works, NVIDIA GPU faster |
| 2. (higher quality) | [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) | MIT (code and weights) | NVIDIA GPU, 24 GB+ |
| 3. Rig and skin | [UniRig](https://github.com/VAST-AI-Research/UniRig) | MIT (code and weights) | NVIDIA GPU |
| 3. (CPU fallback) | Blender: fit a humanoid armature, Parent with Automatic Weights | GPL tool, your output is yours | any |
| 4. Animations | [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) | CC0 | any |
| 5. Fix and check | `tools/fix-hero.py` (Blender) + `tools/inspect-glb.mjs` | MIT | any |
| 6. Play | [three.js](https://github.com/mrdoob/three.js) + `example/web/` | MIT | browser |

Hunyuan3D 2.x is not on this list: its licence is custom and excludes some regions. Model weights can carry a
different licence from the code; read both before you use a new model.

**Paid alternatives, only if the user asks for them:** Meshy and Tripo (hosted image-to-3D, auto-rig and
animation, paid credits), Mixamo (free with an Adobe account, own terms). The tools here work the same on their
GLB output. Never put their API keys in a web page.

## Workflow

1. **Sheet.** Ask for (or make) a full-body front view in an A-pose: arms 30-45 degrees down, feet apart,
   plain background, flat even light (baked shadows end up painted on the texture), nothing crossing the body.
   Never copy a character from an existing game or film.
2. **Mesh.** Run TripoSR or TRELLIS.2 locally on the sheet. Keep the GLB. If it is over about 30k triangles,
   decimate first (see `blender-game-optimization`).
3. **Rig.** UniRig on a GPU; otherwise in Blender append the Quaternius rig, scale it to the mesh, and
   Parent with Automatic Weights. Using the Quaternius skeleton means its clips play without retargeting.
4. **Animate.** Pick five clips from the library: idle, walk, run, jump and one action (wave, attack...).
   Their names already match `tools/clip-aliases.json`; add patterns there for other names.
5. **Fix.** `blender -b --factory-startup -P tools/fix-hero.py -- raw.glb hero.glb --height 1.8`
   turns the hero to face +Z (from its hand bones, snapped to 90 degrees), scales it, puts the feet on y=0,
   centres it, scales location keys with it, and renames the clips to the five roles.
6. **Check.** `node tools/inspect-glb.mjs hero.glb` must end without FAIL lines (PASS when there is nothing
   to report). It reads the GLB itself: no packages.
7. **Play.** `npm ci`, then `node test/serve.mjs 8770` and open `http://localhost:8770/example/web/`.
   Put your file in `example/web/` and add `?model=your-hero.glb`, or replace `hero.glb`. `hero-kit.mjs` repeats the fixes at load and lists in the HUD anything it had to fix, so
   a bad export is visible, not silently giant.
8. **Godot instead:** import the fixed GLB; Godot 4.3+ treats +Z as the model front. Pair with
   `glb-godot-acceptance`.

## Self-check before calling it done

- Faces +Z; W walks away from the camera, S toward it
- 1.6-2.0 m tall, feet on y=0, not floating while idle
- All five roles map to a clip; jump lands; the action clip finishes and returns to idle
- Licence of every model, weight file and animation pack written down (CC0 or MIT here)
- No API key in any file the browser loads
- Under about 30k triangles and 2048 px textures for the web

## Worked example: Bram

`example/make-hero.py` builds Bram, a made-up low-poly figure, as a stand-in for steps 2-4: a skinned mesh with
11 bones and five clips, saved with the usual raw-output problems (centimetre scale, facing away, origin at the
waist, tool-style clip names) as `example/hero-raw.glb`. `tools/fix-hero.py` turns it into
`example/web/hero.glb`. Tests: `npm ci && node test/run.mjs --shot shots/hero.png` (Chrome; Blender 4.2+
for the Blender checks, `BLENDER=/path/to/blender`, skipped if missing). They check the clip roles on common
names, the inspector on both files, the Blender fix (and that it does nothing on a fixed file), that no paid
API or key is in the code, and the hero in headless Chrome with real key presses: walk, run, turn, jump, land,
wave, and the raw file fixed at load.

## Files

- `tools/inspect-glb.mjs`, `tools/fix-hero.py`, `tools/clip-aliases.json`
- `example/make-hero.py`, `example/hero-raw.glb`, `example/web/` (`index.html`, `game.mjs`, `hero-kit.mjs`, `hero.glb`)
- `test/run.mjs`, `test/serve.mjs`
