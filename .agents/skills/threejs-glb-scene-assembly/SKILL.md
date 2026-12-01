---
name: threejs-glb-scene-assembly
description: Load a glb (including Draco-compressed) into a three.js scene asynchronously and assemble a small playable scene around it: GLTFLoader + DRACOLoader with a loading bar and error overlay, model normalisation (scale, pivot, shadows), a boat on an open sea with a sum-of-sines water shader and matching CPU probe buoyancy (heave, pitch, roll), throttle/rudder steering, circle colliders, sun + hemisphere light with shadows, a pooled particle system, and WebAudio-synthesised ambience, music and SFX with no audio files. Use when the user asks how to load a glb/gltf in three.js, gets "DRACOLoader" or decoder errors, wants a first 3D web game scene, a boat on water, a water shader, buoyancy or floating objects, simple collisions, particles, or procedural sound in the browser.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **threejs-glb-scene-assembly 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/threejs-glb-scene-assembly/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **threejs-glb-scene-assembly 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Three.js: load a glb and assemble a scene

中文说明见 `SKILL.zh.md`. Module: **Engine basics** · Tier: **Starter** · gameskill.dev original (MIT).

The demo, *Buoy Run*: sail a small boat across open water, through a chain of bobbing buoys,
around an island and rocks. The boat is a real AI-generated model (TripoSR, 277,732 triangles raw)
cut to 2,908 triangles / 239 KB by `multiview-to-web-3d-asset`. One file of wiring (`src/main.js`,
8 numbered sections) and one engine-free logic module (`src/logic.js`) that the Node tests cover.
W/S throttle, A/D rudder. ![scene](shots/scene.gif)

## Run it
```bash
node test/serve.mjs            # or: python3 -m http.server 8766
# open http://localhost:8766/  (glb and wasm need http://, file:// will not load them)
```
three.js r186 and the Draco decoder are vendored in `vendor/` so it runs offline. To use a CDN,
change the two import-map entries in `index.html` to
`https://cdn.jsdelivr.net/npm/three@0.186.1/build/three.module.min.js` and
`https://cdn.jsdelivr.net/npm/three@0.186.1/examples/jsm/`, and the decoder path to
`.../examples/jsm/libs/draco/gltf/`.

## Agent steps
1. **Loaders** (section 2): one `LoadingManager` for progress, `DRACOLoader().setDecoderPath(...)`
   pointing at a folder that holds `draco_decoder.wasm` + `draco_wasm_wrapper.js`, then
   `gltfLoader.setDRACOLoader(draco)`. Load with `await Promise.all([loader.loadAsync(url), ...])`
   and start gameplay only after it resolves. Catch and show errors on screen.
2. **Normalise the model** (`prepareModel`): measure with `Box3`, scale to a target length (bow on
   +Z), put the buoyancy pivot just above the keel, enable `castShadow/receiveShadow`, wrap it in a
   pivot group with rotation order `YXZ` (heading, then pitch, then roll). Physics moves the pivot,
   never the mesh. Never trust the file's scale.
3. **Colliders** (section 5): circles on the water plane `{x, z, r}` for the island and rocks;
   `resolveCircle` pushes the boat out (a reverse kick and a bump sound on first contact). Circles
   suit boats: no corners to snag on, and they cannot tunnel at full speed (tested).
4. **Water** (section 4): a `ShaderMaterial` on a 200 m plane that follows the camera in whole grid
   steps (an endless sea without swimming vertices). The vertex shader and `logic.waveHeight` use the
   same wave list. Fragment: depth colour, Fresnel, sun glint, crest foam, foam rings around every
   collider (same circle list as uniforms) and a bow wave under the boat. Change `WAVES` in one place.
5. **Buoyancy** (`buoyancyStep`): sample the wave at four hull probes (bow, stern, port, starboard),
   spring the hull towards their mean water line minus the draft, and turn the bow-stern and
   port-starboard height differences into pitch and roll springs. Four samples per frame, stable at
   20 fps. Buoys use the one-point `floatStep`.
6. **Steering** (`boatStep`): throttle with quadratic + linear drag, rudder that only bites with way
   on, slight lean in turns. `steerTo` is the autopilot the browser test uses.
