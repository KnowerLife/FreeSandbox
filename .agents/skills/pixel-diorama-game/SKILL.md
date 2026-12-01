---
name: pixel-diorama-game
description: Build a small browser game as an isometric pixel diorama - one floating place on white, a fixed 30-degree orthographic camera, a 360x280 software-rendered canvas scaled by whole pixels, hue-shifted shading with ordered dither, long hard shadows, one readable physical action - plus pure-code ambient motion (rain, water rings, chimney smoke, embers, a flickering lamp) that loops without a seam. Ships Pixel Plays' renderer (MIT, no build step, no dependencies), our ambience kit and a tested example game. Use when the user wants a tiny pixel-art diorama game, a cosy isometric scene that moves, ambient pixel loops without sprite sheets, or asks why their pixel scene looks blurry, muddy or busy.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **pixel-diorama-game 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/pixel-diorama-game/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **pixel-diorama-game 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Pixel diorama game

中文说明见 `SKILL.zh.md`. Module: **Art** · Tier: **Starter** · GameSkill original (MIT); the renderer in `kit/engine.js` is Pixel Plays by Amir Mushich (MIT).

A pixel diorama game is one small place you can hold in your head: a jetty, a court, a rooftop, floating on white,
with one thing to do in it. Everything is drawn by code into a tiny canvas, so there are no sprites to make and
nothing to load. This skill gives the agent the look, the build order and the checks, and a renderer that already
does the hard parts (depth buffer, shadows, edges, figures, trees, wind).

![Skip Stone](shots/skip-stone.png)

![Skip Stone loop](shots/skip-stone-loop.gif)

## What is in the folder
| Path | What it is |
|---|---|
| `kit/engine.js` | Pixel Plays' software rasteriser, unchanged (MIT, `kit/LICENSE-pixel-plays`): `project`, `box`, `sphere`, `capsule`, `figure`, `growTree`, `growGrass`, `castShadow`, `applyShadows`, `shadeEdges`, `drawLeaves`, `drawTufts`, `rampOf`, `bayerAt`, `noise`, `hash` |
| `kit/ambience.js` | Our ambient layers: `rain`, `ripples`, `smoke`, `sparks`, `flicker`. Each is a pure function of `frame % period` |
| `example/skip-stone/` | Skip Stone: a rainy lake jetty; hold to wind up, release to skip a stone; five throws |
| `test/browser.test.mjs` | 15 checks in headless Chrome, writes `shots/` |

Run it: `node test/serve.mjs` and open `http://localhost:8770/example/skip-stone/`. Test it: `npm ci && npm test`.

## The look (keep all of these)
1. **One place, floating on white.** The ground is a rounded patch whose edge breaks up into dithered pixels. No frame, no sky, no HUD panels: the score is small monospace text in a corner.
2. **Low resolution, whole-pixel scale.** Draw at 360x280 and scale the canvas by an integer number of device pixels with `image-rendering: pixelated`. `fit()` in the engine does this; never let CSS stretch it to a fraction.
3. **A fixed camera.** Orthographic, 30 degrees down, 45 degrees around. Do not rotate or zoom it; compose the place to fit it.
4. **Colour ramps that shift hue.** Each material has five tones from `rampOf(colour)`: shadows lean violet, highlights lean warm. Pick base colours a little desaturated so the ramp has room.
5. **Dither only where it helps.** Big flat areas (water, grass, sand) use close tones with the 4x4 Bayer pattern. If two neighbouring tones are far apart, the dither turns into a checkerboard: bring them closer.
6. **Long hard shadows to one side.** One light, low, from the upper left; shadows fall screen-right. Bake static shadows once; only moving things cast shadows each frame.
7. **Readable figures.** People use flat bands, no dither, at least 3 px per stripe, a dark outline against the ground (`shadeEdges` gives this).
8. **One physical action.** Throw, dive, pump, catch, skip. Input is hold-and-release, drag or tap, and the same action works on keyboard (space) and touch.

## Ambient motion (pure code, seamless)
The place should feel alive when nobody plays. Use `kit/ambience.js`, or write layers by the same rules:
- **A period.** Pick one loop length in frames (48 at 12 fps is 4 s). Every layer is a function of `frame % period` only, never of elapsed time or a random number.
- **Whole cycles.** Anything that moves must finish a whole number of cycles in one period (a raindrop falls 2, 3 or 4 times; a smoke puff rises twice). That is what makes frame `period` identical to frame 0.
- **Stepped, not smooth.** Ambient things move in whole pixels at 8 to 12 fps; brightness changes in a few steps. Smooth sub-pixel motion looks like a filter, not pixel art.
- **Know where each layer may draw.** Ripples only on open water at ground depth, rain only over the scene, smoke anywhere. Pass a `put(x, y, colour)` that enforces it.
- **Respect reduced motion.** Under `prefers-reduced-motion: reduce`, freeze ambience at frame 0 and stop the wind (`STILL` in the engine).

## Build order
1. Write one line: the place, the time of day, the one action. *A rainy lake jetty at dusk; skip a stone.*
2. `groundColor(x, y, ix, iy, i)`: the patch shape, its materials and `kinds[i]` for each (water, path, grass). Look at it before adding anything.
3. `bake()`: static boxes, spheres, trees, baked shadows, `bakeOcclusion()`, then copy to `bakedPix` and `bakedZ`.
4. Game state and `update(dt)` with fixed sub-steps for anything physical. Keep the rules as numbers you can tune.
5. `draw()`: restore the bake, draw figures and moving props, wind, shadows, edges, then ambience, then any signal (power bar, arrow) on top.
6. A test hook on `window` (step, press, release, an ambience-only render) so a headless browser can check it.

## Checks before you call it done
- No console errors and no requests outside the page (everything is code).
- The canvas is 360x280 and its on-screen size is an integer multiple of it.
- Ambience frame `f` equals frame `f + period` pixel for pixel, and consecutive frames differ.
- The action has a range: a weak input fails, a good one succeeds clearly, and more skill gives more reward.
- Keyboard and pointer both play it; reduced motion holds still.
- Screenshot it at 3x and look: is the one action readable? Is anything muddy, flickering or a checkerboard?

## Do not
- Copy a real game's level, characters or logo, or a real artist's scene. Make a place of your own.
- Ship music or sounds you have no licence for. Pixel Plays' MP3 tracks are not under its MIT licence and are not included here.
- Add a framework or a build step. A single HTML file that loads `kit/engine.js` and `kit/ambience.js` is the point.
