# Changes

GameSkill edited 1 file from poorvith-mp/skills-gamedev@d661d370a67c (1 edit). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- SKILL.md: GameSkill already hosts a different skill named level-design (from awesome-gamedev-agent-skills). Two skills with the same name in one skills folder clash, so this copy is renamed level-design-encounters, matching its folder; the skill text is unchanged.
- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/level-design-encounters/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Left out of this copy to keep the download small:

- level-design.skill (1 files, 0.0 MB): get it from the source repository at the commit above

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/fixtures/bad_art_before_greybox.json
- gameskill/examples/fixtures/bad_dead_end.json
- gameskill/examples/fixtures/bad_no_fallback.json
- gameskill/examples/fixtures/bad_pacing_drift.json
- gameskill/examples/fixtures/good_lantern_moth.json
- gameskill/examples/level_design.py
- gameskill/examples/tests/card.py
- gameskill/examples/tests/run_rules.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
