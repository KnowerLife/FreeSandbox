---
name: web-audio-sfx-synth
description: Make game sound effects in the browser from code with the Web Audio API, with no audio files: 12 ready recipes (shoot, laser, explosion, hit, jump, pickup, coin, power-up, UI click/confirm, footstep, thunder) built from oscillators, a noise buffer, filters and envelopes; a master bus with a compressor and mute; unlock on the first user gesture (autoplay policy); random pitch and level variation; stereo pan and distance falloff; and a voice limiter so 20 shots in one frame do not stack into noise. Use when the user wants sound in a web or HTML5 game without audio assets, asks why there is no sound until they click, wants jsfxr-style procedural SFX, or gets clipping, ear-splitting stacks or repetitive sounds.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **web-audio-sfx-synth 1.0.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/web-audio-sfx-synth/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.0.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **web-audio-sfx-synth 1.0.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.0.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Web Audio SFX synth

中文说明见 `SKILL.zh.md`. Module: **Audio** · Tier: **Starter** · gameskill.dev original (MIT).

`src/sfx.js` is one dependency-free file: recipes (data) + math (tested in Node) + a small player
that schedules Web Audio nodes. `index.html` is a soundboard that renders every recipe offline,
draws its waveform and plays it. ![soundboard](shots/soundboard.png)

## Run it
```bash
node test/serve.mjs              # open http://localhost:8770/  (click any card)
npm test                         # 12 Node tests: recipes, envelope, variation, pan, distance, limiter
npm ci && npm run test:browser   # 20 checks in headless Chrome (offline render of all 12 sounds)
```

## Use it in a game
```js
import { createSfx } from './sfx.js';
const sfx = createSfx();
addEventListener('pointerdown', () => sfx.unlock(), { once: false }); // autoplay policy
addEventListener('keydown', () => sfx.unlock());
sfx.play('shoot');                                                      // centre
sfx.play('explosion', { x: enemy.x, listenerX: camera.x, halfWidth: 480 }); // panned
sfx.play('footstep', { distance: 12, ref: 2, max: 30 });               // quieter far away
```

## Agent steps
1. **Unlock on a gesture.** Browsers start `AudioContext` as `suspended`. Create or `resume()` it
   inside a `pointerdown`/`keydown` handler; `play()` returns `{ ok: false, reason: 'locked' }` before that.
2. **One master bus.** Every sound → per-sound gain → `StereoPanner` → master gain → compressor →
   speakers. Mute is the master gain, so nothing restarts.
3. **Recipes are data.** A layer is `src` (sine/square/sawtooth/triangle/noise), `freq` sweep or
   `notes` (semitones over `base`, one per `step`), `dur`, `attack`, `gain`, optional `filter` sweep and
   `vibrato`. Layer a body (oscillator) with a transient (short noise) for weight. Run
   `validateRecipe` on new ones: it rejects bad ranges and layer gains that add up past 1.4.
4. **Envelope.** Linear attack to the layer gain, exponential ramp to 0.0001 at `dur`. Never ramp
   exponentially to 0 (it throws) and never start at full gain (clicks).
5. **Variation.** `vary()` moves pitch ±60 cents and level ±1.5 dB per play, seeded.
6. **Limits.** `VoiceLimiter`: per-sound cap and minimum gap between starts (`LIMITS`), plus a global
   cap of 24; when full it stops the oldest copy with a 10 ms fade.
7. **Space.** `panFor(x, listenerX, halfWidth)` for 2D; `distanceGain(d, ref, max)` for falloff.
8. **Check every sound offline.** Render with `OfflineAudioContext` and assert: peak > 0.05 (audible),
   < 0.99 (no clipping), no NaN, silent in the last 10 ms (no click at the end). The browser test does this for all 12.

## Tests (2026-10-28)
- `npm test`: 12 Node tests (recipes valid, validator catches 6 kinds of mistakes, envelope shape,
  semitone/dB maths, variation bounds and seeding, pan, distance, limiter gap/steal/expiry/global cap,
  thunder single-instance, SFX durations).
- `npm run test:browser`: 20 checks: all 12 recipes rendered offline and measured, context stays off
  until a gesture, a click plays, 10 fast footsteps are thinned, left/right pan, mute, no console errors.

## Pitfalls
- Creating the context at load: it stays `suspended` and nothing plays (Chrome, Safari, iOS).
- `exponentialRampToValueAtTime(0, …)`: throws; use 0.0001.
- Re-creating the noise buffer per shot: GC spikes; it is cached per context here.
- Many simultaneous copies of one sound summing past 1.0: use the limiter and the compressor.

## Credits
Ideas from the synthesised audio in [Last Beacon](https://github.com/stackloomdev/last-beacon) by stackloomdev (MIT),
[THUNDERFALL](https://github.com/MartinDelophy/awesome-gpt-6-astra/tree/main/works/thunderfall) by jackroc (CC0-1.0) and
[BLACKWATER](https://github.com/Hiraeth010/blackwater) by Hiraeth010 (MIT): layered noise and oscillators, position-based pan and distance falloff.
No code was copied; recipes, code and text are ours. See `CREDITS.md`.
