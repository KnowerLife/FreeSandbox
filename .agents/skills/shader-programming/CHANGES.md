# Changes

GameSkill edited 1 file from gamedev-skills/awesome-gamedev-agent-skills@184b72be0288 (1 edit). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- SKILL.md: At amount 1 with the default edge 0.05, float32 maths gives cut = 0.99999994, so noise texels that are exactly 1.0 (pure white in an 8-bit map) stayed visible although the comment says all pixels are cut at 1. We rendered it and saw one column survive. Adding `|| amount >= 1.0` (a branch on a uniform, which the skill notes is cheap) makes amount 1 hide everything; nothing else changes.
- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/shader-programming/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/tests/run.sh
- gameskill/examples/tests/save_sheet.py
- gameskill/examples/tests/shader_tests.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
