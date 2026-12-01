---
name: browser-game-input-check
description: Make keyboard controls in a browser game behave and prove it - a drop-in input.js (physical keys by event.code, no repeat re-presses, no page scrolling, no stuck keys after alt-tab, quick taps never lost, text fields ignored, browser shortcuts left alone) and tools/input_check.mjs, which drives the game in headless Chrome and prints PASS / FAIL with a fix for each of 15 checks, including one press acting once through a slow frame with a fixed timestep. Use when building or reviewing any HTML5 / canvas / WebGL game's keyboard input, when keys stick, the page scrolls, WASD fails on AZERTY or a jump fires twice. Node 22+ and Chrome; no npm packages.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **browser-game-input-check 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/browser-game-input-check/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **browser-game-input-check 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Browser game input check

中文说明见 `SKILL.zh.md`. Module: **UI and input** · Tier: **Starter** · GameSkill original (MIT).

Keyboard code in browser games usually starts as `keys[e.key] = true` and breaks in the same eight ways: WASD
does not work on AZERTY, holding a key re-fires it, arrows and Space scroll the page, keys stay stuck after
alt-tab, letting go of one of two keys for the same action stops it, quick taps are lost, typing your name moves
the player, and with a fixed timestep one press fires two or three times when a frame is slow. This skill gives
you an input module that avoids all of them and a checker that proves it in a real browser.

![Lantern Moth, the example game, after the checker's run](shots/lantern-moth.png)

## Use it
1. Copy `input.js` into the game (ES module, ~150 lines, no dependencies):
   ```js
   import { createInput } from './input.js';
   const input = createInput(window, undefined, { expose: true });   // expose: lets the checker read it
   function step(dt) {            // your fixed-timestep update
     input.update();              // once per STEP, first thing - not once per display frame
     const dx = input.axis('left', 'right');
     if (input.pressed('action')) jump();
   }
   ```
   Actions and keys: `left right up down action pause` -> arrows/WASD, Space/J, Escape/P. Pass your own map as the
   second argument, by `event.code` (`{ jump: ['Space', 'KeyK'] }`).
2. Run the checker on the game (a URL, or a local .html file or folder, which it serves itself):
   ```bash
   node tools/input_check.mjs path/to/index.html --count "window.__game.state().jumps"
   ```
   `--count` is a JS expression for how many times the game did the action, so the checker can see the game
   itself, not just the input module. Options: `--focus SELECTOR` (default `canvas`), `--text SELECTOR`, `--taps N`
   (default 3; keep it at or under any ammo/charges), `--shot FILE.png`, `--json FILE`, `--chrome PATH` or `CHROME=`.
   Exit 0 all pass, 1 something failed, 2 could not run.
3. Fix each FAIL with the `fix:` line under it and run again.

Own input code instead of input.js? Expose `window.__gameInput = { debug: () => ({ held: [...actions], presses: {action: count} }) }`
and the same checks run. Without it only the page checks (scroll, browser keys, JS errors, `--count`-free) run.

## The 15 checks
| Check | Typical bug | Fix |
| --- | --- | --- |
| probe and focus | - | expose debug(), click target exists |
| hold with OS repeats = one press; release releases | `keydown` re-fires | ignore `event.repeat` for presses |
| AZERTY: physical W position works, label W does not | `event.key` | bind `event.code` |
| up + left held together | single "current key" | a set of held keys |
| two keys, one action | one keyup clears the action | count held codes per action |
| window blur releases keys | stuck after alt-tab | reset on `blur` / `visibilitychange` |
| N quick taps = N presses, and N game actions | sampling "is down now" | queue edges, apply in update() |
| one press through a 70 ms hitch acts once | `update()` per display frame with a fixed step | `update()` once per fixed step |
| typing in a text field | game reacts to typing | ignore input/textarea/select/contenteditable |
| arrows and Space do not scroll | no `preventDefault` | preventDefault for bound codes only |
| Tab, F5, Ctrl+R, Ctrl+W not blocked | blanket preventDefault | never block unbound keys or Ctrl/Meta |
| no JavaScript errors | - | fix the console error first |

## Rules
- Bind by `event.code`; show labels to players with `navigator.keyboard?.getLayoutMap()` when you need them.
- `input.update()` exactly once per simulation step, before the game logic reads input.
- Do not block keys the game does not use, and never Ctrl/Cmd shortcuts.
- Gamepad, touch and remapping UI are out of scope here; keep them in their own module.

## Self-check
- `input_check.mjs` prints `15/15 passed` with `--count` set to a real game action
- the game calls `input.update()` inside the fixed step
- a page taller than the window does not scroll when you play with arrows and Space

## Files
- `input.js` the drop-in module; `tools/input_check.mjs` the checker (Chrome DevTools protocol over Node 22's
  built-in WebSocket, no packages)
- `example/lantern-moth/` our own small game (`index.html` + `input.js`) and a broken copy (`broken.html` +
  `naive-input.js`) that fails 8 checks on purpose
- `test/run_tests.mjs` 18 checks: input.js unit tests, the game 15/15, the broken copy's exact 8 FAILs, pages
  without the probe, with an error, missing
