# Changes

GameSkill edited 1 file from Donchitos/Claude-Code-Game-Studios@05ad7c8a5b8a (1 edit). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- SKILL.md: The description did not say when to use the skill, which agents rely on to pick it. Added a leading 'Use when …' sentence taken from what the skill body already covers; the author's text follows unchanged.
- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/ccgs-team-combat/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Copied unchanged from elsewhere in the same repository because the skill calls or reads them (same path under upstream-support/):

- upstream-support/.claude/hooks/yaml-helper.sh
- upstream-support/.claude/docs/automation-modes.md
- upstream-support/.claude/docs/config-resolution.md
- upstream-support/.claude/docs/error-recovery-protocol.md
- upstream-support/.claude/docs/templates/game-design-document.md
- upstream-support/.claude/agents/ai-programmer.md
- upstream-support/.claude/agents/game-designer.md
- upstream-support/.claude/agents/gameplay-programmer.md
- upstream-support/.claude/agents/qa-tester.md
- upstream-support/.claude/agents/sound-designer.md
- upstream-support/.claude/agents/technical-artist.md

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/fixtures/bad_blocked_phase.json
- gameskill/examples/fixtures/bad_missing_section.json
- gameskill/examples/fixtures/valid_individual.json
- gameskill/examples/fixtures/valid_small.json
- gameskill/examples/fixtures/valid_studio.json
- gameskill/examples/team_combat.py
- gameskill/examples/tests/card.py
- gameskill/examples/tests/check_install.py
- gameskill/examples/tests/config.json
- gameskill/examples/tests/run_rules.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
