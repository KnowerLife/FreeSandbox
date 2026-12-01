---
name: multiview-to-web-3d-asset
description: Turn a concept (character, prop, vehicle) into a web-ready glb: consistent front/side/back reference images, any image-to-3D provider or 3D-generation MCP server (Hi3D/Hitem3D, Tripo, Hunyuan3D, or local TripoSR), then a tested gltf-transform pass that simplifies the mesh (including UV-seam-locked AI meshes), fixes orientation, resizes textures, applies Draco and builds LODs, checked against a triangle/size budget and a measured shape deviation. Use when the user has an AI-generated or scanned 3D model that is too heavy for the browser, asks for "image to 3D for my web game", LODs, Draco/glb compression, a polygon or file-size budget, an agent loop around a 3D-generation MCP, or multi-view reference prompts for 3D generation.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **multiview-to-web-3d-asset 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/multiview-to-web-3d-asset/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **multiview-to-web-3d-asset 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Multi-view reference → web-ready 3D asset

中文说明见 `SKILL.zh.md`. Module: **Art assets** · Tier: **Advanced** · gameskill.dev original (MIT).

Raw image-to-3D output is usually far too heavy for a web game: 100k+ triangles and 2K–4K textures
for a prop that fills 5% of the screen. This skill covers the whole path and puts a measured budget
and shape gate at the end, so "looks fine" becomes "passes `inspect-glb`". Tested on a real
TripoSR output (277,732 triangles, 14.19 MB), not only on clean sample files.

## Pipeline
1. **References**: one fixed description and the same style for front, side and back views
   (`prompts/multiview-reference.md`). Plain background, orthographic-looking, neutral pose.
2. **Generate**: send the references to any image-to-3D provider (`providers.md`), by hand or from
   the agent through a 3D MCP server (`mcp-loop.md`). Ask for glb with PBR textures. Record the
   provider, model version and its licence terms next to the file.
3. **Inspect the raw file**: `node scripts/inspect-glb.mjs raw.glb --preset web-prop`. Expect a FAIL.
4. **Optimise**: `node scripts/optimize-glb.mjs raw.glb out/prop.glb --preset web-prop`
   (weld → meshoptimizer simplify → seam-crossing pass if stalled → texture resize → prune → Draco).
   Add `--rotate z:30,y:-45` when the model comes out tilted (see Pitfalls). Every run prints the
   shape deviation against the raw file.
5. **LODs (optional)**: `--lods 1,0.5,0.2` writes `prop_lod0/1/2.glb`, each with half the texture size.
6. **Self-check**: `inspect-glb.mjs out/prop.glb --preset web-prop --ref raw.glb --max-deviation 1`,
   then `CHECKLIST.md`. Exit code 0 = within budget and shape, 2 = over.
7. **Load it**: with `DRACOLoader` in three.js (see the pairing skill `threejs-glb-scene-assembly`).

## Setup
```bash
npm install                    # @gltf-transform/*, meshoptimizer, draco3dgltf, sharp
node scripts/fetch-sample.mjs  # CC0 Khronos test assets into samples/ (needs network once)
npm test                       # 15 tests; the 3 real-AI tests run when samples/ai-raw.glb exists
```

## Budgets (presets in `scripts/lib.mjs`, ours; tune per project)
| Preset | Triangles | File | Texture | Draw calls | Materials |
|---|---|---|---|---|---|
| `web-hero` | 50,000 | 3 MB | 2048 px | 10 | 4 |
| `web-prop` | 10,000 | 1 MB | 1024 px | 4 | 2 |
| `mobile-prop` | 3,000 | 400 KB | 512 px | 2 | 1 |
Override any of them: `--max-tris 6000 --max-bytes 600000 --texture 1024`. `--ratio 0.4` sets the
simplify ratio directly. `--error 0.01` is meshoptimizer's error cap (1% of mesh size); the script
doubles it up to 4 times when the cap stops it above the triangle budget, stops early when a pass
gains under 2%, and then switches to the seam-crossing pass (`mode: permissive` in the report;
force it with `--permissive`). `--max-deviation 1` fails the run when the p95 shape deviation
exceeds 1% of the bounding-box diagonal.

