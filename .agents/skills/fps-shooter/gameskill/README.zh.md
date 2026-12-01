## 这个 skill 做什么

第一人称射击的核心：限制俯仰角的鼠标视角、射线命中（排除玩家自己）、散布随连射扩大并回落、固定的后坐力图案、距离伤害衰减和爆头倍率、击杀时间（TTK）计算，以及一个会发现、追击、攻击、丢失目标后搜索的敌人状态机。

## 什么时候用

- 做第一人称射击的射击和武器
- 调后坐力、散布和击杀时间
- 给 FPS 加生命值和敌人 AI

## 怎么装

下载本页的 ZIP，把 `fps-shooter/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/fps-shooter/install.md

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 3D 工程：`shooting.gd` 是射线、散布、后坐力和伤害公式，`health.gd` 是生命值，`enemy_ai.gd` 是敌人状态机，`main.gd` 用代码搭出地面、墙、三个靶子、玩家和准星。

## 我们怎么测的

总分 33/33。在 Godot 4.7.2 无头模式下跑检查：伤害随距离衰减并有下限、爆头双倍；TTK 的枪数和秒数算对；第一枪精准、连射散布变大再回落；后坐力图案固定、会回复、停火后重置；生命值扣到零就死且不变负；敌人看到玩家会警觉、延迟后攻击、失去视线会搜索；在真实物理场景里等两帧后射线命中靶子、不会打到自己、命中的物体带生命值。审查时我们发现靶子的生命值节点没命名，导致射中也不扣血，已修正。结果在 `gameskill/test-report.json`。

## 搭配

- `threejs-fps-weapon-feel`：我们原创的网页 FPS 武器手感
- `game-feel`：开火和命中反馈
- `ai-behavior-trees-utility-ai`：更复杂的敌人 AI
