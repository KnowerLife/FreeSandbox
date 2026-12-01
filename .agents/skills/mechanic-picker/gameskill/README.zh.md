## 这个 skill 做什么

在动手做游戏之前，从 24 张机制卡里挑出两三个互相需要的机制：挑选器按输入方式、开发天数和想要的感觉给每个组合打分，输出一页 brief（机制、理由、开发顺序、每个机制一个试玩问题），再用 lint 检查这一页；规则够简单时，用机器人试玩验证这个组合是不是真的有决策。

## 什么时候用

- 有游戏点子，但还没想好机制
- 给 game jam 或周末项目定范围
- 功能越加越多，游戏却没有更好玩

## 怎么装

下载本页 ZIP，把 `mechanic-picker/` 放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/mechanic-picker/install.md

## 最小示例

原创的「灯笼渡船」：小渡船要在晚潮关闸前把三个码头的灯笼运回港口。用户先定下「负重」，挑选器配上「时间窗口」。第一版数值被机器人试玩抓到：每次都装满总是最优，负重还不算一个决定；调完后三关的最佳装载量分别是 3、2、4，最优解比随机玩家多约 49%。灰盒在浏览器里回放最优解。

## 我们怎么测的

共 18 项：24 张卡字段完整（中英文）；300 份随机 brief 的挑选结果都满足机制数、天数、输入方式、冲突和排除规则；示例结果固定且与 `brief.md` 一致；lint 能拒绝 4 个机制、缺试玩问题和「某游戏的复刻」；机器人试玩抓到第一版的问题、确认调整后没有通吃策略、两个机制缺一不可、三关总时长不超过 3 分钟；灰盒三关在无头 Chrome 里无报错，得分与规则一致。结果在 `gameskill/test-report.json`。

## 搭配

- `godot-one-mechanic`：按 brief 的顺序一次做一个机制
- `game-design-gdd`：机制定下后再写完整设计文档
