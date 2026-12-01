## 这个 skill 做什么

GameSkill 原创（MIT）。把小型 2D 网页游戏里的过场动画写成数据：一串节拍（淡入淡出、移动、台词、镜头、等待、事件、设置），按时间或"在某个节拍之后"安排。`cutscene.js` 排时间、把任意时刻的画面状态算成纯函数、播放（可跳过、可跳转），游戏事件只触发一次；Node 检查工具打印时间线，并检查读不完的台词、重叠的移动、未知角色和突兀的结尾。

## 什么时候用

- 网页游戏的开场、剧情节点和结局
- 台词消失太快、跳过时音效响两次
- agent 需要不看画面就测试过场

## 怎么装

下载本页的 ZIP，把 `cutscene-script/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。检查工具需要 Node 22；自测需要 Chrome。

## 最小示例

1. `node tools/cut_check.mjs example/lantern-ferry/ferry.cutscene.js --strict --at 9`
2. 在 `cutscene-script/` 目录起一个静态服务器，打开 `example/lantern-ferry/index.html`，按 Esc 跳过。

## 我们怎么测的

示例是我们原创的 17 秒夜景过场 The Lantern Ferry：渡船靠岸，守夜人举灯，两句对话，镜头推近，旅人上岸，钟声响起，画面淡出。`test/run_tests.mjs` 共 17 项检查：示例在严格模式下 0 错误 0 警告；故意写坏的脚本报出 3 个错误和 4 个警告；超长会被发现；`after: N` 并行、台词阅读时间、状态函数纯净、目标到位、跳转和跳过时事件只触发一次都正确；在无界面 Chrome 里同一时刻渲染像素完全相同，对话框只在台词期间出现并逐字打出，开头淡入、结尾全黑，Esc 跳过后钟声事件只到达一次，没有控制台错误。截图是钟声那一拍。

## 致谢

"用编程 agent 编排游戏过场"的思路来自我们 11 月 5 日雷达里的一条 X 帖子（只借用思路，没有使用任何代码或文字）。代码、场景和文字都是我们自己的。

## 搭配

- `game-trailer-from-code`：用代码做宣传片
- `browser-game-input-check`：网页游戏键盘输入自检
- `code-sprites-16`：用代码画 16 色精灵
