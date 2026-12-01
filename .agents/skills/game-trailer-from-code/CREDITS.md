# Credits and licences

- Skill text, `src/`, `tools/`, `test/`, `example/trailer.json`: GameSkill original, MIT (see LICENSE), except as noted
  for `tools/rhythm.mjs` below.
- `example/lantern-moth/`: our own game from the GameSkill skill `mechanic-one-button-flight` (MIT),
  with an autopilot `miss` beat and a `clean` (no HUD) mode added for the trailer.
- Ideas only (no code or text copied):
  - video-director by win4r, MIT: https://github.com/win4r/video-director (read at commit 976fb37)
    (stage gates from brief to delivery; QA for black and frozen frames, loudness and true peak,
    the first seconds and phone legibility)
- `tools/rhythm.mjs` (added in 1.1.0) adapts the measuring rules of `scripts/video_rhythm.py` from
  music-mv by Winhao, MIT: https://github.com/Win-Hao/music-mv (read at commit 0088b14). Taken over: a cut is a
  frame difference over a threshold and over twice the median of the 5 frames either side, measured on
  240-px-wide grey frames; black is a mean under 8; the beat tolerance max(0.07 s, 1.5 frames). Rewritten
  in Node; ours: the cut-list comparison, the beat plan, per-frame still runs and the game-footage defaults.
  The licence is kept in `licenses/music-mv-LICENSE`.
- Ideas only from music-mv (no text copied): stop for the user's go-ahead at each stage, a sketch of every
  shot before the full render, a new file per revision, and measuring rhythm instead of judging it by eye.
- Steam rules: Steamworks documentation, read 2026-10-28:
  https://partner.steamgames.com/doc/store/trailer ,
  https://partner.steamgames.com/doc/store/assets/standard ,
  https://partner.steamgames.com/doc/store/assets/libraryassets
- Sound: synthesised in `src/sound.js`; no audio files or outside music.
- Dev dependency: puppeteer-core (Apache-2.0), installed by `npm ci`, not shipped. ffmpeg and Chrome are
  used from the system and not shipped.