**Shape deviation** = points sampled on each surface, measured to the nearest triangle of the other
(both directions); mean, p95 and max as % of the raw file's bounding-box diagonal. Max is close to
the Hausdorff distance and is usually one thin part (a rope, a mast tip); judge by p95.

## Measured on real files (2026-10-28, Node 20, gltf-transform 4.5.1, meshoptimizer 1.3)
| Input | Command | Result |
|---|---|---|
| WaterBottle.glb (Khronos, CC0) 8.97 MB, 4,510 tris, 4× 2048 PNG | `--preset web-prop` | 448 KB, 4,510 tris, 1024 px, Draco: PASS, shape p95 0.002% |
| same | `--preset mobile-prop` | 134 KB, 2,908 tris, 512 px: PASS, shape p95 0.048% |
| same | `--preset mobile-prop --webp` | 42.1 KB (WebP textures need `EXT_texture_webp` support) |
| Lantern.glb (Khronos, CC0) 9.56 MB, 5,394 tris | `--lods 1,0.5,0.2 --preset web-prop` | 949 KB / 289 KB / 97 KB; 5,394 / 2,696 / 1,307 tris; p95 0.002 / 0.016 / 0.369% |
| synthetic dense blob, 180,000 tris, 5.06 MB | `--max-tris 10000` | 28 KB, 9,401 tris, bounds within 0.1% |

