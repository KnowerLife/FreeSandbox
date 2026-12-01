# Lantern Glide

GameSkill's example for the video-to-game skill: an original concept, not based on any existing game.

**Concept.** A paper lantern glides down a night valley. It always sinks; warm air rising from glowing vents
lifts it. Steer from vent to vent, pick up the lights hanging in the warm air, and pass through the lantern gate
at the end of the valley.

**Controls.** Left and right arrows (or A and D, or a gamepad stick) steer. Enter, Space or the pad's A button
starts and restarts. `?autostart` skips the title and `?seed=N` builds another valley.

**The video.** `../concept_clip.py` renders the 12-second concept clip in code. It stands in for a clip from a
video model, so the loop could be tested without one.

**Assets.** None came from fal: we had no FAL_KEY, as the GameSkill note in SKILL.md allows. Everything is made in
code with three.js r160 (geometry, emissive materials, bloom, grade, vignette and grain). three.js is served from
`vendor/three` (`npm i three@0.160.0`), not a CDN. fal calls: 0. Cost: 0.

**Checks** (`../tests/run_tests.py`): the palette comes from `study_video.py`; there are three side-by-side pairs
at 2, 6.3 and 9 s; and a 14-second keyboard take is filmed by `record_play.mjs`, with zero console errors, no
fall, every vent caught and the gate reached.

**What differs from the clip.**
- The clip's hills are soft and rounded; the game's are low-poly cones.
- The game's haze is more violet.
- The lantern is smaller in frame.
- The clip's spark burst happens once at 6 s. The game's happens at every vent.
- The game adds the lights to collect and the gate, which the clip only hints at.
