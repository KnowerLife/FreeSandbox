# Changes

GameSkill edited 1 file from Donchitos/Claude-Code-Game-Studios@05ad7c8a5b8a (1 edit). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- SKILL.md: The description did not say when to use the skill, which agents rely on to pick it. Added a leading 'Use when …' sentence taken from what the skill body already covers; the author's text follows unchanged.
- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/ccgs-team-level/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Copied unchanged from elsewhere in the same repository because the skill calls or reads them (same path under upstream-support/):

- upstream-support/.claude/hooks/yaml-helper.sh
- upstream-support/.claude/docs/automation-modes.md
- upstream-support/.claude/docs/config-resolution.md
- upstream-support/.claude/docs/error-recovery-protocol.md
- upstream-support/.claude/agents/accessibility-specialist.md
- upstream-support/.claude/agents/art-director.md
- upstream-support/.claude/agents/level-designer.md
- upstream-support/.claude/agents/narrative-director.md
- upstream-support/.claude/agents/qa-tester.md
- upstream-support/.claude/agents/systems-designer.md
- upstream-support/.claude/agents/world-builder.md

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/fixtures/bad_layout_missing_heading.md
- gameskill/examples/fixtures/bad_layout_unresolved_adjacent.md
- gameskill/examples/fixtures/good_layout.md
- gameskill/examples/fixtures/good_studio_narrative.md
- gameskill/examples/fixtures/good_visual_direction.md
- gameskill/examples/team_level.py
- gameskill/examples/tests/card.py
- gameskill/examples/tests/check_install.py
- gameskill/examples/tests/config.json
- gameskill/examples/tests/run_rules.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
