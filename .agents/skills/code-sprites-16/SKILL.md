---
name: code-sprites-16
description: Draw every sprite of a small browser game in code - text rows of palette indices over a locked 16-colour palette - and ship it with no image files. sprites.js (no dependencies) validates the data, bakes each frame once to an integer-scaled canvas with a mirrored copy, and draws by origin at whole pixels; tools/sprite_check.mjs (Node 22) fails ragged rows, illegal characters, empty or resized frames, too many colours and wrong sizes, and writes a PNG contact sheet to review. Includes Seed Courier, an original 16-colour platformer, tested in headless Chrome so every pixel on screen is a palette colour. Use when an agent makes a pixel-art browser game without an art pipeline, or when code-drawn sprites come out ragged, blurry or off-palette.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **code-sprites-16 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/code-sprites-16/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **code-sprites-16 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Code sprites (16 colours)

中文说明见 `SKILL.zh.md`. Module: **Art & assets** · Tier: **Starter** · GameSkill original (MIT).

Agents can draw pixel art as text. It goes wrong in predictable ways: a row one character short, a colour that is
not in the palette, a frame of a different size that makes the animation jump, smoothing that blurs it, text drawn
with `fillText` that adds dozens of off-palette shades. This skill keeps sprites as data, checks the data before
the game runs, and draws it the one way that stays crisp.

![Seed Courier, the example game](shots/seed-courier.png)

## Data
```js
export default {
  palette: ['#1a1c2c', /* ... up to 16 '#rrggbb' */],
  sprites: {
    hero: { fps: 8, origin: [6, 9], frames: [['....0000....', /* equal-length rows */], [/* frame 2 */]] },
  },
};
```
`.` or space is transparent; `0`-`9` and `a`-`f` are palette indices 0-15. `origin` is the pixel that lands on the
draw position (default bottom-centre); use `[0, 0]` for tiles and HUD pieces.

## Steps
1. Pick the palette first (16 colours or fewer) and write it into the data file. Never add a colour while drawing.
2. Draw every sprite as rows. All frames of a sprite are the same size.
3. **Check** before running: `node tools/sprite_check.mjs sprites.data.js --sheet out/sheet.png --scale 6 --size hero=12x10 --max-colors 16`.
   Fix every FAIL, then open the sheet and look at it.
4. In the game: `const set = createSpriteSet(data, 1)` once; `set.draw(ctx, name, set.frameAt(name, t), x, y, { flip })`
   every frame. Render at the game's logical size and scale the canvas by a whole number with CSS
   `image-rendering: pixelated`.
5. Text: draw it with a pixel-font sprite (the example has a 3x5 one), not `fillText`.
6. Test the running game: read the canvas and require every pixel to be a palette colour.

## Example: Seed Courier (`example/seed-courier/`)
An original platformer: a beetle courier runs and jumps across a mossy hillside, carries up to three seeds to its
burrow and dodges wasps. 10 sprites, 34 frames (including the font), Sweetie 16 palette, fixed 60 Hz steps, a
`window.__game` hook for tests. `example/broken.data.js` breaks five rules on purpose.

## Tests
`node test/run_tests.mjs`: 18 checks (checker on good and broken data, sheet, the library in Node, and in headless
Chrome: palette-only frame including HUD and game-over text, run speed, jump, carry and bank, wasp hits, restart, no
console errors).
