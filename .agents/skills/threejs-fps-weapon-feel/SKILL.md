---
name: threejs-fps-weapon-feel
description: First-person weapon feel for a three.js (or any) browser shooter, as one engine-free module with tests. A learnable per-shot recoil pattern with a jittered tail, recovery that starts after the shot interval and returns only the recoil the player has not already pulled down (no "recovery drags my aim under the target"), aim-down-sights with an eased FOV blend and a tan-ratio sensitivity scale, spread that blooms per shot and shrinks while aiming, bob and sway for the viewmodel, a viewmodel kick and muzzle flash, all on a fixed step so 30 and 144 fps fire the same shots. Includes a phone chapter: floating move stick with radial deadzone and response curve, a look zone that ignores the touch-down jump and slows down for precision while aiming, and a fire button that also aims. Use when the user is building an FPS or any gun game and the shooting feels floaty, unfair, frame-rate dependent or unplayable on a phone.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **threejs-fps-weapon-feel 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/threejs-fps-weapon-feel/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **threejs-fps-weapon-feel 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Three.js FPS weapon feel

中文说明见 `SKILL.zh.md`. Module: **Game feel** · Tier: **Advanced** · gameskill.dev original (MIT).

Demo, *Pier Range*: a three.js firing range on a pier at dusk. A pattern board at 12 m keeps every hit, so you
can see the recoil pattern; steel plates further out swing when hit. All weapon rules live in `src/weapon.js`
and the phone controls in `src/touch.js` (no DOM, no three.js); `index.html` only renders and routes input.
![pier range](shots/fps-range.gif)

## Run it
```bash
node test/serve.mjs              # open http://localhost:8770/   (?demo: hip spray in red, aimed + compensated burst in green)
npm test                         # 15 Node tests
npm ci && npm run test:browser   # 11 checks in headless Chrome (demo + touch), writes shots/fps-range.png + .gif
```
Desktop: click to lock the mouse · LMB fire · RMB aim · WASD · R reload · C clear the board.
Phone: left half = move stick, right half = look, FIRE (drag it to aim while firing), ADS toggle, R.

## Defaults (`CONFIG` in `src/weapon.js`)
| Part | Value |
|---|---|
| Fire rate / magazine | 10 shots/s · 30 |
| Recoil pattern | 16 fixed `[pitch, yaw]` kicks (0.9° → 0.3° up, drifts right then left), tail 0.28° up ± 0.12° yaw |
| Recovery | starts 0.12 s after the last shot (must be > 1/fireRate), returns unpaid recoil at 9/s |
| ADS | 0.18 s, smoothstep; FOV 75° → 50°; recoil × 0.65; look × tan(25°)/tan(37.5°) ≈ 0.61 |
| Spread (cone half-angle) | hip 2.2°, aimed 0.25°; +0.35° per shot up to 5.5°, −7°/s after recovery starts; moving +1.6°; airborne × 2; bloom and move penalty × 0.2 when aimed |
| Viewmodel | bob per 1.9 m stride (× 0.15 aimed), sway spring (120, 14) lagging behind look, 6 cm kick back, 45 ms flash |
| Touch (`TOUCH`) | stick radius 60 px, deadzone 15 % radial, curve 1.6; look 0.22°/px, × 0.45 while aimed, × 0.6 for slow fingers; first move ignored |

## Agent steps
1. **Separate look from recoil.** The camera angle is `player look + recoil deltas`. Apply the player's look
   first, call `update(w, dt, input)`, then add `viewDelta`. Never write recoil into the player's look variable.
2. **Fixed step, catch-up firing.** Run the weapon at 1/120 s; fire in a `while (cooldown <= 0)` loop so a
   long frame fires every shot it owes. Shots leave along the aim *before* their own kick.
3. **A pattern, not noise.** A short fixed table that players can learn, then a small random tail. Keep the
   random part in a seeded RNG so replays and tests match.
4. **Recovery owes only the debt.** Keep a `debt` per axis. When the player pulls against it, pay the debt down
   by that amount. Recovery returns only what is left. Without this, a player who compensates gets dragged
   below the target once they stop firing.
5. **Recovery delay > shot interval**, or the climb is eaten between shots and the pattern disappears at
   some frame rates.
6. **ADS is one eased number** (`adsBlend`) that drives FOV, recoil scale, spread, bob, sway and the viewmodel
   position. Scale look sensitivity by the tan ratio of half-FOVs so on-screen speed stays the same.
7. **Spread is a cone you can draw.** Crosshair gap = `tan(spread)/tan(fov/2) × screenHeight/2`. Hide the
   crosshair while aimed and let the iron sights take over (front post tip on the aim line).
8. **Viewmodel juice is cosmetic.** Bob, sway, kick and flash never change where the bullet goes.
9. **Phone chapter** (`src/touch.js`): track touches by identifier; left half spawns a floating stick with a
   radial deadzone that rescales and curves; right half looks; drop the first move of a look touch (the jump
   from the touch-down point); slow the look while aiming and for slow fingers; let a touch that starts on FIRE
   both fire and aim, because a thumb cannot be in two places.

## Tests (2026-10-28)
- `npm test`: fire rate from the first frame; 30 vs 144 fps give the same shots; pattern equal across seeds and
  jittered tail; the shot uses the pre-kick aim; no recovery during a spray and full return after; full and half
  compensation are not undone; ADS FOV blend and tan-ratio sensitivity; ADS recoil scale; spread (ADS, bloom
  cap and decay, aimed bloom, movement, air); magazine and reload; viewmodel bob/kick/sway; stick deadzone and
  curve; touch roles, touch-down jump, precision, slow finger; fire button that aims.
- `npm run test:browser`: WebGL renders; demo hip spray lands on the board and climbs; ADS reaches 50° and hides
  the crosshair; an aimed, compensated burst stays on the bull; touch switches controls; right-half drag turns;
  holding FIRE shoots with recoil; recovery returns; ADS button makes look slower; left stick walks; R reloads;
  no console errors.

## Pitfalls
- Recoil added to the same variable as mouse look: recovery then fights the player.
- Recovery that always returns the full kick: punishes good compensation.
- Shots computed after the kick: the first bullet never goes where the crosshair was.
- Per-frame random recoil: unlearnable, and different at every frame rate.
- ADS changes FOV but not sensitivity: aiming feels twitchy.
- Touch look that jumps on touch-down, or a fire button that blocks aiming.

## Credits
Ideas from two MIT projects: [BLACKWATER](https://github.com/Hiraeth010/blackwater) by Hiraeth010 (recoil with
recovery, ADS blend, movement sway, muzzle flash in a three.js FPS) and
[SANDLINE](https://github.com/xilinnihao-afk/sandline-threejs-fps) by xilinnihao-afk (phone twin-stick with a look
zone and precision aim). Code, numbers, scene and text are ours. three.js r186 is vendored under its MIT
licence. See `CREDITS.md`.
