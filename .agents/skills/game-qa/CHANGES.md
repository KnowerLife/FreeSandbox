# Changes

GameSkill did not change the author’s text in any file from zenstory-ai/novel-to-game@9dddcd2dfdf0. Its only addition inside the author’s files:

- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/novel-to-game-qa/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/examples/fixtures/README.txt
- gameskill/examples/fixtures/bad_evidence_copy.json
- gameskill/examples/fixtures/bad_missing_check.json
- gameskill/examples/fixtures/bad_soft_pass.json
- gameskill/examples/fixtures/good_not_run.json
- gameskill/examples/fixtures/good_pass.json
- gameskill/examples/qa.py
- gameskill/examples/tests/card.py
- gameskill/examples/tests/run_rules.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
