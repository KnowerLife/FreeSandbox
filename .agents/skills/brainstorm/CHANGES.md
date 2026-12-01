# Changes

GameSkill did not change the author’s text in any file from Donchitos/Claude-Code-Game-Studios@05ad7c8a5b8a. Its only addition inside the author’s files:

- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/ccgs-brainstorm/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Copied unchanged from elsewhere in the same repository because the skill calls or reads them (same path under upstream-support/):

- upstream-support/.claude/hooks/yaml-helper.sh
- upstream-support/.claude/docs/automation-modes.md
- upstream-support/.claude/docs/config-resolution.md
- upstream-support/.claude/docs/director-gates.md
- upstream-support/.claude/docs/director-gates/cd-pillars.md
- upstream-support/.claude/docs/director-gates/ad-concept-visual.md
- upstream-support/.claude/docs/director-gates/td-feasibility.md
- upstream-support/.claude/docs/director-gates/pr-scope.md
- upstream-support/.claude/docs/templates/game-brief.md
- upstream-support/.claude/docs/templates/game-concept.md

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/examples/brainstorm.py
- gameskill/examples/fixtures/brief_missing.md
- gameskill/examples/fixtures/brief_mvp_too_long.md
- gameskill/examples/fixtures/brief_ok.md
- gameskill/examples/fixtures/cuttable.txt
- gameskill/examples/tests/card.py
- gameskill/examples/tests/check_install.py
- gameskill/examples/tests/config.json
- gameskill/examples/tests/run_rules.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
