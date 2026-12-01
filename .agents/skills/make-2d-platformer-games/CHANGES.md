# Changes

GameSkill edited 1 file from ersingvn/ludra@afcbb0a18c06 (1 edit). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- SKILL.md: The description contains ': ' ("any genre: 3D platformers"), so strict YAML parsers, such as GitHub Copilot's, reject the frontmatter. Wrapped the unchanged description in double quotes.
- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/ludra/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/moth-rooftops/draft.scene.json
- gameskill/examples/moth-rooftops/scenes/main.scene.json
- gameskill/examples/moth-rooftops/tests/rooftops.test.json
- gameskill/examples/tests/run_tests.py
- gameskill/examples/tests/screenshot.py
- gameskill/examples/tests/setup.sh
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
