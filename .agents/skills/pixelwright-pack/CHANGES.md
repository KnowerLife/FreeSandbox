# Changes

GameSkill edited 3 files from m4bwav/pixelwright@270787fc8961 (6 edits). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- pixelwright/SKILL.md: The description says 'Use on ...', which agents and strict skill loaders do not read as a when-to-use clause. Changed 'on' to 'for'; nothing else in the description changed (it stays within 1024 characters).
- pixelwright/SKILL.md: These files sit at the root of the author's plugin, two folders up, which is outside the skills folder after install. GameSkill ships them unchanged in pixelwright-pack/upstream-support/, so the links point there.
- pixelwright-make/SKILL.md: The description says 'Use on ...', which agents and strict skill loaders do not read as a when-to-use clause. Changed 'on' to 'for'; nothing else in the description changed (it stays within 1024 characters).
- pixelwright-make/SKILL.md: These files sit at the root of the author's plugin, two folders up, which is outside the skills folder after install. GameSkill ships them unchanged in pixelwright-pack/upstream-support/, so the links point there.
- pixelwright-animate/SKILL.md: The description says 'Use on ...', which agents and strict skill loaders do not read as a when-to-use clause. Changed 'on' to 'for'; nothing else in the description changed (it stays within 1024 characters).
- pixelwright-animate/SKILL.md: These files sit at the root of the author's plugin, two folders up, which is outside the skills folder after install. GameSkill ships them unchanged in pixelwright-pack/upstream-support/, so the links point there.
- 3 SKILL.md files (pixelwright-animate/SKILL.md, pixelwright-make/SKILL.md, pixelwright/SKILL.md): added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/pixelwright/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Copied unchanged from elsewhere in the same repository because the skill calls or reads them (same path under upstream-support/):

- upstream-support/CHANGELOG.md
- upstream-support/LEARNINGS.md
- upstream-support/MAINTENANCE.md
- upstream-support/RESEARCH.md
- upstream-support/TESTS.md
- upstream-support/evergreen.json

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/tests/make_inputs.py
- gameskill/examples/tests/run_tests.py
- gameskill/examples/tests/screenshot.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
