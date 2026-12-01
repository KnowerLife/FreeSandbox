# Mechanics log: Cliff Glider (grey box)

One line per prompt. A mechanic is added only when every playtest above it still passes.

| # | Mechanic | File | Numbers | Playtests | Status |
|---|---|---|---|---|---|
| 0 | Grey box: start cliff, 48 px step, 300 px gap, far cliff 40 px lower | level.gd | gap 300 px | - | done |
| 1 | move_jump: run, jump, coyote time | mechanics/move_jump.gd | run 220 px/s, jump 420 px/s, gravity 1200, coyote 0.1 s | move_speed, jump_apex, lands_on_start_cliff, clears_step, coyote_jump | pass |
| 2 | glide: hold jump while falling | mechanics/glide.gd | max fall 90 px/s | gap_needs_glide, glide_caps_fall, glide_crosses_gap, release_drops; group 1 re-run | pass |
| 3 | (next) | | | | |
