# Changes

GameSkill edited 6 files from sloemo01/diorama@37739e804f67 (6 edits). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- templates/qa/shoot.mjs: The QA harness launches Chromium with --use-angle=metal, which exists only on macOS; on Linux and Windows headless Chrome then gets no WebGL context and every QA script fails before the first frame. Kept Metal on macOS and use SwiftShader elsewhere (one line, same flags otherwise).
- templates/qa/audit.mjs: The QA harness launches Chromium with --use-angle=metal, which exists only on macOS; on Linux and Windows headless Chrome then gets no WebGL context and every QA script fails before the first frame. Kept Metal on macOS and use SwiftShader elsewhere (one line, same flags otherwise).
- templates/qa/strip.mjs: The QA harness launches Chromium with --use-angle=metal, which exists only on macOS; on Linux and Windows headless Chrome then gets no WebGL context and every QA script fails before the first frame. Kept Metal on macOS and use SwiftShader elsewhere (one line, same flags otherwise).
- templates/qa/frames.mjs: The QA harness launches Chromium with --use-angle=metal, which exists only on macOS; on Linux and Windows headless Chrome then gets no WebGL context and every QA script fails before the first frame. Kept Metal on macOS and use SwiftShader elsewhere (one line, same flags otherwise).
- templates/qa/sweep.mjs: The QA harness launches Chromium with --use-angle=metal, which exists only on macOS; on Linux and Windows headless Chrome then gets no WebGL context and every QA script fails before the first frame. Kept Metal on macOS and use SwiftShader elsewhere (one line, same flags otherwise).
- templates/qa/portrait.mjs: The QA harness launches Chromium with --use-angle=metal, which exists only on macOS; on Linux and Windows headless Chrome then gets no WebGL context and every QA script fails before the first frame. Kept Metal on macOS and use SwiftShader elsewhere (one line, same flags otherwise).
- SKILL.md: added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/diorama/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Left out of this copy to keep the download small:

- media/ (8 files, 20.6 MB): get it from the source repository at the commit above

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/lantern-pond/src/config.js
- gameskill/examples/lantern-pond/src/core/materials.js
- gameskill/examples/lantern-pond/src/main.js
- gameskill/examples/tests/run_tests.py
- gameskill/examples/tests/screenshot.py
- gameskill/examples/tests/setup.sh
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
