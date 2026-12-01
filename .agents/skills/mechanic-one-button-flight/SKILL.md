---
name: mechanic-one-button-flight
description: Build a one-button flight game (tap-to-flap through scrolling gaps) whose course is provably fair: a flap that sets rather than adds vertical speed, gravity with a terminal fall speed, a fixed-step simulation, a forgiving hitbox, gap heights that shrink with score, and a seeded gap generator that never asks for a climb or drop the flyer cannot make, checked by an autopilot. Use when the user wants a Flappy-style, one-tap, tap-to-fly or endless gap game, says the jump feels floaty or random, gets impossible gaps, or wants it to play the same at 30 and 144 fps.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **mechanic-one-button-flight 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/mechanic-one-button-flight/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **mechanic-one-button-flight 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# One-button flight

中文说明见 `SKILL.zh.md`. Module: **Gameplay mechanics** · Tier: **Starter** · gameskill.dev original (MIT).

Demo, *Lantern Moth*: one input (tap, click or Space) keeps a moth flying through bamboo gates.
Rules live in `src/logic.js` (no DOM); `index.html` only draws and reads input. ![flight](shots/flight.gif)

## Run it
```bash
node test/serve.mjs          # open http://localhost:8770/   (?autopilot to watch the reference bot, ?seed=N)
npm test                     # 13 Node tests on the rules
npm ci && npm run test:browser   # 10 checks in headless Chrome, writes shots/flight.png + .gif
```

## Agent steps
1. **Set, don't add.** A flap sets `vy = flapVelocity` (negative = up). Adding to `vy` makes spam
   rocket the player and makes every tap feel different.
2. **Gravity + terminal velocity.** `vy = min(maxFall, vy + gravity*dt)`. Without `maxFall` long
   falls become unreadable.
3. **Fixed step.** Accumulate real `dt` (clamped to 50 ms) and advance in `step = 1/120` slices.
   Physics then match at 30 and 144 fps, and a background tab cannot teleport the flyer.
4. **Check one flap against the smallest gap.** `flapRise = flapVelocity² / (2·gravity)`; it plus the
   hitbox diameter must be smaller than `gapMin`, or the player cannot hold position in a gap.
5. **Reachable band.** Simulate (with the same step) how far the flyer can climb and fall while it
   crosses one `spacing`. `nextGapY` keeps each new gap centre within `fairness` (0.55) of that band
   and `margin` px from the floor and ceiling. Random, but never impossible.
6. **Forgiving hitbox.** Collide with `radius * hitScale` (0.75) against the gate rectangles. Grazes
   that look like misses should be misses.
7. **Ramp.** `gapAt(score)` shrinks the gap linearly to `gapMin` at `rampScore`; keep spacing and
   speed fixed at Starter level so one number controls difficulty.
8. **States.** `ready` (idle hover, first input starts the run) → `flying` → `dead`. Ignore flaps
   when dead and add a short lockout (450 ms in the demo) before a tap restarts, so a panic tap does
   not skip the result.
9. **Prove fairness.** `autopilot` falls and flaps only when it is about to drop below the next
   gap. The test makes it clear 100 gates on 40 seeds. If you change any number in `CONFIG`, run
   `npm test`: a failing seed means the course can now be unfair.

## Tuning table (defaults)
| Value | Default | Effect |
|---|---|---|
| gravity | 1700 px/s² | higher = snappier, harder |
| flapVelocity | −500 px/s | one flap climbs ≈ 74 px |
| maxFall | 640 px/s | caps fall speed |
| speed / spacing | 170 px/s / 270 px | ≈ 1.6 s between gates |
| gapStart → gapMin | 170 → 128 px over 40 points | the difficulty ramp |
| hitScale | 0.75 | forgiveness |

## Tests (2026-10-28)
- `npm test`: 13 Node tests: idle hover, set-not-add flap, terminal velocity, 30 vs 144 fps,
  long-frame clamp, forgiving hitbox, gap ramp, 2,000 generated gaps inside the screen and the
  fair band, seeded determinism, autopilot clears 100 gates on 40 seeds, scoring/death/restart,
  floor vs ceiling, one flap fits the smallest gap.
- `npm run test:browser`: render loop, autopilot score ≥ 8, frame drawn, touch tap starts and
  flaps, Space flaps, falling ends the run, tap restarts after the lockout, no console errors or
  failed requests.

## Pitfalls
- Gap generator using plain `random()` across the full height: produces impossible climbs.
- Physics in `requestAnimationFrame` without a fixed step: harder on 144 Hz screens.
- Restart on the same tap that killed you: players miss their score.
- Audio: create the `AudioContext` on the first tap (see `web-audio-sfx-synth`).

## Credits
Genre reference only: [Mosswing by Ayi1337](https://github.com/Ayi1337/gpt6-astra-one-shot-games) (link only; that repository has no licence, so nothing was copied).
Rules, code, art and text are ours. See `CREDITS.md`.
