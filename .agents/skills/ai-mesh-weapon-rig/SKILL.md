---
name: ai-mesh-weapon-rig
description: Turn one prop mesh (hand-built, or generated from an image by an image-to-3D model) into a first-person viewmodel GLB. It splits the mesh into parts by material or baked texture colour from a small parts spec, orients and scales it, rigs rigid parts on root, slide, trigger and mag bones with muzzle, eject, mag and grip sockets, bakes fire, reload and inspect clips, measures the mechanism (the mag drops clear, the slide travels, the muzzle faces forward) and checks the GLB. A three.js FPS viewer plays the clips on shoot, R and F and puts the muzzle flash on the socket. Use when the user wants an AI-generated or modelled gadget, tool or toy weapon prop split into moving parts, rigged and animated for a first-person game, or wants to check a viewmodel GLB. Prototype quality: generated meshes still need 30-60 minutes of cleanup. Fictional props only, never real firearms or another game's weapons.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **ai-mesh-weapon-rig 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/ai-mesh-weapon-rig/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **ai-mesh-weapon-rig 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# AI mesh → weapon viewmodel rig

中文说明见 `SKILL.zh.md`. Module: **Art assets** · Tier: **Advanced** · Prototype quality · GameSkill 出品 (MIT).

![rig and FPS hookup](shots/sheet.png)

The tested example is a **hand-built, seamless fictional prop**: the "rivet launcher", a toy tool made for this
skill. It has six closed primitives, and each part's colour is listed in `example/rivet-launcher.parts.json`.
The same script also runs the **AI route**, splitting a generated mesh by its baked texture colours.
That route works, but the output is a prototype (see "Expect cleanup").

## Run it
```bash
node tools/check-spec.mjs example/rivet-launcher.parts.json        # lint the spec, print the prompt colours
blender -b --factory-startup -P blender/rig_prop.py -- \
  --spec example/rivet-launcher.parts.json --out out/rivet-launcher.glb --report out/report.json --renders out/renders
node tools/validate-glb.mjs out/rivet-launcher.glb                 # exit 0 pass, 1 problems, 2 unreadable
node test/serve.mjs 8785   # open http://localhost:8785/viewer/index.html  (?glb=<url>, ?demo, ?box)
npm test                   # 10 Node tests (spec linter, GLB reader, shipped example), no Blender
BLENDER=/path/to/blender npm run test:blender   # 11 checks: build, mechanism, AI route on a stand-in mesh
npm ci && npm run test:browser                  # 9 checks in headless Chrome: clips, flash, reload, fallback
```
Blender 4.2+ (tested on 5.2.3). There are no Python packages. Blender's bundled numpy is used for the AI route.

## What the rig contains
| Item | Value |
|---|---|
| Deform bones | `root` (body, grip, nozzle), `slide` (top cover), `trigger`, `mag` (cartridge) |
| Sockets | `socket_muzzle` (front of the nozzle), `socket_eject` (on the slide), `socket_mag`, `socket_grip` |
| Skinning | rigid: every vertex weighted 1.0 to one bone, so parts never bend |
| Clips (30 fps) | `fire` 0.3 s (trigger, cover kick, small rise), `reload` 1.53 s (tilt, cartridge drops 0.16 m and returns, cover cycles), `inspect` 2 s |
| Axes | Blender +Y forward, Z up, metres; the GLB is Y-up with -Z forward, which matches a three.js camera |
| Example size | 632 triangles, 88 KB |

The mechanism check measures each clip in Blender. The cartridge's top must clear the body, the slide must travel
between half and all of `travel.slide_m` relative to the root, and the muzzle must be the front-most point.
The validator then reads the GLB with no dependencies and checks these:
- bones, sockets and clip lengths;
- no vertex with two influences, and none with no weight;
- every moving bone moves vertices;
- the triangle budget;
- the muzzle is the front-most socket.

## The parts spec
```json
"body":  { "color": [235,110,30], "bone": "root", "build": { "shape": "box", "size": [0.05,0.22,0.075], "at": [0,0,0] } },
"rig":    { "root_at": "grip", "slide": "cover", "trigger": "trigger", "mag": "mag", "muzzle": "nozzle" },
"orient": { "method": "pairs", "forward": ["grip", "mag"], "up": ["grip", "cover"] },
"hints":  [ { "among": ["nozzle", "cover"], "part": "nozzle", "rule": "front", "fraction": 0.18 } ]
```
- `build` is only used by the hand-built route. `color` is used by both routes. `fictional: true` is required.
- `orient` uses two pairs of **strongly coloured** parts. `pairs` takes forward straight from the first pair and makes up
  perpendicular to it. `pca` snaps both to the mesh's principal axes instead.
