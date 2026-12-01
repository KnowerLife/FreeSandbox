# Changes

GameSkill edited 2 files from ConardLi/garden-skills@08150e750bdc (8 edits). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- SKILL.md: the description is Chinese only, so agents matching English requests never pick the skill; add one English sentence saying when to use it (the Chinese text is unchanged)
- scripts/package-lock.json: the author's lockfile resolves this package from a private mirror (bnpm.byted.org) that is unreachable from outside, so npm install / npm ci fails; point it at the public npm registry (same version and integrity hash)
- scripts/package-lock.json: the author's lockfile resolves this package from a private mirror (bnpm.byted.org) that is unreachable from outside, so npm install / npm ci fails; point it at the public npm registry (same version and integrity hash)
- scripts/package-lock.json: the author's lockfile resolves this package from a private mirror (bnpm.byted.org) that is unreachable from outside, so npm install / npm ci fails; point it at the public npm registry (same version and integrity hash)
- scripts/package-lock.json: the author's lockfile resolves this package from a private mirror (bnpm.byted.org) that is unreachable from outside, so npm install / npm ci fails; point it at the public npm registry (same version and integrity hash)
- scripts/package-lock.json: the author's lockfile resolves this package from a private mirror (bnpm.byted.org) that is unreachable from outside, so npm install / npm ci fails; point it at the public npm registry (same version and integrity hash)
- scripts/package-lock.json: the author's lockfile resolves this package from a private mirror (bnpm.byted.org) that is unreachable from outside, so npm install / npm ci fails; point it at the public npm registry (same version and integrity hash)
- scripts/package-lock.json: the author's lockfile resolves this package from a private mirror (bnpm.byted.org) that is unreachable from outside, so npm install / npm ci fails; point it at the public npm registry (same version and integrity hash)
- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/motion-showreel/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/lantern-moth-sting/index.html
- gameskill/examples/lantern-moth-sting/motion.js
- gameskill/examples/lantern-moth-sting/narration.js
- gameskill/examples/lantern-moth-sting/package.json
- gameskill/examples/lantern-moth-sting/preview.js
- gameskill/examples/lantern-moth-sting/score.mjs
- gameskill/examples/lantern-moth-sting/timeline.js
- gameskill/examples/tests/run_tests.mjs
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
