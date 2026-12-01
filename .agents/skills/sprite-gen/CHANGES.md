# Changes

GameSkill edited 1 file from aldegad/sprite-gen@419f02cd54b4 (1 edit). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- SKILL.md: The description did not say when to use the skill, which agents rely on to pick it. Added a leading 'Use when …' sentence taken from what the skill body already covers; the author's text follows unchanged.
- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/sprite-gen/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Left out of this copy to keep the download small:

- docs/assets/ (24 files, 48.6 MB): get it from the source repository at the commit above

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/tests/check_strip.gd
- gameskill/examples/tests/make_sheet.py
- gameskill/examples/tests/make_walk_clip.py
- gameskill/examples/tests/run_hands_on.py
- gameskill/examples/tests/run_suite.py
- gameskill/examples/tests/run_video_hands_on.py
- gameskill/screenshot-video.png
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
