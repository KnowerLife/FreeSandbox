## 这个 skill 做什么

让游戏物理又稳又顺手：固定步长和渲染插值、质量/阻尼/重力倍率、用连续碰撞检测（CCD）防止穿墙、消除抖动、碰撞层和遮罩。思路与引擎无关，示例同时给出 Godot 和 Unity 的写法。

## 什么时候用

- 物体抖动、高速子弹穿墙、堆叠的箱子炸开
- 手感发飘、发黏或有延迟
- 不确定哪些代码该放物理帧，哪些放渲染帧

## 怎么装

下载本页的 ZIP，把 `physics-tuning/` 整个文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。

## 最小示例

`gameskill/examples/` 是一个 Godot 4.7 工程：两颗同速子弹（每帧 40 像素）射向 4 像素厚的墙，红色关掉 CCD 直接穿过去，绿色开 `CCD_MODE_CAST_RAY` 被挡住。

## 我们怎么测的

在 Godot 4.7.2 无头模式、60 Hz 下跑 16 项检查：无 CCD 穿墙、有 CCD 被挡；限速保持方向；质量差 10 倍下落一样快；gravity_scale 1.5 正好快 1.5 倍；阻尼让物体更早停下，且每帧按 `v × (1 − damp / 60)` 衰减（和 skill 里的说明一致）；拾取物只响应玩家层、忽略敌人；插值在 alpha 0.5 时正好在两帧中间，瞬移后 reset 不拖影。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-physics`：Godot 的具体物理节点和回调
- `godot-2d-movement`、`input-systems`：角色移动和操作手感
- `game-feel`：物理调稳之后再加反馈
