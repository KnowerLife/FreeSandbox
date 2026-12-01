## 这个 skill 做什么

Claude Code Game Studios（CCGS）里找游戏点子、定方向的 skill。默认 `workflow: minimal` 走精简流程：先给 2 到 3 个一句话概念让你挑，再一起填一页的 `design/game-brief.md`（一句话卖点、核心循环、目标和失败条件、MVP、不做什么、开发顺序），MVP 超过 7 项会劝你砍掉；`standard` 和 `full` 读 `references/full-concept.md`，写完整的概念文档，并按四个总监关卡评审。

## 什么时候用

- 想要新的游戏点子或 game jam 题目
- 把模糊的想法写成一页设计
- 推翻当前方向，换个思路

## 怎么装

下载本页的 ZIP，把 `brainstorm/` 整个文件夹放进项目的 `.claude/skills/`。这个 skill 是为 Claude Code Game Studios（CCGS）模板写的：开头会运行 `.claude/hooks/yaml-helper.sh` 读项目配置，还会读 `.claude/docs/` 里的几份说明，所以要把 `brainstorm/upstream-support/.claude/` 里的 `hooks/` 和 `docs/` 合并到项目的 `.claude/` 里（ZIP 里带了这 10 个文件，都是原样）。不合并的话，开头那条命令会直接失败。它用到 `${CLAUDE_SKILL_DIR}` 和 Agent 子代理，最适合 Claude Code；在其他 agent 里也要按同样的 `.claude/` 结构放。重启 agent。

## 最小示例

`gameskill/examples/brainstorm.py` 把 SKILL.md 里的设置默认值、按 workflow 分流、概念数量、简报必填项、MVP 上限、写入确认、下一步和结论行写成代码，`fixtures/` 是我们自己编的《Lantern Moth》的三份简报；`tests/run_rules.py` 逐条检查，`tests/check_install.py` 检查安装和开头的配置命令。

## 我们怎么测的

总分 52/52。安装检查：单独安装时开头的配置命令失败，合并 upstream-support 后正常，默认值按文档回落，skill 读的 docs、hooks 和四个总监关卡文件都在。规则检查：没有设置时用 minimal、solo、collaborative、terse，并说明没读到设置；`--review` 覆盖评审模式；minimal 只写 `design/game-brief.md`，不加载完整概念、不跑关卡、不写 game-concept.md；standard 读 full-concept.md，关卡文件名是小写的关卡 ID；概念只能 2 到 3 个；必填项缺了会列出来；MVP 9 项时劝砍、砍到 7 项以内、砍掉的进“不做什么”；只有明确回答 “Yes — write it” 才写文件，“继续”不算；没设引擎时才提示 /setup-engine；结尾是固定的结论行。哪些 MVP 项可以砍是 agent 的判断，测试里作为数据给出。我们没有改作者的任何文字。结果在 `gameskill/test-report.json`。

## 搭配

- `ccgs-prototype`：把选定的概念做成原型
- `one-sentence-to-game`：我们原创的一句话做游戏
- `ccgs-art-bible`：定美术方向
