Fixtures for the game-art-direction rules.

Content judgement is expressed as explicit tags (key: value lines) rather than
parsed prose. A fixture author asserts facts like color_only_encoding: true.

good_lantern_moth.md            -> passes full gate (hybrid, narrative layer present)
bad_missing_section.md          -> rejected: missing 关键游戏时刻 section
bad_color_only.md               -> rejected: color-only encoding + missing low-motion
good_visual_targets.md          -> passes; high-risk ambiguity with real UI + 3 candidates
bad_visual_targets_poster.md    -> rejected: targets prove direction with a poster, not UI
=== END ===
