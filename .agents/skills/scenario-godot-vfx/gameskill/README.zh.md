## 这个 skill 做什么

Godot 4.7 粒子特效和打击感 skill：用代码搭爆炸、火球拖尾、冲击、火花、烟、冲击波，查颜色曲线不生效、粒子突然消失、手机上太卡这类问题，给 Compatibility 和网页做 CPUParticles 退路，还有顿帧和屏幕震动。它带一套 GDScript 工具：按 high / mobile / low 三档生成特效场景、静态审计、在关卡里重新计算 visibility_aabb、按精确时间截图拼图。

## 什么时候用

- 粒子颜色曲线、拖尾、子发射器不生效
- 特效在手机或网页上太重
- 要加顿帧、屏幕震动

## 怎么装

下载本页的 ZIP，把 `scenario-godot-vfx/` 放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor）。再把 `scenario-godot-vfx/upstream-support/skills/game-engines/godot/scenario-godot-expert/` 复制到同一个 skills 文件夹里，和 `scenario-godot-vfx/` 并排（也可以用 `npx skills add scenario-labs/skills --skill scenario-godot-expert` 装完整版）。重启 agent。需要 Godot 4.7 和能用 Vulkan 的显卡。

## 最小示例

`gameskill/examples/tests/run_tests.py` 按 SKILL.md 的 8 步走一遍：新建工程、`gd_vfx.install`、三档 `gd_vfx.build`、`gd_vfx.audit`、`fit_aabb`、`to_cpu`、`timeline` 截图，再跑 `vfx_selftest.gd` 里的行为测试。本页截图就是它生成的爆炸拼图（0.03 到 2.2 秒）。

## 我们怎么测的

31 项检查，全部通过，在 Godot 4.7.2 的 Forward+（Linux 上用 Mesa 的软件 Vulkan）下跑。和 skill 写的数字对得上：三档爆炸都 0 个错误，放进关卡后“没有碰撞体”的提醒消失；粒子数 208 / 48 / 34，low 档没有贴花、灯光和子发射器；故意写错的 broken.tscn 被查出 21 条、4 个错误，和 SKILL.md 一样；顿帧 0.05 倍速后恢复 1.0，两次顿帧重叠时保持最低的 0.02、在 207 毫秒恢复；震动最大 0.17 × 0.09 米，在限制内，最后归零；连放 5 次爆炸后节点数回到 13；火球只打中墙一次、生成爆炸后自己删除；sub_emitter_frequency 的单位是 Hz，4 Hz 下点间距 0.25 米，8 次里落了 7 个点，和作者记录的一样；fit_aabb 后每个发射器的范围都包住了实际粒子；8 张截图没有全黑、全白或纯色。这个 skill 依赖同作者的 scenario-godot-expert：没有它，Python 工具一 import 就报错，GDScript 工具也缺 agent_build.gd。所以我们把那部分脚本（同一个提交）放在 `upstream-support/` 里一起提供。注意：没有 Vulkan 时 Godot 会退回 Compatibility，子发射器和 fit_aabb 会失效（我们第一次跑就是这样）。结果在 `gameskill/test-report.json`。

## 搭配

- `scenario-godot-2d`：同作者的 2D 手感和图块 skill
- `game-feel`：打击感的设计思路
- `godot-shaders`：写特效用的着色器
