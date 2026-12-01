## 这个 skill 做什么

GameSkill 原创（MIT）。游戏第一个能玩的版本出来以后，把试玩反馈变成一轮经过检查的修改：玩家说的每一句话变成一条，分成玩法、界面、手感或缺陷，写明原话、理由、只限于这一类 tune 键的改动和一个可度量的检查。`tools/triage.mjs` 检查这一轮、应用改动、量出每个度量改前改后的值，证明每个改动都是必要的，并且在某个修改弄坏了别处时判 FAIL。

## 什么时候用

- 用编程 agent 做出第一版之后的第二版、第三版
- 反馈是「飘」「不知道往哪走」「这一跳过不去」这类话
- 确认修一个问题没有弄坏别的地方

## 怎么装

下载本页的 ZIP，把 `iteration-triage/` 文件夹放进 `.claude/skills/`（Claude Code）或 `.agents/skills/`（Codex、Cursor），重启 agent。工具需要 Node 22；自测需要 Chrome。

## 最小示例

1. `node tools/triage.mjs example/round-1-draft.json`：3 条都修好了，但出现 2 处回退，判 FAIL。
2. `node tools/triage.mjs example/round-1.json --strict`：加上回退修复后 PASS，并输出表格。

## 我们怎么测的

示例是我们原创的单关卡平台游戏 Tidepool Hop：小螃蟹在礁石间跳到贝壳那里。`test/run_tests.mjs` 共 16 项检查：模拟是确定的，v1 的度量正好对应玩家说的问题（跳到最高点要 0.5 秒、晚按早按都被吞、没有东西指向贝壳）；故意写错的一轮报出 8 个错误和 5 个警告；草稿那一轮修好了 3 条，但跳跃变利落后跳远从 118 像素缩到 91 像素，104 像素的缺口过不去，被报成 2 处回退；加上回退修复的第 1 轮在严格模式下通过，每个改动去掉后检查都不通过；输出的 tune 机器人能通关。在无界面 Chrome 里应用这一轮后出现指向贝壳的箭头，机器人能通关，键盘能跑能跳，没有控制台错误。

## 致谢

「第一版之后按玩法、界面、手感拆开迭代」的思路来自 @Haosen9527 在 X 上的一篇长文（只借用思路，没有使用任何代码或文字）。Tidepool Hop、工具和文字都是我们写的。

## 搭配

- `mechanic-picker`：选核心玩法
- `one-sentence-to-game`：一句话做出第一版
- `threejs-fps-weapon-feel`：射击手感
