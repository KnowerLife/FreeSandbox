## 这个 skill 做什么

Claude Code Game Studios（CCGS）里做数值平衡检查的 skill。它读你的数据文件（JSON、CSV 等）和设计文档，把每个数值和文档里写的目标范围比，找出离群值、碾压其他选项的强势策略、只有产出没有消耗的经济，以及成长曲线里的平台期和跳升，最后给出 NOT ASSESSED、HEALTHY、CONCERNS 或 CRITICAL ISSUES 四种结论之一。它特别强调：没有数据就说「没法评估」，不能报「健康」。

## 什么时候用

- 想检查武器、技能、敌人的数值有没有离群或碾压
- 检查游戏经济的产出和消耗
- 检查经验或战力成长曲线

## 怎么装

下载本页的 ZIP，把 `balance-check/` 整个文件夹放进项目的 `.claude/skills/`。这个 skill 一开始会运行 `.claude/hooks/yaml-helper.sh` 读项目配置，还会读 `.claude/docs/` 里的几份说明，所以要把 `balance-check/upstream-support/.claude/` 里的 `hooks/` 和 `docs/` 合并到项目的 `.claude/` 里（ZIP 里带了这 2 个文件，都是原样）。不合并的话，开头那条命令会直接失败。它是为 Claude Code 写的（用到 `${CLAUDE_SKILL_DIR}` 和 Agent 子代理）；在 Codex、Cursor 里也要按同样的 `.claude/` 结构放。重启 agent。

## 最小示例

`gameskill/examples/balance.py` 把 SKILL.md 里的判定规则写成代码，`data/` 里有 8 份小数据（全部健康、单个离群、碾压武器、只产不耗、成长曲线、没有目标、没写范围、混合）。`tests/run_balance.py` 逐份检查结论，`tests/check_install.py` 检查安装和开头的配置命令。

## 我们怎么测的

总分 39/39。运行部分全部通过：安装检查（单独安装时配置命令失败，合并 upstream-support 后正常，默认 automation 是 collaborative）；判定规则全部和 SKILL.md 一致：没有输入是 NOT ASSESSED；全部在范围内是 HEALTHY；140 对 90-110 的伤害是离群；DPS、射程、价格都更好的武器是 CRITICAL；只产不耗的经济是 CRITICAL；成长曲线找到 4-6 级的平台期和 8 级的跳升（+38，平均 6.8）；经济推算每小时净 +70，10 小时 +700；剑和弓各有取舍，不算碾压。注意这些是我们照规则写的代码，不是 agent 实际跑的结果。原版 description 没写什么时候用，「经济有产出没消耗」这句提示词也只排第 4。我们在 description 开头补了一句 “Use when …”，并按正文已有的内容写明 faucets/sinks，之后排第 1；作者原句保留，这是唯一的改动，写在 ZIP 里的 CHANGES.md 和 `gameskill/patches.json`。协议是 MIT，ZIP 里带了原样的 LICENSE。结果在 `gameskill/test-report.json`。

## 搭配

- `ccgs-prototype`：先做原型再调数值
- `ccgs-playtest-report`：把试玩反馈和数值对照
- `ccgs-map-systems`：先拆清楚有哪些系统
