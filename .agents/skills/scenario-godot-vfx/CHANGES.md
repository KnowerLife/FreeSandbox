# Changes

GameSkill did not change the author’s text in any file from scenario-labs/skills@d44410f05899. Its only addition inside the author’s files:

- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/scenario-godot-vfx/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Copied unchanged from elsewhere in the same repository because the skill calls or reads them (same path under upstream-support/):

- upstream-support/skills/game-engines/godot/scenario-godot-expert/scripts/gd_env.py
- upstream-support/skills/game-engines/godot/scenario-godot-expert/scripts/gd_run.py
- upstream-support/skills/game-engines/godot/scenario-godot-expert/scripts/gd_stat.py
- upstream-support/skills/game-engines/godot/scenario-godot-expert/scripts/gd_review.py
- upstream-support/skills/game-engines/godot/scenario-godot-expert/scripts/agentkit/agent_audit.gd
- upstream-support/skills/game-engines/godot/scenario-godot-expert/scripts/agentkit/agent_build.gd
- upstream-support/skills/game-engines/godot/scenario-godot-expert/scripts/agentkit/agent_capture.gd
- upstream-support/skills/game-engines/godot/scenario-godot-expert/scripts/agentkit/agent_job.gd
- upstream-support/skills/game-engines/godot/scenario-godot-expert/scripts/agentkit/agent_profile.gd

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/examples/tests/run.sh
- gameskill/examples/tests/run_tests.py
- gameskill/examples/tests/setup_kit.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
