# Changes

GameSkill edited 3 files from abouchedidxcode/open-source-hands@dd79fb7b3a9d (7 edits). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- SKILL.md: Read the bundled AGENTS.md instead of fetching it from raw.githubusercontent.com
- SKILL.md: Copy the bundled starter game and Google's hand model instead of npx degit from GitHub; with the model in place scripts/assets.mjs skips its download
- SKILL.md: Point at the bundled playbook instead of raw.githubusercontent.com
- SKILL.md: Copy the bundled kit and model instead of npx degit and a curl download from Google storage
- upstream-support/AGENTS.md: Same install from the bundled files in AGENTS.md
- upstream-support/AGENTS.md: No degit in the GameSkill copy
- upstream-support/docs/MAKING-A-GAME.md: Same install from the bundled files in the playbook
- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/hand-gestures/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Copied from elsewhere in the same repository because the skill calls or reads them (same path under upstream-support/), unchanged unless marked as edited:

- upstream-support/AGENTS.md (edited, see above)
- upstream-support/docs/MAKING-A-GAME.md (edited, see above)
- upstream-support/THIRD_PARTY_NOTICES.md
- upstream-support/licenses/APACHE-2.0.txt
- upstream-support/public/models/hand_landmarker.task
- upstream-support/src/kit/draw.ts
- upstream-support/src/kit/engine.ts
- upstream-support/src/kit/features.ts
- upstream-support/src/kit/hands.ts
- upstream-support/src/kit/index.ts
- upstream-support/src/kit/mediapipe.ts
- upstream-support/src/kit/motions.ts
- upstream-support/src/kit/oneEuro.ts
- upstream-support/src/kit/poses.ts
- upstream-support/src/kit/synthetic.ts
- upstream-support/src/kit/tracker.ts
- upstream-support/src/kit/types.ts
- upstream-support/templates/game/.gitignore
- upstream-support/templates/game/CREDITS.md
- upstream-support/templates/game/HANDOVER.md
- upstream-support/templates/game/README.md
- upstream-support/templates/game/index.html
- upstream-support/templates/game/package-lock.json
- upstream-support/templates/game/package.json
- upstream-support/templates/game/scripts/assets.mjs
- upstream-support/templates/game/src/audio.ts
- upstream-support/templates/game/src/bot.ts
- upstream-support/templates/game/src/hand-gesture-kit/draw.ts
- upstream-support/templates/game/src/hand-gesture-kit/engine.ts
- upstream-support/templates/game/src/hand-gesture-kit/features.ts
- upstream-support/templates/game/src/hand-gesture-kit/hands.ts
- upstream-support/templates/game/src/hand-gesture-kit/index.ts
- upstream-support/templates/game/src/hand-gesture-kit/mediapipe.ts
- upstream-support/templates/game/src/hand-gesture-kit/motions.ts
- upstream-support/templates/game/src/hand-gesture-kit/oneEuro.ts
- upstream-support/templates/game/src/hand-gesture-kit/poses.ts
- upstream-support/templates/game/src/hand-gesture-kit/synthetic.ts
- upstream-support/templates/game/src/hand-gesture-kit/tracker.ts
- upstream-support/templates/game/src/hand-gesture-kit/types.ts
- upstream-support/templates/game/src/input.ts
- upstream-support/templates/game/src/main.ts
- upstream-support/templates/game/src/pinch.ts
- upstream-support/templates/game/src/rules.ts
- upstream-support/templates/game/src/scene.ts
- upstream-support/templates/game/src/style.css
- upstream-support/templates/game/tests/gestures.test.ts
- upstream-support/templates/game/tests/rules.test.ts
- upstream-support/templates/game/tools/capture.mjs
- upstream-support/templates/game/tools/fps.mjs
- upstream-support/templates/game/tools/loud.mjs
- upstream-support/templates/game/tsconfig.json
- upstream-support/templates/game/vite.config.ts

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/signal-lamps/lamps.test.ts
- gameskill/examples/signal-lamps/lamps.ts
- gameskill/examples/tests/browser_check.mjs
- gameskill/examples/tests/run_tests.mjs
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
