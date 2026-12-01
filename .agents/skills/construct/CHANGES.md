# Changes

GameSkill edited 1 file from rtmandreyev/construct@3e3556317cca (2 edits). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- SKILL.md: The original description says what it makes but not when to use it, so agents rarely pick it for game props. We added one sentence saying when to use it; the original sentence is kept first.
- SKILL.md: Glued pieces need the author's construct_joints.gd to hang on their hinges in Godot, and that script lives outside the skill folder in the repository. GameSkill ships it unchanged in upstream-support/; this note says where it is.
- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/construct/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Copied unchanged from elsewhere in the same repository because the skill calls or reads them (same path under upstream-support/):

- upstream-support/hosts/godot/construct_joints.gd
- upstream-support/hosts/godot/README.md
- upstream-support/docs/GODOT.md

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/chest-materials.json
- gameskill/examples/godot/.gitignore
- gameskill/examples/godot/check_chest.gd
- gameskill/examples/godot/project.godot
- gameskill/examples/godot/shot.gd
- gameskill/examples/lantern-chest.json
- gameskill/examples/tests/run_tests.py
- gameskill/examples/tests/screenshot.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
