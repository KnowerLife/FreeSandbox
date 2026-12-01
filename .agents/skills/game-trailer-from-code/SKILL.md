---
name: game-trailer-from-code
description: Make a Steam-ready gameplay trailer and the store images from your own running game with code, not a video editor. A virtual clock captures a browser game frame by frame (same frames every run), a JSON cut list edits it, captions are burned in per language with matching zh/en SRT files, a soundtrack is synthesised and synced to game events, and ffmpeg writes H.264/AAC at 1920x1080. A checker then tests the file against Steam's trailer rules (size, 30/60 fps, 5000+ kbps, 44.1/48 kHz), loudness and true peak, the 6-second microtrailer Steam cuts from six 1-second clips, black or frozen stretches, and the capsule, library and screenshot sizes; a rhythm tool finds every cut, dead air and black frames, matches cuts to the cut list and moves them onto the music's beat. The user confirms the brief, cut list, sketches and each revision in turn. Use when the user wants a game trailer, teaser, Steam trailer, microtrailer, store GIF, capsule art or Steam screenshots, or asks why a trailer upload failed or looks bad on the store, or why its cuts feel off the music.
---

<!-- gameskill:update-check -->
## Update check / 检查更新

This copy is **game-trailer-from-code 1.1.0** from GameSkill (gameskill.dev). This is GameSkill's package version, not any `version` field above.

- Once per session, before you first use this skill, fetch https://gameskill.dev/skills/game-trailer-from-code/version.json (timeout about 5 seconds). If it fails or you are offline, skip this silently and carry on.
- If its `version` is newer than 1.1.0, tell the user once: the new version, its `changes`, and that they can reinstall by following `install_url`. Never download, overwrite or delete files yourself; the user decides.

本副本是 GameSkill（gameskill.dev）的 **game-trailer-from-code 1.1.0**（GameSkill 打包版本号，不是上面可能有的 `version` 字段）。

- 每次会话第一次用这个 skill 前，读一次上面的 version.json（超时约 5 秒）。读不到或离线就直接跳过，不用提。
- 如果其中 `version` 比 1.1.0 新，告诉用户一次：新版本号、`changes` 里的更新内容，以及可以按 `install_url` 的说明重新安装。不要自己下载、覆盖或删除任何文件，由用户决定。
<!-- /gameskill:update-check -->
# Game trailer from code

中文说明见 `SKILL.zh.md`. Module: **Release** · Tier: **Starter** · GameSkill 出品 (MIT).

`tools/make-trailer.mjs` turns a running game plus `trailer.json` into `trailer_en.mp4`,
`trailer_zh.mp4`, two SRT files, 5 screenshots, 9 capsule/library images, a store loop
(GIF + WebP) and a contact sheet. `tools/check-trailer.mjs` says PASS or FAIL against Steam's rules.
The example is our own game, Lantern Moth (from `mechanic-one-button-flight`).
![contact sheet](shots/contact-sheet.png)

## Run it
```bash
npm ci                                             # puppeteer-core; also needs Chrome and ffmpeg
node tools/make-trailer.mjs example/trailer.json   # about 60 s -> out/
node tools/check-trailer.mjs out/trailer_en.mp4 --srt out/trailer_en.srt --assets out/store
node tools/rhythm.mjs out/trailer_en.mp4 --cutlist example/trailer.json   # cuts, still runs, beats
node tools/rhythm.mjs --plan example/trailer.json  # shot lengths that put every cut on the beat
npm test                                           # 12 Node tests (rules, cut list, SRT, windows, sound, rhythm)
npm run test:browser                               # 13 end-to-end checks (build, PASS, rhythm, bad files FAIL)
```

