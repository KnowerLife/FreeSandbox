# Changes

GameSkill edited 1 file from lovisdotio/video-to-game@d1a24fd8a475 (2 edits). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- SKILL.md: The prompt file lives at the repository root, outside the skill folder. GameSkill ships it unchanged in upstream-support/; this says where it is.
- SKILL.md: The author's asset step needs a paid fal account. GameSkill tested the rest of the loop without one; this added note tells the agent what to do without a key and to say so. The author's rule that assets come from fal is otherwise unchanged.
- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/video-to-game/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Copied unchanged from elsewhere in the same repository because the skill calls or reads them (same path under upstream-support/):

- upstream-support/prompts/gameplay-video-prompts.md

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/concept_clip.py
- gameskill/examples/game/README.md
- gameskill/examples/game/index.html
- gameskill/examples/game/play.mjs
- gameskill/examples/tests/check_page.mjs
- gameskill/examples/tests/run_tests.py
- gameskill/examples/tests/screenshot.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