### Real AI output: TripoSR boat (277,732 tris, 2048 px baked atlas, 14.19 MB)
Genuine image-to-3D output, generated for this test from a fictional rowboat image with TripoSR
(MIT; https://github.com/VAST-AI-Research/TripoSR, weights `stabilityai/TripoSR`) on CPU:
marching cubes 384, `--bake-texture --texture-resolution 2048`, 2 min 48 s on 8 cores, no GPU.
Raw: 277,732 triangles, 227,491 vertices, one 2048×2048 PNG (3.57 MB), 14.19 MB, one material.
All runs with `--rotate z:30,y:-45` except where noted; times are wall clock on the same box.

| Command | Triangles | File | Texture | Shape mean / p95 / max | Mode | Time |
|---|---|---|---|---|---|---|
| `--preset web-hero` (no rotate) | 48,500 | 1.59 MB | 2048 px | 0.023 / 0.072 / 0.56% | seam-safe | 4.7 s |
| `--preset web-prop` | 9,700 | 774 KB | 1024 px | 0.124 / 0.381 / 0.96% | permissive | 5.5 s |
| `--preset mobile-prop` | 2,908 | 239 KB | 512 px | 0.139 / 0.402 / 1.37% | permissive | 3.9 s |
| `--preset web-hero --lods 1,0.05,0.01` | 48,500 / 13,886 / 2,776 | 1.59 MB / 785 KB / 236 KB | 2048 / 1024 / 512 | p95 0.072 / 0.125 / 0.289% | seam-safe / permissive / permissive | 15 s |

What the real file taught us (none of it showed up on the Khronos samples):
- **UV seams lock the default simplifier.** TripoSR bakes onto an xatlas atlas with thousands of
  islands. Seam-preserving simplification stalled at 40,174 → 18,286 → 12,550 → 10,642 → 9,958
  triangles as the error cap went 1% → 16%: the 3k and 10k budgets were unreachable. The
  seam-crossing pass (meshoptimizer `Permissive` + `Prune`, UVs weighted) reaches them with p95
  under 0.5%. Expect some texture smearing along the old seams: check the `wire` render.
- **Output is in the camera frame of the input picture.** A three-quarter view from above came out
  tilted about 30° with the hull diagonal; `--rotate z:30,y:-45` stood it up with the bow on +Z.
- **Marching-cubes fragments.** `Prune` drops the small floating islands isosurface extraction leaves.
- **The baked albedo is dark** (lighting is partly baked in); the scene skill adds a fill light.
Before/after renders: `shots/ai-compare.png`, `shots/ai-compare-wire.png`, `shots/ai-compare.gif`
(raw rotated only, vs `mobile-prop`). The optimised boat is `examples/boat-triposr.mobile-prop.glb`
and is the player boat in `threejs-glb-scene-assembly`. Older sample renders: `shots/compare*.png`,
`shots/compare.gif` (WaterBottle). Serve the folder over http and open `preview/compare.html`.

## 3D MCP: agent auto-modeling loop
Let the agent generate, inspect, optimise and re-inspect on its own; full configs and sources in
`mcp-loop.md`:
generate (MCP) → `inspect-glb --json` → `optimize-glb --report` → `inspect-glb --ref raw --max-deviation 1`
→ ship on exit 0, otherwise follow the retry rules (max 3 paid generations without asking).
- **Hi3D / Hitem3D** (hosted): Streamable HTTP `https://mcp.hitem3d.ai/mcp`, header
  `Authorization: Basic base64(client_id:client_secret)` (https://docs.hi3d.ai/en/mcp-tools). Works in
  Cursor (`~/.cursor/mcp.json`, vendor example), Claude Code (`claude mcp add --transport http … --header`)
  and Codex (`[mcp_servers.x] url + env_http_headers` in `~/.codex/config.toml`).
- **Tripo**: the Tripo CLI runs as an MCP server (`tripo mcp`), plus the alpha `tripo-mcp` Blender bridge.
- **Hunyuan3D**: Tencent CloudBase "Hunyuan 3D MCP" template (you deploy it; Tencent Cloud keys), or
  `mcp-for-blender`, which also drives Tripo, Rodin and Meshy.
- All hosted routes are metered. The free route we measured is TripoSR on CPU (above).
- **Hi3D v1.0 licence, re-read 2026-10-28** from
  https://github.com/hi3d-official/Hi3Dv1.0/blob/main/LICENSE: commercial use permitted (2.1); a
  product using Hi3D above 200,000 MAU or USD 1M monthly revenue must apply for a separate licence
  within 60 days (5.1); integrating products show "Powered by Hi3D 1.0" (7), but only using generated
  output files does not trigger that, and outputs are not claimed by the licensor (7, 9); the
  Hunyuan3D-2mini first stage is excluded and keeps its own licence (10).

## Pitfalls
- **Seams stop simplification.** UV and normal seams split vertices; `weld()` merges only identical
  ones. The script now detects the stall and crosses seams; if the texture smears badly, re-bake
  on fewer UV islands in a DCC instead.
- **Texture memory ≠ file size.** A 2048² PNG is ~16 MB on the GPU whatever it weighs on disk. The
  texture cap matters more than the file cap on mobile. KTX2/Basis is the next step if VRAM is tight.
- **Draco needs a decoder** at load time (≈190 KB wasm). For a single tiny prop, `--no-draco` can be
  smaller overall. Draco also quantises positions (14 bits here): fine for props, check hero close-ups.
- **AI meshes often come in at arbitrary scale and orientation** (Hi3D v1.0 normalises to unit
  radius; TripoSR keeps the input camera's tilt). Fix orientation once with `--rotate` after looking
  at front/side/top renders; fix scale in the scene loader, where the game's units live.
- **Hidden sides are guesses.** Providers complete the back from the references; always look at the
  back view before you ship.
- **Licence travels with the file.** Keep `provider`, `model version`, `licence`, `date` in a
  sidecar note for every generated asset (see `providers.md`).

## Combine with other skills
- `threejs-glb-scene-assembly` (Starter): loads the optimised glb with GLTFLoader + DRACOLoader.
- Character turnaround sheets (front/side/back views of one character, e.g. turnaroundsheet.com
  packs you own) are ready-made inputs for step 1.
- Pixel / sprite skills: render the optimised model from 8 directions to get sprites from 3D.
- Performance skills: use the LOD files with `THREE.LOD` and check draw calls in the profiler.

## Credits
Inspired by a workflow shared by @gkxspace on X (https://x.com/gkxspace/status/2114923036516471083):
multi-view concept art → image-to-3D → LOD + Draco → three.js. The text, scripts, budgets and tests
here are our own. Test assets: Khronos glTF-Sample-Assets WaterBottle (Microsoft, CC0-1.0) and
Lantern (Microsoft/sbtron, CC0-1.0); the AI test model is our own TripoSR (MIT) output. See `CREDITS.md`.
