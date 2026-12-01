---
name: pixel-snap-cleanup
description: Turn AI "fake pixel" art (soft edges, uneven cells, hundreds of near-identical colours, half-transparent fringes) into true pixel art at the grid you want - snap to a real grid with the bundled Pixel Snapper, force 0/255 alpha and a fixed palette, hit the exact size, then check it is CLEAN and imports crisp into Godot 4. Use when an image model, upscaler or screenshot gives you a sprite, tile or animation frames that should be pixel art but are not, before they go into a game. Python 3 standard library plus Rust (cargo) to build the snapper once.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **pixel-snap-cleanup 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/pixel-snap-cleanup/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **pixel-snap-cleanup 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Pixel snap cleanup

中文说明见 `SKILL.zh.md`. Module: **Art pipeline** · Tier: **Starter** · GameSkill original (MIT), bundling
[Pixel Snapper](https://github.com/Hugo-Dz/spritefusion-pixel-snapper) (MIT, Hugo Duprez).

Image models draw things that look like pixel art at a glance but are not: each "pixel" is 5-10 real pixels of a
slightly different size, edges are blurred, there are hundreds of colours and the outline is half-transparent.
In a game that shows as shimmering, mushy edges and colour noise. This skill gets back the sprite the image was
pretending to be: a small PNG at a fixed grid, one colour per cell, alpha only 0 or 255, colours from your palette.

![left: AI-looking input, right: cleaned 32x32 shown 8x](shots/before-after.png)

## Before you start, ask
1. **The grid**: how many art pixels wide and high (32x32, 16x16, 48x64...). Do not guess it from the image if the
   user knows it; auto-detection is the step most likely to be wrong.
2. **The palette**: a fixed list of hex colours (PICO-8, the game's own) or "keep up to N colours".
3. **One image or animation frames**: frames must share one pixel size, so they go in one call.

## Run it
```bash
SNAPPER=$(sh tools/build_snapper.sh | tail -1)        # once; builds the bundled Pixel Snapper with cargo
python3 tools/snap.py "$SNAPPER" in.png sprite.png --grid 32x32 --palette 1d2b53,7e2553,ff004d,ff77a8,fff1e8,008751,00e436,ab5236,ffccaa,000000
python3 tools/snap.py "$SNAPPER" f0.png f1.png f2.png f3.png --out-dir frames --grid 32x32 --colors 16   # frames
python3 tools/pixtool.py sheet sheet.png frames/*.png --json sheet.json --fps 8   # sheet + Aseprite-style JSON
python3 tools/pixtool.py upscale sprite.png preview.png 8                           # preview for people only
python3 tools/godot_import_check.py "$GODOT" sprite.png --size 32x32                 # optional, Godot 4
```
`snap.py` prints PASS / FAIL per image and exits 0 only if every one ends CLEAN at the grid size.

## What snap.py does (and what to do when it fails)
1. **Snap** with Pixel Snapper's auto-detect. If the result is not the grid you asked for (it can come out 32x30
   or 27x27), it runs again with `--pixel-size = input width / grid width`. Frames always use that fixed size.
2. **Finish** (`pixtool finish`): alpha below 128 becomes 0, the rest 255; every colour goes to the nearest
   palette entry.
3. **Fit** (`pixtool fit`): removes or adds fully empty rows/columns to reach the exact size. If art would be cut
   it stops with `FAIL fit` - the grid is wrong or the input is cropped; ask, do not force it.
4. **Check** (`pixtool check`): `binary_alpha`, `colors` (<= --colors), `uniform_blocks`, `off_palette`; prints
   CLEAN or NOT CLEAN. Use it on any PNG, also on art you did not snap.

| Failure | Fix |
| --- | --- |
| auto-detect size wrong and the retry still fails | the image is not a uniform grid (perspective, rotation, mixed scales): crop to one sprite, or redraw at the target size |
| `FAIL fit` | wrong `--grid`, or the sprite touches the edge of the input; check the grid with the user |
| `FAIL colors` | pass `--palette`, or raise `--colors` if the art really needs more |
| `FAIL off_palette` | the palette is missing a colour the art needs; add it or accept the nearest match |
| frames jitter in the game | frames were snapped one by one; snap them in one `--out-dir` call |
| blurry in Godot | Project Settings > Rendering > Textures > Default Texture Filter = Nearest; import Lossless, no mipmaps |

## Rules
- Keep the cleaned PNG at 1x in the game; scale with the camera or integer stretch, never ship `preview.png`.
- Do not "fix" a sprite by hand-editing the AI image at full size; snap, then edit the 32x32 result.
- Compare the result with the input (`shots/before-after.png` style) before calling it done: snapping fixes the
  grid, not bad drawing.

## Self-check
- `snap.py` ends with PASS ... CLEAN for every image, at the grid the user asked for
- `pixtool check` passes with the agreed palette, alpha only 0/255
- frames: one `--out-dir` run, sheet size = frames x grid
- if the game is Godot: `godot_import_check.py` all PASS

## Files
- `tools/snap.py` the whole flow; `tools/pixtool.py` check / finish / fit / compare / sheet / upscale / fake
  (Python 3 standard library only); `tools/build_snapper.sh`; `tools/godot_import_check.py`
- `vendor/pixel-snapper/` Pixel Snapper 1.0.0 source and its MIT LICENSE, unchanged (commit 02f9315)
- `example/` our own moss-cap toadstool (`make_moss_cap.py`, `moss-cap.png`) and an AI-looking copy made with
  `pixtool fake` (`moss-cap-ai-look.png`) to try it on
- `test/run_tests.py` 30 checks: 5 scales/seeds, 4 frames, guards, Godot import
- Free CC0 pixel-art references if you need real examples: [Pixel Art Atlas 1.4M](https://huggingface.co/datasets/Angais/pixel-art-atlas-1.4m)
