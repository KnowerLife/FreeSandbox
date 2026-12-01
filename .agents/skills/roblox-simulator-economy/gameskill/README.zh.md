## 这个 skill 做什么

给 Roblox 模拟器、大亨、点击和放置类游戏设计并实现经济系统（Luau）：升级价格曲线、一键买满、每秒收入、转生要求和倍率、离线收益、大数字显示（1.5K、3.4M）、服务器说了算的购买、修复被改过或旧版的存档、付费抽奖的概率公示。附带纯 Luau 的数学模块和用 Lune 跑的节奏计算器。

## 什么时候用

- 定或检查 baseCost、costGrowth、转生数值
- 写升级、买满、货币、转生、离线收益代码
- 进度卡住、每次转生越来越久、显示成 1000K、玩家凭空多出货币

## 怎么装

下载本页 ZIP，把 `roblox-simulator-economy/` 放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/roblox-simulator-economy/install.md

## 最小示例

`gameskill/examples/lantern-orchard.json` 是原创「灯笼果园」模拟器的经济配置。默认配置下每次转生比上次慢 2 倍以上，第 8 次要 137 天；调整后（转生要求每次 x1.6、首次 5 万、离线 10 小时 35%）每次只慢 x1.07–x1.42，第 8 次约 2 小时。

## 我们怎么测的

总分 26/26，结果在 `gameskill/test-report.json`。用 Lune 0.11.0 在 Studio 外运行：skill 自带的数学测试、计算器和它的报错、灯笼果园配置的节奏目标，以及我们写的属性测试（2000 次带恶意输入的购买不会让余额变负或在拒绝时变化、买满不超支也不漏买、存档修复、抽奖概率 70/25/5 精确、数字显示不出现 1000.0K、离线收益有上限）。references 里的 Studio 服务器脚本没有运行，因为 Roblox Studio 不能在我们的 Linux 测试机上运行。

## 搭配

- `save-systems`：存档格式
- `game-ui-ux`：商店和 HUD
