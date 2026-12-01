# Changes

GameSkill did not change the author’s text in any file from zenstory-ai/novel-to-game@9dddcd2dfdf0. Its only addition inside the author’s files:

- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/novel-to-game-pipeline/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/examples/fixtures/bad_brief_blocking.json
- gameskill/examples/fixtures/bad_brief_missing_dim.json
- gameskill/examples/fixtures/good_brief.json
- gameskill/examples/fixtures/verification_bad_badstate.json
- gameskill/examples/fixtures/verification_bad_notrun.json
- gameskill/examples/fixtures/verification_good.json
- gameskill/examples/pipeline.py
- gameskill/examples/tests/card.py
- gameskill/examples/tests/run_rules.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