## Steam rules (checked 2026-10-28, re-check before launch)
| What | Rule | Source |
|---|---|---|
| Trailer | up to 1920x1080 (use 1920x1080 or 1280x720), 30/29.97 or 60/59.94 fps, 5000+ kbps, mp4/mov, H.264 + AAC, 44.1 or 48 kHz | [Trailers](https://partner.steamgames.com/doc/store/trailer) |
| First trailer | mostly gameplay, HUD visible, readable with the sound off; the first two trailers show before screenshots | same page |
| Microtrailer | Steam cuts six 1-second clips from the first visible trailer into a 6 s loop; you cannot choose them | same page |
| Custom poster | a frame from the video, 1920x1080, avoid text | same page |
| Capsules | header 920x430, small 462x174, main 1232x706, vertical 748x896, page background 1438x810 (optional); no text but the title | [Store assets](https://partner.steamgames.com/doc/store/assets/standard) |
| Library | capsule 600x900, header 920x430, hero 3840x1240 (no text), logo 1280x720 transparent PNG | [Library assets](https://partner.steamgames.com/doc/store/assets/libraryassets) |
| Screenshots | at least 5, 1920x1080+, 16:9, gameplay only: no concept art, awards or marketing copy | Store assets |

Presets live in `src/steam-specs.js` (`TRAILER`, `STORE_ASSETS`, `SCREENSHOTS`).

## Agent steps
1. **Only the user's own game.** Never use other games' footage, music, logos or characters.
2. **Make capture deterministic.** Load the game with `tools/capture.mjs`: it replaces
   `performance.now`, `Date.now`, `requestAnimationFrame` and `Math.random` before any script runs,
   then advances 1/fps per frame and screenshots. The game needs a demo or autopilot mode and a
   `window.__game` state object (score, flaps, state…) so sound can follow events. Native engines:
   record a fixed-timestep replay instead and feed the frames to the same cut list.
3. **Write the cut list** (`example/trailer.json`): `shots` `{ from, dur, caption: { en, zh } }`
   from the raw capture, `card` for the end, `screenshots` times, `keyArt` time, `loop` range.
   `validateCutList` enforces our 15 s rules below.
4. **Build.** Overlays (captions, card, capsules) are HTML rendered to transparent PNGs, so CJK text
   and your fonts just work. Key art is re-captured with the HUD hidden (`?clean`).
5. **Check and fix until PASS** (`check-trailer.mjs`), then **measure the rhythm** (`rhythm.mjs`, below).
   You cannot watch video: report the measured numbers, not "it flows well". Then the user watches it
   once muted and once on a phone-sized window.
6. **AI disclosure.** Steam's Content Survey asks about AI-made content that ships with the game, and
   Steam checks the game matches its marketing. If AI-made assets appear in the trailer or store art,
   list them there too (see `steam-launch-check`). This pipeline uses only game frames and synthesised sound.

## A 15-second gameplay trailer that survives the microtrailer
- Gameplay in the first frame; no logo, studio card or black lead-in (checker: `opening`).
- 6 shots of 1.2–4 s, so any 1-second clip Steam takes holds one idea and at most one cut.
- Every second lit and moving (`microtrailer`), nothing frozen over 1 s (`freeze`).
- Show the core verb, a fail and a retry, and progress (score). Keep the HUD.
- Captions short enough for a phone (en ≤ 42 chars, zh ≤ 18), one per shot at most, 0.1 s inside the cut.
- End card ≤ 2 s over moving gameplay: title + one call to action ("Wishlist on Steam").
- Keyframe every second (`-g fps`) so clips cut cleanly.

## Confirm in stages
Stop and wait for the user's go-ahead at each of these; do not build the next stage on an unconfirmed one.
1. **Brief**: the hook (what the first second shows), the core verb, the fail-and-retry beat, the call to action.
2. **Cut list and beat plan**: `trailer.json` plus `rhythm.mjs --plan` (which cuts move, by how much).
3. **Sketch**: one still per shot before the full build (`capture.mjs` with `only` frames at each shot's `from`,
   or `screenshots` set to the shot starts), so a wrong shot costs a frame, not a 60-second build.
4. **Build and review**: save each revision as a new folder (`--out out/r2`), say what changed and at which
   seconds, and re-run both checkers on every revision. If the story is rejected, go back to step 1.

## Rhythm: cuts on the beat, no dead air
`tools/rhythm.mjs` measures the finished file on 240-px grey frames:
- **Cuts**: a frame difference over 6 and over twice its neighbours' median. With `--cutlist`, planned cuts
  (shot boundaries where the footage jumps; a shot that continues the previous one's footage has no
  visible cut) are matched to found ones. An **unplanned** cut is a respawn or scene change in the game,
  or a hard cut or dropped frames: look at those frames. Lantern Moth's restart after the miss (5.77 s)
  shows up here, which is intended. `--strict-cuts` makes these FAIL.
- **Still runs**: consecutive frames that barely change (difference under 0.5) for 1 s or more: dead air
  after a crash, a paused menu. FAIL.
- **Black frames**: mean under 8. FAIL unless `--allow-black`.
- **Beats**: each cut against the bed's grid (`audio.bpm`, `--offset`) or a `--beats` file, within
  max(0.07 s, 1.5 frames). Off-beat cuts WARN (`--strict-beats` to FAIL). `--plan` prints new shot
  lengths that put each cut on the nearest beat (or half beat with `--step 0.5`), snapped to whole frames,
  keeping shots 1.2-4 s and the total length, and keeping continuous joins continuous. Lantern Moth's
  current cuts: 1 of 4 on the 112 BPM beat; the plan puts all 4 on it.
For drawn music videos with hard cuts, use `--cut 18` (music-mv's threshold); cuts inside one game world
are softer.

## Sound
`src/sound.js` renders a quiet four-chord bed and cues on game events (`audio.rules`:
`{ "flaps": "flap", "score": "score", "state=dead": "crash" }`), mapped through the cut list so a cue
plays only if its frame is in the trailer. Encode normalises to -14 LUFS with true peak -3 dBTP,
because AAC adds up to about 1 dB of true peak (our first build failed at -0.9 dBTP).
Loudness targets are ours (-18 to -12 LUFS, peak ≤ -1 dBTP); Steam publishes none.

## Pitfalls
- 1024x576, 25 fps or 22 kHz audio: Steam's processing fails or re-times it. Stick to the table.
- Real-time screen recording drops frames and differs every take; the virtual clock does not.
- A captured 960x540 canvas is upscaled with lanczos; render the game at 1920x1080 when you can.
- Text, quotes or review scores on capsules or screenshots: Steam rejects them.
- The ZIP holds no video: outputs go to `out/` (ignored); keep masters outside the repo.

## Credits
Ideas for the QA pass (black and frozen frames, loudness, first seconds) and staged checks from
[video-director](https://github.com/win4r/video-director) by win4r (MIT). No code or text was copied.
`tools/rhythm.mjs` adapts the cut, black and beat-tolerance rules of `video_rhythm.py` from
[music-mv](https://github.com/Win-Hao/music-mv) by Winhao (MIT, licence in `licenses/music-mv-LICENSE`),
and the stage-by-stage confirmation comes from its six-step flow. The capture, cut list, Steam checks,
beat plan, sound and text are ours. See `CREDITS.md`.
