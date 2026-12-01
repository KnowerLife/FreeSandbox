## 这个 skill 做什么

这个 skill 是 NovelToGame 的总入口，把任意语言的小说转成目标平台上可完整游玩的游戏。它编排需求接收、游戏化拆解、概念选择、世界与视觉设计、目标运行环境构建和证据化 QA 的整条流程。

## 什么时候用

- 把一本小说做成游戏或可玩原型
- 把小说改成互动小说、互动叙事或文字冒险
- 从小说出发走完整改编流程并要 QA 证据

## 怎么装

下载本页的 ZIP，把 `novel-to-game/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/novel-to-game-pipeline/install.md

## 最小示例

`gameskill/examples/` 里是流程脚本和测试数据：`pipeline.py` 是主逻辑，`fixtures/` 下有好的和坏的 brief、verification 样例，`tests/run_rules.py` 和 `tests/card.py` 是检查。

## 我们怎么测的

总分 37/37。在 Godot 4.7.2 无头模式下跑 25 项检查：工作区必需文件和路径存在；好的 brief 通过校验，缺维度或带 blocking 的 brief 被拦下，profile 和 targetFinish 枚举合法，空字段需要写 N/A；状态词表受控；scope gate 在缺交接或运行环境不符时不放行；playable gate 在未运行或状态错误时不放行；verdict 区分未运行、失败和通过；finding 能路由；预算复盘能识别耗尽且不误判通过；resume 从最早未完成阶段继续；默认模式是 quick；director 模式在指定节点停靠。结果在 `gameskill/test-report.json`。

## 搭配

- `novel-to-game-analyze`：生成有原文依据的 SOURCE_BIBLE.md
- `novel-to-game-concept`：比较方向并选定 CONCEPT.md
- `novel-to-game-build`：按验证后的设计做白盒候选和完整候选
