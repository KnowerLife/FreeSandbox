# Steam 上架前后自检和复盘

English: `SKILL.md`。模块：**发布与运营** · 层级：**进阶** · GameSkill 出品（MIT）。

一个没有依赖的命令行工具 `tools/launch-check.mjs`，五项检查加一份中英双语报告。示例是我们自己的演示游戏《灯蛾》，数据全部**虚构**。

## 运行
```bash
node tools/launch-check.mjs report example            # 生成 out/report.zh.md、report.en.md、report.html
node tools/launch-check.mjs plan example/launch.json --lang zh [--today 2027-02-20]
node tools/launch-check.mjs refund example/playtest.csv
node tools/launch-check.mjs disclosure example/disclosure.json
node tools/launch-check.mjs retro example/steamworks-export.csv
node tools/launch-check.mjs reviews example/reviews.fixture.json --versions example/versions.json
node tools/launch-check.mjs reviews --app <你的 App ID> --pages 3     # 公开接口，不需要 key
npm test && npm run test:cli                          # 9 个 Node 测试 + 10 项命令行检查，不联网
```
退出码为 1 表示需要马上处理：错过了截止日、退款风险高或者 AI 披露写得含糊。

## Steam 规则（2026-10-28 核对，见 `src/rules.js`）
| 规则 | 数值 |
|---|---|
| 首批作品：付上架费到发售之间要等 | 21 天 |
| 税务信息审核 | 最长 30 天 |
| “即将推出”页面至少提前上线 | 2 周 |
| 商店页审核 | 想上线前至少 7 个工作日提交（审核 3–5 个工作日） |
| 构建审核 | 发售前预留至少 7 个工作日（审核 3–5 个工作日） |
| 退款 | 购买 14 天内、游玩不满 2 小时，任何理由都能退 |
| 内容调查问卷里的 AI | 预生成内容要详细说明；运行时生成的内容还要写防护措施 |

来源：[Onboarding](https://partner.steamgames.com/doc/gettingstarted/onboarding)、[Coming Soon](https://partner.steamgames.com/doc/store/coming_soon)、[Review process](https://partner.steamgames.com/doc/store/review_process)、[Steam 退款](https://store.steampowered.com/steam_refunds/)、[Content Survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey)。

## Agent 步骤
1. **倒计时**：填好 `launch.json`（发售日、今天、已付上架费的日期、节假日、已完成事项）。`plan` 排出所有节点；我们自己加的节点（商店页审核前 3 个工作日素材定稿、退款检查、第 14 天复盘）标成“我们的建议”。来不及就直说，并给出 `earliestLaunch`，不要压缩审核时间。
2. **退款窗口**：收集试玩通关时长（`playtest.csv`）。中位数不到 120 分钟就在发售前提醒：加重玩价值或通关后内容，或者按短篇定价并写明时长。不要建议隐瞒时长。
3. **AI 披露**：每种用途写一条：具体内容和数量、用在哪里、什么工具、人做了什么；运行时生成的内容写防护措施。“一些”“部分”“使用了 AI 工具”这类说法会被拦下。没用 AI 就在问卷里答“否”。
4. **复盘（发售 14 天后）**：从 Steamworks 导出数字填进 `steamworks-export.csv`（总收入、净收入、退款前销量、退款份数、愿望单、游玩时长中位数）。阈值只是参考值，下次和自己比，不和别的游戏比。
5. **评测**：只分析用户自己的游戏：按游玩时长、版本（`versions.json`）、话题（时长、性能、崩溃、操作、价格、AI、bug）和 Steam Deck 分组。游玩不到 2 小时的差评是退款窗口的信号。只汇总数量，不转载评测原文。
6. **数据只在本地**：销售数据是私密信息，这个工具不上传任何东西。

## 一次公开上架的教训（只放链接）
来自 [@kunchevsky 的上架帖](https://x.com/kunchevsky/status/2115247774526792066)和他的回复，以下是转述，不使用他的游戏名、数据或截图：
- 主线大约 40 分钟，落在 2 小时退款窗口里，很多人通关后就退款（[回复](https://x.com/kunchevsky/status/2115313305577537662)），后来出了免费 DLC。
- 第一次审核因为 AI 披露写得含糊被拒；商店页和构建审核最花时间（[回复](https://x.com/kunchevsky/status/2115320325881938161)）。
- 爆款帖子只带来很少的愿望单；低价游戏付费请主播回不了本（[回复](https://x.com/kunchevsky/status/2115310531783618985)、[回复](https://x.com/kunchevsky/status/2115309538001997848)）。
一次上架只是一个样本：当作要检查的事项，不是规律。

## 常见坑
- 用自然日算审核：Steam 的审核时间按工作日算。
- “即将推出”当天才提交商店页：需要提前 7 个工作日。
- 用退款后的销量算退款率：要用退款前的销量。
- Steam 规则会变：每条规则都链接了原文，计划前再看一遍。

## 致谢
按版本、话题、Deck 和游玩时长给评测分类的思路来自 [glitchless-gg/game-dev-skills](https://github.com/glitchless-gg/game-dev-skills)（MIT），没有复制代码或文字。上架教训来自 [@kunchevsky 的帖子](https://x.com/kunchevsky/status/2115247774526792066)（只放链接，事实为转述）。代码、规则表、模板和文字都是我们写的。详见 `CREDITS.md`。