- `hints` separate parts whose colours are too close to tell apart on a shaded texture. Here that is the silver
  nozzle (the front 18 %) and the grey cover. `check-spec` refuses close colours that have no hint, rejects
  names of real firearms, makers and games, and warns when a grey is used for orientation.

## AI route: image → mesh → rig
1. Design an invented prop with one flat, clearly different colour per moving part. Put the colour list from
   `check-spec` in the image prompt, and use a plain background and a side three-quarter view.
2. Make a mesh with an image-to-3D model you are allowed to use. We tested TripoSR (MIT, CPU, about 3 minutes) and used
   its textured OBJ.
3. `blender ... -- --spec your.parts.json --out out/prop.glb --report out/report.json --renders out/renders --obj mesh.obj --texture texture.png`
   The script does these steps in order:
   1. applies the importer's 90° rotation;
   2. welds UV-seam duplicate vertices (a TripoSR OBJ looks like 10 k loose pieces until they are welded);
   3. labels every face by its nearest palette colour in opponent colour space and smooths the labels by neighbour vote;
   4. orients the mesh from the part pairs, scales it to `length_m` and applies the hints;
   5. merges fragments under 5 % into the part around them;
   6. cuts the parts, fills the holes and decimates to about 12 k triangles.
4. Read `report.json`. Check the fragments per part, the open edges before and after capping, the non-manifold edges and the mechanism.
   Then look at the renders and validate the GLB.

`npm run test:blender` tests this route with no generator. It remeshes the example into one fused shell, bakes the
colours into a texture, tilts it, saves it as an OBJ and then runs the AI route on it.

### Expect 30-60 minutes of cleanup per generated prop
Results from our spike on a real TripoSR mesh (198,738 faces) of the rivet launcher are in `shots/ai-route.png`:
- Orientation, the split and the mechanism worked. Each part was one fragment, except the cover with 5. The cartridge drops 0.16 m clear and the slide moves 0.045 m.
- **There is no hidden geometry.** A generator only makes the outside, so when the cartridge drops you can see through the
  body, where there is no magwell. Model a magwell or cap, or design the reload so the cut stays hidden.
- **The cuts are jagged.** The body still had 223 open edges after hole-fill, and the grip and cover had 139 each, plus thin slivers
  along the seams. Clean them up in Blender: knife a straight cut line, bridge or grid-fill the cap, and delete the slivers.
- **The surface is blobby.** It is fine for greyboxing, game jams and a first playable, but not for a hero weapon.
- Colour splitting only works on a part-coloured design. A realistic or single-material mesh has to be split by
  hand in Blender. This script does not cover that case.

## FPS hookup (`viewer/`)
The viewer is our Pier Range example from `threejs-fps-weapon-feel`, with GLTFLoader added. The GLB replaces the box carbine:
- every shot plays `fire`;
- R plays `reload`, and fire never interrupts reload or inspect;
- F plays `inspect`;
- the muzzle flash and its light follow `socket_muzzle` every frame;
- when aiming, the prop drops a little so the cover stays below the sight line.

Use `?glb=<url>` for your own GLB and `?box` for the original carbine. A load error is shown in `__fps.rig.error`.

## Pitfalls
- Using the OBJ without applying the importer rotation: the vertex data is then 90° off from what you see.
- Using PCA alone for orientation: the grip and cartridge pull the long axis off the barrel. Use the part pairs.
- Using greys to orient or to tell parts apart: shading makes greys overlap. Use spatial hints.
- Using smooth weights from automatic weighting: the parts bend. Keep one bone per vertex.
- Leaving `export_all_influences` on: viewmodels need 4 influences at most, and here there is one.
- Using real gun names, manufacturer marks, another game's weapons or downloaded gun models: they are a DMCA or trademark risk. Invent the prop.

## Credits
The idea of splitting an AI-generated mesh into parts and rigging it as a first-person weapon comes from a post by
[@Graalitoo](https://x.com/Graalitoo/status/2115007986670489799) (link only; no code, mesh or file was used).
TripoSR ([VAST-AI-Research/TripoSR](https://github.com/VAST-AI-Research/TripoSR), MIT) was used in our tests, and
no TripoSR code ships here. The viewer is adapted from our own `threejs-fps-weapon-feel`. three.js r186 is MIT. The code, the prop
and the text are ours. See `CREDITS.md`.
