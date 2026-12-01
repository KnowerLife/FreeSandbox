# Changes

GameSkill did not change the author’s text in any file from patch-gg/anymove@7a82a0a8fadf. Its only addition inside the author’s files:

- 6 SKILL.md files (anymove-capture/SKILL.md, anymove-film/SKILL.md, anymove-lora/SKILL.md, anymove-reader/SKILL.md, anymove-rig/SKILL.md, anymove/SKILL.md): added a short bilingual "Update check / 检查更新" section right after the frontmatter. It names this copy's GameSkill version (1.1.0) and asks the agent to read https://gameskill.dev/skills/anymove-creature-mocap/version.json once per session and, if there is a newer version, tell you what changed and how to reinstall. It never downloads, overwrites or deletes files. The author's text is not changed.

Copied unchanged from elsewhere in the same repository because the skill calls or reads them (same path under upstream-support/):

- upstream-support/.claude-plugin/marketplace.json
- upstream-support/.claude-plugin/plugin.json
- upstream-support/.env.example
- upstream-support/.gitignore
- upstream-support/README.md
- upstream-support/assets/demon/creature.json
- upstream-support/assets/demon/rig.json
- upstream-support/assets/demon/rigged/rig_info.json
- upstream-support/assets/dragon/creature.json
- upstream-support/assets/dragon/rig.json
- upstream-support/assets/dragon/rigged/rig_info.json
- upstream-support/assets/spider/creature.json
- upstream-support/assets/spider/rig.json
- upstream-support/assets/spider/rigged/rig_info.json
- upstream-support/assets/wolf/creature.json
- upstream-support/assets/wolf/fur.json
- upstream-support/assets/wolf/rig.json
- upstream-support/assets/wolf/rigged/rig_info.json
- upstream-support/blender/add_fur_bones.py
- upstream-support/blender/apply_motion.py
- upstream-support/blender/build_rig.py
- upstream-support/blender/common.py
- upstream-support/blender/export_fur_rig_info.py
- upstream-support/blender/inspect_mesh.py
- upstream-support/blender/ortho_views.py
- upstream-support/blender/prep_mesh.py
- upstream-support/blender/render_dataset.py
- upstream-support/blender/render_ref.py
- upstream-support/blender/turntable.py
- upstream-support/docs/PIPELINE.md
- upstream-support/examples/dragon_roar/det.npz
- upstream-support/mocap/__init__.py
- upstream-support/mocap/detect.py
- upstream-support/mocap/exam.py
- upstream-support/mocap/fal.py
- upstream-support/mocap/generate.py
- upstream-support/mocap/layout.py
- upstream-support/mocap/lora.py
- upstream-support/mocap/mirror.py
- upstream-support/mocap/model.py
- upstream-support/mocap/showcase.py
- upstream-support/mocap/solve.py
- upstream-support/mocap/train.py
- upstream-support/prompts/demon/flap.txt
- upstream-support/prompts/demon/roar.txt
- upstream-support/prompts/demon/slam.txt
- upstream-support/prompts/dragon/flap.txt
- upstream-support/prompts/dragon/roar.txt
- upstream-support/prompts/dragon/swipe.txt
- upstream-support/prompts/dragon/walk.txt
- upstream-support/prompts/spider/bite.txt
- upstream-support/prompts/spider/pounce.txt
- upstream-support/prompts/spider/rear.txt
- upstream-support/prompts/spider/walk.txt
- upstream-support/prompts/wolf/heldout/dig.txt
- upstream-support/prompts/wolf/heldout/gallop.txt
- upstream-support/prompts/wolf/heldout/pounce.txt
- upstream-support/prompts/wolf/heldout/shake.txt
- upstream-support/prompts/wolf/howl.txt
- upstream-support/prompts/wolf/rear.txt
- upstream-support/prompts/wolf/train/bark.txt
- upstream-support/prompts/wolf/train/bite.txt
- upstream-support/prompts/wolf/train/death.txt
- upstream-support/prompts/wolf/train/growl.txt
- upstream-support/prompts/wolf/train/jump.txt
- upstream-support/prompts/wolf/train/lie_down.txt
- upstream-support/prompts/wolf/train/limp.txt
- upstream-support/prompts/wolf/train/look_around.txt
- upstream-support/prompts/wolf/train/play_bow.txt
- upstream-support/prompts/wolf/train/scratch.txt
- upstream-support/prompts/wolf/train/sniff.txt
- upstream-support/prompts/wolf/train/stretch.txt
- upstream-support/prompts/wolf/train/tail_wag.txt
- upstream-support/prompts/wolf/train/walk.txt
- upstream-support/prompts/wolf/trot.txt
- upstream-support/requirements.txt
- upstream-support/tools/_env.sh
- upstream-support/tools/build_lora_set.py
- upstream-support/tools/capture.sh
- upstream-support/tools/compose_ref.py
- upstream-support/tools/dataset.sh
- upstream-support/tools/examples.txt
- upstream-support/tools/fetch_examples.sh
- upstream-support/tools/film.sh
- upstream-support/tools/fit_check.py
- upstream-support/tools/grid_views.py
- upstream-support/tools/make_prompt.py
- upstream-support/tools/mesh_views.py
- upstream-support/tools/plot_heights.py
- upstream-support/tools/prep.sh
- upstream-support/tools/rig.sh
- upstream-support/tools/show_samples.py
- upstream-support/tools/stack_passes.py
- upstream-support/tools/train.sh

Example code under gameskill/examples/ follows the patterns in SKILL.md and is released under the same license.

Files added by GameSkill:

- ATTRIBUTION.md
- CHANGES.md
- gameskill/README.zh.md
- gameskill/CHECKLIST.md
- gameskill/examples/tests/run_anymove_hands_on.py
- gameskill/examples/tests/standin_rig.py
- gameskill/screenshot.png
- gameskill/test-report.json
- gameskill/test.json
