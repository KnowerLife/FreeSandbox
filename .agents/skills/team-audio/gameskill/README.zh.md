## 这个 skill 做什么

Claude Code Game Studios（CCGS）里的音频团队编排 skill。输入一个功能或区域（比如 `combat`、`boss encounter`），按顺序调度音频总监、音效设计、无障碍、技术美术、引擎专家和玩法程序：先定声音方向，再写音效清单和无障碍要求，然后是中间件、总线和内存预算，最后接到代码里，汇总成一份音频设计文档。团队规模由 `team.size` 决定，默认只有音效设计一个人。

## 什么时候用

- 给某个功能、关卡或区域从头设计音频
- 需要一份能交给程序的音效清单、混音分组和接入方案
- 想检查关键玩法信息有没有只靠声音传达（听障玩家会错过）

## 怎么装

下载本页的 ZIP，把 `team-audio/` 整个文件夹放进项目的 `.claude/skills/`。这个 skill 一开始会运行 `.claude/hooks/yaml-helper.sh` 读项目配置，还会读 `.claude/docs/` 里的几份说明和声音圣经模板，所以要把 `team-audio/upstream-support/.claude/` 里的 `hooks/` 和 `docs/` 合并到项目的 `.claude/` 里（ZIP 里带了这 6 个文件，都是原样）。不合并的话，开头那条命令会直接失败。它是为 Claude Code 写的（用到 `${CLAUDE_SKILL_DIR}` 和 Agent 子代理）；在 Codex、Cursor 里也要按同样的 `.claude/` 结构放。重启 agent。

## 最小示例

ZIP 里的 `gameskill/examples/sample-audio-design.md` 是一份示例输出（由 GameSkill 编写，不是真实 agent 运行结果）：原创游戏「Lantern Keep」的森林区域，`team.size` 为 individual、没有配置引擎，所以结论是「COMPLETE — engine validation NOT ASSESSED」。在 Claude Code 里输入 `/team-audio forest biome` 即可运行。

## 我们怎么测的

没有真的跑 agent，检查的是安装和 skill 自己写下的规则，共 30 项：在临时 git 项目里按 `.claude/skills/team-audio/` 安装，单独安装时开头命令因为缺 helper 失败（退出码 127），合并 upstream-support 后成功并给出默认配置（solo、collaborative、individual），skill 读到的 docs 和 hooks 文件都在，声音圣经模板有该有的章节；再从 SKILL.md 解析出三档 `team.size` 的人员、每个 agent 的产出路径（`boss encounter` → `boss-encounter`，5 个 agent 各写各的文件）、没配引擎时结论不会是单纯的 COMPLETE、只有声音没有画面提示的关键事件会 BLOCKING、没有参数只打印用法、最终文档写入 `design/` 前先询问；示例文档的关键事件都有画面提示。结果在 `gameskill/test-report.json`。

## 搭配

- `audio-design`：跨引擎的游戏音频设计原则
- `godot-audio`：在 Godot 里实现总线和音效
- `ccgs-launch-checklist`：上线前的检查清单
