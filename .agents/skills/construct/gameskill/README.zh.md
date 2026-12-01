## 这个 skill 做什么

Construct 让 agent 不写建模代码，而是把一个物体写成「数据」：事实（尺寸用米，并标明是查证的、用户给的、推测的还是装饰的）、由固定几种形状组成的部件、装配顺序和关节。确定性的引擎把它编译成一个会动的全息网页，也能导出 glTF/OBJ 3D 模型：每个部件是一个有名字的物体，关节变成「打开」动画，加 `--pieces glued --colliders` 就成了每个铰链一个刚体、带碰撞体的游戏道具。`check` 会给出每个问题的位置和修法，agent 按提示修到 0 错误。

## 什么时候用

- 要做有真实尺寸、带部件名、盖子或门能打开的游戏道具或白模
- 希望 agent 按诊断信息修模型，而不是瞎改网格代码
- 科幻 UI 里需要全息、扫描线风格的物体展示

## 怎么装

下载本页的 ZIP，把 `construct/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。只需要 Python 3.10+。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/construct/install.md

## 最小示例

`gameskill/examples/` 是我们自己设计的道具「灯笼宝箱」：箱体、能掀开的盖子（铰链）、提手、锁扣和盖上的小灯笼。scene 文件按 skill 的规则写，`check` 和 `check --fit` 到 0 错误 0 警告，`build` 出全息页；导出两份 GLB：`--colliders` 版（每个部件一个碰撞盒，带「打开」动画）和 `--pieces glued` 版（箱体一个刚体、盖子一个刚体），材质用放在 scene 旁边的 `chest-materials.json`（木头、铁、灯光）。然后用 Godot 4.7.2 无界面模式做验收：像项目一样导入 GLB，检查部件名、碰撞体、打开动画和尺寸，用作者的 `construct_joints.gd` 把盖子挂到铰链上，放到地面跑物理帧确认不报错。

## 我们怎么测的

用 skill 自带的 `scripts/cli.py` 跑 check、build、export，确认 0 错误、0 警告、审计 PASS、三种导出都成功；Godot 4.7.2 导入后逐项检查：11 个部件都有名字、11 个碰撞体、有「打开」动画，播完后锁扣翻到背后、灯笼跟着盖子走；包围盒尺寸与 scene 里的米数相差不超过 2%；`--pieces glued` 版正好两个刚体，`construct_joints.gd` 建出 1 个 HingeJoint3D；放在地面上跑 60 个物理帧，移动不到 2 厘米、不穿地；导入和运行都没有 Godot 报错。截图是 Godot 里的渲染（左边关着，右边用自带动画打开）。结果在 `gameskill/test-report.json`。

我们为 GameSkill 版改了两处 SKILL.md，都写在 CHANGES.md 里：描述里加了一句「什么时候用」；导出说明里加了一句，告诉 agent `construct_joints.gd` 和 `GODOT.md` 在 `upstream-support/` 里（它们在作者仓库里位于 skill 文件夹之外，原样随 ZIP 附上）。

## 和「AI 模型能在游戏里跑才算完成」的关系

X 上 @bykushnir 分享的「Blender → GLB → Godot 验收」思路（尺寸对、碰撞能用、运行不报错才算完成）就是我们这个示例的验收步骤，可以照搬到任何来源的 GLB 上。

## 搭配

- `blender-export-pipelines`：从 Blender 导出到各引擎的设置
- `godot-3d-essentials`：在 Godot 里搭 3D 场景
- `procedural-lowpoly-building`：用代码生成低多边形建筑
