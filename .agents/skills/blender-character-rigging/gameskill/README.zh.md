## 这个 skill 做什么

这个 skill 讲 Blender 5.2 里的角色绑定：Rigify metarig 的 fit 和 generate、骨骼命名/roll/collection、DEF/MCH/控制层、IK/FK、热权重加代理回退的蒙皮、权重绘制规则、corrective、Unity/Unreal/Roblox R15 游戏骨架，以及 rig_check 校验和形变压力测试。

## 什么时候用

- 给角色网格建骨架并蒙皮
- Rigify 生成后检查权重和形变
- 把控制骨架转成 Unity/Unreal/Roblox 游戏骨架

## 怎么装

下载本页的 ZIP，把 `blender-character-rigging/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/blender-character-rigging/install.md

## 最小示例

`gameskill/examples/` 里是 Lantern Moth 场景：`tests/build_scene.py` 建场景，`tests/run_tests.py` 依次跑 rigify_build、bind_mesh、rig_check、stress_poses，`tests/inspect.py` 查结果，`tests/screenshot.py` 出图，产物在 `out/test.blend`。

## 我们怎么测的

总分 36/36。在 Blender 5.2 无头模式下跑 27 项检查：build_scene.py 建出 Lantern Moth 场景；rigify_build --add basic_human --fit Body 返回 ok，按网格高度缩放（fit_scale > 0），metarig 命名为 META_Body；--generate 生成 RIG_Body 且带 DEF 形变骨；bind_mesh 对 Body 返回 ok，没有未加权顶点，影响数不超过 4；rig_check 在蒙皮后的 Body 上 pass，看到 0 个未加权顶点、0 个超过 4 影响的顶点；--game-skeleton 生成 GAME_RIG_Body，重新指向蒙皮的 Body，只有一根名为 root 的根骨，DEF 骨去掉 DEF- 前缀，骨架物体 scale 为 1，Body 的 Armature 修改器指向 GAME_RIG_Body；rig_check --profile unity 在 GAME_RIG_Body 上 ok，并映射 Hips 和 Head 人形骨；stress_poses 建出 QA_Stress 动作，覆盖第 1..50 帧，动作存进 .blend，--clear 能删掉；全程退出码 0、无脚本报错；screenshot.png 渲染成功；自检清单至少 3 条。我们对上游文件的改动写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。结果在 `gameskill/test-report.json`。

## 和站内其他 skill 的区别

`scenario-blender-rigging`（Scenario）是更宽的绑定流程，带面部形态键和评审意见；这个 skill 是短的 Rigify 建骨 -> 蒙皮 -> rig_check -> 压力姿势循环，配四个脚本。

## 搭配

- `blender-animation`：绑定后做动画并烘焙到游戏骨架
- `blender-facial-shapekeys`：游戏用 --no-face 加形态键做表情
- `blender-export-pipelines`：游戏骨架校验后导出到引擎
