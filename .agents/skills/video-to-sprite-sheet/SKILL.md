---
name: video-to-sprite-sheet
description: Turn a short clip of one character animating on a plain background (an image-to-video result, a green-screen recording, a 3D render) into a game-ready sprite sheet - auto-detected key colour, despill, hard alpha, an automatically found seamless loop, one crop box for every frame so nothing jitters, bottom-centre anchor, box downscale to a fixed cell, optional colour budget or fixed palette - and export PNG, JSON and a Godot 4 SpriteFrames .tres. Python 3 standard library plus ffmpeg; tested on an original walk-cycle clip with H.264 noise and loaded in Godot 4.7. Use when an agent has an animation clip and needs frames for a 2D game, or when generated sprite animations pop at the loop, wobble or keep a green halo.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **video-to-sprite-sheet 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/video-to-sprite-sheet/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **video-to-sprite-sheet 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Video to sprite sheet

中文说明见 `SKILL.zh.md`. Module: **Art & assets** · Tier: **Starter** · GameSkill original (MIT).

Image-to-video models and screen recordings give smooth motion but not sprites: a green background, soft edges with
green spill, a loop that does not close, a character that drifts a pixel or two, far too many frames and colours.
`tools/vid2sheet.py` does the deterministic part in one command, so the only judgement left is whether the motion is
good.

![Kettlebot walk, 6 frames, from our test clip](shots/kettlebot-walk.png)

## Steps
1. **Get a clip**: one character, whole body in frame, on a flat background that does not appear on the character
   (green for warm characters, magenta or blue for green ones), camera locked, 2-4 s, the action repeated at least
   twice. Ask for a loop if the generator supports it.
2. **Convert**: `python3 tools/vid2sheet.py clip.mp4 --out out --name hero_walk --fps 12 --cell 64 --colors 16`
   - `--key auto` reads the corners; pass `--key 00ff00` when the corners are not background.
   - `--sim` (default 0.18) widens or narrows the key; raise it if a halo is left, lower it if the character loses pixels.
   - `--loop auto` picks the closest-matching start and end between `--min-frames` and `--max-frames`; `all` or `START:END` override it.
   - `--palette file.txt` maps onto a fixed palette instead of `--colors`.
   - `--res-dir res://sprites/` sets the texture path inside the Godot `.tres`.
3. **Read the output**: `loop i:j seam d` (under 0.01 is invisible, a WARN above `--max-seam` means it will pop),
   `colours n`, and the `jitter_px` in the JSON. Then look at the PNG at 4x.
4. **Use it**: Godot 4: copy the PNG and `.tres` into the project and assign the `.tres` to an AnimatedSprite2D. Web or
   other engines: the JSON lists every frame rectangle, the fps, the loop and the anchor (bottom-centre).

## Rules
- One action per clip and one sheet per action (walk, idle, attack); keep the same `--cell` and `--work` for every
  action of a character so they line up.
- Never trace or convert clips of characters from existing games, films or brands; only original characters.
- If the seam stays high, regenerate the clip; do not hide it by dropping frames by hand.

## Example
`example/make_clip.py` renders Kettlebot, our original kettle-shaped robot, walking on a noisy green screen and encoded
at H.264 CRF 28 like a generated clip. `example/sweetie16.txt` is a palette file.

## Tests
`GODOT=/path/to/godot python3 test/run_tests.py` (needs ffmpeg): 15 checks - clip, auto key, loop of a whole cycle, sheet
and JSON layout, hard alpha, no green fringe, colour budget, anchor and centring, jitter, fixed palette, Godot 4 loads
the SpriteFrames, and three failure cases.
