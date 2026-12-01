---
name: style-cards
description: Keep every asset in a game in one art style by writing the style down as a card with hard, checkable limits (canvas size, colour count and palette, alpha, triangle budget, flat or smooth shading, materials, textures, voxel grid) and checking each asset against it - and switch the whole look by switching the card. Ships 16 cards (pixel 16/32/four-tone/one-bit, fixed PICO-8 16, CGA 4, four-greens LCD and Endesga 32 palettes, flat vector, paper cut-out, ink two-tone, low-poly flat/gradient, chunky and micro voxel, toon), a stdlib PNG checker, a Blender GLB checker and a palette locker. Use when the user asks for consistent art, a style guide or art bible, wants to try their game in pixel, low-poly or voxel, or when AI-made assets drift in style, colours or detail.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **style-cards 1.1.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/style-cards/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.1.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **style-cards 1.1.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.1.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Style cards

中文说明见 `SKILL.zh.md`. Module: **Art** · Tier: **Starter** · GameSkill original (MIT).

A style is only a style if it has limits. "Cute low-poly" drifts after ten assets; "at most 1,500 triangles, flat
shading, 6 plain materials, no textures" does not, and a script can check it. A style card is that list, plus one
paragraph to paste into every request for art and a short list of things to avoid. To try the game in another
look, switch the card and remake the same subjects against it.

![one subject, three cards](shots/style-switch.png)

*The same lighthouse under pixel-32, low-poly-flat and voxel-chunky, each built by code and passing its card.*

## Use it
```bash
python3 tools/card.py                         # list the 16 cards
python3 tools/card.py low-poly-flat           # the block to paste into every asset request
python3 tools/check_image.py art.png pixel-32 # PNG against an image card (Python 3, no packages)
blender -b --factory-startup --python tools/check_mesh.py -- model.glb voxel-chunky   # GLB against a mesh card
python3 tools/pixelize.py render.png pixel-32 out.png --outline --preview 8           # lock a small render to a card
```
Each checker prints PASS / FAIL lines and exits 0 only when everything passes.

## Workflow
1. **Pick or write the card first.** Start from the closest card in `cards/` and change numbers, not adjectives. Ask the user to confirm it before making assets. Keep it in the project (`art/style-card.json`).
2. **Paste the card block into every request** for art, whether you draw it in code, model it in Blender, or ask an image or 3D model. Same block, every time.
3. **Check every asset** with `check_image.py` or `check_mesh.py`. A FAIL is fixed before the asset is used: lock colours with `pixelize.py`, merge materials, remove smoothing, snap to the grid, or remake it.
4. **Look at it next to the others.** The checks catch numbers; you still compare silhouettes, light direction and detail level by eye.
5. **Switching style**: copy the card you want, remake the same 3 to 5 key subjects against it, check them, and show the user a side-by-side sheet before converting anything else.

## The 16 cards
| Card | Kind | Hard limits (short) |
|---|---|---|
| pixel-32 | image | 32 px grid, 16-colour palette, binary alpha |
| pixel-16-tiny | image | 16 px grid, 8 colours, binary alpha |
| pixel-4-tone | image | 8 px grid, 4 fixed shades, opaque |
| pixel-pico8-16 | image | 8 px grid, the 16 PICO-8 colours, binary alpha |
| pixel-cga-4 | image | 8 px grid, black/cyan/magenta/white, opaque |
| pixel-dmg-green-4 | image | 8 px grid, 4 fixed LCD greens, opaque |
| pixel-endesga-32 | image | 16 px grid, the 32 Endesga 32 colours, binary alpha |
| one-bit-dither | image | 2 colours, opaque, ordered dither for mid-tones |
| flat-vector-2d | image | 12 colours cover 97% (edges may blend), no gradients |
| paper-cutout | image | 10 colours cover 97%, binary alpha |
| ink-two-tone | image | 3 colours, opaque |
| low-poly-flat | mesh | 1,500 tris, flat, 6 materials, no textures |
| low-poly-gradient | mesh | 3,000 tris, flat, 1 material, 1 gradient texture |
| voxel-chunky | mesh | 0.25 m grid, axis-aligned, 12 materials, no textures |
| voxel-micro | mesh | 1/16 m grid, axis-aligned, 24 materials |
| toon-outline | mesh | 8,000 tris, 4 materials, 1 texture |

For AI pixel art, pass a fixed-palette card's colours to `pixel-snap-cleanup` (`snap.py --palette`) and check the result here.

A card is JSON: `id`, `name`, `kind` (image or mesh), `use_for`, `limits`, `prompt`, `avoid`. Image limits:
`canvas_multiple`, `max_colours`, `coverage` (share of pixels the top colours must cover; 1.0 = exact), `alpha`
(`binary`, `none` or `any`), optional `palette`. Mesh limits: `max_tris`, `shading` (`flat` or `any`),
`max_materials`, `textures`, optional `grid` (metres) and `axis_aligned`.

## Example (in `example/`)
`make_examples.py` builds one subject, a lighthouse on a rock, three ways in Blender: a low-poly GLB, a voxel GLB
(only faces between filled and empty cells), and a 64x64 flat render that `pixelize.py` locks to the pixel-32
palette with a 1 px outline. The first low-poly build had 7 materials and failed its card; the gallery now shares
the roof colour. `test/run_tests.py` (29 checks) runs it all and also proves the checkers say no when they should.

## Do not
- Write a card with adjectives only. If a limit cannot be measured, it is a note, not a limit.
- Copy a named game's or artist's style into a card ("make it look like <game>"). Describe the limits you want instead.
- Pass an asset that fails "because it looks fine". Change the card on purpose, with the user, or fix the asset.
