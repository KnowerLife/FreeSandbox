## 这个 skill 做什么

把已批准的 GAME_DESIGN（正式生产时还有 ART_DIRECTION）压缩成最小 BUILD_BRIEF，并在目标运行时里做出可运行候选。白盒阶段先验证最大风险，正式生产阶段实现批准方案，用可回放证据迭代。

## 什么时候用

- 要按最大风险做白盒原型，验证一个高风险设计问题
- GAME_DESIGN 已批准，要把它实现成可运行的游戏
- 正式生产时要把 GAME_DESIGN 和 ART_DIRECTION 落成候选并交给 game-qa

## 怎么装

下载本页的 ZIP，把 `game-build/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/novel-to-game-build/install.md

## 最小示例

`gameskill/examples/` 里是 `novel_build.py` 和 `tests/run_rules.py`，用 `fixtures/` 下的 `whitebox_ok.md`、`production_ok.md` 和几个 bad 样例检查 BUILD_BRIEF 的字段与阶段规则。

## 我们怎么测的

总分 33/33。在 Godot 4.7.2 无头模式下跑 21 项检查：白盒和正式生产两种 brief 都能通过校验，缺章节、正式生产缺美术方向、白盒写 verify 都会被拒；stage 和 path 只接受枚举值，非法 stage 被拒；未知值必须写 NOT_AVAILABLE；白盒 owner 是 design，正式生产 owner 是 game-qa；evidence 用相对路径，start 必填；替代运行时必须写 limitation；白盒和正式生产各有完成证据与输出路径要求；verdict 的 pass 和 fail 都能识别；需要游戏设计时给出提示。结果在 `gameskill/test-report.json`。

## 搭配

- `novel-to-game-art-direction`：正式生产要继承已批准的视觉约束和目标图
- `novel-to-game-qa`：候选做完后交给它走 clean start 到 restart 的验证
- `novel-to-game-world-design`：白盒暴露的世界回应问题回给设计 owner 修订
