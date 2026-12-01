# Changes

GameSkill edited 7 files from chessunyan/renoise-motion-skills@dc14835d302d (27 edits). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- scripts/pixel.mjs: The tomato mascot is the author's brand character and not under the MIT licence (THIRD_PARTY.md); replaced with GameSkill's own pixel lantern hero in the standard sprite inks, so TOMATO_INKS is gone and HERO is 21×23.
- examples/launch-intro.mjs: The author's CJK glyph tables were rasterised from Hiragino Sans GB and are not under the MIT licence; the examples now load GameSkill's tables baked from Noto Sans CJK (SIL OFL 1.1) in gameskill/glyphs/.
- examples/data-story.mjs: The author's CJK glyph tables were rasterised from Hiragino Sans GB and are not under the MIT licence; the examples now load GameSkill's tables baked from Noto Sans CJK (SIL OFL 1.1) in gameskill/glyphs/.
- examples/level-up.mjs: The author's CJK glyph tables were rasterised from Hiragino Sans GB and are not under the MIT licence; the examples now load GameSkill's tables baked from Noto Sans CJK (SIL OFL 1.1) in gameskill/glyphs/.
- examples/launch-intro.mjs: The author's chiptune track is not under the MIT licence and is not shipped; the examples now use GameSkill's own synthesised 24 s loop (gameskill/assets, made by gameskill/tools/make-chiptune.mjs), starting on its downbeats.
- examples/data-story.mjs: The author's chiptune track is not under the MIT licence and is not shipped; the examples now use GameSkill's own synthesised 24 s loop (gameskill/assets, made by gameskill/tools/make-chiptune.mjs), starting on its downbeats.
- examples/level-up.mjs: The author's chiptune track is not under the MIT licence and is not shipped; the examples now use GameSkill's own synthesised 24 s loop (gameskill/assets, made by gameskill/tools/make-chiptune.mjs), starting on its downbeats.
- examples/launch-intro.mjs: Comment named the author's tomato mascot, which this copy replaces with GameSkill's lantern hero.
- examples/data-story.mjs: Comment named the author's tomato mascot, which this copy replaces with GameSkill's lantern hero.
- examples/launch-intro.mjs: Comment named the author's tomato mascot, which this copy replaces with GameSkill's lantern hero.
- examples/launch-intro.mjs: Comment named the author's tomato mascot, which this copy replaces with GameSkill's lantern hero.
- examples/launch-intro.mjs: Comment named the author's tomato mascot, which this copy replaces with GameSkill's lantern hero.
- examples/launch-intro.mjs: Comment named the author's tomato mascot, which this copy replaces with GameSkill's lantern hero.
- examples/data-story.mjs: Comment named the author's tomato mascot, which this copy replaces with GameSkill's lantern hero.
- examples/data-story.mjs: Comment named the author's tomato mascot, which this copy replaces with GameSkill's lantern hero.
- examples/data-story.mjs: Comment named the author's tomato mascot, which this copy replaces with GameSkill's lantern hero.
- examples/level-up.mjs: Comment named the author's tomato mascot, which this copy replaces with GameSkill's lantern hero.
- examples/level-up.mjs: Comment named the author's tomato mascot, which this copy replaces with GameSkill's lantern hero.
- SKILL.md: GameSkill's copy replaces the author's tomato mascot (not under MIT, see THIRD_PARTY.md) with its own lantern hero.
- SKILL.md: Describes the bundled lantern hero instead of the removed tomato and its brand inks.
- SKILL.md: The tomato sprite is replaced by the lantern.
- SKILL.md: Points to the bundled royalty-free loop that replaces the author's track.
- SKILL.md: The examples' glyph tables live in gameskill/glyphs/ in this copy.
- SKILL.md: The bundled tables are baked from Noto Sans CJK; --index 2 meant Hiragino W6 only on macOS.
- upstream-support/THIRD_PARTY.md: Notes that the listed brand items are left out of GameSkill's ZIP and what replaces them.
- scripts/bake-glyphs.py: With Noto Sans CJK (the openly licensed font the skill recommends, and the Linux default) the ink sits several pixels below the cell, so baked glyphs lost their bottom rows; the baker now centres a full-height glyph in the cell.
- scripts/bake-glyphs.py: Applies the vertical centring computed above when drawing each glyph.
- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/pixel-blocks-motion/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Left out of this copy to keep the download small:

- assets/chiptune-120bpm.mp3 (1 files, 1.5 MB): get it from the source repository at the commit above
- examples/cjk- (3 files, 0.0 MB): get it from the source repository at the commit above

Copied from elsewhere in the same repository because the skill calls or reads them (same path under upstream-support/), unchanged unless marked as edited:

- upstream-support/THIRD_PARTY.md (edited, see above)

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/assets/README.md
- gameskill/assets/lantern-chiptune-120bpm.mp3
- gameskill/examples/lantern-run.mjs
- gameskill/examples/tests/run_tests.py
- gameskill/glyphs/README.md
- gameskill/glyphs/cjk-12.json
- gameskill/glyphs/cjk-16.json
- gameskill/glyphs/cjk-title.json
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
- gameskill/tools/make-chiptune.mjs
