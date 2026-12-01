## 这个 skill 做什么

关卡设计方法：用角色的跳跃和移动参数决定平台间距、把关卡节奏写成数据（强度曲线）、用门和钥匙规划主线，并用代码检查有没有走不通的死局。

## 什么时候用

- 规划平台跳跃关卡的间距和高度
- 安排一关里战斗、休息、Boss 的节奏
- 检查钥匙和能力门槛会不会让玩家卡死

## 怎么装

下载本页的 ZIP，把 `level-design/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：`metrics.gd` 是 skill 的跳跃参数，`runner.gd` 是用同一组常量的 CharacterBody2D，`main.gd` 搭出间距不同的平台，`level.gd` 有节奏表和房间图检查。

## 我们怎么测的

在 Godot 4.7.2 无头模式、60 Hz 物理下跑 14 项检查。实测真实角色：跳高 93.5 像素（公式 90），助跑跳远 212 像素（公式 206），都比公式多 3%–4%，和 skill 提醒的一样，应以实测为准。SAFE_GAP 和 HARD_GAP 的坑都跳得过去，比最大距离多 20 像素的跳不过去。节奏检查认出 skill 的锯齿形节奏表，也能识别一直高强度的表；房间图检查确认 skill 示例里因为没有房间给 red_key 而走不到 Boss，补上后就能到。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-2d-movement`：角色控制器，参数要和关卡一致
- `puzzle`：解谜关卡的难度曲线
- `ccgs-prototype`：先做原型验证关卡玩法
