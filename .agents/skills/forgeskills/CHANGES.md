# Changes

GameSkill edited 10 files from sekaikx/ForgeSkills@cefbba0720b5 (10 edits). Apart from the "Update check" section listed last, every other file is unchanged. The exact old and new text of each edit is in gameskill/patches.json; the original files are in the source repository at the commit above.

- gamedev-art-direction/SKILL.md: The skill calls tools/ and docs/ by path from the ForgeSkills repo root, which is not where an installed skill folder sits. GameSkill ships those repo-root files unchanged in forgeskills/upstream-support/; this one added line says where they are (short, so every body stays within the author's 2,100-token cap).
- gamedev-blender-headless/SKILL.md: The skill calls tools/ and docs/ by path from the ForgeSkills repo root, which is not where an installed skill folder sits. GameSkill ships those repo-root files unchanged in forgeskills/upstream-support/; this one added line says where they are (short, so every body stays within the author's 2,100-token cap).
- gamedev-godot-visual-polish/SKILL.md: The skill calls tools/ and docs/ by path from the ForgeSkills repo root, which is not where an installed skill folder sits. GameSkill ships those repo-root files unchanged in forgeskills/upstream-support/; this one added line says where they are (short, so every body stays within the author's 2,100-token cap).
- gamedev-reference-reconstruction/SKILL.md: The skill calls tools/ and docs/ by path from the ForgeSkills repo root, which is not where an installed skill folder sits. GameSkill ships those repo-root files unchanged in forgeskills/upstream-support/; this one added line says where they are (short, so every body stays within the author's 2,100-token cap).
- gamedev-texture-authoring/SKILL.md: The skill calls tools/ and docs/ by path from the ForgeSkills repo root, which is not where an installed skill folder sits. GameSkill ships those repo-root files unchanged in forgeskills/upstream-support/; this one added line says where they are (short, so every body stays within the author's 2,100-token cap).
- gamedev-visual-artifacts/SKILL.md: The skill calls tools/ and docs/ by path from the ForgeSkills repo root, which is not where an installed skill folder sits. GameSkill ships those repo-root files unchanged in forgeskills/upstream-support/; this one added line says where they are (short, so every body stays within the author's 2,100-token cap).
- gamedev-visual-iteration/SKILL.md: The skill calls tools/ and docs/ by path from the ForgeSkills repo root, which is not where an installed skill folder sits. GameSkill ships those repo-root files unchanged in forgeskills/upstream-support/; this one added line says where they are (short, so every body stays within the author's 2,100-token cap).
- gamedev-procedural-modeling/SKILL.md: The skill calls tools/ and docs/ by path from the ForgeSkills repo root, which is not where an installed skill folder sits. GameSkill ships those repo-root files unchanged in forgeskills/upstream-support/; this one added line says where they are (short, so every body stays within the author's 2,100-token cap).
- gamedev-orchestrator/SKILL.md: GameSkill hosts only skills it has run; gamedev-unity-pipeline needs Unity 6, which our test machine does not have, so it is not in this ZIP. The table row now says so instead of pointing at a folder that is not installed (the author's validator would also report the missing cross-reference).
- upstream-support/tools/refmatch/compare.py: compare.py --out report.json (the command in docs/USAGE.md) and --json crashed with 'Object of type int64 is not JSON serializable': the two pixel heights are numpy integers. They are now plain ints; the values are the same.
- 27 SKILL.md files (gamedev-animation/SKILL.md, gamedev-art-direction/SKILL.md, gamedev-audio-wire/SKILL.md, gamedev-blender-headless/SKILL.md, gamedev-boss-encounter/SKILL.md, gamedev-camera/SKILL.md, gamedev-concept-judge/SKILL.md, gamedev-concept-lab/SKILL.md, gamedev-debugging/SKILL.md, gamedev-foliage/SKILL.md, gamedev-game-testing/SKILL.md, gamedev-gameplay-systems/SKILL.md, gamedev-godot-pipeline/SKILL.md, gamedev-godot-visual-polish/SKILL.md, gamedev-lighting/SKILL.md, gamedev-locomotion/SKILL.md, gamedev-modular-kit/SKILL.md, gamedev-orchestrator/SKILL.md, gamedev-performance/SKILL.md, gamedev-procedural-modeling/SKILL.md, gamedev-reference-reconstruction/SKILL.md, gamedev-texture-authoring/SKILL.md, gamedev-verification/SKILL.md, gamedev-vfx-impact/SKILL.md, gamedev-visual-artifacts/SKILL.md, gamedev-visual-iteration/SKILL.md, gamedev-world-from-data/SKILL.md): added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.0.0) and asks the agent to read https://gameskill.dev/skills/forgeskills/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Left out of this copy because GameSkill could not run it (it needs Unity 6, which our test machine does not have):

- gamedev-unity-pipeline/ (1 files, 0.0 MB): get it from the source repository at the commit above

Copied from elsewhere in the same repository because the skill calls or reads them (same path under upstream-support/), unchanged unless marked as edited:

- upstream-support/README.md
- upstream-support/docs/AB_TEST.md
- upstream-support/docs/COVERAGE.md
- upstream-support/docs/LIMITATIONS.md
- upstream-support/docs/README.md
- upstream-support/docs/TEST_RESULTS.md
- upstream-support/docs/TOKEN_EFFICIENCY.md
- upstream-support/docs/USAGE.md
- upstream-support/docs/knowledge-base/01-orchestration-and-verification.md
- upstream-support/docs/knowledge-base/02a-assets-and-textures.md
- upstream-support/docs/knowledge-base/02b-assets-and-textures.md
- upstream-support/docs/knowledge-base/03-motion-and-vfx.md
- upstream-support/docs/knowledge-base/03b-effects-and-feedback.md
- upstream-support/docs/knowledge-base/04-world-lighting-and-gameplay.md
- upstream-support/docs/knowledge-base/04b-gameplay-systems.md
- upstream-support/docs/knowledge-base/05-performance-and-pipeline.md
- upstream-support/docs/knowledge-base/06-rendering-and-presentation.md
- upstream-support/docs/knowledge-base/07-direction-boss-audio.md
- upstream-support/docs/knowledge-base/README.md
- upstream-support/docs/media/ab-campfire.png
- upstream-support/docs/media/hero.gif
- upstream-support/docs/transcript-sources.md
- upstream-support/examples/ab-campfire/A/index.html
- upstream-support/examples/ab-campfire/B/index.html
- upstream-support/examples/ab-campfire/README.md
- upstream-support/requirements-dev.txt
- upstream-support/requirements.txt
- upstream-support/tests/conftest.py
- upstream-support/tests/test_tools.py
- upstream-support/tools/blender/character_blockout.py
- upstream-support/tools/blender/explorer_build.py
- upstream-support/tools/blender/explorer_common.py
- upstream-support/tools/blender/render_compare_views.py
- upstream-support/tools/blender/validate_scene.py
- upstream-support/tools/godot/ablation_capture.gd
- upstream-support/tools/godot/ablation_report.py
- upstream-support/tools/readme_hero.py
- upstream-support/tools/refmatch/compare.py (edited, see above)
- upstream-support/tools/refmatch/measure_sheet.py
- upstream-support/tools/refmatch/overlay.py
- upstream-support/tools/refmatch/palette_report.py
- upstream-support/tools/texture/tex_to_maps.py
- upstream-support/tools/texture/tile_seam_check.py
- upstream-support/tools/texture/uv_density.py
- upstream-support/tools/token_budget.py
- upstream-support/tools/validate_skills.py

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/patches.json
- gameskill/examples/godot/build_scenes.gd
- gameskill/examples/godot/measure_glb.gd
- gameskill/examples/godot/project.godot
- gameskill/examples/godot/shoot_foliage.gd
- gameskill/examples/moss_courier.json
- gameskill/examples/tests/blender_build.py
- gameskill/examples/tests/make_inputs.py
- gameskill/examples/tests/run_tests.py
- gameskill/examples/tests/screenshot.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