7. **Lights**: hemisphere + one directional sun whose tight shadow box follows the boat, plus a fill
   light from the camera side (AI-baked albedo is dark). `outputColorSpace = SRGB`, ACES tone
   mapping. The custom shader ends with `#include <colorspace_fragment>`.
8. **Particles** (section 6): one `Points` with a fixed pool for wake spray (rate grows with speed)
   and the pickup burst; dead particles are parked off-screen; `DynamicDrawUsage` and `needsUpdate`
   once per frame. No allocation in the loop.
9. **Audio** (section 7): create the `AudioContext` on the first key/pointer event (autoplay
   policy). Noise buffer → lowpass → LFO-swelled gain for surf; a 25 ms look-ahead scheduler
   (`stepsInWindow`) for a pentatonic pluck loop; one-shot chime and bump.
10. **Loop**: clamp `dt` (≤ 50 ms) so a background tab doesn't teleport anything; eased chase camera
   off the stern quarter.
11. Run `npm test` (logic) and `npm run test:browser` (headless Chrome). Add a test whenever you add
   a mechanic to `logic.js`.

## Swap in your own model
`?model=./assets/your.glb` in the URL, or change `MODEL_URL`. The model should face +Z with Y up:
run it through `multiview-to-web-3d-asset` first (`--rotate` fixes tilted AI output, the presets fix
the budget). Move the `HULL.probes` to your hull's bow, stern and beam if it is not about 2.6 × 1.3 m.

## Tests (2026-10-28)
- `npm test`: 18 Node tests on waves, buoyancy (settles level at its draft on a calm sea, heaves /
  pitches / rolls on waves without blowing up at 20 fps, bow rises on a wave face), throttle, drag,
  rudder, autopilot, circle collisions (no tunnelling), particles, music scheduler.
- `npm run test:browser` (Chrome 156 headless, SwiftShader WebGL): 11 checks: async Draco load
  (2,908 tris), render loop advancing, frame has sea and hull colours, AudioContext `running` after a
  real key press, buoyancy measured in the page (heave 0.59 m, pitch 0.33 rad, roll 0.12 rad over
  1.8 s in our run), autopilot buoy pickups (score ≥ 2), a rock stops the boat under full throttle,
  **no console errors, page errors or failed requests**, and a missing glb shows an on-screen error
  instead of throwing. Writes `shots/scene.png` and the frames for `shots/scene.gif`.

## Pitfalls
- `THREE.DRACOLoader: ... decoder` / 404 on `draco_decoder.wasm`: decoder path is wrong or the
  server doesn't send `.wasm` (use any static server; `file://` fails).
- Model invisible: usually scale (AI meshes come in at 1 unit or 100 units) or the camera is inside
  it. `prepareModel` fixes both.
- Black or washed-out custom shader: missing `colorspace_fragment`, or lights/tone mapping applied
  twice. Keep the custom shader unlit and add your own sun term as here.
- Shadows blurry or missing: the directional shadow camera box is too large; fit it to the play area.
- No sound: the context was created before a user gesture and stays `suspended`. Create/resume it in
  a `pointerdown`/`keydown` handler.
- Water and buoyancy disagree: CPU and GPU wave code drifted. Keep one wave table and a test.
- Boat jitters or flips: probe springs too stiff for the frame time, or probes outside the hull.
  Keep `tilt` around 30 with damping around 7 and clamp `dt`; the test runs it at 20 fps.
- Boat sails sideways: the model's bow is not on +Z. Fix the file (`--rotate`), not the physics.
- The sea ends at the horizon: move the water plane with the camera in whole grid steps.

## Self-check
See `CHECKLIST.md`.

## Combine with other skills
- `multiview-to-web-3d-asset` (Advanced): makes the glb small enough first (the boat here is its output,
  from a raw TripoSR model).
- Game feel / hit juice skills: add camera shake and hit-stop to the pickup.
- Audio design skills: replace the synth placeholders with designed sounds later.
- Performance skills: LOD files + draw-call budget when the scene grows.

## Credits
Inspired by a workflow shared by @gkxspace on X (https://x.com/gkxspace/status/2114923036516471083).
Code and text are our own. Boat: our own TripoSR (MIT) output, optimised with
`multiview-to-web-3d-asset` (gameskill.dev, MIT).
three.js (MIT) and the Draco decoder (Apache-2.0) are vendored with their licences. See `CREDITS.md`.
