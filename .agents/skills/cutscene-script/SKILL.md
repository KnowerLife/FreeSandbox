---
name: cutscene-script
description: Write in-engine cutscenes for small 2D games as data - a list of beats (fade, move, say, camera, wait, cue, set) placed by `at` seconds or `after` another beat - and let cutscene.js schedule them, compute the scene at any time t as a pure function, play it with skip and seek, and fire game cues exactly once. cut_check.mjs (Node 22) prints the timeline and lints it before anyone watches - unknown actors or beat types, overlapping moves on one actor, lines too short to read, overlapping lines, off-stage targets, scenes too long or ending abruptly. Includes The Lantern Ferry, an original 17 s night-dock cutscene tested in headless Chrome. Use when an agent adds an intro, story beat or ending to a browser game, or when a scripted scene has unreadable dialogue, drifting timing or cues that fire twice.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **cutscene-script 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/cutscene-script/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **cutscene-script 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Cutscene script

中文说明见 `SKILL.zh.md`. Module: **Game mechanics** · Tier: **Starter** · GameSkill original (MIT).

Cutscenes written as ad-hoc timers break the same ways every time: a line disappears before anyone can read it, two
moves fight over one character, a skip leaves the game half-way through a scene or fires a sound twice, and nobody
can tell what happens at second 9 without watching. Here the scene is data, the timing is computed, and the picture
at any moment is a pure function of t, so it can be linted, tested and skipped safely.

![The Lantern Ferry at the bell beat](shots/lantern-ferry.png)

## Beats
| do | fields | meaning |
| --- | --- | --- |
| `fade` | `from`, `to` (1 = black), `dur` | screen fade |
| `move` | `actor`, `to: [x, y]`, `dur`, `ease` | from wherever the actor is when the beat starts |
| `say` | `actor`, `text`, `dur` (number or `'auto'`) | `'auto'` = 0.32 s a word + 0.6 s, at least 1.2 s |
| `camera` | `to: {x, y, zoom}`, `dur`, `ease` | only the fields given change |
| `wait` | `dur` | a pause |
| `cue` | `name` | instant event for sound or game code, fired once |
| `set` | `actor`, `key`, `value` | instant change, e.g. a pose |

Every beat has `at: seconds` or `after: 'prev'` (when the previous beat ends) or `after: N` (when beat N ends, to run
two beats side by side). Eases: `linear`, `in`, `out`, `inOut`.

## Steps
1. Write the scene as a script file (`export default { id, size, actors, camera, beats }`). Use `dur: 'auto'` for lines.
2. **Check**: `node tools/cut_check.mjs my.cutscene.js --strict --at 9` prints every beat's start and end, the state at
   9 s, and FAIL/WARN lines with the fix. Fix until it passes.
3. **Play**: `const player = createPlayer(script, { onCue: (name) => sfx.play(name) })`; each frame
   `player.update(dt)` and draw only from `player.state` (actors, camera, fade, line, cues). Bind a skip key to
   `player.skip()`.
4. **Test**: render `stateAt(script, t)` at chosen times and compare pixels; the same t must give the same image.

## Example: The Lantern Ferry (`example/lantern-ferry/`)
An original 17-second scene: a ferry with a lantern glides to an island dock at night, the keeper raises a lamp,
they trade two lines while the camera eases in and the traveller steps ashore, a bell cue rings, the screen fades.
`broken.cutscene.js` plants 3 errors and 4 warnings.

## Tests
`node test/run_tests.mjs`: 17 checks (lint clean and planted problems, length limit, `after: N`, reading time, pure
state, targets reached, cues with seek and skip, and in headless Chrome: pixel-identical renders for the same t,
typed dialogue only during lines, fade in and out, Esc skip with one cue, no console errors).
