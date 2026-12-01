## 这个 skill 做什么

GameSkill 出品（MIT），覆盖 Steam 发售前后几周：从发售日倒推每个审核截止日（上架费等待期、税务审核、提前 7 个工作日提交商店页审核、“即将推出”至少 2 周、构建审核 7 个工作日，自动跳过周末和你列出的节假日），并给出最早可行发售日；用试玩通关时长对比 2 小时退款窗口；逐项生成内容调查问卷的 AI 披露草稿，含糊的写法会被拦下；用 Steamworks 导出的数字做复盘（退款率、净收入占比、愿望单转化、游玩时长中位数）并给出可能原因；按游玩时长、版本、话题和 Steam Deck 给公开评测分类。输出中英双语报告，没有依赖，数据只在本地。

## 什么时候用

- 准备第一次在 Steam 发售，不知道什么时候该提交审核
- 游戏偏短，担心玩家 2 小时内通关就退款
- 要填内容调查问卷的 AI 部分
- 发售后想看懂销量、退款和评测

## 怎么装

下载本页的 ZIP，把 `steam-launch-check/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。只需要 Node.js 20+，不用 npm install。

## 最小示例

`node tools/launch-check.mjs report example` 用我们自己的演示游戏《灯蛾》的虚构数据生成 `out/report.zh.md`、`report.en.md` 和 `report.html`：倒计时表、退款窗口告警（通关中位数 55 分钟）、通过检查的 AI 披露草稿、复盘表（退款率 25.2%，原因是退款窗口）和评测分类（免费 DLC 版本之后好评变多）。`plan example/launch.json --today 2027-02-20` 会报告已经来不及，并给出最早可行发售日 2027-03-17。

## 我们怎么测的

`npm test` 跑 9 个 Node 测试：工作日和节假日倒推、示例的每个节点日期、迟到检测和最早发售日、退款窗口三个等级、AI 披露的通过和三类错误、复盘的指标和原因、评测分组、CSV 解析、双语报告。`npm run test:cli` 做 10 项命令行检查：各命令的退出码和输出、中文倒计时、双语报告、示例数据都标了虚构，以及在无头 Chrome 里渲染报告截图。全部离线。

## 致谢

按版本、话题、Deck 和游玩时长给评测分类的思路来自 glitchless-gg/game-dev-skills（MIT），没有复制代码或文字。上架教训来自 @kunchevsky 的公开帖子和回复（只放链接，事实为转述，不使用他的游戏名、数据或截图）。Steam 规则来自 Steamworks 官方文档和 Steam 退款页面（2026-10-28 核对）。

## 搭配

- `game-trailer-from-code`：预告片、capsule 和截图
- `ccgs-launch-checklist`：各平台上线清单
- `performance-optimization`：评测里“卡顿”话题多的时候
