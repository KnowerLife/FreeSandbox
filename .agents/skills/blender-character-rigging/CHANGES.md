# Changes

GameSkill edited 1 file from EL4CTEO/blender-skills@71d031dab8bc (1 edit). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- scripts/rig_check.py: Rigify's basic_human names the head bone spine.006, so on a Rigify game skeleton the Unity humanoid map left Head unmapped although SKILL.md says the game skeleton maps automatically. The Head pattern now also matches spine.006.
- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/blender-character-rigging/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/tests/_shrink.py
- gameskill/examples/tests/build_scene.py
- gameskill/examples/tests/inspect.py
- gameskill/examples/tests/run_tests.py
- gameskill/examples/tests/screenshot.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
