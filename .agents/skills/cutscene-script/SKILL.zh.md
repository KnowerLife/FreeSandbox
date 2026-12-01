# 过场动画脚本

GameSkill 原创（MIT）。模块：**游戏机制** · 级别：**入门**。

把小型 2D 游戏里的过场动画写成数据：一串节拍（淡入淡出 fade、移动 move、台词 say、镜头 camera、等待 wait、事件 cue、设置 set），用 `at` 秒数或 `after` 某个节拍来安排。`cutscene.js` 负责排时间、把任意时刻 t 的画面状态算成纯函数、播放（可跳过、可跳转），并保证游戏事件只触发一次。`cut_check.mjs`（Node 22）在任何人观看之前打印时间线并检查：未知角色或节拍类型、同一角色的移动重叠、台词太短读不完、台词重叠、目标在舞台外、过长或结尾太突然。

## 步骤
1. 把场景写成脚本文件（`export default { id, size, actors, camera, beats }`），台词用 `dur: 'auto'`（每个词 0.32 秒加 0.6 秒，至少 1.2 秒）。
2. 检查：`node tools/cut_check.mjs my.cutscene.js --strict --at 9`，打印每个节拍的起止时间、第 9 秒的状态，以及带修法的 FAIL/WARN，改到通过为止。
3. 播放：`createPlayer(script, { onCue })`，每帧 `player.update(dt)`，只根据 `player.state` 绘制；给跳过键绑定 `player.skip()`。
4. 测试：在选定时刻渲染 `stateAt(script, t)` 并比较像素，同一个 t 必须得到同一张图。

## 示例：The Lantern Ferry（`example/lantern-ferry/`）
原创的 17 秒夜景过场：挂着灯笼的渡船驶向小岛码头，守夜人举起灯，两人对话，镜头推近，旅人上岸，钟声事件响起，画面淡出。`broken.cutscene.js` 故意埋了 3 个错误和 4 个警告。

## 测试
`node test/run_tests.mjs`：17 项检查，其中包括在无界面 Chrome 里同一时刻渲染像素完全相同、Esc 跳过时事件只触发一次。
